// Authoritative purchase state. A failed lookup is UNKNOWN, never "free".
//
// Production-aware (2026-10-08). RevenueCat grants entitlements for sandbox
// purchases by default, and its entitlement object does not say which
// environment granted it. So Pro is resolved from the purchase RECORDS behind
// the entitlement: a sandbox record counts only for an allowed tester, and it
// can neither grant production Pro nor hide a real paid record next to it.
// Every consumer (webhook, sync-entitlement, Pro gates, win-back) shares this.

export const RC_ENTITLEMENT_ID = 'stash_ai_pro';
const PRO_PRODUCT = /stash_ai_pro/i;

export type GrantEnvironment = 'production' | 'sandbox' | 'promotional';

// ─── Plan detection (shared by the webhook and the sync-entitlement backfill) ──
// Mirrors detectCycle / LIFETIME_PRODUCT_MARKER in lib/subscription.ts.
export const YEARLY_PATTERNS = /(?:\b(?:yearly|annual)\b)|(?:[_.\-:](?:yearly|annual|y|1y|12m))(?:$|[_.\-:])|(?:[_.\-:]?12m(?:$|[_.\-:]))|(?:[_.\-]1?y$)/i;
export type ProPlan = 'monthly' | 'yearly' | 'student_annual' | 'lifetime';

export function isLifetimeProduct(productId: string): boolean {
    return productId.toLowerCase().includes('lifetime');
}

export function proPlanFor(productId: string): ProPlan {
    const id = productId.toLowerCase();
    if (isLifetimeProduct(id)) return 'lifetime';
    const yearly = YEARLY_PATTERNS.test(id);
    if (yearly && id.includes('student')) return 'student_annual';
    return yearly ? 'yearly' : 'monthly';
}

/**
 * The profile columns a resolved RevenueCat state implies. ONE definition for
 * the webhook and the sync-entitlement / Pro-gate backfill, so the two writers
 * can no longer leave different columns behind (before this, the backfill never
 * wrote pro_plan and neither writer ever set subscription_tier to 'pro' for a
 * monthly/yearly payer, so every real payer read tier='free', plan=null).
 *
 * Pro: a lifetime owner has no period end (the auth gate and the protect
 * triggers read NULL + pro_plan='lifetime' as permanent). Not Pro: the period
 * end is kept as the history of when access ended.
 */
export interface EntitlementPatchInput {
    isPro: boolean;
    expiresAt: string | null;
    productId: string | null;
}

export function entitlementProfilePatch(state: EntitlementPatchInput): Record<string, unknown> {
    if (!state.isPro) {
        return {
            is_pro: false,
            subscription_status: 'inactive',
            subscription_current_period_end: state.expiresAt,
            pro_plan: null,
            subscription_tier: 'free',
        };
    }
    const plan = proPlanFor(state.productId ?? '');
    return {
        is_pro: true,
        subscription_status: 'active',
        subscription_current_period_end: plan === 'lifetime' ? null : state.expiresAt,
        pro_plan: plan,
        subscription_tier: 'pro',
    };
}

/** A current production store subscription: what retention and referral evidence need. */
export interface StoreEvidence {
    store: string;
    product_id: string;
    period_type: 'trial' | 'intro' | 'normal' | 'unknown';
    paid: boolean;
    active_until: string | null;
    subscription_key: string;
    store_started_at: string | null;
}

export interface RevenueCatState {
    isPro: boolean;
    expiresAt: string | null;
    productId: string | null;
    lifetime: boolean;
    environment: GrantEnvironment | null;
    /** An active sandbox record existed but was not honoured for this user. */
    sandboxIgnored: boolean;
    /** Current production store subscription, or null (an authoritative absence). */
    evidence: StoreEvidence | null;
}

export interface ResolveOptions {
    allowSandbox?: boolean;
    now?: number;
}

/**
 * RevenueCat reports Pro but no usable purchase record backs it, so the
 * granting environment cannot be known. Callers must write nothing, and the
 * webhook must NOT ask for a retry: the answer would never change.
 */
export class RevenueCatUnverifiableError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'RevenueCatUnverifiableError';
    }
}

type Rec = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);
const INVALID = Symbol('invalid date');
/** null = absent; INVALID = present but unparsable (never read as "no expiry"). */
const time = (v: unknown): number | null | typeof INVALID => {
    const s = str(v);
    if (!s) return null;
    const t = Date.parse(s);
    return Number.isFinite(t) ? t : INVALID;
};
const validTime = (v: unknown): number | null => {
    const t = time(v);
    return t === INVALID ? null : t;
};

interface Candidate {
    productId: string;
    environment: GrantEnvironment;
    end: number | null; // null = no expiry
    active: boolean;
    record: Rec;
    kind: 'subscription' | 'non_subscription';
}

function environmentOf(record: Rec): GrantEnvironment {
    if (str(record.store)?.toLowerCase() === 'promotional') return 'promotional';
    return record.is_sandbox === true ? 'sandbox' : 'production';
}

/** Pure resolution of a /v1/subscribers body. Throws when the body cannot be trusted. */
export function resolveRevenueCatSubscriber(body: unknown, options: ResolveOptions = {}): RevenueCatState {
    const now = options.now ?? Date.now();
    const subscriber = (body as Rec | null)?.subscriber as Rec | undefined;
    const entitlements = subscriber?.entitlements as Rec | undefined;
    if (!subscriber || !entitlements || typeof entitlements !== 'object') {
        throw new Error('Invalid RevenueCat subscriber response');
    }
    const ent = entitlements[RC_ENTITLEMENT_ID] as Rec | undefined;
    const entProduct = ent ? str(ent.product_identifier) : null;
    if (ent && !entProduct) throw new Error('Invalid RevenueCat entitlement');
    const grantsPro = (productId: string) => productId === entProduct || PRO_PRODUCT.test(productId);

    const candidates: Candidate[] = [];
    for (const [productId, raw] of Object.entries((subscriber.subscriptions ?? {}) as Rec)) {
        if (!grantsPro(productId) || !raw || typeof raw !== 'object') continue;
        const record = raw as Rec;
        const expires = time(record.expires_date);
        const grace = time(record.grace_period_expires_date);
        const refunded = time(record.refunded_at);
        // A record with an unparsable date is unusable, never "no expiry".
        if (expires === INVALID || grace === INVALID || refunded === INVALID) continue;
        const end = expires === null ? null : Math.max(expires, grace ?? expires);
        const active = (refunded === null || refunded > now) && (end === null || end > now);
        candidates.push({ productId, environment: environmentOf(record), end, active, record, kind: 'subscription' });
    }
    for (const [productId, raw] of Object.entries((subscriber.non_subscriptions ?? {}) as Rec)) {
        // One-time purchases grant Pro only as Lifetime.
        if (!grantsPro(productId) || !productId.toLowerCase().includes('lifetime') || !Array.isArray(raw)) continue;
        for (const purchase of raw) {
            if (!purchase || typeof purchase !== 'object') continue;
            const record = purchase as Rec;
            const refunded = time(record.refunded_at);
            if (refunded === INVALID) continue;
            candidates.push({ productId, environment: environmentOf(record), end: null,
                active: refunded === null || refunded > now, record, kind: 'non_subscription' });
        }
    }

    const allowed = (c: Candidate) => c.environment !== 'sandbox' || options.allowSandbox === true;
    const live = candidates.filter(c => c.active);
    const evidence = productionEvidence(candidates);
    const none: RevenueCatState = {
        isPro: false, expiresAt: null, productId: null, lifetime: false,
        environment: null, sandboxIgnored: false, evidence,
    };
    // No entitlement at all is an authoritative absence.
    if (!ent) return none;
    if (candidates.length === 0) {
        // RevenueCat says Pro but shows no usable purchase behind it, so the
        // granting environment is unknowable. Callers write nothing.
        throw new RevenueCatUnverifiableError('RevenueCat entitlement has no usable purchase record');
    }
    const sandboxIgnored = live.some(c => !allowed(c));
    const winners = live.filter(allowed);
    if (winners.length === 0) {
        return { ...none, sandboxIgnored, expiresAt: latestEnd(candidates.filter(allowed)) };
    }
    // Prefer a permanent grant, then the latest end.
    winners.sort((a, b) => (a.end === null ? -1 : b.end === null ? 1 : b.end - a.end));
    const win = winners[0];
    return {
        isPro: true,
        expiresAt: win.end === null ? null : new Date(win.end).toISOString(),
        productId: win.productId,
        lifetime: win.end === null && win.productId.toLowerCase().includes('lifetime'),
        environment: win.environment,
        sandboxIgnored,
        evidence,
    };
}

function latestEnd(list: Candidate[]): string | null {
    const ends = list.map(c => c.end).filter((e): e is number => e !== null);
    return ends.length ? new Date(Math.max(...ends)).toISOString() : null;
}

/**
 * The current production store subscription: never sandbox, promotional or
 * family-shared. "paid" means the current period is a paid one (normal or a
 * paid intro), not a free trial, and it was not refunded.
 */
function productionEvidence(candidates: Candidate[]): StoreEvidence | null {
    const subs = candidates.filter(c => c.kind === 'subscription' && c.environment === 'production' && c.active &&
        str(c.record.ownership_type)?.toUpperCase() !== 'FAMILY_SHARED');
    if (subs.length === 0) return null;
    subs.sort((a, b) => (b.end ?? Infinity) - (a.end ?? Infinity));
    const c = subs[0];
    const raw = str(c.record.period_type)?.toLowerCase();
    const period = raw === 'trial' || raw === 'intro' || raw === 'normal' ? raw : 'unknown';
    const store = (str(c.record.store) ?? 'unknown').toLowerCase().replace(/[^a-z_]/g, '_').slice(0, 32);
    const startedAt = validTime(c.record.original_purchase_date) ?? validTime(c.record.purchase_date);
    const started = startedAt === null ? null : new Date(startedAt).toISOString();
    return {
        store,
        product_id: c.productId,
        period_type: period,
        paid: (period === 'normal' || period === 'intro') && validTime(c.record.refunded_at) === null,
        active_until: c.end === null ? null : new Date(c.end).toISOString(),
        // Stable across renewals and restores of one store subscription.
        subscription_key: `${store}:${c.productId.split(':')[0]}:${started ?? 'unknown'}`,
        store_started_at: started,
    };
}

/**
 * Whether sandbox purchases may grant this user server-side Pro.
 * REVENUECAT_SANDBOX_POLICY: 'deny' | 'allowlist' (default) | 'allow'.
 * Allowlist = REVENUECAT_SANDBOX_ALLOWED_USER_IDS (comma-separated user ids)
 * ONLY. Deliberately not profiles.is_internal: that flag is set at sign-up from
 * email patterns (e.g. testing@…) without a confirmed address, so anyone could
 * self-qualify. 'allow' exists for an App Review window whose reviewer account
 * cannot be allowlisted; set it back afterwards.
 */
export function sandboxAllowedFor(userId: string, getEnv: (k: string) => string | undefined): boolean {
    const policy = (getEnv('REVENUECAT_SANDBOX_POLICY') ?? 'allowlist').trim().toLowerCase();
    if (policy === 'allow') return true;
    if (policy === 'deny') return false;
    return (getEnv('REVENUECAT_SANDBOX_ALLOWED_USER_IDS') ?? '').split(',').map(s => s.trim()).filter(Boolean).includes(userId);
}

export async function fetchRevenueCatState(
    userId: string,
    apiKey: string | undefined,
    options: ResolveOptions = {},
): Promise<RevenueCatState> {
    if (!apiKey) throw new Error('RevenueCat secret API key is not configured');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
        const response = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
            headers: { Authorization: `Bearer ${apiKey}` }, signal: controller.signal,
        });
        if (!response.ok) throw new Error(`RevenueCat lookup failed (${response.status})`);
        return resolveRevenueCatSubscriber(await response.json(), options);
    } finally {
        clearTimeout(timeout);
    }
}

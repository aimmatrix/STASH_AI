// Authoritative purchase state. A failed lookup is UNKNOWN, never "free".

// ─── Plan detection ──────────────────────────────────────────────────────────
// Ported (Android 2.3.1 OTA branch only) from main's revenueCatState.ts:
// _shared/revenueCatAnalytics.ts on this head already imports proPlanFor, and the
// behaviour-measurement test (__tests__/checkinAnalytics.test.ts) now pulls that
// file into the type check. Server-only; not part of the app bundle.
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

export interface RevenueCatState {
    isPro: boolean;
    expiresAt: string | null;
    productId: string | null;
}

export async function fetchRevenueCatState(userId: string, apiKey: string | undefined): Promise<RevenueCatState> {
    if (!apiKey) throw new Error('RevenueCat secret API key is not configured');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
        const response = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`, {
            headers: { Authorization: `Bearer ${apiKey}` }, signal: controller.signal,
        });
        if (!response.ok) throw new Error(`RevenueCat lookup failed (${response.status})`);
        const body = await response.json();
        if (!body?.subscriber?.entitlements || typeof body.subscriber.entitlements !== 'object') {
            throw new Error('Invalid RevenueCat subscriber response');
        }
        const ent = body.subscriber.entitlements.stash_ai_pro;
        if (!ent) return { isPro: false, expiresAt: null, productId: null };
        if (typeof ent.product_identifier !== 'string' || !ent.product_identifier ||
            (ent.expires_date !== null && !Number.isFinite(Date.parse(ent.expires_date)))) {
            throw new Error('Invalid RevenueCat entitlement');
        }
        const expiry = ent.expires_date as string | null;
        const grace = ent.grace_period_expires_date as string | null | undefined;
        const expiresAt = expiry === null ? null
            : grace && Date.parse(grace) > Date.parse(expiry) ? grace : expiry;
        return { isPro: expiresAt === null || Date.parse(expiresAt) > Date.now(),
            expiresAt, productId: ent.product_identifier };
    } finally {
        clearTimeout(timeout);
    }
}

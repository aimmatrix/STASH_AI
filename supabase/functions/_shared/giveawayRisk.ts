// supabase/functions/_shared/giveawayRisk.ts
//
// Back-to-school giveaway — the fraud scorer (docs/GIVEAWAY_BTS_2026.md,
// "Anti-fraud"). PURE on purpose: no Deno, no Supabase, no crypto, no clock.
// The edge fn gathers signals (one `giveaway_signals` round-trip) and the
// device hash; everything judgemental happens here so it can be jest-tested
// from the repo root (__tests__/giveawayRisk.test.ts).
//
// A prize is on the line, so the rules have to be readable by a human who is
// disputing a decision: one reason code per rule, its weight, and a detail
// string carrying the number that triggered it.

/** Everything giveaway_signals(user_id) returns, in TS shape. */
export interface RiskSignals {
    /** DISTINCT other entrants sharing device_hash / install_id / vendor_id. */
    shared_device_users: number;
    /** That overlap is specifically with this user's referrer. */
    shared_device_with_referrer: boolean;
    shared_ip_with_referrer: boolean;
    /** Max over this user's IPs of DISTINCT OTHER entrants on the same IP. */
    shared_ip_users_max: number;
    /** Same, over the /24 (v4) or /48 (v6) prefix. */
    shared_prefix_users_max: number;
    /** null = never observed a device. false = simulator/emulator. */
    is_physical: boolean | null;
    is_rooted: boolean | null;
    email_disposable: boolean;
    email_plus_addressed: boolean;
    /** Other entrants whose email base (plus-tag stripped) matches this one. */
    email_base_shared_users: number;
    referred: boolean;
    minutes_signup_to_entry: number | null;
    minutes_signup_to_first_log: number | null;
    logged_days: number;
    distinct_amounts: number;
    max_abs_amount: number | null;
    /** Referees credited to THIS user (the ring signal lives on the referrer). */
    referees_total: number;
    referees_flagged: number;
}

export interface RiskReason {
    code: string;
    weight: number;
    detail?: string;
}

export interface RiskResult {
    score: number;
    level: 'ok' | 'review' | 'excluded';
    reasons: RiskReason[];
}

/**
 * The thresholds shipped in giveaway_config (migration 20260903100000) and
 * mirrored by CONFIG_DEFAULTS in the giveaway edge fn. Declared here so the
 * fn, the migration and the tests share ONE literal — a prize is on the line
 * and "the defaults drifted" is not a defensible reason to have excluded
 * somebody.
 */
export const RISK_DEFAULT_THRESHOLDS: { review: number; exclude: number } = {
    review: 40,
    exclude: 70,
};

/**
 * The JSON giveaway_signals(user_id) returns → RiskSignals.
 *
 * Lives here rather than in the edge fn so it is jest-testable: two swapped
 * snake_case keys would silently score a real entrant on someone else's
 * numbers, and nothing in the edge fn would ever notice. Every field defaults
 * safely (0 / false / null), so a signals payload missing a key can neither
 * throw nor invent a reason to flag an innocent user.
 *
 * `email_disposable` is the one derived field: the domain list is TS-side (a
 * list is not a query), so SQL hands back `email_domain` and the verdict is
 * computed here.
 */
export function mapSignals(raw: Record<string, unknown> | null | undefined): RiskSignals {
    const r = raw ?? {};
    const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    const nn = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    const b = (v: unknown) => v === true;
    const tri = (v: unknown) => (typeof v === 'boolean' ? v : null);
    return {
        shared_device_users: n(r.shared_device_users),
        shared_device_with_referrer: b(r.shared_device_with_referrer),
        shared_ip_with_referrer: b(r.shared_ip_with_referrer),
        shared_ip_users_max: n(r.shared_ip_users_max),
        shared_prefix_users_max: n(r.shared_prefix_users_max),
        is_physical: tri(r.is_physical),
        is_rooted: tri(r.is_rooted),
        email_disposable: isDisposableEmailDomain(typeof r.email_domain === 'string' ? r.email_domain : ''),
        email_plus_addressed: b(r.email_plus_addressed),
        email_base_shared_users: n(r.email_base_shared_users),
        referred: b(r.referred),
        minutes_signup_to_entry: nn(r.minutes_signup_to_entry),
        minutes_signup_to_first_log: nn(r.minutes_signup_to_first_log),
        logged_days: n(r.logged_days),
        distinct_amounts: n(r.distinct_amounts),
        max_abs_amount: nn(r.max_abs_amount),
        referees_total: n(r.referees_total),
        referees_flagged: n(r.referees_flagged),
    };
}

// ── Weights (the table in docs/GIVEAWAY_BTS_2026.md) ─────────────────────────
const W_SHARED_DEVICE_BASE = 45;
const W_SHARED_DEVICE_STEP = 15;
const W_SHARED_DEVICE_CAP = 75;
const W_DEVICE_WITH_REFERRER = 60;
const W_SIMULATOR = 40;
const W_ROOTED = 15;
const W_IP_WITH_REFERRER = 15;
const W_SHARED_IP_3 = 10;
const W_SHARED_IP_6 = 25;
const W_SHARED_PREFIX_8 = 10;
const W_DISPOSABLE_EMAIL = 30;
const W_PLUS_ADDRESS_SHARED = 35;
const W_PLUS_ADDRESS = 5;
const W_SPEED_RUN = 15;
const W_TOKEN_AMOUNTS = 15;
const W_TINY_AMOUNTS = 10;
const W_REFERRAL_RING = 30;

// Thresholds that are counts of OTHER entrants, matching how the signals are
// computed (giveaway_signals excludes the user themselves everywhere).
const SHARED_IP_LOW = 3;
const SHARED_IP_HIGH = 6;
const SHARED_PREFIX_MIN = 8;
const SPEED_ENTRY_MIN = 10;
const SPEED_FIRST_LOG_MIN = 15;
const PATTERN_MIN_DAYS = 3;
const TINY_AMOUNT_MAX = 1;
const RING_MIN_REFEREES = 3;
const RING_FLAGGED_RATIO = 0.5;

/**
 * Score 0–100 and bucket into ok / review / excluded.
 *
 * Weights sum, then clamp — stacking three medium signals is meant to reach
 * exclusion, but nothing can push the score past 100 (the entries table has a
 * 0..100 CHECK, so an unclamped score would fail the UPDATE and leave the row
 * scored at its previous value: silently unflagged).
 */
export function scoreRisk(
    s: RiskSignals,
    thresholds: { review: number; exclude: number },
): RiskResult {
    const reasons: RiskReason[] = [];
    const add = (code: string, weight: number, detail?: string) => {
        if (weight > 0) reasons.push(detail === undefined ? { code, weight } : { code, weight, detail });
    };

    // Device sharing — the single strongest signal, so it alone can exclude.
    if (s.shared_device_users > 0) {
        const weight = Math.min(
            W_SHARED_DEVICE_BASE + W_SHARED_DEVICE_STEP * (s.shared_device_users - 1),
            W_SHARED_DEVICE_CAP,
        );
        add('shared_device', weight, `${s.shared_device_users} other entrant(s) on this device`);
    }
    if (s.referred && s.shared_device_with_referrer) {
        add('device_with_referrer', W_DEVICE_WITH_REFERRER, 'shares a device with their referrer');
    }

    if (s.is_physical === false) add('simulator', W_SIMULATOR, 'simulator or emulator');
    if (s.is_rooted === true) add('rooted', W_ROOTED, 'rooted or jailbroken device');

    // Network.
    if (s.referred && s.shared_ip_with_referrer) {
        add('ip_with_referrer', W_IP_WITH_REFERRER, 'shares an IP with their referrer');
    }
    if (s.shared_ip_users_max >= SHARED_IP_HIGH) {
        add('shared_ip', W_SHARED_IP_6, `${s.shared_ip_users_max} other entrants on one IP`);
    } else if (s.shared_ip_users_max >= SHARED_IP_LOW) {
        add('shared_ip', W_SHARED_IP_3, `${s.shared_ip_users_max} other entrants on one IP`);
    }
    if (s.shared_prefix_users_max >= SHARED_PREFIX_MIN) {
        add('shared_prefix', W_SHARED_PREFIX_8, `${s.shared_prefix_users_max} other entrants on one network`);
    }

    // Email.
    if (s.email_disposable) add('disposable_email', W_DISPOSABLE_EMAIL, 'disposable email domain');
    if (s.email_plus_addressed && s.email_base_shared_users > 0) {
        add('plus_address_shared', W_PLUS_ADDRESS_SHARED,
            `plus-addressed; base matches ${s.email_base_shared_users} other entrant(s)`);
    } else if (s.email_plus_addressed) {
        add('plus_address', W_PLUS_ADDRESS, 'plus-addressed email');
    }

    // Behaviour: a referred account that signed up, entered and logged in one
    // sitting is the shape of a farmed account, not of a student discovering
    // the app.
    if (
        s.referred
        && s.minutes_signup_to_entry !== null && s.minutes_signup_to_entry < SPEED_ENTRY_MIN
        && s.minutes_signup_to_first_log !== null && s.minutes_signup_to_first_log < SPEED_FIRST_LOG_MIN
    ) {
        add('speed_run', W_SPEED_RUN,
            `entered ${Math.round(s.minutes_signup_to_entry)}m and logged ${Math.round(s.minutes_signup_to_first_log)}m after signup`);
    }
    if (s.logged_days >= PATTERN_MIN_DAYS && s.distinct_amounts === 1) {
        add('token_amounts', W_TOKEN_AMOUNTS, `${s.logged_days} days, a single distinct amount`);
    }
    if (s.logged_days >= PATTERN_MIN_DAYS && s.max_abs_amount !== null && s.max_abs_amount < TINY_AMOUNT_MAX) {
        add('tiny_amounts', W_TINY_AMOUNTS, `${s.logged_days} days, every amount under 1`);
    }

    // Ring: scored on the REFERRER, which is why the edge fn refreshes the
    // referrer's row whenever a referee's risk changes.
    if (
        s.referees_total >= RING_MIN_REFEREES
        && s.referees_flagged / s.referees_total >= RING_FLAGGED_RATIO
    ) {
        add('referral_ring', W_REFERRAL_RING,
            `${s.referees_flagged} of ${s.referees_total} referees flagged`);
    }

    const raw = reasons.reduce((sum, r) => sum + r.weight, 0);
    const score = Math.max(0, Math.min(100, raw));
    const level: RiskResult['level'] = score >= thresholds.exclude
        ? 'excluded'
        : score >= thresholds.review
            ? 'review'
            : 'ok';
    return { score, level, reasons };
}

// ── Email helpers ───────────────────────────────────────────────────────────

/** Inline, deliberately short: the long-tail lists rot and cost a fetch. */
const DISPOSABLE_DOMAINS = [
    'mailinator.com',
    'guerrillamail.com',
    '10minutemail.com',
    'tempmail.com',
    'temp-mail.org',
    'yopmail.com',
    'sharklasers.com',
    'dispostable.com',
    'getnada.com',
    'trashmail.com',
    'maildrop.cc',
    'throwawaymail.com',
    'fakeinbox.com',
    'mohmal.com',
    'emailondeck.com',
    'tempr.email',
    'mailnesia.com',
    'minutemail.com',
];

/** Exact domain or any subdomain of one (these services hand out hundreds). */
export function isDisposableEmailDomain(domain: string): boolean {
    const d = (domain ?? '').trim().toLowerCase().replace(/^\.+/, '').replace(/\.+$/, '');
    if (!d) return false;
    return DISPOSABLE_DOMAINS.some((known) => d === known || d.endsWith(`.${known}`));
}

/**
 * Canonical form of an address, so `a+bts@gmail.com`, `a+2@gmail.com` and
 * `A.A@gmail.com` collapse onto one base. Gmail (and googlemail) ignore dots;
 * every other provider does not, so dots are only stripped there.
 */
export function emailBase(email: string): { base: string; plusAddressed: boolean } {
    const raw = (email ?? '').trim().toLowerCase();
    const at = raw.lastIndexOf('@');
    if (at <= 0) return { base: raw, plusAddressed: false };
    let local = raw.slice(0, at);
    const domain = raw.slice(at + 1);
    const plus = local.indexOf('+');
    const plusAddressed = plus >= 0;
    if (plusAddressed) local = local.slice(0, plus);
    if (domain === 'gmail.com' || domain === 'googlemail.com') local = local.split('.').join('');
    return { base: `${local}@${domain}`, plusAddressed };
}

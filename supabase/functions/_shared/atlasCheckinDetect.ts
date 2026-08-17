// supabase/functions/_shared/atlasCheckinDetect.ts
//
// PURE detection module for "Atlas Check-ins" — no Deno globals, no I/O, so
// jest can import it directly (same contract as _shared/subscriptionDetection.ts).
//
// The question this answers: "which single recurring merchant habit is worth
// asking this user about this month?" — e.g. "~£15 at Tesco every other week".
//
// Deliberately the MIRROR IMAGE of subscriptionDetection's purpose:
//   • subscriptionDetection asks "is this an automated fixed-price bill?" and
//     REJECTS discretionary merchants (Tesco, Deliveroo, Costa) as subscriptions.
//   • We want exactly those discretionary habits — but we must NOT check in
//     about a genuine subscription. Nobody needs Atlas asking them to break
//     down their Netflix bill. So a merchant whose charge pattern classifies as
//     a subscription (classifyRecurringMerchant) is EXCLUDED here.
//
// Consumed by supabase/functions/atlas-checkin/index.ts.
//
// NOTE on the `.ts` import extensions below: Deno requires them, and this is the
// first jest-tested _shared module that imports OTHER _shared modules (the
// existing tested ones — subscriptionDetection, emailValidation — are leaves).
// tsc rejects `.ts` specifiers unless `allowImportingTsExtensions` is on, so
// that flag was added to tsconfig.json. It is a type-check-only permission
// (legal because expo/tsconfig.base sets `noEmit`), it has no runtime effect,
// and Metro/Babel never read it. The alternative was copying ~200 lines of
// merchant normalization + subscription classification into this file, which
// would drift — and a drifted subscription veto means pushing people about
// their Netflix bill.

import { normalizeMerchant } from './merchantNudge.ts';
import { classifyRecurringMerchant, gapsInDays } from './subscriptionDetection.ts';

// ─── Tunables ─────────────────────────────────────────────────────────────────

/** Lookback window the caller is expected to have fetched (also enforced here). */
export const WINDOW_DAYS = 90;

/** A habit needs to actually be a habit — 4+ sightings inside the window. */
export const MIN_OCCURRENCES = 4;

/** Every charge must sit within ±25% of the merchant's mean charge. */
export const AMOUNT_TOLERANCE_PCT = 0.25;

/** Below this the check-in is not worth a push (major currency units). */
export const MIN_AVG_AMOUNT = 8;

/**
 * Habit-grade cadence tolerance. subscriptionDetection.hasStableCadence uses a
 * 15% band because it is looking for direct debits (30/31/30). A human habit is
 * looser — "every other week" really means 12–16 days — so we require the
 * MEDIAN ABSOLUTE DEVIATION of the gaps to stay within half the median gap.
 * That still rejects erratic one-off clusters while accepting real routines.
 */
export const CADENCE_MAD_RATIO = 0.5;

// ─── Types ────────────────────────────────────────────────────────────────────

/** Cadences we check in about. 'yearly' is deliberately absent — a yearly
 *  charge is a bill, not a habit. */
export type CheckinCadence = 'weekly' | 'biweekly' | 'monthly';

/** One transaction row as stored in `transactions` (only the columns we need). */
export interface CheckinTxn {
    merchant: string | null;
    amount: number | string | null;
    created_at: string;
    type: string | null;
    category: string | null;
}

export interface CheckinCandidate {
    /** Stable grouping key (lowercased canonical brand) — stored in atlas_checkins.merchant. */
    merchantKey: string;
    /** Display name (canonical brand, e.g. 'Tesco') — stored in atlas_checkins.merchant_label. */
    merchantLabel: string;
    cadence: CheckinCadence;
    /** Mean charge, 2dp, major currency units. */
    avgAmount: number;
    occurrences: number;
    /** avgAmount × observed monthly rate over the 90-day window, 2dp. */
    monthlyEstimate: number;
}

// ─── Exclusions ───────────────────────────────────────────────────────────────
//
// Local COPY of the internal-transfer predicate in _shared/merchantNudge.ts
// (itself a port of lib/merchantInsights.ts + lib/transactionFilters.ts
// isCountableSpend). Duplicated rather than imported because the original is
// module-private and merchantNudge.ts ships with the LIVE notify-merchant-nudge
// function — this file must not force a redeploy of that one. Keep in lockstep
// with lib/transactionFilters.ts::isCountableSpend.

const EXCLUDED_CATEGORIES = new Set(['savings', 'transfer', 'transfers', 'income', 'adjustment']);
const INTERNAL_NAME_RE =
    /(locked|unlock|withdraw|manual stash|auto[- ]?stash|round[- ]?up|top[- ]?up|transfer|savings?|stashed|pot top|goal contribution|reimburs)/i;

/** True when a row is an internal money-move / reconciliation, not real spend. */
export function isInternalRow(category: string | null, rawMerchant: string, normMerchant: string): boolean {
    const cat = (category ?? '').trim().toLowerCase();
    if (EXCLUDED_CATEGORIES.has(cat)) return true;
    if (INTERNAL_NAME_RE.test(cat)) return true;
    if (INTERNAL_NAME_RE.test(rawMerchant || '')) return true;
    if (INTERNAL_NAME_RE.test(normMerchant || '')) return true;
    return false;
}

// ─── Small numeric helpers ────────────────────────────────────────────────────

function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
}

/**
 * Map a median inter-charge gap onto a habit cadence, or null when it fits none.
 *
 * Bands are the SAME as subscriptionDetection.detectFrequency, minus that
 * function's `return 'monthly'` fallback — an out-of-band median (e.g. 3 days,
 * or 21 days) must be rejected outright, not silently reported as monthly.
 */
export function cadenceForMedianGap(medianGap: number): CheckinCadence | null {
    if (medianGap >= 5 && medianGap <= 9) return 'weekly';
    if (medianGap >= 12 && medianGap <= 18) return 'biweekly';
    if (medianGap >= 25 && medianGap <= 40) return 'monthly';
    return null;
}

/**
 * Habit cadence for a set of charge dates, or null when the rhythm is too
 * erratic (or lands outside every band).
 */
export function habitCadence(dates: Date[]): CheckinCadence | null {
    if (dates.length < 2) return null;
    const gaps = gapsInDays(dates);
    const med = median(gaps);
    const cadence = cadenceForMedianGap(med);
    if (cadence === null) return null;
    // Median absolute deviation — robust to one late/early visit.
    const mad = median(gaps.map((g) => Math.abs(g - med)));
    if (mad > med * CADENCE_MAD_RATIO) return null;
    return cadence;
}

/** Every amount within ±tolerancePct of the mean. */
export function amountsWithinBand(amounts: number[], tolerancePct: number): boolean {
    if (amounts.length === 0) return false;
    const mags = amounts.map((a) => Math.abs(a));
    const mean = mags.reduce((sum, a) => sum + a, 0) / mags.length;
    if (mean <= 0) return false;
    return mags.every((a) => Math.abs(a - mean) <= mean * tolerancePct);
}

// ─── Detection ────────────────────────────────────────────────────────────────

interface MerchantBucket {
    label: string;
    amounts: number[];
    dates: Date[];
    /** Raw merchant strings seen — fed to the subscription classifier so a
     *  membership product ("Deliveroo Plus") is recognised by its real name. */
    rawNames: string[];
}

/**
 * Rank every qualifying recurring-spend habit for ONE user's 90-day expense
 * history, best first.
 *
 * Gates, in order:
 *   1. type === 'expense' only; internal transfers / adjustments dropped.
 *   2. Group by canonical merchant (normalizeMerchant — 'TESCO EXPRESS 3492' → 'Tesco').
 *   3. ≥ MIN_OCCURRENCES (4) sightings inside the window.
 *   4. Cadence lands in a weekly / biweekly / monthly band with a tight-enough
 *      MAD (habitCadence).
 *   5. Every charge within ±25% of the mean.
 *   6. Mean charge ≥ 8 (major currency units).
 *   7. NOT a subscription per subscriptionDetection.classifyRecurringMerchant —
 *      we check in about habits, never about Netflix.
 *   8. Not in `excludeMerchantKeys` — merchants the user has already said "not
 *      now" to. Keys are the same lowercased canonical form as
 *      CheckinCandidate.merchantKey (and atlas_checkins.merchant), so the
 *      caller can pass dismissed rows' `merchant` values straight through.
 *
 * Ranked by monthlyEstimate desc, then occurrences desc, then merchantKey asc
 * (deterministic — same input always yields the same order).
 */
export function detectAtlasCheckins(
    txns: CheckinTxn[],
    now: Date,
    excludeMerchantKeys?: ReadonlySet<string>,
): CheckinCandidate[] {
    const windowStart = new Date(now.getTime() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
    const buckets = new Map<string, MerchantBucket>();

    for (const t of txns) {
        if ((t.type ?? '').trim().toLowerCase() !== 'expense') continue;

        const when = new Date(t.created_at);
        if (Number.isNaN(when.getTime())) continue;
        if (when < windowStart || when > now) continue;

        const amount = Math.abs(Number(t.amount));
        if (!Number.isFinite(amount) || amount <= 0) continue;

        const raw = t.merchant ?? '';
        const label = normalizeMerchant(raw);
        if (label === 'Unknown') continue;
        if (isInternalRow(t.category, raw, label)) continue;

        const key = label.trim().toLowerCase();
        const bucket = buckets.get(key);
        if (bucket) {
            bucket.amounts.push(amount);
            bucket.dates.push(when);
            bucket.rawNames.push(raw);
        } else {
            buckets.set(key, { label, amounts: [amount], dates: [when], rawNames: [raw] });
        }
    }

    const candidates: CheckinCandidate[] = [];

    for (const [key, bucket] of buckets.entries()) {
        // "Not now" has to stick: a merchant the user already dismissed must not
        // come back as the same candidate next cycle.
        if (excludeMerchantKeys?.has(key)) continue;

        const occurrences = bucket.amounts.length;
        if (occurrences < MIN_OCCURRENCES) continue;

        const cadence = habitCadence(bucket.dates);
        if (cadence === null) continue;

        if (!amountsWithinBand(bucket.amounts, AMOUNT_TOLERANCE_PCT)) continue;

        const avgAmount = round2(bucket.amounts.reduce((s, a) => s + a, 0) / occurrences);
        if (avgAmount < MIN_AVG_AMOUNT) continue;

        // Subscription veto. Test the canonical label AND the raw statement
        // strings: 'Deliveroo Plus' normalizes to 'Deliveroo Plus' but a bank
        // may write 'DELIVEROO PLUS *MEMBER', and MEMBERSHIP_TOKENS only fires
        // on the name it is given.
        const rows = bucket.dates.map((date, i) => ({ date, amount: bucket.amounts[i] }));
        const namesToTest = [bucket.label, ...new Set(bucket.rawNames.filter((n) => n && n.trim()))];
        if (namesToTest.some((name) => classifyRecurringMerchant(name, rows).isSubscription)) continue;

        // Observed monthly rate across the fixed 90-day window (same shape as
        // merchantNudge's `visits / (WINDOW_DAYS / 30)`). Conservative for users
        // whose history is shorter than the window — never over-states.
        const monthlyRate = occurrences / (WINDOW_DAYS / 30);
        candidates.push({
            merchantKey: key,
            merchantLabel: bucket.label,
            cadence,
            avgAmount,
            occurrences,
            monthlyEstimate: round2(avgAmount * monthlyRate),
        });
    }

    candidates.sort((a, b) =>
        b.monthlyEstimate - a.monthlyEstimate ||
        b.occurrences - a.occurrences ||
        a.merchantKey.localeCompare(b.merchantKey)
    );
    return candidates;
}

/** The single check-in worth sending this user, or null. */
export function pickBestAtlasCheckin(
    txns: CheckinTxn[],
    now: Date,
    excludeMerchantKeys?: ReadonlySet<string>,
): CheckinCandidate | null {
    return detectAtlasCheckins(txns, now, excludeMerchantKeys)[0] ?? null;
}

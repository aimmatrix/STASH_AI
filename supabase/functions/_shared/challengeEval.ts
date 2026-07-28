// supabase/functions/_shared/challengeEval.ts
//
// Server-side mirror of the pass/fail rule in lib/challenges.ts. It is a COPY,
// not an import: edge functions bundle only what lives under supabase/functions,
// the same reason _shared/runwayMath.ts mirrors lib/runway.ts.
//
// If you change `evaluateChallengeDay` in lib/challenges.ts, change it here in
// the same commit. The app and the evaluator disagreeing about whether Tuesday
// passed is the worst bug this feature can have — the roster is shared, so the
// disagreement is visible to the whole group.
//
// WHY THE SERVER EVALUATES AT ALL: a friend's client cannot read your
// transactions (and must not be able to). The only party that can compute
// everyone's day is the service role. That is also why `spent` is written here
// and never granted to `authenticated` — see 20260728160000_challenges.sql.
//
// KNOWN LIMITATION, same as _shared/runwayMath.ts: day boundaries here are UTC,
// while the app computes them in the user's local calendar (profiles carries no
// timezone column). A user far from UTC can see a day roll over up to a day
// early or late relative to the app. Fix the timezone column before scheduling
// this outside a UTC-ish user base.

export type ChallengeTemplate = 'no_spend' | 'daily_cap' | 'category_freeze' | 'make_it_last';

export interface ChallengeRow {
    id: string;
    creator_id: string;
    template: ChallengeTemplate;
    name: string;
    cap_amount: number | string | null;
    category: string | null;
    currency: string;
    start_date: string;
    end_date: string;
    status: string;
}

export interface MemberRow {
    challenge_id: string;
    user_id: string;
    status: string;
    runway_id: string | null;
    pct_remaining: number | string | null;
}

export interface SpendRow {
    user_id: string;
    amount: number | string | null;
    category: string | null;
    created_at: string;
    currency_code?: string | null;
    bank_account_id?: string | null;
    merchant?: string | null;
    description?: string | null;
}

export interface RunwayLite {
    id: string;
    user_id: string;
    starting_amount: number | string;
    currency: string;
    start_date: string;
    end_date: string;
    topups: { amount: number; date: string }[] | null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Mirrors lib/challenges.ts NO_SPEND_EXEMPT_CATEGORIES. */
const NO_SPEND_EXEMPT_CATEGORIES = new Set(['Bills', 'Housing', 'Health', 'Savings']);

/** Mirrors lib/transactionFilters.ts INTERNAL_TRANSFER_CATEGORIES. */
const INTERNAL_TRANSFER_CATEGORIES = new Set(['Manual Stash', 'Goal']);

const CARD_REPAYMENT_RE =
    /\bcredit[\s-]*card\s+(payment|repayment)\b|\bcard\s+repayment\b|\bpayment\s+to\s+(my\s+)?credit[\s-]*card\b/i;

/** Mirrors countsAsChallengeSpend in lib/challenges.ts. */
export function countsAsChallengeSpend(tx: SpendRow, currency: string): boolean {
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt >= 0) return false;
    if (tx.category === 'Adjustment') return false;
    if (tx.category && INTERNAL_TRANSFER_CATEGORIES.has(tx.category)) return false;
    if (tx.bank_account_id) {
        const text = `${tx.category ?? ''} ${tx.merchant ?? ''} ${tx.description ?? ''}`;
        if (CARD_REPAYMENT_RE.test(text)) return false;
        if (tx.currency_code && tx.currency_code.toUpperCase() !== currency.toUpperCase()) return false;
    }
    return true;
}

/** 'YYYY-MM-DD' → UTC midnight, or null for junk. */
export function parseDateUtc(value: string | null | undefined): Date | null {
    if (!value) return null;
    const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return Number.isNaN(d.getTime()) ? null : d;
}

export function toIsoDay(value: Date): string {
    return value.toISOString().slice(0, 10);
}

/** Inclusive list of 'YYYY-MM-DD' between two ISO days. Capped at 92 entries. */
export function daysBetween(startIso: string, endIso: string): string[] {
    const start = parseDateUtc(startIso);
    const end = parseDateUtc(endIso);
    if (!start || !end || end < start) return [];
    const out: string[] = [];
    for (let t = start.getTime(); t <= end.getTime() && out.length <= 92; t += MS_PER_DAY) {
        out.push(toIsoDay(new Date(t)));
    }
    return out;
}

export function dayNumber(challenge: ChallengeRow, dayIso: string): number {
    const start = parseDateUtc(challenge.start_date);
    const day = parseDateUtc(dayIso);
    if (!start || !day) return 0;
    return Math.round((day.getTime() - start.getTime()) / MS_PER_DAY) + 1;
}

function roundTo2(n: number): number {
    return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface DayVerdict {
    passed: boolean;
    spent: number;
}

/**
 * Mirrors evaluateChallengeDay in lib/challenges.ts.
 *
 * Generous at the edges on purpose: a day with no data passes. An empty day is
 * "nothing recorded", not "you failed", and this function must never invent a ❌
 * that the whole group can see.
 */
export function evaluateChallengeDay(opts: {
    template: ChallengeTemplate;
    capAmount?: number | string | null;
    category?: string | null;
    currency: string;
    spendRows: SpendRow[];
    day: string;
    pctRemaining?: number | null;
}): DayVerdict {
    const dayStart = parseDateUtc(opts.day);
    if (!dayStart) return { passed: true, spent: 0 };
    const dayEnd = new Date(dayStart.getTime() + MS_PER_DAY);

    if (opts.template === 'make_it_last') {
        // Explicit null check: Number(null) is 0, which is finite, so reading it
        // as "0% left" would mark every runway-less member ❌ in front of the
        // whole group. Mirrors lib/challenges.ts.
        if (opts.pctRemaining == null) return { passed: true, spent: 0 };
        const pct = Number(opts.pctRemaining);
        if (!Number.isFinite(pct)) return { passed: true, spent: 0 };
        return { passed: pct > 0, spent: 0 };
    }

    let total = 0;
    for (const row of opts.spendRows) {
        if (!countsAsChallengeSpend(row, opts.currency)) continue;
        const when = new Date(row.created_at);
        if (Number.isNaN(when.getTime())) continue;
        if (when < dayStart || when >= dayEnd) continue;

        if (opts.template === 'no_spend') {
            if (row.category && NO_SPEND_EXEMPT_CATEGORIES.has(row.category)) continue;
        } else if (opts.template === 'category_freeze') {
            if (!opts.category || row.category !== opts.category) continue;
        }
        total += Math.abs(Number(row.amount));
    }

    const spent = roundTo2(total);

    if (opts.template === 'daily_cap') {
        const cap = Number(opts.capAmount);
        if (!Number.isFinite(cap) || cap <= 0) return { passed: true, spent };
        return { passed: spent <= cap, spent };
    }

    return { passed: spent === 0, spent };
}

/**
 * Percent of a member's own runway still unspent as of the end of `dayIso`.
 * 0–100, or null when there is no runway to measure.
 *
 * This is the make_it_last ranking unit, and the reason mixed-wealth groups stay
 * fair: someone stretching £40 and someone stretching £400 are compared on the
 * same 0–100 scale, and the percentage discloses nothing about either amount.
 */
export function runwayPctRemaining(
    runway: RunwayLite | null | undefined,
    spendRows: SpendRow[],
    dayIso: string,
): number | null {
    if (!runway) return null;
    const start = parseDateUtc(runway.start_date);
    const day = parseDateUtc(dayIso);
    if (!start || !day) return null;
    const dayEnd = new Date(day.getTime() + MS_PER_DAY);

    const topups = Array.isArray(runway.topups) ? runway.topups : [];
    const landed = topups.reduce((sum, t) => {
        const when = parseDateUtc(t.date);
        const amount = Number(t.amount);
        if (!when || when > day || !Number.isFinite(amount) || amount <= 0) return sum;
        return sum + amount;
    }, 0);

    const available = Number(runway.starting_amount) + landed;
    if (!Number.isFinite(available) || available <= 0) return null;

    let spent = 0;
    for (const row of spendRows) {
        if (!countsAsChallengeSpend(row, runway.currency)) continue;
        const when = new Date(row.created_at);
        if (Number.isNaN(when.getTime())) continue;
        if (when < start || when >= dayEnd) continue;
        spent += Math.abs(Number(row.amount));
    }

    const pct = ((available - spent) / available) * 100;
    // Clamp: a blown runway is 0%, not a negative score. Nobody needs to see
    // "-40%" next to their name in front of their friends.
    return Math.max(0, Math.min(100, Math.round(pct * 10) / 10));
}

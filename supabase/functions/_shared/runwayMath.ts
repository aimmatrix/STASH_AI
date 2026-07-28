// supabase/functions/_shared/runwayMath.ts
//
// Server-side mirror of the subset of lib/runway.ts that notify-runway-daily
// needs. It is a COPY, not an import: edge functions bundle only what lives
// under supabase/functions, the same reason _shared/merchantNudge.ts mirrors
// lib/merchantInsights.ts.
//
// If you change the daily formula in lib/runway.ts, change it here too — the
// push and the dashboard quoting different numbers is exactly the class of bug
// lib/safeToSpend.ts was created to end.
//
// KNOWN LIMITATION (documented, not a bug to fix silently): the client computes
// day boundaries in the USER'S local timezone, but profiles carries no timezone
// column, so this file uses UTC days. A user far from UTC can therefore see the
// push roll over up to a day early or late relative to the app. This is why the
// cron ships UNSCHEDULED — see the function header.

export interface RunwayRow {
    id: string;
    user_id: string;
    starting_amount: number | string;
    currency: string;
    start_date: string;
    end_date: string;
    reason: string | null;
    status: string;
    topups: { amount: number; date: string }[] | null;
}

export interface SpendRow {
    amount: number | string | null;
    category: string | null;
    created_at: string;
    currency_code?: string | null;
    bank_account_id?: string | null;
    merchant?: string | null;
    description?: string | null;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Mirrors lib/transactionFilters.ts INTERNAL_TRANSFER_CATEGORIES. */
const INTERNAL_TRANSFER_CATEGORIES = new Set(['Manual Stash', 'Goal']);

const CARD_REPAYMENT_RE =
    /\bcredit[\s-]*card\s+(payment|repayment)\b|\bcard\s+repayment\b|\bpayment\s+to\s+(my\s+)?credit[\s-]*card\b/i;

/** Mirrors lib/transactionFilters.ts isCountableSpend + isForeignLinkedTxn. */
export function countsTowardRunway(tx: SpendRow, currency: string): boolean {
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt >= 0) return false;
    if (tx.category === 'Adjustment') return false;
    if (tx.category && INTERNAL_TRANSFER_CATEGORIES.has(tx.category)) return false;
    if (tx.bank_account_id) {
        const text = `${tx.category ?? ''} ${tx.merchant ?? ''} ${tx.description ?? ''}`;
        if (CARD_REPAYMENT_RE.test(text)) return false;
        // Foreign-currency linked rows can't be summed into a single-currency total.
        if (tx.currency_code && tx.currency_code.toUpperCase() !== currency.toUpperCase()) return false;
    }
    return true;
}

/** 'YYYY-MM-DD' → UTC midnight. Returns null for junk. */
export function parseDateUtc(value: string | null | undefined): Date | null {
    if (!value) return null;
    const m = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function startOfUtcDay(value: Date): Date {
    return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

function addUtcDays(value: Date, days: number): Date {
    return new Date(startOfUtcDay(value).getTime() + days * MS_PER_DAY);
}

function roundMoney(n: number, code: string): number {
    const f = code === 'OMR' ? 1000 : 100;
    return Math.round((n + Number.EPSILON) * f) / f;
}

export interface RunwayDailyFigure {
    /** The number to put in the push. 0 when there is nothing left to offer. */
    todaySafeToSpend: number;
    daysLeft: number;
    dayIndex: number;
    totalDays: number;
    remaining: number;
    currency: string;
}

/**
 * Today's runway figure. Mirrors computeRunwayState in lib/runway.ts: a
 * start-of-day allowance that today's spend drains, floored at 0.
 */
export function runwayDailyFigure(
    runway: RunwayRow,
    spendRows: SpendRow[],
    now: Date = new Date(),
): RunwayDailyFigure | null {
    const start = parseDateUtc(runway.start_date);
    const end = parseDateUtc(runway.end_date);
    if (!start || !end) return null;

    const today = startOfUtcDay(now);
    if (today > end) return null; // over — the client resolves the outcome

    const totalDays = Math.round((end.getTime() - start.getTime()) / MS_PER_DAY) + 1;
    const from = start > today ? start : today;
    const daysLeft = Math.max(0, Math.round((end.getTime() - from.getTime()) / MS_PER_DAY) + 1);
    if (daysLeft <= 0) return null;
    const dayIndex = Math.min(totalDays, Math.max(1, Math.round((today.getTime() - start.getTime()) / MS_PER_DAY) + 1));

    const currency = runway.currency;
    const topups = Array.isArray(runway.topups) ? runway.topups : [];
    const landed = topups.reduce((sum, t) => {
        const when = parseDateUtc(t.date);
        const amount = Number(t.amount);
        if (!when || when > today || !Number.isFinite(amount) || amount <= 0) return sum;
        return sum + amount;
    }, 0);
    const available = roundMoney(Number(runway.starting_amount) + landed, currency);

    const tomorrow = addUtcDays(today, 1);
    let spentTotal = 0;
    let spentToday = 0;
    for (const row of spendRows) {
        if (!countsTowardRunway(row, currency)) continue;
        const when = new Date(row.created_at);
        if (Number.isNaN(when.getTime())) continue;
        if (when < start || when >= tomorrow) continue;
        const abs = Math.abs(Number(row.amount));
        spentTotal += abs;
        if (when >= today) spentToday += abs;
    }

    const remaining = roundMoney(available - spentTotal, currency);
    const startOfDayRemaining = roundMoney(remaining + spentToday, currency);
    const allowance = startOfDayRemaining <= 0 ? 0 : roundMoney(startOfDayRemaining / daysLeft, currency);
    const todaySafeToSpend = Math.max(0, roundMoney(allowance - spentToday, currency));

    return { todaySafeToSpend, daysLeft, dayIndex, totalDays, remaining, currency };
}

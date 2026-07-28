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
// DAY BOUNDARIES (was a KNOWN LIMITATION, now handled): the client computes days
// in the USER'S local calendar. This file now does the same — `runwayDailyFigure`
// takes the user's `profiles.timezone` (IANA name) and resolves every day
// boundary through `localDateString`. A NULL timezone falls back to UTC, which is
// exactly the old behaviour, so nothing changes for a user until their app has
// written the column once (lib/timezoneSync.ts, added 20260728170000).
//
// The caller must thread the timezone through. Forgetting to is not an error the
// type system catches — the parameter defaults to null/UTC — so if you add a new
// caller, pass the profile's timezone.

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

// Formatters are not cheap to construct and this runs per transaction row, so
// they are memoised per zone. The map is bounded by the number of distinct
// timezones in the user base, which is at most a few hundred.
const DAY_FORMATTERS = new Map<string, Intl.DateTimeFormat>();

function buildDayFormatter(zone: string): Intl.DateTimeFormat {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: zone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    });
}

function dayFormatter(zone: string): Intl.DateTimeFormat {
    const cached = DAY_FORMATTERS.get(zone);
    if (cached) return cached;
    let fmt: Intl.DateTimeFormat;
    try {
        fmt = buildDayFormatter(zone);
    } catch {
        // Unknown/junk zone name → UTC. A user whose profile carries a zone we
        // cannot resolve gets the old behaviour, not an exception in a cron.
        fmt = DAY_FORMATTERS.get('UTC') ?? buildDayFormatter('UTC');
        DAY_FORMATTERS.set('UTC', fmt);
    }
    DAY_FORMATTERS.set(zone, fmt);
    return fmt;
}

/**
 * The calendar day `date` falls on in `tz`, as 'YYYY-MM-DD'.
 *
 * This is THE day boundary for everything server-side. Null/empty/unparseable
 * timezone → UTC. An invalid Date returns '' — every caller already skips rows
 * whose timestamp does not parse, and '' compares before any real ISO day.
 *
 * Deno ships full ICU, so 'en-CA' (which formats as YYYY-MM-DD) is safe here.
 * Kept identical to the copy in _shared/challengeEval.ts — see the parity test
 * in __tests__/serverLocalDay.test.ts.
 */
export function localDateString(date: Date, tz: string | null): string {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
    const zone = typeof tz === 'string' && tz.trim() ? tz.trim() : 'UTC';
    return dayFormatter(zone).format(date);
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
 *
 * `timezone` is the user's profiles.timezone (IANA name). Null → UTC.
 * Day boundaries — which day is "today", and which transactions landed on it —
 * are resolved in that zone so the push agrees with what the app is showing.
 */
export function runwayDailyFigure(
    runway: RunwayRow,
    spendRows: SpendRow[],
    now: Date = new Date(),
    timezone: string | null = null,
): RunwayDailyFigure | null {
    const start = parseDateUtc(runway.start_date);
    const end = parseDateUtc(runway.end_date);
    if (!start || !end) return null;

    // The user's local calendar day, pinned to a UTC anchor so all the day
    // arithmetic below (which is calendar arithmetic, not instant arithmetic)
    // stays exact across DST.
    const todayIso = localDateString(now, timezone);
    const today = parseDateUtc(todayIso);
    if (!today) return null;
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

    // Transactions are compared as LOCAL CALENDAR DAYS, not as instants against
    // UTC midnights: a 23:30 purchase in Los Angeles belongs to the LA day the
    // user saw it on, not to the UTC day it happens to fall in.
    const startIso = runway.start_date.slice(0, 10);
    let spentTotal = 0;
    let spentToday = 0;
    for (const row of spendRows) {
        if (!countsTowardRunway(row, currency)) continue;
        const when = new Date(row.created_at);
        if (Number.isNaN(when.getTime())) continue;
        const whenIso = localDateString(when, timezone);
        if (whenIso < startIso || whenIso > todayIso) continue;
        const abs = Math.abs(Number(row.amount));
        spentTotal += abs;
        if (whenIso === todayIso) spentToday += abs;
    }

    const remaining = roundMoney(available - spentTotal, currency);
    const startOfDayRemaining = roundMoney(remaining + spentToday, currency);
    const allowance = startOfDayRemaining <= 0 ? 0 : roundMoney(startOfDayRemaining / daysLeft, currency);
    const todaySafeToSpend = Math.max(0, roundMoney(allowance - spentToday, currency));

    return { todaySafeToSpend, daysLeft, dayIndex, totalDays, remaining, currency };
}

import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Each week's allowance as it was last seen during that week (review 2026-10-28 P3).
 *
 * The Monday line cannot rebuild last week's allowance from today's inputs: a balance
 * typed in by hand on Monday, a card refund, a transfer between two current accounts, a
 * new bill or a goal change would all rewrite what last week "kept" (review R4). The
 * spending side is fine: it comes from last week's transactions. So the dashboard records
 * the week's total every time it shows one, and on Monday the line uses the total last
 * seen during last week. Kept = that total − what was spent against it. Without a usable
 * record there is no Monday line (lib/safeToSpendTrend.ts deriveLastWeekResult).
 *
 * Two slots: the week being recorded now, and the one before it, so the first write of a
 * new week does not overwrite the record Monday needs to read.
 *
 * Currency (review R5): every entry says what currency its total is in, and is read only
 * for that same currency. The currency switch's Convert rescales the entries in the old
 * currency at the same rate as the transactions (convertSavedWeekTotals); a switch that
 * only relabels leaves them in the old currency, so they stop being read. An entry with
 * no currency (written before this field existed) is never read: its currency cannot be
 * proven, and a recap from a mismatched allowance would be wrong rather than missing.
 * The next dashboard load of that week replaces it with a tagged entry.
 *
 * Accepted gaps: the record is the LAST total seen, so money that arrived after the app was
 * last opened that week is not in it. Unlogged days are still counted at today's assumed
 * pace, which for manual-cash users follows the cash basis, so a balance edit can still move
 * that assumed part (never the logged spending). The record lives on this device only.
 */

export interface WeekTotalEntry {
    /** utils/calendarDays.ts localDayNumber of the week's first day. */
    weekStartDay: number;
    total: number;
    /** ISO code `total` is in. Absent on entries written before 2026-10-29: never read. */
    currency?: string;
}

export interface WeekTotalRecord {
    current?: WeekTotalEntry;
    previous?: WeekTotalEntry;
}

const KEY_PREFIX = 'stash:weekTotal:v1:';

function isEntry(v: unknown): v is WeekTotalEntry {
    const e = v as WeekTotalEntry | null;
    return !!e && Number.isFinite(e.weekStartDay) && Number.isFinite(e.total) && e.total >= 0;
}

function currencyKey(code: string | null | undefined): string | null {
    const c = typeof code === 'string' ? code.trim().toUpperCase() : '';
    return c ? c : null;
}

/** The record after seeing `total`, in `currency`, for the week starting `weekStartDay`. */
export function rememberWeekTotal(
    record: WeekTotalRecord | null | undefined,
    weekStartDay: number,
    total: number,
    currency: string | null | undefined,
): WeekTotalRecord {
    const rec = record ?? {};
    const code = currencyKey(currency);
    if (!Number.isFinite(weekStartDay) || !Number.isFinite(total) || total < 0 || !code) return rec;
    const entry: WeekTotalEntry = { weekStartDay, total, currency: code };
    const current = isEntry(rec.current) ? rec.current : undefined;
    if (!current || current.weekStartDay === weekStartDay) {
        return { ...(isEntry(rec.previous) ? { previous: rec.previous } : {}), current: entry };
    }
    // A clock set back can make an older week "current" again: keep the later one as previous
    // only when it really is the week before.
    return current.weekStartDay < weekStartDay ? { previous: current, current: entry } : { current: entry };
}

/**
 * The total last seen for the week starting `weekStartDay`, or null if it was never seen,
 * was recorded in another currency, or does not say its currency.
 */
export function recordedWeekTotal(
    record: WeekTotalRecord | null | undefined,
    weekStartDay: number,
    currency: string | null | undefined,
): number | null {
    const code = currencyKey(currency);
    if (!code) return null;
    for (const e of [record?.current, record?.previous]) {
        if (isEntry(e) && e.weekStartDay === weekStartDay) return currencyKey(e.currency) === code ? e.total : null;
    }
    return null;
}

/**
 * The record after the currency switch's Convert (context/CurrencyContext.tsx): entries
 * in `from` are rescaled by `rate` (the rate the transactions were converted at) and now
 * read as `to`. Entries in any other currency, or in none, are left as they are, so they
 * stay unread.
 */
export function convertWeekTotals(
    record: WeekTotalRecord | null | undefined,
    from: string,
    to: string,
    rate: number,
): WeekTotalRecord {
    const rec = record ?? {};
    const fromCode = currencyKey(from);
    const toCode = currencyKey(to);
    if (!fromCode || !toCode || !Number.isFinite(rate) || rate <= 0) return rec;
    const convert = (e: WeekTotalEntry | undefined): WeekTotalEntry | undefined =>
        isEntry(e) && currencyKey(e.currency) === fromCode ? { ...e, total: e.total * rate, currency: toCode } : e;
    const out: WeekTotalRecord = {};
    const current = convert(rec.current);
    const previous = convert(rec.previous);
    if (current) out.current = current;
    if (previous) out.previous = previous;
    return out;
}

export async function loadWeekTotals(userId: string): Promise<WeekTotalRecord | null> {
    try {
        const raw = await AsyncStorage.getItem(KEY_PREFIX + userId);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed as WeekTotalRecord : null;
    } catch {
        return null;
    }
}

export async function saveWeekTotals(userId: string, record: WeekTotalRecord): Promise<void> {
    try {
        await AsyncStorage.setItem(KEY_PREFIX + userId, JSON.stringify(record));
    } catch {
        // Losing a record only means next Monday has no line.
    }
}

/**
 * Convert this user's saved weekly allowances with the rest of their money. Never throws:
 * if it cannot run, the entries stay in the old currency and are simply not read.
 */
export async function convertSavedWeekTotals(userId: string, from: string, to: string, rate: number): Promise<void> {
    const record = await loadWeekTotals(userId);
    if (!record) return;
    await saveWeekTotals(userId, convertWeekTotals(record, from, to, rate));
}

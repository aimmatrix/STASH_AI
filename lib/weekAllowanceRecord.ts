import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Each week's allowance as it was last seen during that week (review 2026-10-28 P3).
 *
 * The Monday line reconstructs last week from today's inputs (lib/safeToSpendTrend.ts
 * deriveYesterday), so a balance typed in by hand on Monday, a new bill or a goal change
 * would rewrite what last week "kept". The spending side is fine: it comes from last
 * week's transactions. Only the allowance is today's guess, so the dashboard records the
 * week's total every time it shows one, and on Monday the line uses the total last seen
 * during last week instead. Kept = that total − what was spent against it.
 *
 * Two slots: the week being recorded now, and the one before it, so the first write of a
 * new week does not overwrite the record Monday needs to read.
 *
 * Accepted gaps: the record is the LAST total seen, so money that arrived after the app was
 * last opened that week is not in it. Unlogged days are still counted at today's assumed
 * pace, which for manual-cash users follows the cash basis, so a balance edit can still move
 * that assumed part (never the logged spending).
 */

export interface WeekTotalEntry {
    /** utils/calendarDays.ts localDayNumber of the week's first day. */
    weekStartDay: number;
    total: number;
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

/** The record after seeing `total` for the week starting `weekStartDay`. */
export function rememberWeekTotal(record: WeekTotalRecord | null | undefined, weekStartDay: number, total: number): WeekTotalRecord {
    const rec = record ?? {};
    if (!Number.isFinite(weekStartDay) || !Number.isFinite(total) || total < 0) return rec;
    const entry = { weekStartDay, total };
    const current = isEntry(rec.current) ? rec.current : undefined;
    if (!current || current.weekStartDay === weekStartDay) {
        return { ...(isEntry(rec.previous) ? { previous: rec.previous } : {}), current: entry };
    }
    // A clock set back can make an older week "current" again: keep the later one as previous
    // only when it really is the week before.
    return current.weekStartDay < weekStartDay ? { previous: current, current: entry } : { current: entry };
}

/** The total last seen for the week starting `weekStartDay`, or null if it was never seen. */
export function recordedWeekTotal(record: WeekTotalRecord | null | undefined, weekStartDay: number): number | null {
    for (const e of [record?.current, record?.previous]) {
        if (isEntry(e) && e.weekStartDay === weekStartDay) return e.total;
    }
    return null;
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
        // Losing a record only means next Monday falls back to the reconstruction.
    }
}

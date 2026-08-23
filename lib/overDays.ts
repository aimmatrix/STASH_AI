// lib/overDays.ts
//
// Consecutive "over allowance" day tracker — the trigger behind the
// recalibration card. Deliberately NOT a guilt mechanic: nothing here is
// surfaced until the chain is long enough that the PLAN is provably wrong
// (RECALIBRATE_THRESHOLD), at which point the app offers to fix the plan.
//
// Storage mirrors lib/loggingStreak.ts: AsyncStorage-only (resets on
// reinstall — acceptable, this is a nudge, not a record), per-user key,
// local-calendar-day keys via toDateString(), DST-safe "yesterday" via
// setDate(getDate() - 1). Never throws.
//
// ─── STATE MACHINE ───────────────────────────────────────────────────────────
//
// Why this file exists at all: recordOverDayObservation() is called REPEATEDLY
// during the day (every dashboard refresh) with a partial view of the day, and
// a day can FLIP. At noon the user is under allowance; by 9pm they are over.
// Spend normally only grows, so a day flips under → over and stays there.
// (It CAN drop — deleting or editing down a mis-logged transaction — and the
// day then stays counted as over. Deliberate: un-counting would need the whole
// day's history, and the worst case is the recalibration offer arriving a day
// early, which is an offer, not an accusation.)
//
// The blob therefore tracks TWO dates:
//   date          — the last day ANY observation was recorded (over or under)
//   lastOverDate  — the last day that was COUNTED as an over-day
// Without lastOverDate we cannot distinguish "today already counted as over"
// from "today seen, currently under", and the count would double-increment on
// the second over-observation of the same day.
//
// Transitions, given today T and calendar-yesterday Y:
//
//   obs.wasOver === true
//     lastOverDate === T   → today is ALREADY counted. Do not increment.
//                            Overwrite the tail of recentSpent/recentAllowance
//                            with the latest values (spend grows during the
//                            day, so the newest read is the truest one).
//     lastOverDate === Y   → chain continues. count + 1, push values.
//     otherwise            → chain restarts. count = 1, arrays reset to
//                            just this day's values.
//     (arrays are capped to the most recent RECENT_CAP entries)
//
//   obs.wasOver === false
//     No mid-day reset. A partial day that currently looks under says nothing
//     — it may still flip over tonight. We only reset once a full day has
//     elapsed under allowance, i.e. lastOverDate is neither T nor Y:
//     lastOverDate ∈ {T, Y} → keep count untouched, just stamp date = T.
//     otherwise             → chain genuinely broke, clear the blob.
//
// The "yesterday was over, today ends under" case needs no special handling:
// the count is preserved through today, and the NEXT over-day's
// continue-or-restart check runs against ITS yesterday (the under day), whose
// lastOverDate no longer matches — so the chain restarts at 1. Correct.
//
// getOverDaysState() applies the same staleness rule read-only: a chain whose
// lastOverDate is older than yesterday is dead, and returns null so callers
// hide the card without needing to know the rules.

import AsyncStorage from '@react-native-async-storage/async-storage';

export const OVER_DAYS_KEY = '@stashai:over_days';
export const RECAL_SNOOZE_KEY = '@stashai:recal_snooze';

/** Over-days in a row before the app offers to recalibrate the plan. */
export const RECALIBRATE_THRESHOLD = 3;

/** How many over-days of spend/allowance values we keep for the card's average. */
const RECENT_CAP = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

/** One dashboard-refresh observation of the current day. */
export interface OverDayObservation {
    wasOver: boolean;
    spent: number;
    allowance: number;
}

export interface OverDaysState {
    /** Last day any observation was recorded (local toDateString()). */
    date: string;
    /** Consecutive over-days. */
    count: number;
    /** Spend on each of the last up-to-3 over-days, oldest first. */
    recentSpent: number[];
    /** Allowance on each of the last up-to-3 over-days, oldest first. */
    recentAllowance: number[];
    /**
     * Last day COUNTED as an over-day. Distinguishes "today counted as over"
     * from "today seen but currently under" — see the state machine above.
     */
    lastOverDate: string;
}

// ─── helpers ─────────────────────────────────────────────────────────────────

/**
 * Calendar-based yesterday string — DST-safe.
 * setDate(getDate() - 1) rather than subtracting a fixed 24h, so a 23h or 25h
 * DST day never skips or repeats a calendar day. Same idiom as loggingStreak.
 */
function calendarYesterdayStr(): string {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    return y.toDateString();
}

function overDaysKey(userId: string): string {
    return `${OVER_DAYS_KEY}:${userId}`;
}

function snoozeKey(userId: string): string {
    return `${RECAL_SNOOZE_KEY}:${userId}`;
}

function emptyState(date: string): OverDaysState {
    return { date, count: 0, recentSpent: [], recentAllowance: [], lastOverDate: '' };
}

function toNumberArray(v: unknown): number[] {
    if (!Array.isArray(v)) return [];
    return v.filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
}

/** Parse a stored blob defensively — corrupt/partial data reads as "nothing stored". */
function parseState(raw: string | null): OverDaysState | null {
    if (!raw) return null;
    try {
        const p = JSON.parse(raw) as Partial<OverDaysState>;
        if (!p || typeof p !== 'object') return null;
        return {
            date: typeof p.date === 'string' ? p.date : '',
            count: typeof p.count === 'number' && Number.isFinite(p.count) ? p.count : 0,
            recentSpent: toNumberArray(p.recentSpent),
            recentAllowance: toNumberArray(p.recentAllowance),
            lastOverDate: typeof p.lastOverDate === 'string' ? p.lastOverDate : '',
        };
    } catch {
        return null; // corrupt → treat as fresh
    }
}

// ─── write path ──────────────────────────────────────────────────────────────

/**
 * Record one observation of TODAY's spend against TODAY's allowance.
 *
 * Safe to call on every dashboard refresh: idempotent per calendar day for the
 * count, while still tracking the growing spend figure. Never throws — on any
 * storage failure it returns a zeroed state so callers simply show nothing.
 *
 * See the state machine comment at the top of the file for the exact rules;
 * the mid-day under → over flip is the reason this is not a one-liner.
 */
export async function recordOverDayObservation(
    userId: string,
    obs: OverDayObservation,
): Promise<OverDaysState> {
    const todayStr = new Date().toDateString();
    if (!userId) return emptyState(todayStr);

    try {
        const key = overDaysKey(userId);
        const yesterdayStr = calendarYesterdayStr();
        const stored = parseState(await AsyncStorage.getItem(key));

        const spent = Number.isFinite(obs.spent) ? obs.spent : 0;
        const allowance = Number.isFinite(obs.allowance) ? obs.allowance : 0;

        if (obs.wasOver) {
            let next: OverDaysState;

            if (stored && stored.lastOverDate === todayStr) {
                // Today already counted. Refresh the tail values only — spend
                // grows through the day, so the newest read supersedes.
                const recentSpent = stored.recentSpent.slice();
                const recentAllowance = stored.recentAllowance.slice();
                if (recentSpent.length === 0) recentSpent.push(spent);
                else recentSpent[recentSpent.length - 1] = spent;
                if (recentAllowance.length === 0) recentAllowance.push(allowance);
                else recentAllowance[recentAllowance.length - 1] = allowance;
                next = { ...stored, date: todayStr, recentSpent, recentAllowance };
            } else {
                // First over-observation today: continue the chain if yesterday
                // was over, otherwise restart it (loggingStreak's rule).
                const continues = !!stored && stored.lastOverDate === yesterdayStr;
                const baseSpent = continues && stored ? stored.recentSpent : [];
                const baseAllowance = continues && stored ? stored.recentAllowance : [];
                next = {
                    date: todayStr,
                    count: (continues && stored ? stored.count : 0) + 1,
                    recentSpent: [...baseSpent, spent].slice(-RECENT_CAP),
                    recentAllowance: [...baseAllowance, allowance].slice(-RECENT_CAP),
                    lastOverDate: todayStr,
                };
            }

            await AsyncStorage.setItem(key, JSON.stringify(next));
            return next;
        }

        // ── under-allowance observation ──────────────────────────────────────
        if (!stored) return emptyState(todayStr);

        const chainAlive = stored.lastOverDate === todayStr || stored.lastOverDate === yesterdayStr;
        if (!chainAlive) {
            // A full day elapsed under allowance — the chain really did break.
            await AsyncStorage.removeItem(key);
            return emptyState(todayStr);
        }

        // Still live: never reset on a partial day. Just stamp that we looked.
        if (stored.date !== todayStr) {
            const next: OverDaysState = { ...stored, date: todayStr };
            await AsyncStorage.setItem(key, JSON.stringify(next));
            return next;
        }
        return stored;
    } catch {
        return emptyState(todayStr);
    }
}

// ─── read path ───────────────────────────────────────────────────────────────

/**
 * READ-ONLY accessor — never mutates. Returns the live chain, or null when
 * nothing is stored or the chain is stale (last over-day older than
 * yesterday), so callers can hide the card without knowing the rules.
 */
export async function getOverDaysState(userId: string): Promise<OverDaysState | null> {
    if (!userId) return null;
    try {
        const stored = parseState(await AsyncStorage.getItem(overDaysKey(userId)));
        if (!stored || stored.count <= 0) return null;
        const todayStr = new Date().toDateString();
        const yesterdayStr = calendarYesterdayStr();
        if (stored.lastOverDate === todayStr || stored.lastOverDate === yesterdayStr) return stored;
        return null; // chain broken
    } catch {
        return null;
    }
}

/** Mean spend across the tracked over-days — the "reality" number on the card. */
export function avgRecentOverSpend(state: OverDaysState): number {
    const values = state?.recentSpent;
    if (!Array.isArray(values) || values.length === 0) return 0;
    const total = values.reduce((sum, n) => sum + (Number.isFinite(n) ? n : 0), 0);
    return total / values.length;
}

// ─── snooze ──────────────────────────────────────────────────────────────────

/** "Not now" — hide the recalibration offer for `days` (default a week). */
export async function snoozeRecalibration(userId: string, days = 7): Promise<void> {
    if (!userId) return;
    try {
        const until = Date.now() + Math.max(0, days) * DAY_MS;
        await AsyncStorage.setItem(snoozeKey(userId), String(until));
    } catch { /* never propagate */ }
}

export async function isRecalibrationSnoozed(userId: string): Promise<boolean> {
    if (!userId) return false;
    try {
        const raw = await AsyncStorage.getItem(snoozeKey(userId));
        if (!raw) return false;
        const until = Number(raw);
        if (!Number.isFinite(until)) return false;
        return until > Date.now();
    } catch {
        return false;
    }
}

// ─── reset ───────────────────────────────────────────────────────────────────

/**
 * Clear the chain — called once the user has actually changed their budget,
 * so the new plan is judged from a clean slate rather than inheriting the
 * old plan's over-days.
 */
export async function resetOverDays(userId: string): Promise<void> {
    if (!userId) return;
    try {
        await AsyncStorage.removeItem(overDaysKey(userId));
    } catch { /* never propagate */ }
}

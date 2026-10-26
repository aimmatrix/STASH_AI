/**
 * lib/plan/firstUseAha.ts
 *
 * The day-1 "aha" (BUILD-SPEC H4): after the first saved scan or expense, Home's
 * card shows the daily number before and after, "£33.28 → £30.10 a day", so the
 * person sees their own spending move their own number.
 *
 * Pure. It says something only when it is true and cause-and-effect is plain:
 *  · the plan still has a daily figure (not a shortfall or a missing plan);
 *  · the action counted at least one row that was not already in the balance
 *    (a scan of history changes nothing, and says so in the card's own words);
 *  · the action is recent (24 h), so the drop is the spending the card reports
 *    and not a week of drift; an action with no recorded time says nothing;
 *  · the "before" was taken on the same local day as the action: the plan's
 *    figure drifts as days pass, and a snapshot from yesterday would credit the
 *    person's spending with a change that was only the calendar (a snapshot with
 *    no recorded time cannot be checked, so it says nothing);
 *  · the figure fell by at least a penny.
 */

import { calendarDaysBetween } from '../../utils/calendarDays';
import type { FirstAction } from './firstUse';

/** The action is "the first one" for a day; after that the card goes back to its plain sentence. */
export const AHA_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface AhaNumbers {
    before: number;
    after: number;
}

export interface AhaInput {
    /** The daily number Home first showed (FirstUseState.dailyBefore); null when it was not recorded. */
    dailyBefore: number | null | undefined;
    /** When dailyBefore was taken (FirstUseState.dailyBeforeAt, ISO); null when it was not recorded. */
    dailyBeforeAt?: string | null;
    /** The plan's daily number now (usePlanWeek.daily). */
    dailyAfter: number | null | undefined;
    /** usePlanWeek.kind: only 'estimate' carries a daily figure. */
    kind: 'estimate' | 'shortfall' | 'missing' | string;
    action: Pick<FirstAction, 'count' | 'alreadyCounted' | 'at'> | null;
    now: number;
}

const cents = (amount: number) => Math.round(amount * 100);

export function ahaNumbers({ dailyBefore, dailyBeforeAt, dailyAfter, kind, action, now }: AhaInput): AhaNumbers | null {
    if (!action || kind !== 'estimate') return null;
    if (typeof dailyBefore !== 'number' || !Number.isFinite(dailyBefore)) return null;
    if (typeof dailyAfter !== 'number' || !Number.isFinite(dailyAfter)) return null;
    if (action.count <= action.alreadyCounted) return null; // history only: the plan did not move
    const at = Date.parse(action.at);
    if (!Number.isFinite(at)) return null;
    const age = now - at;
    if (age < -5 * 60 * 1000 || age > AHA_WINDOW_MS) return null;
    // The "before" and the action must share a local calendar day (DST-safe day arithmetic).
    const takenAt = typeof dailyBeforeAt === 'string' ? Date.parse(dailyBeforeAt) : NaN;
    if (!Number.isFinite(takenAt)) return null;
    if (calendarDaysBetween(new Date(takenAt), new Date(at)) !== 0) return null;
    if (cents(dailyAfter) >= cents(dailyBefore)) return null;
    return { before: dailyBefore, after: dailyAfter };
}

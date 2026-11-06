// lib/goalCoach/recoveryDate.ts
//
// A suggested new date for a goal whose date has passed ("New date" on the
// Goals tab, components/GoalNewDateSheet). Pure: nothing here reads a clock, a
// network or storage. The caller passes the user's LOCAL calendar day.
//
// A suggestion is only ever made from evidence the person can recognise:
//
//   'plan'         They agreed a plan (amount + schedule). The date is when that
//                  amount, paid on that schedule from its next due date, covers
//                  what is left. It reuses lib/goalCoach/schedule.ts, so it can
//                  never disagree with the finish date the plan itself shows. A
//                  planned amount is NEVER raised to fit a date.
//   'recent_pace'  No usable plan, but a documented evidence window: at least
//                  3 contributions on distinct local days, the first and last at
//                  least 28 days apart, all within the last 90 days. The pace is
//                  the window's net total divided by the window's length (first
//                  contribution day to today, both counted), so a long quiet
//                  stretch since the last deposit lowers the pace instead of
//                  being ignored. One deposit, two deposits, or three on the
//                  same day are not a pace.
//   'none'         Anything else (including a reached goal, a date beyond the
//                  5 year cap, or a plan that is a trigger rather than a
//                  schedule and has no history to learn from). No date, no
//                  pace claim.
//
// A suggested date is always strictly after today.

import { dayKeyFromNumber, dayNumberFromKey } from '../../utils/calendarDays';
import {
    isScheduledCadence,
    nthContributionDate,
    projectFinish,
    storedDateToKey,
    toMinor,
    type PlanCadence,
} from './schedule';

/** The shortest run of distinct saving days that counts as a pace. */
export const RECENT_PACE_MIN_DAYS = 3;
/** How far apart the first and last of those days must be. */
export const RECENT_PACE_MIN_SPAN_DAYS = 28;
/** Only contributions from the last this-many days are evidence. */
export const RECENT_PACE_LOOKBACK_DAYS = 90;
/** The furthest date ever suggested. Beyond it there is no honest estimate. */
export const MAX_SUGGESTED_HORIZON_DAYS = 5 * 365;

/** A contribution as stored (goal_contributions), in the goal's currency. */
export interface RecoveryContribution {
    amount: number;
    /** timestamptz or a 'YYYY-MM-DD' key; read back as the LOCAL day. */
    createdAt: string;
    /** Taken back since; only the net counts. */
    withdrawnAmount?: number | null;
    /** Set when the whole contribution was taken back: it never counts. */
    fullyWithdrawnAt?: string | null;
}

export interface RecoveryPlan {
    /** Per contribution, in the goal's currency (major units). */
    amount: number;
    cadence: PlanCadence;
    /** First scheduled day; null for 'when_paid'. */
    firstDueDate: string | null;
}

export interface RecoveryInput {
    goal: { target: number; saved: number; currency: string };
    /** The viewer's active plan, if any. */
    plan?: RecoveryPlan | null;
    /** The viewer's own contribution history; null/undefined = unknown. */
    contributions?: readonly RecoveryContribution[] | null;
    /** The user's LOCAL calendar day, 'YYYY-MM-DD'. */
    todayKey: string;
}

export type RecoverySuggestion =
    | { basis: 'plan'; dateKey: string; amount: number; cadence: Exclude<PlanCadence, 'when_paid'> }
    | { basis: 'recent_pace'; dateKey: string; windowDays: number; savingDays: number }
    | { basis: 'none'; dateKey: null };

const NONE: RecoverySuggestion = { basis: 'none', dateKey: null };

/** The 'YYYY-MM-DD' day number `today + days` as a key, or null past the cap. */
function withinHorizon(todayNum: number, finishNum: number): string | null {
    if (finishNum <= todayNum) return null;
    if (finishNum - todayNum > MAX_SUGGESTED_HORIZON_DAYS) return null;
    return dayKeyFromNumber(finishNum);
}

function fromPlan(
    plan: RecoveryPlan,
    remainingMinor: number,
    currency: string,
    todayNum: number,
): RecoverySuggestion | 'unusable' {
    const amountMinor = toMinor(plan.amount, currency);
    if (!(amountMinor > 0) || !isScheduledCadence(plan.cadence)) return 'unusable';
    const first = plan.firstDueDate;
    if (!first || dayNumberFromKey(first) === null) return 'unusable';
    const cadence = plan.cadence;

    const projection = projectFinish({ remainingMinor, amountMinor, firstDueKey: first, cadence });
    if (!projection) return NONE; // decades away at this amount

    // The first scheduled day on or after today: where the agreed pace resumes.
    let start = -1;
    for (let k = 0; k < 2000; k++) {
        if ((dayNumberFromKey(nthContributionDate(first, cadence, k)) as number) >= todayNum) { start = k; break; }
    }
    if (start < 0) return NONE;

    let last = start + projection.contributions - 1;
    let finishNum = dayNumberFromKey(nthContributionDate(first, cadence, last)) as number;
    // The goal's date has to be a future day: when the last payment falls today,
    // the date is the following scheduled day.
    if (finishNum <= todayNum) {
        last += 1;
        finishNum = dayNumberFromKey(nthContributionDate(first, cadence, last)) as number;
    }
    const dateKey = withinHorizon(todayNum, finishNum);
    return dateKey ? { basis: 'plan', dateKey, amount: plan.amount, cadence } : NONE;
}

function fromRecentPace(
    contributions: readonly RecoveryContribution[],
    remainingMinor: number,
    currency: string,
    todayNum: number,
): RecoverySuggestion {
    const earliest = todayNum - RECENT_PACE_LOOKBACK_DAYS;
    const days = new Set<number>();
    let totalMinor = 0;
    for (const c of contributions) {
        if (c.fullyWithdrawnAt) continue;
        const net = (Number(c.amount) || 0) - (Number(c.withdrawnAmount) || 0);
        const netMinor = toMinor(net, currency);
        if (!(netMinor > 0)) continue;
        const key = storedDateToKey(c.createdAt);
        const dayNum = key === null ? null : dayNumberFromKey(key);
        if (dayNum === null || dayNum < earliest || dayNum > todayNum) continue;
        days.add(dayNum);
        totalMinor += netMinor;
    }
    if (days.size < RECENT_PACE_MIN_DAYS) return NONE;
    const sorted = [...days].sort((a, b) => a - b);
    const first = sorted[0];
    if (sorted[sorted.length - 1] - first < RECENT_PACE_MIN_SPAN_DAYS) return NONE;

    const windowDays = todayNum - first + 1;
    const daysNeeded = Math.max(1, Math.ceil((remainingMinor * windowDays) / totalMinor));
    const dateKey = withinHorizon(todayNum, todayNum + daysNeeded);
    return dateKey ? { basis: 'recent_pace', dateKey, windowDays, savingDays: days.size } : NONE;
}

export function suggestRecoveryDate(input: RecoveryInput): RecoverySuggestion {
    const todayNum = dayNumberFromKey(input.todayKey);
    if (todayNum === null) return NONE;

    const { currency } = input.goal;
    const remainingMinor = toMinor(input.goal.target, currency) - toMinor(input.goal.saved, currency);
    if (!(remainingMinor > 0)) return NONE; // reached, or no target: nothing to recover

    if (input.plan && input.plan.amount > 0) {
        const fromAgreedPlan = fromPlan(input.plan, remainingMinor, currency, todayNum);
        if (fromAgreedPlan !== 'unusable') return fromAgreedPlan;
    }
    if (input.contributions && input.contributions.length > 0) {
        return fromRecentPace(input.contributions, remainingMinor, currency, todayNum);
    }
    return NONE;
}

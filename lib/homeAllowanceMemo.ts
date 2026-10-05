// lib/homeAllowanceMemo.ts
//
// What the toast after a logged expense needs to know before it spends ~10 queries
// on a fresh plan snapshot (lib/planSheetState.loadPlanSheetSnapshot): CAN this
// expense take today over its number? Only then is there anything to say ("£15 over
// today. Tap for your comeback plan."): the comeback offer needs today's spend to be
// over the day's allowance (lib/spendPlans.comebackOffer) and is never offered in
// stretch mode.
//
// The answer comes from the figures Home already read: useDashboardData notes them
// here after every successful fetch. In memory only, keyed by user, so nothing
// outlives the app or leaks to another account (the persisted dashboard cache is
// neither). The check is ONE-WAY on purpose: it only ever says "cannot matter" when
// that is certain, and every doubt reads as "may matter" so the snapshot loads exactly
// as before. Doubts: no note, another user's note, a note from another local day, an
// old note, a note that predates the previous logged expense (a fast second log, so
// the note cannot include the first one), a different currency, non-finite figures.
// The amount is added in full even if the engine would not count it, which can only
// make the check stricter.

import { isSameLocalDay } from './localDay';

export interface HomeAllowanceNote {
    userId: string;
    /** When the dashboard fetch that produced these figures STARTED (ms): everything committed before it is included. */
    startedAt: number;
    /** Today's full allowance (the engine's dailyAllowance). */
    dailyAllowance: number;
    /** Today's spend so far (the engine's todaySpending). */
    todaySpending: number;
    currencySymbol: string;
    isStretchMode: boolean;
}

/** A note older than this is not trusted: other spend (bank sync, Atlas, another device) may have landed. */
export const HOME_ALLOWANCE_NOTE_MAX_AGE_MS = 10 * 60 * 1000;

let note: HomeAllowanceNote | null = null;
let lastLoggedAt = 0;

export function rememberHomeAllowance(next: HomeAllowanceNote): void {
    note = next;
}

export function resetHomeAllowanceMemo(): void {
    note = null;
    lastLoggedAt = 0;
}

/**
 * Call once per logged expense. false = this expense cannot leave today over its
 * number, so the post-log plan snapshot is not worth reading; true = it may (or we
 * cannot tell), so read it.
 */
export function loggedExpenseMayTakeTodayOver(args: {
    userId: string;
    /** Positive magnitude of the expense just logged. */
    amount: number;
    currencySymbol: string;
    now?: number;
}): boolean {
    const now = args.now ?? Date.now();
    const previousLogAt = lastLoggedAt;
    lastLoggedAt = now;

    const n = note;
    if (!n || n.userId !== args.userId) return true;
    if (!isSameLocalDay(n.startedAt, now) || now - n.startedAt > HOME_ALLOWANCE_NOTE_MAX_AGE_MS) return true;
    // The note must include the previous expense this toast announced; otherwise
    // todaySpending is short by that amount.
    if (n.startedAt < previousLogAt) return true;
    if (n.currencySymbol !== args.currencySymbol) return true;
    // No comeback is ever offered in stretch mode: nothing to say however much is spent.
    if (n.isStretchMode) return false;
    if (![n.dailyAllowance, n.todaySpending, args.amount].every(Number.isFinite)) return true;
    // Strictly under: the comeback needs today to be over by more than half a minor unit.
    return !(n.todaySpending + Math.max(0, args.amount) < n.dailyAllowance);
}

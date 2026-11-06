// hooks/useReminderRecord.ts
//
// A tapped saving reminder opens the goal with `?record=1`
// (lib/goalPlanReminders.goalSavingReminderRoute). This runs that once:
//
//   1. wait until the goal is on screen (the screen has loaded it);
//   2. re-read the goal and plan (`decide`), never trusting the push;
//   3. open the review sheet prefilled with what is due, or, when the goal is
//      complete, gone or has nothing due, leave the normal screen alone;
//   4. clear the param so a re-render or coming back to the screen can't reopen it.
//
// It never records anything: the sheet is a review, and "Record savings" there
// is the only thing that writes. Leaving `record` off the URL and opening again
// (another reminder tap while the screen is mounted) runs it again.

import { useEffect, useRef } from 'react';
import { Analytics } from '../lib/analytics';
import type { ReminderRecordDecision } from '../lib/goalDetailModel';

export interface UseReminderRecordArgs {
    /** The raw `record` search param. Only '1' does anything. */
    param: string | undefined;
    /** The loaded goal's id; null until the screen has the goal. */
    goalId: string | null;
    /** Fresh reads in, decision out. */
    decide: () => Promise<ReminderRecordDecision>;
    /** Open the review sheet with this amount (goal currency). */
    open: (prefill: number) => void;
    /** Remove `record` from the route params. */
    clearParam: () => void;
    /** Analytics only. */
    isShared?: boolean;
}

export function useReminderRecord({ param, goalId, decide, open, clearParam, isShared = false }: UseReminderRecordArgs): void {
    const handled = useRef(false);
    const mounted = useRef(true);
    // The latest callbacks, so the effect depends only on the param and the goal.
    const latest = useRef({ decide, open, clearParam });
    latest.current = { decide, open, clearParam };

    useEffect(() => {
        mounted.current = true;
        return () => { mounted.current = false; };
    }, []);

    useEffect(() => {
        if (param !== '1') {
            // The param is gone (cleared, or a normal visit): the next tap may run again.
            handled.current = false;
            return;
        }
        if (!goalId || handled.current) return;
        handled.current = true;
        void (async () => {
            let decision: ReminderRecordDecision;
            try {
                decision = await latest.current.decide();
            } catch {
                decision = { open: false, reason: 'no_goal' };
            }
            if (!mounted.current) return;
            Analytics.goalReminderOpened({ outcome: decision.open ? 'review' : decision.reason, is_shared: isShared });
            if (decision.open) latest.current.open(decision.prefill);
            latest.current.clearParam();
        })();
    }, [param, goalId, isShared]);
}

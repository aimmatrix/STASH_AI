// components/catchUp/CatchUpHomeController.tsx
//
// Mounted ONCE at the app root (app/_layout.tsx, beside Quick Expense). It:
//   1. reads the catch-up state once (foundation status, days credited, the scanner's
//      draft, this visit's session) and publishes it for Home's row, freshness line
//      and sheet (hooks/useCatchUpHome.ts), so nothing is loaded three times;
//   2. listens for "an expense / a reviewed scan was saved" from the existing flows
//      (lib/catchUpSaveEvents.ts) and turns each into a check-in fact
//      (lib/catchUpRecorder.ts). Saves from anywhere count: Home, shake, Siri.
//
// Flag off: renders nothing and creates no hooks, listeners or timers.

import React, { useEffect, useRef } from 'react';
import { publishCatchUpHome, useCatchUpHome } from '../../hooks/useCatchUpHome';
import { isCatchUpPilotEnabled } from '../../lib/featureFlags';
import { subscribeCatchUpFlowEvents } from '../../lib/catchUpSaveEvents';
import { setDeclaredNoSpendDays } from '../../lib/catchUpNoSpendDays';
import { emitDashboardInvalidate } from '../../lib/offlineEvents';
import { noteFactSynced, processCatchUpFlowEvent } from '../../lib/catchUpRecorder';
import { trackCatchUpQueueDrained } from '../../lib/catchUpTelemetry';

export function CatchUpHomeController(): React.ReactElement | null {
    if (!isCatchUpPilotEnabled()) return null;
    return <Active />;
}

function Active(): null {
    const home = useCatchUpHome();
    const { status, userId, session } = home;

    // Publish after every change; withdraw on unmount (sign-out, flag off, hot reload).
    useEffect(() => {
        publishCatchUpHome(home);
    });
    useEffect(() => () => publishCatchUpHome(null), []);

    const { enabled, recordCatchUp, undoCatchUp, supersedeNoSpendForDate } = status;
    useEffect(() => {
        if (!enabled || !userId) return undefined;
        return subscribeCatchUpFlowEvents((event) => {
            void processCatchUpFlowEvent(event, { userId, recordCatchUp, undoCatchUp, supersedeNoSpendForDate });
        });
    }, [enabled, userId, recordCatchUp, undoCatchUp, supersedeNoSpendForDate]);

    // A fact that was saved on this phone only has now reached the server: the sheet stops saying "will sync".
    const waiting = session?.outcome != null && !session.outcome.factSynced && !session.outcome.factFailed;
    useEffect(() => {
        if (userId && waiting && status.pendingCount === 0) noteFactSynced(userId);
    }, [userId, waiting, status.pendingCount]);

    // Analytics `catchup_synced`: the foundation's queue just emptied, so a completion that was reported as "saved on this
    // phone" may now be confirmed. Observed from outside lib/catchUp/**; the helper checks each fact's stored sync state.
    const wasPending = useRef<{ userId: string | null; count: number }>({ userId: null, count: 0 });
    useEffect(() => {
        // Another login's count is not this account's: a switch starts from nothing waiting.
        const before = wasPending.current.userId === userId ? wasPending.current.count : 0;
        if (userId && before > 0 && status.pendingCount === 0) trackCatchUpQueueDrained(userId);
        wasPending.current = { userId, count: userId ? status.pendingCount : 0 };
    }, [userId, status.pendingCount]);

    // Spending that landed from another source (Siri, another device, the bank) ended these "Nothing spent" claims on
    // display; end them for real too. Idempotent on the server, the day keeps its credit, and nothing is recorded:
    // an automatic or background row never earns credit.
    const endedKey = status.endedBySpendingDates.join(',');
    const endedAsked = useRef<{ userId: string | null; dates: Set<string> }>({ userId: null, dates: new Set() });
    useEffect(() => {
        if (!enabled || !userId || !status.ready) return;
        if (endedAsked.current.userId !== userId) endedAsked.current = { userId, dates: new Set() };
        for (const date of status.endedBySpendingDates) {
            if (endedAsked.current.dates.has(date)) continue;
            endedAsked.current.dates.add(date);
            void supersedeNoSpendForDate(date).catch(() => endedAsked.current.dates.delete(date));
        }
        // keyed by the dates' content: a new array with the same days is not a change
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enabled, userId, status.ready, endedKey, supersedeNoSpendForDate]);

    // The money calculations read the declared "nothing spent" days (lib/catchUpNoSpendDays.ts). When the set
    // changes (a declaration, its undo, or later spending ending it) Home's figure is recomputed.
    const declared = status.declaredNoSpendDates;
    const declaredKey = declared.join(',');
    useEffect(() => {
        // Not ready (account just changed, still reading): nothing is declared, never the previous login's days.
        const live = enabled && !!userId && status.ready;
        if (setDeclaredNoSpendDays(live ? userId : null, live ? declared : [])) emitDashboardInvalidate('catchup-no-spend');
        // `declared` is keyed by its content: a new array with the same days is not a change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enabled, userId, status.ready, declaredKey]);
    useEffect(() => () => { setDeclaredNoSpendDays(null, []); }, []);

    return null;
}

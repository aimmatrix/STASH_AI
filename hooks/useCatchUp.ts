// hooks/useCatchUp.ts
//
// Home's side of the daily catch-up (logging habit plan, docs/strategy/logging-habit-plan-2026-11-03.md):
// today's check-in facts, the "Catch up today" row's state, and the sheet's open/close, including a
// request made by a reminder tap or a link before Home mounted (takeCatchUpOpenRequest on mount).
//
// Everything is behind catchUpEnabled(): with the flag off the hook reads and writes no
// check-in, subscribes to nothing and reports `enabled: false`, so Home is exactly what it was.
//
// After a qualifying check-in (any kind but a balance check) today's reminder is stood down through
// loggingReminder's own cancelTodaysLoggingReminder, once per day per account. Nothing here can
// throw into Home.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { CatchUpCompletion } from '../components/CatchUpSheet';
import {
    catchUpEnabled,
    catchUpRowState,
    expensesSavedOn,
    hasRealSpendOnDay,
    latestCatchUpOn,
    loadCatchUpFacts,
    subscribeCheckInChanges,
    type CatchUpRowState,
} from '../lib/catchUp';
import { subscribeCatchUpOpen, takeCatchUpOpenRequest, type CatchUpEntry } from '../lib/catchUpEvents';
import type { CheckInFact } from '../lib/checkIns';
import { localDayKey } from '../lib/firstDaysGate';
import { cancelTodaysLoggingReminder } from '../lib/loggingReminder';

interface SpendRow {
    amount?: number | string | null;
    created_at?: string | null;
    merchant?: string | null;
    description?: string | null;
}

interface Options {
    userId: string | null | undefined;
    /** Home's recent transactions; null until the dashboard has loaded. */
    transactions: readonly SpendRow[] | null | undefined;
}

interface OpenState {
    entry: CatchUpEntry;
    day: string;
    /** "Add more": open on the default state even though today is already done. A reminder or link
     *  that arrives after the catch-up was done opens on what was done (factual), not on a second ask. */
    addMore: boolean;
}

export interface UseCatchUp {
    enabled: boolean;
    /** The facts have been read once, so the row can say open or done without flickering. */
    ready: boolean;
    rowState: CatchUpRowState;
    visible: boolean;
    entry: CatchUpEntry;
    /** Local 'YYYY-MM-DD' the sheet is about. */
    day: string;
    hasSpending: boolean;
    spendingKnown: boolean;
    initialCompletion: CatchUpCompletion | null;
    /** This day's "Nothing today" / "All spending added", if one is already recorded (so the sheet never writes a second). */
    declared: CatchUpCompletion | null;
    open: (entry: CatchUpEntry, opts?: { day?: string; addMore?: boolean }) => void;
    close: () => void;
}

/** What an already-finished catch-up on `day` says, from today's facts. Exported for tests. */
export function completionFromFacts(facts: readonly CheckInFact[], day: string): CatchUpCompletion | null {
    // A no-spend declared today for another date is not this day's claim.
    const relevant = facts.filter((f) => f.kind !== 'no_spend' || f.targetDay === day);
    const latest = latestCatchUpOn(relevant, day);
    if (!latest || latest.kind === 'balance_checked') return null;
    const undoable = latest.kind === 'no_spend' || latest.kind === 'up_to_date';
    return {
        kind: latest.kind,
        ...(latest.kind === 'expense_saved' ? { count: Math.max(1, expensesSavedOn(relevant, day)) } : {}),
        ...(undoable ? { opId: latest.opId } : {}),
        sync: latest.syncState,
    };
}

export function useCatchUp({ userId, transactions }: Options): UseCatchUp {
    const enabled = catchUpEnabled();
    const [today, setToday] = useState(() => localDayKey(new Date()));
    const [facts, setFacts] = useState<readonly CheckInFact[]>([]);
    const [ready, setReady] = useState(false);
    const [state, setState] = useState<OpenState | null>(null);
    const reminderStoodDownFor = useRef<string | null>(null);

    // The local day rolls over while the app sits in the background.
    useEffect(() => {
        if (!enabled) return;
        const sub = AppState.addEventListener('change', (status) => {
            if (status === 'active') setToday(localDayKey(new Date()));
        });
        return () => sub.remove();
    }, [enabled]);

    const loadSeq = useRef(0);
    const reload = useCallback(async () => {
        if (!enabled || !userId) return;
        const seq = ++loadSeq.current;
        try {
            const next = await loadCatchUpFacts(userId, today, today);
            if (seq !== loadSeq.current) return;
            setFacts(next);
        } catch {
            // The row simply stays as it was.
        } finally {
            if (seq === loadSeq.current) setReady(true);
        }
    }, [enabled, userId, today]);

    useEffect(() => {
        setFacts([]);
        setReady(false);
        void reload();
    }, [reload]);

    useEffect(() => {
        if (!enabled || !userId) return;
        return subscribeCheckInChanges(userId, () => { void reload(); });
    }, [enabled, userId, reload]);

    const rowState = catchUpRowState(facts, today);

    // A qualifying check-in today: the reminder has nothing left to ask. Once per day per account.
    useEffect(() => {
        if (!enabled || !userId || rowState !== 'done') return;
        const key = `${userId}:${today}`;
        if (reminderStoodDownFor.current === key) return;
        reminderStoodDownFor.current = key;
        void cancelTodaysLoggingReminder(userId).catch(() => {});
    }, [enabled, userId, today, rowState]);

    const open = useCallback((entry: CatchUpEntry, opts?: { day?: string; addMore?: boolean }) => {
        if (!catchUpEnabled()) return;
        setState({ entry, day: opts?.day ?? localDayKey(new Date()), addMore: opts?.addMore === true });
    }, []);
    const close = useCallback(() => setState(null), []);

    // Requests from a reminder tap, a link or the freshness line; and one made before Home mounted.
    useEffect(() => {
        if (!enabled) return;
        const take = () => {
            const request = takeCatchUpOpenRequest();
            if (request) open(request.entry, { day: request.day });
        };
        take();
        return subscribeCatchUpOpen(take);
    }, [enabled, open]);

    const day = state?.day ?? today;
    const hasSpending = useMemo(() => hasRealSpendOnDay(transactions, day), [transactions, day]);
    const initialCompletion = useMemo(
        () => (state && !state.addMore && day === today && (state.entry === 'reminder' || state.entry === 'deep_link')
            ? completionFromFacts(facts, day)
            : null),
        [state, day, today, facts],
    );

    const declared = useMemo(() => {
        // Only the undoable declarations: a later saved spend must not hide an earlier "Nothing today".
        const completion = completionFromFacts(facts.filter((f) => f.kind === 'no_spend' || f.kind === 'up_to_date'), day);
        return completion && completion.opId ? completion : null;
    }, [facts, day]);

    return {
        enabled,
        ready,
        rowState,
        visible: state !== null,
        entry: state?.entry ?? 'home_row',
        day,
        hasSpending,
        spendingKnown: transactions != null,
        initialCompletion,
        declared,
        open,
        close,
    };
}

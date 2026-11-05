import { fetchBillSchedule } from '../lib/billScheduleStore';
import { reserveBills, type BillSchedule } from '../lib/billReserves';
import { catchUpEnabled, dayKeyOf, loadDeclaredNoSpendDayNumbers, subscribeCheckInChanges } from '../lib/catchUp';
// hooks/useRunway.ts
//
// Binds the pure runway math (lib/runway.ts) to the user's data. One hook, used
// by the dashboard widget, the detail screen and the spending-tab row, so those
// three can never show different numbers.
//
// Deliberately a plain hook rather than a root provider: a root provider that
// outlives sign-out leaks the previous account's data (see the recurring
// "root provider survives sign-out" gotcha), and the runway surfaces are few
// enough that a per-screen fetch keyed on userId is simpler and safer.
//
// End-of-runway resolution is LAZY. The end date routinely passes while the app
// is closed, so nothing can hang off a timer: every load checks whether the
// active runway is over, closes it with the right outcome, and hands the caller
// a `finale` to render once.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { withDeadline } from '../lib/withDeadline';
import { Analytics } from '../lib/analytics';
import {
    biggestLeak,
    claimedTopupIds,
    computeRunwayState,
    dayMoneyRanOut,
    findUnclaimedIncome,
    parseRunwayDate,
    transactionWindowStart,
    tighterPerDaySuggestion,
    toRunwayDate,
    type RunwayOutcome,
    type RunwayRecord,
    type RunwayState,
    type RunwayTxn,
} from '../lib/runway';
import {
    addRunwayTopup,
    closeRunway,
    createRunway,
    fetchActiveRunway,
    getDeclinedTopupIds,
    markTopupDeclined,
    resolveExpiredRunway,
    updateRunwayEndDate,
    type CreateRunwayInput,
} from '../lib/runwayStore';
import { translateUiString } from '../lib/i18n/translationStore';

/** The one-time end-of-runway moment, surfaced once then acknowledged. */
export interface RunwayFinale {
    runway: RunwayRecord;
    outcome: RunwayOutcome;
    state: RunwayState;
    /** For a ran_out finale: "Day 8 of 11". null when it never ran dry. */
    ranOutOnDay: number | null;
    /** "Biggest leak: £31 takeaway." */
    leak: { category: string; amount: number } | null;
    /** "Next time: £2/day tighter." 0 when they made it. */
    tighterPerDay: number;
    /** Money left over — the "stash it in a goal?" nudge amount. */
    leftOver: number;
}

export interface UseRunway {
    runway: RunwayRecord | null;
    state: RunwayState | null;
    /**
     * The transaction rows `state` was computed from, so a surface that needs a
     * different view of the same data (the detail screen's day-by-day strip)
     * derives it from the identical set rather than re-querying and risking a
     * strip that disagrees with the headline.
     */
    transactions: RunwayTxn[];
    /** True until this user's first load settles. A refresh never raises it:
     *  the last settled result stays on screen until the new one lands. */
    loading: boolean;
    error: string | null;
    /** Income that landed mid-stretch and hasn't been offered as a top-up yet. */
    pendingTopup: RunwayTxn | null;
    /** Set once when a runway ends; clear it with `dismissFinale`. */
    finale: RunwayFinale | null;
    refresh: () => Promise<void>;
    start: (input: Omit<CreateRunwayInput, 'userId'>) => Promise<RunwayRecord | null>;
    acceptTopup: (txn: RunwayTxn) => Promise<boolean>;
    declineTopup: (txn: RunwayTxn) => Promise<void>;
    setEndDate: (endDate: Date) => Promise<boolean>;
    abandon: () => Promise<boolean>;
    dismissFinale: () => void;
}

const EMPTY_TXNS: RunwayTxn[] = [];

export function useRunway(userId: string | null | undefined, currencyCode: string): UseRunway {
    const [runway, setRunway] = useState<RunwayRecord | null>(null);
    const [transactions, setTransactions] = useState<RunwayTxn[]>(EMPTY_TXNS);
    const [declinedIds, setDeclinedIds] = useState<ReadonlySet<string>>(() => new Set());
    const [finale, setFinale] = useState<RunwayFinale | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [schedule, setSchedule] = useState<BillSchedule | null>(null);
    // Days declared "Nothing today" (flag loggingCatchUp; undefined = none, and always undefined with the flag off).
    const [declaredDays, setDeclaredDays] = useState<ReadonlySet<number> | undefined>(undefined);

    // Guards a slow load from applying over a newer one (userId change, refresh).
    const genRef = useRef(0);
    // The finale is a once-per-runway moment; this stops a refresh re-showing it.
    const finaleShownRef = useRef<string | null>(null);

    // `loading` is raised only for a user's FIRST load (initial state, and the
    // reset effect below on a user switch) — never by a refresh. Every surface
    // gates on `loading && !state`, which for a user with no runway is true for
    // the whole fetch, so a refresh that raised it unmounted the dashboard's
    // "start a runway" card on every pull, focus and data change, and the card
    // under it jumped into its slot until the fetch landed.
    const load = useCallback(async () => {
        const gen = ++genRef.current;
        if (!userId) {
            setRunway(null);
            setTransactions(EMPTY_TXNS);
            setLoading(false);
            return;
        }
        try {
            // Every read below is a supabase-js call with no timeout of its own;
            // a hung request would otherwise pin `loading` forever (the dashboard
            // spinner class — see lib/withDeadline.ts).
            const active = await withDeadline(fetchActiveRunway(userId, true));
            if (gen !== genRef.current) return;

            if (!active) {
                setError(null);
                setSchedule(null);
                setRunway(null);
                setTransactions(EMPTY_TXNS);
                return;
            }

            // Only rows inside the runway window are ever needed, so the query is
            // bounded by start_date rather than pulling the user's whole history.
            const start = transactionWindowStart(active) ?? new Date();
            const { data: txnRows, error: txnError } = await withDeadline(supabase
                .from('transactions')
                // currency_code + bank_account_id let the shared filter drop
                // foreign-currency LINKED rows, exactly as safe-to-spend does.
                .select('id, amount, category, created_at, currency_code, bank_account_id, merchant, description, exclude_from_budget')
                .eq('user_id', userId)
                .gte('created_at', start.toISOString())
                .order('created_at', { ascending: false }));

            if (gen !== genRef.current) return;

            if (txnError) throw txnError;
            const bills = await withDeadline(fetchBillSchedule(userId));
            if (gen !== genRef.current) return;
            const txns = (txnRows ?? []) as RunwayTxn[];
            const declined = await withDeadline(getDeclinedTopupIds(userId, active.id));
            if (gen !== genRef.current) return;

            const now = new Date();
            const declared = await loadDeclaredNoSpendDayNumbers(userId, dayKeyOf(start), now);
            if (gen !== genRef.current) return;
            const computed = computeRunwayState({ runway: active, transactions: txns, now, declaredNoSpendDays: declared, billReserve: reserveBills(bills, active.currency, parseRunwayDate(active.end_date)!, now, txns) });

            // Lazy end-of-runway resolution — the end date may have passed while
            // the app was closed, so this is the only place it can happen.
            if (computed.isExpired && computed.pendingOutcome) {
                const outcome = await resolveExpiredRunway(active, computed.remaining);
                if (gen !== genRef.current) return;
                if (outcome) {
                    if (finaleShownRef.current !== active.id) {
                        finaleShownRef.current = active.id;
                        setFinale({
                            runway: active,
                            outcome,
                            state: computed,
                            ranOutOnDay: outcome === 'ran_out' ? dayMoneyRanOut(active, txns) : null,
                            leak: biggestLeak(active, txns, now),
                            tighterPerDay: tighterPerDaySuggestion(computed),
                            leftOver: Math.max(0, computed.remaining),
                        });
                        Analytics.runwayCompleted({
                            outcome,
                            days: computed.totalDays,
                            pct_left: computed.available > 0
                                ? Math.round((computed.remaining / computed.available) * 100)
                                : 0,
                        });
                    }
                    // The runway is closed now — there is no active one left.
                    setRunway(null);
                    setTransactions(EMPTY_TXNS);
                    return;
                }
            }

            setSchedule(bills);
            setDeclaredDays(declared);
            setError(null);
            setRunway(active);
            setTransactions(txns);
            setDeclinedIds(declined);
        } catch (err) {
            if (gen === genRef.current) setError(translateUiString('Could not update your bills and spending. Refresh before using this estimate.'));
            console.warn('[runway] load failed:', err);
        } finally {
            if (gen === genRef.current) setLoading(false);
        }
    }, [userId]);

    useEffect(() => {
        setRunway(null); setTransactions(EMPTY_TXNS); setSchedule(null); setDeclaredDays(undefined); setError(null); setLoading(true);
        void load();
    }, [load]);

    const state = useMemo(
        () => (runway && schedule && !error ? computeRunwayState({ runway, transactions, declaredNoSpendDays: declaredDays,
            billReserve: reserveBills(schedule, runway.currency, parseRunwayDate(runway.end_date)!, new Date(), transactions) }) : null),
        [runway, transactions, schedule, error, declaredDays],
    );

    // A "Nothing today" (or its Undo) changes the declared days without touching the runway rows:
    // re-read just those, so the card updates at once. Flag off: never subscribes.
    useEffect(() => {
        if (!catchUpEnabled() || !userId || !runway) return;
        let alive = true;
        const reread = async () => {
            const startDay = dayKeyOf(transactionWindowStart(runway) ?? new Date());
            const next = await loadDeclaredNoSpendDayNumbers(userId, startDay);
            if (alive) setDeclaredDays(next);
        };
        const off = subscribeCheckInChanges(userId, () => { void reread(); });
        return () => { alive = false; off(); };
    }, [userId, runway]);

    const pendingTopup = useMemo(() => {
        if (!runway || runway.status !== 'active') return null;
        const handled = new Set<string>([...claimedTopupIds(runway), ...declinedIds]);
        return findUnclaimedIncome(transactions, runway, handled)[0] ?? null;
    }, [runway, transactions, declinedIds]);

    const start = useCallback(async (input: Omit<CreateRunwayInput, 'userId'>) => {
        if (!userId) return null;
        const created = await createRunway({ ...input, userId, currency: input.currency || currencyCode });
        if (created) {
            setRunway(created);
            void load();
        }
        return created;
    }, [userId, currencyCode, load]);

    const acceptTopup = useCallback(async (txn: RunwayTxn) => {
        if (!runway) return false;
        const when = new Date(txn.created_at as string);
        const updated = await addRunwayTopup(
            runway.id,
            {
                amount: Math.abs(Number(txn.amount)),
                date: toRunwayDate(Number.isNaN(when.getTime()) ? new Date() : when),
                transaction_id: txn.id ?? null,
            },
            runway.currency,
        );
        if (!updated) return false;
        setRunway(updated);
        Analytics.runwayTopup({ amount: Math.abs(Number(txn.amount)) });
        return true;
    }, [runway]);

    const declineTopup = useCallback(async (txn: RunwayTxn) => {
        if (!runway || !userId || !txn.id) return;
        await markTopupDeclined(userId, runway.id, txn.id);
        setDeclinedIds(prev => new Set([...prev, txn.id!]));
    }, [runway, userId]);

    const setEndDate = useCallback(async (endDate: Date) => {
        if (!runway) return false;
        const updated = await updateRunwayEndDate(runway.id, endDate);
        if (!updated) return false;
        setRunway(updated);
        await load();
        return true;
    }, [runway, load]);

    const abandon = useCallback(async () => {
        if (!runway) return false;
        const ok = await closeRunway(runway.id, 'abandoned');
        if (!ok) return false;
        Analytics.runwayAbandoned({
            days: state?.totalDays ?? 0,
            day_index: state?.dayIndex ?? 0,
        });
        setRunway(null);
        setTransactions(EMPTY_TXNS);
        return true;
    }, [runway, state]);

    const dismissFinale = useCallback(() => setFinale(null), []);

    return {
        runway,
        state,
        transactions,
        loading,
        error,
        pendingTopup,
        finale,
        refresh: load,
        start,
        acceptTopup,
        declineTopup,
        setEndDate,
        abandon,
        dismissFinale,
    };
}

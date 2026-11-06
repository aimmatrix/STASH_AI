import { fetchBillSchedule } from '../lib/billScheduleStore';
import { reserveBills, type BillSchedule } from '../lib/billReserves';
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
import { DeviceEventEmitter } from 'react-native';
import { supabase } from '../lib/supabase';
import { withDeadline } from '../lib/withDeadline';
import { getDeclaredNoSpendDays, useDeclaredNoSpendDays } from '../lib/catchUpNoSpendDays';
import { Analytics } from '../lib/analytics';
import {
    biggestLeak,
    claimedTopupIds,
    computeRunwayState,
    dayMoneyRanOut,
    findUnclaimedIncome,
    canStillConfirmBalance,
    outcomeToStore,
    parseRunwayDate,
    transactionWindowStart,
    tighterPerDaySuggestion,
    toRunwayDate,
    type RunwayEndResult,
    type RunwayEvidence,
    type RunwayRecord,
    type RunwayState,
    type RunwayTxn,
} from '../lib/runway';
import {
    addRunwayTopup,
    closeRunway,
    createRunway,
    fetchActiveRunway,
    fetchUnseenEndedRunway,
    getDeclinedTopupIds,
    markFinaleSeen,
    markTopupDeclined,
    recordEndedOutcome,
    resolveExpiredRunway,
    updateRunwayEndDate,
    type CreateRunwayInput,
} from '../lib/runwayStore';
import { translateUiString } from '../lib/i18n/translationStore';
import { CHECK_IN_MERCHANT, fetchLastCheckInAt } from '../lib/balanceCheckIn';
import { DASHBOARD_INVALIDATE_EVENT } from '../lib/offlineEvents';

/** The one-time end-of-runway moment, surfaced once then acknowledged. */
export interface RunwayFinale {
    runway: RunwayRecord;
    /**
     * made_it / ran_out only with complete evidence (lib/runway.ts
     * assessRunwayEvidence); 'unknown' otherwise. Never inferred from inactivity.
     */
    outcome: RunwayEndResult;
    evidence: RunwayEvidence | null;
    /** An unknown result can still be settled by checking the balance. False once the window has passed. */
    canCheckBalance: boolean;
    state: RunwayState;
    /** For a ran_out finale: "Day 8 of 11". null when history does not establish it. */
    ranOutOnDay: number | null;
    /** "Biggest category: £31 Eating out." (ran_out only; null otherwise.) */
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
    /** Closes the moment AND records "summary seen" on this device. */
    dismissFinale: () => void;
    /**
     * "Check my balance": closes the moment WITHOUT marking it seen. After the
     * person's next balance check-in the runway is re-evaluated; if that settles
     * how it went, the resolved finale is shown once.
     */
    deferFinale: () => void;
}

const EMPTY_TXNS: RunwayTxn[] = [];

/** Runways whose "your stretch ended" summary a mounted hook already took. */
const claimedEndedSummaries = new Set<string>();

/** Users whose "ended while away" lookup has run this app session. The lookup is a
 *  network read for every user with no active runway, so it runs once per session
 *  (and again after a balance check-in), never on every load. */
const endedLookupDone = new Set<string>();

/** userId -> runway id whose finale was deferred by "Check my balance". */
const deferredForCheckIn = new Map<string, string>();

/** Test hook: forget the per-session state above. */
export function __resetRunwayEndedSessionForTests(): void {
    claimedEndedSummaries.clear();
    endedLookupDone.clear();
    deferredForCheckIn.clear();
}

/** Check-in timestamps: rows already in the window, plus this device's own record
 *  (a no-change check-in writes no row). Never throws. */
async function collectCheckIns(userId: string, txns: RunwayTxn[]): Promise<string[]> {
    const out: string[] = [];
    for (const t of txns) {
        if (t.merchant === CHECK_IN_MERCHANT && t.created_at) out.push(new Date(t.created_at).toISOString());
    }
    try {
        const last = await fetchLastCheckInAt(userId);
        if (last) out.push(last);
    } catch {
        /* rows alone are enough; a missing marker can only make the result 'unknown' */
    }
    return out;
}

function buildFinale(
    runway: RunwayRecord,
    outcome: RunwayEndResult,
    state: RunwayState,
    txns: RunwayTxn[],
    now: Date,
): RunwayFinale {
    const ranOut = outcome === 'ran_out';
    return {
        runway,
        outcome,
        evidence: state.endEvidence,
        canCheckBalance: outcome === 'unknown' && canStillConfirmBalance(runway, now),
        state,
        // A run-out day is shown only when the history establishes it.
        ranOutOnDay: ranOut ? dayMoneyRanOut(runway, txns) : null,
        leak: ranOut ? biggestLeak(runway, txns, now) : null,
        tighterPerDay: ranOut ? tighterPerDaySuggestion(state) : 0,
        leftOver: outcome === 'made_it' ? Math.max(0, state.endRemaining ?? state.remaining) : 0,
    };
}

/** The finale for a runway that was closed while the user was away. */
async function buildEndedFinale(userId: string, runway: RunwayRecord): Promise<RunwayFinale | null> {
    const start = transactionWindowStart(runway) ?? new Date();
    const { data, error } = await supabase
        .from('transactions')
        .select('id, amount, category, type, created_at, currency_code, bank_account_id, merchant, description, exclude_from_budget')
        .eq('user_id', userId)
        .gte('created_at', start.toISOString())
        .order('created_at', { ascending: false });
    if (error) return null;
    const txns = (data ?? []) as RunwayTxn[];
    const now = new Date();
    const checkIns = await collectCheckIns(userId, txns);
    const state = computeRunwayState({ runway, transactions: txns, now, noSpendDays: getDeclaredNoSpendDays(userId), balanceCheckIns: checkIns });
    const result = state.pendingOutcome ?? 'unknown';
    return buildFinale(runway, result, state, txns, now);
}

export function useRunway(userId: string | null | undefined, currencyCode: string): UseRunway {
    const [runway, setRunway] = useState<RunwayRecord | null>(null);
    const [transactions, setTransactions] = useState<RunwayTxn[]>(EMPTY_TXNS);
    const [declinedIds, setDeclinedIds] = useState<ReadonlySet<string>>(() => new Set());
    const [finale, setFinale] = useState<RunwayFinale | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [schedule, setSchedule] = useState<BillSchedule | null>(null);
    // Catch-up check-ins: days declared "nothing spent" (undefined with the flag off, so nothing changes).
    const declaredNoSpend = useDeclaredNoSpendDays(userId);

    // Guards a slow load from applying over a newer one (userId change, refresh).
    const genRef = useRef(0);
    // The finale is a once-per-runway moment; this stops a refresh re-showing it.
    const finaleShownRef = useRef<string | null>(null);

    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);
    const userRef = useRef(userId);
    userRef.current = userId;

    // Show the "your stretch ended" moment for a runway that was closed while the
    // person was away. Best-effort: a failure here must never touch the card
    // (no error state, no loading).
    const lookUpEndedSummary = useCallback(async (uid: string) => {
        try {
            const ended = await withDeadline(fetchUnseenEndedRunway(uid));
            if (!ended || !mountedRef.current || userRef.current !== uid) return;
            // Several screens mount this hook at once (dashboard card, /runway);
            // the first to claim a runway's summary shows it, so it never opens
            // twice on top of itself.
            if (finaleShownRef.current === ended.id || claimedEndedSummaries.has(ended.id)) return;
            claimedEndedSummaries.add(ended.id);
            const f = await withDeadline(buildEndedFinale(uid, ended));
            if (!f || !mountedRef.current || userRef.current !== uid) {
                claimedEndedSummaries.delete(ended.id);
                return;
            }
            finaleShownRef.current = ended.id;
            setFinale(f);
        } catch (endedErr) {
            console.warn('[runway] ended-summary lookup failed:', endedErr);
        }
    }, []);

    // After "Check my balance" and a saved check-in: re-evaluate the deferred
    // runway. Resolved (made_it / ran_out) -> show that finale once. Still unknown
    // -> the person has had their chance; mark it seen and say nothing more.
    const reevaluateDeferred = useCallback(async (uid: string) => {
        const runwayId = deferredForCheckIn.get(uid);
        if (!runwayId) return;
        deferredForCheckIn.delete(uid); // claim synchronously: other mounted hooks skip it
        try {
            const ended = await withDeadline(fetchUnseenEndedRunway(uid));
            if (!ended || ended.id !== runwayId) return;
            const f = await withDeadline(buildEndedFinale(uid, ended));
            if (!f) return;
            if (f.outcome === 'unknown') {
                void markFinaleSeen(uid, ended.id);
                return;
            }
            if (!mountedRef.current || userRef.current !== uid) return;
            finaleShownRef.current = ended.id;
            setFinale(f);
        } catch (err) {
            console.warn('[runway] post-check-in re-evaluation failed:', err);
        }
    }, []);

    useEffect(() => {
        if (!userId) return;
        const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, (payload?: { reason?: string }) => {
            if (payload?.reason === 'balance-checkin') void reevaluateDeferred(userId);
        });
        return () => sub.remove();
    }, [userId, reevaluateDeferred]);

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
                // A runway that ended while the user was away may have been closed
                // for them (notify-runway-daily marks it completed with no outcome).
                // They still get the moment, once. NOT awaited: it is a network read
                // that must never hold up `loading` (Home waits on it), and it runs
                // once per session per user, not on every load.
                if (!endedLookupDone.has(userId)) {
                    endedLookupDone.add(userId);
                    void lookUpEndedSummary(userId);
                }
                return;
            }

            // Only rows inside the runway window are ever needed, so the query is
            // bounded by start_date rather than pulling the user's whole history.
            const start = transactionWindowStart(active) ?? new Date();
            const { data: txnRows, error: txnError } = await withDeadline(supabase
                .from('transactions')
                // currency_code + bank_account_id let the shared filter drop
                // foreign-currency LINKED rows, exactly as safe-to-spend does.
                .select('id, amount, category, type, created_at, currency_code, bank_account_id, merchant, description, exclude_from_budget')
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
            const noSpendDays = getDeclaredNoSpendDays(userId);
            const billReserve = reserveBills(bills, active.currency, parseRunwayDate(active.end_date)!, now, txns);
            const expiredNow = computeRunwayState({ runway: active, transactions: txns, now, noSpendDays, billReserve }).isExpired;
            // Balance check-ins only matter once the period is over (they are the
            // "was the finish confirmed?" half of the evidence), so the extra read
            // is skipped for every running stretch.
            const checkIns = expiredNow ? await collectCheckIns(userId, txns) : [];
            if (gen !== genRef.current) return;
            const computed = computeRunwayState({ runway: active, transactions: txns, now, noSpendDays, billReserve, balanceCheckIns: checkIns });

            // Lazy end-of-runway resolution — the end date may have passed while
            // the app was closed, so this is the only place the CLIENT can do it.
            // The result is three-valued: without complete evidence it is
            // 'unknown' and is stored as outcome NULL, never guessed.
            if (computed.isExpired && computed.pendingOutcome) {
                const result = await resolveExpiredRunway(active, computed.pendingOutcome);
                if (gen !== genRef.current) return;
                if (result) {
                    if (finaleShownRef.current !== active.id) {
                        finaleShownRef.current = active.id;
                        claimedEndedSummaries.add(active.id);
                        setFinale(buildFinale(active, result, computed, txns, now));
                        Analytics.runwayCompleted({
                            outcome: result,
                            days: computed.totalDays,
                            pct_left: result !== 'unknown' && computed.available > 0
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
    }, [userId, lookUpEndedSummary]);

    useEffect(() => {
        setRunway(null); setTransactions(EMPTY_TXNS); setSchedule(null); setError(null); setLoading(true);
        void load();
    }, [load]);

    const state = useMemo(
        () => (runway && schedule && !error ? computeRunwayState({ runway, transactions, noSpendDays: declaredNoSpend,
            billReserve: reserveBills(schedule, runway.currency, parseRunwayDate(runway.end_date)!, new Date(), transactions) }) : null),
        [runway, transactions, schedule, error, declaredNoSpend],
    );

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

    const dismissFinale = useCallback(() => {
        // "Summary seen" is its own fact (separate from "period ended"): remember
        // it on this device so the moment is not shown again.
        if (finale && userId) void markFinaleSeen(userId, finale.runway.id);
        // The server closes a runway without an outcome. Record it only now: the lookup
        // finds rows by their NULL outcome, so writing earlier could lose an unseen finale.
        const store = finale ? outcomeToStore(finale.outcome) : null;
        if (finale && store && finale.runway.status === 'completed') void recordEndedOutcome(finale.runway.id, store);
        setFinale(null);
    }, [finale, userId]);

    const deferFinale = useCallback(() => {
        // Not "seen": the person is about to check their balance, and the result
        // is re-evaluated when that check-in lands.
        if (finale && userId) deferredForCheckIn.set(userId, finale.runway.id);
        setFinale(null);
    }, [finale, userId]);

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
        deferFinale,
    };
}

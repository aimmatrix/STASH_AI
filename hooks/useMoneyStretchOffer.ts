// hooks/useMoneyStretchOffer.ts
//
// The host for the "Make it last" offer (docs/plans/money-stretch-plan-2026-11-05.md,
// sections 3 and 6). It feeds the pure engine (lib/moneyStretch) from what Home already
// has, holds the one automatic sheet while it is up, and records what the user did.
//
//   inputs   data.moneyStretch (cash, bills, kept aside, next money date: the SAME engine
//            run as the hero) + categoryBudgets, plus ONE small read of the last 28 days of
//            transactions, the last balance check-in and the bank connections' sync state
//            (`loadOfferExtras`): those three are what the dashboard does not keep.
//   decide   decideOffer() is called ONCE when the sheet is about to open and the result is
//            HELD. Recording 'shown' makes the next decideOffer() answer `none` (already
//            shown this period), so re-deciding while the sheet is up would dismiss it.
//   present  never over another surface: Home's own sheets are passed in as `localSheetOpen`,
//            and every ScreenOverlay registers itself on lib/analyticsBus (isAnyBusySurfaceVisible),
//            which covers the root-mounted comeback and plan sheets. There is no central overlay
//            queue in the app, so this is "check, and try again a few times", not a coordinator.
//   accept   re-reads the dashboard first. Changed numbers are shown, never committed silently.
//            Stretch-mode users already count down to next_payday, so accepting only records it.
//            Everyone else gets a Runway (createRunway) whose INCLUSIVE end date is the day
//            BEFORE the money arrives.
//
// Everything is behind isMoneyStretchOfferEnabled(): flag off = inert, no queries, no events.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { track } from '../lib/analytics';
import { isAnyBusySurfaceVisible } from '../lib/analyticsBus';
import { fetchLastCheckInAt } from '../lib/balanceCheckIn';
import { fetchBillSchedule } from '../lib/billScheduleStore';
import { reserveBills } from '../lib/billReserves';
import { readPlanHome } from '../lib/plan/planHome';
import { isMoneyStretchOfferEnabled } from '../lib/featureFlags';
import {
    buildOfferSheetModel,
    decideOffer,
    evaluateMoneyStretch,
    isCashFresh,
    loadOfferHistory,
    offerAnalyticsProps,
    recordOfferEvent,
    runwayStartingAmount,
    sameOfferNumbers,
    withoutUnstartablePlan,
    type MoneyStretchEvaluation,
    type OfferDecision,
    type OfferHistoryRecord,
    type OfferSheetModel,
    type OfferSurface,
    type PaceTransaction,
} from '../lib/moneyStretch';
import { createRunway } from '../lib/runwayStore';
import { supabase } from '../lib/supabase';
import type { DashboardData } from './useDashboardData';

// ─── Extras: the three reads the dashboard does not keep ─────────────────────

const WINDOW_DAYS = 29; // 28 complete days + today (the adjustment looks back 28)
const MAX_ROWS = 1500;
const EXTRAS_MIN_INTERVAL_MS = 60 * 1000;

export interface OfferExtras {
    transactions: PaceTransaction[];
    checkInAt: string | null;
    connections: { lastSyncedAt: string | null; lastError: string | null }[];
    /** When the user last LOGGED a manual expense (recorded_at, else its date). */
    lastManualTxnAt: string | null;
    /** When the weekly plan's opening balance was stated (device-local plan marker): a balance confirmation. */
    openingBalanceAt: string | null;
    loadedAt: number;
}

type ExtraTxnRow = PaceTransaction & { source?: string | null; recorded_at?: string | null };

/** A row the user typed or scanned in, as opposed to one a bank pushed. */
function isManualRow(row: ExtraTxnRow): boolean {
    return row.source === 'manual' || row.source === 'statement_scan' || (!row.bank_account_id && row.source == null);
}

/**
 * Last 28 days of transactions, the last balance check-in, and the sync state of the linked
 * connections. Resolves null on any failed read: the offer then stays quiet rather than
 * forecasting from a partial history.
 */
export async function loadOfferExtras(
    userId: string,
    connectionIds: readonly string[],
    now: Date = new Date(),
): Promise<OfferExtras | null> {
    try {
        const since = new Date(now.getFullYear(), now.getMonth(), now.getDate() - WINDOW_DAYS).toISOString();
        const [txns, checkInAt, conns, planMarker] = await Promise.all([
            supabase
                .from('transactions')
                .select('id, amount, category, created_at, currency_code, bank_account_id, merchant, description, exclude_from_budget, source, recorded_at')
                .eq('user_id', userId)
                .gte('created_at', since)
                .order('created_at', { ascending: false })
                .limit(MAX_ROWS),
            fetchLastCheckInAt(userId),
            connectionIds.length > 0
                ? supabase.from('bank_connections').select('id, last_synced_at, last_error').in('id', [...connectionIds])
                : Promise.resolve({ data: [] as { last_synced_at: string | null; last_error: string | null }[], error: null }),
            readPlanHome(),
        ]);
        if (txns.error || conns.error) return null;
        const rows = (txns.data ?? []) as ExtraTxnRow[];
        let lastManual: number | null = null;
        for (const row of rows) {
            if (!isManualRow(row)) continue;
            const t = new Date((row.recorded_at ?? row.created_at) as string).getTime();
            if (!Number.isNaN(t) && (lastManual == null || t > lastManual)) lastManual = t;
        }
        return {
            transactions: rows,
            checkInAt,
            connections: (conns.data ?? []).map((c) => ({ lastSyncedAt: c.last_synced_at ?? null, lastError: c.last_error ?? null })),
            lastManualTxnAt: lastManual == null ? null : new Date(lastManual).toISOString(),
            openingBalanceAt: planMarker && planMarker.userId === userId ? planMarker.openingBalanceAt ?? null : null,
            loadedAt: now.getTime(),
        };
    } catch {
        return null;
    }
}

// ─── The hook ────────────────────────────────────────────────────────────────

export type OfferNotice = 'changed' | 'failed' | 'unverified' | null;

/**
 * Start ended without Home visibly changing, so the sheet says what happened and stays until read:
 * plan_on   nothing to create (a stretch account already counts down to this date)
 * on_track  the fresh numbers no longer need a plan
 */
export type OfferOutcome = 'plan_on' | 'on_track' | null;

export interface MoneyStretchRowModel {
    kind: 'budget' | 'over' | 'plan' | 'shortfall';
    /** budget / over */
    category?: string;
    /** budget: money left; over: how far over; shortfall: the gap. Major units. */
    amount?: number;
    /** shortfall: 'YYYY-MM-DD' the money lands. */
    moneyArrives?: string;
}

export interface OfferSheetState {
    model: OfferSheetModel;
    notice: OfferNotice;
    outcome: OfferOutcome;
    accepting: boolean;
    /** Opened from the row (manual) rather than automatically. */
    manual: boolean;
    /**
     * The date the plan is named by, 'YYYY-MM-DD', matching what Home shows once it runs: a stretch
     * hero counts to the day the money lands, a Runway to its last covered day (the day before).
     */
    planDate: string;
}

export interface UseMoneyStretchOfferArgs {
    userId: string | null | undefined;
    data: DashboardData | null;
    currencyCode: string;
    isOnline: boolean;
    /** The dashboard's first load has not settled. */
    dashboardLoading: boolean;
    /** The hero could not compute a figure (a failed read): never offer from a missing number. */
    allowanceUnavailable: boolean;
    /** An active Runway or weekly plan owns the hero: it gets updates on its own surface. */
    activeStretch: boolean;
    /** One of Home's own sheets or editors is open. */
    localSheetOpen: boolean;
    /** Home is the focused screen. A sheet rendered inside a screen that is not on top would be
     *  marked "shown" without anyone seeing it, so nothing is presented while this is false. */
    screenFocused: boolean;
    /** Re-run the dashboard fetch. Resolves when that fetch is done. */
    refetch: () => Promise<unknown> | void;
    onOpenBills: () => void;
    onOpenKeptAside: () => void;
    onOpenBudget: (category: string) => void;
    onChooseDate: () => void;
    /** Test seam: the latest dashboard data after a re-read. Default = refetch, then wait for a newer snapshot. */
    readLatest?: () => Promise<DashboardData | null>;
}

export interface UseMoneyStretchOffer {
    enabled: boolean;
    sheet: OfferSheetState | null;
    row: MoneyStretchRowModel | null;
    accept: () => void;
    notNow: () => void;
    reviewBills: () => void;
    reviewKeptAside: () => void;
    pressRow: () => void;
    /** Whether the quiet row shows is decided: Home waits for it before lifting its cover. */
    rowSettled: boolean;
}

interface Held {
    reason: 'cash_at_risk' | 'cash_shortfall' | 'plan_to_date';
    model: OfferSheetModel;
    periodKey: string;
    manual: boolean;
    notice: OfferNotice;
    outcome: OfferOutcome;
}

const SETTLE_MS = 1500;
const RETRY_MS = 4000;
const MAX_RETRIES = 8;
const READ_POLL_MS = 60;
const READ_TIMEOUT_MS = 5000;
/** A refetch or bill read that never answers must not strand the sheet: give up and say so. */
const CALL_TIMEOUT_MS = 8000;

const surfaceOf = (h: Held): OfferSurface => (h.manual ? 'row' : 'sheet');
const analyticsOf = (h: Held) => offerAnalyticsProps({ trigger: h.reason, surface: surfaceOf(h), model: h.model });

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function withTimeout<T>(work: Promise<T> | T, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout')), ms);
        Promise.resolve(work).then(
            (v) => { clearTimeout(timer); resolve(v); },
            (e) => { clearTimeout(timer); reject(e); },
        );
    });
}

export function useMoneyStretchOffer(args: UseMoneyStretchOfferArgs): UseMoneyStretchOffer {
    const enabled = isMoneyStretchOfferEnabled();
    const { userId, data, currencyCode } = args;
    const snapshot = data?.moneyStretch ?? null;

    // ── history (device-local offer store) ──
    const [history, setHistory] = useState<OfferHistoryRecord[] | null>(null);
    useEffect(() => {
        setHistory(null);
        if (!enabled || !userId) return;
        let cancelled = false;
        void loadOfferHistory(userId).then((h) => { if (!cancelled) setHistory(h); });
        return () => { cancelled = true; };
    }, [enabled, userId]);

    // ── extras (28-day transactions, check-in, connections) ──
    const [extras, setExtras] = useState<OfferExtras | null>(null);
    const lastExtrasAt = useRef(0);
    const connectionIds = useMemo(
        () => (snapshot?.accounts ?? []).filter((a) => !a.isManual && a.connectionId).map((a) => a.connectionId as string),
        [snapshot],
    );
    const connectionKey = connectionIds.slice().sort().join(',');
    const computedAt = data?.computedAt ?? 0;
    const online = args.isOnline;
    // One read at a time. A dashboard refresh that lands while a read is in flight must not drop it
    // (the old cancel-on-cleanup did, and with the 60s throttle the next try was a minute away):
    // it marks the read dirty and the loop runs once more when this one is done.
    const userIdRef = useRef(userId);
    userIdRef.current = userId;
    const connectionIdsRef = useRef(connectionIds);
    connectionIdsRef.current = connectionIds;
    const extrasInFlight = useRef(false);
    const extrasDirty = useRef(false);
    const mountedRef = useRef(true);
    useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);
    const runExtras = useCallback(async () => {
        if (extrasInFlight.current) { extrasDirty.current = true; return; }
        extrasInFlight.current = true;
        try {
            do {
                extrasDirty.current = false;
                const forUser = userIdRef.current;
                if (!forUser) break;
                lastExtrasAt.current = Date.now();
                const e = await loadOfferExtras(forUser, connectionIdsRef.current);
                if (mountedRef.current && userIdRef.current === forUser) setExtras(e);
            } while (extrasDirty.current && mountedRef.current);
        } finally {
            extrasInFlight.current = false;
        }
    }, []);
    const extrasLoadedRef = useRef(false);
    extrasLoadedRef.current = !!extras;
    useEffect(() => {
        if (!enabled || !userId || !snapshot || !online) return;
        if (!extrasInFlight.current && extrasLoadedRef.current && Date.now() - lastExtrasAt.current < EXTRAS_MIN_INTERVAL_MS) return;
        void runExtras();
        // user.id keyed, never the user object (a token refresh must not wipe state)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [enabled, userId, !!snapshot, online, computedAt, connectionKey]);
    useEffect(() => { setExtras(null); lastExtrasAt.current = 0; }, [userId]);

    // ── evaluation ──
    const evaluate = useCallback((d: DashboardData | null, e: OfferExtras | null): MoneyStretchEvaluation | null => {
        const s = d?.moneyStretch;
        if (!d || !s || !e) return null;
        const now = new Date();
        const cashFresh = isCashFresh({
            now,
            checkInAt: e.checkInAt,
            manualBalanceAts: s.accounts.filter((a) => a.isManual).map((a) => a.lastBalanceAt),
            linkedConnections: e.connections,
            lastManualTxnAt: e.lastManualTxnAt,
            openingBalanceAt: e.openingBalanceAt,
        });
        const ev = evaluateMoneyStretch({
            now,
            currencyCode,
            cash: s.cash,
            // The add-back matches what a Runway takes off its pot. A stretch user gets no Runway, and
            // their hero adds back manual spend only, so adding this would put the sheet above the hero.
            linkedSpendToday: d.isStretchMode ? 0 : s.linkedSpendToday ?? 0,
            dailyCeiling: s.budgetPerDay ?? null,
            goalHoldPerDay: s.goalHoldPerDay ?? 0,
            bills: s.bills,
            keptAside: s.keptAside,
            transactions: e.transactions,
            moneyArrives: s.nextMoneyDate,
            cashFresh,
            categoryBudgets: d.categoryBudgets ?? [],
        });
        // With one covered day left a Runway cannot be created (its end must be after its start): a
        // sheet promising one would be a promise the button cannot keep. Stretch-mode users only record.
        return d.isStretchMode ? ev : withoutUnstartablePlan(ev);
    }, [currencyCode]);

    const evaluation = useMemo(
        () => (enabled ? evaluate(data, extras) : null),
        // `data` identity changes on every refresh; computedAt + extras.loadedAt are what matter
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [enabled, evaluate, computedAt, extras?.loadedAt, data?.moneyStretch, data?.categoryBudgets],
    );

    const comebackActive = !!data?.activeComeback || !!data?.planDetail?.comebackOffer;
    const stretchMode = !!data?.isStretchMode;

    // The policy snapshot, rebuilt every render and read through a ref where timing matters.
    const policyState = useCallback((anotherSheetOpen: boolean) => ({
        cashRisk: evaluation?.cashRisk ?? ({ kind: 'unknown', reason: 'no_cash' } as const),
        budgetPace: evaluation?.budgetPace ?? null,
        activeStretch: args.activeStretch,
        comebackActive,
        isOnline: args.isOnline,
        isLoading: args.dashboardLoading || !evaluation,
        figureUnavailable: args.allowanceUnavailable,
        anotherSheetOpen,
        periodKey: evaluation?.periodKey ?? null,
        budgetPeriodKey: evaluation?.budgetPeriodKey ?? null,
        now: Date.now(),
        history,
    }), [evaluation, args.activeStretch, comebackActive, args.isOnline, args.dashboardLoading, args.allowanceUnavailable, history]);

    const candidate: OfferDecision = useMemo(
        () => (enabled ? decideOffer(policyState(false)) : { show: 'none', suppressedBy: 'loading' }),
        [enabled, policyState],
    );

    const latest = useRef({ policyState, evaluation, data, args, history });
    latest.current = { policyState, evaluation, data, args, history };
    const extrasRef = useRef<OfferExtras | null>(null);
    extrasRef.current = extras;

    // ── analytics (once per kind of offer per period per session) ──
    const seenEvents = useRef(new Set<string>());
    const once = useCallback((event: string, key: string, fire: () => void) => {
        const id = `${event}:${key}`;
        if (seenEvents.current.has(id)) return;
        seenEvents.current.add(id);
        fire();
    }, []);

    // ── the held sheet ──
    const [held, setHeld] = useState<Held | null>(null);
    const [accepting, setAccepting] = useState(false);
    const acceptingRef = useRef(false);
    const heldRef = useRef<Held | null>(null);
    heldRef.current = held;
    const presentedKeys = useRef(new Set<string>());

    useEffect(() => { setHeld(null); presentedKeys.current.clear(); seenEvents.current.clear(); }, [userId]);
    // Losing the sheet's premise (offline, a stretch started elsewhere) never leaves it stranded:
    // the buttons are disabled offline and a started plan closes it through accept().

    const record = useCallback((type: 'shown' | 'dismissed' | 'accepted', periodKey: string, surface: OfferSurface) => {
        if (!userId) return;
        void recordOfferEvent(userId, { type, periodKey, surface }).then((next) => { if (next) setHistory(next); });
    }, [userId]);

    // eligible
    useEffect(() => {
        if (!enabled || candidate.show === 'none') return;
        const key = `${candidate.show}:${candidate.reason}:${candidate.periodKey ?? ''}`;
        once('stretch_offer_eligible', key, () => {
            const model = evaluation ? buildOfferSheetModel(evaluation) : null;
            track('stretch_offer_eligible', { ...offerAnalyticsProps({
                trigger: candidate.reason,
                surface: candidate.show === 'sheet' ? 'sheet' : 'row',
                model,
                budgetKind: candidate.reason === 'budget_over' ? 'over' : candidate.reason === 'budget_ahead_of_pace' ? 'ahead_of_pace' : undefined,
            }) });
        });
    }, [enabled, candidate, evaluation, once]);

    // present the automatic sheet at a quiet moment: decideOffer ONCE, hold the result
    const wantsSheet = candidate.show === 'sheet';
    const sheetPeriod = candidate.show === 'sheet' ? candidate.periodKey : null;
    useEffect(() => {
        if (!enabled || !wantsSheet || !sheetPeriod || held) return;
        if (presentedKeys.current.has(sheetPeriod)) return;
        let cancelled = false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let tries = 0;
        const attempt = () => {
            if (cancelled) return;
            const cur = latest.current;
            const busy = cur.args.localSheetOpen || !cur.args.screenFocused || isAnyBusySurfaceVisible();
            const live = decideOffer(cur.policyState(busy));
            if (live.show === 'sheet') {
                const model = cur.evaluation ? buildOfferSheetModel(cur.evaluation) : null;
                if (!model) return;
                presentedKeys.current.add(live.periodKey);
                setHeld({
                    reason: live.reason === 'cash_shortfall' ? 'cash_shortfall' : 'cash_at_risk',
                    model,
                    periodKey: live.periodKey,
                    manual: false,
                    notice: null,
                    outcome: null,
                });
                record('shown', live.periodKey, 'sheet');
                track('stretch_offer_shown', { ...offerAnalyticsProps({ trigger: live.reason, surface: 'sheet', model }) });
                return;
            }
            if (live.show === 'none' && live.suppressedBy === 'another_sheet_open' && tries++ < MAX_RETRIES) {
                timer = setTimeout(attempt, RETRY_MS);
            }
        };
        timer = setTimeout(attempt, SETTLE_MS);
        return () => { cancelled = true; if (timer) clearTimeout(timer); };
    }, [enabled, wantsSheet, sheetPeriod, held, record, args.localSheetOpen, args.screenFocused]);

    const close = useCallback(() => { setHeld(null); setAccepting(false); acceptingRef.current = false; }, []);

    // Bumped by "Not now" so an accept still waiting on a read cannot go on to commit afterwards.
    const acceptRun = useRef(0);
    // True from the moment the Runway is being created: past that point it cannot be called off.
    const committingRef = useRef(false);

    const notNow = useCallback(() => {
        const h = heldRef.current;
        if (!h || committingRef.current) return;
        // The offer is settled and this is only "Got it": nothing was turned down.
        if (h.outcome) { close(); return; }
        // Usable even while a re-read hangs: it calls the pending accept off.
        acceptRun.current += 1;
        record('dismissed', h.periodKey, surfaceOf(h));
        track('stretch_offer_dismissed', { ...analyticsOf(h) });
        close();
    }, [record, close]);

    const reviewBills = useCallback(() => {
        const h = heldRef.current;
        if (!h) return;
        record('accepted', h.periodKey, surfaceOf(h));
        track('stretch_offer_accepted', { ...analyticsOf(h) });
        close();
        latest.current.args.onOpenBills();
    }, [record, close]);

    const reviewKeptAside = useCallback(() => {
        const h = heldRef.current;
        if (!h) return;
        record('accepted', h.periodKey, surfaceOf(h));
        track('stretch_offer_accepted', { ...analyticsOf(h) });
        close();
        latest.current.args.onOpenKeptAside();
    }, [record, close]);

    /** Re-read the dashboard and rebuild the sheet's numbers from the fresh snapshot. */
    const readFresh = useCallback(async (): Promise<{ model: OfferSheetModel | null; data: DashboardData; onTrack: boolean; periodKey: string | null } | 'error'> => {
        const cur = latest.current;
        try {
            let fresh: DashboardData | null;
            if (cur.args.readLatest) {
                fresh = await withTimeout(cur.args.readLatest(), CALL_TIMEOUT_MS);
            } else {
                // computedAt is stamped as a pass STARTS. A pass already running at the tap read the
                // database before it and refetch joins that pass, so only a later start counts as fresh.
                const requestedAt = Date.now();
                await withTimeout(cur.args.refetch(), CALL_TIMEOUT_MS);
                const deadline = Date.now() + READ_TIMEOUT_MS;
                fresh = latest.current.data;
                while ((fresh?.computedAt ?? 0) < requestedAt && Date.now() < deadline) {
                    await sleep(READ_POLL_MS);
                    fresh = latest.current.data;
                }
                if ((fresh?.computedAt ?? 0) < requestedAt) return 'error';
            }
            if (!fresh?.moneyStretch) return 'error';
            const ev = evaluate(fresh, extrasRef.current);
            return { model: ev ? buildOfferSheetModel(ev) : null, data: fresh, onTrack: ev?.cashRisk.kind === 'ok', periodKey: ev?.periodKey ?? null };
        } catch {
            return 'error';
        }
    }, [evaluate]);

    const accept = useCallback(async () => {
        const h = heldRef.current;
        if (!h || h.model.kind !== 'plan') return;
        if (acceptingRef.current) return; // double tap
        if (!latest.current.args.isOnline) return;
        const run = ++acceptRun.current;
        const stale = () => acceptRun.current !== run;
        acceptingRef.current = true;
        setAccepting(true);
        setHeld((cur) => (cur ? { ...cur, notice: null } : cur));
        try {
            const fresh = await readFresh();
            if (stale()) return; // "Not now" while the re-read was pending
            if (fresh === 'error') {
                setHeld((cur) => (cur ? { ...cur, notice: 'unverified' } : cur));
                return;
            }
            const freshModel = fresh.model;
            // A moved date is a new period: what the user does next belongs to it, not the old one.
            const periodKey = fresh.periodKey ?? h.periodKey;
            if (fresh.data.isStretchMode && fresh.data.stretchNeedsDate) {
                // The date lapsed: ask for it.
                close();
                latest.current.args.onChooseDate();
                return;
            }
            if (freshModel?.kind === 'shortfall') {
                // Worse, not better: the bills are no longer covered, so show that instead of a plan.
                setHeld((cur) => (cur ? { ...cur, reason: 'cash_shortfall', model: freshModel, periodKey, notice: 'changed' } : cur));
                return;
            }
            if (!freshModel) {
                // The figure no longer needs a plan: say so. Anything else means the numbers can't be trusted.
                setHeld((cur) => (cur ? (fresh.onTrack ? { ...cur, outcome: 'on_track' } : { ...cur, notice: 'unverified' }) : cur));
                return;
            }
            if (!sameOfferNumbers(h.model, freshModel)) {
                setHeld((cur) => (cur ? { ...cur, model: freshModel, periodKey, notice: 'changed' } : cur));
                return;
            }

            let source: 'stretch_mode' | 'runway' | 'none' = 'none';
            if (fresh.data.isStretchMode) {
                // Already counting down to next_payday: nothing to create, only to record.
                source = 'stretch_mode';
            } else if (freshModel.days >= 2 && userId) {
                // Size the pot so the Runway's OWN per-day (its pot less the bills it reserves, over its days)
                // is the figure on the button, including when a budget ceiling capped it. The end date is
                // INCLUSIVE: the day before the money lands.
                let reserve = freshModel.bills;
                try {
                    const schedule = await withTimeout(fetchBillSchedule(userId), CALL_TIMEOUT_MS);
                    // The same arguments useRunway passes, so a bill already paid today is not reserved twice.
                    reserve = reserveBills(schedule, currencyCode, freshModel.lastCoveredDay, new Date(), extrasRef.current?.transactions ?? []).reserved;
                } catch {
                    /* the sheet's own bills are the same engine's figure: use them */
                }
                if (stale()) return;
                committingRef.current = true;
                const created = await createRunway({
                    userId,
                    amount: runwayStartingAmount({
                        perDay: freshModel.perDay,
                        days: freshModel.days,
                        reserve,
                        available: freshModel.available,
                        keptAside: freshModel.keptAside,
                        currencyCode,
                    }),
                    currency: currencyCode,
                    endDate: freshModel.lastCoveredDay,
                });
                if (!created) {
                    setHeld((cur) => (cur ? { ...cur, notice: 'failed' } : cur));
                    return;
                }
                source = 'runway';
            }
            record('accepted', h.periodKey, surfaceOf(h));
            const props = analyticsOf({ ...h, model: freshModel });
            track('stretch_offer_accepted', { ...props });
            if (source !== 'none') track('stretch_period_started', { ...props, source });
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            if (source === 'runway') {
                close();
                void latest.current.args.refetch();
            } else {
                // Home looks the same as before, so the sheet has to be what confirms it.
                setHeld((cur) => (cur ? { ...cur, model: freshModel, notice: null, outcome: 'plan_on' } : cur));
            }
        } catch {
            if (!stale()) setHeld((cur) => (cur ? { ...cur, notice: 'failed' } : cur));
        } finally {
            committingRef.current = false;
            if (!stale()) {
                acceptingRef.current = false;
                setAccepting(false);
            }
        }
    }, [readFresh, close, currencyCode, userId, record]);

    // ── the quiet row ──
    const row: MoneyStretchRowModel | null = useMemo(() => {
        if (!enabled || held || candidate.show !== 'row' || !evaluation) return null;
        const reason = candidate.reason;
        if (reason === 'budget_over' || reason === 'budget_ahead_of_pace') {
            const top = evaluation.budgetPace.top;
            if (!top) return null;
            return top.kind === 'over'
                ? { kind: 'over', category: top.category, amount: top.overBy }
                : { kind: 'budget', category: top.category, amount: top.left };
        }
        if (reason === 'cash_shortfall') {
            const m = buildOfferSheetModel(evaluation);
            return m?.kind === 'shortfall' ? { kind: 'shortfall', amount: m.gap, moneyArrives: m.moneyArrives } : null;
        }
        if (reason === 'plan_to_date') {
            // A stretch user already counts down to this date; a dismissed or accepted period stays quiet.
            if (stretchMode || !evaluation.periodKey) return null;
            const mine = (history ?? []).filter((r) => r.periodKey === evaluation.periodKey);
            if (mine.some((r) => r.type === 'dismissed' || r.type === 'accepted')) return null;
            return buildOfferSheetModel(evaluation) ? { kind: 'plan' } : null;
        }
        return null;
    }, [enabled, held, candidate, evaluation, stretchMode, history]);

    useEffect(() => {
        if (!enabled || !row || candidate.show !== 'row') return;
        once('stretch_offer_shown', `row:${candidate.reason}:${candidate.periodKey ?? ''}`, () => {
            const model = evaluation ? buildOfferSheetModel(evaluation) : null;
            track('stretch_offer_shown', { ...offerAnalyticsProps({
                trigger: candidate.reason,
                surface: 'row',
                model,
                budgetKind: row.kind === 'over' ? 'over' : row.kind === 'budget' ? 'ahead_of_pace' : undefined,
            }) });
        });
    }, [enabled, row, candidate, evaluation, once]);

    const pressRow = useCallback(() => {
        if (!row || candidate.show !== 'row' || !evaluation) return;
        Haptics.selectionAsync().catch(() => {});
        if (row.kind === 'budget' || row.kind === 'over') {
            // Reviewing the budget is the action: the row rests for this week.
            const key = evaluation.budgetPeriodKey;
            if (key) record('accepted', key, 'row');
            track('stretch_offer_accepted', { ...offerAnalyticsProps({
                trigger: candidate.reason,
                surface: 'row',
                budgetKind: row.kind === 'over' ? 'over' : 'ahead_of_pace',
            }) });
            if (row.category) args.onOpenBudget(row.category);
            return;
        }
        const model = buildOfferSheetModel(evaluation);
        if (!model || !evaluation.periodKey) return;
        setHeld({
            reason: row.kind === 'shortfall' ? 'cash_shortfall' : 'plan_to_date',
            model,
            periodKey: evaluation.periodKey,
            manual: true,
            notice: null,
            outcome: null,
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [row, candidate, evaluation, record, args.onOpenBudget]);

    const sheet: OfferSheetState | null = enabled && held
        ? {
            model: held.model,
            notice: held.notice,
            outcome: held.outcome,
            accepting,
            manual: held.manual,
            planDate: stretchMode ? held.model.moneyArrives : held.model.lastCoveredDayKey,
        }
        : null;

    const rowSettled = !enabled || !userId || !online || !snapshot || (history !== null && extras !== null);
    return { enabled, sheet, row, accept: () => { void accept(); }, notNow, reviewBills, reviewKeptAside, pressRow, rowSettled };
}

// hooks/usePlanWeek.ts
//
// The Home "This week" number for a student who came through the weekly-plan
// onboarding.
//
// The SERVER is the source of truth, not the on-device draft: the wallet moves
// every time a spend is logged, so recomputing from profiles.manual_wallet_balance
// + recurring_payments on each load keeps the daily circle current.
// The device marker (lib/plan/planHome) only says "this account is a plan
// account"; it never supplies a number.
//
// Deliberately a plain hook keyed on userId rather than a root provider — a
// hoisted provider outlives sign-out and leaks the previous account's money
// (the "root provider survives sign-out" gotcha). Same shape as hooks/useRunway.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { noteReturnAction } from '../lib/access/accessNotes';
import { supabase } from '../lib/supabase';
import { withDeadline } from '../lib/withDeadline';
import { getExchangeRate } from '../lib/exchangeRates';
import { fetchPlannedCashflows } from '../lib/plannedCashflowStore';
import { isEstimatedCashflow, pendingCashflows, planDate } from '../lib/plannedCashflows';
import { readPlanHome } from '../lib/plan/planHome';
import { recoverPlanHome, savePlanHomeToServer } from '../lib/plan/planRecovery';
import { planRecurringPayments, type PlanRecurringPayment } from '../lib/plan/planRecurringPayments';
import {
    addDaysIso,
    computePlan,
    daysBetweenIso,
    todayIso,
} from '../lib/plan/planMath';
import { tf } from '../components/onboarding/plan/ui/format';
import { fetchCheckInDaysThisWeek, fetchLastCheckInAt, isToday } from '../lib/balanceCheckIn';
import type { PlanPayment, PlanResult } from '../components/onboarding/plan/types';

export type PlanWeekStatus = 'loading' | 'none' | 'ready' | 'expired' | 'error';

export interface PlanWeekNextPayment {
    name: string;
    /** Positive amount in the profile currency. */
    amount: number;
    /** ISO YYYY-MM-DD. */
    due: string;
}

export interface UsePlanWeek {
    status: PlanWeekStatus;
    /** A confirmed owner-matched plan, including offline errors. */
    isPlanAccount?: boolean;
    /** Floor'd weekly allowance. NULL on a shortfall — read `kind`/`shortBy`. */
    weekly: number | null;
    /**
     * Floor'd daily allowance to the penny (computePlan's `daily`), the number
     * the onboarding reveal showed. NULL on a shortfall or an expired period.
     */
    daily: number | null;
    /**
     * The money the plan spreads (computePlan's `left`: the wallet less protected money
     * and counted bills) and the days it is spread over, so Home can say the week
     * (lib/weeklySafeToSpend.planWeekFigure). null / 0 until ready, null on a shortfall.
     */
    left?: number | null;
    days?: number;
    /** ISO YYYY-MM-DD the money has to reach. '' until ready/expired. */
    endDate: string;
    /** "4 weeks" / "26 days", already translated (render with translate={false}). */
    periodLabel: string;
    nextPayment: PlanWeekNextPayment | null;
    /** Bills were skipped, so the daily figure needs a visible qualification. */
    beforeBills: boolean;
    /** Whether counted bills contribute to a shortfall, or only protected money does. */
    shortfallCause: 'bills' | 'protected_money' | null;
    /** 'estimate' | 'shortfall' | 'missing' — Home shows "Short by" on shortfall. */
    kind: PlanResult['kind'];
    /** How much the period is short, when `kind` is 'shortfall'. */
    shortBy: number;
    /** Fractions 0..1 for the Timeline's amber payment ticks. */
    ticks: number[];
    currencySymbol: string;
    /** The user did a balance check-in today (device calendar day). */
    checkedInToday: boolean;
    /** Distinct days this week (Mon–Sun) with a check-in, today included. */
    checkInDaysThisWeek: number;
    /** 'vnext' when the vNext onboarding saved this plan (its Home qualifiers and first-use card). */
    flow?: 'vnext' | null;
    /** vNext: some bills had no amount when the plan was saved; the number is before them. */
    billsUnknown?: boolean;
    /** A counted bill is an estimate (amount or date not confirmed). */
    estimatedBills?: boolean;
    /** When the plan was saved (the first-use scan's balance anchor). */
    savedAt?: string;
    refresh: () => Promise<void>;
    setEndDate?: (date: string) => Promise<void>;
}

const EMPTY_TICKS: number[] = [];

const IDLE: Omit<UsePlanWeek, 'refresh'> = {
    status: 'loading',
    isPlanAccount: false,
    weekly: null,
    daily: null,
    left: null,
    days: 0,
    endDate: '',
    periodLabel: '',
    nextPayment: null,
    beforeBills: false,
    shortfallCause: null,
    kind: 'missing',
    shortBy: 0,
    ticks: EMPTY_TICKS,
    currencySymbol: '£',
    checkedInToday: false,
    checkInDaysThisWeek: 0,
    flow: null,
    billsUnknown: false,
    estimatedBills: false,
    savedAt: '',
};

interface ProfileRow {
    manual_wallet_balance: number | null;
    next_payday: string | null;
    stretch_horizon_days: number | null;
    currency_symbol: string | null;
    currency_code: string | null;
    income_mode: string | null;
}

/** ISO date out of a column that may be a bare date or a timestamptz. */
function isoDay(value: string): string {
    return value.length >= 10 ? value.slice(0, 10) : value;
}

/** True for a plain calendar date the plan maths can anchor on. */
function isIsoDate(value: unknown): value is string {
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

export function usePlanWeek(
    userId: string | null | undefined,
    /** Any value that changes when the dashboard's money changed — see PlanHomeSection. */
    refreshToken?: unknown,
): UsePlanWeek {
    const [snapshot, setSnapshot] = useState<{ userId: string | null | undefined; state: Omit<UsePlanWeek, 'refresh'> }>({ userId, state: IDLE });
    const state = useMemo(() => snapshot.userId === userId ? snapshot.state
        : { ...IDLE, status: userId ? 'loading' as const : 'none' as const }, [snapshot, userId]);

    // Guards a slow load from applying over a newer one (userId change, refresh).
    const genRef = useRef(0);
    /** The latest snapshot, for a load that must not regress a settled state. */
    const snapshotRef = useRef(snapshot);
    snapshotRef.current = snapshot;

    const load = useCallback(async () => {
        const gen = ++genRef.current;
        if (!userId) {
            setSnapshot({ userId, state: { ...IDLE, status: 'none' } });
            return;
        }
        let isPlanAccount = false;
        try {
            const local = await readPlanHome();
            isPlanAccount = local?.userId === userId;
            // A vNext plan on this device is a plan account from the first frame:
            // while the server read runs the hero shows its own loading look,
            // never the cash figure that is not this plan's (brief S6). Only
            // before a first settled state; a refresh never flickers back.
            const settled = snapshotRef.current.userId === userId && snapshotRef.current.state.status !== 'loading';
            if (isPlanAccount && local?.flow === 'vnext' && !settled && gen === genRef.current) {
                setSnapshot({ userId, state: { ...IDLE, status: 'loading', isPlanAccount: true, flow: 'vnext' } });
            }
            // The marker gate first: no marker means this is not a plan account
            // and nothing else needs querying.
            const marker = await recoverPlanHome(userId);
            if (gen !== genRef.current) return;
            // A marker is device-wide; a different account signing in on the
            // same phone must not inherit this student's plan surface.
            if (!marker || marker.userId !== userId) {
                setSnapshot({ userId, state: { ...IDLE, status: 'none' } });
                return;
            }

            isPlanAccount = true;
            const [profileResponse, recurringResponse, planned, lastCheckInAt, checkInDays] = await withDeadline(Promise.all([
                supabase
                    .from('profiles')
                    .select('manual_wallet_balance, next_payday, stretch_horizon_days, currency_symbol, currency_code, income_mode')
                    .eq('id', userId)
                    .maybeSingle(),
                supabase
                    .from('recurring_payments')
                    .select('id, name, amount, next_due_date, frequency, currency_code, is_bnpl')
                    .eq('user_id', userId),
                fetchPlannedCashflows(userId),
                // Never throws: a failed read just means no "Updated today".
                fetchLastCheckInAt(userId),
                // Never throws: the week count on the "Updated today" line.
                fetchCheckInDaysThisWeek(userId),
            ]));
            if (profileResponse.error) throw profileResponse.error;
            if (recurringResponse.error) throw recurringResponse.error;
            const { data: profile } = profileResponse;
            const { data: recurring } = recurringResponse;
            if (gen !== genRef.current) return;

            const row = profile as ProfileRow | null;
            // 'irregular' is what savePlan writes (lib/plan/planPersist) and is
            // what makes next_payday a "make it last until" date rather than a
            // real payday. Anything else — a student who later told us about a
            // salary — is no longer this card's user.
            if (!row || row.income_mode !== 'irregular') {
                setSnapshot({ userId, state: { ...IDLE, status: 'none' } });
                return;
            }
            const horizon = row.stretch_horizon_days;
            // Without a balance AND an end anchor there is no honest number.
            if (row.manual_wallet_balance === null || row.manual_wallet_balance === undefined) {
                setSnapshot({ userId, state: { ...IDLE, status: 'none' } });
                return;
            }
            if (!row.next_payday && !(typeof horizon === 'number' && horizon > 0)) {
                setSnapshot({ userId, state: { ...IDLE, status: 'none' } });
                return;
            }

            const today = todayIso();
            // The stretch horizon is a LENGTH, not a date: counting it from
            // today would silently push the end date forward every morning and
            // the plan would never finish. The marker holds the date the
            // student actually accepted, so it wins; the horizon is only the
            // fallback for a marker written without a usable date.
            const endDate = row.next_payday
                ? isoDay(row.next_payday)
                : isIsoDate(marker.endDate) && planDate(marker.endDate)
                    ? marker.endDate
                    : addDaysIso(today, Math.max(1, Number(horizon)));

            // The period has run out. There is no honest weekly number left —
            // the card asks for a new date instead of dividing by zero days.
            if (daysBetweenIso(today, endDate) <= 0) {
                setSnapshot({ userId, state: { ...IDLE, status: 'expired', isPlanAccount: true, endDate,
                    flow: marker.flow === 'vnext' ? 'vnext' : null, savedAt: marker.savedAt } });
                return;
            }

            // A bill billed in another currency (an App Store price from a
            // foreign storefront, a USD subscription) is converted, not a reason
            // to withhold the whole allowance. Only a missing rate still fails.
            const homeCurrency = (row.currency_code ?? 'GBP').toUpperCase();
            const recurringRows = (recurring ?? []) as PlanRecurringPayment[];
            const foreign = [...new Set(recurringRows
                .map((r) => r.currency_code?.toUpperCase())
                .filter((c): c is string => !!c && c !== homeCurrency))];
            const rates = new Map<string, number>();
            if (foreign.length > 0) {
                const fetched = await withDeadline(Promise.all(
                    foreign.map(async (c) => [c, await getExchangeRate(c, homeCurrency)] as const)), 10_000);
                for (const [c, rate] of fetched) if (rate != null) rates.set(c, rate);
                if (gen !== genRef.current) return;
            }
            const payments: PlanPayment[] = planRecurringPayments(
                recurringRows, endDate, row.currency_code ?? 'GBP', rates);

            payments.push(...pendingCashflows(planned, row.currency_code ?? 'GBP')
                .filter(p => p.direction === 'expense')
                .map(p => ({ id: p.id, name: p.label, amount: Number(p.amount), due: p.due_date,
                    kind: 'other' as const, source: 'manual' as const })));
            if (payments.some(p => !Number.isFinite(p.amount))) throw new Error('Invalid payment amount');
            const paymentsMode = payments.length > 0 ? 'added' : marker.paymentsMode ?? 'later';
            const vnext = marker.flow === 'vnext';
            const result = computePlan({
                today,
                balance: Number(row.manual_wallet_balance),
                protectedAmount: marker.protectedAmount ?? 0,
                endDate,
                dateMode: marker.dateMode,
                payments,
                paymentsMode,
                // vNext reveals in the currency's own minor unit; Home must match it.
                ...(vnext ? { currencyCode: row.currency_code ?? 'GBP' } : {}),
            });
            const estimatedBills = pendingCashflows(planned, row.currency_code ?? 'GBP')
                .some((p) => p.direction === 'expense' && isEstimatedCashflow(p) && p.due_date <= endDate);
            // The onboarding's "bills not included yet" holds until the person adds a
            // bill themselves on Home (money-plan rows carry no weekly-plan origin).
            const billsAddedOnHome = pendingCashflows(planned, row.currency_code ?? 'GBP')
                .some((p) => p.direction === 'expense' && !(p.origin_key ?? '').startsWith('weekly-plan:'));
            if (result.kind === 'missing') throw new Error('Invalid plan inputs');

            const symbol = row.currency_symbol ?? '£';
            // Fixed templates, never a template literal: source-keyed i18n
            // matches the exact English, and Home drops this into a
            // translate={false} line. Same templates as the onboarding reveal.
            const period =
                result.days > 0 && result.days % 7 === 0
                    ? tf(result.days === 7 ? '{count} week' : '{count} weeks', { '{count}': String(result.days / 7) })
                    : tf(result.days === 1 ? '{count} day' : '{count} days', { '{count}': String(result.days) });

            const next = result.nextPayment;

            setSnapshot({ userId, state: {
                status: 'ready',
                isPlanAccount: true,
                weekly: result.weekly,
                daily: result.kind === 'estimate' ? result.daily ?? null : null,
                left: result.kind === 'estimate' ? result.left : null,
                days: result.days,
                endDate,
                periodLabel: period,
                nextPayment: next
                    ? { name: next.name, amount: next.amount, due: next.due }
                    : null,
                beforeBills: result.beforeBills,
                shortfallCause: result.kind === 'shortfall'
                    ? result.dueCounted > 0 ? 'bills' : 'protected_money'
                    : null,
                kind: result.kind,
                shortBy: result.shortBy,
                ticks: result.days > 0
                    ? result.paymentsInPeriod.map((p) => {
                        const offset = Math.max(0, Math.min(result.days, daysBetweenIso(today, p.due)));
                        return offset / result.days;
                    })
                    : EMPTY_TICKS,
                currencySymbol: symbol,
                checkedInToday: isToday(lastCheckInAt),
                // Today counts even when the week read failed or lagged.
                checkInDaysThisWeek: Math.max(checkInDays, isToday(lastCheckInAt) ? 1 : 0),
                flow: vnext ? 'vnext' : null,
                billsUnknown: vnext && marker.billsUnknown === true && !billsAddedOnHome,
                estimatedBills,
                savedAt: marker.savedAt,
            } });
        } catch {
            // A known plan failure withholds its allowance; an unknown lookup leaves
            // non-plan accounts on their existing dashboard figure.
            if (gen !== genRef.current) return;
            setSnapshot({ userId, state: { ...IDLE, status: 'error', isPlanAccount } });
        }
    }, [userId]);

    useEffect(() => {
        void load();
        return () => { genRef.current += 1; };
        // refreshToken: the dashboard hands us its freshly fetched payload, so a
        // logged spend or balance check-in is reflected without a remount.
    }, [load, refreshToken]);

    // Coming back from the background is the other moment the number can be
    // stale — the day may have rolled over, or a payment may have landed.
    useEffect(() => {
        const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
            if (next === 'active') void load();
        });
        return () => { sub.remove(); };
    }, [load]);

    const setEndDate = useCallback(async (date: string) => {
        const days = daysBetweenIso(todayIso(), date);
        if (!userId || !planDate(date) || days <= 0) throw new Error('Choose a future date');
        const marker = await recoverPlanHome(userId);
        if (!marker || marker.userId !== userId) throw new Error('Plan unavailable');
        const { error } = await supabase.from('profiles').update({
            next_payday: date, stretch_horizon_days: days,
        }).eq('id', userId);
        if (error) throw error;
        await savePlanHomeToServer({ ...marker, endDate: date, dateMode: 'target', savedAt: new Date().toISOString() });
        // A saved plan update is a completed money action (meaningful return, EXPERIMENT.md).
        noteReturnAction(userId, 'plan_updated');
        await load();
    }, [userId, load]);

    return useMemo(() => ({ ...state, refresh: load, setEndDate }), [state, load, setEndDate]);
}

export default usePlanWeek;

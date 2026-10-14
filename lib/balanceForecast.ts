// lib/balanceForecast.ts
//
// Pure forward balance projection — no Supabase/RN imports so jest can load
// it directly. Iterates day-by-day from `now` out to `horizonDays`, applying
// known recurring outflows (subscriptions incl. BNPL installment caps and
// obligations), expected income events, and a steady discretionary spend
// rate.
//
// Two tracks are computed:
//   expected   — every income event lands as scheduled
//   guaranteed — only income marked `confirmed` lands
// The span between the two zero-crossings is the honest "you run out around
// here" zone. Manual wallets are predictable; linked-account income is not —
// a confidently wrong "you run out Tuesday" is worse than a truthful range.
//
// Day 0 is the live balance snapshot: charges dated today are assumed to be
// already reflected (or imminently reflected) in `startingBalance`, so
// projection events begin tomorrow.

import { getNextCycleDate, type SubscriptionCycle } from './subscriptionCycle';

export type ForecastEventKind = 'subscription' | 'obligation' | 'income';

export interface ForecastSubscription {
    merchant?: string | null;
    amount: number | string | null | undefined;
    cycle?: string | null;
    billing_day?: number | string | null;
    next_billing_date?: string | Date | null;
    is_active?: boolean | null;
    is_sample?: boolean | null;
    /** Non-null means the row is priced in its own currency (safeToSpend rule). */
    currency_code?: string | null;
    is_bnpl?: boolean | null;
    bnpl_installment_count?: number | null;
    bnpl_installments_paid?: number | null;
}

export interface ForecastObligation {
    name?: string | null;
    total_amount: number | string | null | undefined;
    currency_code?: string | null;
    frequency?: string | null;
    next_due_date?: string | Date | null;
    is_active?: boolean | null;
}

export interface ForecastIncomeEvent {
    date: string | Date;
    amount: number;
    label?: string | null;
    /** `confirmed` income lands on both tracks; `expected` only on the expected track. */
    confidence: 'confirmed' | 'expected';
    /** Only app-generated labels may pass through the UI dictionary. */
    labelIsUiKey?: boolean;
}

export interface BalanceForecastInputs {
    /** Liquid cash today (deriveLiquidCash output, or the manual wallet). */
    startingBalance: number;
    /**
     * Steady DISCRETIONARY spend per day. Pass the safe-to-spend daily
     * allowance (which already excludes bill reserves) or a recent
     * non-subscription average — never a figure that includes the bills we
     * subtract separately below, or they'd be double-counted.
     */
    dailySpendRate: number;
    subscriptions?: ForecastSubscription[] | null;
    obligations?: ForecastObligation[] | null;
    incomeEvents?: ForecastIncomeEvent[] | null;
    horizonDays?: number;
    homeCurrency?: string | null;
    now?: Date;
}

export interface ForecastEvent {
    kind: ForecastEventKind;
    label: string;
    labelIsUiKey?: boolean;
    /** Signed: outflows negative, income positive. */
    amount: number;
    /** Income only — whether the guaranteed track also received it. */
    confirmed?: boolean;
}

export interface ForecastDayPoint {
    date: Date;
    /** Local YYYY-MM-DD key, matching the calendar's mark map. */
    dateKey: string;
    /** End-of-day balance if every income event lands. */
    expected: number;
    /** End-of-day balance counting only confirmed income. */
    guaranteed: number;
    events: ForecastEvent[];
}

export interface ZeroCrossing {
    date: Date;
    dateKey: string;
    /** 0 = today. */
    dayIndex: number;
}

export interface BalanceForecast {
    points: ForecastDayPoint[];
    horizonDays: number;
    /** First day the expected track ends below zero, null if it never does. */
    zeroExpected: ZeroCrossing | null;
    /** First day the guaranteed track ends below zero. Always <= zeroExpected. */
    zeroGuaranteed: ZeroCrossing | null;
    /**
     * The honest range: starts where the pessimistic track runs out, ends
     * where the optimistic one does (null end = "could stretch past the
     * horizon if the income lands"). Null when even the guaranteed track
     * never crosses zero.
     */
    zeroZone: { start: ZeroCrossing; end: ZeroCrossing | null } | null;
    /** True when both tracks agree (same crossing day, or neither crosses). */
    isConfident: boolean;
    minExpected: number;
    endExpected: number;
    endGuaranteed: number;
}

const DEFAULT_HORIZON_DAYS = 60;
const MIN_HORIZON_DAYS = 7;
// Must fit the longest student span (late-Apr instalment → late-Sep instalment
// ≈ 154 days + padding) or the card's committed-bills math would silently stop
// short of "until your loan lands".
const MAX_HORIZON_DAYS = 180;
// Same guard rationale as calendar.tsx MAX_BILLING_PROJECTIONS.
const MAX_PROJECTIONS_PER_ITEM = 400;

function toPositiveNumber(value: number | string | null | undefined): number | null {
    if (value === null || value === undefined) return null;
    const n = typeof value === 'number' ? value : parseFloat(String(value));
    if (!Number.isFinite(n) || n <= 0) return null;
    return n;
}

/**
 * Parse a DB date defensively: take the LEADING YYYY-MM-DD from any string so
 * timestamptz columns land on the intended local day for +offset users (the
 * goals.target_date lesson), falling back to the native parser.
 */
export function parseForecastDate(value: string | Date | null | undefined): Date | null {
    if (!value) return null;
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : startOfLocalDay(value);
    }
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value).trim());
    if (m) {
        const date = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        return date.getFullYear() === Number(m[1]) && date.getMonth() === Number(m[2]) - 1 && date.getDate() === Number(m[3]) ? date : null;
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : startOfLocalDay(parsed);
}

function startOfLocalDay(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    return next;
}

function toDateKey(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function normalizeCycle(raw: string | null | undefined): SubscriptionCycle {
    if (raw === 'weekly' || raw === 'biweekly' || raw === 'yearly') return raw;
    return 'monthly';
}

/** Skip rows priced in a currency we can't compare to the home currency. */
function isForeignCurrency(rowCurrency: string | null | undefined, homeCurrency: string | null | undefined): boolean {
    if (!rowCurrency) return false;
    if (!homeCurrency) return true;
    return rowCurrency.toUpperCase() !== homeCurrency.toUpperCase();
}

interface Occurrence {
    dateKey: string;
    event: ForecastEvent;
}

function subscriptionOccurrences(
    sub: ForecastSubscription,
    today: Date,
    horizonEnd: Date,
    homeCurrency: string | null | undefined,
): Occurrence[] {
    if (sub.is_active === false || sub.is_sample === true) return [];
    if (isForeignCurrency(sub.currency_code, homeCurrency)) return [];
    const amount = toPositiveNumber(sub.amount);
    if (amount === null) return [];

    const firstDue = parseForecastDate(sub.next_billing_date);
    if (!firstDue) return [];

    // billing_day of 0/NaN would break the monthly clamp — fall back to the
    // due date's own day-of-month, never 0 (same guard as safeToSpend).
    const rawBillingDay = toPositiveNumber(sub.billing_day);
    const billingDay = rawBillingDay !== null ? Math.floor(rawBillingDay) : firstDue.getDate();

    const cycle = normalizeCycle(sub.cycle);

    // Remaining BNPL installments: passed charges are already in
    // bnpl_installments_paid, so only future occurrences consume the cap.
    let remaining = Number.POSITIVE_INFINITY;
    if (sub.is_bnpl && typeof sub.bnpl_installment_count === 'number' && sub.bnpl_installment_count > 0) {
        const paid = typeof sub.bnpl_installments_paid === 'number' ? sub.bnpl_installments_paid : 0;
        remaining = Math.max(0, sub.bnpl_installment_count - paid);
    }

    const occurrences: Occurrence[] = [];
    let cursor = firstDue;
    let guard = 0;
    while (cursor.getTime() <= horizonEnd.getTime() && remaining > 0 && guard < MAX_PROJECTIONS_PER_ITEM) {
        if (cursor.getTime() > today.getTime()) {
            occurrences.push({
                dateKey: toDateKey(cursor),
                event: {
                    kind: 'subscription',
                    label: sub.merchant?.trim() || 'Subscription',
                    amount: -amount,
                },
            });
            remaining -= 1;
        }
        cursor = startOfLocalDay(getNextCycleDate(cursor, cycle, billingDay));
        guard += 1;
    }
    return occurrences;
}

function addMonthsClamped(date: Date, months: number, anchorDay: number): Date {
    const total = date.getMonth() + months;
    const year = date.getFullYear() + Math.floor(total / 12);
    const month = ((total % 12) + 12) % 12;
    const lastDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(anchorDay, lastDay));
}

function advanceObligation(from: Date, frequency: string | null | undefined, anchorDay: number): Date {
    switch (frequency) {
        case 'weekly':
            return addDays(from, 7);
        case 'biweekly':
            return addDays(from, 14);
        case 'quarterly':
            return addMonthsClamped(from, 3, anchorDay);
        case 'semi_annual':
            return addMonthsClamped(from, 6, anchorDay);
        case 'yearly':
            return addMonthsClamped(from, 12, anchorDay);
        case 'monthly':
        default:
            return addMonthsClamped(from, 1, anchorDay);
    }
}

function obligationOccurrences(
    obligation: ForecastObligation,
    today: Date,
    horizonEnd: Date,
    homeCurrency: string | null | undefined,
): Occurrence[] {
    if (obligation.is_active === false) return [];
    if (isForeignCurrency(obligation.currency_code, homeCurrency)) return [];
    const amount = toPositiveNumber(obligation.total_amount);
    if (amount === null) return [];

    const firstDue = parseForecastDate(obligation.next_due_date);
    if (!firstDue) return [];
    const anchorDay = firstDue.getDate();

    const occurrences: Occurrence[] = [];
    let cursor = firstDue;
    let guard = 0;
    while (cursor.getTime() <= horizonEnd.getTime() && guard < MAX_PROJECTIONS_PER_ITEM) {
        if (cursor.getTime() > today.getTime()) {
            occurrences.push({
                dateKey: toDateKey(cursor),
                event: {
                    kind: 'obligation',
                    label: obligation.name?.trim() || 'Bill',
                    amount: -amount,
                },
            });
        }
        if (obligation.frequency === 'once') break;
        cursor = advanceObligation(cursor, obligation.frequency, anchorDay);
        guard += 1;
    }
    return occurrences;
}

function incomeOccurrences(
    events: ForecastIncomeEvent[] | null | undefined,
    today: Date,
    horizonEnd: Date,
): Occurrence[] {
    if (!events?.length) return [];
    const occurrences: Occurrence[] = [];
    for (const event of events) {
        if (!Number.isFinite(event.amount) || event.amount <= 0) continue;
        const date = parseForecastDate(event.date);
        if (!date) continue;
        if (date.getTime() <= today.getTime() || date.getTime() > horizonEnd.getTime()) continue;
        occurrences.push({
            dateKey: toDateKey(date),
            event: {
                kind: 'income',
                label: event.label?.trim() || 'Income',
                ...(!event.label?.trim() || event.labelIsUiKey ? { labelIsUiKey: true } : {}),
                amount: event.amount,
                confirmed: event.confidence === 'confirmed',
            },
        });
    }
    return occurrences;
}

/** Shared bill reservations, without the chart's horizon/display limits. */
export function scheduledOutflowTotal(subscriptions: ForecastSubscription[], obligations: ForecastObligation[], currency: string, from: Date, through: Date): number {
    return [...subscriptions.flatMap(s => subscriptionOccurrences(s, from, through, currency)),
        ...obligations.flatMap(o => obligationOccurrences(o, from, through, currency))]
        .reduce((sum, o) => sum + Math.max(0, -o.event.amount), 0);
}

export function deriveBalanceForecast(inputs: BalanceForecastInputs): BalanceForecast {
    const now = inputs.now ?? new Date();
    const today = startOfLocalDay(now);
    const horizonDays = Math.max(
        MIN_HORIZON_DAYS,
        Math.min(MAX_HORIZON_DAYS, Math.floor(Number.isFinite(inputs.horizonDays) ? inputs.horizonDays! : DEFAULT_HORIZON_DAYS)),
    );
    const horizonEnd = addDays(today, horizonDays);
    const dailySpendRate =
        Number.isFinite(inputs.dailySpendRate) && inputs.dailySpendRate > 0 ? inputs.dailySpendRate : 0;
    const startingBalance = Number.isFinite(inputs.startingBalance) ? inputs.startingBalance : 0;

    const byDay = new Map<string, ForecastEvent[]>();
    const push = (occ: Occurrence) => {
        const list = byDay.get(occ.dateKey);
        if (list) list.push(occ.event);
        else byDay.set(occ.dateKey, [occ.event]);
    };
    for (const sub of inputs.subscriptions ?? []) {
        subscriptionOccurrences(sub, today, horizonEnd, inputs.homeCurrency).forEach(push);
    }
    for (const obligation of inputs.obligations ?? []) {
        obligationOccurrences(obligation, today, horizonEnd, inputs.homeCurrency).forEach(push);
    }
    incomeOccurrences(inputs.incomeEvents, today, horizonEnd).forEach(push);

    const points: ForecastDayPoint[] = [
        {
            date: today,
            dateKey: toDateKey(today),
            expected: startingBalance,
            guaranteed: startingBalance,
            events: [],
        },
    ];

    let expected = startingBalance;
    let guaranteed = startingBalance;
    let zeroExpected: ZeroCrossing | null = startingBalance < 0
        ? { date: today, dateKey: toDateKey(today), dayIndex: 0 }
        : null;
    let zeroGuaranteed: ZeroCrossing | null = zeroExpected;
    let minExpected = startingBalance;

    for (let dayIndex = 1; dayIndex <= horizonDays; dayIndex += 1) {
        const date = addDays(today, dayIndex);
        const dateKey = toDateKey(date);
        const events = byDay.get(dateKey) ?? [];

        expected -= dailySpendRate;
        guaranteed -= dailySpendRate;
        for (const event of events) {
            if (event.kind === 'income') {
                expected += event.amount;
                if (event.confirmed) guaranteed += event.amount;
            } else {
                expected += event.amount;
                guaranteed += event.amount;
            }
        }

        // Ignore floating-point residue at zero (e.g. ten daily 0.1 spends).
        // This tolerance is far below even a three-decimal currency's unit.
        if (Math.abs(expected) < 1e-9) expected = 0;
        if (Math.abs(guaranteed) < 1e-9) guaranteed = 0;
        if (!zeroExpected && expected < 0) {
            zeroExpected = { date, dateKey, dayIndex };
        }
        if (!zeroGuaranteed && guaranteed < 0) {
            zeroGuaranteed = { date, dateKey, dayIndex };
        }
        if (expected < minExpected) minExpected = expected;

        points.push({ date, dateKey, expected, guaranteed, events });
    }

    const zeroZone = zeroGuaranteed
        ? { start: zeroGuaranteed, end: zeroExpected }
        : null;
    const isConfident =
        (zeroExpected === null && zeroGuaranteed === null) ||
        (zeroExpected !== null && zeroGuaranteed !== null && zeroExpected.dateKey === zeroGuaranteed.dateKey);

    return {
        points,
        horizonDays,
        zeroExpected,
        zeroGuaranteed,
        zeroZone,
        isConfident,
        minExpected,
        endExpected: expected,
        endGuaranteed: guaranteed,
    };
}

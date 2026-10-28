// The Stash for Business cash engine: a dated 30-day forecast and the
// "Can the business afford this?" check (plan §7).
//
// For every forecast day:
//   closing  = opening + receipts − payments
//   headroom = closing − remaining protected reserves − operating buffer
// Every day is evaluated, not only the last: a positive day-30 balance can hide
// a shortfall on day 12. A proposal fits only if no day's headroom goes below 0.
//
// Rules this file keeps (plan §7, brief "The cash engine"):
// - Integer pence, one currency (GBP). Calendar-day keys via utils/calendarDays
//   (the clocks changed on 25 October; no ms maths).
// - Unknown, stale and confirmed zero are different. Missing bills, a missing or
//   stale balance, an unchosen buffer or unreviewed duplicates return an
//   INCOMPLETE result naming what is missing, never a verdict.
// - Unconfirmed receipts are listed apart and excluded from the verdict.
// - Internal transfers never change combined cash; owner money and loans are
//   cash in but not sales.
// - A bill paid from a reserve uses up the reserve on the same day, so it is
//   deducted once, not twice.
// - Items dated on or before the balance date are taken as already in it.
//
// Pure — no React, no supabase, no react-native, no clock. `today` is passed in.

import { dayKeyFromNumber, dayNumberFromKey } from '../../utils/calendarDays';
import { findPossibleDuplicates, type DuplicatePair } from './duplicates';
import { BUSINESS_CURRENCY, isPence, type Pence } from './money';
import { inputsFingerprint } from './fingerprint';
import type { BusinessInputs, DayKey, Obligation, ObligationDirection, ObligationNature, Proposal } from './types';

/** Bump on any change that can alter a figure. Stored with every saved decision. */
export const CALC_VERSION = 'business-cash/1.0.0';
export const HORIZON_DAYS = 30;
/** A balance read more than this many days ago is stale. */
export const STALE_AFTER_DAYS = 7;
/** The "customers pay late" case: confirmed customer receipts arrive two weeks after their date. */
export const LATE_RECEIPT_DELAY_DAYS = 14;

export type MissingItem =
    | { kind: 'no_balance' }
    | { kind: 'balance_stale'; asOf: DayKey; daysOld: number }
    | { kind: 'balance_in_future'; asOf: DayKey }
    | { kind: 'bills_unknown' }
    | { kind: 'reserves_unknown' }
    | { kind: 'buffer_unset' }
    | { kind: 'unsupported_currency'; ids: string[] }
    | { kind: 'invalid_record'; ids: string[] }
    | { kind: 'possible_duplicates'; pairs: DuplicatePair[] }
    | { kind: 'invalid_proposal'; reason: 'amount' | 'date' }
    | { kind: 'date_outside_forecast'; date: DayKey; lastDate: DayKey };

export interface ForecastItem {
    /** The record's id; a proposal uses 'proposal'. Monthly repeats share the record id. */
    id: string;
    label: string;
    direction: ObligationDirection;
    nature: ObligationNature;
    amountPence: Pence;
    /** The day it lands in this forecast (may differ from the record's date: overdue, delayed). */
    date: DayKey;
    reserveId: string | null;
    /** How much of this payment came out of a reserve rather than free cash. */
    fromReservePence: Pence;
}

export interface DayRow {
    date: DayKey;
    openingPence: Pence;
    receiptsPence: Pence;
    paymentsPence: Pence;
    closingPence: Pence;
    reserveRemainingPence: Pence;
    headroomPence: Pence;
    items: ForecastItem[];
}

export type Assumption =
    | { kind: 'balance'; asOf: DayKey; amountPence: Pence }
    | { kind: 'horizon'; from: DayKey; to: DayKey; days: number }
    | { kind: 'buffer'; amountPence: Pence }
    | { kind: 'reserves'; amountPence: Pence }
    | { kind: 'no_bills_confirmed' }
    | { kind: 'unconfirmed_receipts_excluded'; count: number; amountPence: Pence }
    | { kind: 'overdue_receipts_excluded'; count: number; amountPence: Pence }
    | { kind: 'overdue_payments_today'; count: number; amountPence: Pence }
    | { kind: 'transfers_excluded'; count: number; amountPence: Pence }
    | { kind: 'non_trading_cash_in'; amountPence: Pence }
    | { kind: 'covered_by_balance'; count: number }
    | { kind: 'receipts_delayed'; days: number };

export interface CompleteForecast {
    status: 'complete';
    calcVersion: string;
    currency: typeof BUSINESS_CURRENCY;
    inputsFingerprint: string;
    today: DayKey;
    endDate: DayKey;
    balanceAsOf: DayKey;
    /** The confirmed balance as the owner entered it. */
    cashPence: Pence;
    /** Every payment due in the window (base case), including any paid from a reserve. */
    commitmentsPence: Pence;
    /** The part of those payments that free cash must cover (reserves cover the rest). */
    commitmentsFromCashPence: Pence;
    /** Confirmed receipts counted in the forecast. */
    receiptsPence: Pence;
    /** Of receiptsPence: owner money and loans — cash, but not sales. */
    nonTradingReceiptsPence: Pence;
    reservePence: Pence;
    bufferPence: Pence;
    /** The lowest headroom in the window: what could be spent today without breaching a protection on any day. */
    uncommittedPence: Pence;
    lowest: { date: DayKey; headroomPence: Pence; closingPence: Pence };
    /** The first day headroom goes below zero, and by how much. null = no shortfall. */
    firstShortfall: { date: DayKey; gapPence: Pence } | null;
    /** The deepest gap in the window, when there is one. */
    largestGap: { date: DayKey; gapPence: Pence } | null;
    days: DayRow[];
    unconfirmedReceipts: ForecastItem[];
    overdueReceipts: ForecastItem[];
    overduePayments: ForecastItem[];
    excludedTransfers: ForecastItem[];
    assumptions: Assumption[];
}

export interface IncompleteResult {
    status: 'incomplete';
    calcVersion: string;
    inputsFingerprint: string;
    missing: MissingItem[];
}

export type ForecastResult = CompleteForecast | IncompleteResult;

export interface ForecastOptions {
    /** Delay every confirmed customer (trading) receipt by this many days. */
    delayReceiptsByDays?: number;
    /** Extra payments to include, e.g. a proposal. */
    extraPayments?: ForecastItem[];
}

function sum(values: number[]): number {
    return values.reduce((a, b) => a + b, 0);
}

/** The same day of the month `months` later, clamped to the month's last day (31 Jan → 28/29 Feb). */
export function addMonthsToKey(key: DayKey, months: number): DayKey | null {
    const n = dayNumberFromKey(key);
    if (n === null) return null;
    const d = new Date(n * 86_400_000);
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + months;
    const day = d.getUTCDate();
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const target = Date.UTC(year, month, Math.min(day, lastDay));
    return dayKeyFromNumber(Math.floor(target / 86_400_000));
}

/** Every date a record falls on from `fromDay` to `toDay` inclusive (day numbers). */
export function occurrencesBetween(start: DayKey, repeat: 'none' | 'monthly', fromDay: number, toDay: number): DayKey[] {
    const startDay = dayNumberFromKey(start);
    if (startDay === null) return [];
    if (repeat === 'none') return startDay >= fromDay && startDay <= toDay ? [start] : [];
    const out: DayKey[] = [];
    for (let i = 0; i < 400; i++) {
        const key = addMonthsToKey(start, i);
        if (key === null) break;
        const n = dayNumberFromKey(key)!;
        if (n > toDay) break;
        if (n >= fromDay) out.push(key);
    }
    return out;
}

function findMissing(inputs: BusinessInputs, todayNum: number): MissingItem[] {
    const missing: MissingItem[] = [];
    const { balance } = inputs;
    if (!balance || !isPence(balance.amountPence) || dayNumberFromKey(balance.asOf) === null) {
        missing.push({ kind: 'no_balance' });
    } else {
        const daysOld = todayNum - dayNumberFromKey(balance.asOf)!;
        if (daysOld < 0) missing.push({ kind: 'balance_in_future', asOf: balance.asOf });
        else if (daysOld > STALE_AFTER_DAYS) missing.push({ kind: 'balance_stale', asOf: balance.asOf, daysOld });
    }

    const livePayments = inputs.obligations.filter((o) => o.direction === 'payment' && o.status === 'expected');
    // 'entered' with every bill since deleted is not "no bills": it is unknown again.
    if (inputs.billsState === 'unknown' || (inputs.billsState === 'entered' && livePayments.length === 0)) {
        missing.push({ kind: 'bills_unknown' });
    }
    if (inputs.reservesState === 'unknown' || (inputs.reservesState === 'entered' && inputs.reserves.length === 0)) {
        missing.push({ kind: 'reserves_unknown' });
    }
    if (inputs.bufferPence === null || !isPence(inputs.bufferPence) || inputs.bufferPence < 0) {
        missing.push({ kind: 'buffer_unset' });
    }

    const foreign: string[] = [];
    if (inputs.currency !== BUSINESS_CURRENCY) foreign.push('business');
    if (balance && balance.currency !== BUSINESS_CURRENCY) foreign.push(balance.id);
    for (const o of inputs.obligations) if (o.status === 'expected' && o.currency !== BUSINESS_CURRENCY) foreign.push(o.id);
    for (const r of inputs.reserves) if (r.currency !== BUSINESS_CURRENCY) foreign.push(r.id);
    if (foreign.length) missing.push({ kind: 'unsupported_currency', ids: foreign });

    const invalid: string[] = [];
    for (const o of inputs.obligations) {
        if (o.status !== 'expected') continue;
        if (!isPence(o.amountPence) || o.amountPence <= 0 || dayNumberFromKey(o.dueDate) === null) invalid.push(o.id);
        if (o.reserveId && !inputs.reserves.some((r) => r.id === o.reserveId)) invalid.push(o.id);
    }
    for (const r of inputs.reserves) if (!isPence(r.amountPence) || r.amountPence < 0) invalid.push(r.id);
    if (invalid.length) missing.push({ kind: 'invalid_record', ids: [...new Set(invalid)] });

    const pairs = findPossibleDuplicates(inputs.obligations);
    if (pairs.length) missing.push({ kind: 'possible_duplicates', pairs });
    return missing;
}

function toItem(o: Obligation, date: DayKey): ForecastItem {
    return {
        id: o.id,
        label: o.label,
        direction: o.direction,
        nature: o.nature,
        amountPence: o.amountPence,
        date,
        reserveId: o.direction === 'payment' ? o.reserveId ?? null : null,
        fromReservePence: 0,
    };
}

/**
 * The 30-day forecast from `today` (inclusive). Incomplete when any input the
 * verdict depends on is missing, stale or unreviewed.
 */
export function forecastCash(inputs: BusinessInputs, today: DayKey, options: ForecastOptions = {}): ForecastResult {
    const fingerprint = inputsFingerprint(inputs);
    const todayNum = dayNumberFromKey(today);
    if (todayNum === null) throw new Error(`forecastCash: invalid today ${today}`);
    const missing = findMissing(inputs, todayNum);
    if (missing.length) return { status: 'incomplete', calcVersion: CALC_VERSION, inputsFingerprint: fingerprint, missing };

    const balance = inputs.balance!;
    const asOfNum = dayNumberFromKey(balance.asOf)!;
    const endNum = todayNum + HORIZON_DAYS - 1;
    const delay = options.delayReceiptsByDays ?? 0;

    const counted: ForecastItem[] = [];
    const unconfirmedReceipts: ForecastItem[] = [];
    const overdueReceipts: ForecastItem[] = [];
    const overduePayments: ForecastItem[] = [];
    const excludedTransfers: ForecastItem[] = [];
    let coveredByBalance = 0;

    for (const o of inputs.obligations) {
        if (o.status !== 'expected') continue;
        const startNum = dayNumberFromKey(o.dueDate)!;
        if (o.repeat === 'none' && startNum <= asOfNum) {
            coveredByBalance += 1;
            continue;
        }
        // Occurrences after the balance date: earlier ones are already in it.
        for (const date of occurrencesBetween(o.dueDate, o.repeat, asOfNum + 1, endNum)) {
            const n = dayNumberFromKey(date)!;
            const item = toItem(o, date);
            if (o.nature === 'internal_transfer') {
                if (n >= todayNum) excludedTransfers.push(item);
                continue;
            }
            if (o.direction === 'receipt') {
                if (n < todayNum) {
                    overdueReceipts.push(item);
                } else if (!o.confirmed) {
                    unconfirmedReceipts.push(item);
                } else if (delay > 0 && o.nature === 'trading') {
                    const shifted = n + delay;
                    if (shifted <= endNum) counted.push({ ...item, date: dayKeyFromNumber(shifted) });
                } else {
                    counted.push(item);
                }
            } else if (n < todayNum) {
                // Due since the balance was read and not marked paid: assume it still leaves today.
                const moved = { ...item, date: today };
                overduePayments.push(moved);
                counted.push(moved);
            } else {
                counted.push(item);
            }
        }
    }
    for (const extra of options.extraPayments ?? []) {
        const n = dayNumberFromKey(extra.date);
        if (n !== null && n >= todayNum && n <= endNum) counted.push({ ...extra, fromReservePence: 0 });
    }

    const reserveLeft = new Map(inputs.reserves.map((r) => [r.id, r.amountPence]));
    const bufferPence = inputs.bufferPence!;
    const days: DayRow[] = [];
    // Movements between the balance date and today (overdue payments) are dated today, so today opens on the balance.
    let opening = balance.amountPence;
    for (let n = todayNum; n <= endNum; n++) {
        const date = dayKeyFromNumber(n);
        const items = counted.filter((i) => i.date === date).map((i) => ({ ...i }));
        let receipts = 0;
        let payments = 0;
        for (const item of items) {
            if (item.direction === 'receipt') {
                receipts += item.amountPence;
                continue;
            }
            payments += item.amountPence;
            if (item.reserveId && reserveLeft.has(item.reserveId)) {
                const left = reserveLeft.get(item.reserveId)!;
                const used = Math.min(left, item.amountPence);
                reserveLeft.set(item.reserveId, left - used);
                item.fromReservePence = used;
            }
        }
        const closing = opening + receipts - payments;
        const reserveRemaining = sum([...reserveLeft.values()]);
        days.push({
            date,
            openingPence: opening,
            receiptsPence: receipts,
            paymentsPence: payments,
            closingPence: closing,
            reserveRemainingPence: reserveRemaining,
            headroomPence: closing - reserveRemaining - bufferPence,
            items,
        });
        opening = closing;
    }

    let lowestRow = days[0];
    for (const d of days) if (d.headroomPence < lowestRow.headroomPence) lowestRow = d;
    const firstShort = days.find((d) => d.headroomPence < 0) ?? null;

    const dayItems = days.flatMap((d) => d.items);
    const payments = dayItems.filter((i) => i.direction === 'payment');
    const receipts = dayItems.filter((i) => i.direction === 'receipt');
    const commitmentsPence = sum(payments.map((i) => i.amountPence));
    const fromReserve = sum(payments.map((i) => i.fromReservePence));
    const nonTrading = sum(receipts.filter((i) => i.nature !== 'trading').map((i) => i.amountPence));
    const reservePence = sum(inputs.reserves.map((r) => r.amountPence));

    const assumptions: Assumption[] = [
        { kind: 'balance', asOf: balance.asOf, amountPence: balance.amountPence },
        { kind: 'horizon', from: today, to: dayKeyFromNumber(endNum), days: HORIZON_DAYS },
        { kind: 'reserves', amountPence: reservePence },
        { kind: 'buffer', amountPence: bufferPence },
    ];
    if (inputs.billsState === 'confirmed_none') assumptions.push({ kind: 'no_bills_confirmed' });
    if (unconfirmedReceipts.length) {
        assumptions.push({ kind: 'unconfirmed_receipts_excluded', count: unconfirmedReceipts.length, amountPence: sum(unconfirmedReceipts.map((i) => i.amountPence)) });
    }
    if (overdueReceipts.length) {
        assumptions.push({ kind: 'overdue_receipts_excluded', count: overdueReceipts.length, amountPence: sum(overdueReceipts.map((i) => i.amountPence)) });
    }
    if (overduePayments.length) {
        assumptions.push({ kind: 'overdue_payments_today', count: overduePayments.length, amountPence: sum(overduePayments.map((i) => i.amountPence)) });
    }
    if (excludedTransfers.length) {
        assumptions.push({ kind: 'transfers_excluded', count: excludedTransfers.length, amountPence: sum(excludedTransfers.map((i) => i.amountPence)) });
    }
    if (nonTrading > 0) assumptions.push({ kind: 'non_trading_cash_in', amountPence: nonTrading });
    if (coveredByBalance > 0) assumptions.push({ kind: 'covered_by_balance', count: coveredByBalance });
    if (delay > 0) assumptions.push({ kind: 'receipts_delayed', days: delay });

    let largest: DayRow | null = null;
    for (const d of days) if (d.headroomPence < 0 && (!largest || d.headroomPence < largest.headroomPence)) largest = d;

    return {
        status: 'complete',
        calcVersion: CALC_VERSION,
        currency: BUSINESS_CURRENCY,
        inputsFingerprint: fingerprint,
        today,
        endDate: dayKeyFromNumber(endNum),
        balanceAsOf: balance.asOf,
        cashPence: balance.amountPence,
        commitmentsPence,
        commitmentsFromCashPence: commitmentsPence - fromReserve,
        receiptsPence: sum(receipts.map((i) => i.amountPence)),
        nonTradingReceiptsPence: nonTrading,
        reservePence,
        bufferPence,
        uncommittedPence: lowestRow.headroomPence,
        lowest: { date: lowestRow.date, headroomPence: lowestRow.headroomPence, closingPence: lowestRow.closingPence },
        firstShortfall: firstShort ? { date: firstShort.date, gapPence: -firstShort.headroomPence } : null,
        largestGap: largest ? { date: largest.date, gapPence: -largest.headroomPence } : null,
        days,
        unconfirmedReceipts,
        overdueReceipts,
        overduePayments,
        excludedTransfers,
        assumptions,
    };
}

export interface AffordabilityResult {
    status: 'complete';
    calcVersion: string;
    inputsFingerprint: string;
    proposal: Proposal;
    /** Every date the proposal is paid inside the window (two for a monthly cost started early enough). */
    occurrences: DayKey[];
    /** True when no day's headroom goes below zero with the proposal included. */
    fits: boolean;
    /** True when the forecast was already short before the proposal. */
    alreadyShort: boolean;
    /** The most that could leave on the proposal's first date without breaching a protection on any later day (before the proposal). */
    roomOnDatePence: Pence;
    before: CompleteForecast;
    after: CompleteForecast;
    /** The same proposal if confirmed customer receipts arrive two weeks late. */
    afterIfPaidLate: CompleteForecast;
}

export type AffordabilityCheck = AffordabilityResult | IncompleteResult;

/** "Can the business afford this?" for one proposal, on the same figures as the overview. */
export function assessAffordability(inputs: BusinessInputs, today: DayKey, proposal: Proposal): AffordabilityCheck {
    const before = forecastCash(inputs, today);
    if (before.status === 'incomplete') return before;

    const proposalMissing: MissingItem[] = [];
    if (!isPence(proposal.amountPence) || proposal.amountPence <= 0) proposalMissing.push({ kind: 'invalid_proposal', reason: 'amount' });
    const dateNum = dayNumberFromKey(proposal.date);
    const todayNum = dayNumberFromKey(today)!;
    const endNum = dayNumberFromKey(before.endDate)!;
    if (dateNum === null) proposalMissing.push({ kind: 'invalid_proposal', reason: 'date' });
    else if (dateNum < todayNum || dateNum > endNum) proposalMissing.push({ kind: 'date_outside_forecast', date: proposal.date, lastDate: before.endDate });
    if (proposalMissing.length) {
        return { status: 'incomplete', calcVersion: CALC_VERSION, inputsFingerprint: before.inputsFingerprint, missing: proposalMissing };
    }

    const occurrences = occurrencesBetween(proposal.date, proposal.repeat, todayNum, endNum);
    const extraPayments: ForecastItem[] = occurrences.map((date) => ({
        id: 'proposal',
        label: proposal.label,
        direction: 'payment',
        nature: 'trading',
        amountPence: proposal.amountPence,
        date,
        reserveId: null,
        fromReservePence: 0,
    }));
    const after = forecastCash(inputs, today, { extraPayments }) as CompleteForecast;
    const afterIfPaidLate = forecastCash(inputs, today, { extraPayments, delayReceiptsByDays: LATE_RECEIPT_DELAY_DAYS }) as CompleteForecast;

    return {
        status: 'complete',
        calcVersion: CALC_VERSION,
        inputsFingerprint: before.inputsFingerprint,
        proposal,
        occurrences,
        fits: after.firstShortfall === null,
        alreadyShort: before.firstShortfall !== null,
        roomOnDatePence: Math.min(...before.days.filter((d) => dayNumberFromKey(d.date)! >= dateNum!).map((d) => d.headroomPence)),
        before,
        after,
        afterIfPaidLate,
    };
}

// "Compare purchase dates" (plan §4): the same proposal tried on every day of
// the forecast, so the owner can see the earliest day it fits and how much is
// left on each day.
//
// Same figures as the overview and "Can the business afford this?": each date
// is a full forecastCash run with the proposal added. No figures are new.
//
// The forecast only sees 30 days. A later date leaves fewer days after it in
// view, so a late date can look roomier only because the bills after the
// horizon are unknown. The caller shows `horizonEnd` beside the comparison.
//
// Pure — no React, no supabase, no react-native, no clock.

import { dayKeyFromNumber, dayNumberFromKey } from '../../utils/calendarDays';
import { CALC_VERSION, forecastCash, occurrencesBetween, type CompleteForecast, type ForecastItem, type IncompleteResult } from './cashEngine';
import { isPence, type Pence } from './money';
import type { BusinessInputs, DayKey, Proposal } from './types';

export interface DateOption {
    date: DayKey;
    fits: boolean;
    /** Lowest headroom across the window with the proposal on this date. Negative = the gap. */
    lowestHeadroomPence: Pence;
    /** First day headroom goes below zero with the proposal on this date. */
    firstShortfallDate: DayKey | null;
}

export interface DateComparison {
    status: 'complete';
    calcVersion: string;
    inputsFingerprint: string;
    /** One option per forecast day, today first. */
    options: DateOption[];
    /** The first day from which the proposal keeps every day at or above zero. */
    earliestFit: DateOption | null;
    /** The last day the forecast covers: the comparison cannot see past it. */
    horizonEnd: DayKey;
}

function withProposal(inputs: BusinessInputs, today: DayKey, proposal: Proposal, date: DayKey, todayNum: number, endNum: number): CompleteForecast {
    const extraPayments: ForecastItem[] = occurrencesBetween(date, proposal.repeat, todayNum, endNum).map((d) => ({
        id: 'proposal',
        label: proposal.label,
        direction: 'payment',
        nature: 'trading',
        amountPence: proposal.amountPence,
        date: d,
        reserveId: null,
        fromReservePence: 0,
    }));
    return forecastCash(inputs, today, { extraPayments }) as CompleteForecast;
}

/** The proposal tried on each forecast day. Incomplete when the base forecast is, or the amount is not valid. */
export function comparePurchaseDates(inputs: BusinessInputs, today: DayKey, proposal: Proposal): DateComparison | IncompleteResult {
    const base = forecastCash(inputs, today);
    if (base.status === 'incomplete') return base;
    if (!isPence(proposal.amountPence) || proposal.amountPence <= 0) {
        return { status: 'incomplete', calcVersion: CALC_VERSION, inputsFingerprint: base.inputsFingerprint, missing: [{ kind: 'invalid_proposal', reason: 'amount' }] };
    }
    const todayNum = dayNumberFromKey(today)!;
    const endNum = dayNumberFromKey(base.endDate)!;
    const options: DateOption[] = [];
    for (let n = todayNum; n <= endNum; n++) {
        const date = dayKeyFromNumber(n);
        const after = withProposal(inputs, today, proposal, date, todayNum, endNum);
        options.push({
            date,
            fits: after.firstShortfall === null,
            lowestHeadroomPence: after.lowest.headroomPence,
            firstShortfallDate: after.firstShortfall?.date ?? null,
        });
    }
    return {
        status: 'complete',
        calcVersion: CALC_VERSION,
        inputsFingerprint: base.inputsFingerprint,
        options,
        earliestFit: options.find((o) => o.fits) ?? null,
        horizonEnd: base.endDate,
    };
}

/**
 * A short list to show: the date asked about, the earliest date it fits (if
 * different), then one date a week later each week, without repeats. Sorted by date.
 */
export function shortlistDates(c: DateComparison, asked: DayKey): DateOption[] {
    const byDate = new Map(c.options.map((o) => [o.date, o]));
    const picks = new Map<DayKey, DateOption>();
    const add = (o: DateOption | undefined | null) => o && picks.set(o.date, o);
    add(byDate.get(asked));
    add(c.earliestFit);
    const askedNum = dayNumberFromKey(asked);
    if (askedNum !== null) for (let w = 1; w <= 3; w++) add(byDate.get(dayKeyFromNumber(askedNum + 7 * w)));
    return [...picks.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

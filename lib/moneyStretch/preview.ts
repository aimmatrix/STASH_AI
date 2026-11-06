// lib/moneyStretch/preview.ts
//
// "Make it last" preview: how much a person can spend each day if today's cash
// has to reach the day new money lands.
//
//   covered days  = today .. the day BEFORE `moneyArrives`  (the arrival day never
//                   creates cash, so it is not a covered day: 5 Nov to 19 Nov is
//                   14 days, 5-18 Nov inclusive)
//   spendable     = cash - bills due before the money arrives - money kept aside
//   per day       = floor(spendable / days) in minor units, but never above the user's own
//                   daily budget ceiling when they have one (the hero caps its figure the same
//                   way: monthly budget x 12 / 365); what the ceiling holds back stays in the pot
//
// Pure: no I/O, no React. Day counts use utils/calendarDays (DST-safe).

import { localDayNumber } from '../../utils/calendarDays';
import { addDays, parseRunwayDate, startOfLocalDay, toRunwayDate } from '../runway';
import { fromMinor, minorFactorFor, toMinor } from './money';

export interface StretchPreviewInput {
    /** Spendable cash now (home currency, major units). Known zero is 0; unknown must not be passed here. */
    cash: number;
    /** Unpaid bills falling due on or before the last covered day, including overdue ones. */
    billsBeforeEnd: number;
    /** Money the user chose to protect (a goal, a pot). Not released automatically. */
    keptAside: number;
    /** What goals take over the whole period (the hero's own goal hold x days). 0 = none. */
    goalHold?: number;
    /** Any instant on "today" (local day is used). */
    today: Date;
    /** The day new money lands (Date or 'YYYY-MM-DD'). Must be after today. */
    moneyArrives: Date | string;
    currencyCode: string;
    /** Minor units per major unit when the currency is not in constants/Currencies (JPY: 1, KWD: 1000). */
    minorUnitFactor?: number;
    /**
     * The most the user's own budget allows per day (monthly budget x 12 / 365, what the hero
     * caps at). Major units; null/0/absent = no budget, no ceiling.
     */
    dailyCeiling?: number | null;
}

interface PreviewBase {
    /** Cash, bills, kept aside: as given, rounded to the minor unit. */
    available: number;
    bills: number;
    keptAside: number;
    /** Held for goals, capped at what the bills and kept-aside money leave: a goal never causes a shortfall. */
    goalHold: number;
    /** available - bills - keptAside - goalHold. May be zero or negative on a shortfall. */
    spendable: number;
    /** Covered days, today through the day before `moneyArrives`. >= 1. */
    days: number;
    /** Local midnight of the last covered day. */
    lastCoveredDay: Date;
    /** 'YYYY-MM-DD' of `lastCoveredDay`. */
    lastCoveredDayKey: string;
    /** The day new money lands, local midnight. */
    moneyArrivesDay: Date;
    minorUnitFactor: number;
}

export interface StretchPlanPreview extends PreviewBase {
    kind: 'plan';
    /** What can be spent each day, rounded DOWN to the minor unit. > 0. */
    perDay: number;
    perDayMinor: number;
    /** Money left in the pot after perDay x days (never spent by the plan). */
    remainder: number;
    /** True when the daily budget ceiling, not the cash, set perDay. */
    capped: boolean;
}

export interface StretchShortfallPreview extends PreviewBase {
    kind: 'shortfall';
    /**
     * How much is missing. When the bills alone exceed the cash this is bills - cash
     * (releasing kept-aside money cannot be the whole answer). Otherwise it is
     * -spendable when that is negative (the kept-aside money is the cause), and
     * the amount needed to reach one minor unit per day when spendable is 0 or too
     * small to give every day one.
     */
    shortfall: number;
    /** True when the cash would cover the bills and a plan, but for the kept-aside money. */
    keptAsideCausesGap: boolean;
}

export interface StretchInvalidPreview {
    kind: 'invalid';
    /** 'no_covered_days': the money does not arrive after today. 'bad_input': a non-finite amount or an unreadable date. */
    reason: 'no_covered_days' | 'bad_input';
}

export type StretchPreview = StretchPlanPreview | StretchShortfallPreview | StretchInvalidPreview;

export function buildStretchPreview(input: StretchPreviewInput): StretchPreview {
    const { cash, billsBeforeEnd, keptAside, today, moneyArrives, currencyCode } = input;
    if (![cash, billsBeforeEnd, keptAside].every(Number.isFinite)) return { kind: 'invalid', reason: 'bad_input' };
    const arrives = parseRunwayDate(moneyArrives);
    if (!arrives || Number.isNaN(today.getTime())) return { kind: 'invalid', reason: 'bad_input' };

    const days = localDayNumber(arrives) - localDayNumber(today);
    if (days < 1) return { kind: 'invalid', reason: 'no_covered_days' };

    const factor = minorFactorFor(currencyCode, input.minorUnitFactor);
    const cashMinor = toMinor(cash, factor);
    const billsMinor = Math.max(0, toMinor(billsBeforeEnd, factor));
    const keptMinor = Math.max(0, toMinor(keptAside, factor));
    const afterCommitmentsMinor = cashMinor - billsMinor - keptMinor;
    const goalMinor = Math.min(
        Math.max(0, toMinor(Number.isFinite(input.goalHold) ? (input.goalHold as number) : 0, factor)),
        Math.max(0, afterCommitmentsMinor),
    );
    const spendableMinor = afterCommitmentsMinor - goalMinor;

    const lastCoveredDay = addDays(arrives, -1);
    const base: PreviewBase = {
        available: fromMinor(cashMinor, factor),
        bills: fromMinor(billsMinor, factor),
        keptAside: fromMinor(keptMinor, factor),
        goalHold: fromMinor(goalMinor, factor),
        spendable: fromMinor(spendableMinor, factor),
        days,
        lastCoveredDay,
        lastCoveredDayKey: toRunwayDate(lastCoveredDay),
        moneyArrivesDay: startOfLocalDay(arrives),
        minorUnitFactor: factor,
    };

    const cashPerDayMinor = Math.floor(spendableMinor / days);
    const ceilingMinor = typeof input.dailyCeiling === 'number' && Number.isFinite(input.dailyCeiling)
        ? Math.floor(input.dailyCeiling * factor + 1e-9)
        : 0;
    // A ceiling below one minor unit is no ceiling at all (it would turn a funded plan into a shortfall).
    const capped = ceilingMinor >= 1 && cashPerDayMinor > ceilingMinor;
    const perDayMinor = capped ? ceilingMinor : cashPerDayMinor;
    if (perDayMinor >= 1) {
        return {
            kind: 'plan',
            ...base,
            perDay: fromMinor(perDayMinor, factor),
            perDayMinor,
            remainder: fromMinor(spendableMinor - perDayMinor * days, factor),
            capped,
        };
    }

    // Essentials shortfall: no honest per-day figure exists, so none is returned.
    const billsGapMinor = Math.max(0, billsMinor - cashMinor);
    const afterBillsMinor = cashMinor - billsMinor;
    const needMinor = billsGapMinor > 0
        ? billsGapMinor
        : spendableMinor < 0 ? -spendableMinor : days - spendableMinor;
    return {
        kind: 'shortfall',
        ...base,
        shortfall: fromMinor(needMinor, factor),
        keptAsideCausesGap: billsGapMinor === 0 && keptMinor > 0 && afterBillsMinor >= days,
    };
}

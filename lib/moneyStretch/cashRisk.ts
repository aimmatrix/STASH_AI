// lib/moneyStretch/cashRisk.ts
//
// Will today's cash reach the day new money lands? A small day-by-day simulation,
// not a period average, so a big bill falling early in the window cannot hide a
// gap that an average would smear away.
//
// Possible outcomes, in the order they are decided:
//   unknown   no date / no cash / stale cash  -> nothing honest can be said
//   shortfall bills + kept-aside money exceed the cash (no pace needed: it is
//             arithmetic on confirmed commitments)
//   unknown   fresh cash but the spending pace is unknown -> the preview is
//             returned so the UI can offer an amount-to-date plan WITHOUT a run-out date
//   at_risk   at the observed pace, cover ends more than `marginDays` before the
//             last covered day
//   ok
//
// Pure: no I/O. Day maths via utils/calendarDays.

import { localDayNumber } from '../../utils/calendarDays';
import { addDays, parseRunwayDate, startOfLocalDay, toRunwayDate } from '../runway';
import { fromMinor, toMinor } from './money';
import type { ObservedPace } from './pace';
import type { StretchPlanPreview, StretchPreview, StretchShortfallPreview } from './preview';

/** Initial pilot hypothesis (docs/plans/money-stretch-plan-2026-11-05.md section 4): configurable. */
export const DEFAULT_MARGIN_DAYS = 2;

/** An unpaid bill with a due date. Overdue bills (due before today) are treated as due today. */
export interface DatedBill {
    /** Due day: a Date or 'YYYY-MM-DD'. */
    date: Date | string;
    /** Positive amount, major units. */
    amount: number;
}

export interface CashRiskInput {
    /** From buildStretchPreview. null when there is no date or no cash figure to build one from. */
    preview: StretchPreview | null;
    pace: ObservedPace;
    /** True only when the balance was confirmed/synced recently enough to forecast from (see index.ts). */
    cashFresh: boolean;
    today: Date;
    moneyArrives: Date | string | null;
    /** The dated bills that make up preview.bills. Any amount in preview.bills not covered here is
     *  treated as due TODAY (conservative: it matches the preview's own arithmetic, and an undated
     *  bill must never make a gap look later than it is). */
    bills: readonly DatedBill[];
    /** Default 2. At-risk only when cover ends MORE than this many days early. */
    marginDays?: number;
}

export type CashRiskUnknownReason = 'no_date' | 'no_cash' | 'stale_cash' | 'pace_unknown' | 'goals_hold_all';

export type CashRisk =
    | {
        kind: 'unknown';
        reason: CashRiskUnknownReason;
        /** Present only when the cash is fresh and the pace is the unknown part: an amount-to-date plan is safe to show. */
        preview?: StretchPlanPreview;
    }
    | {
        kind: 'shortfall';
        /** See StretchShortfallPreview.shortfall. */
        gap: number;
        /** True when only the money kept aside causes the gap (the bills are covered). */
        keptAsideCausesGap: boolean;
        preview: StretchShortfallPreview;
    }
    | {
        kind: 'at_risk';
        /** First day the observed pace can no longer be paid for. Cover lasts through the day before. */
        runOutDate: Date;
        runOutDateKey: string;
        /** Covered days that would go unfunded (runOutDate through the last covered day). > marginDays. */
        daysShort: number;
        /** The affordable plan: spend this each day and the money lasts. */
        perDay: number;
        /** What they actually spend a day on average. */
        currentPace: number;
        /** currentPace - perDay, floored at 0. 0 when the gap comes from bill timing rather than pace. */
        gapPerDay: number;
        preview: StretchPlanPreview;
    }
    | { kind: 'ok' };

export function assessCashRisk(input: CashRiskInput): CashRisk {
    const { preview, pace, cashFresh, today } = input;
    const arrives = parseRunwayDate(input.moneyArrives);
    const margin = Math.max(0, Math.floor(input.marginDays ?? DEFAULT_MARGIN_DAYS));

    if (!arrives || (preview?.kind === 'invalid' && preview.reason === 'no_covered_days')) {
        return { kind: 'unknown', reason: 'no_date' };
    }
    if (!preview || preview.kind === 'invalid') return { kind: 'unknown', reason: 'no_cash' };
    if (!cashFresh) return { kind: 'unknown', reason: 'stale_cash' };

    if (preview.kind === 'shortfall') {
        return { kind: 'shortfall', gap: preview.shortfall, keptAsideCausesGap: preview.keptAsideCausesGap, preview };
    }
    if (!pace.known) return { kind: 'unknown', reason: 'pace_unknown', preview };

    const factor = preview.minorUnitFactor;
    const todayNum = localDayNumber(today);
    const lastNum = localDayNumber(preview.lastCoveredDay);
    const paceMinor = pace.perDayMinor;

    // Bills by covered-day offset; overdue lands on day 0; anything after the window is ignored.
    const billsByOffset = new Map<number, number>();
    let datedMinor = 0;
    for (const bill of input.bills) {
        const due = parseRunwayDate(bill.date);
        const amountMinor = toMinor(bill.amount, factor);
        if (!due || amountMinor <= 0) continue;
        const offset = Math.max(0, localDayNumber(due) - todayNum);
        if (offset > lastNum - todayNum) continue;
        billsByOffset.set(offset, (billsByOffset.get(offset) ?? 0) + amountMinor);
        datedMinor += amountMinor;
    }
    const undatedMinor = Math.max(0, toMinor(preview.bills, factor) - datedMinor);
    if (undatedMinor > 0) billsByOffset.set(0, (billsByOffset.get(0) ?? 0) + undatedMinor);

    // Pool = cash minus the money the user keeps aside. Each day: pay that day's bills, then spend at the observed pace.
    let balance = toMinor(preview.available, factor) - toMinor(preview.keptAside, factor);
    let runOutOffset = -1;
    for (let offset = 0; offset <= lastNum - todayNum; offset++) {
        balance -= billsByOffset.get(offset) ?? 0;
        balance -= paceMinor;
        if (balance < 0) {
            runOutOffset = offset;
            break;
        }
    }
    if (runOutOffset < 0) return { kind: 'ok' };

    const daysShort = lastNum - todayNum - runOutOffset + 1;
    if (daysShort <= margin) return { kind: 'ok' };

    const runOutDate = addDays(startOfLocalDay(today), runOutOffset);
    return {
        kind: 'at_risk',
        runOutDate,
        runOutDateKey: toRunwayDate(runOutDate),
        daysShort,
        perDay: preview.perDay,
        currentPace: pace.perDay,
        gapPerDay: fromMinor(Math.max(0, paceMinor - preview.perDayMinor), factor),
        preview,
    };
}

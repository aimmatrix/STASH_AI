// lib/moneyStretch/pace.ts
//
// What the person ACTUALLY spends on an ordinary day, observed from their own
// recent history. This is the only pace the run-out forecast may use: today's
// safe-to-spend allowance is a target, never evidence of behaviour.
//
// Window: the last 14 COMPLETE local days (today is excluded: it is part-way
// through and would understate the pace).
//
// COVERED-DAY RULE (decision, documented here because it drives every forecast):
// a day is "covered" when we have reason to believe the history for it is
// complete. We reuse lib/unloggedDays.ts, the one shared definition the daily
// engine and the runway use, and take COVERED = NOT UNLOGGED:
//   - a day with logged everyday spend is covered;
//   - a zero-spend day between logged days, or in a quiet run shorter than
//     UNLOGGED_RUN_MIN_DAYS (3), is covered: a genuinely frugal day counts as 0;
//   - a quiet run of 3+ days, a trailing quiet run up to yesterday, and every day
//     before the first logged day are NOT covered (probably unlogged, not frugal).
// "Logged" means a countable spend row that is not bill-like (rent, bills and
// subscriptions say nothing about whether groceries were logged) and not an
// auto-billed subscription row (ours, not the user's logging).
// At least MIN_CONSECUTIVE_COVERED_DAYS consecutive covered days are required,
// otherwise the pace is unknown and no run-out date may be claimed.
//
// The average is over ALL covered days in the window INCLUDING zero-spend ones;
// averaging only days with transactions would overstate the pace.
//
// Counted spend = lib/transactionFilters.isCountableSpend (drops income,
// transfers, 'Adjustment' rows, exclude_from_budget, linked card repayments),
// minus foreign-currency linked rows, minus bill-like categories. A refund (a
// positive row in an everyday category) reduces that day's spend but a day never
// goes below 0.
//
// Pure: no I/O. Day maths via utils/calendarDays (DST-safe).

import { CATEGORY_NAMES } from '../../constants/Categories';
import { localDayNumber } from '../../utils/calendarDays';
import { BILL_LIKE_CATEGORIES } from '../billLikeCategories';
import { canonicalizeTransactionCategory } from '../budgetCategories';
import type { RunwayTxn } from '../runway';
import { isCountableIncome, isCountableSpend, isForeignLinkedTxn } from '../transactionFilters';
import { AUTO_BILLED_MARKER, unloggedDayNumbers } from '../unloggedDays';
import { fromMinor, minorFactorFor, toMinor } from './money';

export const PACE_WINDOW_DAYS = 14;
export const MIN_CONSECUTIVE_COVERED_DAYS = 7;

export type PaceTransaction = RunwayTxn;

export interface ObservedPaceOptions {
    /** Home currency: foreign-currency linked rows are dropped, amounts are rounded to its minor unit. */
    currencyCode?: string | null;
    minorUnitFactor?: number;
    /** Default 14. */
    windowDays?: number;
    /** Default 7. */
    minConsecutiveCoveredDays?: number;
}

export type PaceUnknownReason = 'no_spending_logged' | 'not_enough_coverage';

export type ObservedPace =
    | {
        known: true;
        /** Average everyday spend per covered day, major units rounded to the minor unit. */
        perDay: number;
        perDayMinor: number;
        /** Covered days averaged over (zero-spend days included). */
        coveredDays: number;
        windowDays: number;
        /** Longest run of consecutive covered days. */
        longestCoveredRun: number;
        /** Net counted spend across the covered days, major units. */
        totalSpent: number;
    }
    | { known: false; reason: PaceUnknownReason; coveredDays: number; longestCoveredRun: number };

/** Everyday categories a refund can be attributed to (a positive 'Other'/'Income' row is income, not a refund). */
const REFUND_CATEGORIES: ReadonlySet<string> = new Set(
    CATEGORY_NAMES.filter((c) => !BILL_LIKE_CATEGORIES.has(c) && c !== 'Savings' && c !== 'Other'),
);

/** True for a bill-like row (rent, bills, subscriptions). */
export function isBillLikeTransaction(tx: Pick<PaceTransaction, 'category'>): boolean {
    return BILL_LIKE_CATEGORIES.has(canonicalizeTransactionCategory(tx.category || 'Other'));
}

/** True for a positive row in an everyday category: money back, not new income. */
export function isEverydayRefund(tx: PaceTransaction): boolean {
    if (!isCountableIncome(tx)) return false;
    return REFUND_CATEGORIES.has(canonicalizeTransactionCategory(tx.category || 'Other'));
}

export function observedDailyPace(
    transactions: readonly PaceTransaction[] | null | undefined,
    today: Date,
    opts: ObservedPaceOptions = {},
): ObservedPace {
    const windowDays = Math.max(1, Math.floor(opts.windowDays ?? PACE_WINDOW_DAYS));
    const minRun = Math.max(1, Math.floor(opts.minConsecutiveCoveredDays ?? MIN_CONSECUTIVE_COVERED_DAYS));
    const factor = minorFactorFor(opts.currencyCode, opts.minorUnitFactor);
    const todayNum = localDayNumber(today);
    const startNum = todayNum - windowDays;
    const half = 0.5; // logged = at least half a minor unit of spend

    const spendByDay = new Map<number, number>();
    const refundByDay = new Map<number, number>();
    const loggedDays = new Set<number>();

    for (const tx of transactions ?? []) {
        const when = new Date(tx.created_at as string);
        if (Number.isNaN(when.getTime())) continue;
        const dayNum = localDayNumber(when);
        if (dayNum < startNum || dayNum >= todayNum) continue;
        if (isForeignLinkedTxn(tx, opts.currencyCode)) continue;

        if (isCountableSpend(tx)) {
            if (isBillLikeTransaction(tx)) continue;
            if (AUTO_BILLED_MARKER.test(tx.description ?? '')) continue;
            const minor = Math.abs(toMinor(Number(tx.amount), factor));
            spendByDay.set(dayNum, (spendByDay.get(dayNum) ?? 0) + minor);
            if (minor >= half) loggedDays.add(dayNum);
        } else if (isEverydayRefund(tx)) {
            const minor = toMinor(Number(tx.amount), factor);
            refundByDay.set(dayNum, (refundByDay.get(dayNum) ?? 0) + minor);
        }
    }

    const unlogged = new Set(unloggedDayNumbers({ loggedDays, startDay: startNum, viewDay: todayNum }));
    let covered = 0;
    let run = 0;
    let longest = 0;
    let totalMinor = 0;
    for (let d = startNum; d < todayNum; d++) {
        if (unlogged.has(d)) {
            run = 0;
            continue;
        }
        covered++;
        run++;
        if (run > longest) longest = run;
        totalMinor += Math.max(0, (spendByDay.get(d) ?? 0) - (refundByDay.get(d) ?? 0));
    }

    if (loggedDays.size === 0) return { known: false, reason: 'no_spending_logged', coveredDays: 0, longestCoveredRun: 0 };
    if (longest < minRun) return { known: false, reason: 'not_enough_coverage', coveredDays: covered, longestCoveredRun: longest };

    const perDayMinor = Math.round(totalMinor / covered);
    return {
        known: true,
        perDay: fromMinor(perDayMinor, factor),
        perDayMinor,
        coveredDays: covered,
        windowDays,
        longestCoveredRun: longest,
        totalSpent: fromMinor(totalMinor, factor),
    };
}

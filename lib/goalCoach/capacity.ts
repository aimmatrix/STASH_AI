// lib/goalCoach/capacity.ts
//
// "How much could this person put towards a goal without squeezing bills or
// everyday life?" One pay cycle at a time, from the same safe-to-spend result
// the dashboard shows, so the plan and the daily number can never disagree
// about the money underneath them.
//
// ── The rule ─────────────────────────────────────────────────────────────────
//
//   basis        = the smaller of: this cycle's income (monthly_income spread
//                  with the pay cadence's divisor) and this cycle's spending
//                  budget (monthly_budget, ditto), whichever are set
//   bills        = every bill in the whole cycle (billsThisCycle)
//   living       = observed non-bill spending per day so far this cycle
//                  × cycle length (needs ≥ 7 logged days; see below)
//   other goals  = what the dashboard already holds back for OTHER goals this
//                  cycle (their plans or their priority-weighted pace)
//   buffer       = 10% of the basis, kept free for surprises
//   spare        = basis − bills − living − other goals − buffer
//
// What it deliberately does NOT do:
//   • Multiply one day's safe-to-spend by 30. Today's allowance is a spending
//     permission that already includes everyday money; it is not spare cash.
//   • Treat a percentage of income or of the balance as "affordable".
//   • Count credit, overdraft headroom, savings accounts or income that has not
//     arrived (liquid cash comes from the engine, which already excludes those).
//   • Count this goal's own hold as a commitment. The hold IS the money a plan
//     for this goal would use, so subtracting it would charge the goal twice.
//     Tracked goal savings have already left the wallet (lib/safeToSpend.ts),
//     so they are never counted as available either.
//
// Missing or untrustworthy data is UNKNOWN, never zero bills or unlimited room:
// irregular income (stretch mode), no income and no budget, fewer than seven
// days of spending evidence this cycle, days the user did not log, or a goal
// in another currency than the money we can see.

import { toMinor } from './schedule';
import { cadenceDays, type PlanCadence } from './schedule';

export type CapacityUnknownReason =
    | 'irregular_income'
    | 'no_income_or_budget'
    | 'not_enough_history'
    | 'unlogged_days'
    | 'foreign_currency'
    | 'data_unavailable';

export interface CapacityBreakdown {
    basis: 'income' | 'budget';
    basisMinor: number;
    billsMinor: number;
    livingMinor: number;
    otherGoalsMinor: number;
    bufferMinor: number;
    /** basis − bills − living − other goals − buffer (may be ≤ 0). */
    spareMinor: number;
    cycleDays: number;
    /** Days of spending evidence the living estimate came from. */
    evidenceDays: number;
}

export type Capacity =
    | { status: 'known'; breakdown: CapacityBreakdown; cashTightMinor: number | null }
    | { status: 'none'; breakdown: CapacityBreakdown; cashTightMinor: number | null }
    | { status: 'unknown'; reason: CapacityUnknownReason };

export interface CapacityInputs {
    /** The currency every engine figure below is in (the user's home currency). */
    homeCurrency: string;
    goalCurrency: string;
    /** False when the safe-to-spend inputs failed to load. */
    dataAvailable: boolean;
    isStretchMode: boolean;
    payCadence: 'weekly' | 'biweekly' | 'monthly';
    /** profiles.monthly_income; null/0 = not set. */
    monthlyIncome: number | null;
    /** profiles.monthly_budget; null/0 = not set. */
    monthlyBudget: number | null;
    cycleDaysTotal: number;
    /** Days left in the cycle, today included (PayCycle.daysRemaining). */
    daysRemaining: number;
    billsThisCycle: number;
    upcomingBillsReserve: number;
    cycleSpent: number;
    todaySpending: number;
    pacingMode: 'no_logging' | 'partial' | 'normal';
    /** Cash at the start of today, or null when no cash signal exists. */
    startOfDayLiquid: number | null;
    /** What the dashboard holds back this cycle for goals OTHER than this one. */
    otherGoalHoldsThisCycle: number;
}

export const CAPACITY_BUFFER_FRACTION = 0.1;
export const MIN_EVIDENCE_DAYS = 7;

const CYCLE_DIVISOR: Record<CapacityInputs['payCadence'], number> = {
    weekly: 4.333,
    biweekly: 2.166,
    monthly: 1,
};

export function estimateCapacity(input: CapacityInputs): Capacity {
    if (!input.dataAvailable) return { status: 'unknown', reason: 'data_unavailable' };
    if (input.goalCurrency.toUpperCase() !== input.homeCurrency.toUpperCase()) {
        return { status: 'unknown', reason: 'foreign_currency' };
    }
    if (input.isStretchMode) return { status: 'unknown', reason: 'irregular_income' };

    const cur = input.homeCurrency;
    const divisor = CYCLE_DIVISOR[input.payCadence] ?? 1;
    const income = Number(input.monthlyIncome) > 0 ? Number(input.monthlyIncome) / divisor : null;
    const budget = Number(input.monthlyBudget) > 0 ? Number(input.monthlyBudget) / divisor : null;
    if (income == null && budget == null) return { status: 'unknown', reason: 'no_income_or_budget' };

    if (input.pacingMode !== 'normal') return { status: 'unknown', reason: 'unlogged_days' };

    const cycleDays = Math.max(1, Math.round(input.cycleDaysTotal));
    const evidenceDays = Math.max(0, cycleDays - Math.max(1, Math.round(input.daysRemaining)));
    if (evidenceDays < MIN_EVIDENCE_DAYS) return { status: 'unknown', reason: 'not_enough_history' };

    const basisIsIncome = budget == null || (income != null && income <= budget);
    const basisMinor = toMinor(basisIsIncome ? (income as number) : (budget as number), cur);
    const billsMinor = toMinor(Math.max(0, input.billsThisCycle), cur);
    const billsPosted = Math.max(0, input.billsThisCycle - input.upcomingBillsReserve);
    const livingBeforeToday = Math.max(0, input.cycleSpent - input.todaySpending - billsPosted);
    const livingMinor = Math.round(toMinor(livingBeforeToday, cur) / evidenceDays * cycleDays);
    const otherGoalsMinor = toMinor(Math.max(0, input.otherGoalHoldsThisCycle), cur);
    const bufferMinor = Math.round(basisMinor * CAPACITY_BUFFER_FRACTION);
    const spareMinor = basisMinor - billsMinor - livingMinor - otherGoalsMinor - bufferMinor;

    const breakdown: CapacityBreakdown = {
        basis: basisIsIncome ? 'income' : 'budget',
        basisMinor,
        billsMinor,
        livingMinor,
        otherGoalsMinor,
        bufferMinor,
        spareMinor,
        cycleDays,
        evidenceDays,
    };

    // Cash between now and payday: start-of-day cash, less bills still due and
    // everyday spending at the observed rate. Null when there is no cash signal.
    let cashTightMinor: number | null = null;
    if (input.startOfDayLiquid != null && Number.isFinite(input.startOfDayLiquid)) {
        const livingToPayday = Math.round(livingMinor / cycleDays * Math.max(1, input.daysRemaining));
        cashTightMinor = toMinor(input.startOfDayLiquid, cur)
            - toMinor(Math.max(0, input.upcomingBillsReserve), cur)
            - livingToPayday;
    }

    return spareMinor > 0
        ? { status: 'known', breakdown, cashTightMinor }
        : { status: 'none', breakdown, cashTightMinor };
}

/** A friendly, round amount at or below `minor` (never rounds up). */
export function roundDownFriendly(minor: number, currency: string): number {
    const unit = toMinor(1, currency);
    const major = minor / unit;
    const step = major < 20 ? 1 : major < 200 ? 5 : 10;
    return Math.floor(major / step) * step * unit;
}

/**
 * The contribution a known capacity supports on a cadence: the cycle's spare
 * money spread evenly over the cycle, then the share that falls in one
 * contribution period, rounded DOWN to a friendly amount. Never more than the
 * goal still needs, and, for a dated goal, never more than the date needs.
 * Null when the capacity is unknown, there is no room, or the cadence has no
 * schedule.
 */
export function affordableContributionMinor(input: {
    capacity: Capacity;
    cadence: PlanCadence;
    currency: string;
    remainingMinor: number;
    requiredPerContributionMinor?: number | null;
}): number | null {
    if (input.capacity.status !== 'known') return null;
    const days = cadenceDays(input.cadence);
    if (days == null) return null;
    const { spareMinor, cycleDays } = input.capacity.breakdown;
    const perPeriod = Math.floor(spareMinor / cycleDays * days);
    let amount = roundDownFriendly(perPeriod, input.currency);
    if (amount <= 0) return null;
    const ceilings = [input.remainingMinor];
    if (input.requiredPerContributionMinor && input.requiredPerContributionMinor > 0) {
        ceilings.push(input.requiredPerContributionMinor);
    }
    amount = Math.min(amount, ...ceilings);
    return amount > 0 ? amount : null;
}

/** Does `amountMinor` per contribution fit the known capacity? */
export function planFits(input: {
    capacity: Capacity;
    cadence: PlanCadence;
    amountMinor: number;
}): 'fits' | 'too_much' | 'unknown' {
    if (input.capacity.status === 'unknown') return 'unknown';
    if (input.capacity.status === 'none') return 'too_much';
    const days = cadenceDays(input.cadence);
    if (days == null) return 'unknown';
    const { spareMinor, cycleDays } = input.capacity.breakdown;
    return input.amountMinor <= Math.floor(spareMinor / cycleDays * days) ? 'fits' : 'too_much';
}

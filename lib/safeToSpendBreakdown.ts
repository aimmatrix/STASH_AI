// lib/safeToSpendBreakdown.ts
//
// Pure helpers behind the hero's "why this number" sheet and its zero states
// (audit B6, 2026-09-29). Everything is derived from a SafeToSpendResult, so the
// lines cannot disagree with the figure the ring shows — and the unit test
// asserts they reconcile to `dailyAllowance` within half a penny.
//
// Two exports:
//   buildSafeToSpendBreakdown(result) → the additive lines behind the daily
//     allowance (budget left − bills − goal hold = pool ÷ days = per day).
//   heroZeroState(result) → WHY the hero reads £0.00 (or "spent out today"),
//     so the hero can say one short reason instead of a bare number.
//
// No formatting and no translation here: labels are English SOURCE strings the
// component runs through translateUiString, amounts are raw numbers.
//
// UNLOGGED-DAY PACING (2026-09-29, owner decision — see lib/safeToSpend.ts header):
// the days a user did not log are assumed spent at their steady pace
// (`assumedUnloggedSpend`, and on the cash side `cashAssumedUnlogged`). That is
// ONE extra additive row ("Days you didn't log are counted at your usual pace"),
// so the lines still reconcile to the penny: every row here is a result field, the
// pool is their sum, and the per-day figure is pool ÷ days remaining. A user who
// logged nothing at all sees the same row (assumed = steady × days so far) plus the
// note that we are assuming their usual pace (`pacing: 'no_logging'`).
//
// PLANNED DAYS (2026-10-01): a big day moves money between days AFTER the pool has
// been spread, so it is a PER-DAY adjustment, not another pool row: `rows` still sum
// to `pool`, pool ÷ days is `perDayBeforePlan` (= allowanceWithoutPlans), and ONE
// extra `plan` row carries `planAdjustment` (+£20.00 "Night out plan" on the planned
// day, −£1.54 "Saving for Fri: Night out" on the days that pay for it):
//
//     max(0, pool) ÷ days + plan.amount = dailyAllowance      (breakdownPerDay)
//
// so the sheet reads: lines → Available to spread → ÷ days → plan row → Your daily
// amount, and every printed line adds up (displayBreakdown rounds the plan row as
// the difference of the two printed per-day figures).

import type { SafeToSpendResult, UpcomingBillItem } from './safeToSpend';

/** The slice of SafeToSpendResult these helpers read. */
export type BreakdownInput = Pick<SafeToSpendResult,
    | 'dailyAllowance' | 'safeToSpend' | 'cycleBudget' | 'cycleSpent' | 'todaySpending'
    | 'isStretchMode' | 'stretchHorizonDays' | 'payCycle' | 'upcomingBillsReserve'
    | 'goalReserve' | 'limitingConstraint' | 'projectedTomorrowAllowance'
    | 'startOfDayLiquid' | 'cashGoalHold'>
    & Partial<Pick<SafeToSpendResult,
        'pacingMode' | 'cycleDaysTotal' | 'assumedUnloggedSpend' | 'cashAssumedUnlogged' | 'billsThisCycle'
        | 'allowanceWithoutPlans' | 'plannedToday' | 'plansAhead' | 'planAdjustment' | 'upcomingBills'
        | 'keptAside' | 'keptAsideCovered'>>;

export type BreakdownRowKey = 'budgetLeft' | 'assumed' | 'cash' | 'bills' | 'keptAside' | 'goals';

export interface BreakdownRow {
    key: BreakdownRowKey;
    /** English source string (a template for `goals` when a goal is named). */
    label: string;
    /** Signed: additions positive, deductions negative. Rows sum to `pool`. */
    amount: number;
    /** `goals` row only: the single goal's name, when exactly one goal is held. */
    goalName?: string | null;
}

/**
 * The one reconciling plan row (budget / cash basis). `amount` is PER DAY and signed:
 * perDayBeforePlan + amount = perDay. The labels are English SOURCE templates the
 * sheet runs through translateUiString and fills: `{label}` = `planLabel`,
 * `{day}` = the weekday of `planDate` (formatted by the caller, in the user's
 * language), `{count}` = `planCount`.
 */
export interface BreakdownPlanRow {
    key: 'plan';
    /** 'planned_today': today IS the planned day. 'saving_for': today is an ordinary
     *  day paying for the plan(s) ahead. */
    kind: 'planned_today' | 'saving_for';
    label: string;
    amount: number;
    /** The user's own words ("Night out"), or null (a generic label is used). */
    planLabel: string | null;
    /** The planned day this row is about ('YYYY-MM-DD'): today, or the NEXT plan ahead. */
    planDate: string | null;
    /** How many planned days are ahead (`saving_for`); 1 for `planned_today`. */
    planCount: number;
}

export interface SafeToSpendBreakdown {
    /** 'budget' = budget pace; 'cash' = the cash cap bound (or no budget);
     *  'stretch' = irregular income, cash spread over the horizon. */
    basis: 'budget' | 'cash' | 'stretch';
    rows: BreakdownRow[];
    /** The EXACT pool the per-day figure is spread from (unrounded) — may be ≤ 0
     *  (nothing left to spread). breakdownPerDay(b) = max(0, pool) ÷ days. */
    pool: number;
    /** The divisor: days left in the cycle (budget/cash) or the stretch horizon. */
    days: number;
    /** 'no_logging' = nothing user-logged this cycle, so the figure is the steady
     *  pace (the sheet says "we're assuming your usual pace"). 'normal' otherwise
     *  ('partial' pacing shows only the assumed row). */
    pacing: 'no_logging' | 'normal';
    /** Budget mode, budget basis: how far past the cycle budget the user already
     *  is (0 when not over). Lets the sheet explain a negative "Budget left". */
    overBudget: number;
    /** STRETCH only: pool ÷ days before the per-day goal haircut. */
    perDayBeforeHold: number;
    /** STRETCH only: the per-day goal haircut (goalReserve.appliedPerDay). */
    perDayHold: number;
    /** = result.dailyAllowance. */
    perDay: number;
    /** Tomorrow's allowance, or null when tomorrow starts a new pay cycle, or when today is a
     *  planned day that has not been spent yet (the engine projects tomorrow as if nothing more
     *  is spent today, so it would read as a different pace from the other days listed beside
     *  it: "£14.00/day" next to "other days £11.69"). Once the planned amount is spent it shows. */
    tomorrow: number | null;
    /** The plan-less per-day figure the rows spread to (= allowanceWithoutPlans =
     *  max(0, pool) ÷ days). Equals `perDay` when no plan applies. Absent on
     *  snapshots cached before plans existed. */
    perDayBeforePlan?: number;
    /** The reconciling plan row, or null when no plan moves today's number. */
    plan?: BreakdownPlanRow | null;
    /** The bills behind the 'bills' row, soonest first (sum = that row's amount).
     *  Absent when there is no bills row, and on snapshots cached before 26 Oct 2026. */
    bills?: UpcomingBillItem[];
}

/** The row label for the unlogged-day assumption (a source string; translated). */
export const ASSUMED_LABEL = "Days you didn't log are counted at your usual pace";

/** The kept-aside row (cash and stretch bases only: on the budget basis the cash
 *  side did not bind, so the amount did not move the figure and has no row). */
function keptAsideRow(result: BreakdownInput): BreakdownRow | null {
    const amount = Math.max(0, result.keptAside ?? 0);
    return amount > 0 ? { key: 'keptAside', label: 'Kept aside', amount: -amount } : null;
}

/** Money floated off binary noise. Never returns −0 (which would print "-£0.00"). */
const clean = (n: number): number => {
    const v = Math.round(n * 1e6) / 1e6;
    return v === 0 ? 0 : v;
};

/** Round to the currency's minor unit (factor 100 for pounds, 1000 for dinars…). */
const roundMinor = (n: number, factor: number): number => {
    const v = Math.round(n * factor) / factor;
    return v === 0 ? 0 : v;
};

/**
 * What the sheet PRINTS: every row rounded to the currency's minor unit, and the
 * "Available to spread" total taken as the sum of those ROUNDED rows — so the
 * printed lines always add up exactly. (Rounding each row and the exact total
 * separately can leave them 1p apart: 0.004 + 0.004 rounds to 0.00 + 0.00 while
 * their sum rounds to 0.01.) `factor` = currencyMinorUnitFactor(currency).
 */
export function displayBreakdown(
    b: Pick<SafeToSpendBreakdown, 'rows'> & Partial<Pick<SafeToSpendBreakdown, 'plan' | 'perDay' | 'perDayBeforePlan'>>,
    factor = 100,
): {
    rows: BreakdownRow[];
    pool: number;
    /** The plan row with its amount as the DIFFERENCE of the two printed per-day
     *  figures below, so "before plan + plan = your daily amount" adds up exactly
     *  as printed (rounding each of three numbers separately can leave them 1p apart). */
    plan: BreakdownPlanRow | null;
    /** The printed plan-less per-day figure (null when the breakdown carries none). */
    perDayBeforePlan: number | null;
    /** The printed daily amount (null when the breakdown carries none). */
    perDay: number | null;
} {
    const f = factor > 0 ? factor : 100;
    const rows = b.rows.map(r => ({ ...r, amount: roundMinor(r.amount, f) }));
    const perDay = b.perDay == null ? null : roundMinor(b.perDay, f);
    const perDayBeforePlan = b.perDayBeforePlan == null ? null : roundMinor(b.perDayBeforePlan, f);
    const plan = b.plan && perDay != null && perDayBeforePlan != null
        ? { ...b.plan, amount: roundMinor(perDay - perDayBeforePlan, f) }
        : (b.plan ? { ...b.plan, amount: roundMinor(b.plan.amount, f) } : null);
    return { rows, pool: roundMinor(rows.reduce((sum, r) => sum + r.amount, 0), f), plan, perDayBeforePlan, perDay };
}

/** The reconciling plan row for a result, or null when no plan moves today's number. */
function planRowFor(result: BreakdownInput): BreakdownPlanRow | null {
    const adjustment = result.planAdjustment ?? 0;
    if (!(Math.abs(adjustment) > 1e-6)) return null;
    const today = result.plannedToday ?? null;
    if (today) {
        const planLabel = today.label?.trim() || null;
        return {
            key: 'plan',
            kind: 'planned_today',
            label: planLabel ? '{label} plan' : 'Your plan for today',
            amount: clean(adjustment),
            planLabel,
            planDate: today.date,
            planCount: 1,
        };
    }
    const ahead = result.plansAhead ?? [];
    if (ahead.length === 0) return null;
    const next = ahead[0];
    const planLabel = ahead.length === 1 ? (next.label?.trim() || null) : null;
    return {
        key: 'plan',
        kind: 'saving_for',
        label: ahead.length > 1
            ? 'Saving for {count} planned days'
            : planLabel ? 'Saving for {day}: {label}' : 'Saving for {day}',
        amount: clean(adjustment),
        planLabel,
        planDate: next.date,
        planCount: ahead.length,
    };
}

/** The single held goal's name, when exactly one target holds money. */
function singleGoalName(result: BreakdownInput): string | null {
    const lines = (result.goalReserve?.lines ?? []).filter(l => (l.holdTotal ?? l.reservedPerDay) > 0);
    if (lines.length !== 1) return null;
    const name = (lines[0].name ?? '').trim();
    return name || null;
}

function goalRow(amountHeld: number, result: BreakdownInput): BreakdownRow | null {
    if (!(amountHeld > 0)) return null;
    const name = singleGoalName(result);
    return {
        key: 'goals',
        label: name ? 'Held for {goal}' : 'Held for your goals',
        amount: clean(-amountHeld),
        goalName: name,
    };
}

/**
 * The lines that add up to today's daily allowance.
 *
 *  BUDGET (limiting constraint 'budget' or unknown):
 *      pool = (cycleBudget − spentBeforeToday) − assumed unlogged days
 *             − bills − goal hold
 *      perDay = max(0, pool) ÷ daysRemaining
 *  CASH (constraint 'cash', budget mode — also the no-budget cash user):
 *      pool = start-of-day cash − assumed unlogged days (manual wallet only)
 *             − bills − kept aside − unfunded goal hold
 *      (cashGoalHold is the unfunded hold capped at ½ × a STABLE cycle-start
 *      cash basis — see lib/safeToSpend.ts — so it does not shrink as the user
 *      spends; the row is the engine's own figure, nothing is re-derived here)
 *  STRETCH:
 *      perDay = max(0, cash − bills − kept aside) ÷ horizon − per-day goal haircut
 *
 * `spentBeforeToday` is cycleSpent − todaySpending. todaySpending is the
 * DISCRETIONARY part (tracked subscription charges are folded into "before
 * today" by the engine), so using it here is what keeps the sum exact on a
 * charge day.
 */
export function buildSafeToSpendBreakdown(result: BreakdownInput): SafeToSpendBreakdown {
    const bills = Math.max(0, result.upcomingBillsReserve ?? 0);
    // On a planned day that is not spent yet, the "From tomorrow" figure is left out: the engine's
    // projection assumes nothing more is spent today, which on this day is not the pace the plan
    // set up (see SafeToSpendBreakdown.tomorrow). lib/safeToSpend.ts is unchanged; this is only
    // what the sheet is handed.
    const plannedTodayUnspent = !!result.plannedToday
        && result.todaySpending < result.plannedToday.amount - 1e-6;
    const tomorrow = plannedTodayUnspent ? null : (result.projectedTomorrowAllowance ?? null);
    const rows: BreakdownRow[] = [];

    const finish = (
        basis: SafeToSpendBreakdown['basis'], pool: number, days: number,
        extra: Partial<SafeToSpendBreakdown> = {},
    ): SafeToSpendBreakdown => {
        return {
            basis,
            rows,
            pool: clean(pool),
            days,
            pacing: 'normal',
            overBudget: 0,
            perDayBeforeHold: 0,
            perDayHold: 0,
            perDay: result.dailyAllowance,
            tomorrow,
            perDayBeforePlan: result.allowanceWithoutPlans ?? result.dailyAllowance - (result.planAdjustment ?? 0),
            plan: null,
            ...(bills > 0 && result.upcomingBills?.length
                ? { bills: [...result.upcomingBills].sort((a, b) => a.due.localeCompare(b.due)) }
                : {}),
            ...extra,
        };
    };

    if (result.isStretchMode) {
        const days = Math.max(1, result.stretchHorizonDays);
        const cash = result.startOfDayLiquid ?? 0;
        rows.push({ key: 'cash', label: 'Cash in your accounts', amount: clean(cash) });
        if (bills > 0) rows.push({ key: 'bills', label: 'Upcoming bills', amount: clean(-bills) });
        const kept = keptAsideRow(result);
        if (kept) rows.push({ ...kept, amount: clean(kept.amount) });
        const pool = cash - bills + (kept?.amount ?? 0);
        return finish('stretch', pool, days, {
            perDayBeforeHold: Math.max(0, pool) / days,
            perDayHold: Math.max(0, result.goalReserve?.appliedPerDay ?? 0),
        });
    }

    const daysRemaining = Math.max(1, result.payCycle.daysRemaining);
    const cashBound = result.limitingConstraint === 'cash';

    const noLogging = result.pacingMode === 'no_logging';
    const assumedRow = (amount: number): BreakdownRow => ({
        key: 'assumed',
        label: ASSUMED_LABEL,
        amount: clean(-amount),
    });

    if (cashBound) {
        const cash = result.startOfDayLiquid ?? 0;
        const cashAssumed = Math.max(0, result.cashAssumedUnlogged ?? 0);
        rows.push({ key: 'cash', label: 'Cash in your accounts', amount: clean(cash) });
        if (cashAssumed > 0) rows.push(assumedRow(cashAssumed));
        if (bills > 0) rows.push({ key: 'bills', label: 'Upcoming bills', amount: clean(-bills) });
        const kept = keptAsideRow(result);
        if (kept) rows.push({ ...kept, amount: clean(kept.amount) });
        const hold = goalRow(result.cashGoalHold ?? 0, result);
        if (hold) rows.push(hold);
        return finish('cash', rows.reduce((sum, r) => sum + r.amount, 0), daysRemaining, {
            pacing: noLogging ? 'no_logging' : 'normal',
            plan: planRowFor(result),
        });
    }

    const spentBeforeToday = Math.max(0, result.cycleSpent - result.todaySpending);
    const budgetLeft = result.cycleBudget - spentBeforeToday;
    const assumed = Math.max(0, result.assumedUnloggedSpend ?? 0);
    rows.push({ key: 'budgetLeft', label: 'Budget left this cycle', amount: clean(budgetLeft) });
    if (assumed > 0) rows.push(assumedRow(assumed));
    if (bills > 0) rows.push({ key: 'bills', label: 'Upcoming bills', amount: clean(-bills) });
    const hold = goalRow(result.goalReserve?.appliedTotal ?? 0, result);
    if (hold) rows.push(hold);
    return finish(
        'budget',
        rows.reduce((sum, r) => sum + r.amount, 0),
        daysRemaining,
        {
            pacing: noLogging ? 'no_logging' : 'normal',
            overBudget: budgetLeft < 0 ? clean(-budgetLeft) : 0,
            plan: planRowFor(result),
        },
    );
}

/** Recompute the per-day figure a breakdown implies, for reconciliation. */
export function breakdownPerDay(b: SafeToSpendBreakdown): number {
    const spread = Math.max(0, b.pool) / b.days;
    // A plan moves money BETWEEN days after the spread: its row is per-day, added on.
    return b.basis === 'stretch' ? Math.max(0, spread - b.perDayHold) : spread + (b.plan?.amount ?? 0);
}

// ── Hero zero states ─────────────────────────────────────────────────────────

export type HeroZeroState =
    /** No budget and no cash signal: nothing to spread. Next step: set a budget. */
    | { kind: 'set_budget' }
    /** Allowance is 0 because the cycle's budget is gone (or spoken for). */
    | { kind: 'budget_used_up'; daysLeft: number; heldByBillsAndGoals: boolean }
    /** Allowance is 0 because the bills due this cycle (still due + already
     *  posted) are at least the whole cycle budget — before any goal hold. */
    | { kind: 'bills_over_budget' }
    /** Cash-limited to £0 and the bills due before payday take all of it.
     *  `shortfall` (present only when > 0) = how far the cash falls SHORT of the
     *  bills (bills − cash): the hero then says "Your balance is {amount} short of
     *  upcoming bills" instead of claiming the balance is covering them. */
    | { kind: 'covering_bills'; shortfall?: number }
    /** Cash-limited to £0: the cash covers the bills, and the kept-aside amount
     *  takes the rest. `covered` < `amount` when it only partly fits. */
    | { kind: 'kept_aside'; covered: number; amount: number }
    /** Cash-limited to £0 with no bills to blame: the wallet is empty. */
    | { kind: 'no_cash' }
    /** A weekly plan whose (protected money + counted bills) exceeds the
     *  balance. `shortBy` is that gap, `until` the plan end date (ISO). */
    | { kind: 'plan_shortfall'; shortBy: number; until: string }
    /** Allowance > 0 but today's spending has used it — the "From tomorrow" note. */
    | { kind: 'spent_today'; tomorrow: number }
    /** An active runway with nothing left to spread (lib/heroFigure.ts
     *  runwayZeroState): `daysLeft` = days left in the stretch including today. */
    | { kind: 'runway_spent'; daysLeft: number };

/**
 * Why the hero reads £0.00 (or is spent out). null = a normal positive figure,
 * nothing to explain. Precedence is deliberate: an unbudgeted, cash-blind user
 * is told to set a budget; a zero allowance is then split by which constraint
 * produced it.
 */
export function heroZeroState(result: BreakdownInput, minorUnitFactor = 100): HeroZeroState | null {
    // Sub-minor-unit is zero: it prints "£0.00 / of £0.00/day", which would otherwise
    // fall through every branch below with no reason attached. Half a minor unit of
    // the home currency (0.005 for pence, 0.0005 for OMR baisa).
    const halfUnit = 0.5 / (minorUnitFactor > 0 ? minorUnitFactor : 100);
    const allowance = result.dailyAllowance < halfUnit ? 0 : result.dailyAllowance;

    if (!result.isStretchMode && result.cycleBudget <= 0 && result.limitingConstraint === null) {
        return { kind: 'set_budget' };
    }

    if (allowance <= 0) {
        if (result.limitingConstraint === 'cash') {
            // Cash-limited to £0 means liquid ≤ bills (or the goal hold takes
            // the rest). Blame the bills only when there is some cash for them to
            // be covering; otherwise the wallet itself is empty (or overdrawn) and
            // the next step is the balance.
            const bills = result.upcomingBillsReserve ?? 0;
            const liquid = result.startOfDayLiquid ?? 0;
            // The cash after bills is there, and the kept-aside amount holds it.
            const keptAside = Math.max(0, result.keptAside ?? 0);
            const covered = Math.max(0, result.keptAsideCovered ?? 0);
            if (keptAside > 0 && covered >= halfUnit) {
                return { kind: 'kept_aside', covered: clean(covered), amount: clean(keptAside) };
            }
            // The cash DOES cover the bills; the unlogged days' assumed spend (a
            // manual wallet is stale for them) is what used the rest up.
            if ((result.cashAssumedUnlogged ?? 0) > 0 && liquid - bills > 0) {
                return {
                    kind: 'budget_used_up',
                    daysLeft: Math.max(1, result.payCycle.daysRemaining),
                    heldByBillsAndGoals: false,
                };
            }
            if (bills > 0 && liquid > 0) {
                const shortfall = clean(bills - liquid);
                return shortfall > 0 ? { kind: 'covering_bills', shortfall } : { kind: 'covering_bills' };
            }
            return { kind: 'no_cash' };
        }
        // Bills alone take the whole budget: say so, instead of the generic line.
        if (!result.isStretchMode && result.cycleBudget > 0
            && (result.billsThisCycle ?? result.upcomingBillsReserve ?? 0) >= result.cycleBudget) {
            return { kind: 'bills_over_budget' };
        }
        const spentBeforeToday = Math.max(0, result.cycleSpent - result.todaySpending);
        // The assumed unlogged days are spent budget too (see the breakdown).
        const budgetLeft = result.cycleBudget - spentBeforeToday - Math.max(0, result.assumedUnloggedSpend ?? 0);
        return {
            kind: 'budget_used_up',
            daysLeft: Math.max(1, result.payCycle.daysRemaining),
            // Money is left in the budget but bills / goals claim all of it.
            heldByBillsAndGoals: budgetLeft > 0,
        };
    }

    if (result.safeToSpend <= 0 && result.projectedTomorrowAllowance != null && result.projectedTomorrowAllowance > 0) {
        return { kind: 'spent_today', tomorrow: result.projectedTomorrowAllowance };
    }
    return null;
}

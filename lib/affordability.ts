/**
 * lib/affordability.ts — Pure affordability engine (no Date.now(), no I/O).
 *
 * Design note — no double-count:
 *   `pool` is the FLOW measure: what is left today plus the whole-day allowance
 *   for every day after it, which already nets out locked pots, goals, and
 *   cycle spend via the dashboard's safe-to-spend calculation.
 *
 *   "Left today" (deriveSafeToSpend().safeToSpend) shrinks as the day is spent,
 *   so it is NOT a per-day rate: multiplying it by the days ahead reads one
 *   lunch as "nothing left until payday" (audit 2026-09-29 B3). The rate is the
 *   whole-day `dailyAllowance`; this mirrors the server's purchase check
 *   (supabase/functions/_shared/purchaseCheck.ts: through(n) = safe + allowance
 *   × (n − 1), less any overspend carried from today).
 *   "Left today" is clamped at 0, so an OVERSPENT day would lose its overspend
 *   (£1,000 over 10 days, £900 spent today: £100 left in truth, £900 by
 *   left + allowance × 9). Pass `todaySpending` and the pool is the start-of-day
 *   pool minus it: max(0, allowance × days − todaySpending).
 *   `solvencyOk` is the independent STOCK guard: (balance − P) vs future committed
 *   bills + buffer. They answer different questions and are complementary, not
 *   additive — adding both would double-penalise the same obligations.
 */

import { roundMoney } from '../constants/Currencies';

export type AffordabilityVerdict = 'green' | 'amber' | 'red';

export interface AffordabilityInput {
  price: number | null;            // P (one-off, major units). null = open-ended.
  balance: number;                 // current wallet/account balance (major units)
  /** The WHOLE-DAY allowance (deriveSafeToSpend().dailyAllowance) — the per-day
   *  rate. NOT what is left today: that shrinks as the day is spent. */
  safeToSpendDaily: number;
  /** What is left to spend TODAY (deriveSafeToSpend().safeToSpend). When given,
   *  the pool is left-today + allowance × (days − 1); omit for the legacy
   *  allowance × days. */
  safeToSpendToday?: number;
  /** What has ALREADY been spent today against the whole-day allowance
   *  (deriveSafeToSpend().todaySpending; the runway's everyday spend today).
   *  `safeToSpendToday` is clamped at 0, so an overspent day loses its overspend
   *  there. When given, the pool is the start-of-day pool
   *  (allowance × days) minus this — the overspend is carried across the
   *  remaining days. Omit for the legacy left-today + allowance × (days − 1). */
  todaySpending?: number;
  daysUntilPayday: number;         // payCycle.daysRemaining
  /**
   * STRETCH mode only (irregular income, no pay cycle): the horizon the
   * allowance is spread over (deriveSafeToSpend().stretchHorizonDays). Stretch's
   * `dailyAllowance` is (start-of-day cash − bills) ÷ horizon, so the pool is
   * allowance × THIS, not × the pay cycle's days remaining — a 30-day horizon
   * read against a 7-day payCycle gave a pool of allowance × 7 (or, on a long
   * cycle, several times the cash actually available). Pass it only when
   * `isStretchMode`; omit for budget/runway. `daysUntilPayday` is still what the
   * card displays.
   */
  stretchHorizonDays?: number | null;
  /**
   * Start-of-day spendable cash (deriveSafeToSpend().startOfDayLiquid). When
   * given with `stretchHorizonDays`, the pool can never exceed
   * max(0, startOfDayCash − committedBeforePayday): stretch money IS cash, so a
   * pool above it is money that is not there.
   */
  startOfDayCash?: number | null;
  committedBeforePayday: number;   // sum of bills/subs due before nextPayday (>=0)
  expectedIncome?: number;         // income landing at payday (major units, monthly-normalized)
  payFrequency?: string | null;    // profile pay_frequency — scales expectedIncome per paycheck
  safetyBuffer?: number;           // default DEFAULT_SAFETY_BUFFER
  comfortFactor?: number;          // default DEFAULT_COMFORT_FACTOR
  isIrregularIncome?: boolean;
  nextPaydayISO?: string | null;
  /** Wallet/display currency code (e.g. 'GBP', 'OMR'). Defaults to 'GBP'. */
  currency?: string;
}

export interface AffordabilityPlan {
  weeklyAmount: number;
  weeks: number;
}

export interface AffordabilityResult {
  verdict: AffordabilityVerdict;
  price: number | null;
  discretionaryPool: number;       // safeToSpendToday + safeToSpendDaily * (days - 1)
  greenCeiling: number;            // pool * comfortFactor
  amberCeiling: number;            // pool
  currentDailySafeToSpend: number; // the per-day rate (whole-day allowance)
  newDailySafeToSpend: number;     // max(0,(pool - P)/days); = current when price null
  daysUntilPayday: number;
  balanceAfter: number | null;     // balance - P; null when price null
  breachesCommitted?: boolean;     // (balance - P) < committed + buffer
  shortfall?: number;              // RED: how far over (>=0)
  waitUntilPayday?: { days: number; availableAfter: number };
  savePlan?: AffordabilityPlan;
}

export const DEFAULT_SAFETY_BUFFER = 20;
export const DEFAULT_COMFORT_FACTOR = 0.6;
export const SAVE_PLAN_RATE = 0.25;       // % of weekly safe-to-spend earmarked to save
export const SAVE_PLAN_MIN_WEEKLY = 5;

function round2(n: number, currency: string = 'GBP'): number {
  return roundMoney(n, currency);
}

/** Scale monthly-normalized income to a single paycheck amount. */
export function perPaycheckIncome(monthlyIncome: number, payFrequency?: string | null): number {
  const f = String(payFrequency ?? 'monthly').toLowerCase().replace(/[\s-]+/g, '_');
  if (f === 'weekly') return round2(monthlyIncome / 4.333);
  if (f === 'biweekly' || f === 'bi_weekly') return round2(monthlyIncome / 2.166);
  return round2(monthlyIncome);
}

export function evaluateAffordability(input: AffordabilityInput): AffordabilityResult {
  const {
    price,
    balance,
    safeToSpendDaily,
    daysUntilPayday,
    committedBeforePayday,
    expectedIncome,
    payFrequency,
    safetyBuffer,
    comfortFactor,
    currency = 'GBP',
  } = input;

  const days = Math.max(1, Math.round(daysUntilPayday));
  // The divisor the allowance was spread over: the stretch horizon in stretch
  // mode, the pay cycle's days otherwise. `days` stays the displayed payday span.
  const horizon = input.stretchHorizonDays != null && Number.isFinite(input.stretchHorizonDays) && input.stretchHorizonDays >= 1
    ? Math.max(1, Math.round(input.stretchHorizonDays))
    : null;
  const poolDays = horizon ?? days;
  const buffer = safetyBuffer ?? DEFAULT_SAFETY_BUFFER;
  const comfort = comfortFactor ?? DEFAULT_COMFORT_FACTOR;

  // Whole days at the allowance rate; today contributes only what is left of it.
  // (Server parity: rate = max(left, allowance), pool = left + rate × (days − 1).)
  const leftToday = input.safeToSpendToday;
  const rate = leftToday != null && Number.isFinite(leftToday)
    ? Math.max(safeToSpendDaily, Math.max(0, leftToday))
    : safeToSpendDaily;
  // With today's spend known the pool is exact: the START-OF-DAY pool
  // (allowance × days — bills and goal holds already netted out by the engine)
  // minus everything spent today, so an overspent day is carried across the
  // days ahead instead of vanishing behind the 0 clamp on `leftToday`
  // (audit 2026-09-29: £1,000 / 10 days, £900 spent today → £100 left, not £900).
  // Budget, stretch and runway all define dailyAllowance as the start-of-day
  // figure that today's spend drains, so one formula covers all three. The caller
  // supplies `days`: the pay cycle's days remaining for budget users, the runway's
  // days left for a runway (so the pool equals what the runway has left). Stretch
  // mode's allowance is spread over stretch_horizon_days, so a stretch caller
  // passes `stretchHorizonDays` and the pool uses THAT (audit 2026-09-29: with the
  // pay cycle's days the pool could be ~4× the horizon's cash); it is also capped
  // at start-of-day cash − bills when `startOfDayCash` is given.
  const spentToday = input.todaySpending;
  let pool = spentToday != null && Number.isFinite(spentToday)
    ? Math.max(0, safeToSpendDaily * poolDays - Math.max(0, spentToday))
    : leftToday != null && Number.isFinite(leftToday)
      ? Math.max(0, Math.max(0, leftToday) + rate * (poolDays - 1))
      : Math.max(0, safeToSpendDaily * poolDays);
  // Stretch: the pool is cash, so it can never exceed start-of-day cash − bills.
  if (horizon != null && input.startOfDayCash != null && Number.isFinite(input.startOfDayCash)) {
    pool = Math.min(pool, Math.max(0, input.startOfDayCash - Math.max(0, committedBeforePayday)));
  }
  const greenCeiling = round2(pool * comfort, currency);
  const amberCeiling = round2(pool, currency);
  const committed = Math.max(0, committedBeforePayday);

  // Open-ended (price == null)
  if (price === null) {
    return {
      verdict: 'green',
      price: null,
      discretionaryPool: round2(pool, currency),
      greenCeiling,
      amberCeiling,
      currentDailySafeToSpend: round2(rate, currency),
      newDailySafeToSpend: round2(rate, currency),
      daysUntilPayday: days,
      balanceAfter: null,
    };
  }

  // Price present
  const balanceAfter = round2(balance - price, currency);
  const newDailySafeToSpend = round2(Math.max(0, (pool - price) / poolDays), currency);
  const solvencyOk = balanceAfter >= committed + buffer;

  // GREEN
  if (price <= greenCeiling && solvencyOk) {
    return {
      verdict: 'green',
      price,
      discretionaryPool: round2(pool, currency),
      greenCeiling,
      amberCeiling,
      currentDailySafeToSpend: round2(rate, currency),
      newDailySafeToSpend,
      daysUntilPayday: days,
      balanceAfter,
    };
  }

  // AMBER
  if (price <= amberCeiling && solvencyOk) {
    return {
      verdict: 'amber',
      price,
      discretionaryPool: round2(pool, currency),
      greenCeiling,
      amberCeiling,
      currentDailySafeToSpend: round2(rate, currency),
      newDailySafeToSpend,
      daysUntilPayday: days,
      balanceAfter,
    };
  }

  // RED
  const breachesCommitted = !solvencyOk;
  const shortfall = round2(
    Math.max(
      price - amberCeiling,
      !solvencyOk ? (committed + buffer) - balanceAfter : 0,
    ),
    currency,
  );

  const weeklyAmount = Math.max(
    SAVE_PLAN_MIN_WEEKLY,
    round2(rate * 7 * SAVE_PLAN_RATE, currency),
  );
  const savePlan: AffordabilityPlan = {
    weeklyAmount,
    weeks: Math.max(1, Math.ceil(price / weeklyAmount)),
  };

  const waitUntilPayday = (() => {
    if (expectedIncome == null) return undefined;
    const paycheckIncome = perPaycheckIncome(expectedIncome, payFrequency);
    const availableAfter = round2(balance + paycheckIncome - committed, currency);
    if (availableAfter - buffer < price) return undefined;
    return { days, availableAfter };
  })();

  return {
    verdict: 'red',
    price,
    discretionaryPool: round2(pool, currency),
    greenCeiling,
    amberCeiling,
    currentDailySafeToSpend: round2(rate, currency),
    newDailySafeToSpend,
    daysUntilPayday: days,
    balanceAfter,
    breachesCommitted,
    shortfall,
    waitUntilPayday,
    savePlan,
  };
}

/**
 * Which per-day figures feed evaluateAffordability. Pure, so the "an overspent
 * day must not flip to a rosier verdict" rule is unit-testable.
 *
 * The wallet-based fallback exists for accounts with NO budget configured
 * (weekly-budget accounts, monthly_income = 0), where the engine yields 0 and
 * the whole feature would collapse to no products. It must fire ONLY then —
 * never because `safeToSpend === 0`, which on a budgeted user means today is
 * overspent: swapping in a wallet-derived figure there made the overspent day
 * the ROSIEST verdict of the week (audit 2026-09-29 B3).
 *
 * An unknown budget (`cycleBudget` null/undefined — the safe-to-spend inputs
 * failed to load) never falls back either: guessing generous is the wrong way
 * to fail.
 *
 * Nor does a KNOWN engine allowance of 0 (`limitingConstraint` 'cash'/'budget'):
 * with cash known the engine's 0 can mean the whole wallet is HELD for goals
 * (£200 cash, £200 goal hold → £0), and the wallet fallback would then offer the
 * held money as spendable (audit 2026-09-29 B-HIGH). The fallback is only for an
 * engine that could not compute an allowance at all (`limitingConstraint` null).
 */
export function resolveAffordabilityDaily(o: {
  hasActiveRunway: boolean;
  /** What is left today. */
  safeToSpend: number;
  /** The whole-day allowance; null when unknown (falls back to safeToSpend). */
  dailyAllowance: number | null | undefined;
  /** deriveSafeToSpend().cycleBudget; null/undefined = unknown. */
  cycleBudget: number | null | undefined;
  /**
   * deriveSafeToSpend().limitingConstraint. The engine reports `null` ONLY when
   * it could not compute an allowance at all (no budget AND cash unknown). A
   * known constraint ('cash' | 'budget') means the allowance is a real figure —
   * including a real 0 (e.g. every pound of cash is held for goals) — and must
   * never be bypassed. `undefined` (caller did not thread it) is treated as
   * known, i.e. no fallback: guessing generous is the wrong way to fail.
   */
  limitingConstraint?: 'budget' | 'cash' | null;
  isStretchMode: boolean;
  walletBalance: number;
  committedBeforePayday: number;
  days: number;
  /** What was spent today against the allowance (deriveSafeToSpend().todaySpending,
   *  or the runway's everyday spend today). Unknown → omitted from the result. */
  todaySpending?: number | null;
}): { dailyRate: number; leftToday: number; todaySpending?: number } {
  const leftToday = Math.max(0, o.safeToSpend);
  const allowance = o.dailyAllowance != null && Number.isFinite(o.dailyAllowance)
    ? Math.max(0, o.dailyAllowance)
    : leftToday;
  const noBudgetConfigured =
    !o.hasActiveRunway
    && !o.isStretchMode
    && o.cycleBudget != null
    && o.cycleBudget <= 0
    && o.limitingConstraint === null
    && allowance <= 0;
  if (!noBudgetConfigured) {
    // todaySpending only pairs with a KNOWN whole-day allowance: with the
    // allowance unknown the rate is just what is left, and "allowance × days −
    // spent" would be meaningless.
    const spent = o.todaySpending != null && Number.isFinite(o.todaySpending) && o.dailyAllowance != null
      && Number.isFinite(o.dailyAllowance)
      ? Math.max(0, o.todaySpending)
      : undefined;
    return spent === undefined
      ? { dailyRate: Math.max(allowance, leftToday), leftToday }
      : { dailyRate: Math.max(allowance, leftToday), leftToday, todaySpending: spent };
  }

  // Free cash after committed bills spread to payday. The wallet is already NET
  // of pot money (transfer_to_pot removes it at transfer time), so totalLocked
  // is NOT subtracted again (audit F4). No `todaySpending` either: the wallet is
  // already net of today's manual spend, so subtracting it again would double-count.
  const days = Math.max(1, o.days);
  const fallback = Math.max(0, (o.walletBalance - o.committedBeforePayday) / days);
  return { dailyRate: fallback, leftToday: fallback };
}

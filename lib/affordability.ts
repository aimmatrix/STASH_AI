/**
 * lib/affordability.ts — Pure affordability engine (no Date.now(), no I/O).
 *
 * Design note — no double-count:
 *   `pool` is the FLOW measure: safeToSpendDaily × days already nets out locked
 *   pots, goals, and cycle spend via the dashboard's safe-to-spend calculation.
 *   `solvencyOk` is the independent STOCK guard: (balance − P) vs future committed
 *   bills + buffer. They answer different questions and are complementary, not
 *   additive — adding both would double-penalise the same obligations.
 */

import { roundMoney } from '../constants/Currencies';

export type AffordabilityVerdict = 'green' | 'amber' | 'red';

export interface AffordabilityInput {
  price: number | null;            // P (one-off, major units). null = open-ended.
  balance: number;                 // current wallet/account balance (major units)
  safeToSpendDaily: number;        // existing daily safe-to-spend figure
  daysUntilPayday: number;         // payCycle.daysRemaining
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
  discretionaryPool: number;       // safeToSpendDaily * daysUntilPayday
  greenCeiling: number;            // pool * comfortFactor
  amberCeiling: number;            // pool
  currentDailySafeToSpend: number; // = safeToSpendDaily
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
  const buffer = safetyBuffer ?? DEFAULT_SAFETY_BUFFER;
  const comfort = comfortFactor ?? DEFAULT_COMFORT_FACTOR;

  const pool = Math.max(0, safeToSpendDaily * days);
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
      currentDailySafeToSpend: round2(safeToSpendDaily, currency),
      newDailySafeToSpend: round2(safeToSpendDaily, currency),
      daysUntilPayday: days,
      balanceAfter: null,
    };
  }

  // Price present
  const balanceAfter = round2(balance - price, currency);
  const newDailySafeToSpend = round2(Math.max(0, (pool - price) / days), currency);
  const solvencyOk = balanceAfter >= committed + buffer;

  // GREEN
  if (price <= greenCeiling && solvencyOk) {
    return {
      verdict: 'green',
      price,
      discretionaryPool: round2(pool, currency),
      greenCeiling,
      amberCeiling,
      currentDailySafeToSpend: round2(safeToSpendDaily, currency),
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
      currentDailySafeToSpend: round2(safeToSpendDaily, currency),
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
    round2(safeToSpendDaily * 7 * SAVE_PLAN_RATE, currency),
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
    currentDailySafeToSpend: round2(safeToSpendDaily, currency),
    newDailySafeToSpend,
    daysUntilPayday: days,
    balanceAfter,
    breachesCommitted,
    shortfall,
    waitUntilPayday,
    savePlan,
  };
}

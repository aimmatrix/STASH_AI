jest.mock('expo-calendar', () => ({
  requestCalendarPermissionsAsync: jest.fn(),
  getCalendarsAsync: jest.fn(),
  getEventsAsync: jest.fn(),
  EntityTypes: { EVENT: 'event' },
}));

import { deriveSafeToSpend } from '../lib/safeToSpend';
import {
  evaluateAffordability,
  resolveAffordabilityDaily,
  perPaycheckIncome,
  DEFAULT_SAFETY_BUFFER,
  DEFAULT_COMFORT_FACTOR,
  SAVE_PLAN_RATE,
  SAVE_PLAN_MIN_WEEKLY,
} from '../lib/affordability';

// Helpers
const base = {
  balance: 1000,
  safeToSpendDaily: 20,
  daysUntilPayday: 14,
  committedBeforePayday: 50,
  expectedIncome: 2000,
};

describe('evaluateAffordability', () => {
  // 1. GREEN: low price, solvent
  it('returns green when price is well within green ceiling and balance is solvent', () => {
    // pool = 20 * 14 = 280, greenCeiling = 280 * 0.6 = 168
    // balanceAfter = 1000 - 50 = 950, solvencyOk: 950 >= 50 + 20 = 70 ✓
    const result = evaluateAffordability({ ...base, price: 50 });
    expect(result.verdict).toBe('green');
    expect(result.price).toBe(50);
    expect(result.balanceAfter).toBe(950);
    expect(result.greenCeiling).toBeCloseTo(168, 1);
  });

  // 2. AMBER: above green ceiling, <= pool, solvent
  it('returns amber when price is above green ceiling but within pool', () => {
    // pool = 280, greenCeiling = 168, amberCeiling = 280
    // price 200 > 168 but <= 280, solvencyOk: (1000-200)=800 >= 70 ✓
    const result = evaluateAffordability({ ...base, price: 200 });
    expect(result.verdict).toBe('amber');
    expect(result.greenCeiling).toBeLessThan(200);
    expect(result.amberCeiling).toBeGreaterThanOrEqual(200);
  });

  // 3. RED by pool overflow
  it('returns red when price exceeds pool', () => {
    // pool = 280, price 400 > 280
    const result = evaluateAffordability({ ...base, price: 400 });
    expect(result.verdict).toBe('red');
    expect(result.shortfall).toBeGreaterThan(0);
    expect(result.savePlan).toBeDefined();
    expect(result.savePlan!.weeks).toBeGreaterThan(0);
  });

  // 4. RED by committed breach (high balance not enough vs committed)
  it('returns red when purchase breaches committed + buffer (solvency check)', () => {
    // balance = 100, price = 50 → balanceAfter = 50
    // committed = 200, buffer = 20, need balanceAfter >= 220 → fail
    const result = evaluateAffordability({
      ...base,
      balance: 100,
      price: 50,
      committedBeforePayday: 200,
    });
    expect(result.verdict).toBe('red');
    expect(result.breachesCommitted).toBe(true);
  });

  // 5. Open-ended ceilings (price = null)
  it('returns green with correct ceilings for open-ended query', () => {
    const result = evaluateAffordability({ ...base, price: null });
    expect(result.verdict).toBe('green');
    expect(result.price).toBeNull();
    expect(result.balanceAfter).toBeNull();
    expect(result.greenCeiling).toBeCloseTo(168, 1);
    expect(result.amberCeiling).toBeCloseTo(280, 1);
    // newDailySafeToSpend should equal current when price null
    expect(result.newDailySafeToSpend).toBeCloseTo(result.currentDailySafeToSpend, 2);
  });

  // 6. price = 0 → green
  it('returns green for price = 0', () => {
    const result = evaluateAffordability({ ...base, price: 0 });
    expect(result.verdict).toBe('green');
    expect(result.balanceAfter).toBe(1000);
  });

  // 7. Days clamp: days = 0 → uses 1
  it('clamps days to minimum 1 when daysUntilPayday = 0', () => {
    const result = evaluateAffordability({ ...base, price: 5, daysUntilPayday: 0 });
    expect(result.daysUntilPayday).toBe(1);
    // pool = 20 * 1 = 20, greenCeiling = 12
    expect(result.greenCeiling).toBeCloseTo(12, 1);
  });

  // 8. safeToSpendDaily = 0 → pool = 0, any price > 0 is RED
  it('returns red for any positive price when safeToSpendDaily is 0', () => {
    const result = evaluateAffordability({ ...base, safeToSpendDaily: 0, price: 1 });
    expect(result.verdict).toBe('red');
    expect(result.greenCeiling).toBe(0);
    expect(result.amberCeiling).toBe(0);
  });

  // 9. savePlan weeks math
  it('savePlan weeks is correctly computed from price and weeklyAmount', () => {
    // safeToSpendDaily=10, weekly = max(5, 10*7*0.25) = max(5,17.5) = 17.5
    // price=100 → weeks = ceil(100/17.5) = 6
    const result = evaluateAffordability({
      ...base,
      safeToSpendDaily: 10,
      price: 100,
      daysUntilPayday: 5, // pool=50, greenCeiling=30, amberCeiling=50 → price 100 > 50 → RED
    });
    expect(result.verdict).toBe('red');
    expect(result.savePlan).toBeDefined();
    expect(result.savePlan!.weeklyAmount).toBeCloseTo(17.5, 1);
    expect(result.savePlan!.weeks).toBe(6);
  });

  // 10. waitUntilPayday present only when expectedIncome given and affordable at payday
  it('includes waitUntilPayday only when expectedIncome is provided and covers the price', () => {
    const withIncome = evaluateAffordability({ ...base, price: 400, expectedIncome: 2000 });
    expect(withIncome.waitUntilPayday).toBeDefined();
    expect(withIncome.waitUntilPayday!.days).toBe(14);

    const withoutIncome = evaluateAffordability({ ...base, price: 400, expectedIncome: undefined });
    expect(withoutIncome.waitUntilPayday).toBeUndefined();

    const incomeTooLow = evaluateAffordability({
      ...base,
      price: 400,
      balance: 100,
      expectedIncome: 200,
      committedBeforePayday: 150,
    });
    expect(incomeTooLow.waitUntilPayday).toBeUndefined();
  });

  // 10b. perPaycheckIncome scales monthly income by pay frequency
  it('scales expectedIncome to per-paycheck amount for weekly and biweekly payers', () => {
    expect(perPaycheckIncome(4333, 'weekly')).toBeCloseTo(1000, 0);
    expect(perPaycheckIncome(2166, 'bi_weekly')).toBeCloseTo(1000, 0);
    expect(perPaycheckIncome(3000, 'monthly')).toBe(3000);

    const weeklyWait = evaluateAffordability({
      ...base,
      price: 400,
      balance: 100,
      expectedIncome: 4333,
      payFrequency: 'weekly',
      committedBeforePayday: 50,
    });
    expect(weeklyWait.waitUntilPayday).toBeDefined();
    expect(weeklyWait.waitUntilPayday!.availableAfter).toBeCloseTo(1050, 0);
  });

  // 11. "No double count" — high balance + low daily → amber/red driven by pool
  it('is driven by pool exhaustion when high balance but low daily safe-to-spend', () => {
    // balance=50000, safeToSpendDaily=5, days=10 → pool=50, greenCeiling=30, amberCeiling=50
    // price=45 > 30 → amber (not red, balance is solvent easily)
    const result = evaluateAffordability({
      price: 45,
      balance: 50000,
      safeToSpendDaily: 5,
      daysUntilPayday: 10,
      committedBeforePayday: 0,
    });
    expect(result.verdict).toBe('amber');
  });

  // 12. "No double count" — low balance + high daily → red driven by solvency
  it('is driven by solvency when low balance but high daily safe-to-spend', () => {
    // balance=80, safeToSpendDaily=50, days=14 → pool=700, greenCeiling=420, amberCeiling=700
    // price=60 < greenCeiling=420, BUT balanceAfter=20, committed=200, buffer=20 → 20 < 220 → RED
    const result = evaluateAffordability({
      price: 60,
      balance: 80,
      safeToSpendDaily: 50,
      daysUntilPayday: 14,
      committedBeforePayday: 200,
    });
    expect(result.verdict).toBe('red');
    expect(result.breachesCommitted).toBe(true);
  });

  // 13. SAVE_PLAN_MIN_WEEKLY floor: when weekly calculation < 5, clamp to 5
  it('clamps savePlan weeklyAmount to SAVE_PLAN_MIN_WEEKLY when computed amount is very small', () => {
    // safeToSpendDaily=1, weekly computed = 1*7*0.25 = 1.75, clamped to 5
    const result = evaluateAffordability({
      price: 50,
      balance: 100,
      safeToSpendDaily: 1,
      daysUntilPayday: 3,  // pool=3, greenCeiling=1.8, amberCeiling=3 → price 50 → RED
      committedBeforePayday: 0,
    });
    expect(result.verdict).toBe('red');
    expect(result.savePlan!.weeklyAmount).toBe(SAVE_PLAN_MIN_WEEKLY);
  });

  // 14. OMR (3dp / baisa) currency threading
  it('preserves 3dp (baisa) precision when currency is OMR', () => {
    const result = evaluateAffordability({
      price: 12.3456,
      balance: 100.1234,
      safeToSpendDaily: 10.1234,
      daysUntilPayday: 3,
      committedBeforePayday: 0,
      currency: 'OMR',
    });
    // balanceAfter = 100.1234 - 12.3456 = 87.7778 → rounds to 3dp = 87.778
    expect(result.balanceAfter).toBe(87.778);
  });

  it('defaults to GBP 2dp when no currency passed (unchanged behavior)', () => {
    const result = evaluateAffordability({
      price: 12.3456,
      balance: 100.1234,
      safeToSpendDaily: 10.1234,
      daysUntilPayday: 3,
      committedBeforePayday: 0,
    });
    // balanceAfter rounds to 2dp
    expect(result.balanceAfter).toBe(87.78);
  });
});

// Audit 2026-09-29 B3: "left today" shrinks as the day is spent, so it is not a
// per-day rate. The pool is left-today + whole-day allowance × (days − 1) —
// the same shape as the server's purchase check (purchaseCheck.ts through()).
describe('evaluateAffordability — whole-day allowance, not what is left today', () => {
  const common = { balance: 5000, daysUntilPayday: 14, committedBeforePayday: 0 };

  it('an overspent day (nothing left today) still has the whole allowance for the days ahead', () => {
    // allowance 20/day, £0 left today, 14 days → pool = 0 + 20 × 13 = 260.
    const r = evaluateAffordability({ ...common, safeToSpendDaily: 20, safeToSpendToday: 0, price: 100 });
    expect(r.discretionaryPool).toBe(260);
    expect(r.amberCeiling).toBe(260);
    expect(r.greenCeiling).toBeCloseTo(156, 1);
    // The old `safeToSpend × days` pool was 0 → RED for a £100 purchase.
    expect(r.verdict).toBe('green');
  });

  it('spending some of today does not shrink the multi-day pool by days × spend', () => {
    // Spent £15 of a £20 allowance: left 5. Old maths: 5 × 14 = 70. New: 5 + 20 × 13 = 265.
    const r = evaluateAffordability({ ...common, safeToSpendDaily: 20, safeToSpendToday: 5, price: 200 });
    expect(r.discretionaryPool).toBe(265);
    expect(r.verdict).toBe('amber');
  });

  it('same allowance, more or less left today: only today changes the pool', () => {
    const fresh = evaluateAffordability({ ...common, safeToSpendDaily: 20, safeToSpendToday: 20, price: null });
    const spent = evaluateAffordability({ ...common, safeToSpendDaily: 20, safeToSpendToday: 0, price: null });
    expect(fresh.discretionaryPool - spent.discretionaryPool).toBe(20);
    expect(fresh.currentDailySafeToSpend).toBe(20);
    expect(spent.currentDailySafeToSpend).toBe(20);
  });

  it('omitting safeToSpendToday keeps the legacy allowance × days pool', () => {
    const r = evaluateAffordability({ ...common, safeToSpendDaily: 20, price: null });
    expect(r.discretionaryPool).toBe(280);
  });

  it('the save plan is sized from the allowance rate, not what is left today', () => {
    // rate 40 → weekly = 40 × 7 × 0.25 = 70 even though £0 is left today.
    const r = evaluateAffordability({
      balance: 5000, committedBeforePayday: 0, daysUntilPayday: 2,
      safeToSpendDaily: 40, safeToSpendToday: 0, price: 500,
    });
    expect(r.verdict).toBe('red');
    expect(r.savePlan!.weeklyAmount).toBe(70);
  });
});

describe('resolveAffordabilityDaily', () => {
  const base = {
    hasActiveRunway: false,
    safeToSpend: 12,
    dailyAllowance: 20 as number | null,
    cycleBudget: 600 as number | null,
    isStretchMode: false,
    walletBalance: 900,
    committedBeforePayday: 100,
    days: 10,
  };

  it('uses the whole-day allowance as the rate and safeToSpend as what is left today', () => {
    expect(resolveAffordabilityDaily(base)).toEqual({ dailyRate: 20, leftToday: 12 });
  });

  it('an overspent day on a budgeted account does NOT swap in the wallet fallback', () => {
    // safeToSpend 0 used to trigger (900 − 100) / 10 = 80/day — a rosier verdict
    // exactly on the day the user overspent.
    const r = resolveAffordabilityDaily({ ...base, safeToSpend: 0 });
    expect(r).toEqual({ dailyRate: 20, leftToday: 0 });
  });

  it('a budgeted account whose whole allowance is 0 stays 0 (no fallback)', () => {
    const r = resolveAffordabilityDaily({ ...base, safeToSpend: 0, dailyAllowance: 0 });
    expect(r).toEqual({ dailyRate: 0, leftToday: 0 });
  });

  it('falls back to the wallet estimate only when NO budget is configured', () => {
    const r = resolveAffordabilityDaily({
      ...base, safeToSpend: 0, dailyAllowance: 0, cycleBudget: 0, limitingConstraint: null,
    });
    expect(r).toEqual({ dailyRate: 80, leftToday: 80 });
  });

  it('never falls back for an unknown budget, a stretch user or an active runway', () => {
    const zero = { ...base, safeToSpend: 0, dailyAllowance: 0, limitingConstraint: null };
    expect(resolveAffordabilityDaily({ ...zero, cycleBudget: null }).dailyRate).toBe(0);
    expect(resolveAffordabilityDaily({ ...zero, cycleBudget: 0, isStretchMode: true }).dailyRate).toBe(0);
    expect(resolveAffordabilityDaily({ ...zero, cycleBudget: 0, hasActiveRunway: true }).dailyRate).toBe(0);
  });

  it('an unknown allowance falls back to what is left today as the rate', () => {
    expect(resolveAffordabilityDaily({ ...base, dailyAllowance: null })).toEqual({ dailyRate: 12, leftToday: 12 });
  });

  it('a negative wallet never yields a negative fallback', () => {
    const r = resolveAffordabilityDaily({
      ...base, safeToSpend: 0, dailyAllowance: 0, cycleBudget: 0, limitingConstraint: null, walletBalance: -50,
    });
    expect(r).toEqual({ dailyRate: 0, leftToday: 0 });
  });
});

describe('evaluateAffordability — an overspent day is carried, not lost (audit 2026-09-29)', () => {
  const common = { balance: 5000, committedBeforePayday: 0 };

  it('repro: £1,000 cycle, 10 days, £900 spent today → pool £100, a £500 purchase is RED', () => {
    // allowance 100/day, left today clamped to 0. The old pool was 0 + 100 × 9 = 900.
    const r = evaluateAffordability({
      ...common, daysUntilPayday: 10, safeToSpendDaily: 100, safeToSpendToday: 0, todaySpending: 900, price: 500,
    });
    expect(r.discretionaryPool).toBe(100);
    expect(r.amberCeiling).toBe(100);
    expect(r.verdict).toBe('red');
    expect(r.shortfall).toBe(400);
  });

  it('without todaySpending the legacy pool is unchanged (900 → green): the field is what fixes it', () => {
    const r = evaluateAffordability({
      ...common, daysUntilPayday: 10, safeToSpendDaily: 100, safeToSpendToday: 0, price: 500,
    });
    expect(r.discretionaryPool).toBe(900);
  });

  it('partly spent day: allowance × days − spent equals left-today + allowance × (days − 1)', () => {
    const a = evaluateAffordability({
      ...common, daysUntilPayday: 10, safeToSpendDaily: 100, safeToSpendToday: 70, todaySpending: 30, price: null,
    });
    const b = evaluateAffordability({
      ...common, daysUntilPayday: 10, safeToSpendDaily: 100, safeToSpendToday: 70, price: null,
    });
    expect(a.discretionaryPool).toBe(970);
    expect(b.discretionaryPool).toBe(970);
  });

  it('nothing spent today: pool is the full allowance × days', () => {
    const r = evaluateAffordability({
      ...common, daysUntilPayday: 10, safeToSpendDaily: 100, safeToSpendToday: 100, todaySpending: 0, price: null,
    });
    expect(r.discretionaryPool).toBe(1000);
  });

  it('spending beyond the whole start-of-day pool floors the pool at 0', () => {
    const r = evaluateAffordability({
      ...common, daysUntilPayday: 2, safeToSpendDaily: 10, safeToSpendToday: 0, todaySpending: 500, price: 1,
    });
    expect(r.discretionaryPool).toBe(0);
    expect(r.verdict).toBe('red');
  });

  it('resolveAffordabilityDaily threads todaySpending only with a known allowance and never in the wallet fallback', () => {
    const o = {
      hasActiveRunway: false, safeToSpend: 0, dailyAllowance: 100 as number | null, cycleBudget: 1000 as number | null,
      isStretchMode: false, walletBalance: 900, committedBeforePayday: 0, days: 10, todaySpending: 900,
    };
    expect(resolveAffordabilityDaily(o)).toEqual({ dailyRate: 100, leftToday: 0, todaySpending: 900 });
    // Unknown allowance: the rate is just what is left → no meaningful allowance × days − spent.
    expect(resolveAffordabilityDaily({ ...o, dailyAllowance: null }).todaySpending).toBeUndefined();
    // Unknown spend: omitted.
    expect(resolveAffordabilityDaily({ ...o, todaySpending: null }).todaySpending).toBeUndefined();
    // Wallet fallback (no budget at all): the wallet is already net of today's spend.
    const fb = resolveAffordabilityDaily({ ...o, dailyAllowance: 0, cycleBudget: 0, limitingConstraint: null });
    expect(fb.todaySpending).toBeUndefined();
  });

  it('runway: over the runway\'s own days the pool equals what the runway has left (spendableRemaining)', () => {
    // £120 / 30 days = £4 a day; £10 spent on day 1 (everydaySpentToday 10), 30 days left:
    // start-of-day pool 120, spendableRemaining 110.
    const r = evaluateAffordability({
      balance: 5000, committedBeforePayday: 0, daysUntilPayday: 30, safeToSpendDaily: 4,
      safeToSpendToday: 0, todaySpending: 10, price: null,
    });
    expect(r.discretionaryPool).toBe(110);
  });

  it('end to end through the resolver: the repro flips to RED', () => {
    const d = resolveAffordabilityDaily({
      hasActiveRunway: false, safeToSpend: 0, dailyAllowance: 100, cycleBudget: 1000,
      isStretchMode: false, walletBalance: 5000, committedBeforePayday: 0, days: 10, todaySpending: 900,
    });
    const r = evaluateAffordability({
      ...common, daysUntilPayday: 10, safeToSpendDaily: d.dailyRate, safeToSpendToday: d.leftToday,
      todaySpending: d.todaySpending, price: 500,
    });
    expect(r.verdict).toBe('red');
  });
});

describe('resolveAffordabilityDaily — a KNOWN zero allowance is never bypassed (audit 2026-09-29)', () => {
  const now = new Date(2026, 8, 21, 12); // 21 Sep; next payday 1 Oct = 10 days
  const engine = (over: Record<string, unknown>) => deriveSafeToSpend({
    profile: {
      monthly_budget: 0, monthly_income: 0, pay_frequency: 'monthly', pay_day: 1,
      next_payday: '2026-10-01', working_days_only: false,
    },
    transactions: [], totalLocked: 0, walletBalance: 200, liquidCash: 200, homeCurrency: 'GBP', now,
    ...over,
  } as any);
  const feed = (r: ReturnType<typeof deriveSafeToSpend>, wallet = 200) => resolveAffordabilityDaily({
    hasActiveRunway: false,
    safeToSpend: r.safeToSpend,
    dailyAllowance: r.dailyAllowance,
    cycleBudget: r.cycleBudget,
    limitingConstraint: r.limitingConstraint,
    isStretchMode: r.isStretchMode,
    walletBalance: wallet,
    committedBeforePayday: 0,
    days: 10,
  });

  it('repro through the real engine: £200 cash, all of it committed → engine £0, a £100 purchase is RED, not green', () => {
    const r = engine({
      subscriptions: [{ amount: 200, merchant: 'Rent', cycle: 'monthly', billing_day: 5, next_billing_date: '2026-09-25' }],
    });
    expect(r.dailyAllowance).toBe(0);
    expect(r.limitingConstraint).toBe('cash'); // cash IS known: the 0 is a real figure
    const d = feed(r);
    expect(d).toEqual({ dailyRate: 0, leftToday: 0 }); // the old fallback offered £200 → £20/day
    const v = evaluateAffordability({
      price: 100, balance: 200, safeToSpendDaily: d.dailyRate, safeToSpendToday: d.leftToday,
      daysUntilPayday: 10, committedBeforePayday: 0,
    });
    expect(v.verdict).toBe('red');
  });

  it('the legacy fallback would have gone green on the same numbers (the flag is what fixes it)', () => {
    const fb = resolveAffordabilityDaily({
      hasActiveRunway: false, safeToSpend: 0, dailyAllowance: 0, cycleBudget: 0, limitingConstraint: null,
      isStretchMode: false, walletBalance: 200, committedBeforePayday: 0, days: 10,
    });
    expect(fb.dailyRate).toBe(20);
  });

  it('a threaded-through undefined constraint never falls back either', () => {
    const d = resolveAffordabilityDaily({
      hasActiveRunway: false, safeToSpend: 0, dailyAllowance: 0, cycleBudget: 0,
      isStretchMode: false, walletBalance: 200, committedBeforePayday: 0, days: 10,
    });
    expect(d.dailyRate).toBe(0);
  });

  it('the fallback still works when cash is genuinely unknown and no budget is set (engine limitingConstraint null)', () => {
    const r = engine({ liquidCash: null });
    expect(r.limitingConstraint).toBeNull();
    expect(r.cycleBudget).toBe(0);
    expect(r.dailyAllowance).toBe(0);
    expect(feed(r)).toEqual({ dailyRate: 20, leftToday: 20 });
  });
});

describe('evaluateAffordability — stretch pool uses the horizon, never more than the cash (audit 2026-09-29)', () => {
  // £900 cash, 30-day horizon → £30/day. The pay cycle the caller also holds can
  // be any length; on a 120-day "cycle" the old pool (allowance × payCycle days)
  // was £3,600 — four times the cash there is.
  const stretchProfile = { pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0, stretch_horizon_days: 30 };
  const now = new Date(2026, 8, 10, 12);
  const st = deriveSafeToSpend({
    profile: stretchProfile as never, transactions: [], totalLocked: 0, walletBalance: 900, liquidCash: 900, homeCurrency: 'GBP', now,
  });
  const common = { balance: 900, committedBeforePayday: 0, safeToSpendDaily: st.dailyAllowance, todaySpending: 0 };

  it('sanity: the engine spreads £900 over the 30-day horizon', () => {
    expect(st.isStretchMode).toBe(true);
    expect(st.dailyAllowance).toBeCloseTo(30, 8);
    expect(st.startOfDayLiquid).toBeCloseTo(900, 8);
  });

  it('the old behaviour: allowance × pay-cycle days overshoots the cash', () => {
    const old = evaluateAffordability({ ...common, daysUntilPayday: 120, price: null });
    expect(old.discretionaryPool).toBeCloseTo(3600, 2);
  });

  it('with the horizon the pool is allowance × horizon = the cash, whatever the payday is', () => {
    for (const daysUntilPayday of [7, 30, 120]) {
      const r = evaluateAffordability({ ...common, daysUntilPayday, stretchHorizonDays: st.stretchHorizonDays, startOfDayCash: st.startOfDayLiquid, price: null });
      expect(r.discretionaryPool).toBeCloseTo(900, 2);
      expect(r.daysUntilPayday).toBe(daysUntilPayday);   // the card still shows the payday span
    }
  });

  it('never exceeds start-of-day cash − bills, even if the caller hands a bigger allowance', () => {
    const r = evaluateAffordability({
      balance: 900, committedBeforePayday: 200, safeToSpendDaily: 100, daysUntilPayday: 10,
      stretchHorizonDays: 30, startOfDayCash: 900, price: null,
    });
    expect(r.discretionaryPool).toBeCloseTo(700, 2);       // not 100 × 30 = 3,000
  });

  it('the new daily figure divides by the horizon and today\'s spend is carried', () => {
    const r = evaluateAffordability({
      ...common, daysUntilPayday: 120, stretchHorizonDays: 30, startOfDayCash: 900, todaySpending: 100, price: 300,
    });
    expect(r.discretionaryPool).toBeCloseTo(800, 2);        // 900 − 100 spent today
    expect(r.newDailySafeToSpend).toBeCloseTo((800 - 300) / 30, 2);
  });

  it('is inert for budget and runway callers (no horizon → unchanged)', () => {
    const plain = evaluateAffordability({ ...common, safeToSpendDaily: 20, daysUntilPayday: 14, price: 100 });
    const flagged = evaluateAffordability({ ...common, safeToSpendDaily: 20, daysUntilPayday: 14, stretchHorizonDays: null, startOfDayCash: 5, price: 100 });
    expect(flagged).toEqual(plain);
  });
});

import {
  evaluateAffordability,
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

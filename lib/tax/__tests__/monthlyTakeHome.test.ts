import { monthlyTakeHomeMajor, monthlyTakeHomePence } from '../monthlyTakeHome';

describe('monthlyTakeHomePence', () => {
  it('divides annual pence by 12 and rounds to the nearest penny', () => {
    // £39,519.60 / 12 = £3,293.30 exactly
    expect(monthlyTakeHomePence(3951960)).toBe(329330);
    // £50,000.00 / 12 = £4,166.666… → £4,166.67
    expect(monthlyTakeHomePence(5000000)).toBe(416667);
    // 100p / 12 = 8.33p → 8p
    expect(monthlyTakeHomePence(100)).toBe(8);
  });

  it('never drifts more than 6p when multiplied back to annual', () => {
    for (const annual of [1, 99, 3951960, 5000000, 123456789]) {
      expect(Math.abs(monthlyTakeHomePence(annual) * 12 - annual)).toBeLessThanOrEqual(6);
    }
  });

  it('returns 0 for null, non-finite, zero, and negative input', () => {
    expect(monthlyTakeHomePence(null)).toBe(0);
    expect(monthlyTakeHomePence(NaN)).toBe(0);
    expect(monthlyTakeHomePence(Infinity)).toBe(0);
    expect(monthlyTakeHomePence(0)).toBe(0);
    expect(monthlyTakeHomePence(-1200)).toBe(0);
  });
});

describe('monthlyTakeHomeMajor', () => {
  it('rounds to 2 decimals by default', () => {
    expect(monthlyTakeHomeMajor(39519.6)).toBe(3293.3);
    expect(monthlyTakeHomeMajor(50000)).toBe(4166.67);
  });

  it('respects OMR-style 3-decimal currencies', () => {
    expect(monthlyTakeHomeMajor(10000, 3)).toBe(833.333);
    expect(monthlyTakeHomeMajor(1, 3)).toBe(0.083);
  });

  it('falls back to 2 decimals for bogus fractionDigits', () => {
    expect(monthlyTakeHomeMajor(50000, NaN)).toBe(4166.67);
    expect(monthlyTakeHomeMajor(50000, -1)).toBe(4166.67);
    expect(monthlyTakeHomeMajor(50000, 9)).toBe(4166.67);
  });

  it('returns 0 for non-finite, zero, and negative input', () => {
    expect(monthlyTakeHomeMajor(NaN)).toBe(0);
    expect(monthlyTakeHomeMajor(0)).toBe(0);
    expect(monthlyTakeHomeMajor(-5)).toBe(0);
  });
});

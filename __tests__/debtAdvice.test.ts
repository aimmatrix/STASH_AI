/**
 * __tests__/debtAdvice.test.ts
 *
 * Unit tests for lib/debtAdvice.ts (Feature H-C).
 * Pure functions — no mocks needed.
 */

import { getDebtAdvice, shouldShowDebtAdvice } from '../lib/debtAdvice';

// ── getDebtAdvice ─────────────────────────────────────────────────────────────

describe('getDebtAdvice — UK regions', () => {
  const UK_VARIANTS = ['uk', 'UK', 'United Kingdom', 'England', 'scotland', 'wales', 'Northern Ireland', 'gb', 'GB'];

  UK_VARIANTS.forEach(region => {
    it(`returns UK resources for region "${region}"`, () => {
      const result = getDebtAdvice(region);
      expect(result.resources).toHaveLength(4);
      expect(result.region).toBe('uk');
      expect(result.intro.length).toBeGreaterThan(0);
    });
  });

  it('UK has exactly the 4 named free services', () => {
    const { resources } = getDebtAdvice('uk');
    const names = resources.map(r => r.name);
    expect(names).toContain('StepChange Debt Charity');
    expect(names).toContain('National Debtline');
    expect(names).toContain('MoneyHelper');
    expect(names).toContain('Citizens Advice');
  });

  it('UK resources have the correct official URLs', () => {
    const { resources } = getDebtAdvice('uk');
    const byName = Object.fromEntries(resources.map(r => [r.name, r]));
    expect(byName['StepChange Debt Charity'].url).toBe('https://www.stepchange.org');
    expect(byName['National Debtline'].url).toBe('https://www.nationaldebtline.org');
    expect(byName['MoneyHelper'].url).toBe('https://www.moneyhelper.org.uk');
    expect(byName['Citizens Advice'].url).toBe('https://www.citizensadvice.org.uk');
  });

  it('StepChange, National Debtline, MoneyHelper have tel URIs', () => {
    const { resources } = getDebtAdvice('uk');
    const byName = Object.fromEntries(resources.map(r => [r.name, r]));
    expect(byName['StepChange Debt Charity'].tel).toBe('tel:08001386666');
    expect(byName['National Debtline'].tel).toBe('tel:08088084000');
    expect(byName['MoneyHelper'].tel).toBe('tel:08001387777');
    // Citizens Advice has no tel
    expect(byName['Citizens Advice'].tel).toBeUndefined();
  });

  it('all UK resources have a non-empty what field', () => {
    const { resources } = getDebtAdvice('United Kingdom');
    resources.forEach(r => {
      expect(r.what.trim().length).toBeGreaterThan(0);
    });
  });

  it('all UK resources are described as free (case-insensitive)', () => {
    const { resources } = getDebtAdvice('uk');
    resources.forEach(r => {
      expect(r.what.toLowerCase()).toContain('free');
    });
  });

  it('UK intro is non-empty and non-judgmental (no negative words)', () => {
    const { intro } = getDebtAdvice('uk');
    expect(intro.trim().length).toBeGreaterThan(0);
    // Should not use alarming language
    expect(intro.toLowerCase()).not.toContain('failure');
    expect(intro.toLowerCase()).not.toContain('crisis');
  });
});

describe('getDebtAdvice — non-UK regions', () => {
  const NON_UK_VARIANTS = ['de', 'Germany', 'fr', 'France', 'ng', 'us', 'ae', 'unknown', ''];

  NON_UK_VARIANTS.forEach(region => {
    it(`returns empty resources for region "${region}"`, () => {
      const result = getDebtAdvice(region);
      expect(result.resources).toHaveLength(0);
      expect(result.region).toBeNull();
    });
  });

  it('non-UK intro is non-empty generic guidance', () => {
    const { intro } = getDebtAdvice('de');
    expect(intro.trim().length).toBeGreaterThan(0);
    expect(intro.toLowerCase()).not.toContain('stepchange');
    expect(intro.toLowerCase()).not.toContain('citizens advice');
  });

  it('non-UK intro warns against up-front-fee services', () => {
    const { intro } = getDebtAdvice('fr');
    expect(intro.toLowerCase()).toContain('up-front fee');
  });
});

// ── shouldShowDebtAdvice ──────────────────────────────────────────────────────

describe('shouldShowDebtAdvice', () => {
  it('returns true when safeToSpend is exactly 0', () => {
    expect(shouldShowDebtAdvice({ safeToSpend: 0, walletBalance: 100 })).toBe(true);
  });

  it('returns true when safeToSpend is negative', () => {
    expect(shouldShowDebtAdvice({ safeToSpend: -50, walletBalance: 100 })).toBe(true);
  });

  it('returns true when walletBalance is negative', () => {
    expect(shouldShowDebtAdvice({ safeToSpend: 50, walletBalance: -1 })).toBe(true);
  });

  it('returns true when both are negative/zero', () => {
    expect(shouldShowDebtAdvice({ safeToSpend: -10, walletBalance: -20 })).toBe(true);
  });

  it('returns false when safeToSpend is positive and walletBalance is positive', () => {
    expect(shouldShowDebtAdvice({ safeToSpend: 1, walletBalance: 1 })).toBe(false);
  });

  it('returns false when both are clearly healthy', () => {
    expect(shouldShowDebtAdvice({ safeToSpend: 250, walletBalance: 1000 })).toBe(false);
  });
});

/**
 * __tests__/bnpl.test.ts
 *
 * Unit tests for lib/bnpl.ts (Feature H-B).
 * Pure functions — no mocks needed.
 */

import { isBnplDueSoon, formatBnplBadge } from '../lib/bnpl';

describe('isBnplDueSoon', () => {
  const NOW = '2026-06-23';

  it('returns true when due date is today (0 days away)', () => {
    expect(isBnplDueSoon('2026-06-23', NOW)).toBe(true);
  });

  it('returns true when due date is 7 days away (within default window)', () => {
    expect(isBnplDueSoon('2026-06-30', NOW)).toBe(true);
  });

  it('returns true when due date is 3 days away', () => {
    expect(isBnplDueSoon('2026-06-26', NOW)).toBe(true);
  });

  it('returns false when due date is 8 days away (outside default window)', () => {
    expect(isBnplDueSoon('2026-07-01', NOW)).toBe(false);
  });

  it('returns false when due date is in the past (overdue)', () => {
    expect(isBnplDueSoon('2026-06-20', NOW)).toBe(false);
  });

  it('respects custom days window', () => {
    expect(isBnplDueSoon('2026-06-30', NOW, 14)).toBe(true);
    expect(isBnplDueSoon('2026-07-08', NOW, 14)).toBe(false);
  });

  it('returns true for exact boundary at custom days window', () => {
    expect(isBnplDueSoon('2026-07-07', NOW, 14)).toBe(true);
  });
});

describe('formatBnplBadge', () => {
  it('formats with provider name', () => {
    expect(formatBnplBadge('Klarna')).toBe('BNPL · Klarna');
  });

  it('formats with another provider name', () => {
    expect(formatBnplBadge('Clearpay')).toBe('BNPL · Clearpay');
  });

  it('returns just BNPL when provider is empty string', () => {
    expect(formatBnplBadge('')).toBe('BNPL');
  });

  it('returns just BNPL when provider is null', () => {
    expect(formatBnplBadge(null)).toBe('BNPL');
  });

  it('returns just BNPL when provider is undefined', () => {
    expect(formatBnplBadge(undefined)).toBe('BNPL');
  });

  it('trims whitespace from provider', () => {
    expect(formatBnplBadge('  Klarna  ')).toBe('BNPL · Klarna');
  });
});

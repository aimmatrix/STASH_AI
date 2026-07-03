/**
 * __tests__/solonFreeCall.test.ts
 *
 * Unit tests for the read-side Solon free-call eligibility helper
 * (lib/solonFreeCall.ts). Covers Pro users, unused free window, spent call,
 * and expired window.
 */

jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getUser: jest.fn() },
    from: jest.fn(),
  },
}));

import {
  evaluateSolonFreeCallEligibility,
  SOLON_FREE_WINDOW_MS,
} from '../lib/solonFreeCall';

const NOW = new Date('2026-07-03T12:00:00.000Z');

function daysAgo(days: number, from = NOW): string {
  return new Date(from.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
}

describe('evaluateSolonFreeCallEligibility', () => {
  it('returns false for Pro users regardless of account age or usage', () => {
    expect(
      evaluateSolonFreeCallEligibility({
        isPro: true,
        createdAt: daysAgo(1),
        solonFreeCallUsed: false,
        now: NOW,
      }).eligible,
    ).toBe(false);
  });

  it('returns true for a free user under 7 days who has not used the call', () => {
    const createdAt = daysAgo(3);
    const result = evaluateSolonFreeCallEligibility({
      isPro: false,
      createdAt,
      solonFreeCallUsed: false,
      now: NOW,
    });

    expect(result.eligible).toBe(true);
    expect(result.windowEnd?.getTime()).toBe(
      new Date(createdAt).getTime() + SOLON_FREE_WINDOW_MS,
    );
  });

  it('returns false when the free call has already been consumed', () => {
    expect(
      evaluateSolonFreeCallEligibility({
        isPro: false,
        createdAt: daysAgo(2),
        solonFreeCallUsed: true,
        now: NOW,
      }).eligible,
    ).toBe(false);
  });

  it('returns false when the account is older than 7 days', () => {
    expect(
      evaluateSolonFreeCallEligibility({
        isPro: false,
        createdAt: daysAgo(8),
        solonFreeCallUsed: false,
        now: NOW,
      }).eligible,
    ).toBe(false);
  });

  it('returns false when created_at is missing', () => {
    expect(
      evaluateSolonFreeCallEligibility({
        isPro: false,
        createdAt: null,
        solonFreeCallUsed: false,
        now: NOW,
      }).eligible,
    ).toBe(false);
  });
});

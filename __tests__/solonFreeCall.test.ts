/**
 * __tests__/solonFreeCall.test.ts
 *
 * Unit tests for the read-side Solon free-call eligibility helper
 * (lib/solonFreeCall.ts). The free call is lifetime-once for an account of any
 * age since 2026-09-28 (the 7-day signup window is gone on the server), so
 * eligibility is: not Pro, account exists, call not yet used.
 */

jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getSession: jest.fn() },
    from: jest.fn(),
  },
}));

import * as solonFreeCall from '../lib/solonFreeCall';

const { evaluateSolonFreeCallEligibility } = solonFreeCall;

describe('evaluateSolonFreeCallEligibility', () => {
  it('returns false for Pro users regardless of usage', () => {
    expect(
      evaluateSolonFreeCallEligibility({ isPro: true, accountExists: true, solonFreeCallUsed: false }).eligible,
    ).toBe(false);
  });

  it('returns true for a free user who has not used the call', () => {
    expect(
      evaluateSolonFreeCallEligibility({ isPro: false, accountExists: true, solonFreeCallUsed: false }).eligible,
    ).toBe(true);
  });

  it('treats a missing used flag as not used', () => {
    expect(
      evaluateSolonFreeCallEligibility({ isPro: false, accountExists: true, solonFreeCallUsed: null }).eligible,
    ).toBe(true);
  });

  it('returns false when the free call has already been consumed', () => {
    expect(
      evaluateSolonFreeCallEligibility({ isPro: false, accountExists: true, solonFreeCallUsed: true }).eligible,
    ).toBe(false);
  });

  it('returns false when the account (profile row) could not be read', () => {
    expect(
      evaluateSolonFreeCallEligibility({ isPro: false, accountExists: false, solonFreeCallUsed: false }).eligible,
    ).toBe(false);
  });

  it('has no signup window left to export', () => {
    expect(Object.keys(solonFreeCall).filter((k) => /WINDOW/.test(k))).toEqual([]);
  });
});

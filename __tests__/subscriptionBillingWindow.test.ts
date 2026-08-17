/**
 * __tests__/subscriptionBillingWindow.test.ts
 *
 * Unit tests for lib/subscriptionBilling.ts's isWithinBillingWindow and the
 * catch-up cycle math (getNextCycleDate) used by advanceSubscriptionIfMatch.
 *
 * Regression coverage for: an off-cycle purchase at a subscription's merchant
 * (e.g. a Netflix gift card mid-cycle) must NOT advance next_billing_date,
 * because that would make processSubscriptionBilling skip the real charge.
 *
 * Pure functions only — no supabase mock needed.
 */

// subscriptionBilling.ts imports lib/supabase, which pulls in expo-secure-store
// -> expo-modules-core native modules that crash under jest. Mock at the lib
// boundary (same pattern as subscriptionDetector.test.ts).
jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    auth: { getUser: jest.fn() },
  },
}));

jest.mock('../lib/subscriptionNotifications', () => ({
  scheduleSubscriptionReminder: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../lib/subscriptionEvents', () => ({
  notifySubscriptionsChanged: jest.fn(),
}));

jest.mock('../lib/analytics', () => ({
  track: jest.fn(),
  Analytics: { subscriptionDetected: jest.fn() },
}));

import { isWithinBillingWindow, getNextCycleDate } from '../lib/subscriptionBilling';

describe('isWithinBillingWindow', () => {
  const graceDays = 3;

  it('returns true when due tomorrow (within default 3-day grace window)', () => {
    const now = new Date('2026-07-06T12:00:00Z');
    const dueTomorrow = new Date('2026-07-07T12:00:00Z');
    expect(isWithinBillingWindow(dueTomorrow, now, graceDays)).toBe(true);
  });

  it('returns false when due in 10 days (well outside the window)', () => {
    const now = new Date('2026-07-06T12:00:00Z');
    const dueIn10Days = new Date('2026-07-16T12:00:00Z');
    expect(isWithinBillingWindow(dueIn10Days, now, graceDays)).toBe(false);
  });

  it('returns true when overdue (next_billing_date in the past)', () => {
    const now = new Date('2026-07-06T12:00:00Z');
    const overdue = new Date('2026-06-20T12:00:00Z');
    expect(isWithinBillingWindow(overdue, now, graceDays)).toBe(true);
  });

  it('returns true exactly at the edge of the grace window (now == due - graceDays)', () => {
    const dueDate = new Date('2026-07-10T00:00:00Z');
    const now = new Date('2026-07-07T00:00:00Z'); // exactly 3 days before due
    expect(isWithinBillingWindow(dueDate, now, graceDays)).toBe(true);
  });

  it('respects a custom graceDays value', () => {
    const now = new Date('2026-07-06T12:00:00Z');
    const dueIn5Days = new Date('2026-07-11T12:00:00Z');
    expect(isWithinBillingWindow(dueIn5Days, now, 3)).toBe(false);
    expect(isWithinBillingWindow(dueIn5Days, now, 5)).toBe(true);
  });
});

describe('catch-up cycle advancement (getNextCycleDate loop)', () => {
  it('advances a monthly subscription repeatedly until the result is in the future', () => {
    const now = new Date('2026-07-06T12:00:00Z');
    let nextDate = new Date('2026-01-01T00:00:00Z'); // ~6 months in the past
    let iterations = 0;
    const MAX_ITERATIONS = 24;

    while (nextDate.getTime() <= now.getTime() && iterations < MAX_ITERATIONS) {
      nextDate = getNextCycleDate(nextDate, 'monthly', 1);
      iterations++;
    }

    expect(nextDate.getTime()).toBeGreaterThan(now.getTime());
    expect(iterations).toBeGreaterThan(1); // proves it looped, not a single advance
    expect(iterations).toBeLessThanOrEqual(MAX_ITERATIONS);
  });

  it('is bounded by MAX_ITERATIONS even for a wildly stale weekly date', () => {
    const now = new Date('2026-07-06T12:00:00Z');
    let nextDate = new Date('2000-01-01T00:00:00Z'); // decades in the past
    let iterations = 0;
    const MAX_ITERATIONS = 24;

    while (nextDate.getTime() <= now.getTime() && iterations < MAX_ITERATIONS) {
      nextDate = getNextCycleDate(nextDate, 'weekly', 1);
      iterations++;
    }

    expect(iterations).toBe(MAX_ITERATIONS);
    // Loop terminates on the bound; the date may still be in the past for an
    // extremely stale record, which is expected/safe (bounded, no infinite loop).
  });
});

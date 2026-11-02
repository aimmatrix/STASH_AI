/**
 * __tests__/subscriptionDetector.test.ts
 *
 * Tests the subscription-detection logic inside detectRecurringPayments().
 * The function fetches transactions from Supabase, then runs pure logic to
 * identify recurring merchants. Both DB calls are mocked so we can control
 * exactly what data the algorithm sees.
 *
 * Cycle thresholds (from source):
 *   avgGap ≤ 10 days  → 'weekly'
 *   avgGap ≤ 20 days  → 'biweekly'
 *   avgGap > 20 days  → 'monthly'
 *
 * Amount similarity: |amount - avg| / avg < 0.10  (within 10%)
 */

import { detectRecurringPayments } from '../lib/subscriptionDetector';

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    auth: { getUser: jest.fn(), getSession: jest.fn() },
  },
}));

// subscriptionNotifications is imported by subscriptionDetector but only used
// in confirmSubscription(), not in detectRecurringPayments(). Mock it anyway
// in case a future refactor moves the import earlier.
jest.mock('../lib/subscriptionNotifications', () => ({
  scheduleSubscriptionReminder: jest.fn().mockResolvedValue(undefined),
}));

// analytics → posthog → expo-constants pulls in expo native modules, which
// crash on import under jest. Mock at the lib boundary.
jest.mock('../lib/analytics', () => ({
  track: jest.fn(),
  Analytics: { subscriptionDetected: jest.fn() },
}));

const { supabase } = require('../lib/supabase') as {
  supabase: {
    from: jest.MockedFunction<any>;
    auth: { getUser: jest.MockedFunction<any>; getSession: jest.MockedFunction<any> };
  };
};

// ---------------------------------------------------------------------------
// Chain builders
// The transactions query ends with .order(); the subscriptions query ends
// with the second .eq(). Both are terminal (return a Promise).
// ---------------------------------------------------------------------------

function makeTxChain(data: any[]) {
  // Chain in detectRecurringPayments: .from('transactions').select(...).eq(...).lt(...).not(...).gte(...).order(...)
  // .not() excludes internal pot/goal transfers from recurring detection.
  return {
    select: jest.fn().mockReturnValue({
      eq: jest.fn().mockReturnValue({
        lt: jest.fn().mockReturnValue({
          not: jest.fn().mockReturnValue({
            gte: jest.fn().mockReturnValue({
              order: jest.fn().mockResolvedValue({ data, error: null }),
            }),
          }),
        }),
      }),
    }),
  };
}

function makeSubsChain(data: any[]) {
  return {
    select: jest.fn().mockReturnValue({
      eq: jest.fn().mockReturnValue({
        eq: jest.fn().mockResolvedValue({ data, error: null }),
      }),
    }),
  };
}

function setupDetectorMocks(transactions: any[], existingSubs: any[] = []) {
  supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
  supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
  supabase.from.mockImplementation((table: string) => {
    if (table === 'transactions') return makeTxChain(transactions);
    if (table === 'subscriptions') return makeSubsChain(existingSubs);
    return {};
  });
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('detectRecurringPayments', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns empty array when user is not authenticated', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    supabase.auth.getSession.mockResolvedValue({ data: { session: null } });

    const result = await detectRecurringPayments();

    expect(result).toEqual([]);
  });

  // ── amount-only Quick Expense spends (2026-09-28) ───────────────────────

  it('never treats amount-only spends (merchant = their category) as a subscription', async () => {
    setupDetectorMocks([
      { merchant: 'Food', amount: -5, category: 'Food', created_at: '2025-01-01T00:00:00Z' },
      { merchant: 'Food', amount: -5, category: 'Food', created_at: '2025-01-02T00:00:00Z' },
      { merchant: 'Food', amount: -5, category: 'Food', created_at: '2025-01-03T00:00:00Z' },
    ]);

    const result = await detectRecurringPayments();

    expect(result).toEqual([]);
  });

  // ── 2+ similar amounts ──────────────────────────────────────────────────

  it('detects a merchant with 2+ identical amounts as recurring', async () => {
    setupDetectorMocks([
      { merchant: 'Spotify', amount: -9.99, category: 'Entertainment', created_at: '2025-01-01T00:00:00Z' },
      { merchant: 'Spotify', amount: -9.99, category: 'Entertainment', created_at: '2025-02-01T00:00:00Z' },
    ]);

    const result = await detectRecurringPayments();

    expect(result).toHaveLength(1);
    expect(result[0].merchant).toBe('Spotify');
    expect(result[0].amount).toBeCloseTo(9.99);
    expect(result[0].occurrences).toBe(2);
    expect(result[0].category).toBe('Entertainment');
  });

  it('detects recurring when amounts are within 10% of each other', async () => {
    // £9.99 and £10.50 — variance = |9.99 - 10.245| / 10.245 ≈ 2.5% → within 10%
    setupDetectorMocks([
      { merchant: 'Apple', amount: -9.99, category: 'Entertainment', created_at: '2025-01-01T00:00:00Z' },
      { merchant: 'Apple', amount: -10.50, category: 'Entertainment', created_at: '2025-02-01T00:00:00Z' },
    ]);

    const result = await detectRecurringPayments();

    expect(result).toHaveLength(1);
    expect(result[0].merchant).toBe('Apple');
  });

  // ── Cycle detection ─────────────────────────────────────────────────────

  it('correctly identifies weekly cycle for transactions ~7 days apart', async () => {
    setupDetectorMocks([
      { merchant: 'Netflix', amount: -4.99, category: 'Entertainment', created_at: '2025-01-01T00:00:00Z' },
      { merchant: 'Netflix', amount: -4.99, category: 'Entertainment', created_at: '2025-01-08T00:00:00Z' },
    ]);

    const result = await detectRecurringPayments();

    expect(result).toHaveLength(1);
    expect(result[0].suggestedCycle).toBe('weekly');
  });

  it('correctly identifies monthly cycle for transactions ~30 days apart', async () => {
    setupDetectorMocks([
      { merchant: 'Spotify', amount: -9.99, category: 'Entertainment', created_at: '2025-01-01T00:00:00Z' },
      { merchant: 'Spotify', amount: -9.99, category: 'Entertainment', created_at: '2025-02-01T00:00:00Z' },
    ]);

    const result = await detectRecurringPayments();

    expect(result).toHaveLength(1);
    expect(result[0].suggestedCycle).toBe('monthly');
  });

  // ── Should NOT detect ───────────────────────────────────────────────────

  it('does NOT flag a merchant with only 1 transaction', async () => {
    setupDetectorMocks([
      { merchant: 'Amazon', amount: -29.99, category: 'Shopping', created_at: '2025-01-15T00:00:00Z' },
    ]);

    const result = await detectRecurringPayments();

    expect(result).toHaveLength(0);
  });

  it('does NOT flag transactions whose amounts vary by more than 10%', async () => {
    // avg = £15.00; variance for £10 = |10 - 15| / 15 = 33% > 10%
    setupDetectorMocks([
      { merchant: 'Uber', amount: -10.00, category: 'Transport', created_at: '2025-01-01T00:00:00Z' },
      { merchant: 'Uber', amount: -20.00, category: 'Transport', created_at: '2025-02-01T00:00:00Z' },
    ]);

    const result = await detectRecurringPayments();

    expect(result).toHaveLength(0);
  });

  // ── Exclusion of already-tracked subscriptions ──────────────────────────

  it('excludes merchants already present in the subscriptions table', async () => {
    setupDetectorMocks(
      [
        { merchant: 'Spotify', amount: -9.99, category: 'Entertainment', created_at: '2025-01-01T00:00:00Z' },
        { merchant: 'Spotify', amount: -9.99, category: 'Entertainment', created_at: '2025-02-01T00:00:00Z' },
      ],
      // Spotify is already being tracked
      [{ merchant: 'Spotify' }],
    );

    const result = await detectRecurringPayments();

    expect(result).toHaveLength(0);
  });

  it('detects untracked merchants while excluding already-tracked ones', async () => {
    setupDetectorMocks(
      [
        // Spotify — already tracked
        { merchant: 'Spotify', amount: -9.99, category: 'Entertainment', created_at: '2025-01-01T00:00:00Z' },
        { merchant: 'Spotify', amount: -9.99, category: 'Entertainment', created_at: '2025-02-01T00:00:00Z' },
        // Netflix — new, should be detected
        { merchant: 'Netflix', amount: -15.99, category: 'Entertainment', created_at: '2025-01-01T00:00:00Z' },
        { merchant: 'Netflix', amount: -15.99, category: 'Entertainment', created_at: '2025-02-01T00:00:00Z' },
      ],
      [{ merchant: 'Spotify' }],
    );

    const result = await detectRecurringPayments();

    expect(result).toHaveLength(1);
    expect(result[0].merchant).toBe('Netflix');
  });

  // ── Edge cases ──────────────────────────────────────────────────────────

  it('is case-insensitive when grouping merchants (SPOTIFY == spotify)', async () => {
    setupDetectorMocks([
      { merchant: 'SPOTIFY', amount: -9.99, category: 'Entertainment', created_at: '2025-01-01T00:00:00Z' },
      { merchant: 'Spotify', amount: -9.99, category: 'Entertainment', created_at: '2025-02-01T00:00:00Z' },
    ]);

    const result = await detectRecurringPayments();

    expect(result).toHaveLength(1);
    expect(result[0].occurrences).toBe(2);
  });

  it('returns empty array when there are no transactions', async () => {
    setupDetectorMocks([]);

    const result = await detectRecurringPayments();

    expect(result).toEqual([]);
  });
});

/**
 * __tests__/paydayTrigger.test.ts
 *
 * Unit tests for checkAndProcessPayday().
 * Supabase and notification service are fully mocked — no real DB or push calls.
 *
 * The function makes these DB calls in order:
 *  1. from('profiles').select(…).eq(…).single()   → profile settings
 *  2. from('profiles').select(…).eq(…).single()   → current wallet balance
 *  3. from('profiles').update(…).eq(…)            → atomic write of new balance + next_payday
 *  4. from('transactions').insert(…)               → income transaction audit record
 */

jest.mock('expo-calendar', () => ({
  requestCalendarPermissionsAsync: jest.fn(),
  getCalendarsAsync: jest.fn(),
  getEventsAsync: jest.fn(),
  EntityTypes: { EVENT: 'event' },
}));

import { checkAndProcessPayday } from '../lib/paydayTrigger';

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    auth: { getUser: jest.fn() },
  },
}));

jest.mock('../lib/notificationService', () => ({
  schedulePaydayNotification: jest.fn().mockResolvedValue(undefined),
  schedulePaydayMidnightNotification: jest.fn().mockResolvedValue(undefined),
  requestPermissionsOnStartup: jest.fn(),
  scheduleWeeklySummaryNotification: jest.fn().mockResolvedValue(undefined),
}));

const { supabase } = require('../lib/supabase') as {
  supabase: {
    from: jest.MockedFunction<any>;
    auth: { getUser: jest.MockedFunction<any> };
  };
};

// ---------------------------------------------------------------------------
// Mock builders
// ---------------------------------------------------------------------------

/** Chain: .select().eq().single() → resolves to { data, error } */
function makeProfileSelectChain(data: any, error: any = null) {
  return {
    select: jest.fn().mockReturnValue({
      eq: jest.fn().mockReturnValue({
        single: jest.fn().mockResolvedValue({ data, error }),
      }),
    }),
    update: jest.fn().mockReturnValue({
      eq: jest.fn().mockResolvedValue({ error: null }),
    }),
    insert: jest.fn().mockResolvedValue({ error: null }),
  };
}

/** Chain: .update().eq() → resolves to { error } */
function makeProfileUpdateChain(captureRef: { value: any } | null = null, error: any = null) {
  return {
    select: jest.fn().mockReturnValue({
      eq: jest.fn().mockReturnValue({
        single: jest.fn().mockResolvedValue({ data: null, error: null }),
      }),
    }),
    update: jest.fn().mockImplementation((data: any) => {
      if (captureRef) captureRef.value = data;
      return { eq: jest.fn().mockResolvedValue({ error }) };
    }),
    insert: jest.fn().mockResolvedValue({ error: null }),
  };
}

/** Wires up all four from() calls for a full successful payday run. */
function setupSuccessfulPayday({
  profile,
  balanceData = { manual_wallet_balance: 500, wallet_balance: 500 },
  captureUpdate = null as { value: any } | null,
  updateError = null,
}: {
  profile: any;
  balanceData?: any;
  captureUpdate?: { value: any } | null;
  updateError?: any;
}) {
  supabase.from
    // 1st call — select profile
    .mockImplementationOnce(() => makeProfileSelectChain(profile))
    // 2nd call — select balance
    .mockImplementationOnce(() => makeProfileSelectChain(balanceData))
    // 3rd call — update
    .mockImplementationOnce(() => makeProfileUpdateChain(captureUpdate, updateError))
    // 4th call — transactions insert
    .mockImplementationOnce(() => ({
      insert: jest.fn().mockResolvedValue({ error: null }),
    }));
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('checkAndProcessPayday', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  // ── Authentication guard ────────────────────────────────────────────────

  it("returns 'error' when user is not authenticated", async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('error');
    if (result.status === 'error') {
      expect(result.message).toMatch(/not authenticated/i);
    }
    expect(supabase.from).not.toHaveBeenCalled();
  });

  // ── not_payday cases ────────────────────────────────────────────────────

  it("returns 'not_payday' when today is before next_payday", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2025, 1, 1)); // Feb 1, 2025

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({
        next_payday: new Date(2025, 1, 15).toISOString(), // Feb 15 — in the future
        monthly_income: 3000,
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: 15,
        working_days_only: false,
      }),
    );

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('not_payday');
  });

  it("returns 'not_payday' when monthly_income is null", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2025, 1, 15)); // Feb 15 — payday

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({
        next_payday: new Date(2025, 1, 15).toISOString(),
        monthly_income: null, // not configured
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: 15,
        working_days_only: false,
      }),
    );

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('not_payday');
  });

  it("returns 'not_payday' when monthly_income is 0", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2025, 1, 15));

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({
        next_payday: new Date(2025, 1, 15).toISOString(),
        monthly_income: 0,
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: 15,
        working_days_only: false,
      }),
    );

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('not_payday');
  });

  // ── Already-processed guard ─────────────────────────────────────────────

  it("returns 'already_processed' when last_income_processed_at is today", async () => {
    const today = new Date(2025, 1, 15); // Feb 15, 2025
    jest.useFakeTimers();
    jest.setSystemTime(today);

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({
        next_payday: today.toISOString(),
        monthly_income: 3000,
        currency_symbol: '£',
        // Already ran today — same date
        last_income_processed_at: new Date(2025, 1, 15, 8, 0, 0).toISOString(),
        pay_day: 15,
        working_days_only: false,
      }),
    );

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('already_processed');
  });

  // ── Successful payday processing ────────────────────────────────────────

  it("returns 'success' with correct amount when it IS payday", async () => {
    const today = new Date(2025, 1, 15); // Feb 15, 2025
    jest.useFakeTimers();
    jest.setSystemTime(today);

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    setupSuccessfulPayday({
      profile: {
        next_payday: today.toISOString(),
        monthly_income: 3000,
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: 15,
        working_days_only: false,
      },
    });

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('success');
    if (result.status === 'success') {
      expect(result.amount).toBe(3000);
      expect(result.currencySymbol).toBe('£');
    }
  });

  it('correctly advances next_payday to the same day next month', async () => {
    const today = new Date(2025, 2, 15); // March 15, 2025
    jest.useFakeTimers();
    jest.setSystemTime(today);

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    const captureUpdate = { value: null as any };
    setupSuccessfulPayday({
      profile: {
        next_payday: today.toISOString(),
        monthly_income: 2500,
        currency_symbol: '$',
        last_income_processed_at: null,
        pay_day: 15,
        working_days_only: false,
      },
      captureUpdate,
    });

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('success');
    expect(captureUpdate.value).not.toBeNull();

    const nextPayday = new Date(captureUpdate.value.next_payday);
    expect(nextPayday.getFullYear()).toBe(2025);
    expect(nextPayday.getMonth()).toBe(3);  // April (0-indexed)
    expect(nextPayday.getDate()).toBe(15);
  });

  it('handles end-of-month edge case: payday on 31st advances to last day of shorter month', async () => {
    // Jan 31 → should become Feb 28 (2025 is not a leap year)
    const today = new Date(2025, 0, 31); // Jan 31, 2025
    jest.useFakeTimers();
    jest.setSystemTime(today);

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    const captureUpdate = { value: null as any };
    setupSuccessfulPayday({
      profile: {
        next_payday: today.toISOString(),
        monthly_income: 4000,
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: 31,
        working_days_only: false,
      },
      captureUpdate,
    });

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('success');

    const nextPayday = new Date(captureUpdate.value.next_payday);
    expect(nextPayday.getFullYear()).toBe(2025);
    expect(nextPayday.getMonth()).toBe(1);  // February (0-indexed)
    expect(nextPayday.getDate()).toBe(28);  // clamped to Feb 28
  });

  // ── Irregular pay frequency guard ───────────────────────────────────────

  it("returns 'not_payday' when pay_frequency is irregular (DB value)", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 4, 15));

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({
        next_payday: null,
        monthly_income: 1200, // even with an estimate, irregular returns not_payday
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: null,
        working_days_only: false,
        pay_frequency: 'irregular',
      }),
    );

    const result = await checkAndProcessPayday();
    expect(result.status).toBe('not_payday');
  });

  it("returns 'not_payday' when pay_frequency is ondemand (app value)", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 4, 15));

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({
        next_payday: null,
        monthly_income: 0,
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: null,
        working_days_only: false,
        pay_frequency: 'ondemand',
      }),
    );

    const result = await checkAndProcessPayday();
    expect(result.status).toBe('not_payday');
  });
});

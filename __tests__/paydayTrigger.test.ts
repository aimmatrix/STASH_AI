/**
 * __tests__/paydayTrigger.test.ts
 *
 * Unit tests for checkAndProcessPayday().
 * Supabase and notification service are fully mocked — no real DB or push calls.
 *
 * The function makes these DB calls in order (M3 — claim-then-credit):
 *  1. from('profiles').select(…).eq(…).single()                    → profile settings
 *  2. from('profiles').update({last_income_processed_at,next_payday})
 *       .eq('id').eq('next_payday', prev)[.is/.eq('last_income_processed_at', prev)]
 *       .select('id')                                              → CAS claim (0 rows = lost race)
 *  3. rpc('adjust_wallet_balance', {p_user_id, p_delta:+total})     → atomic DELTA credit
 *  4. from('transactions').insert(…)                               → income transaction audit rows
 */

jest.mock('expo-calendar', () => ({
  requestCalendarPermissionsAsync: jest.fn(),
  getCalendarsAsync: jest.fn(),
  getEventsAsync: jest.fn(),
  EntityTypes: { EVENT: 'event' },
}));

import { DeviceEventEmitter } from 'react-native';

import { DASHBOARD_INVALIDATE_EVENT } from '../lib/offlineEvents';
import { checkAndProcessPayday, computeMissedPaydays, submitHourlyHours } from '../lib/paydayTrigger';
import { parseLocalDate } from '../utils/paydayLogic';

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
    auth: { getUser: jest.fn() },
  },
}));

jest.mock('../lib/notificationService', () => ({
  schedulePaydayNotification: jest.fn().mockResolvedValue(undefined),
  schedulePaydayMidnightNotification: jest.fn().mockResolvedValue(undefined),
  scheduleHourlyHoursNotification: jest.fn().mockResolvedValue(undefined),
  requestPermissionsOnStartup: jest.fn(),
  scheduleWeeklySummaryNotification: jest.fn().mockResolvedValue(undefined),
}));

const { supabase } = require('../lib/supabase') as {
  supabase: {
    from: jest.MockedFunction<any>;
    rpc: jest.MockedFunction<any>;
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

/**
 * CAS-claim chain: .update(data).eq('id').eq('next_payday')[.is/.eq('last_income_processed_at')].select('id')
 * `.eq`/`.is` are chainable and terminal `.select` resolves to { data, error }.
 * `claimed=false` simulates the lost race (zero rows back).
 */
function makeClaimChain(captureRef: { value: any } | null = null, { claimed = true, error = null }: { claimed?: boolean; error?: any } = {}) {
  const chain: any = {};
  chain.eq = jest.fn(() => chain);
  chain.is = jest.fn(() => chain);
  chain.select = jest.fn(() => Promise.resolve({ data: claimed ? [{ id: 'user-1' }] : [], error }));
  return {
    update: jest.fn((data: any) => {
      if (captureRef) captureRef.value = data;
      return chain;
    }),
    // Rollback path (credit/tx failure) uses .update({...}).eq('id') with no .select.
    insert: jest.fn().mockResolvedValue({ error: null }),
  };
}

/** Wires up the from()/rpc() calls for a full successful payday run (M3). */
function setupSuccessfulPayday({
  profile,
  captureUpdate = null as { value: any } | null,
  captureCredit = null as { value: any } | null,
  claimed = true,
  creditError = null,
  captureInsert = null as { value: any } | null,
}: {
  profile: any;
  captureUpdate?: { value: any } | null;
  captureCredit?: { value: any } | null;
  claimed?: boolean;
  creditError?: any;
  captureInsert?: { value: any } | null;
}) {
  supabase.from
    // 1st call — select profile settings
    .mockImplementationOnce(() => makeProfileSelectChain(profile))
    // 2nd call — CAS claim (update + predicate + select)
    .mockImplementationOnce(() => makeClaimChain(captureUpdate, { claimed }))
    // 3rd call — transactions insert (only reached after a won claim + credit)
    .mockImplementationOnce(() => ({
      insert: jest.fn().mockImplementation((rows: any) => {
        if (captureInsert) captureInsert.value = rows;
        return Promise.resolve({ error: null });
      }),
    }));

  // Wallet credit via atomic DELTA rpc.
  supabase.rpc.mockImplementation((fn: string, args: any) => {
    if (fn === 'adjust_wallet_balance' && captureCredit) captureCredit.value = args;
    return Promise.resolve({ data: null, error: creditError });
  });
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

    // A stored 'YYYY-MM-DD' is a LOCAL calendar day: new Date(str) parses it as UTC
    // midnight, which is the previous day in every UTC-negative zone.
    const nextPayday = parseLocalDate(captureUpdate.value.next_payday);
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

    // A stored 'YYYY-MM-DD' is a LOCAL calendar day: new Date(str) parses it as UTC
    // midnight, which is the previous day in every UTC-negative zone.
    const nextPayday = parseLocalDate(captureUpdate.value.next_payday);
    expect(nextPayday.getFullYear()).toBe(2025);
    expect(nextPayday.getMonth()).toBe(1);  // February (0-indexed)
    expect(nextPayday.getDate()).toBe(28);  // clamped to Feb 28
  });

  // ── Multi-payday catch-up (app closed across several paydays) ───────────

  it('credits all 3 missed cycles when the app was closed across 3 paydays, one transaction row each', async () => {
    // next_payday stuck at Jan 15, 2025; app reopened March 20, 2025.
    const today = new Date(2025, 2, 20); // March 20, 2025
    jest.useFakeTimers();
    jest.setSystemTime(today);

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    const captureUpdate = { value: null as any };
    const captureCredit = { value: null as any };
    const captureInsert = { value: null as any };
    setupSuccessfulPayday({
      profile: {
        next_payday: new Date(2025, 0, 15).toISOString(), // Jan 15 — stale
        monthly_income: 1000,
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: 15,
        working_days_only: false,
      },
      captureUpdate,
      captureCredit,
      captureInsert,
    });

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('success');
    if (result.status === 'success') {
      // Summed wallet delta across all 3 missed cycles.
      expect(result.amount).toBe(3000);
    }

    // M3: wallet moves via an atomic DELTA (+3*1000), never an absolute write.
    expect(captureCredit.value).toEqual({ p_user_id: 'user-1', p_delta: 3000 });

    // next_payday advances past "today" (April 15, 2025).
    // A stored 'YYYY-MM-DD' is a LOCAL calendar day: new Date(str) parses it as UTC
    // midnight, which is the previous day in every UTC-negative zone.
    const nextPayday = parseLocalDate(captureUpdate.value.next_payday);
    expect(nextPayday.getFullYear()).toBe(2025);
    expect(nextPayday.getMonth()).toBe(3); // April
    expect(nextPayday.getDate()).toBe(15);

    // One transaction row PER missed cycle, each carrying the single-cycle amount
    // and dated at that cycle's payday, with `type: 'income'` set (balance trigger gotcha).
    expect(Array.isArray(captureInsert.value)).toBe(true);
    expect(captureInsert.value.length).toBe(3);
    captureInsert.value.forEach((row: any) => {
      expect(row.amount).toBe(1000);
      expect(row.type).toBe('income');
      expect(row.user_id).toBe('user-1');
    });
    expect(new Date(captureInsert.value[0].created_at).getMonth()).toBe(0); // Jan
    expect(new Date(captureInsert.value[1].created_at).getMonth()).toBe(1); // Feb
    expect(new Date(captureInsert.value[2].created_at).getMonth()).toBe(2); // Mar
  });

  it('credits ONE salary (not two) for pay_day 1 + working_days_only when 1 Nov 2026 (Sunday) is paid Fri 30 Oct', async () => {
    // Regression (audit 2026-09-29): stored Fri 30 Oct is NOVEMBER's payday.
    // The old advance re-derived it from October and returned 30 Oct AND 2 Nov.
    for (const run of [new Date(2026, 9, 30), new Date(2026, 9, 31), new Date(2026, 10, 1), new Date(2026, 10, 2)]) {
      jest.clearAllMocks();
      jest.useFakeTimers();
      jest.setSystemTime(run);
      supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
      const captureUpdate = { value: null as any };
      const captureCredit = { value: null as any };
      const captureInsert = { value: null as any };
      setupSuccessfulPayday({
        profile: {
          next_payday: '2026-10-30',
          monthly_income: 2500,
          currency_symbol: '£',
          last_income_processed_at: null,
          pay_day: 1,
          working_days_only: true,
        },
        captureUpdate,
        captureCredit,
        captureInsert,
      });

      const result = await checkAndProcessPayday();

      expect(result.status).toBe('success');
      if (result.status === 'success') expect(result.amount).toBe(2500);
      expect(captureCredit.value).toEqual({ p_user_id: 'user-1', p_delta: 2500 });
      expect(captureInsert.value).toHaveLength(1);
      expect(captureUpdate.value.next_payday).toBe('2026-12-01');
      jest.useRealTimers();
    }
  });

  // ── Concurrency claim (M3 lost-update fix) ─────────────────────────────

  it("returns 'already_processed' and does NOT credit or insert when the CAS claim loses the race", async () => {
    const today = new Date(2025, 1, 15);
    jest.useFakeTimers();
    jest.setSystemTime(today);

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    const captureCredit = { value: null as any };
    // Balanced queue: this run consumes exactly two from() calls (profile
    // select → CAS claim) then returns early, so we must NOT queue a third
    // (insert) impl — an unconsumed mockImplementationOnce leaks into the next
    // test (jest.clearAllMocks does not drain the once-queue).
    supabase.rpc.mockImplementation((fn: string, args: any) => {
      if (fn === 'adjust_wallet_balance') captureCredit.value = args;
      return Promise.resolve({ data: null, error: null });
    });
    supabase.from
      .mockImplementationOnce(() =>
        makeProfileSelectChain({
          next_payday: today.toISOString(),
          monthly_income: 3000,
          currency_symbol: '£',
          last_income_processed_at: null,
          pay_day: 15,
          working_days_only: false,
        }),
      )
      // CAS claim returns 0 rows → another run won the race.
      .mockImplementationOnce(() => makeClaimChain(null, { claimed: false }));

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('already_processed');
    // The losing run must neither credit the wallet nor insert income rows.
    expect(captureCredit.value).toBeNull();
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

  // ── Weekly / bi-weekly cadence (review B1) ─────────────────────────────

  it('credits ONE paycheck and advances 7 days for a weekly user on payday', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 24)); // Fri Jul 24 2026 — payday

    const captureUpdate = { value: null as any };
    const captureInsert = { value: null as any };
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    setupSuccessfulPayday({
      profile: {
        next_payday: '2026-07-24', // date-only, as writers now store it
        monthly_income: 2166.5,    // normalized £500/wk × 4.333
        income_amount: 500,        // raw per-paycheck
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: null,
        working_days_only: false,
        pay_frequency: 'weekly',
      },
      captureUpdate,
      captureInsert,
    });

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('success');
    // ONE week's pay — not the normalized monthly figure (was the B1 bug).
    if (result.status === 'success') expect(result.amount).toBeCloseTo(500, 2);
    // Anchor advances exactly one step, preserving the Friday cadence.
    expect(captureUpdate.value.next_payday).toBe('2026-07-31');
    expect(captureInsert.value).toHaveLength(1);
    expect(captureInsert.value[0].amount).toBeCloseTo(500, 2);
    expect(captureInsert.value[0].type).toBe('income');
  });

  it('falls back to monthly_income ÷ 2.166 for a bi-weekly user with no income_amount', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 24));

    const captureUpdate = { value: null as any };
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    setupSuccessfulPayday({
      profile: {
        next_payday: '2026-07-24',
        monthly_income: 2166,
        income_amount: null,
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: null,
        working_days_only: false,
        pay_frequency: 'bi_weekly',
      },
      captureUpdate,
    });

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('success');
    if (result.status === 'success') expect(result.amount).toBeCloseTo(2166 / 2.166, 2);
    expect(captureUpdate.value.next_payday).toBe('2026-08-07'); // +14 days
  });

  it('parses date-only next_payday as a LOCAL day (review M2 — no early fire in UTC-negative zones)', async () => {
    jest.useFakeTimers();
    // The day BEFORE payday: new Date('2026-07-24') in a UTC-negative zone
    // resolves to Jul 23 local, which used to fire the trigger a day early.
    jest.setSystemTime(new Date(2026, 6, 23));

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({
        next_payday: '2026-07-24',
        monthly_income: 3000,
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: 24,
        working_days_only: false,
        pay_frequency: 'monthly',
      }),
    );

    const result = await checkAndProcessPayday();
    expect(result.status).toBe('not_payday');
  });

  // ── Hourly pay confirmation ────────────────────────────────────────────

  it('asks for actual hours in the lead window instead of crediting the average', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 7, 20)); // day before payday

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({
        next_payday: '2026-08-21',
        monthly_income: 1299.9, // £15 × 20 average weekly hours × 4.333
        income_amount: 300,
        income_pay_type: 'hourly',
        hourly_rate: 15,
        average_weekly_hours: 20,
        hours_prompt_enabled: true,
        hours_prompt_lead_days: 1,
        pending_payday_hours: null,
        pending_payday_date: null,
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_frequency: 'weekly',
      }),
    );

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('hours_required');
    if (result.status === 'hours_required') {
      expect(result.hourlyRate).toBe(15);
      expect(result.suggestedHours).toBe(20);
      expect(result.paydayDate).toBe('2026-08-21');
    }
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('credits hourly pay from confirmed actual hours, never the average', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 7, 21));

    const captureUpdate = { value: null as any };
    const captureCredit = { value: null as any };
    const captureInsert = { value: null as any };
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    setupSuccessfulPayday({
      profile: {
        next_payday: '2026-08-21',
        monthly_income: 1299.9,
        income_amount: 300,
        income_pay_type: 'hourly',
        hourly_rate: 15,
        average_weekly_hours: 20,
        hours_prompt_enabled: true,
        hours_prompt_lead_days: 1,
        pending_payday_hours: 8,
        pending_payday_date: '2026-08-21',
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: null,
        working_days_only: false,
        pay_frequency: 'weekly',
      },
      captureUpdate,
      captureCredit,
      captureInsert,
    });

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('success');
    if (result.status === 'success') expect(result.amount).toBe(120);
    expect(captureCredit.value).toEqual({ p_user_id: 'user-1', p_delta: 120 });
    expect(captureUpdate.value).toMatchObject({
      next_payday: '2026-08-28',
      pending_payday_hours: null,
      pending_payday_date: null,
    });
    expect(captureInsert.value).toHaveLength(1);
    expect(captureInsert.value[0].amount).toBe(120);
    expect(captureInsert.value[0].description).toContain('8 hours');
  });

  it('credits a bi-weekly hourly worker from confirmed pay-period hours and advances 14 days', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 7, 21));

    const captureUpdate = { value: null as any };
    const captureCredit = { value: null as any };
    const captureInsert = { value: null as any };
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    setupSuccessfulPayday({
      profile: {
        next_payday: '2026-08-21',
        monthly_income: 541.63, // £12.50 × 20avg × 2.166 (planning estimate only)
        income_pay_type: 'hourly',
        hourly_rate: 12.5,
        average_weekly_hours: 20,
        hours_prompt_enabled: true,
        hours_prompt_lead_days: 1,
        pending_payday_hours: 27.5, // actual pay-period hours, not 2×average
        pending_payday_date: '2026-08-21',
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: null,
        working_days_only: false,
        pay_frequency: 'bi_weekly',
      },
      captureUpdate,
      captureCredit,
      captureInsert,
    });

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('success');
    if (result.status === 'success') expect(result.amount).toBe(343.75);
    expect(captureCredit.value).toEqual({ p_user_id: 'user-1', p_delta: 343.75 });
    expect(captureUpdate.value.next_payday).toBe('2026-09-04'); // +14 days exactly
    expect(captureInsert.value).toHaveLength(1);
    expect(captureInsert.value[0].amount).toBe(343.75);
  });

  it('credits a monthly hourly worker from confirmed pay-period hours only, never the average estimate', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 7, 21));

    const captureUpdate = { value: null as any };
    const captureCredit = { value: null as any };
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    setupSuccessfulPayday({
      profile: {
        next_payday: '2026-08-21',
        monthly_income: 1299.9, // £15 × 20avg × 4.333 — planning estimate only
        income_pay_type: 'hourly',
        hourly_rate: 15,
        average_weekly_hours: 20,
        hours_prompt_enabled: true,
        hours_prompt_lead_days: 1,
        pending_payday_hours: 90, // actual monthly hours confirmed by the user
        pending_payday_date: '2026-08-21',
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: 21,
        working_days_only: false,
        pay_frequency: 'monthly',
      },
      captureUpdate,
      captureCredit,
    });

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('success');
    // 15 × 90 = 1350, NOT the 1299.9 planning estimate.
    if (result.status === 'success') expect(result.amount).toBe(1350);
    expect(captureCredit.value).toEqual({ p_user_id: 'user-1', p_delta: 1350 });
    // Monthly hourly advances by day-of-month, not a fixed-day step.
    expect(captureUpdate.value.next_payday).toBe('2026-09-21');
  });

  it('processes zero confirmed hours without crediting any amount, but still clears the pending period', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 7, 21));

    const captureUpdate = { value: null as any };
    const captureCredit = { value: null as any };
    const captureInsert = { value: null as any };
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    setupSuccessfulPayday({
      profile: {
        next_payday: '2026-08-21',
        monthly_income: 1299.9,
        income_pay_type: 'hourly',
        hourly_rate: 15,
        average_weekly_hours: 20,
        hours_prompt_enabled: true,
        hours_prompt_lead_days: 1,
        pending_payday_hours: 0, // confirmed — worked no hours this period
        pending_payday_date: '2026-08-21',
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: null,
        working_days_only: false,
        pay_frequency: 'weekly',
      },
      captureUpdate,
      captureCredit,
      captureInsert,
    });

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('success');
    if (result.status === 'success') expect(result.amount).toBe(0);
    // No fake positive balance: the wallet delta is exactly zero.
    expect(captureCredit.value).toEqual({ p_user_id: 'user-1', p_delta: 0 });
    // The period is still recorded/cleared consistently, same as a paid period.
    expect(captureUpdate.value).toMatchObject({
      next_payday: '2026-08-28',
      pending_payday_hours: null,
      pending_payday_date: null,
    });
    expect(captureInsert.value).toHaveLength(1);
    expect(captureInsert.value[0].amount).toBe(0);
  });

  it('asks for hours on the OLDEST unconfirmed period, never inventing hours for cycles missed in between', async () => {
    // next_payday stuck 3 weekly cycles in the past; the app has not been
    // opened since, and no hours were ever confirmed for any of them.
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 7, 21)); // "now" — 3 cycles after the stale anchor

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({
        next_payday: '2026-07-31', // 3 weekly cycles stale (Jul 31 -> Aug 7 -> 14 -> 21)
        monthly_income: 1299.9,
        income_pay_type: 'hourly',
        hourly_rate: 15,
        average_weekly_hours: 20,
        hours_prompt_enabled: true,
        hours_prompt_lead_days: 1,
        pending_payday_hours: null,
        pending_payday_date: null,
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_frequency: 'weekly',
      }),
    );

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('hours_required');
    if (result.status === 'hours_required') {
      // Must request the OLDEST missed period first, not "now"'s nearest cycle.
      expect(result.paydayDate).toBe('2026-07-31');
    }
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('credits exactly ONE cycle when confirming hours for a stale (multi-cycle-missed) period, never multiplying', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 7, 21)); // 3 cycles after the stale anchor

    const captureUpdate = { value: null as any };
    const captureCredit = { value: null as any };
    const captureInsert = { value: null as any };
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    setupSuccessfulPayday({
      profile: {
        next_payday: '2026-07-31', // still stale — only THIS cycle's hours were confirmed
        monthly_income: 1299.9,
        income_pay_type: 'hourly',
        hourly_rate: 15,
        average_weekly_hours: 20,
        hours_prompt_enabled: true,
        hours_prompt_lead_days: 1,
        pending_payday_hours: 10,
        pending_payday_date: '2026-07-31',
        currency_symbol: '£',
        last_income_processed_at: null,
        pay_day: null,
        working_days_only: false,
        pay_frequency: 'weekly',
      },
      captureUpdate,
      captureCredit,
      captureInsert,
    });

    const result = await checkAndProcessPayday();

    expect(result.status).toBe('success');
    // Exactly one cycle's pay (15 × 10 = 150) — NOT 150 × 3 for the 3 stale cycles.
    if (result.status === 'success') expect(result.amount).toBe(150);
    expect(captureCredit.value).toEqual({ p_user_id: 'user-1', p_delta: 150 });
    expect(captureInsert.value).toHaveLength(1);
    // next_payday advances exactly one 7-day step from the stale anchor, so the
    // NEXT unconfirmed cycle is asked for individually rather than skipped.
    expect(captureUpdate.value.next_payday).toBe('2026-08-07');
  });

  it("the CAS claim predicate pins pending_payday_hours/date so a stale confirmation can't be credited or cleared", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 7, 21));

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    const eqCalls: any[] = [];
    const chain: any = {};
    chain.eq = jest.fn((...args: any[]) => { eqCalls.push(args); return chain; });
    chain.is = jest.fn(() => chain);
    chain.select = jest.fn(() => Promise.resolve({ data: [], error: null })); // lost race
    supabase.from
      .mockImplementationOnce(() =>
        makeProfileSelectChain({
          next_payday: '2026-08-21',
          monthly_income: 1299.9,
          income_pay_type: 'hourly',
          hourly_rate: 15,
          average_weekly_hours: 20,
          hours_prompt_enabled: true,
          hours_prompt_lead_days: 1,
          pending_payday_hours: 8,
          pending_payday_date: '2026-08-21',
          currency_symbol: '£',
          last_income_processed_at: null,
          pay_frequency: 'weekly',
        }),
      )
      .mockImplementationOnce(() => ({ update: jest.fn(() => chain) }));

    const result = await checkAndProcessPayday();

    // Another device changed/cleared the confirmed hours between our read and
    // our write — the predicate no longer matches, so we lose the race cleanly.
    expect(result.status).toBe('already_processed');
    expect(supabase.rpc).not.toHaveBeenCalled();
    expect(eqCalls).toContainEqual(['pending_payday_hours', 8]);
    expect(eqCalls).toContainEqual(['pending_payday_date', '2026-08-21']);
  });

  // ── Home dashboard refresh ──────────────────────────────────────────────

  it('tells the home dashboard to refetch only when the wallet was actually credited', async () => {
    const today = new Date(2025, 1, 15);
    jest.useFakeTimers();
    jest.setSystemTime(today);
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    const profile = {
      next_payday: today.toISOString(),
      monthly_income: 3000,
      currency_symbol: '£',
      last_income_processed_at: null,
      pay_day: 15,
      working_days_only: false,
    };
    const invalidated = jest.fn();
    const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, invalidated);
    try {
      // Lost the CAS race: nothing credited (two from() calls consumed).
      supabase.rpc.mockResolvedValue({ data: null, error: null });
      supabase.from
        .mockImplementationOnce(() => makeProfileSelectChain(profile))
        .mockImplementationOnce(() => makeClaimChain(null, { claimed: false }));
      expect((await checkAndProcessPayday()).status).toBe('already_processed');

      // Income row insert failed: credit reversed and claim released (four
      // from() calls consumed: select, claim, insert, release).
      supabase.from
        .mockImplementationOnce(() => makeProfileSelectChain(profile))
        .mockImplementationOnce(() => makeClaimChain(null))
        .mockImplementationOnce(() => ({ insert: jest.fn().mockResolvedValue({ error: { message: 'insert failed' } }) }))
        .mockImplementationOnce(() => makeProfileSelectChain(profile));
      expect((await checkAndProcessPayday()).status).toBe('error');
      expect(invalidated).not.toHaveBeenCalled();

      setupSuccessfulPayday({ profile });
      expect((await checkAndProcessPayday()).status).toBe('success');
      expect(invalidated).toHaveBeenCalledTimes(1);
      expect(invalidated).toHaveBeenCalledWith({ reason: 'payday' });
    } finally {
      sub.remove();
    }
  });
});

// ---------------------------------------------------------------------------
// submitHourlyHours — saving the confirmed hours for the current pay period.
//  1. from('profiles').select('next_payday, income_pay_type, hourly_rate, currency_symbol').eq().single()
//  2. from('profiles').update({pending_payday_hours, pending_payday_date}).eq('id').eq('next_payday').select('id')
//  3. (only if today >= payday) delegates straight to checkAndProcessPayday()
// ---------------------------------------------------------------------------

describe('submitHourlyHours', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  /**
   * `.update(payload).eq('id', …).eq('next_payday', …).select('id')` — TWO
   * chained `.eq()` calls before the terminal `.select()`, so the stub must
   * stay chainable across both, not just the first.
   */
  function makeSubmitChain(
    profile: any,
    { savedRows = [{ id: 'user-1' }] as any[] | null, saveError = null as any, captureUpdate = null as { value: any } | null } = {},
  ) {
    const updateChain: any = {};
    updateChain.eq = jest.fn(() => updateChain);
    updateChain.select = jest.fn(() => Promise.resolve({ data: savedRows, error: saveError }));
    return {
      select: jest.fn().mockReturnValue({
        eq: jest.fn().mockReturnValue({ single: jest.fn().mockResolvedValue({ data: profile, error: null }) }),
      }),
      update: jest.fn((data: any) => {
        if (captureUpdate) captureUpdate.value = data;
        return updateChain;
      }),
    };
  }

  it('saves pending hours BEFORE payday without touching the wallet (scenario F)', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 7, 20)); // one day before payday

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    const captureUpdate = { value: null as any };
    // `.from('profiles')` is called TWICE (select, then update) — a persistent
    // (non-once) implementation lets the same chain serve both calls.
    supabase.from.mockImplementation(() =>
      makeSubmitChain(
        { next_payday: '2026-08-21', income_pay_type: 'hourly', hourly_rate: 15, currency_symbol: '£' },
        { captureUpdate },
      ),
    );

    const result = await submitHourlyHours(8);

    expect(result.status).toBe('hours_saved');
    if (result.status === 'hours_saved') {
      expect(result.amount).toBe(120);
      expect(result.hours).toBe(8);
      expect(result.paydayDate).toBe('2026-08-21');
    }
    // Only the pending fields are written — no wallet RPC, no transaction insert.
    expect(captureUpdate.value).toEqual({ pending_payday_hours: 8, pending_payday_date: '2026-08-21' });
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('allows entering exactly 0 hours (scenario E)', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 7, 20));

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    const captureUpdate = { value: null as any };
    supabase.from.mockImplementation(() =>
      makeSubmitChain(
        { next_payday: '2026-08-21', income_pay_type: 'hourly', hourly_rate: 15, currency_symbol: '£' },
        { captureUpdate },
      ),
    );

    const result = await submitHourlyHours(0);

    expect(result.status).toBe('hours_saved');
    if (result.status === 'hours_saved') expect(result.amount).toBe(0);
    expect(captureUpdate.value.pending_payday_hours).toBe(0);
  });

  it('rejects hours outside the 0–744 range', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    const negative = await submitHourlyHours(-1);
    expect(negative.status).toBe('error');

    const tooMany = await submitHourlyHours(1000);
    expect(tooMany.status).toBe('error');

    // Neither attempt should have touched the database.
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('errors when hourly pay is not configured for this profile', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeSubmitChain({ next_payday: '2026-08-21', income_pay_type: 'fixed', hourly_rate: null, currency_symbol: '£' }),
    );

    const result = await submitHourlyHours(8);

    expect(result.status).toBe('error');
    if (result.status === 'error') expect(result.message).toMatch(/not configured/i);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('errors when the hourly rate is missing or invalid', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeSubmitChain({ next_payday: '2026-08-21', income_pay_type: 'hourly', hourly_rate: 0, currency_symbol: '£' }),
    );

    const result = await submitHourlyHours(8);

    expect(result.status).toBe('error');
  });

  it("surfaces an error when the pay period changed underneath the save (CAS 0 rows)", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 7, 20));
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementation(() =>
      makeSubmitChain(
        { next_payday: '2026-08-21', income_pay_type: 'hourly', hourly_rate: 15, currency_symbol: '£' },
        { savedRows: [] }, // another write already advanced next_payday
      ),
    );

    const result = await submitHourlyHours(8);

    expect(result.status).toBe('error');
    if (result.status === 'error') expect(result.message).toMatch(/pay period changed/i);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('confirming hours ON payday runs the normal claim immediately and credits once (scenario F, tail)', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 7, 21)); // payday itself

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    const captureCredit = { value: null as any };
    const captureInsert = { value: null as any };

    // Calls 1–2: submitHourlyHours' own select+update save (same chain serves
    // both, so it is queued twice).
    const saveChain = makeSubmitChain({
      next_payday: '2026-08-21',
      income_pay_type: 'hourly',
      hourly_rate: 15,
      currency_symbol: '£',
    });
    supabase.from
      .mockImplementationOnce(() => saveChain)
      .mockImplementationOnce(() => saveChain);

    // Calls 3–5: the delegated checkAndProcessPayday() run (profile select, CAS
    // claim, transaction insert).
    supabase.from
      .mockImplementationOnce(() =>
        makeProfileSelectChain({
          next_payday: '2026-08-21',
          monthly_income: 1299.9,
          income_pay_type: 'hourly',
          hourly_rate: 15,
          average_weekly_hours: 20,
          hours_prompt_enabled: true,
          hours_prompt_lead_days: 1,
          pending_payday_hours: 8, // the value submitHourlyHours just saved
          pending_payday_date: '2026-08-21',
          currency_symbol: '£',
          last_income_processed_at: null,
          pay_frequency: 'weekly',
        }),
      )
      .mockImplementationOnce(() => makeClaimChain(null, { claimed: true }))
      .mockImplementationOnce(() => ({
        insert: jest.fn().mockImplementation((rows: any) => {
          captureInsert.value = rows;
          return Promise.resolve({ error: null });
        }),
      }));
    supabase.rpc.mockImplementation((fn: string, args: any) => {
      if (fn === 'adjust_wallet_balance') captureCredit.value = args;
      return Promise.resolve({ data: null, error: null });
    });

    const result = await submitHourlyHours(8);

    expect(result.status).toBe('success');
    if (result.status === 'success') expect(result.amount).toBe(120);
    // Credited exactly once — the save call itself never touches the wallet,
    // only the delegated checkAndProcessPayday() claim does.
    expect(captureCredit.value).toEqual({ p_user_id: 'user-1', p_delta: 120 });
    expect(captureInsert.value).toHaveLength(1);
  });
});

// ---------------------------------------------------------------------------
// computeMissedPaydays — pure function, catch-up loop (mirrors catchUpBnpl)
// ---------------------------------------------------------------------------

describe('computeMissedPaydays', () => {
  it('returns [] when there are zero missed cycles (next_payday is in the future)', () => {
    const nextPayday = new Date(2025, 2, 15); // March 15, 2025
    const now = new Date(2025, 1, 1); // Feb 1, 2025 — before payday

    const { missed, finalNextPayday } = computeMissedPaydays(nextPayday, now, {
      payDay: 15,
      workingDaysOnly: false,
    });

    expect(missed).toEqual([]);
    expect(finalNextPayday.getTime()).toBe(new Date(2025, 2, 15).getTime());
  });

  it('counts once at the boundary where next_payday === today', () => {
    const today = new Date(2025, 1, 15); // Feb 15, 2025
    const nextPayday = new Date(2025, 1, 15); // same day

    const { missed, finalNextPayday } = computeMissedPaydays(nextPayday, today, {
      payDay: 15,
      workingDaysOnly: false,
    });

    expect(missed.length).toBe(1);
    expect(missed[0].getTime()).toBe(new Date(2025, 1, 15).getTime());
    // Advances to next month, ahead of "today"
    expect(finalNextPayday.getTime()).toBeGreaterThan(today.getTime());
    expect(finalNextPayday.getFullYear()).toBe(2025);
    expect(finalNextPayday.getMonth()).toBe(2); // March
    expect(finalNextPayday.getDate()).toBe(15);
  });

  it('catches up 3 missed cycles when the app was closed across 3 paydays (3 months)', () => {
    // next_payday stuck at Jan 15, but "now" is March 20 — Jan, Feb, Mar all missed
    // (Mar 15 <= Mar 20), and the loop stops before April since Apr 15 > Mar 20.
    const nextPayday = new Date(2025, 0, 15); // Jan 15, 2025
    const now = new Date(2025, 2, 20); // March 20, 2025

    const { missed, finalNextPayday } = computeMissedPaydays(nextPayday, now, {
      payDay: 15,
      workingDaysOnly: false,
    });

    expect(missed.length).toBe(3);
    expect(missed[0].getTime()).toBe(new Date(2025, 0, 15).getTime()); // Jan
    expect(missed[1].getTime()).toBe(new Date(2025, 1, 15).getTime()); // Feb
    expect(missed[2].getTime()).toBe(new Date(2025, 2, 15).getTime()); // Mar

    // Final next_payday (April 15) must be in the future relative to "now".
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    expect(finalNextPayday.getTime()).toBeGreaterThan(today.getTime());
    expect(finalNextPayday.getFullYear()).toBe(2025);
    expect(finalNextPayday.getMonth()).toBe(3); // April
    expect(finalNextPayday.getDate()).toBe(15);
  });

  it('the returned final next_payday is always in the future relative to now', () => {
    // April payday is also in the past relative to "now" (April 20), so the
    // loop must continue catching up through April and land on May 15.
    const nextPayday = new Date(2025, 0, 15); // Jan 15, 2025
    const now = new Date(2025, 3, 20); // April 20, 2025

    const { missed, finalNextPayday } = computeMissedPaydays(nextPayday, now, {
      payDay: 15,
      workingDaysOnly: false,
    });

    // Jan, Feb, Mar, Apr are all <= April 20 → 4 missed cycles
    expect(missed.length).toBe(4);
    expect(missed[3].getTime()).toBe(new Date(2025, 3, 15).getTime()); // Apr

    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    expect(finalNextPayday.getTime()).toBeGreaterThan(today.getTime());
    expect(finalNextPayday.getFullYear()).toBe(2025);
    expect(finalNextPayday.getMonth()).toBe(4); // May
    expect(finalNextPayday.getDate()).toBe(15);
  });

  it('is bounded by the runaway guard (max 12 iterations) for absurdly stale next_payday', () => {
    const nextPayday = new Date(2020, 0, 1); // Jan 1, 2020 — years stale
    const now = new Date(2025, 5, 1); // June 1, 2025

    const { missed, finalNextPayday } = computeMissedPaydays(nextPayday, now, {
      payDay: 1,
      workingDaysOnly: false,
    });

    expect(missed.length).toBe(12);
    // Even though bounded, it should still have advanced 12 months from Jan 2020.
    expect(finalNextPayday.getFullYear()).toBe(2021);
    expect(finalNextPayday.getMonth()).toBe(0); // Jan 2021
  });

  it('adjusts for working-days-only: a weekend payday is paid on the PRECEDING Friday', () => {
    // Jan 1, 2025 is a Wednesday. Feb 1, 2025 is a Saturday, so February's
    // payday is paid Fri 31 Jan (owner rule 2026-09-29: preceding working day,
    // never the following Monday) — still inside the catch-up window.
    const nextPayday = new Date(2025, 0, 1); // Jan 1, 2025 (Wednesday)
    const now = new Date(2025, 1, 10); // Feb 10, 2025

    const { missed, finalNextPayday } = computeMissedPaydays(nextPayday, now, {
      payDay: 1,
      workingDaysOnly: true,
    });

    expect(missed.length).toBe(2); // Jan 1 and February's payday (Fri Jan 31)
    expect(missed[0].getTime()).toBe(new Date(2025, 0, 1).getTime());
    expect(missed[1].getTime()).toBe(new Date(2025, 0, 31).getTime()); // Sat -> Fri

    // March 1, 2025 is also a Saturday -> Fri Feb 28, in the future.
    expect(finalNextPayday.getTime()).toBe(new Date(2025, 1, 28).getTime());
  });
});

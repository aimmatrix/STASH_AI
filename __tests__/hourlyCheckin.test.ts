/**
 * __tests__/hourlyCheckin.test.ts
 *
 * Unit tests for lib/hourlyCheckin.ts (payday check-in for hourly-paid
 * weekly/bi-weekly earners). Mocking harness copied from
 * __tests__/paydayTrigger.test.ts — same call-chain shape:
 *
 *  submitHourlyCheckin (success path):
 *   1. auth.getUser()
 *   2. from('profiles').select(HOURLY_COLS).eq('id').single()  → fetchPaydayProfile
 *   3. from('profiles').update({...}).eq('id').eq('next_payday')[.eq/.is last_income_processed_at].select('id') → CAS claim
 *   4. rpc('adjust_wallet_balance', {p_user_id, p_delta:+amount})
 *   5. from('transactions').insert({...})
 */

jest.mock('expo-calendar', () => ({
  requestCalendarPermissionsAsync: jest.fn(),
  getCalendarsAsync: jest.fn(),
  getEventsAsync: jest.fn(),
  EntityTypes: { EVENT: 'event' },
}));

jest.mock('../lib/notificationService', () => ({
  schedulePaydayCheckinNotification: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    rpc: jest.fn(),
    auth: { getUser: jest.fn() },
  },
}));

import {
  fetchPaydayProfile,
  getPendingHourlyCheckin,
  skipHourlyCheckin,
  submitHourlyCheckin,
  __internal,
  type PaydayProfileRow,
} from '../lib/hourlyCheckin';

const { supabase } = require('../lib/supabase') as {
  supabase: {
    from: jest.MockedFunction<any>;
    rpc: jest.MockedFunction<any>;
    auth: { getUser: jest.MockedFunction<any> };
  };
};

// fetchPaydayProfile caches "hourly columns missing" (42703) at module level —
// reset between tests so a fallback test can't poison later ones.
beforeEach(() => {
  __internal.resetSchemaCache();
});

// ---------------------------------------------------------------------------
// Mock builders (mirrors __tests__/paydayTrigger.test.ts)
// ---------------------------------------------------------------------------

/** Chain: .select().eq().single() → resolves to { data, error } */
function makeProfileSelectChain(data: any, error: any = null) {
  return {
    select: jest.fn().mockReturnValue({
      eq: jest.fn().mockReturnValue({
        single: jest.fn().mockResolvedValue({ data, error }),
      }),
    }),
  };
}

/** CAS-claim chain: .update(data).eq('id').eq('next_payday')[.is/.eq(...)].select('id') */
function makeClaimChain(
  captureRef: { value: any } | null = null,
  { claimed = true, error = null }: { claimed?: boolean; error?: any } = {},
) {
  const chain: any = {};
  chain.eq = jest.fn(() => chain);
  chain.is = jest.fn(() => chain);
  chain.select = jest.fn(() => Promise.resolve({ data: claimed ? [{ id: 'user-1' }] : [], error }));
  return {
    update: jest.fn((data: any) => {
      if (captureRef) captureRef.value = data;
      return chain;
    }),
  };
}

/** Release-claim chain: .update(data).eq('id') → resolves { error } (no .select). */
function makeReleaseChain(captureRef: { value: any } | null = null, error: any = null) {
  return {
    update: jest.fn((data: any) => {
      if (captureRef) captureRef.value = data;
      return { eq: jest.fn().mockResolvedValue({ error }) };
    }),
  };
}

/** transactions.insert(row) chain → resolves { error }. */
function makeTxInsertChain(captureRef: { value: any } | null = null, error: any = null) {
  return {
    insert: jest.fn((row: any) => {
      if (captureRef) captureRef.value = row;
      return Promise.resolve({ error });
    }),
  };
}

const baseProfile: PaydayProfileRow = {
  next_payday: '2026-07-24',
  monthly_income: null,
  income_amount: null,
  currency_symbol: '£',
  last_income_processed_at: null,
  pay_day: null,
  working_days_only: false,
  pay_frequency: 'weekly',
  pay_basis: 'hourly',
  hourly_rate: 12,
  typical_hours_per_week: 20,
};

// ---------------------------------------------------------------------------
// __internal.derivePending
// ---------------------------------------------------------------------------

describe('derivePending', () => {
  it("returns null for pay_basis 'fixed'", () => {
    const result = __internal.derivePending({ ...baseProfile, pay_basis: 'fixed', next_payday: '2026-07-20' }, new Date(2026, 6, 24));
    expect(result).toBeNull();
  });

  it('returns null for monthly frequency', () => {
    const result = __internal.derivePending(
      { ...baseProfile, pay_frequency: 'monthly', next_payday: '2026-07-20' },
      new Date(2026, 6, 24),
    );
    expect(result).toBeNull();
  });

  it('returns null when hourly_rate is 0', () => {
    const result = __internal.derivePending({ ...baseProfile, hourly_rate: 0, next_payday: '2026-07-20' }, new Date(2026, 6, 24));
    expect(result).toBeNull();
  });

  it('returns null when hourly_rate is null', () => {
    const result = __internal.derivePending({ ...baseProfile, hourly_rate: null, next_payday: '2026-07-20' }, new Date(2026, 6, 24));
    expect(result).toBeNull();
  });

  it('returns null when the anchor is in the future', () => {
    const now = new Date(2026, 6, 24); // Jul 24, 2026
    const result = __internal.derivePending({ ...baseProfile, next_payday: '2026-07-25' }, now);
    expect(result).toBeNull();
  });

  it('returns pending with missedCount 1 and newNextPayday = anchor+7d when anchor is today (weekly)', () => {
    const now = new Date(2026, 6, 24); // Fri Jul 24, 2026
    const result = __internal.derivePending({ ...baseProfile, next_payday: '2026-07-24' }, now);
    expect(result).not.toBeNull();
    expect(result!.missedCount).toBe(1);
    expect(result!.cadence).toBe('weekly');
    expect(result!.stepDays).toBe(7);
    expect(result!.paydayDate.getTime()).toBe(new Date(2026, 6, 24).getTime());
    expect(result!.newNextPayday.getTime()).toBe(new Date(2026, 6, 31).getTime());
  });

  it('anchor 21 days ago (weekly) -> missedCount 4, paydayDate = most recent due date, newNextPayday strictly after today', () => {
    const now = new Date(2026, 6, 24); // Jul 24, 2026
    const anchor = new Date(2026, 6, 3); // 21 days before Jul 24
    const anchorStr = `${anchor.getFullYear()}-${String(anchor.getMonth() + 1).padStart(2, '0')}-${String(anchor.getDate()).padStart(2, '0')}`;
    const result = __internal.derivePending({ ...baseProfile, next_payday: anchorStr }, now);
    expect(result).not.toBeNull();
    expect(result!.missedCount).toBe(4);
    // Most recent due date: anchor + 3*7 days = today.
    expect(result!.paydayDate.getTime()).toBe(now.getTime());
    expect(result!.newNextPayday.getTime()).toBeGreaterThan(now.getTime());
  });

  it('suppresses a payday already settled the same day (last_income_processed_at day-guard, review P1)', () => {
    // Scenario: user checked in for the Jul 24 payday (stamp Jul 24 10:00),
    // then a stale profile-tab save reverted next_payday back to Jul 24.
    // Without the guard a second check-in would double-credit the payday.
    const now = new Date(2026, 6, 24, 15, 0);
    const result = __internal.derivePending(
      { ...baseProfile, next_payday: '2026-07-24', last_income_processed_at: new Date(2026, 6, 24, 10, 0).toISOString() },
      now,
    );
    expect(result).toBeNull();
  });

  it('keeps suppressing a reverted anchor on later days until the NEXT payday arrives', () => {
    // Same revert scenario, viewed on Jul 26: the Jul 24 payday stays settled,
    // and there is no unpaid payday yet -> still null.
    const result = __internal.derivePending(
      { ...baseProfile, next_payday: '2026-07-24', last_income_processed_at: new Date(2026, 6, 24, 10, 0).toISOString() },
      new Date(2026, 6, 26),
    );
    expect(result).toBeNull();

    // On Jul 31 the next payday is genuinely due: only IT counts (missedCount
    // 1, not 2 — the settled Jul 24 cycle is filtered out).
    const next = __internal.derivePending(
      { ...baseProfile, next_payday: '2026-07-24', last_income_processed_at: new Date(2026, 6, 24, 10, 0).toISOString() },
      new Date(2026, 6, 31),
    );
    expect(next).not.toBeNull();
    expect(next!.missedCount).toBe(1);
    expect(next!.paydayDate.getTime()).toBe(new Date(2026, 6, 31).getTime());
    expect(next!.newNextPayday.getTime()).toBe(new Date(2026, 7, 7).getTime());
  });

  it('counts only paydays after the last-processed day when catching up', () => {
    // Anchor 21 days back (Jul 3), user last settled on Jul 10: Jul 3 + Jul 10
    // are filtered, Jul 17 + Jul 24 remain unpaid.
    const result = __internal.derivePending(
      { ...baseProfile, next_payday: '2026-07-03', last_income_processed_at: new Date(2026, 6, 10, 9, 0).toISOString() },
      new Date(2026, 6, 24),
    );
    expect(result).not.toBeNull();
    expect(result!.missedCount).toBe(2);
    expect(result!.paydayDate.getTime()).toBe(new Date(2026, 6, 24).getTime());
  });

  it('an OLD last_income_processed_at (previous cycle) does not suppress a due payday', () => {
    const result = __internal.derivePending(
      { ...baseProfile, next_payday: '2026-07-24', last_income_processed_at: new Date(2026, 6, 17, 8, 0).toISOString() },
      new Date(2026, 6, 24),
    );
    expect(result).not.toBeNull();
    expect(result!.missedCount).toBe(1);
  });

  it('biweekly cadence resolves stepDays 14', () => {
    const now = new Date(2026, 6, 24);
    const result = __internal.derivePending(
      { ...baseProfile, pay_frequency: 'bi_weekly', next_payday: '2026-07-24' },
      now,
    );
    expect(result).not.toBeNull();
    expect(result!.cadence).toBe('biweekly');
    expect(result!.stepDays).toBe(14);
    expect(result!.newNextPayday.getTime()).toBe(new Date(2026, 7, 7).getTime());
  });
});

// ---------------------------------------------------------------------------
// submitHourlyCheckin
// ---------------------------------------------------------------------------

describe('submitHourlyCheckin', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('credits hours × rate, advances the claim, and records an income transaction', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 24)); // Fri Jul 24, 2026 — payday

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    const captureClaim = { value: null as any };
    const captureCredit = { value: null as any };
    const captureInsert = { value: null as any };

    supabase.from
      .mockImplementationOnce(() =>
        makeProfileSelectChain({
          ...baseProfile,
          next_payday: '2026-07-24',
          hourly_rate: 11.44,
          last_income_processed_at: null,
        }),
      )
      .mockImplementationOnce(() => makeClaimChain(captureClaim, { claimed: true }))
      .mockImplementationOnce(() => makeTxInsertChain(captureInsert));

    supabase.rpc.mockImplementation((fn: string, args: any) => {
      if (fn === 'adjust_wallet_balance') captureCredit.value = args;
      return Promise.resolve({ data: null, error: null });
    });

    const result = await submitHourlyCheckin(12.5);

    expect(result.status).toBe('success');
    if (result.status === 'success') {
      expect(result.amount).toBe(143.0);
      expect(result.currencySymbol).toBe('£');
    }

    // Claim carries the CAS predicates + the new next_payday.
    expect(captureClaim.value.next_payday).toBe('2026-07-31');
    expect(supabase.from).toHaveBeenCalledTimes(3);

    // Atomic DELTA credit, never an absolute write.
    expect(captureCredit.value).toEqual({ p_user_id: 'user-1', p_delta: 143.0 });

    // Income transaction with the correct type/category/amount.
    expect(captureInsert.value.type).toBe('income');
    expect(captureInsert.value.category).toBe('Income');
    expect(captureInsert.value.amount).toBe(143.0);
  });

  it('credits the amount override instead of hours × rate, and marks the transaction adjusted', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 24)); // Fri Jul 24, 2026 — payday

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    const captureCredit = { value: null as any };
    const captureInsert = { value: null as any };

    supabase.from
      .mockImplementationOnce(() =>
        makeProfileSelectChain({
          ...baseProfile,
          next_payday: '2026-07-24',
          hourly_rate: 11.44,
          last_income_processed_at: null,
        }),
      )
      .mockImplementationOnce(() => makeClaimChain({ value: null }, { claimed: true }))
      .mockImplementationOnce(() => makeTxInsertChain(captureInsert));

    supabase.rpc.mockImplementation((fn: string, args: any) => {
      if (fn === 'adjust_wallet_balance') captureCredit.value = args;
      return Promise.resolve({ data: null, error: null });
    });

    // 12.5h × 11.44 = 143.00, but the payslip (tips) said 160.
    const result = await submitHourlyCheckin(12.5, 160);

    expect(result.status).toBe('success');
    if (result.status === 'success') {
      expect(result.amount).toBe(160);
      expect(result.hours).toBe(12.5);
    }
    expect(captureCredit.value).toEqual({ p_user_id: 'user-1', p_delta: 160 });
    expect(captureInsert.value.amount).toBe(160);
    expect(captureInsert.value.description).toContain('12.5h');
    expect(captureInsert.value.description).toContain('adjusted');
  });

  it.each([0, -5, NaN])("rejects an amount override of %p with no writes", async (override) => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 24));
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({ ...baseProfile, next_payday: '2026-07-24', hourly_rate: 11.44 }),
    );

    const result = await submitHourlyCheckin(10, override);

    expect(result.status).toBe('invalid_hours');
    expect(supabase.from).toHaveBeenCalledTimes(1); // profile select only
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('rejects an amount override above 2× the straight-time ceiling', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 24));
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({ ...baseProfile, next_payday: '2026-07-24', hourly_rate: 11.44 }),
    );

    // weekly, missedCount 1 -> 168h max -> 168 × 11.44 × 2 = 3843.84
    const result = await submitHourlyCheckin(10, 5000);

    expect(result.status).toBe('invalid_hours');
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it.each([0, -5])("returns 'invalid_hours' and makes no writes for hours=%p", async (hours) => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 24));
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({ ...baseProfile, next_payday: '2026-07-24' }),
    );

    const result = await submitHourlyCheckin(hours);

    expect(result.status).toBe('invalid_hours');
    expect(supabase.from).toHaveBeenCalledTimes(1); // profile select only
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("returns 'invalid_hours' when hours exceed the 24h × stepDays × missedCount ceiling", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 24));
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({ ...baseProfile, next_payday: '2026-07-24' }), // weekly, missedCount 1 -> max 168h
    );

    const result = await submitHourlyCheckin(200);

    expect(result.status).toBe('invalid_hours');
    if (result.status === 'invalid_hours') {
      expect(result.message).toMatch(/168/);
    }
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("returns 'already_processed' and does not credit when the CAS claim loses the race", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 24));
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from
      .mockImplementationOnce(() => makeProfileSelectChain({ ...baseProfile, next_payday: '2026-07-24' }))
      .mockImplementationOnce(() => makeClaimChain(null, { claimed: false }));

    const result = await submitHourlyCheckin(10);

    expect(result.status).toBe('already_processed');
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it("releases the claim and returns 'error' when the credit RPC fails", async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 24));
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    const captureRelease = { value: null as any };
    supabase.from
      .mockImplementationOnce(() => makeProfileSelectChain({ ...baseProfile, next_payday: '2026-07-24' }))
      .mockImplementationOnce(() => makeClaimChain(null, { claimed: true }))
      .mockImplementationOnce(() => makeReleaseChain(captureRelease));

    supabase.rpc.mockResolvedValue({ data: null, error: { message: 'rpc failed' } });

    const result = await submitHourlyCheckin(10);

    expect(result.status).toBe('error');
    // Released back to the prior bookkeeping values.
    expect(captureRelease.value).toEqual({
      last_income_processed_at: null,
      next_payday: '2026-07-24',
    });
  });

  it('reverses the credit with a negative delta and releases the claim when the transaction insert fails', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 24));
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    const captureRelease = { value: null as any };
    const rpcCalls: any[] = [];
    supabase.from
      .mockImplementationOnce(() => makeProfileSelectChain({ ...baseProfile, next_payday: '2026-07-24' }))
      .mockImplementationOnce(() => makeClaimChain(null, { claimed: true }))
      .mockImplementationOnce(() => makeTxInsertChain(null, { message: 'insert failed' }))
      .mockImplementationOnce(() => makeReleaseChain(captureRelease));

    supabase.rpc.mockImplementation((fn: string, args: any) => {
      rpcCalls.push(args);
      return Promise.resolve({ data: null, error: null });
    });

    const result = await submitHourlyCheckin(10);

    expect(result.status).toBe('error');
    expect(rpcCalls).toHaveLength(2);
    expect(rpcCalls[0].p_delta).toBeGreaterThan(0);
    expect(rpcCalls[1].p_delta).toBe(-rpcCalls[0].p_delta);
    expect(captureRelease.value.next_payday).toBe('2026-07-24');
  });
});

// ---------------------------------------------------------------------------
// skipHourlyCheckin
// ---------------------------------------------------------------------------

describe('skipHourlyCheckin', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('claims (advances the anchor) but credits nothing and inserts nothing', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 24));
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    const captureClaim = { value: null as any };
    supabase.from
      .mockImplementationOnce(() => makeProfileSelectChain({ ...baseProfile, next_payday: '2026-07-24' }))
      .mockImplementationOnce(() => makeClaimChain(captureClaim, { claimed: true }));

    const result = await skipHourlyCheckin();

    expect(result.status).toBe('skipped');
    expect(captureClaim.value.next_payday).toBe('2026-07-31');
    expect(supabase.from).toHaveBeenCalledTimes(2);
    expect(supabase.rpc).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// fetchPaydayProfile — pre-migration fallback
// ---------------------------------------------------------------------------

describe('fetchPaydayProfile', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("falls back to the legacy column select on 42703 and reports pay_basis 'fixed'", async () => {
    supabase.from
      .mockImplementationOnce(() => makeProfileSelectChain(null, { code: '42703', message: 'column "pay_basis" does not exist' }))
      .mockImplementationOnce(() =>
        makeProfileSelectChain({
          next_payday: '2026-07-24',
          monthly_income: 2000,
          income_amount: 500,
          currency_symbol: '£',
          last_income_processed_at: null,
          pay_day: null,
          working_days_only: false,
          pay_frequency: 'weekly',
        }),
      );

    const { profile, error } = await fetchPaydayProfile('user-1');

    expect(error).toBeNull();
    expect(profile).not.toBeNull();
    expect(profile!.pay_basis).toBe('fixed');
    expect(profile!.hourly_rate).toBeNull();
    expect(profile!.typical_hours_per_week).toBeNull();
    expect(supabase.from).toHaveBeenCalledTimes(2);
  });
});

// ---------------------------------------------------------------------------
// getPendingHourlyCheckin — display-only wrapper
// ---------------------------------------------------------------------------

describe('getPendingHourlyCheckin', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useRealTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns null when the user is not authenticated', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    const result = await getPendingHourlyCheckin();
    expect(result).toBeNull();
  });

  it('returns a pending check-in for an hourly user on payday', async () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 6, 24));
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    supabase.from.mockImplementationOnce(() =>
      makeProfileSelectChain({ ...baseProfile, next_payday: '2026-07-24' }),
    );

    const result = await getPendingHourlyCheckin();
    expect(result).not.toBeNull();
    expect(result!.hourlyRate).toBe(12);
  });
});

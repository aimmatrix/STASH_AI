/**
 * __tests__/paydayTriggerMarkerFallback.test.ts
 *
 * The income processor against a STATEFUL fake profiles table, in the three
 * database states the app meets around the last_credited_payday migration:
 *
 *   post  — the column exists and the client may read and write it
 *   pre   — the column does not exist yet (42703 on read and on write)
 *   half  — the marker is readable but its UPDATE grant is missing (42501)
 *
 * Pins (2026-09-29 final fix batch):
 *  1. a long-dormant user on the FALLBACK path (no marker) is credited for every
 *     missed cycle, not just the first 12 (the chained continuation pass filtered
 *     with the run-day proxy that the first pass had just moved to today);
 *  2. a half-applied migration must not make every open error: the claim retries
 *     once without the marker, and still credits exactly once;
 *  3. pay_day edited to a LATER day of the month already paid is not paid again.
 */

jest.mock('expo-calendar', () => ({
  requestCalendarPermissionsAsync: jest.fn(),
  getCalendarsAsync: jest.fn(),
  getEventsAsync: jest.fn(),
  EntityTypes: { EVENT: 'event' },
}));

jest.mock('../lib/supabase', () => ({
  supabase: { from: jest.fn(), rpc: jest.fn(), auth: { getUser: jest.fn() } },
}));

jest.mock('../lib/notificationService', () => ({
  schedulePaydayNotification: jest.fn().mockResolvedValue(undefined),
  schedulePaydayMidnightNotification: jest.fn().mockResolvedValue(undefined),
  scheduleHourlyHoursNotification: jest.fn().mockResolvedValue(undefined),
}));

import { checkAndProcessPayday, submitHourlyHours } from '../lib/paydayTrigger';
import { getPayCycle } from '../utils/payCycle';

const { supabase } = require('../lib/supabase') as {
  supabase: { from: jest.Mock; rpc: jest.Mock; auth: { getUser: jest.Mock } };
};

type DbState = 'post' | 'pre' | 'half';
const MARKER = 'last_credited_payday';

class FakeDb {
  profile: Record<string, any>;
  ledger: { created_at: string; amount: number }[] = [];
  wallet = 0;
  claimErrors = 0;
  rpcCalls = 0;
  rpcFailOnCall: ((n: number) => boolean) | null = null;
  constructor(profile: Record<string, any>, readonly state: DbState) {
    this.profile = { currency_symbol: '£', currency_code: 'GBP', income_pay_type: 'fixed', ...profile };
    if (state === 'post' || state === 'half') this.profile[MARKER] ??= null;
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockImplementation(async (_fn: string, args: { p_delta: number }) => {
      this.rpcCalls++;
      if (this.rpcFailOnCall?.(this.rpcCalls)) return { error: { message: 'rpc failed' } };
      this.wallet += args.p_delta;
      return { error: null };
    });
    supabase.from.mockImplementation((table: string) => {
      if (table === 'transactions') {
        return {
          insert: async (rows: any[]) => {
            for (const r of rows) this.ledger.push({ created_at: r.created_at, amount: r.amount });
            return { error: null };
          },
        };
      }
      return {
        select: (cols: string) => ({
          eq: () => ({
            single: async () => {
              if (this.state === 'pre' && String(cols).includes(MARKER)) {
                return { data: null, error: { code: '42703', message: `column profiles.${MARKER} does not exist` } };
              }
              const row = { ...this.profile };
              if (this.state === 'pre') delete row[MARKER];
              return { data: row, error: null };
            },
          }),
        }),
        update: (payload: Record<string, any>) => {
          const preds: [string, unknown][] = [];
          const chain: any = {
            eq: (c: string, v: unknown) => { preds.push([c, v]); return chain; },
            is: (c: string, v: unknown) => { preds.push([c, v]); return chain; },
            select: async () => {
              if (MARKER in payload && this.state !== 'post') {
                this.claimErrors++;
                return this.state === 'pre'
                  ? { data: null, error: { code: 'PGRST204', message: `Could not find the '${MARKER}' column of 'profiles' in the schema cache` } }
                  : { data: null, error: { code: '42501', message: 'permission denied for table profiles' } };
              }
              if (!preds.every(([c, v]) => c === 'id' || this.profile[c] === v)) return { data: [], error: null };
              Object.assign(this.profile, payload);
              return { data: [{ id: 'u1' }], error: null };
            },
            then: (res: (v: unknown) => void) => { Object.assign(this.profile, payload); res({ error: null }); },
          };
          return chain;
        },
      };
    });
  }
  /** Ledger days (local calendar) in credit order. */
  days(): string[] {
    return this.ledger.map((r) => {
      const d = new Date(r.created_at);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
  }
}

const at = (y: number, m: number, d: number, h = 9) => new Date(y, m - 1, d, h, 0, 0);
const setNow = (date: Date) => jest.setSystemTime(date);

beforeAll(() => {
  (global as any).__DEV__ = false;
});
beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({
    doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
      'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval',
      'setTimeout', 'clearTimeout'],
  });
});
afterEach(() => jest.useRealTimers());

const weekly = (next: string, extra: Record<string, unknown> = {}) => ({
  next_payday: next, last_income_processed_at: null, pay_day: Number(next.slice(8)), working_days_only: false,
  pay_frequency: 'weekly', monthly_income: 1733.2, income_amount: 400, ...extra,
});
const monthly = (next: string, payDay: number, extra: Record<string, unknown> = {}) => ({
  next_payday: next, last_income_processed_at: null, pay_day: payDay, working_days_only: false,
  pay_frequency: 'monthly', monthly_income: 2000, income_amount: 2000, ...extra,
});

describe('1 — dormant beyond 12 cycles on the fallback path (no marker)', () => {
  it.each<DbState>(['pre', 'half'])('weekly Friday, dormant 22 weeks: every owed Friday is credited once (%s)', async (state) => {
    const db = new FakeDb(weekly('2026-09-04'), state);
    setNow(at(2027, 1, 22)); // Fri 22 Jan 2027: 21 Fridays owed (4 Sep .. 22 Jan)
    const res = await checkAndProcessPayday();
    expect(res.status).toBe('success');
    expect(db.ledger).toHaveLength(21);
    expect(new Set(db.days()).size).toBe(21);
    expect(db.wallet).toBe(21 * 400);
    expect(db.profile.next_payday).toBe('2027-01-29');
    // nothing more is owed, and a second open the same day credits nothing
    expect((await checkAndProcessPayday()).status).toBe('already_processed');
    expect(db.ledger).toHaveLength(21);
  });

  it('monthly, dormant 15 months: 16 monthly credits, none dropped after the 12th', async () => {
    const db = new FakeDb(monthly('2026-09-15', 15), 'pre');
    setNow(at(2027, 12, 20)); // 15 Sep 2026 .. 15 Dec 2027 = 16 paydays
    await checkAndProcessPayday();
    expect(db.ledger).toHaveLength(16);
    expect(new Set(db.days()).size).toBe(16);
    expect(db.profile.next_payday).toBe('2028-01-15');
  });

  it.each<DbState>(['pre', 'half'])('a continuation pass that FAILS strands nothing: the next open credits the rest (%s)', async (state) => {
    const db = new FakeDb(weekly('2026-09-04'), state);
    db.rpcFailOnCall = (n) => n === 2; // the 2nd credit (the continuation pass) fails
    setNow(at(2027, 1, 22));
    await checkAndProcessPayday();
    expect(db.ledger).toHaveLength(12); // pass 1 (MAX_CATCH_UP_CYCLES) survived
    db.rpcFailOnCall = null;
    setNow(at(2027, 1, 23));
    await checkAndProcessPayday();
    setNow(at(2027, 1, 29));
    await checkAndProcessPayday();
    // every Friday 4 Sep .. 29 Jan exactly once
    expect(db.ledger).toHaveLength(22);
    expect(new Set(db.days()).size).toBe(22);
    expect(db.wallet).toBe(22 * 400);
  });

  it('a normal (non-dormant) fallback user is still held to the run-day proxy: no double credit', async () => {
    const db = new FakeDb(weekly('2026-10-02'), 'pre');
    setNow(at(2026, 10, 2));
    await checkAndProcessPayday();
    // an old screen rewinds next_payday onto the paid Friday
    db.profile.next_payday = '2026-10-02';
    setNow(at(2026, 10, 3));
    const res = await checkAndProcessPayday();
    expect(res.status).toBe('already_processed');
    expect(db.ledger).toHaveLength(1);
  });
});

describe('2 — half-applied migration (marker readable, not writable)', () => {
  it('credits once, retries the claim without the marker, and never errors on later opens', async () => {
    const db = new FakeDb(monthly('2026-10-25', 25), 'half');
    setNow(at(2026, 10, 25));
    const res = await checkAndProcessPayday();
    expect(res.status).toBe('success');
    expect(db.claimErrors).toBe(1); // the first claim (with the marker) was refused, once
    expect(db.ledger).toHaveLength(1);
    expect(db.wallet).toBe(2000);
    expect(db.profile.next_payday).toBe('2026-11-25');
    expect(db.profile[MARKER]).toBeNull();
    // the same day again: gated, no second credit
    expect((await checkAndProcessPayday()).status).toBe('already_processed');
    setNow(at(2026, 10, 26));
    expect((await checkAndProcessPayday()).status).toBe('not_payday');
    setNow(at(2026, 11, 25));
    expect((await checkAndProcessPayday()).status).toBe('success');
    expect(db.ledger).toHaveLength(2);
  });

  it('a stale-schema PGRST204 on the marker retries the same way', async () => {
    const db = new FakeDb(monthly('2026-10-25', 25), 'pre');
    // 'pre' reads without the marker (markerSupported false): PGRST204 can only
    // reach the claim when the read succeeded — force that shape.
    const realFrom = supabase.from.getMockImplementation()!;
    supabase.from.mockImplementation((table: string) => {
      const t: any = realFrom(table);
      if (table !== 'profiles') return t;
      return {
        ...t,
        select: () => ({ eq: () => ({ single: async () => ({ data: { ...db.profile, [MARKER]: null }, error: null }) }) }),
      };
    });
    setNow(at(2026, 10, 25));
    expect((await checkAndProcessPayday()).status).toBe('success');
    expect(db.claimErrors).toBe(1);
    expect(db.ledger).toHaveLength(1);
  });

  it('a dormant half-applied user still gets every cycle (retry + continuation passes)', async () => {
    const db = new FakeDb(weekly('2026-09-04'), 'half');
    setNow(at(2027, 1, 22));
    await checkAndProcessPayday();
    expect(db.ledger).toHaveLength(21);
    expect(new Set(db.days()).size).toBe(21);
  });
});

describe('3 — pay_day moved to a later day of the month already paid (marker path)', () => {
  it('25 -> 28 after the 25 Sep credit: 28 Sep is not paid again; the next credit is 28 Oct', async () => {
    const db = new FakeDb(monthly('2026-09-25', 25), 'post');
    setNow(at(2026, 9, 25));
    await checkAndProcessPayday();
    expect(db.days()).toEqual(['2026-09-25']);
    expect(db.profile[MARKER]).toBe('2026-09-25');
    // the user edits pay_day to 28 on the 26th; the income screen stores 28 Sep
    Object.assign(db.profile, { pay_day: 28, next_payday: '2026-09-28' });
    setNow(at(2026, 9, 26));
    expect((await checkAndProcessPayday()).status).toBe('already_processed');
    expect(db.profile.next_payday).toBe('2026-10-28');
    setNow(at(2026, 9, 28));
    expect((await checkAndProcessPayday()).status).toBe('not_payday');
    setNow(at(2026, 10, 28));
    expect((await checkAndProcessPayday()).status).toBe('success');
    expect(db.days()).toEqual(['2026-09-25', '2026-10-28']);
  });

  it('the same edit landing on the payday itself is also healed before anything is credited', async () => {
    const db = new FakeDb(monthly('2026-09-25', 25), 'post');
    setNow(at(2026, 9, 25));
    await checkAndProcessPayday();
    Object.assign(db.profile, { pay_day: 28, next_payday: '2026-09-28' });
    setNow(at(2026, 9, 28)); // the app was not opened between the edit and 28 Sep
    const res = await checkAndProcessPayday();
    expect(res.status).toBe('already_processed');
    expect(db.ledger).toHaveLength(1);
    expect(db.profile.next_payday).toBe('2026-10-28');
  });

  it('a genuine second payday inside one CALENDAR month (working-days shift across the boundary) is still paid', async () => {
    // pay_day 1 + working days: Thu 1 Oct paid on 1 Oct; Sun 1 Nov is paid on Fri 30 Oct.
    const db = new FakeDb(monthly('2026-10-01', 1, { working_days_only: true }), 'post');
    setNow(at(2026, 10, 1));
    await checkAndProcessPayday();
    expect(db.profile.next_payday).toBe('2026-10-30');
    expect(db.profile[MARKER]).toBe('2026-10-01');
    setNow(at(2026, 10, 29));
    expect((await checkAndProcessPayday()).status).toBe('not_payday');
    setNow(at(2026, 10, 30));
    expect((await checkAndProcessPayday()).status).toBe('success');
    expect(db.days()).toEqual(['2026-10-01', '2026-10-30']);
    expect(db.profile[MARKER]).toBe('2026-11-01');
    expect(db.profile.next_payday).toBe('2026-12-01');
  });

  it('without a marker (pre-migration) the skip is not attempted: behaviour is unchanged', async () => {
    const db = new FakeDb(monthly('2026-09-25', 25), 'pre');
    setNow(at(2026, 9, 25));
    await checkAndProcessPayday();
    Object.assign(db.profile, { pay_day: 28, next_payday: '2026-09-28' });
    setNow(at(2026, 9, 28));
    await checkAndProcessPayday();
    expect(db.days()).toEqual(['2026-09-25', '2026-09-28']);
  });
});

describe('hourly pay in the half-applied state', () => {
  it('submitting hours on payday claims (retrying without the marker) and credits once', async () => {
    const db = new FakeDb(
      monthly('2026-10-25', 25, { income_pay_type: 'hourly', hourly_rate: 20, average_weekly_hours: 20, hours_prompt_enabled: true }),
      'half',
    );
    setNow(at(2026, 10, 25));
    expect((await checkAndProcessPayday()).status).toBe('hours_required');
    const res = await submitHourlyHours(40);
    expect(res.status).toBe('success');
    expect(db.ledger).toHaveLength(1);
    expect(db.wallet).toBe(800);
    expect(db.claimErrors).toBe(1);
    expect(db.profile.next_payday).toBe('2026-11-25');
  });
});

describe('4 — pay_day 11 with next_payday 10 Oct (a day early): credited once, dashboard consistent', () => {
  it.each<[DbState, boolean]>([
    ['post', false], ['post', true], ['pre', false], ['pre', true], ['half', false],
  ])('%s, working days %s: one credit in October, a sane cycle on every day after it', async (state, wdo) => {
    const db = new FakeDb(monthly('2026-10-10', 11, { working_days_only: wdo }), state);
    const cycleLog: string[] = [];
    for (let day = 1; day <= 20; day++) {
      setNow(at(2026, 10, day));
      await checkAndProcessPayday();
      const c = getPayCycle(
        { ...db.profile, last_credited_payday: state === 'post' ? db.profile[MARKER] : null },
        new Date(2026, 9, day, 12),
      );
      const length = Math.round((c.nextPayday.getTime() - c.cycleStart.getTime()) / 86400000);
      // never a 1-day cycle (the whole-wallet headline), never a window that starts in the future
      expect(length).toBeGreaterThan(1);
      expect(c.cycleStart.getTime()).toBeLessThanOrEqual(new Date(2026, 9, day, 12).getTime());
      cycleLog.push(`${day}:${c.daysRemaining}`);
    }
    expect(db.ledger).toHaveLength(1);
    expect(['2026-10-09', '2026-10-10', '2026-10-11']).toContain(db.days()[0]);
    expect(db.profile.next_payday).toBe('2026-11-11');
    // the next credit is November's, once
    setNow(at(2026, 11, 11));
    await checkAndProcessPayday();
    expect(db.ledger).toHaveLength(2);
  });
});

describe('3b — weekly -> monthly in the month of the last weekly credit (the income screen clears the marker on a frequency change)', () => {
  it.each<DbState>(['post', 'pre', 'half'])('that month\'s first monthly salary IS credited, once (%s)', async (state) => {
    const db = new FakeDb(weekly('2027-01-15'), state);
    setNow(at(2027, 1, 15));
    await checkAndProcessPayday();
    setNow(at(2027, 1, 22));
    await checkAndProcessPayday();
    if (state === 'post') expect(db.profile[MARKER]).toBe('2027-01-22'); // a weekly anchor date, not a monthly payday
    // Save on Sat 23 Jan: monthly, pay day 29. handleUpdateIncome writes the new
    // frequency AND last_credited_payday = null in the same update (app/profile/income.tsx).
    Object.assign(db.profile, { pay_frequency: 'monthly', pay_day: 29, next_payday: '2027-01-29', working_days_only: false });
    if (state !== 'pre') db.profile[MARKER] = null;
    setNow(at(2027, 1, 29));
    await checkAndProcessPayday();
    expect(db.days()).toEqual(['2027-01-15', '2027-01-22', '2027-01-29']);
    expect(db.profile.next_payday).toBe('2027-02-28');
    // and never twice
    setNow(at(2027, 1, 30));
    await checkAndProcessPayday();
    expect(db.ledger).toHaveLength(3);
  });

  it('WITHOUT the clear (marker left as the weekly anchor) the marker month is skipped: why the screen must clear it', async () => {
    const db = new FakeDb(weekly('2027-01-22'), 'post');
    setNow(at(2027, 1, 22));
    await checkAndProcessPayday();
    Object.assign(db.profile, { pay_frequency: 'monthly', pay_day: 29, next_payday: '2027-01-29', working_days_only: false });
    setNow(at(2027, 1, 29));
    await checkAndProcessPayday();
    expect(db.days()).toEqual(['2027-01-22']);
  });
});

/**
 * __tests__/paydayCatchUpResult.test.ts
 *
 * A successful income run says WHICH payday it credited, so the app does not
 * announce a caught-up payday as landing today.
 *
 * Live, 1 Oct 2026 at 00:36: opening the app credited the missed 25 Sep payday
 * (the ledger row is correctly dated 25 Sep), and the app then showed "payday!"
 * and "landed today" for it, because it only knew the run happened today.
 *
 *   paidOn   the local day the LATEST credited payday was paid (YYYY-MM-DD)
 *   catchUp  true when that day is before today, or more than one payday was credited
 *   cycles   how many paydays this open credited, across every pass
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

import { CREDITED_MARKER_COLUMN, checkAndProcessPayday, submitHourlyHours } from '../lib/paydayTrigger';
import { CREDITED_MARKER_COLUMN as MARKER_FROM_HELPER } from '../lib/paydayMarker';

const { supabase } = require('../lib/supabase') as {
  supabase: { from: jest.Mock; rpc: jest.Mock; auth: { getUser: jest.Mock } };
};
const { schedulePaydayNotification } = require('../lib/notificationService') as {
  schedulePaydayNotification: jest.Mock;
};

const MARKER = 'last_credited_payday';
const MODE = 'income_mode';

interface FakeOptions {
  /** income_mode column does not exist (42703 names it, on any select that asks). */
  noModeColumn?: boolean;
  /** The first profiles read fails with an error that names no column. */
  transientFirstRead?: boolean;
}

/** A stateful profiles table that records every read and every write. */
class FakeDb {
  profile: Record<string, any>;
  ledger: { created_at: string; amount: number }[] = [];
  wallet = 0;
  selects: string[] = [];
  updates: Record<string, any>[] = [];
  rpcCalls = 0;
  private failedOnce = false;
  constructor(profile: Record<string, any>, private readonly options: FakeOptions = {}) {
    this.profile = {
      currency_symbol: '£', currency_code: 'GBP', income_pay_type: 'fixed', [MARKER]: null, ...profile,
    };
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockImplementation(async (_fn: string, args: { p_delta: number }) => {
      this.rpcCalls++;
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
              this.selects.push(String(cols));
              if (this.options.transientFirstRead && !this.failedOnce) {
                this.failedOnce = true;
                return { data: null, error: { code: '08006', message: 'network connection lost' } };
              }
              if (this.options.noModeColumn && String(cols).includes(MODE)) {
                return { data: null, error: { code: '42703', message: `column profiles.${MODE} does not exist` } };
              }
              const row = { ...this.profile };
              if (this.options.noModeColumn) delete row[MODE];
              return { data: row, error: null };
            },
          }),
        }),
        update: (payload: Record<string, any>) => {
          this.updates.push(payload);
          const preds: [string, unknown][] = [];
          const chain: any = {
            eq: (c: string, v: unknown) => { preds.push([c, v]); return chain; },
            is: (c: string, v: unknown) => { preds.push([c, v]); return chain; },
            select: async () => {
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
  days(): string[] {
    return this.ledger.map((r) => {
      const d = new Date(r.created_at);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    });
  }
}


const at = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min, 0);
const setNow = (date: Date) => jest.setSystemTime(date);

const monthly = (next: string, payDay: number, extra: Record<string, unknown> = {}) => ({
  next_payday: next, last_income_processed_at: null, pay_day: payDay, working_days_only: false,
  pay_frequency: 'monthly', monthly_income: 800, income_amount: 800, ...extra,
});
const weekly = (next: string, extra: Record<string, unknown> = {}) => ({
  next_payday: next, last_income_processed_at: null, pay_day: Number(next.slice(8)), working_days_only: false,
  pay_frequency: 'weekly', monthly_income: 1733.2, income_amount: 400, ...extra,
});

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

it('the income processor and the Audit tab read one marker column', () => {
  expect(CREDITED_MARKER_COLUMN).toBe(MARKER_FROM_HELPER);
  expect(CREDITED_MARKER_COLUMN).toBe('last_credited_payday');
});

describe('which payday was credited', () => {
  it("the owner's case: the missed 25 Sep payday, run at 00:36 on 1 Oct, is a catch-up paid on 25 Sep", async () => {
    const db = new FakeDb(monthly('2026-09-25', 25));
    setNow(at(2026, 10, 1, 0, 36));
    const res = await checkAndProcessPayday();
    expect(res).toEqual({
      status: 'success', amount: 800, currencySymbol: '£', paidOn: '2026-09-25', catchUp: true, cycles: 1,
    });
    // The ledger row and the marker already said 25 Sep; the result now agrees.
    expect(db.days()).toEqual(['2026-09-25']);
    expect(db.profile[MARKER]).toBe('2026-09-25');
    expect(db.profile.next_payday).toBe('2026-10-25');
  });

  it('a payday that is due today is not a catch-up', async () => {
    const db = new FakeDb(monthly('2026-09-25', 25));
    setNow(at(2026, 9, 25, 9));
    const res = await checkAndProcessPayday();
    expect(res).toMatchObject({ status: 'success', amount: 800, paidOn: '2026-09-25', catchUp: false, cycles: 1 });
    expect(db.days()).toEqual(['2026-09-25']);
  });

  it('a payday run just after midnight on its own day is still not a catch-up', async () => {
    const db = new FakeDb(monthly('2026-10-25', 25));
    setNow(at(2026, 10, 25, 0, 5)); // the UK clock-change day: 25 Oct
    const res = await checkAndProcessPayday();
    expect(res).toMatchObject({ status: 'success', paidOn: '2026-10-25', catchUp: false });
    expect(db.ledger).toHaveLength(1);
  });

  it('several missed paydays: catch-up, the LATEST paid day, and how many', async () => {
    const db = new FakeDb(monthly('2026-07-25', 25));
    setNow(at(2026, 10, 1, 9)); // 25 Jul, 25 Aug, 25 Sep are owed
    const res = await checkAndProcessPayday();
    expect(res).toMatchObject({ status: 'success', amount: 2400, paidOn: '2026-09-25', catchUp: true, cycles: 3 });
    expect(db.days()).toEqual(['2026-07-25', '2026-08-25', '2026-09-25']);
  });

  it('a long-dormant weekly user (chained passes) reports every cycle and the last Friday', async () => {
    const db = new FakeDb(weekly('2026-09-04'));
    setNow(at(2027, 1, 22)); // Fri 22 Jan 2027: 21 Fridays owed, 12 per pass
    const res = await checkAndProcessPayday();
    expect(res).toMatchObject({ status: 'success', amount: 21 * 400, paidOn: '2027-01-22', catchUp: true, cycles: 21 });
    expect(db.ledger).toHaveLength(21);
  });

  it('a working-days-only payday paid on Friday for a Saturday: due Friday = same day, opened Saturday = catch-up of Friday', async () => {
    // Sat 24 Oct 2026 is the nominal payday; it is paid on Fri 23 Oct.
    const friday = new FakeDb(monthly('2026-10-23', 24, { working_days_only: true }));
    setNow(at(2026, 10, 23, 9));
    expect(await checkAndProcessPayday()).toMatchObject({ status: 'success', paidOn: '2026-10-23', catchUp: false });
    expect(friday.days()).toEqual(['2026-10-23']);

    const saturday = new FakeDb(monthly('2026-10-23', 24, { working_days_only: true }));
    setNow(at(2026, 10, 24, 9));
    expect(await checkAndProcessPayday()).toMatchObject({ status: 'success', paidOn: '2026-10-23', catchUp: true });
    expect(saturday.days()).toEqual(['2026-10-23']);
  });

  it('an hourly payday confirmed late is a catch-up of its own payday, via submitHourlyHours too', async () => {
    const db = new FakeDb(monthly('2026-09-25', 25, {
      income_pay_type: 'hourly', hourly_rate: 12, monthly_income: 0, currency_symbol: '£',
      pending_payday_hours: null, pending_payday_date: null,
    }));
    setNow(at(2026, 10, 1, 9));
    const res = await submitHourlyHours(40);
    expect(res).toMatchObject({ status: 'success', amount: 480, paidOn: '2026-09-25', catchUp: true, cycles: 1 });
    expect(db.days()).toEqual(['2026-09-25']);
  });

  it('the one payday toast is told which payday it was (a catch-up must not say "landed")', async () => {
    new FakeDb(monthly('2026-09-25', 25));
    setNow(at(2026, 10, 1, 0, 36));
    await checkAndProcessPayday();
    expect(schedulePaydayNotification).toHaveBeenCalledTimes(1);
    expect(schedulePaydayNotification).toHaveBeenCalledWith(800, '£', { paidOn: '2026-09-25', catchUp: true, cycles: 1 });
  });

  it('a payday due today tells its toast it is not a catch-up', async () => {
    new FakeDb(monthly('2026-09-25', 25));
    setNow(at(2026, 9, 25, 9));
    await checkAndProcessPayday();
    expect(schedulePaydayNotification).toHaveBeenCalledTimes(1);
    expect(schedulePaydayNotification).toHaveBeenCalledWith(800, '£', { paidOn: '2026-09-25', catchUp: false, cycles: 1 });
  });

  it('a run that credits nothing carries no payday', async () => {
    new FakeDb(monthly('2026-10-25', 25));
    setNow(at(2026, 10, 1, 9));
    const res = await checkAndProcessPayday();
    expect(res).toEqual({ status: 'not_payday' });
    expect(schedulePaydayNotification).not.toHaveBeenCalled();
  });
});

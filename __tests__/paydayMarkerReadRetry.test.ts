/**
 * __tests__/paydayMarkerReadRetry.test.ts
 *
 * The credited-payday marker (profiles.last_credited_payday) is dropped from a
 * profile read ONLY when the error says the column is missing or unreadable
 * (42703 / PGRST204 naming it, or 42501). After a transient failure (a network
 * blip, a timeout) the retry asks for the FULL projection again.
 *
 * It used to fall back without the marker on ANY first error: the second read
 * then succeeded without it, the claim never wrote it, a genuine same-day payday
 * showed no Audit "landed" banner, and the credited-payday skip went stale.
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

import { checkAndProcessPayday, fetchStoredPaydayState, isMarkerWriteError } from '../lib/paydayTrigger';
import { creditedPaydayLandedToday, isMarkerColumnError } from '../lib/paydayMarker';

const { supabase } = require('../lib/supabase') as {
  supabase: { from: jest.Mock; rpc: jest.Mock; auth: { getUser: jest.Mock } };
};

const MARKER = 'last_credited_payday';

interface FakeOptions {
  /** Reads that fail before the first success, each with an error that names no column. */
  transientReads?: number;
  /** The error a read that asks for the marker fails with (omit = the column exists). */
  markerReadError?: { code: string; message: string };
}

/** A stateful profiles table that records every read and every write. */
class FakeDb {
  profile: Record<string, any>;
  ledger: { created_at: string; amount: number }[] = [];
  wallet = 0;
  selects: string[] = [];
  rpcCalls = 0;
  private failures = 0;
  constructor(profile: Record<string, any>, private readonly options: FakeOptions = {}) {
    this.profile = { currency_symbol: '£', currency_code: 'GBP', income_pay_type: 'fixed', income_mode: 'salary', [MARKER]: null, ...profile };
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
              const withMarker = String(cols).includes(MARKER);
              this.selects.push(String(cols));
              if (this.failures < (this.options.transientReads ?? 0)) {
                this.failures++;
                return { data: null, error: { code: '08006', message: 'network connection lost' } };
              }
              if (withMarker && this.options.markerReadError) return { data: null, error: this.options.markerReadError };
              const row = { ...this.profile };
              if (!withMarker) delete row[MARKER];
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
}

const at = (y: number, m: number, d: number, h = 9, min = 0) => new Date(y, m - 1, d, h, min, 0);

const MISSING = { code: '42703', message: `column profiles.${MARKER} does not exist` };
const STALE_SCHEMA = { code: 'PGRST204', message: `Could not find the '${MARKER}' column of 'profiles' in the schema cache` };
const NOT_GRANTED = { code: '42501', message: 'permission denied for table profiles' };

/** A monthly salary, payday 25 Sep, opened on payday. */
const account = (extra: Record<string, unknown> = {}) => ({
  next_payday: '2026-09-25', last_income_processed_at: null, pay_day: 25, working_days_only: false,
  pay_frequency: 'monthly', monthly_income: 800, income_amount: 800, ...extra,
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
  jest.setSystemTime(at(2026, 9, 25, 9));
});
afterEach(() => jest.useRealTimers());

describe('a transient first read retries the FULL projection', () => {
  it('both reads ask for the marker; the claim writes it; the Audit banner helper says "landed" that day', async () => {
    const db = new FakeDb(account(), { transientReads: 1 });
    const res = await checkAndProcessPayday();
    expect(res).toMatchObject({ status: 'success', amount: 800, paidOn: '2026-09-25', catchUp: false });
    expect(db.selects).toHaveLength(2);
    expect(db.selects.every((cols) => cols.includes(MARKER))).toBe(true);
    expect(db.selects[1]).toBe(db.selects[0]); // the very same projection
    expect(db.profile[MARKER]).toBe('2026-09-25'); // written by the claim
    expect(creditedPaydayLandedToday(db.profile, at(2026, 9, 25, 10))).toBe(true);
    expect(db.ledger).toHaveLength(1);
  });

  it('after the transient failure the credited-payday skip still works (a rewound date is not credited twice)', async () => {
    const db = new FakeDb(account(), { transientReads: 1 });
    await checkAndProcessPayday();
    db.profile.next_payday = '2026-09-25'; // an old screen rewinds it onto the paid payday
    jest.setSystemTime(at(2026, 9, 26, 9));
    const again = await checkAndProcessPayday();
    expect(again.status).toBe('already_processed');
    expect(db.ledger).toHaveLength(1);
  });

  it('a failure that persists returns the error and credits nothing', async () => {
    const db = new FakeDb(account(), { transientReads: 5 });
    const res = await checkAndProcessPayday();
    expect(res).toMatchObject({ status: 'error' });
    expect(db.rpcCalls).toBe(0);
    expect(db.ledger).toEqual([]);
    expect(db.selects).toHaveLength(2); // the first read and one transient retry, no more
    expect(db.selects.every((cols) => cols.includes(MARKER))).toBe(true);
  });

  it('a transient failure followed by a genuine missing marker still falls back after it', async () => {
    const db = new FakeDb(account(), { transientReads: 1, markerReadError: MISSING });
    const res = await checkAndProcessPayday();
    expect(res.status).toBe('success');
    expect(db.selects).toHaveLength(3);
    expect(db.selects[0]).toContain(MARKER);
    expect(db.selects[1]).toContain(MARKER);
    expect(db.selects[2]).not.toContain(MARKER);
  });

  it('an error that names some OTHER missing column is retried in full, never as a marker problem', async () => {
    const db = new FakeDb(account(), { transientReads: 5 });
    await checkAndProcessPayday();
    expect(db.selects.every((cols) => cols.includes(MARKER))).toBe(true);
  });
});

describe('a marker column that is really missing still falls back, as before', () => {
  it.each([
    ['missing (42703)', MISSING],
    ['stale schema cache (PGRST204)', STALE_SCHEMA],
    ['not granted (42501)', NOT_GRANTED],
  ])('%s: the second read drops only the marker, and the payday is credited on the last-run fallback', async (_label, error) => {
    const db = new FakeDb(account(), { markerReadError: error });
    const res = await checkAndProcessPayday();
    expect(res.status).toBe('success');
    expect(db.selects).toHaveLength(2);
    expect(db.selects[0]).toContain(MARKER);
    expect(db.selects[1]).not.toContain(MARKER);
    expect(db.selects[1]).toContain('income_mode'); // the gate is kept
    expect(db.profile[MARKER]).toBeNull(); // neither read nor written on the fallback
    expect(db.ledger).toHaveLength(1);
  });
});

describe('every other place that reads the marker follows the same rule', () => {
  it('the income screen snapshot (fetchStoredPaydayState): a transient failure retries the full projection', async () => {
    const db = new FakeDb(account({ [MARKER]: '2026-08-25' }), { transientReads: 1 });
    const fresh = await fetchStoredPaydayState('u1');
    expect(db.selects).toHaveLength(2);
    expect(db.selects.every((cols) => cols.includes(MARKER))).toBe(true);
    expect(fresh?.stored.lastCreditedPayday).toEqual(new Date(2026, 7, 25));
  });

  it.each([
    ['missing (42703)', MISSING],
    ['not granted (42501)', NOT_GRANTED],
  ])('the income screen snapshot: marker %s reads without it', async (_label, error) => {
    const db = new FakeDb(account({ [MARKER]: '2026-08-25' }), { markerReadError: error });
    const fresh = await fetchStoredPaydayState('u1');
    expect(db.selects).toHaveLength(2);
    expect(db.selects[1]).not.toContain(MARKER);
    expect(fresh?.stored.lastCreditedPayday).toBeNull();
    expect(fresh?.stored.payDay).toBe(25);
  });

  it('the income screen snapshot: a failure that persists is null (never a snapshot without the marker)', async () => {
    const db = new FakeDb(account({ [MARKER]: '2026-08-25' }), { transientReads: 5 });
    expect(await fetchStoredPaydayState('u1')).toBeNull();
    expect(db.selects.every((cols) => cols.includes(MARKER))).toBe(true);
  });

  it('the claim fallback and the read share one classification', () => {
    for (const error of [MISSING, STALE_SCHEMA, NOT_GRANTED]) {
      expect(isMarkerWriteError(error)).toBe(true);
      expect(isMarkerColumnError(error)).toBe(true);
    }
    for (const error of [{ code: '08006', message: 'network connection lost' }, { code: 'PGRST301', message: 'JWT expired' },
      { code: '42703', message: 'column profiles.pay_day does not exist' }, { code: undefined, message: undefined }, null, undefined]) {
      expect(isMarkerColumnError(error as any)).toBe(false);
    }
  });
});

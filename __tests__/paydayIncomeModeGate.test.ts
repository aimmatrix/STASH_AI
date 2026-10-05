/**
 * __tests__/paydayIncomeModeGate.test.ts
 *
 * The income processor must never credit a payday to an account whose income
 * mode has none ('none' = no regular income, 'irregular' = gigs and gifts).
 *
 * Live, 1 Oct 2026 00:36 BST: an account with income_mode 'none' but a stale
 * pay_frequency 'monthly' / pay_day 25 opened the app and was credited an £800
 * "Monthly Income - Payday" for the 25 Sep payday. The UI gate that should have
 * stopped it (BiometricVault waiting on useIncomeMode) raced the income-mode
 * read and saw the default 'unset' (which behaves as a salary). The server row
 * is the source of truth, so the processor itself checks it: before the heal
 * write, the hours prompt, the claim, the wallet credit and the ledger insert.
 *
 * Also pinned: the mode column is optional (a database without it still credits
 * as before), and a transient read failure must not drop the gate on the retry.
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

const { supabase } = require('../lib/supabase') as {
  supabase: { from: jest.Mock; rpc: jest.Mock; auth: { getUser: jest.Mock } };
};
const notifications = require('../lib/notificationService') as {
  schedulePaydayNotification: jest.Mock;
  schedulePaydayMidnightNotification: jest.Mock;
};

const MARKER = 'last_credited_payday';
const MODE = 'income_mode';

interface FakeOptions {
  /** income_mode column does not exist (42703 names it, on any select that asks). */
  noModeColumn?: boolean;
  /** The first profiles read fails with an error that names no column. */
  transientFirstRead?: boolean;
  /** After the first profiles read answers, the account's income_mode becomes this
   *  (setIncomeSources landing between the processor's read and its write). */
  switchModeAfterRead?: string | null;
}

/** A stateful profiles table that records every read and every write. */
class FakeDb {
  profile: Record<string, any>;
  ledger: { created_at: string; amount: number }[] = [];
  wallet = 0;
  selects: string[] = [];
  updates: Record<string, any>[] = [];
  /** Every profiles write with the compare-and-swap predicates it carried, and how many rows it hit. */
  writes: { payload: Record<string, any>; preds: [string, unknown][]; rows: number }[] = [];
  rpcCalls = 0;
  private failedOnce = false;
  private switched = false;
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
              if ('switchModeAfterRead' in this.options && !this.switched) {
                this.switched = true;
                this.profile[MODE] = this.options.switchModeAfterRead;
              }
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
              if (!preds.every(([c, v]) => c === 'id' || this.profile[c] === v)) {
                this.writes.push({ payload, preds: [...preds], rows: 0 });
                return { data: [], error: null };
              }
              Object.assign(this.profile, payload);
              this.writes.push({ payload, preds: [...preds], rows: 1 });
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

/** The owner's account: monthly, pay day 25, 25 Sep missed, opened at 00:36 on 1 Oct. */
const ownerAccount = (extra: Record<string, unknown> = {}) => ({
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
  jest.setSystemTime(at(2026, 10, 1, 0, 36));
});
afterEach(() => jest.useRealTimers());

describe('an income mode with no paydays is never credited one', () => {
  it.each(['none', 'irregular'])("income_mode '%s': nothing is written, credited or inserted", async (mode) => {
    const db = new FakeDb(ownerAccount({ [MODE]: mode }));
    const res = await checkAndProcessPayday();
    expect(res).toEqual({ status: 'not_payday' });
    expect(db.selects).toHaveLength(1); // one read, and it asked for the mode
    expect(db.selects[0]).toContain(MODE);
    expect(db.updates).toEqual([]);
    expect(db.rpcCalls).toBe(0);
    expect(db.ledger).toEqual([]);
    expect(db.wallet).toBe(0);
    expect(db.profile.next_payday).toBe('2026-09-25');
    expect(db.profile[MARKER]).toBeNull();
  });

  it("the stale-rewind heal write is gated too (mode 'none' with a marker already past the stored payday)", async () => {
    const db = new FakeDb(ownerAccount({
      [MODE]: 'none', [MARKER]: '2026-09-25', next_payday: '2026-09-25', last_income_processed_at: '2026-09-25T08:00:00.000Z',
    }));
    expect(await checkAndProcessPayday()).toEqual({ status: 'not_payday' });
    expect(db.updates).toEqual([]);
  });

  it.each(['salary', 'student', 'allowance', 'unset', null])(
    "income_mode %p keeps its payday: the missed 25 Sep is credited once",
    async (mode) => {
      const db = new FakeDb(ownerAccount({ [MODE]: mode }));
      const res = await checkAndProcessPayday();
      expect(res.status).toBe('success');
      expect(db.days()).toEqual(['2026-09-25']);
      expect(db.wallet).toBe(800);
    },
  );

  it('a hostile or unknown mode string behaves as a salary (never widens what is suppressed)', async () => {
    const db = new FakeDb(ownerAccount({ [MODE]: 'something-else' }));
    expect((await checkAndProcessPayday()).status).toBe('success');
    expect(db.ledger).toHaveLength(1);
  });
});

describe('the mode column is optional', () => {
  it('a database without income_mode still credits, and keeps the credited-payday marker', async () => {
    const db = new FakeDb(ownerAccount(), { noModeColumn: true });
    const res = await checkAndProcessPayday();
    expect(res.status).toBe('success');
    expect(db.selects).toHaveLength(2);
    expect(db.selects[0]).toContain(MODE);
    expect(db.selects[1]).not.toContain(MODE);
    expect(db.selects[1]).toContain(MARKER); // only the missing column was dropped
    expect(db.profile[MARKER]).toBe('2026-09-25');
    expect(db.ledger).toHaveLength(1);
  });
});

describe('a transient read failure does not drop the gate', () => {
  it("the retry still asks for income_mode, so a 'none' account is still not credited", async () => {
    const db = new FakeDb(ownerAccount({ [MODE]: 'none' }), { transientFirstRead: true });
    const res = await checkAndProcessPayday();
    expect(res).toEqual({ status: 'not_payday' });
    expect(db.selects).toHaveLength(2);
    expect(db.selects.every((cols) => cols.includes(MODE))).toBe(true);
    expect(db.updates).toEqual([]);
    expect(db.rpcCalls).toBe(0);
  });
});

describe('submitHourlyHours', () => {
  it("does not save pending hours or credit anything for income_mode 'none'", async () => {
    const db = new FakeDb(ownerAccount({
      [MODE]: 'none', income_pay_type: 'hourly', hourly_rate: 12, currency_symbol: '£',
    }));
    const res = await submitHourlyHours(40);
    expect(res.status).toBe('error');
    expect(db.updates).toEqual([]);
    expect(db.rpcCalls).toBe(0);
    expect(db.ledger).toEqual([]);
  });

  it('still saves the hours for a salaried-mode hourly worker', async () => {
    const db = new FakeDb(ownerAccount({
      [MODE]: 'unset', income_pay_type: 'hourly', hourly_rate: 12, next_payday: '2026-10-25',
    }));
    const res = await submitHourlyHours(40);
    expect(res.status).toBe('hours_saved');
    expect(db.updates[0]).toMatchObject({ pending_payday_hours: 40, pending_payday_date: '2026-10-25' });
  });

  it('a database without income_mode still saves the hours', async () => {
    const db = new FakeDb(ownerAccount({
      income_pay_type: 'hourly', hourly_rate: 12, next_payday: '2026-10-25',
    }), { noModeColumn: true });
    const res = await submitHourlyHours(40);
    expect(res.status).toBe('hours_saved');
    expect(db.updates).toHaveLength(1);
  });
});


describe('the mode is part of every write\'s compare-and-swap', () => {
  const noWork = (db: FakeDb) => {
    expect(db.rpcCalls).toBe(0);
    expect(db.ledger).toEqual([]);
    expect(db.wallet).toBe(0);
    expect(notifications.schedulePaydayNotification).not.toHaveBeenCalled();
    expect(notifications.schedulePaydayMidnightNotification).not.toHaveBeenCalled();
  };

  it.each(['none', 'irregular'])(
    "the claim carries the mode it read: the account switches to '%s' between the read and the claim, so it matches 0 rows and credits nothing",
    async (switchTo) => {
      const db = new FakeDb(ownerAccount({ [MODE]: 'salary' }), { switchModeAfterRead: switchTo });
      const res = await checkAndProcessPayday();
      expect(res).toEqual({ status: 'already_processed' });
      expect(db.writes).toHaveLength(1);
      expect(db.writes[0].preds).toContainEqual([MODE, 'salary']);
      expect(db.writes[0].rows).toBe(0);
      expect(db.profile.next_payday).toBe('2026-09-25'); // untouched
      expect(db.profile[MARKER]).toBeNull();
      noWork(db);
    },
  );

  it("an 'unset' account that switches to 'none' mid-run is not credited either", async () => {
    const db = new FakeDb(ownerAccount({ [MODE]: 'unset' }), { switchModeAfterRead: 'none' });
    expect(await checkAndProcessPayday()).toEqual({ status: 'already_processed' });
    noWork(db);
  });

  it('a null income_mode is guarded too (.is null), and a switch to none still misses', async () => {
    const db = new FakeDb(ownerAccount({ [MODE]: null }), { switchModeAfterRead: 'none' });
    expect(await checkAndProcessPayday()).toEqual({ status: 'already_processed' });
    expect(db.writes[0].preds).toContainEqual([MODE, null]);
    noWork(db);
  });

  it('with the mode unchanged the claim still wins and credits once', async () => {
    const db = new FakeDb(ownerAccount({ [MODE]: 'salary' }));
    const res = await checkAndProcessPayday();
    expect(res.status).toBe('success');
    expect(db.writes[0].preds).toContainEqual([MODE, 'salary']);
    expect(db.writes[0].rows).toBe(1);
    expect(db.ledger).toHaveLength(1);
    expect(notifications.schedulePaydayNotification).toHaveBeenCalledTimes(1);
  });

  it('the stale-rewind HEAL carries the mode: a switch to none leaves next_payday alone', async () => {
    const db = new FakeDb(ownerAccount({
      [MODE]: 'salary', [MARKER]: '2026-09-25', next_payday: '2026-09-25', last_income_processed_at: '2026-09-25T08:00:00.000Z',
    }), { switchModeAfterRead: 'none' });
    expect(await checkAndProcessPayday()).toEqual({ status: 'already_processed' });
    expect(db.writes).toHaveLength(1);
    expect(db.writes[0].preds).toContainEqual([MODE, 'salary']);
    expect(db.writes[0].rows).toBe(0);
    expect(db.profile.next_payday).toBe('2026-09-25');
    noWork(db);
  });

  it('the ROLL-FORWARD carries the mode: a switch to none rolls nothing and schedules nothing', async () => {
    // 24 Oct payday already paid by a run on 24 Oct; opened on 25 Oct with the date rewound onto it.
    const db = new FakeDb(ownerAccount({
      [MODE]: 'salary', next_payday: '2026-10-24', pay_day: 24, last_income_processed_at: '2026-10-24T12:00:00.000Z',
    }), { switchModeAfterRead: 'none' });
    jest.setSystemTime(at(2026, 10, 25, 9));
    expect(await checkAndProcessPayday()).toEqual({ status: 'already_processed' });
    expect(db.writes).toHaveLength(1);
    expect(db.writes[0].preds).toContainEqual([MODE, 'salary']);
    expect(db.writes[0].rows).toBe(0);
    expect(db.profile.next_payday).toBe('2026-10-24');
    noWork(db);
  });

  it('the roll-forward still rolls (and schedules the next payday) when the mode is unchanged', async () => {
    const db = new FakeDb(ownerAccount({
      [MODE]: 'salary', next_payday: '2026-10-24', pay_day: 24, last_income_processed_at: '2026-10-24T12:00:00.000Z',
    }));
    jest.setSystemTime(at(2026, 10, 25, 9));
    expect(await checkAndProcessPayday()).toEqual({ status: 'already_processed' });
    expect(db.writes[0].rows).toBe(1);
    expect(db.profile.next_payday).toBe('2026-11-24');
    expect(notifications.schedulePaydayMidnightNotification).toHaveBeenCalledTimes(1);
    expect(db.rpcCalls).toBe(0);
  });

  it('a database without income_mode has no mode filter (and still credits)', async () => {
    const db = new FakeDb(ownerAccount(), { noModeColumn: true });
    expect((await checkAndProcessPayday()).status).toBe('success');
    expect(db.writes[0].preds.map(([c]) => c)).not.toContain(MODE);
  });

  it('a row that carries no income_mode key adds no filter either', async () => {
    const db = new FakeDb(ownerAccount());
    expect((await checkAndProcessPayday()).status).toBe('success');
    expect(db.writes[0].preds.map(([c]) => c)).not.toContain(MODE);
  });
});

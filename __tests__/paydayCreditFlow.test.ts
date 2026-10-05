/**
 * __tests__/paydayCreditFlow.test.ts
 *
 * END-TO-END payday crediting against a STATEFUL fake profiles/transactions
 * store (audit 2026-09-29 stress sim). Every scenario runs the real
 * checkAndProcessPayday day by day, and the real writer helpers the income
 * screen uses, then asserts the oracle: EXACTLY ONE credit per payday.
 *
 *  P0-1  holiday-shifted stored next_payday (Thu 31 Dec, Fri 1 Jan a bank
 *        holiday; the May 2027 bank holidays) credited two salaries.
 *  P0-2  saving the income screen on payday AFTER the credit re-stored
 *        next_payday = today; the next day's open credited it again (live).
 *  P1-2  working_days_only toggled around a weekend payday.
 *  B4    a legacy forward-Monday row pays on the new Friday.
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

import { checkAndProcessPayday } from '../lib/paydayTrigger';
import { calculateNextPayday, toDateString } from '../utils/paydayLogic';
import {
    lastRunForPaydaySave,
    paydayForMonth,
    parseLastRunDay,
    parseStoredDate,
    resolveAnchorForSave,
    resolveNextPaydayForSave,
} from '../utils/payCycle';

const { supabase } = require('../lib/supabase') as {
    supabase: { from: jest.Mock; rpc: jest.Mock; auth: { getUser: jest.Mock } };
};

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const iso = (x: Date) => toDateString(x);
const addDays = (x: Date, n: number) => new Date(x.getFullYear(), x.getMonth(), x.getDate() + n);

interface ProfileState {
    next_payday: string;
    last_income_processed_at: string | null;
    pay_day: number;
    working_days_only: boolean;
    pay_frequency: string;
    monthly_income: number;
    income_amount: number;
}

/** Wires supabase to an in-memory profile + ledger and returns handles. */
function installFakeDb(profile: ProfileState) {
    const ledger: { created_at: string; amount: number }[] = [];
    let wallet = 0;

    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    supabase.rpc.mockImplementation(async (_fn: string, args: { p_delta: number }) => {
        wallet += args.p_delta;
        return { error: null };
    });
    supabase.from.mockImplementation((table: string) => {
        if (table === 'transactions') {
            return {
                insert: async (rows: { created_at: string; amount: number }[]) => {
                    ledger.push(...rows.map((r) => ({ created_at: r.created_at, amount: r.amount })));
                    return { error: null };
                },
            };
        }
        // profiles
        return {
            select: () => ({ eq: () => ({ single: async () => ({ data: { ...profile, currency_symbol: '£', currency_code: 'GBP' }, error: null }) }) }),
            update: (payload: Partial<ProfileState>) => {
                const predicates: [string, unknown][] = [];
                const chain: any = {
                    eq: (col: string, val: unknown) => { predicates.push([col, val]); return chain; },
                    is: (col: string, val: unknown) => { predicates.push([col, val]); return chain; },
                    select: async () => {
                        const ok = predicates.every(([col, val]) => col === 'id' || (profile as any)[col] === val);
                        if (!ok) return { data: [], error: null };
                        Object.assign(profile, payload);
                        return { data: [{ id: 'u1' }], error: null };
                    },
                    // Awaited without .select (the rollback path) applies unconditionally.
                    then: (resolve: (v: unknown) => void) => { Object.assign(profile, payload); resolve({ error: null }); },
                };
                return chain;
            },
        };
    });
    return { ledger, wallet: () => wallet };
}

/** What the income screen writes on Save (monthly): the resolver under test. */
function saveIncomeScreen(profile: ProfileState, today: Date, opts: { writer: 'new' | 'old'; workingDaysOnly?: boolean; payDay?: number }) {
    const wdo = opts.workingDaysOnly ?? profile.working_days_only;
    const payDay = opts.payDay ?? profile.pay_day;
    const next = opts.writer === 'old'
        // The pre-fix writer: first payday >= today, ignoring what was credited.
        ? calculateNextPayday(payDay, wdo, [], today)
        : resolveNextPaydayForSave({
            payDay,
            workingDaysOnly: wdo,
            today,
            stored: {
                nextPayday: parseStoredDate(profile.next_payday),
                payDay: profile.pay_day,
                lastProcessedDate: parseLastRunDay(profile.last_income_processed_at),
            },
        });
    profile.next_payday = iso(next);
    profile.pay_day = payDay;
    profile.working_days_only = wdo;
}

async function runDay(day: Date) {
    jest.setSystemTime(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0, 0));
    return checkAndProcessPayday();
}

const creditedDays = (ledger: { created_at: string }[]) => ledger.map((r) => iso(new Date(r.created_at))).sort();

function baseProfile(overrides: Partial<ProfileState>): ProfileState {
    return {
        next_payday: '2026-10-01',
        last_income_processed_at: null,
        pay_day: 1,
        working_days_only: false,
        pay_frequency: 'monthly',
        monthly_income: 2000,
        income_amount: 2000,
        ...overrides,
    };
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
});
afterEach(() => {
    jest.useRealTimers();
});

/** Expected credited days: one per nominal month payday inside [from, to]. */
function expectedPaydays(payDay: number, wdo: boolean, from: Date, to: Date): string[] {
    const out: string[] = [];
    for (let i = -1; i < 8; i++) {
        const m = new Date(from.getFullYear(), from.getMonth() + i, 1);
        const p = paydayForMonth(m.getFullYear(), m.getMonth(), payDay, wdo);
        if (p >= from && p <= to) out.push(iso(p));
    }
    return out.sort();
}

describe('P0-2: saving the income screen on payday AFTER the credit (all pay_days)', () => {
    // The pre-fix writer re-stored "first payday >= today" = today after the
    // credit; the next open credited it again. Both the OLD writer (already
    // corrupted rows / stale screens) and the NEW one must credit exactly once.
    it.each(['old', 'new'] as const)('%s writer: exactly one credit per payday, pay_day 1..31 x working days on/off', async (writer) => {
        for (let payDay = 1; payDay <= 31; payDay++) {
            for (const wdo of [true, false]) {
                const first = paydayForMonth(2026, 9, payDay, wdo);
                const profile = baseProfile({ pay_day: payDay, working_days_only: wdo, next_payday: iso(first) });
                const db = installFakeDb(profile);
                const end = addDays(first, 75);
                for (let day = first; day <= end; day = addDays(day, 1)) {
                    await runDay(day);
                    // The user opens Settings > Income and taps Save EVERY day.
                    saveIncomeScreen(profile, day, { writer });
                }
                expect({ payDay, wdo, credited: creditedDays(db.ledger) })
                    .toEqual({ payDay, wdo, credited: expectedPaydays(payDay, wdo, first, end) });
            }
        }
    });

    it('the reported repro: credit on payday, save the screen, next day credits nothing', async () => {
        const profile = baseProfile({ pay_day: 15, next_payday: '2026-10-15' });
        const db = installFakeDb(profile);
        expect((await runDay(d(2026, 10, 15))).status).toBe('success');
        saveIncomeScreen(profile, d(2026, 10, 15), { writer: 'old' });
        expect(profile.next_payday).toBe('2026-10-15'); // the old writer re-stored today
        const nextDay = await runDay(d(2026, 10, 16));
        expect(nextDay.status).toBe('already_processed');
        expect(db.ledger).toHaveLength(1);
        expect(profile.next_payday).toBe('2026-11-15'); // rolled forward, not re-credited
        expect(db.wallet()).toBe(2000);
    });

    it('new writer stores next month directly when the payday is already credited', () => {
        const stored = { nextPayday: d(2026, 10, 15), payDay: 15, lastProcessedDate: d(2026, 10, 15) };
        expect(iso(resolveNextPaydayForSave({ payDay: 15, workingDaysOnly: false, today: d(2026, 10, 15), stored }))).toBe('2026-11-15');
    });

    it('a NEW user (no last run) saving on payday keeps today as the payday to credit', () => {
        expect(iso(resolveNextPaydayForSave({ payDay: 15, workingDaysOnly: false, today: d(2026, 10, 15), stored: null }))).toBe('2026-10-15');
    });

    it('weekly: saved anchor stays today until credited, then steps a week', async () => {
        const profile = baseProfile({ pay_frequency: 'weekly', next_payday: '2026-10-02', pay_day: 2, income_amount: 100 });
        const db = installFakeDb(profile);
        expect((await runDay(d(2026, 10, 2))).status).toBe('success');
        // A stale screen (loaded before the credit) writes its old anchor back.
        profile.next_payday = '2026-10-02';
        expect((await runDay(d(2026, 10, 3))).status).toBe('already_processed');
        expect(db.ledger).toHaveLength(1);
        expect(profile.next_payday).toBe('2026-10-09');
        // The screen's own resolver:
        expect(iso(resolveAnchorForSave(d(2026, 10, 2), 7, d(2026, 10, 2), d(2026, 10, 2)))).toBe('2026-10-09');
        expect(iso(resolveAnchorForSave(d(2026, 10, 2), 7, d(2026, 10, 2), null))).toBe('2026-10-02');
    });
});

describe('P0-1: holiday-shifted stored next_payday (legacy rows / device holidays)', () => {
    it('pay_day 1, wdo, stored Thu 31 Dec 2026 (Fri 1 Jan holiday): one credit, not 31 Dec AND 1 Jan', async () => {
        const profile = baseProfile({ pay_day: 1, working_days_only: true, next_payday: '2026-12-31' });
        const db = installFakeDb(profile);
        for (let day = d(2026, 12, 28); day <= d(2027, 2, 5); day = addDays(day, 1)) await runDay(day);
        // 31 Dec (the stored day), then Feb's payday. January is NOT paid twice.
        expect(creditedDays(db.ledger)).toEqual(['2026-12-31', '2027-02-01']);
    });

    it.each([
        ['pay_day 3, stored Fri 30 Apr 2027 (Mon 3 May bank holiday)', 3, '2027-04-30', ['2027-04-30', '2027-06-03', '2027-07-02']],
        ['pay_day 31, stored Fri 28 May 2027 (Mon 31 May bank holiday)', 31, '2027-05-28', ['2027-05-28', '2027-06-30']],
    ])('%s: one credit for May', async (_label, payDay, stored, expected) => {
        const profile = baseProfile({ pay_day: payDay, working_days_only: true, next_payday: stored });
        const db = installFakeDb(profile);
        for (let day = d(2027, 4, 26); day <= d(2027, 7, 5); day = addDays(day, 1)) await runDay(day);
        expect(creditedDays(db.ledger)).toEqual(expected);
    });

    it('the income screen no longer stores a holiday-shifted date (weekends only)', () => {
        // 10 Dec 2026, pay_day 1, wdo, Fri 1 Jan 2027 a bank holiday: stored 1 Jan.
        const next = resolveNextPaydayForSave({ payDay: 1, workingDaysOnly: true, today: d(2026, 12, 10), stored: null });
        expect(iso(next)).toBe('2027-01-01');
        expect(iso(calculateNextPayday(1, true, [], d(2026, 12, 10)))).toBe('2027-01-01');
        // The device-holiday form is display-only and DOES differ — proving why callers must not store it.
        expect(iso(calculateNextPayday(1, true, [d(2027, 1, 1)], d(2026, 12, 10)))).toBe('2026-12-31');
    });
});

describe('P1-2: working_days_only toggled around a weekend payday', () => {
    // pay_day 1: 1 Nov 2026 is a Sunday. wdo ON pays Fri 30 Oct, OFF pays Sun 1 Nov.
    it('ON -> OFF after the Friday credit does NOT credit Sunday 1 Nov again', async () => {
        const profile = baseProfile({ pay_day: 1, working_days_only: true, next_payday: '2026-10-30', last_income_processed_at: null });
        const db = installFakeDb(profile);
        expect((await runDay(d(2026, 10, 30))).status).toBe('success'); // Friday credit
        expect(profile.next_payday).toBe('2026-12-01');
        // Saturday: user switches working days OFF and saves.
        saveIncomeScreen(profile, d(2026, 10, 31), { writer: 'new', workingDaysOnly: false });
        expect(profile.next_payday).toBe('2026-12-01');
        for (let day = d(2026, 10, 31); day <= d(2026, 12, 3); day = addDays(day, 1)) await runDay(day);
        expect(creditedDays(db.ledger)).toEqual(['2026-10-30', '2026-12-01']);
    });

    it('the OLD writer on the same ON -> OFF toggle re-stores Sun 1 Nov, but the credited-payday marker stops the second credit', async () => {
        const profile = baseProfile({ pay_day: 1, working_days_only: true, next_payday: '2026-10-30' });
        const db = installFakeDb(profile);
        await runDay(d(2026, 10, 30));
        expect((profile as any).last_credited_payday).toBe('2026-11-01'); // NOMINAL date of the payday paid on Fri 30 Oct
        saveIncomeScreen(profile, d(2026, 10, 31), { writer: 'old', workingDaysOnly: false });
        expect(profile.next_payday).toBe('2026-11-01'); // the old writer still re-stores the credited payday...
        for (let day = d(2026, 10, 31); day <= d(2026, 11, 2); day = addDays(day, 1)) await runDay(day);
        // ...but Nov is credited exactly once, and next_payday healed forward.
        expect(creditedDays(db.ledger)).toEqual(['2026-10-30']);
        expect(profile.next_payday).toBe('2026-12-01');
    });

    it('ON -> OFF the same Friday, saved before the credit ran: still exactly one November credit', async () => {
        const profile = baseProfile({ pay_day: 1, working_days_only: true, next_payday: '2026-10-30' });
        const db = installFakeDb(profile);
        saveIncomeScreen(profile, d(2026, 10, 30), { writer: 'new', workingDaysOnly: false });
        for (let day = d(2026, 10, 30); day <= d(2026, 12, 3); day = addDays(day, 1)) await runDay(day);
        expect(creditedDays(db.ledger).filter((x) => x.startsWith('2026-1'))).toHaveLength(2); // Nov's + Dec's, once each
    });

    it('OFF -> ON on Saturday 31 Oct, after the new Friday passed: November is NOT lost', async () => {
        const profile = baseProfile({ pay_day: 1, working_days_only: false, next_payday: '2026-11-01', last_income_processed_at: d(2026, 10, 1).toISOString() });
        const db = installFakeDb(profile);
        saveIncomeScreen(profile, d(2026, 10, 31), { writer: 'new', workingDaysOnly: true });
        // The month is kept, on its (now past) Friday — the processor credits it once.
        expect(profile.next_payday).toBe('2026-10-30');
        for (let day = d(2026, 10, 31); day <= d(2026, 12, 3); day = addDays(day, 1)) await runDay(day);
        expect(creditedDays(db.ledger)).toEqual(['2026-10-30', '2026-12-01']);
    });

    it('the OLD writer on the same OFF -> ON toggle loses November (documents the bug)', () => {
        expect(iso(calculateNextPayday(1, true, [], d(2026, 10, 31)))).toBe('2026-12-01');
    });

    it('OFF -> ON before the Friday: unchanged and credited once on Friday', async () => {
        const profile = baseProfile({ pay_day: 1, working_days_only: false, next_payday: '2026-11-01', last_income_processed_at: d(2026, 10, 1).toISOString() });
        const db = installFakeDb(profile);
        saveIncomeScreen(profile, d(2026, 10, 28), { writer: 'new', workingDaysOnly: true });
        expect(profile.next_payday).toBe('2026-10-30');
        for (let day = d(2026, 10, 28); day <= d(2026, 12, 3); day = addDays(day, 1)) await runDay(day);
        expect(creditedDays(db.ledger)).toEqual(['2026-10-30', '2026-12-01']);
    });
});

describe('catch-up must still credit every genuinely missed payday', () => {
    it('closed for weeks, opens on Fri 30 Oct (wdo off, pay_day 1): 1 Oct now, 1 Nov on Sunday — the last-run date is NOT a credited-payday date', async () => {
        const profile = baseProfile({ pay_day: 1, working_days_only: false, next_payday: '2026-10-01', last_income_processed_at: d(2026, 9, 1).toISOString() });
        const db = installFakeDb(profile);
        expect((await runDay(d(2026, 10, 30))).status).toBe('success');
        expect(profile.next_payday).toBe('2026-11-01');
        await runDay(d(2026, 10, 31));
        expect((await runDay(d(2026, 11, 1))).status).toBe('success');
        expect(creditedDays(db.ledger)).toEqual(['2026-10-01', '2026-11-01']);
    });

    it('several missed months in one run are all credited, dated on their own paydays', async () => {
        const profile = baseProfile({ pay_day: 1, working_days_only: true, next_payday: '2026-08-03', last_income_processed_at: d(2026, 7, 1).toISOString() });
        // 1 Aug is a Saturday -> Fri 31 Jul; stored is a legacy Monday 3 Aug.
        const db = installFakeDb(profile);
        expect((await runDay(d(2026, 11, 2))).status).toBe('success');
        expect(creditedDays(db.ledger)).toEqual(['2026-07-31', '2026-09-01', '2026-10-01', '2026-10-30']);
    });
});

describe('B4: legacy forward-Monday next_payday pays on the new Friday', () => {
    it('pay_day 31, wdo, stored Mon 2 Nov: credited on Fri 30 Oct, nothing more on 2 Nov, next is 30 Nov', async () => {
        const profile = baseProfile({ pay_day: 31, working_days_only: true, next_payday: '2026-11-02', last_income_processed_at: d(2026, 9, 30).toISOString() });
        const db = installFakeDb(profile);
        expect((await runDay(d(2026, 10, 29))).status).toBe('not_payday');
        expect((await runDay(d(2026, 10, 30))).status).toBe('success');
        expect(profile.next_payday).toBe('2026-11-30');
        for (let day = d(2026, 10, 31); day <= d(2026, 12, 1); day = addDays(day, 1)) await runDay(day);
        expect(creditedDays(db.ledger)).toEqual(['2026-10-30', '2026-11-30']);
    });
});

describe('guard boundaries', () => {
    it('partial catch-up: only paydays AFTER the last run are credited', async () => {
        // 1 Sep was credited by a run on 15 Sep; the row was then re-saved back to 1 Sep.
        const profile = baseProfile({ pay_day: 1, next_payday: '2026-09-01', last_income_processed_at: new Date(2026, 8, 15, 9).toISOString() });
        const db = installFakeDb(profile);
        expect((await runDay(d(2026, 10, 2))).status).toBe('success');
        expect(creditedDays(db.ledger)).toEqual(['2026-10-01']);
        expect(db.wallet()).toBe(2000);
        expect(profile.next_payday).toBe('2026-11-01');
    });

    it('everything already credited: rolls next_payday ONLY (no wallet credit, no rows, last run untouched)', async () => {
        const lastRun = new Date(2026, 9, 15, 9).toISOString();
        const profile = baseProfile({ pay_day: 15, next_payday: '2026-10-15', last_income_processed_at: lastRun });
        const db = installFakeDb(profile);
        expect((await runDay(d(2026, 10, 16))).status).toBe('already_processed');
        expect(db.ledger).toHaveLength(0);
        expect(db.wallet()).toBe(0);
        expect(profile.next_payday).toBe('2026-11-15');
        expect(profile.last_income_processed_at).toBe(lastRun);
    });

    it('hourly pay is exempt: one cycle per run, so a late catch-up next payday may sit on/before the last run', async () => {
        const profile = baseProfile({ pay_day: 1, next_payday: '2026-10-01', last_income_processed_at: new Date(2026, 9, 1, 9).toISOString() });
        Object.assign(profile, {
            income_pay_type: 'hourly',
            hourly_rate: 20,
            average_weekly_hours: 20,
            pending_payday_hours: 100,
            pending_payday_date: '2026-10-01',
            hours_prompt_enabled: true,
            hours_prompt_lead_days: 1,
        });
        const db = installFakeDb(profile);
        expect((await runDay(d(2026, 10, 2))).status).toBe('success');
        expect(db.wallet()).toBe(2000); // 100 h x £20
    });
});

describe('income screen save: hourly pay is exempt from the last-run hold (mirrors the trigger)', () => {
    it('hourly: September\'s hours confirmed on 5 Oct (credits 1 Sep, next 1 Oct, last run 5 Oct) — a save on 6 Oct keeps 1 Oct so October\'s hours are still asked for', () => {
        const stored = { nextPayday: d(2026, 10, 1), payDay: 1, lastProcessedDate: d(2026, 10, 5) };
        // The screen passes the hold through lastRunForPaydaySave.
        expect(lastRunForPaydaySave(true, stored.lastProcessedDate)).toBeNull();
        expect(iso(resolveNextPaydayForSave({
            payDay: 1,
            workingDaysOnly: false,
            today: d(2026, 10, 6),
            stored: { ...stored, lastProcessedDate: lastRunForPaydaySave(true, stored.lastProcessedDate) },
        }))).toBe('2026-10-01');
        // Non-hourly with the same state IS held: 1 Oct <= last run is credited.
        expect(lastRunForPaydaySave(false, stored.lastProcessedDate)).toEqual(d(2026, 10, 5));
        expect(iso(resolveNextPaydayForSave({ payDay: 1, workingDaysOnly: false, today: d(2026, 10, 6), stored }))).toBe('2026-11-01');
    });

    it('income.tsx resolves the payday through the shared resolver (hourly exemption included) against a FRESH read and writes with a compare-and-swap', () => {
        const src = require('fs').readFileSync(require('path').join(__dirname, '..', 'app', 'profile', 'income.tsx'), 'utf8') as string;
        expect(src).toContain('resolvePaydayForIncomeSave');
        expect(src).toContain("hourly: incomePayType === 'hourly'");
        // Refetched immediately before the write, and the write swaps on the value it resolved against.
        expect(src).toContain('fetchStoredPaydayState(user.id)');
        expect(src).toContain(".eq('next_payday', swapOn.value)");
        expect(src).toContain(".is('next_payday', null)");
    });
});


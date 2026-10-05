/**
 * __tests__/paydayCreditRegressions.test.ts
 *
 * Salary-crediting regressions found by the independent simulation of
 * 2026-09-29 (the "zz_verify2" harness), each as a deterministic repro against
 * a STATEFUL fake profiles/transactions store. The oracle is always: EXACTLY ONE
 * credit per payday, never early, never skipped.
 *
 *  1  weekly -> monthly switch credited a phantom monthly salary
 *  2  more than 12 missed cycles dropped the remainder
 *  3  working-days OFF -> ON right after a Friday catch-up dropped November
 *  4  a stale income screen (opened before the credit) rewound next_payday
 *  5/6 hourly: stale save after the hours-triggered credit; save before the
 *     hours are confirmed skipped that paycheck
 *  9  dashboard cycle after Friday credit + working-days ON -> OFF
 *  +  pay_day kept in step with the weekly anchor; database without the marker
 *     column keeps working on the last-run fallback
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

import {
    checkAndProcessPayday,
    computeMissedPaydays,
    fetchStoredPaydayState,
    firstUncreditedPayday,
    submitHourlyHours,
} from '../lib/paydayTrigger';
import { toDateString } from '../utils/paydayLogic';
import {
    getPayCycle,
    nominalOfStoredPayday,
    parseLastRunDay,
    parseStoredDate,
    resolveAnchorForSave,
    resolveNextPaydayForSave,
    resolvePaydayForIncomeSave,
    type StoredPaydayState,
} from '../utils/payCycle';

const { supabase } = require('../lib/supabase') as {
    supabase: { from: jest.Mock; rpc: jest.Mock; auth: { getUser: jest.Mock } };
};
const notifications = require('../lib/notificationService') as {
    schedulePaydayNotification: jest.Mock;
};

const d = (y: number, m: number, day: number) => new Date(y, m - 1, day);
const iso = (x: Date) => toDateString(x);
const addDays = (x: Date, n: number) => new Date(x.getFullYear(), x.getMonth(), x.getDate() + n);

type Row = Record<string, any>;

function baseProfile(overrides: Row = {}): Row {
    return {
        next_payday: '2026-10-25',
        last_income_processed_at: null,
        pay_day: 25,
        working_days_only: false,
        pay_frequency: 'monthly',
        monthly_income: 2000,
        income_amount: 2000,
        income_pay_type: 'fixed',
        hourly_rate: null,
        average_weekly_hours: null,
        hours_prompt_enabled: false,
        hours_prompt_lead_days: 1,
        pending_payday_hours: null,
        pending_payday_date: null,
        ...overrides,
    };
}

/** In-memory profiles row + transactions ledger behind the mocked supabase. */
function installFakeDb(profile: Row, opts: { markerColumn?: boolean } = {}) {
    const markerColumn = opts.markerColumn ?? true;
    const ledger: { created_at: string; amount: number }[] = [];
    let wallet = 0;
    const selectStrings: string[] = [];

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
        return {
            select: (columns: string) => {
                selectStrings.push(columns);
                return {
                    eq: () => ({
                        single: async () => {
                            if (!markerColumn && columns.includes('last_credited_payday')) {
                                return { data: null, error: { code: '42703', message: 'column profiles.last_credited_payday does not exist' } };
                            }
                            const data: Row = { ...profile, currency_symbol: '£', currency_code: 'GBP' };
                            if (!markerColumn) delete data.last_credited_payday;
                            return { data, error: null };
                        },
                    }),
                };
            },
            update: (payload: Row) => {
                const predicates: [string, unknown][] = [];
                const chain: any = {
                    eq: (col: string, val: unknown) => { predicates.push([col, val]); return chain; },
                    is: (col: string, val: unknown) => { predicates.push([col, val]); return chain; },
                    select: async () => {
                        const ok = predicates.every(([col, val]) => col === 'id' || (profile[col] ?? null) === val);
                        if (!ok) return { data: [], error: null };
                        Object.assign(profile, payload);
                        return { data: [{ id: 'u1' }], error: null };
                    },
                    then: (resolve: (v: unknown) => void) => { Object.assign(profile, payload); resolve({ error: null }); },
                };
                return chain;
            },
        };
    });
    return { ledger, wallet: () => wallet, selectStrings };
}

async function openOn(day: Date, hour = 9) {
    jest.setSystemTime(new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, 0, 0));
    return checkAndProcessPayday();
}

async function submitOn(day: Date, hours: number) {
    jest.setSystemTime(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0, 0));
    return submitHourlyHours(hours);
}

const creditedDays = (ledger: { created_at: string }[]) => ledger.map((r) => iso(new Date(r.created_at))).sort();

/** What the income screen holds/derives from a profile row (the snapshot it would take). */
function screenSnapshot(profile: Row): StoredPaydayState {
    return {
        nextPayday: parseStoredDate(profile.next_payday),
        payDay: profile.pay_day ?? null,
        lastProcessedDate: parseLastRunDay(profile.last_income_processed_at),
        frequency: profile.pay_frequency ?? null,
        lastCreditedPayday: profile.last_credited_payday ? parseStoredDate(profile.last_credited_payday) : null,
    };
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    (global as any).__DEV__ = false;
});
afterEach(() => {
    jest.useRealTimers();
});

describe('1: weekly -> monthly switch credits ONE monthly salary, not a phantom on the weekly anchor', () => {
    it('resolver: a rolled weekly anchor is not a monthly payday (pay_day column left at the last weekly save)', () => {
        // weekly Friday payer, last saved Fri 15 Jan (pay_day 15); the trigger rolled the anchor to Fri 29 Jan.
        const stored = { nextPayday: d(2027, 1, 29), payDay: 15, lastProcessedDate: d(2027, 1, 22) };
        expect(iso(resolveNextPaydayForSave({ payDay: 15, workingDaysOnly: false, today: d(2027, 1, 23), stored }))).toBe('2027-02-15');
    });

    it('resolver: a stored frequency that is not monthly is never trusted, even when the date happens to fit pay_day', () => {
        const stored = { nextPayday: d(2027, 1, 29), payDay: 29, lastProcessedDate: d(2027, 1, 22), frequency: 'weekly' };
        // Untrusted -> a fresh monthly schedule: the first 29th on/after today is 29 Jan itself (the stored date would give the same
        // day, but only as a coincidence of the schedule - never because the weekly anchor was reused).
        expect(iso(resolveNextPaydayForSave({ payDay: 29, workingDaysOnly: false, today: d(2027, 1, 30), stored }))).toBe('2027-02-28');
    });

    it('end to end: the user is credited on 15 Feb only, never on the weekly anchor (29 Jan)', async () => {
        const profile = baseProfile({ pay_frequency: 'weekly', income_amount: 400, monthly_income: 1733, pay_day: 15, next_payday: '2027-01-29', last_income_processed_at: d(2027, 1, 22).toISOString(), last_credited_payday: '2027-01-22' });
        const db = installFakeDb(profile);
        // Sat 23 Jan: switch to monthly; the pay-day picker still shows the stale 15.
        const next = resolvePaydayForIncomeSave({
            stepDays: null, anchor: null, payDay: 15, workingDaysOnly: false, hourly: false, today: d(2027, 1, 23),
            stored: screenSnapshot(profile),
        });
        Object.assign(profile, { pay_frequency: 'monthly', pay_day: 15, next_payday: iso(next) });
        for (let day = d(2027, 1, 23); day <= d(2027, 2, 20); day = addDays(day, 1)) await openOn(day);
        expect(creditedDays(db.ledger)).toEqual(['2027-02-15']);
    });

    it('the trigger keeps pay_day in step with a weekly anchor (a later monthly switch starts from the day the user saw)', async () => {
        const profile = baseProfile({ pay_frequency: 'weekly', income_amount: 400, monthly_income: 1733, pay_day: 15, next_payday: '2027-01-15' });
        installFakeDb(profile);
        await openOn(d(2027, 1, 15));
        expect(profile.next_payday).toBe('2027-01-22');
        expect(profile.pay_day).toBe(22);
    });
});

describe('2: a long absence credits EVERY missed payday (no 12-cycle drop)', () => {
    it('weekly, dormant 20 weeks: all 23 Fridays credited, on the first open, in several claims', async () => {
        const profile = baseProfile({ pay_frequency: 'weekly', income_amount: 400, monthly_income: 1733, pay_day: 4, next_payday: '2026-09-04' });
        const db = installFakeDb(profile);
        const first = await openOn(d(2027, 1, 22));
        // The result also says which payday was the latest (the last Friday) and that this is a catch-up.
        expect(first).toEqual({
            status: 'success', amount: 400 * 21, currencySymbol: '£', paidOn: '2027-01-22', catchUp: true, cycles: 21,
        });
        // One confirmation toast for the whole catch-up (two claims), not one per claim.
        expect(notifications.schedulePaydayNotification).toHaveBeenCalledTimes(1);
        // The toast is told it is a catch-up of 21 paydays ending 22 Jan, so it does not say "landed".
        expect(notifications.schedulePaydayNotification).toHaveBeenCalledWith(400 * 21, '£', {
            paidOn: '2027-01-22', catchUp: true, cycles: 21,
        });
        for (let day = d(2027, 1, 23); day <= d(2027, 2, 5); day = addDays(day, 1)) await openOn(day);
        const want: string[] = [];
        for (let day = d(2026, 9, 4); day <= d(2027, 2, 5); day = addDays(day, 7)) want.push(iso(day));
        expect(creditedDays(db.ledger)).toEqual(want);
        expect(want).toHaveLength(23);
        expect(db.wallet()).toBe(400 * 23);
    });

    it('monthly, dormant 15 months: all 16 paydays credited on the first open', async () => {
        const profile = baseProfile({ pay_day: 10, next_payday: '2026-09-10' });
        const db = installFakeDb(profile);
        const res = await openOn(d(2027, 12, 10));
        expect(res.status).toBe('success');
        expect(creditedDays(db.ledger)).toHaveLength(16);
        expect(db.wallet()).toBe(2000 * 16);
        expect(profile.next_payday).toBe('2028-01-10');
        expect((await openOn(d(2027, 12, 11))).status).toBe('not_payday');
        expect(db.ledger).toHaveLength(16);
    });

    it('computeMissedPaydays flags a capped run and names the first UNCREDITED payday', () => {
        const run = computeMissedPaydays(d(2026, 9, 10), d(2027, 12, 10), { payDay: 10, workingDaysOnly: false });
        expect(run.missed).toHaveLength(12);
        expect(run.capped).toBe(true);
        expect(iso(run.finalNextPayday)).toBe('2027-09-10'); // 13th payday: not yet credited
        expect(run.nominals.map(iso)[0]).toBe('2026-09-10');
        const done = computeMissedPaydays(d(2027, 9, 10), d(2027, 12, 10), { payDay: 10, workingDaysOnly: false });
        expect(done.capped).toBe(false);
        expect(done.missed).toHaveLength(4);
    });
});

describe('3: working days OFF -> ON right after a Friday catch-up run does not drop the weekend month', () => {
    it('pay_day 1, wdo off, first open Fri 30 Oct catches up 1 Oct; wdo ON on Sat 31 Oct: November is credited (dated Fri 30 Oct) and December on 1 Dec', async () => {
        const profile = baseProfile({ pay_day: 1, next_payday: '2026-10-01', last_income_processed_at: d(2026, 9, 1).toISOString() });
        const db = installFakeDb(profile);
        expect((await openOn(d(2026, 10, 30))).status).toBe('success');
        expect(creditedDays(db.ledger)).toEqual(['2026-10-01']);
        // Save wdo ON on Saturday, from a fresh read.
        const next = resolvePaydayForIncomeSave({
            stepDays: null, anchor: null, payDay: 1, workingDaysOnly: true, hourly: false, today: d(2026, 10, 31),
            stored: screenSnapshot(profile),
        });
        expect(iso(next)).toBe('2026-10-30');
        Object.assign(profile, { working_days_only: true, next_payday: iso(next) });
        for (let day = d(2026, 10, 31); day <= d(2026, 12, 3); day = addDays(day, 1)) await openOn(day);
        expect(creditedDays(db.ledger)).toEqual(['2026-10-01', '2026-10-30', '2026-12-01']);
    });

    it('a resolver whose stored month is owed keeps its (past) paid day even when it is on/before the last run day', () => {
        const stored = { nextPayday: d(2026, 11, 1), payDay: 1, lastProcessedDate: d(2026, 10, 30) };
        expect(iso(resolveNextPaydayForSave({ payDay: 1, workingDaysOnly: true, today: d(2026, 10, 31), stored }))).toBe('2026-10-30');
    });
});

describe('4: a stale income screen cannot rewind next_payday onto a payday already credited', () => {
    it('opened before the Friday credit, working days ON -> OFF saved after it: no second credit, next_payday healed', async () => {
        const profile = baseProfile({ pay_day: 1, working_days_only: true, next_payday: '2026-10-30', last_income_processed_at: d(2026, 10, 1).toISOString() });
        const db = installFakeDb(profile);
        const staleSnapshot = screenSnapshot(profile); // screen mounted Thu 29 Oct
        expect((await openOn(d(2026, 10, 30))).status).toBe('success');
        // The stale save resolves against the OLD snapshot and writes Sun 1 Nov back.
        const stale = resolvePaydayForIncomeSave({
            stepDays: null, anchor: null, payDay: 1, workingDaysOnly: false, hourly: false, today: d(2026, 10, 29), stored: staleSnapshot,
        });
        Object.assign(profile, { working_days_only: false, next_payday: iso(stale) });
        expect(profile.next_payday).toBe('2026-11-01');
        for (let day = d(2026, 10, 30); day <= d(2026, 12, 3); day = addDays(day, 1)) await openOn(day);
        expect(creditedDays(db.ledger)).toEqual(['2026-10-30', '2026-12-01']);
    });

    it('a stale NO-EDIT save (the same date written back) is healed on the very next open, even before that date arrives', async () => {
        const profile = baseProfile({ pay_day: 25, next_payday: '2026-10-25', last_income_processed_at: d(2026, 9, 25).toISOString() });
        const db = installFakeDb(profile);
        await openOn(d(2026, 10, 25));
        expect(profile.next_payday).toBe('2026-11-25');
        profile.next_payday = '2026-10-25'; // stale screen writes its old value back
        expect((await openOn(d(2026, 10, 26))).status).toBe('already_processed');
        expect(profile.next_payday).toBe('2026-11-25');
        expect(db.ledger).toHaveLength(1);
    });

    it('a healed payday that is itself DUE is credited in the same open (rewound onto the previous payday after a long gap)', async () => {
        const profile = baseProfile({ pay_frequency: 'weekly', income_amount: 400, monthly_income: 1733, pay_day: 30, next_payday: '2028-10-30' });
        const db = installFakeDb(profile);
        await openOn(d(2028, 10, 30));
        expect(profile.next_payday).toBe('2028-11-06');
        profile.next_payday = '2028-10-30'; // stale save
        const res = await openOn(d(2028, 11, 16));
        expect(res.status).toBe('success');
        expect(creditedDays(db.ledger)).toEqual(['2028-10-30', '2028-11-06', '2028-11-13']);
    });

    it('the save-time resolver steps over a credited weekly anchor using the marker, and keeps an uncredited one', () => {
        expect(iso(resolveAnchorForSave(d(2026, 10, 2), 7, d(2026, 10, 3), null, d(2026, 10, 2)))).toBe('2026-10-09');
        expect(iso(resolveAnchorForSave(d(2026, 10, 2), 7, d(2026, 10, 3), null, d(2026, 9, 25)))).toBe('2026-10-02');
    });

    it('fetchStoredPaydayState reads the profile fresh and falls back to a select without the marker column', async () => {
        const profile = baseProfile({ next_payday: '2026-11-25', last_credited_payday: '2026-10-25', last_income_processed_at: d(2026, 10, 25).toISOString() });
        const db = installFakeDb(profile, { markerColumn: false });
        const fresh = await fetchStoredPaydayState('u1');
        expect(db.selectStrings).toHaveLength(2);
        expect(db.selectStrings[0]).toContain('last_credited_payday');
        expect(db.selectStrings[1]).not.toContain('last_credited_payday');
        expect(fresh?.rawNextPayday).toBe('2026-11-25');
        expect(fresh?.stored.lastCreditedPayday).toBeNull();
        expect(iso(fresh!.stored.lastProcessedDate!)).toBe('2026-10-25');
    });
});

describe('5/6: hourly pay', () => {
    it('F: a stale save after the hours-triggered credit neither asks for hours again nor credits twice', async () => {
        const profile = baseProfile({ income_pay_type: 'hourly', hourly_rate: 20, average_weekly_hours: 20, hours_prompt_enabled: true, pay_day: 1, next_payday: '2026-10-01' });
        const db = installFakeDb(profile);
        const staleSnapshot = { ...profile };
        expect((await openOn(d(2026, 9, 30))).status).toBe('hours_required');
        expect((await submitOn(d(2026, 10, 1), 40)).status).toBe('success');
        expect(creditedDays(db.ledger)).toEqual(['2026-10-01']);
        Object.assign(profile, { next_payday: staleSnapshot.next_payday }); // the stale screen writes 1 Oct back
        const next = await openOn(d(2026, 10, 2));
        expect(next.status).toBe('already_processed'); // healed forward: NOT hours_required for the credited 1 Oct
        expect(profile.next_payday).toBe('2026-11-01');
        expect(creditedDays(db.ledger)).toEqual(['2026-10-01']);
        // The next payday's hours are asked for on time.
        expect((await openOn(d(2026, 10, 31))).status).toBe('hours_required');
    });

    it('D: a weekly hourly save AFTER payday but BEFORE the hours are confirmed keeps that paycheck', async () => {
        const profile = baseProfile({ pay_frequency: 'weekly', income_pay_type: 'hourly', hourly_rate: 20, average_weekly_hours: 20, hours_prompt_enabled: true, pay_day: 4, next_payday: '2026-09-04' });
        const db = installFakeDb(profile);
        expect((await openOn(d(2026, 9, 6))).status).toBe('hours_required'); // payday 4 Sep passed, hours unconfirmed
        // Save on Sun 6 Sep with the anchor untouched: hourly is exempt from the last-run hold.
        const next = resolvePaydayForIncomeSave({
            stepDays: 7, anchor: d(2026, 9, 4), payDay: 4, workingDaysOnly: false, hourly: true, today: d(2026, 9, 6),
            stored: screenSnapshot(profile),
        });
        expect(iso(next)).toBe('2026-09-04');
        Object.assign(profile, { next_payday: iso(next) });
        expect((await submitOn(d(2026, 9, 7), 40)).status).toBe('success');
        expect(creditedDays(db.ledger)).toEqual(['2026-09-04']);
    });
});

describe('9: the dashboard cycle follows the credited-payday marker', () => {
    // pay_day 1, 1 Nov 2026 is a Sunday: credited Fri 30 Oct with working days ON, then turned OFF.
    const profile = { next_payday: '2026-12-01', pay_day: 1, working_days_only: false, pay_frequency: 'monthly' };

    it('without the marker the schedule alone still says Sun 1 Nov (unchanged behaviour)', () => {
        const cycle = getPayCycle(profile, d(2026, 10, 30));
        expect(iso(cycle.nextPayday)).toBe('2026-11-01');
    });

    it('with the marker the just-credited nominal payday is over: next is Tue 1 Dec, cycle started on the Friday it was paid', () => {
        const cycle = getPayCycle({ ...profile, last_credited_payday: '2026-11-01' }, d(2026, 10, 30));
        expect(iso(cycle.nextPayday)).toBe('2026-12-01');
        expect(iso(cycle.cycleStart)).toBe('2026-10-30');
        expect(cycle.daysRemaining).toBe(32);
        // and on the weekend itself
        expect(iso(getPayCycle({ ...profile, last_credited_payday: '2026-11-01' }, d(2026, 10, 31)).nextPayday)).toBe('2026-12-01');
    });

    it('an older marker changes nothing', () => {
        const cycle = getPayCycle({ ...profile, last_credited_payday: '2026-10-01' }, d(2026, 10, 30));
        expect(iso(cycle.nextPayday)).toBe('2026-11-01');
    });
});

describe('marker plumbing', () => {
    it('every claim writes the NOMINAL date of the last credited payday (Fri 30 Oct pays Sun 1 Nov)', async () => {
        const profile = baseProfile({ pay_day: 1, working_days_only: true, next_payday: '2026-10-30' });
        installFakeDb(profile);
        await openOn(d(2026, 10, 30));
        expect(profile.last_credited_payday).toBe('2026-11-01');
        expect(profile.next_payday).toBe('2026-12-01');
    });

    it('nominalOfStoredPayday / firstUncreditedPayday agree with the schedule', () => {
        expect(iso(nominalOfStoredPayday(d(2026, 10, 30), 1, true))).toBe('2026-11-01');
        expect(iso(nominalOfStoredPayday(d(2026, 10, 2), 25, false, 7))).toBe('2026-10-02');
        expect(iso(firstUncreditedPayday(d(2026, 10, 30), d(2026, 11, 1), { payDay: 1, workingDaysOnly: true }))).toBe('2026-12-01');
        expect(iso(firstUncreditedPayday(d(2026, 10, 2), d(2026, 10, 9), { payDay: 2, workingDaysOnly: false, stepDays: 7 }))).toBe('2026-10-16');
    });

    it('a database WITHOUT the column still credits once, on the last-run fallback, and writes no marker', async () => {
        const profile = baseProfile({ pay_day: 15, next_payday: '2026-10-15', last_income_processed_at: d(2026, 9, 15).toISOString() });
        const db = installFakeDb(profile, { markerColumn: false });
        expect((await openOn(d(2026, 10, 15))).status).toBe('success');
        expect(profile.last_credited_payday).toBeUndefined();
        // The old guard: a payday written back on/before the last run is not re-credited.
        profile.next_payday = '2026-10-15';
        expect((await openOn(d(2026, 10, 16))).status).toBe('already_processed');
        expect(db.ledger).toHaveLength(1);
        expect(profile.next_payday).toBe('2026-11-15');
    });
});

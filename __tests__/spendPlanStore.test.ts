// lib/spendPlanStore.ts — every write to `spend_plans`, against a mocked supabase
// client. What is pinned:
//   • re-planning a date UPDATES the active row (never a second row, never upsert —
//     PostgREST cannot target the partial unique index), and a 23505 from a racing
//     second device (it planned the same date first) is 'stale': nothing is overwritten, the
//     caller reloads and the user taps again knowing what is there;
//   • cancelling / finishing is a status change, never a delete; cancelling refuses a big
//     day that is already over ('past': the query only matches today or later);
//   • a change can be conditional on the row's `updated_at` (expectedUpdatedAt): a row edited,
//     cancelled or closed since matches nothing and reads as 'stale', with nothing written;
//     cancelPlan takes the same guard (a plan edited elsewhere is not cancelled blind);
//   • starting a comeback is ONE RPC (start_spend_comeback: close the older ones and
//     insert the new one in a single transaction), a 23505 from a concurrent start is
//     read back as "already started", a failed start changes nothing, and a DIFFERENT
//     comeback coming back (one already running: the RPC refuses to close it) is reported
//     as `alreadyRunning` and counted as no start;
//   • re-planning a date after a home-currency change moves the row to the new currency,
//     so the engine (which ignores any other currency) picks it up;
//   • the write boundary holds the invariants: no day before the local today, an
//     amount that is finite, above zero and within the currency's cap (NGN 100,000,000,
//     else 1,000,000), money rounded to the currency's minor unit (OMR keeps 3 decimals);
//   • a successful write tells the dashboard to refetch and fires its PostHog event,
//     a failed or invalid one does neither;
//   • nothing throws: failures come back as { ok: false, error }.

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

jest.mock('../lib/analytics', () => ({
    Analytics: {
        planDayCreated: jest.fn(),
        planDayCancelled: jest.fn(),
        comebackStarted: jest.fn(),
        comebackFinished: jest.fn(),
    },
}));

jest.mock('../lib/offlineEvents', () => ({
    emitDashboardInvalidate: jest.fn(),
}));

type Result = { data?: unknown; error?: { message: string; code?: string } | null };
interface Call {
    table: string;
    op: 'select' | 'insert' | 'update' | 'rpc';
    payload?: Record<string, unknown>;
    cols?: string;
    filters: [string, ...unknown[]][];
}

const mockCalls: Call[] = [];
let mockResults: Result[] = [];
let mockThrowOnFrom = false;

jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (name: string, args: Record<string, unknown>) => {
            if (mockThrowOnFrom) throw new Error('network down');
            const call: Call = { table: name, op: 'rpc', payload: args, filters: [] };
            mockCalls.push(call);
            const r = mockResults.length > 1 ? (mockResults.shift() as Result) : mockResults[0] ?? { data: null, error: null };
            return Promise.resolve(r);
        },
        from: (table: string) => {
            if (mockThrowOnFrom) throw new Error('network down');
            const call: Call = { table, op: 'select', filters: [] };
            mockCalls.push(call);
            const next = (): Result => (mockResults.length > 1 ? (mockResults.shift() as Result) : mockResults[0] ?? { data: [], error: null });
            const b: any = {};
            b.insert = (payload: Record<string, unknown>) => { call.op = 'insert'; call.payload = payload; return b; };
            b.update = (payload: Record<string, unknown>) => { call.op = 'update'; call.payload = payload; return b; };
            b.select = (cols: string) => { call.cols = cols; return b; };
            for (const name of ['eq', 'neq', 'gte', 'lt', 'or', 'order', 'limit']) {
                b[name] = (...args: unknown[]) => { call.filters.push([name, ...args]); return b; };
            }
            b.single = () => Promise.resolve(next());
            b.then = (res: any, rej: any) => Promise.resolve(next()).then(res, rej);
            return b;
        },
    },
}));

import { Analytics } from '../lib/analytics';
import { emitDashboardInvalidate } from '../lib/offlineEvents';
import { SPEND_PLAN_COLUMNS, normalizeSpendPlanRow, plannedDaysFromRows } from '../lib/spendPlans';
import { cancelPlan, markDone, planBigDay, startComeback, updateBigDay } from '../lib/spendPlanStore';

const analytics = Analytics as unknown as Record<string, jest.Mock>;
const emit = emitDashboardInvalidate as jest.Mock;

const row = (over: Record<string, unknown> = {}) => ({
    id: 'row-1', kind: 'big_day', day: '2026-09-20', ends_on: null, amount: '60.00', daily_amount: null, normal_daily: null,
    label: 'Night out', currency_code: 'GBP', source: 'atlas', status: 'active', created_at: '2026-09-18T10:00:00Z', ...over,
});

const normalizeForTest = (raw: Record<string, unknown>) => normalizeSpendPlanRow(raw) as NonNullable<ReturnType<typeof normalizeSpendPlanRow>>;
const ops = () => mockCalls.map(c => `${c.op}:${c.table}`);
const filterNames = (c: Call) => c.filters.map(f => f.join('='));

// Only Date is faked: the plans are dated against the user's local today (Fri 18 Sep 2026).
const REAL_TIMERS = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'hrtime'] as const;
const TODAY = new Date(2026, 8, 18, 12, 0, 0);

beforeEach(() => {
    jest.useFakeTimers({ now: TODAY, doNotFake: [...REAL_TIMERS] });
    mockCalls.length = 0;
    mockResults = [];
    mockThrowOnFrom = false;
    jest.clearAllMocks();
});
afterEach(() => { jest.useRealTimers(); });

const input = { day: '2026-09-20', amount: 60, label: ' Night out ', currencyCode: 'GBP', source: 'atlas' as const };

describe('planBigDay', () => {
    it('a new date: looks for an active plan, finds none, inserts one', async () => {
        mockResults = [{ data: [], error: null }, { data: row(), error: null }];
        const res = await planBigDay({ ...input, dailyAmount: 27.5, normalDaily: 30 });
        expect(res.ok).toBe(true);
        expect(res.ok && res.row).toMatchObject({ id: 'row-1', kind: 'big_day', amount: 60, label: 'Night out' });
        expect(ops()).toEqual(['select:spend_plans', 'insert:spend_plans']);
        const lookup = mockCalls[0];
        expect(lookup.cols).toBe(SPEND_PLAN_COLUMNS);
        expect(filterNames(lookup)).toEqual(expect.arrayContaining(['eq=kind=big_day', 'eq=status=active', 'eq=day=2026-09-20']));
        // The insert carries no user_id (the column default is auth.uid(), RLS checks it).
        expect(mockCalls[1].payload).toEqual({
            kind: 'big_day', day: '2026-09-20', ends_on: null, amount: 60, label: 'Night out', currency_code: 'GBP',
            source: 'atlas', status: 'active', daily_amount: 27.5, normal_daily: 30,
        });
        expect(analytics.planDayCreated).toHaveBeenCalledWith({ source: 'atlas' });
        expect(emit).toHaveBeenCalledWith('plan-created');
    });

    it('re-planning a date that already has an active plan UPDATES it: no second row, no created event', async () => {
        mockResults = [{ data: [row({ amount: '40.00' })], error: null }, { data: row({ amount: '60.00' }), error: null }];
        const res = await planBigDay(input);
        expect(res.ok && res.row.amount).toBe(60);
        expect(ops()).toEqual(['select:spend_plans', 'update:spend_plans']);
        expect(mockCalls[1].payload).toMatchObject({ amount: 60, label: 'Night out' });
        expect(mockCalls[1].payload).not.toHaveProperty('source');          // the original source stays
        expect(filterNames(mockCalls[1])).toEqual(expect.arrayContaining(['eq=id=row-1', 'eq=status=active']));
        expect(analytics.planDayCreated).not.toHaveBeenCalled();
        expect(emit).toHaveBeenCalledWith('plan-changed');
    });

    it('re-planning after a home-currency change moves the row to the NEW currency (and the copies are the new request\'s)', async () => {
        // The existing plan was made in GBP; the home currency is USD now.
        const old = row({ amount: '40.00', daily_amount: '9.00', normal_daily: '10.00', currency_code: 'GBP' });
        mockResults = [
            { data: [old], error: null },
            { data: row({ amount: '60.00', daily_amount: '27.50', normal_daily: '30.00', currency_code: 'USD' }), error: null },
        ];
        const res = await planBigDay({ ...input, currencyCode: 'USD', dailyAmount: 27.5, normalDaily: 30 });
        expect(res.ok).toBe(true);
        expect(ops()).toEqual(['select:spend_plans', 'update:spend_plans']);
        expect(mockCalls[1].payload).toEqual({
            amount: 60, label: 'Night out', daily_amount: 27.5, normal_daily: 30, currency_code: 'USD',
        });
        expect(mockCalls[1].payload).not.toHaveProperty('source');
        expect(res.ok && res.row.currency_code).toBe('USD');
        // Before: the GBP row is invisible to a USD engine. After: the saved row is picked up.
        expect(plannedDaysFromRows([normalizeForTest(old)], 'USD')).toEqual([]);
        expect(plannedDaysFromRows(res.ok ? [res.row] : [], 'USD')).toEqual([
            { date: '2026-09-20', amount: 60, label: 'Night out', id: 'row-1' },
        ]);
        expect(analytics.planDayCreated).not.toHaveBeenCalled();
        expect(emit).toHaveBeenCalledWith('plan-changed');
    });

    it('re-planning in the SAME currency (any case) leaves currency_code alone', async () => {
        mockResults = [{ data: [row({ currency_code: 'gbp' })], error: null }, { data: row(), error: null }];
        await planBigDay({ ...input, currencyCode: 'GBP' });
        expect(mockCalls[1].payload).not.toHaveProperty('currency_code');
    });

    it('a racing device wins the insert (23505, the partial unique index): "stale", and the winner\'s plan is NOT overwritten', async () => {
        mockResults = [
            { data: [], error: null },
            { data: null, error: { message: 'duplicate key value', code: '23505' } },
        ];
        const res = await planBigDay(input);
        expect(res).toEqual({ ok: false, error: 'stale' });
        // The read and the refused insert, and nothing else: no re-read, no update of their row.
        expect(ops()).toEqual(['select:spend_plans', 'insert:spend_plans']);
        expect(mockCalls.some(c => c.op === 'update')).toBe(false);
        expect(analytics.planDayCreated).not.toHaveBeenCalled();
        expect(emit).not.toHaveBeenCalled();
    });

    it('a racing device wins the insert and the home currency has changed: still "stale", the raced row keeps its own amount and currency', async () => {
        mockResults = [
            { data: [], error: null },
            { data: null, error: { message: 'duplicate key value', code: '23505' } },
        ];
        const res = await planBigDay({ ...input, currencyCode: 'USD' });
        expect(res).toEqual({ ok: false, error: 'stale' });
        expect(mockCalls.some(c => c.op === 'update')).toBe(false);
    });

    it('only the unique violation is "stale": any other insert failure stays a plain failure', async () => {
        mockResults = [{ data: [], error: null }, { data: null, error: { message: 'permission denied', code: '42501' } }];
        expect(await planBigDay(input)).toEqual({ ok: false, error: 'permission denied' });
    });

    it('never uses upsert (the partial index cannot be an ON CONFLICT target)', async () => {
        const fs = jest.requireActual('fs') as typeof import('fs');
        const path = jest.requireActual('path') as typeof import('path');
        const src = fs.readFileSync(path.join(__dirname, '..', 'lib', 'spendPlanStore.ts'), 'utf8')
            .replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
        expect(src).not.toMatch(/\.upsert\(/);
        expect(src).not.toMatch(/\.delete\(/);
    });

    it.each([
        ['an unreadable date', { day: 'tomorrow' }],
        ['a date that is not real', { day: '2026-02-30' }],
        ['yesterday (a day before the local today)', { day: '2026-09-17' }],
        ['a NaN amount', { amount: Number.NaN }],
        ['an infinite amount', { amount: Number.POSITIVE_INFINITY }],
        ['a negative amount', { amount: -1 }],
        ['a zero amount', { amount: 0 }],
        ['an amount that rounds to nothing', { amount: 0.004 }],
        ['more than the cap (1,000,000)', { amount: 1_000_001 }],
        ['more than the naira cap (NGN 100,000,000)', { amount: 100_000_001, currencyCode: 'NGN' }],
        ['no currency', { currencyCode: '' }],
    ])('rejects %s before touching the database', async (_label, over) => {
        const res = await planBigDay({ ...input, ...over });
        expect(res.ok).toBe(false);
        expect(mockCalls).toHaveLength(0);
        expect(analytics.planDayCreated).not.toHaveBeenCalled();
        expect(emit).not.toHaveBeenCalled();
    });

    it('today is allowed (the boundary is the local today, not tomorrow)', async () => {
        mockResults = [{ data: [], error: null }, { data: row({ day: '2026-09-18' }), error: null }];
        expect((await planBigDay({ ...input, day: '2026-09-18' })).ok).toBe(true);
    });

    it('"today" is the user\'s calendar day: at 00:30 on the 19th the 18th is already over', async () => {
        jest.setSystemTime(new Date(2026, 8, 19, 0, 30, 0));
        expect((await planBigDay({ ...input, day: '2026-09-18' })).ok).toBe(false);
        expect(mockCalls).toHaveLength(0);
    });

    it('a naira plan may go up to 100,000,000; every other currency stops at 1,000,000', async () => {
        mockResults = [{ data: [], error: null }, { data: row({ amount: '100000000.00', currency_code: 'NGN' }), error: null }];
        const ngn = await planBigDay({ ...input, amount: 100_000_000, currencyCode: 'NGN' });
        expect(ngn.ok).toBe(true);
        expect(mockCalls[1].payload).toMatchObject({ amount: 100_000_000, currency_code: 'NGN' });
        mockCalls.length = 0;
        expect((await planBigDay({ ...input, amount: 1_000_001, currencyCode: 'GBP' })).ok).toBe(false);
        expect(mockCalls).toHaveLength(0);
    });

    it('an Omani rial amount keeps its 3rd decimal (the baisa), pounds round to the penny', async () => {
        mockResults = [{ data: [], error: null }, { data: row({ amount: '12.345', currency_code: 'OMR' }), error: null }];
        const omr = await planBigDay({ ...input, amount: 12.3456, currencyCode: 'OMR', dailyAmount: 3.4567, normalDaily: 4.1114 });
        // What goes to the column keeps 3 decimals; what it hands back is read as the column stores it.
        expect(mockCalls[1].payload).toMatchObject({ amount: 12.346, daily_amount: 3.457, normal_daily: 4.111, currency_code: 'OMR' });
        expect(omr.ok && omr.row.amount).toBe(12.345);
        mockCalls.length = 0;
        mockResults = [{ data: [], error: null }, { data: row(), error: null }];
        await planBigDay({ ...input, amount: 12.3456, dailyAmount: 3.4567 });
        expect(mockCalls[1].payload).toMatchObject({ amount: 12.35, daily_amount: 3.46 });
    });

    it('rounds to the minor unit, trims the label to 60 characters and nulls an empty one', async () => {
        mockResults = [{ data: [], error: null }, { data: row(), error: null }];
        await planBigDay({ ...input, amount: 60.456, label: 'x'.repeat(100) });
        expect(mockCalls[1].payload).toMatchObject({ amount: 60.46 });
        expect(Array.from(mockCalls[1].payload?.label as string)).toHaveLength(60);
        mockCalls.length = 0;
        mockResults = [{ data: [], error: null }, { data: row(), error: null }];
        await planBigDay({ ...input, label: '   ' });
        expect(mockCalls[1].payload?.label).toBeNull();
    });

    it('a copy field that is out of range is dropped (a copy never blocks a save)', async () => {
        mockResults = [{ data: [], error: null }, { data: row(), error: null }];
        const res = await planBigDay({ ...input, dailyAmount: Number.NaN, normalDaily: -3 });
        expect(res.ok).toBe(true);
        expect(mockCalls[1].payload).toMatchObject({ daily_amount: null, normal_daily: null });
    });

    it('a failed insert reports the error and tells nobody', async () => {
        mockResults = [{ data: [], error: null }, { data: null, error: { message: 'new row violates row-level security policy', code: '42501' } }];
        const res = await planBigDay(input);
        expect(res).toEqual({ ok: false, error: 'new row violates row-level security policy' });
        expect(analytics.planDayCreated).not.toHaveBeenCalled();
        expect(emit).not.toHaveBeenCalled();
    });

    it('a failed lookup stops before any write', async () => {
        mockResults = [{ data: null, error: { message: 'relation "spend_plans" does not exist', code: '42P01' } }];
        const res = await planBigDay(input);
        expect(res.ok).toBe(false);
        expect(ops()).toEqual(['select:spend_plans']);
    });

    it('never throws: a dropped connection is { ok: false }', async () => {
        mockThrowOnFrom = true;
        await expect(planBigDay(input)).resolves.toEqual({ ok: false, error: 'network down' });
    });
});

describe('updateBigDay', () => {
    it('changes only what was passed, on the active big day dated today or later, and refreshes the dashboard', async () => {
        mockResults = [{ data: row({ amount: '75.00', label: null }), error: null }];
        const res = await updateBigDay('row-1', { amount: 75, label: '', currencyCode: 'GBP' });
        expect(res.ok).toBe(true);
        // A money change also writes the currency the figures are in (the home currency).
        expect(mockCalls[0].payload).toEqual({ amount: 75, label: null, currency_code: 'GBP' });
        expect(filterNames(mockCalls[0])).toEqual(expect.arrayContaining([
            'eq=id=row-1', 'eq=status=active', 'eq=kind=big_day',
            // A day that is over is history: the update only matches a row from the local today on.
            'gte=day=2026-09-18',
        ]));
        expect(emit).toHaveBeenCalledWith('plan-changed');
    });

    it('a plan whose day has gone by does not match (no row, so { ok: false } and nobody is told)', async () => {
        mockResults = [{ data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } }];
        expect((await updateBigDay('row-1', { amount: 75, currencyCode: 'GBP' })).ok).toBe(false);
        expect(filterNames(mockCalls[0])).toContain('gte=day=2026-09-18');
        expect(emit).not.toHaveBeenCalled();
    });

    it('rejects an empty patch, a bad amount and a missing id without a request', async () => {
        for (const [id, patch] of [
            ['row-1', { currencyCode: 'GBP' }],
            ['row-1', { currencyCode: 'GBP', expectedUpdatedAt: '2026-09-18T10:00:00.123456+00:00' }],   // a guard is not a change
            ['row-1', { amount: -2, currencyCode: 'GBP' }],
            ['row-1', { amount: 0, currencyCode: 'GBP' }],
            ['row-1', { amount: Number.NaN, currencyCode: 'GBP' }],
            ['row-1', { amount: Number.POSITIVE_INFINITY, currencyCode: 'GBP' }],
            ['row-1', { amount: 1_000_001, currencyCode: 'GBP' }],
            ['row-1', { amount: 100_000_001, currencyCode: 'NGN' }],
            ['row-1', { amount: 5, currencyCode: '' }],
            ['', { amount: 5, currencyCode: 'GBP' }],
        ] as const) {
            expect((await updateBigDay(id, patch)).ok).toBe(false);
        }
        expect(mockCalls).toHaveLength(0);
    });

    it('rounds by the plan\'s currency (OMR keeps the baisa) and allows the naira cap', async () => {
        mockResults = [{ data: row({ amount: '8.125', currency_code: 'OMR' }), error: null }];
        await updateBigDay('row-1', { amount: 8.1254, dailyAmount: 2.0005, currencyCode: 'OMR' });
        expect(mockCalls[0].payload).toEqual({ amount: 8.125, daily_amount: 2.001, currency_code: 'OMR' });
        mockCalls.length = 0;
        mockResults = [{ data: row({ amount: '100000000.00', currency_code: 'NGN' }), error: null }];
        expect((await updateBigDay('row-1', { amount: 100_000_000, currencyCode: 'NGN' })).ok).toBe(true);
    });

    it('a label-only change needs no currency and does not touch the row\'s', async () => {
        mockResults = [{ data: row({ label: 'Dinner' }), error: null }];
        expect((await updateBigDay('row-1', { label: 'Dinner' } as never)).ok).toBe(true);
        expect(mockCalls[0].payload).toEqual({ label: 'Dinner' });
    });

    it('changing the amount after a home-currency change saves the row in the new currency, and the engine picks it up', async () => {
        mockResults = [{ data: row({ amount: '70.00', currency_code: 'USD' }), error: null }];
        const res = await updateBigDay('row-1', { amount: 70, dailyAmount: 27.5, normalDaily: 30, currencyCode: 'USD' });
        expect(mockCalls[0].payload).toEqual({ amount: 70, daily_amount: 27.5, normal_daily: 30, currency_code: 'USD' });
        expect(res.ok && res.row.currency_code).toBe('USD');
        expect(plannedDaysFromRows(res.ok ? [res.row] : [], 'USD')).toHaveLength(1);
    });
});

describe('updateBigDay: conditional on the row being unchanged (no lost update)', () => {
    const SEEN = '2026-09-18T10:00:00.123456+00:00';      // exactly as the database gave it: microseconds and all

    it('with expectedUpdatedAt the update only matches a row still carrying that updated_at, and hands the new one back', async () => {
        mockResults = [{ data: row({ amount: '75.00', updated_at: '2026-09-18T11:30:00.654321+00:00' }), error: null }];
        const res = await updateBigDay('row-1', { amount: 75, currencyCode: 'GBP', expectedUpdatedAt: SEEN });
        expect(res.ok && res.row.updated_at).toBe('2026-09-18T11:30:00.654321+00:00');
        expect(filterNames(mockCalls[0])).toEqual(expect.arrayContaining([
            'eq=id=row-1', 'eq=status=active', 'eq=kind=big_day', 'gte=day=2026-09-18', `eq=updated_at=${SEEN}`,
        ]));
        // The guard is a filter, never part of what is written.
        expect(mockCalls[0].payload).toEqual({ amount: 75, currency_code: 'GBP' });
        expect(mockCalls[0].cols).toContain('updated_at');
        expect(emit).toHaveBeenCalledWith('plan-changed');
    });

    it('zero rows updated (edited, cancelled or closed elsewhere since) is the distinct error "stale": nothing written, nobody told', async () => {
        mockResults = [{ data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } }];
        const res = await updateBigDay('row-1', { amount: 75, currencyCode: 'GBP', expectedUpdatedAt: SEEN });
        expect(res).toEqual({ ok: false, error: 'stale' });
        expect(emit).not.toHaveBeenCalled();
    });

    it('a real failure stays a plain failure even when guarded (only "no row" is stale)', async () => {
        mockResults = [{ data: null, error: { message: 'permission denied', code: '42501' } }];
        expect(await updateBigDay('row-1', { amount: 75, currencyCode: 'GBP', expectedUpdatedAt: SEEN })).toEqual({ ok: false, error: 'permission denied' });
    });

    it('without expectedUpdatedAt there is no updated_at filter and no row is not "stale" (older callers are unchanged)', async () => {
        mockResults = [{ data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } }];
        const res = await updateBigDay('row-1', { amount: 75, currencyCode: 'GBP' });
        expect(res.ok).toBe(false);
        expect(res.ok === false && res.error).not.toBe('stale');
        expect(filterNames(mockCalls[0]).some(f => f.startsWith('eq=updated_at='))).toBe(false);
    });

    it('a row that never had an updated_at (null) adds no filter', async () => {
        mockResults = [{ data: row(), error: null }];
        await updateBigDay('row-1', { amount: 75, currencyCode: 'GBP', expectedUpdatedAt: null });
        expect(filterNames(mockCalls[0]).some(f => f.startsWith('eq=updated_at='))).toBe(false);
    });
});

describe('cancelPlan', () => {
    it('status becomes cancelled (the row stays) and a cancelled big day is counted', async () => {
        mockResults = [{ data: row({ status: 'cancelled' }), error: null }];
        const res = await cancelPlan('row-1');
        expect(res.ok && res.row.status).toBe('cancelled');
        expect(mockCalls[0].op).toBe('update');
        expect(mockCalls[0].payload).toEqual({ status: 'cancelled' });
        expect(filterNames(mockCalls[0])).toEqual(expect.arrayContaining(['eq=id=row-1', 'eq=status=active']));
        expect(analytics.planDayCancelled).toHaveBeenCalledTimes(1);
        expect(emit).toHaveBeenCalledWith('plan-cancelled');
    });

    it('closing a comeback this way is not a cancelled DAY', async () => {
        mockResults = [{ data: row({ kind: 'comeback', day: '2026-09-18', ends_on: '2026-09-29', status: 'cancelled' }), error: null }];
        await cancelPlan('row-1');
        expect(analytics.planDayCancelled).not.toHaveBeenCalled();
        expect(emit).toHaveBeenCalledWith('plan-cancelled');
    });

    it('a plan that is not active (already closed, or not yours) fails quietly and tells nobody', async () => {
        mockResults = [
            { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } },
            { data: [], error: null },
        ];
        const res = await cancelPlan('row-1');
        expect(res.ok).toBe(false);
        expect(res.ok === false && res.error).not.toBe('past');
        expect(analytics.planDayCancelled).not.toHaveBeenCalled();
        expect(emit).not.toHaveBeenCalled();
    });

    const NO_ROW = { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } };

    it('the query itself only matches a big day dated the local today or later (a comeback has no such rule)', async () => {
        mockResults = [{ data: row({ status: 'cancelled' }), error: null }];
        await cancelPlan('row-1');
        expect(mockCalls[0].filters).toContainEqual(['or', 'kind.neq.big_day,day.gte.2026-09-18']);
    });

    it('a big day whose day is over is refused ("past"): nothing cancelled, nobody told, no cancelled-day event', async () => {
        mockResults = [NO_ROW, { data: [{ kind: 'big_day', day: '2026-09-17' }], error: null }];
        const res = await cancelPlan('row-1');
        expect(res).toEqual({ ok: false, error: 'past' });
        // One update that matched nothing, then a read to say why.
        expect(ops()).toEqual(['update:spend_plans', 'select:spend_plans']);
        expect(analytics.planDayCancelled).not.toHaveBeenCalled();
        expect(emit).not.toHaveBeenCalled();
    });

    it('across midnight: at 00:30 on the 19th the 18th is already history, so the query asks for the 19th on', async () => {
        jest.setSystemTime(new Date(2026, 8, 19, 0, 30, 0));
        mockResults = [NO_ROW, { data: [{ kind: 'big_day', day: '2026-09-18' }], error: null }];
        const res = await cancelPlan('row-1');
        expect(mockCalls[0].filters).toContainEqual(['or', 'kind.neq.big_day,day.gte.2026-09-19']);
        expect(res).toEqual({ ok: false, error: 'past' });
        expect(analytics.planDayCancelled).not.toHaveBeenCalled();
    });

    it('no row for a reason other than the day (a future plan, a comeback, a failed read) is not "past"', async () => {
        for (const why of [
            { data: [{ kind: 'big_day', day: '2026-09-20' }], error: null },
            { data: [{ kind: 'comeback', day: '2026-09-10' }], error: null },
            { data: null, error: { message: 'offline', code: '' } },
        ]) {
            mockCalls.length = 0;
            mockResults = [NO_ROW, why];
            const res = await cancelPlan('row-1');
            expect(res.ok).toBe(false);
            expect(res.ok === false && res.error).not.toBe('past');
        }
    });
});

describe('cancelPlan: conditional on the row being unchanged', () => {
    const SEEN = '2026-09-18T10:00:00.123456+00:00';
    const NO_ROW = { data: null, error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' } };

    it('with expectedUpdatedAt the cancel only matches a row still carrying that updated_at (a filter, never part of what is written)', async () => {
        mockResults = [{ data: row({ status: 'cancelled' }), error: null }];
        const res = await cancelPlan('row-1', SEEN);
        expect(res.ok && res.row.status).toBe('cancelled');
        expect(mockCalls[0].payload).toEqual({ status: 'cancelled' });
        expect(filterNames(mockCalls[0])).toEqual(expect.arrayContaining([
            'eq=id=row-1', 'eq=status=active', `eq=updated_at=${SEEN}`,
        ]));
        expect(analytics.planDayCancelled).toHaveBeenCalledTimes(1);
        expect(emit).toHaveBeenCalledWith('plan-cancelled');
    });

    it('no row matched (edited, cancelled or closed elsewhere since) and the day is not over: "stale", nothing cancelled, nobody told', async () => {
        // The update matched nothing; the cheap read for "was it the day?" says the plan is a future one.
        mockResults = [NO_ROW, { data: [{ kind: 'big_day', day: '2026-09-20' }], error: null }];
        const res = await cancelPlan('row-1', SEEN);
        expect(res).toEqual({ ok: false, error: 'stale' });
        expect(analytics.planDayCancelled).not.toHaveBeenCalled();
        expect(emit).not.toHaveBeenCalled();
    });

    it('stale also when the plan is gone entirely (the read-back finds nothing)', async () => {
        mockResults = [NO_ROW, { data: [], error: null }];
        expect(await cancelPlan('row-1', SEEN)).toEqual({ ok: false, error: 'stale' });
    });

    it('a big day whose day is over stays "past" even when guarded', async () => {
        mockResults = [NO_ROW, { data: [{ kind: 'big_day', day: '2026-09-17' }], error: null }];
        expect(await cancelPlan('row-1', SEEN)).toEqual({ ok: false, error: 'past' });
        expect(analytics.planDayCancelled).not.toHaveBeenCalled();
        expect(emit).not.toHaveBeenCalled();
    });

    it('a real failure stays a plain failure even when guarded (only "no row" is stale)', async () => {
        mockResults = [{ data: null, error: { message: 'permission denied', code: '42501' } }];
        expect(await cancelPlan('row-1', SEEN)).toEqual({ ok: false, error: 'permission denied' });
    });

    it('without expectedUpdatedAt there is no updated_at filter and no row is not "stale" (older callers are unchanged)', async () => {
        mockResults = [NO_ROW, { data: [], error: null }];
        const res = await cancelPlan('row-1');
        expect(res.ok === false && res.error).not.toBe('stale');
        expect(filterNames(mockCalls[0]).some(f => f.startsWith('eq=updated_at='))).toBe(false);
    });

    it('a row that never had an updated_at (null) adds no filter', async () => {
        mockResults = [{ data: row({ status: 'cancelled' }), error: null }];
        await cancelPlan('row-1', null);
        expect(filterNames(mockCalls[0]).some(f => f.startsWith('eq=updated_at='))).toBe(false);
    });
});

describe('startComeback', () => {
    const start = {
        startDay: '2026-09-18', endsOn: '2026-09-29', over: 15, dailyAmount: 28.75, normalDaily: 30,
        currencyCode: 'GBP', source: 'toast' as const,
    };
    const comebackRow = row({ id: 'cb-1', kind: 'comeback', day: '2026-09-18', ends_on: '2026-09-29', amount: '15.00', daily_amount: '28.75', label: null, source: 'toast' });

    it('is ONE database call (the RPC closes the older comebacks and inserts the new one in one transaction)', async () => {
        mockResults = [{ data: comebackRow, error: null }];
        const res = await startComeback(start);
        expect(res.ok && res.row).toMatchObject({ id: 'cb-1', kind: 'comeback', amount: 15, daily_amount: 28.75 });
        expect(ops()).toEqual(['rpc:start_spend_comeback']);
        expect(mockCalls[0].payload).toEqual({
            p_day: '2026-09-18', p_ends_on: '2026-09-29', p_amount: 15, p_daily_amount: 28.75, p_normal_daily: 30,
            p_currency_code: 'GBP', p_source: 'toast',
        });
        expect(analytics.comebackStarted).toHaveBeenCalledTimes(1);
        expect(emit).toHaveBeenCalledWith('comeback-started');
    });

    it('never does the two-step insert-then-update from the client any more', async () => {
        mockResults = [{ data: comebackRow, error: null }];
        await startComeback(start);
        expect(mockCalls.some(c => c.op === 'insert' || c.op === 'update')).toBe(false);
    });

    it('accepts the row as a one-element array too, and a retry returns the existing row as ok', async () => {
        mockResults = [{ data: [comebackRow], error: null }];
        const res = await startComeback(start);
        expect(res.ok && res.row.id).toBe('cb-1');
    });

    it('a start that really started something carries no alreadyRunning flag', async () => {
        mockResults = [{ data: comebackRow, error: null }];
        const res = await startComeback(start);
        expect(res.ok && res.alreadyRunning).toBeUndefined();
        // The idempotent retry (same day) is the same row, not a different comeback.
        mockResults = [{ data: [comebackRow], error: null }];
        const retry = await startComeback(start);
        expect(retry.ok && retry.alreadyRunning).toBeUndefined();
    });

    it('the database kept a comeback that is RUNNING (a different day comes back): alreadyRunning, no start counted, dashboard refreshed', async () => {
        // The RPC refuses to close a comeback that covers today: it hands that row back unchanged.
        const running = row({ id: 'cb-running', kind: 'comeback', day: '2026-09-16', ends_on: '2026-09-29', amount: '12.00', daily_amount: '27.00', label: null, source: 'hero' });
        mockResults = [{ data: running, error: null }];
        const res = await startComeback(start);
        expect(res).toMatchObject({ ok: true, alreadyRunning: true, row: { id: 'cb-running', day: '2026-09-16' } });
        expect(ops()).toEqual(['rpc:start_spend_comeback']);
        // Nothing was started: no comeback_started. The caller's view was behind, so the hero refetches.
        expect(analytics.comebackStarted).not.toHaveBeenCalled();
        expect(emit).toHaveBeenCalledWith('comeback-started');
    });

    it('a concurrent start for a DIFFERENT day that won the index: read back as alreadyRunning too', async () => {
        mockResults = [
            { data: null, error: { message: 'duplicate key value', code: '23505' } },
            { data: [row({ id: 'cb-winner', kind: 'comeback', day: '2026-09-19', ends_on: '2026-09-29', amount: '9.00', label: null })], error: null },
        ];
        const res = await startComeback(start);
        expect(res).toMatchObject({ ok: true, alreadyRunning: true, row: { id: 'cb-winner' } });
        expect(analytics.comebackStarted).not.toHaveBeenCalled();
    });

    it('a failed start reports the error and tells nobody (the previous comeback is untouched: nothing else was called)', async () => {
        mockResults = [{ data: null, error: { message: 'permission denied', code: '42501' } }];
        const res = await startComeback(start);
        expect(res).toEqual({ ok: false, error: 'permission denied' });
        expect(ops()).toEqual(['rpc:start_spend_comeback']);
        expect(analytics.comebackStarted).not.toHaveBeenCalled();
        expect(emit).not.toHaveBeenCalled();
    });

    it('a concurrent start that wins the unique index (23505): the active comeback is read back and returned as ok', async () => {
        mockResults = [
            { data: null, error: { message: 'duplicate key value violates unique constraint "spend_plans_one_active_comeback"', code: '23505' } },
            { data: [comebackRow], error: null },
        ];
        const res = await startComeback(start);
        expect(res.ok && res.row.id).toBe('cb-1');
        expect(ops()).toEqual(['rpc:start_spend_comeback', 'select:spend_plans']);
        expect(filterNames(mockCalls[1])).toEqual(expect.arrayContaining(['eq=kind=comeback', 'eq=status=active']));
        expect(emit).toHaveBeenCalledWith('comeback-started');
        // This call started nothing: the winner already counted its own start.
        expect(analytics.comebackStarted).not.toHaveBeenCalled();
    });

    it('a 23505 with nothing to read back is a failure, not a pretend success', async () => {
        mockResults = [
            { data: null, error: { message: 'duplicate key value', code: '23505' } },
            { data: [], error: null },
        ];
        expect((await startComeback(start)).ok).toBe(false);
        expect(emit).not.toHaveBeenCalled();
    });

    it('rounds and caps by the currency: OMR keeps the baisa, a naira comeback may be large', async () => {
        mockResults = [{ data: comebackRow, error: null }];
        await startComeback({ ...start, currencyCode: 'OMR', over: 4.5678, dailyAmount: 9.8765, normalDaily: 10.0004 });
        expect(mockCalls[0].payload).toMatchObject({ p_amount: 4.568, p_daily_amount: 9.877, p_normal_daily: 10, p_currency_code: 'OMR' });
        mockCalls.length = 0;
        mockResults = [{ data: comebackRow, error: null }];
        expect((await startComeback({ ...start, currencyCode: 'NGN', over: 50_000_000, dailyAmount: 100_000_000 })).ok).toBe(true);
    });

    it.each([
        ['a range that ends before it starts', { endsOn: '2026-09-17' }],
        ['an unreadable day', { startDay: 'soon' }],
        ['a NaN deal', { dailyAmount: Number.NaN }],
        ['a zero deal', { dailyAmount: 0 }],
        ['a negative overspend', { over: -1 }],
        ['a zero overspend', { over: 0 }],
        ['an overspend over the cap', { over: 1_000_001 }],
        ['a deal over the naira cap', { currencyCode: 'NGN', dailyAmount: 100_000_001 }],
        ['no currency', { currencyCode: '' }],
    ])('rejects %s', async (_label, over) => {
        expect((await startComeback({ ...start, ...over })).ok).toBe(false);
        expect(mockCalls).toHaveLength(0);
    });

    it('never throws: a dropped connection is { ok: false }', async () => {
        mockThrowOnFrom = true;
        await expect(startComeback(start)).resolves.toEqual({ ok: false, error: 'network down' });
    });
});

describe('markDone', () => {
    it('closes the plan as done; a finished comeback reports its tally', async () => {
        mockResults = [{ data: row({ kind: 'comeback', day: '2026-09-18', ends_on: '2026-09-29', status: 'done' }), error: null }];
        const res = await markDone('row-1', { kept: 11, total: 13 });
        expect(res.ok && res.row.status).toBe('done');
        expect(mockCalls[0].payload).toEqual({ status: 'done' });
        expect(analytics.comebackFinished).toHaveBeenCalledWith({ kept: 11, total: 13 });
        expect(emit).toHaveBeenCalledWith('plan-done');
    });

    it('no tally, no event; a big day never fires comeback_finished', async () => {
        mockResults = [{ data: row({ kind: 'comeback', day: '2026-09-18', ends_on: '2026-09-29', status: 'done' }), error: null }];
        await markDone('row-1');
        expect(analytics.comebackFinished).not.toHaveBeenCalled();
        mockCalls.length = 0;
        mockResults = [{ data: row({ status: 'done' }), error: null }];
        await markDone('row-1', { kept: 1, total: 1 });
        expect(analytics.comebackFinished).not.toHaveBeenCalled();
    });

    it('the tally is whole, non-negative numbers (never an amount)', async () => {
        mockResults = [{ data: row({ kind: 'comeback', day: '2026-09-18', ends_on: '2026-09-29', status: 'done' }), error: null }];
        await markDone('row-1', { kept: 10.7, total: -2 });
        expect(analytics.comebackFinished).toHaveBeenCalledWith({ kept: 10, total: 0 });
    });
});


describe('planBigDay: final review confirmation boundary', () => {
    const seen = { id: 'row-1', updated_at: '2026-09-18T10:00:00.123456+00:00' };

    it('a plan found after the caller confirmed an empty date is stale, never an update', async () => {
        mockResults = [{ data: [row({ updated_at: seen.updated_at })], error: null }];
        const res = await planBigDay({ ...input, expectedPlan: null } as Parameters<typeof planBigDay>[0]);
        expect(res).toEqual({ ok: false, error: 'stale' });
        expect(ops()).toEqual(['select:spend_plans']);
        expect(emit).not.toHaveBeenCalled();
    });

    it('an existing plan edited since the caller read it is stale, even if its amount did not change', async () => {
        mockResults = [{ data: [row({ updated_at: '2026-09-18T11:00:00Z', label: 'New label' })], error: null }];
        const res = await planBigDay({ ...input, expectedPlan: seen } as Parameters<typeof planBigDay>[0]);
        expect(res).toEqual({ ok: false, error: 'stale' });
        expect(ops()).toEqual(['select:spend_plans']);
    });

    it('an edit after the store read is refused by the database version filter', async () => {
        mockResults = [{ data: [row({ updated_at: seen.updated_at })], error: null }, { data: null, error: { code: 'PGRST116', message: 'no rows' } }];
        const res = await planBigDay({ ...input, expectedPlan: seen } as Parameters<typeof planBigDay>[0]);
        expect(res).toEqual({ ok: false, error: 'stale' });
        expect(filterNames(mockCalls[1])).toContain(`eq=updated_at=${seen.updated_at}`);
    });
});


describe('planBigDay: confirmed existing rows', () => {
    const seen = { id: 'row-1', updated_at: '2026-09-18T10:00:00.123456+00:00' };

    it('a confirmed plan removed before the store read is not recreated silently', async () => {
        mockResults = [{ data: [], error: null }];
        expect(await planBigDay({ ...input, expectedPlan: seen })).toEqual({ ok: false, error: 'stale' });
        expect(ops()).toEqual(['select:spend_plans']);
    });

    it('an unchanged confirmed plan is updated with its exact database timestamp', async () => {
        mockResults = [{ data: [row({ updated_at: seen.updated_at })], error: null }, { data: row({ amount: 75 }), error: null }];
        const result = await planBigDay({ ...input, amount: 75, expectedPlan: seen });
        expect(result.ok && result.row.amount).toBe(75);
        expect(filterNames(mockCalls[1])).toContain(`eq=updated_at=${seen.updated_at}`);
    });
});

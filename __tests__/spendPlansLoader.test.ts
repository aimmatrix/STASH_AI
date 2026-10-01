// The one read of `spend_plans` (lib/spendPlansLoader.ts) and how the engine's
// shared loader (lib/safeToSpendInputs.ts) feeds the plans into the figure.
//
// The failure policy is the headline (review 2026-10-01): a MISSING TABLE (a client
// ahead of its database) is "no plans" and the plain number; ANY OTHER failure — an RLS
// or grant error, a timeout, a dropped connection — FAILS CLOSED and throws, exactly like
// the transactions / subscriptions reads next to it. A plan is a bigger day ahead that
// the other days pay for: reading "no plans" on a day with a £60 plan ahead would
// OVERSTATE an ordinary day's number.

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: jest.fn(async () => ({ goals: [], prefs: new Map() })),
}));

import { normalizeSpendPlanRow, SPEND_PLAN_COLUMNS, spendPlansSinceKey } from '../lib/spendPlans';
import { isMissingTableError, loadActiveSpendPlans } from '../lib/spendPlansLoader';
import { computeSafeToSpend, fetchPlanHistoryTransactions, loadSafeToSpendInputs, STS_TXN_COLUMNS } from '../lib/safeToSpendInputs';

const NOW = new Date(2026, 8, 18, 12, 0, 0);       // 18 Sep 2026; profile below: pay_day 1 → 13 days left

type Result = { data?: unknown; error?: { message: string; code?: string } | null };
interface Mock {
    client: { from: jest.Mock };
    calls: Record<string, [string, ...unknown[]][]>;
    selects: Record<string, string[]>;
}

function makeClient(results: Record<string, Result | (() => Promise<Result>)>): Mock {
    const calls: Mock['calls'] = {};
    const selects: Mock['selects'] = {};
    const from = jest.fn((table: string) => {
        const next = (): Promise<Result> => {
            const r = results[table];
            if (typeof r === 'function') return r();
            return Promise.resolve(r ?? { data: [], error: null });
        };
        const chain: any = {};
        for (const m of ['select', 'eq', 'gte', 'lt', 'order', 'neq', 'is', 'or', 'limit']) {
            chain[m] = jest.fn((...args: unknown[]) => {
                (calls[table] ??= []).push([m, ...args]);
                if (m === 'select') (selects[table] ??= []).push(String(args[0]));
                return chain;
            });
        }
        chain.single = jest.fn(() => next());
        chain.maybeSingle = jest.fn(() => Promise.resolve({ data: null, error: null }));
        chain.then = (res: any, rej: any) => next().then(res, rej);
        return chain;
    });
    return { client: { from }, calls, selects };
}

const planRow = (over: Record<string, unknown> = {}) => ({
    id: 'p1', kind: 'big_day', day: '2026-09-18', ends_on: null, amount: '60.00', daily_amount: null, normal_daily: null,
    label: 'Night out', currency_code: 'GBP', source: 'manual', status: 'active', ...over,
});

describe('loadActiveSpendPlans', () => {
    it('reads this user\'s ACTIVE rows from the last 40 days, oldest first, with the shared column list', async () => {
        const m = makeClient({ spend_plans: { data: [planRow()], error: null } });
        const rows = await loadActiveSpendPlans(m.client, 'user-1', NOW);
        expect(rows).toHaveLength(1);
        expect(m.selects.spend_plans).toEqual([SPEND_PLAN_COLUMNS]);
        const calls = m.calls.spend_plans;
        expect(calls).toEqual(expect.arrayContaining([
            ['eq', 'user_id', 'user-1'],
            ['eq', 'status', 'active'],
            ['gte', 'day', spendPlansSinceKey(NOW)],
        ]));
        expect(spendPlansSinceKey(NOW)).toBe('2026-08-09');
    });

    it('coerces numeric strings and drops rows it cannot use', async () => {
        const m = makeClient({ spend_plans: { data: [planRow(), planRow({ id: 'bad', day: 'nope' }), null, planRow({ id: 'p2', amount: 12.5, day: '2026-09-20' })], error: null } });
        const rows = await loadActiveSpendPlans(m.client, 'user-1', NOW);
        expect(rows.map(r => [r.id, r.amount])).toEqual([['p1', 60], ['p2', 12.5]]);
    });

    it.each([
        ['a missing table (migration not applied yet)', { error: { message: 'Could not find the table \'public.spend_plans\' in the schema cache', code: 'PGRST205' } }],
        ['postgres undefined_table', { error: { message: 'relation "public.spend_plans" does not exist', code: '42P01' } }],
        ['a relation error with no code', { error: { message: 'relation "public.spend_plans" does not exist' } }],
        ['a schema-cache miss with no code', { error: { message: 'Could not find the table in the schema cache' } }],
    ])('a MISSING TABLE (%s) reads as no plans, with a warning', async (_label, result) => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        const m = makeClient({ spend_plans: { data: null, ...result } });
        await expect(loadActiveSpendPlans(m.client, 'user-1', NOW)).resolves.toEqual([]);
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });

    it.each([
        ['an RLS / permission error', { error: { message: 'permission denied for table spend_plans', code: '42501' } }],
        ['a statement timeout', { error: { message: 'canceling statement due to statement timeout', code: '57014' } }],
        ['a server error', { error: { message: 'internal error', code: 'XX000' } }],
        ['an error with no code', { error: { message: 'FetchError: network request failed' } }],
        ['a missing COLUMN (not a missing table)', { error: { message: 'column spend_plans.status does not exist', code: '42703' } }],
        ['a missing column in the schema cache (PGRST204)', { error: { message: "Could not find the 'x' column of 'spend_plans' in the schema cache", code: 'PGRST204' } }],
    ])('ANY OTHER error (%s) FAILS CLOSED: it throws, so a plan ahead is never read as "none"', async (_label, result) => {
        const m = makeClient({ spend_plans: { data: null, ...result } });
        await expect(loadActiveSpendPlans(m.client, 'user-1', NOW)).rejects.toThrow(/plans read failed/);
    });

    it('a rejected request (a dropped connection) and a client that throws both fail closed', async () => {
        const rejecting = makeClient({ spend_plans: () => Promise.reject(new Error('Network request failed')) });
        await expect(loadActiveSpendPlans(rejecting.client, 'user-1', NOW)).rejects.toThrow('Network request failed');
        await expect(loadActiveSpendPlans({ from: () => { throw new Error('boom'); } }, 'user-1', NOW)).rejects.toThrow('boom');
    });

    it('isMissingTableError: the table codes and messages, nothing broader', () => {
        expect(isMissingTableError({ code: '42P01' })).toBe(true);
        expect(isMissingTableError({ code: 'PGRST205' })).toBe(true);
        expect(isMissingTableError({ message: 'relation "x" does not exist' })).toBe(true);
        expect(isMissingTableError({ message: 'Could not find the table \'public.x\' in the schema cache' })).toBe(true);
        expect(isMissingTableError({ code: '42501', message: 'permission denied for table spend_plans' })).toBe(false);
        expect(isMissingTableError({ code: '42703', message: 'column x does not exist' })).toBe(false);
        // A missing COLUMN says "relation" / "schema cache" too, but it is not a missing table.
        expect(isMissingTableError({ code: 'PGRST204', message: "Could not find the 'x' column of 'spend_plans' in the schema cache" })).toBe(false);
        expect(isMissingTableError({ code: '42703', message: 'column "status" of relation "spend_plans" does not exist' })).toBe(false);
        expect(isMissingTableError(null)).toBe(false);
        expect(isMissingTableError(undefined)).toBe(false);
    });
});

describe('loadSafeToSpendInputs with plans', () => {
    const profile = {
        monthly_income: 2000, monthly_budget: 900, currency_code: 'GBP', pay_frequency: 'monthly', pay_day: 1,
        next_payday: null, working_days_only: false, stretch_horizon_days: 30, manual_wallet_balance: 0, wallet_balance: 0,
    };
    const base = (over: Record<string, Result | (() => Promise<Result>)> = {}) => ({
        profiles: { data: profile, error: null },
        subscriptions: { data: [], error: null },
        bank_accounts: { data: [], error: null },
        transactions: { data: [], error: null },
        spend_plans: { data: [], error: null },
        ...over,
    });

    it('no plans (or no TABLE): the figure is the plain one, byte for byte', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        const none = await loadSafeToSpendInputs(makeClient(base()).client, 'u', { now: NOW });
        const missing = await loadSafeToSpendInputs(
            makeClient(base({ spend_plans: { data: null, error: { message: 'no table', code: '42P01' } } })).client, 'u', { now: NOW });
        expect(none.plannedDays).toEqual([]);
        expect(computeSafeToSpend(missing, NOW)).toEqual(computeSafeToSpend(none, NOW));
        expect(missing.spendPlans).toEqual([]);
        warn.mockRestore();
    });

    it('active home-currency big days become plannedDays and move the number; the raw rows ride along', async () => {
        const rows = [
            planRow({ id: 'today', day: '2026-09-18', amount: '60.00' }),
            planRow({ id: 'eur', day: '2026-09-20', amount: '500.00', currency_code: 'EUR' }),
            planRow({ id: 'yesterday', day: '2026-09-17', amount: '40.00' }),
            planRow({ id: 'cb', kind: 'comeback', day: '2026-09-10', ends_on: '2026-09-29', amount: '15.00', daily_amount: '20.00', label: null }),
            planRow({ id: 'cb-old', kind: 'comeback', day: '2026-08-20', ends_on: '2026-08-31', amount: '10.00', daily_amount: '20.00', label: null }),
        ];
        const inputs = await loadSafeToSpendInputs(makeClient(base({ spend_plans: { data: rows, error: null } })).client, 'u', { now: NOW });
        // The comeback and the foreign-currency day are NOT plannedDays.
        expect(inputs.plannedDays?.map(p => p.id).sort()).toEqual(['today', 'yesterday']);
        expect(inputs.spendPlans).toHaveLength(5);
        expect(inputs.activeComeback?.id).toBe('cb');
        expect(inputs.yesterdayBigDay?.id).toBe('yesterday');
        const planned = computeSafeToSpend(inputs, NOW);
        const plain = computeSafeToSpend({ ...inputs, plannedDays: [] }, NOW);
        expect(planned.dailyAllowance).toBeCloseTo(60, 8);
        expect(plain.dailyAllowance).toBeCloseTo(30, 8);
        expect(planned.plannedToday?.id).toBe('today');
    });

    it('a failed TRANSACTIONS read still throws (fail closed is unchanged)', async () => {
        const m = makeClient(base({ transactions: { data: null, error: { message: 'timeout' } } }));
        await expect(loadSafeToSpendInputs(m.client, 'u', { now: NOW })).rejects.toThrow(/transactions read failed/);
    });

    it('a failed PLANS read (anything but a missing table) throws too: no plain number on a day that may have a plan ahead', async () => {
        const m = makeClient(base({ spend_plans: { data: null, error: { message: 'permission denied for table spend_plans', code: '42501' } } }));
        await expect(loadSafeToSpendInputs(m.client, 'u', { now: NOW })).rejects.toThrow(/plans read failed/);
        const rejecting = makeClient(base({ spend_plans: () => Promise.reject(new Error('Network request failed')) }));
        await expect(loadSafeToSpendInputs(rejecting.client, 'u', { now: NOW })).rejects.toThrow('Network request failed');
    });
});

// The comeback's earlier days and yesterday's big day can sit BEFORE the loader's own
// transaction window (here: the 1st is today, so the window starts today and the whole
// comeback is "history"). Every plan-state consumer outside the dashboard — the comeback
// sheet, the toast, Atlas — must see them, or a day before the window reads £0 and 'kept'.
describe('plan history: the comeback\'s days before the loader\'s window', () => {
    const FIRST = new Date(2026, 9, 1, 12, 0, 0);            // Thu 1 Oct 2026, the 1st
    const profile = {
        monthly_income: 2000, monthly_budget: 900, currency_code: 'GBP', pay_frequency: 'monthly', pay_day: 1,
        next_payday: null, working_days_only: false, stretch_horizon_days: 30, manual_wallet_balance: 0, wallet_balance: 0,
    };
    const comeback = planRow({ id: 'cb', kind: 'comeback', day: '2026-09-25', ends_on: '2026-10-10', amount: '20.00', daily_amount: '25.00', label: null });
    const spendRow = (iso: string, amount: number) => ({ amount: -amount, category: 'Food', created_at: iso, currency_code: 'GBP' });

    /** A client whose transactions answer by their created_at bounds, like the database does. */
    function client(plans: unknown[], txns: ReturnType<typeof spendRow>[], failOlder = false) {
        const queries: { cols: string; gte?: string; lt?: string; ltAmount?: number }[] = [];
        const from = (table: string) => {
            if (table !== 'transactions') {
                const chain: any = {};
                for (const m of ['select', 'eq', 'gte', 'lt', 'order', 'neq', 'is', 'or', 'limit']) chain[m] = () => chain;
                const data = table === 'spend_plans' ? plans : table === 'profiles' ? profile : [];
                chain.single = () => Promise.resolve({ data: table === 'profiles' ? profile : null, error: null });
                chain.maybeSingle = () => Promise.resolve({ data: null, error: null });
                chain.then = (res: any, rej: any) => Promise.resolve({ data, error: null }).then(res, rej);
                return chain;
            }
            const q: (typeof queries)[number] = { cols: '' };
            queries.push(q);
            const chain: any = {};
            chain.select = (cols: string) => { q.cols = cols; return chain; };
            chain.eq = () => chain;
            chain.order = () => chain;
            chain.is = () => chain;
            chain.limit = () => chain;
            chain.gte = (col: string, v: string) => { if (col === 'created_at') q.gte = v; return chain; };
            chain.lt = (col: string, v: unknown) => { if (col === 'created_at') q.lt = String(v); else q.ltAmount = Number(v); return chain; };
            chain.then = (res: any, rej: any) => {
                if (failOlder && q.lt) return Promise.resolve({ data: null, error: { message: 'timeout', code: '57014' } }).then(res, rej);
                const rows = txns.filter(t => (!q.gte || t.created_at >= q.gte) && (!q.lt || t.created_at < q.lt));
                return Promise.resolve({ data: rows, error: null }).then(res, rej);
            };
            return chain;
        };
        return { client: { from } as { from: (t: string) => any }, queries };
    }

    const txns = [spendRow(new Date(2026, 8, 27, 20).toISOString(), 60), spendRow(new Date(2026, 9, 1, 9).toISOString(), 4)];

    it('fetches only the rows before the window (comeback start → window start), the engine\'s own rows untouched', async () => {
        const c = client([comeback], txns);
        const inputs = await loadSafeToSpendInputs(c.client, 'u', { now: FIRST });
        const older = c.queries.filter(q => q.lt !== undefined);
        expect(older).toHaveLength(1);
        expect(older[0].cols).toBe(STS_TXN_COLUMNS);
        expect(older[0].gte).toBe(new Date(2026, 8, 25).toISOString());          // the comeback's first day, local midnight
        expect(older[0].lt).toBe(c.queries.find(q => q.lt === undefined)!.gte);   // exactly where the main window starts
        expect(older[0].ltAmount).toBe(0);                                        // spend rows only, like the main read
        // The earlier day's £60 is in the plan history — and NOT in the engine's own transactions.
        expect(inputs.planHistory?.complete).toBe(true);
        expect(inputs.planHistory?.transactions.map(t => t.amount)).toEqual([-60]);
        expect(inputs.transactions.map(t => t.amount)).toEqual([-4]);
    });

    it('nothing is fetched when the window already reaches back far enough, or when no plan needs older days', async () => {
        const mid = new Date(2026, 8, 28, 12, 0, 0);                              // window starts on the 1st of Sep
        const a = client([comeback], txns);
        const early = await loadSafeToSpendInputs(a.client, 'u', { now: mid });
        expect(a.queries.filter(q => q.lt !== undefined)).toEqual([]);
        expect(early.planHistory).toEqual({ transactions: [], complete: true });
        const b = client([], txns);
        await loadSafeToSpendInputs(b.client, 'u', { now: FIRST });
        expect(b.queries.filter(q => q.lt !== undefined)).toEqual([]);
    });

    it('yesterday\'s big day counts too (the morning-after result needs yesterday\'s spend)', async () => {
        const c = client([planRow({ id: 'y', day: '2026-09-30', amount: '40.00' })], [spendRow(new Date(2026, 8, 30, 21).toISOString(), 31)]);
        const inputs = await loadSafeToSpendInputs(c.client, 'u', { now: FIRST });
        expect(inputs.planHistory?.transactions.map(t => t.amount)).toEqual([-31]);
    });

    it('a failed older read fails OPEN but says so (complete: false): the plan state withholds the tally', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        const c = client([comeback], txns, true);
        const inputs = await loadSafeToSpendInputs(c.client, 'u', { now: FIRST });
        expect(inputs.planHistory).toEqual({ transactions: [], complete: false });
        expect(inputs.transactions.map(t => t.amount)).toEqual([-4]);                 // the figure itself is unaffected
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });

    it('fetchPlanHistoryTransactions never throws, even when the client does', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        const rows = [normalizeSpendPlanRow(planRow({ kind: 'comeback', day: '2026-09-25', ends_on: '2026-10-10', daily_amount: 25 }))!];
        const out = await fetchPlanHistoryTransactions(
            { from: () => { throw new Error('boom'); } }, 'u',
            { rows, now: FIRST, windowStart: new Date(2026, 9, 1) },
        );
        expect(out).toEqual({ transactions: [], complete: false });
        warn.mockRestore();
    });
});

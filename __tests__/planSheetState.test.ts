// lib/planSheetState.ts: the fresh read the plan sheet, the comeback sheet and the logged
// toast open with. It goes through the shared guarded loader (so its numbers are the
// hero's), derives the plan state from the SAME result at ONE `now`, and says why plans
// are not available instead of letting one quietly move a number the hero is not showing.

import { loadPlanSheetSnapshot, planUnsupportedReason } from '../lib/planSheetState';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/goalReserveLoader', () => ({
    loadGoalReserveInputs: jest.fn(async () => ({ goals: [], prefs: new Map() })),
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
const mockFetchRunway = jest.fn();
jest.mock('../lib/runwayStore', () => ({ fetchActiveRunway: (...args: unknown[]) => mockFetchRunway(...args) }));

const NOW = new Date(2026, 8, 18, 12, 0, 0);       // 18 Sep 2026; pay_day 1 → 13 days left, a flat £30 a day

type Result = { data?: unknown; error?: { message: string; code?: string } | null };
function makeClient(results: Record<string, Result>) {
    const from = jest.fn((table: string) => {
        const chain: any = {};
        for (const m of ['select', 'eq', 'gte', 'lt', 'order', 'neq', 'is', 'or', 'limit']) chain[m] = jest.fn(() => chain);
        const next = () => Promise.resolve(results[table] ?? { data: [], error: null });
        chain.single = jest.fn(() => next());
        chain.maybeSingle = jest.fn(() => Promise.resolve({ data: null, error: null }));
        chain.then = (res: any, rej: any) => next().then(res, rej);
        return chain;
    });
    return { from };
}

const profile = {
    monthly_income: 2000, monthly_budget: 900, currency_code: 'GBP', pay_frequency: 'monthly', pay_day: 1, next_payday: null,
    working_days_only: false, stretch_horizon_days: 30, manual_wallet_balance: 5000, wallet_balance: 5000,
};
const planRow = (over: Record<string, unknown> = {}) => ({
    id: 'p1', kind: 'big_day', day: '2026-09-20', ends_on: null, amount: '60.00', daily_amount: null, normal_daily: null,
    label: 'Night out', currency_code: 'GBP', source: 'manual', status: 'active', ...over,
});
const okResults = (over: Record<string, Result> = {}) => ({
    profiles: { data: profile, error: null },
    subscriptions: { data: [], error: null },
    bank_accounts: { data: [], error: null },
    transactions: { data: [], error: null },
    spend_plans: { data: [], error: null },
    ...over,
});

beforeEach(() => {
    jest.clearAllMocks();
    mockFetchRunway.mockResolvedValue(null);
});

describe('loadPlanSheetSnapshot', () => {
    it('returns the engine result, the plan state derived from it, and the home currency, all at one now', async () => {
        const snap = await loadPlanSheetSnapshot('u1', { now: NOW, client: makeClient(okResults({ spend_plans: { data: [planRow()], error: null } })) });
        expect(snap.now).toBe(NOW);
        expect(snap.supported).toBe(true);
        expect(snap.reason).toBeNull();
        expect(snap.currencyCode).toBe('GBP');
        expect(snap.minorUnitFactor).toBe(100);
        expect(snap.result.payCycle.daysRemaining).toBe(13);
        // The plan reached the engine AND the state, from the same rows.
        expect(snap.inputs.plannedDays?.map(p => p.amount)).toEqual([60]);
        expect(snap.state.plansAhead.map(p => p.amount)).toEqual([60]);
        expect(snap.state.allowanceWithoutPlans).toBe(snap.result.allowanceWithoutPlans);
        expect(snap.result.dailyAllowance).toBeLessThan(snap.result.allowanceWithoutPlans);
        // The runway check is strict: a failed read must not pass as "no runway".
        expect(mockFetchRunway).toHaveBeenCalledWith('u1', true);
    });

    it('a missing plans table is no plans, not an error', async () => {
        const snap = await loadPlanSheetSnapshot('u1', {
            now: NOW, client: makeClient(okResults({ spend_plans: { data: null, error: { message: 'relation "spend_plans" does not exist', code: '42P01' } } })),
        });
        expect(snap.supported).toBe(true);
        expect(snap.state.plansAhead).toEqual([]);
        expect(snap.result.dailyAllowance).toBe(snap.result.allowanceWithoutPlans);
    });

    it('any OTHER failed plans read throws (fail closed): a plan ahead is never read as "none"', async () => {
        const client = makeClient(okResults({ spend_plans: { data: null, error: { message: 'permission denied for table spend_plans', code: '42501' } } }));
        await expect(loadPlanSheetSnapshot('u1', { now: NOW, client })).rejects.toThrow(/plans read failed/);
    });

    it('an active runway says plans are not available (the hero is showing the runway)', async () => {
        mockFetchRunway.mockResolvedValue({ id: 'rw' });
        const snap = await loadPlanSheetSnapshot('u1', { now: NOW, client: makeClient(okResults()) });
        expect(snap).toMatchObject({ supported: false, reason: 'runway' });
    });

    it('a failed runway read is an error, never a quiet "no runway"', async () => {
        mockFetchRunway.mockRejectedValue(new Error('offline'));
        await expect(loadPlanSheetSnapshot('u1', { now: NOW, client: makeClient(okResults()) })).rejects.toThrow('offline');
    });

    it('a failed critical read (transactions) throws, like the hero\'s own loader', async () => {
        const client = makeClient(okResults({ transactions: { data: null, error: { message: 'boom' } } }));
        await expect(loadPlanSheetSnapshot('u1', { now: NOW, client })).rejects.toThrow(/transactions read failed/);
    });

    it('no payday (stretch mode) says plans are not available', async () => {
        const stretch = { ...profile, pay_frequency: 'irregular', monthly_income: null, monthly_budget: 0 };
        const snap = await loadPlanSheetSnapshot('u1', { now: NOW, client: makeClient(okResults({ profiles: { data: stretch, error: null } })) });
        expect(snap).toMatchObject({ supported: false, reason: 'stretch' });
    });

    it('the profile\'s currency wins; the caller\'s is only a fallback', async () => {
        const noCurrency = { ...profile, currency_code: null };
        const snap = await loadPlanSheetSnapshot('u1', { now: NOW, fallbackCurrency: 'EUR', client: makeClient(okResults({ profiles: { data: noCurrency, error: null } })) });
        expect(snap.currencyCode).toBe('EUR');
    });
});

// A comeback that began before the loader's transaction window (the 1st is today, so the
// window starts today): its earlier days must reach the replay, or every one reads £0 / 'kept'.
describe('loadPlanSheetSnapshot: the comeback\'s days before the window', () => {
    const FIRST = new Date(2026, 9, 1, 12, 0, 0);                       // Thu 1 Oct 2026, the 1st
    const comeback = planRow({ id: 'cb', kind: 'comeback', day: '2026-09-27', ends_on: '2026-10-10', amount: '20.00', daily_amount: '10.00', label: null });
    const rows = [
        { amount: -60, category: 'Food', created_at: new Date(2026, 8, 28, 20).toISOString(), currency_code: 'GBP' },   // 28 Sep: £60 vs ~£10
        { amount: -3, category: 'Food', created_at: new Date(2026, 9, 1, 9).toISOString(), currency_code: 'GBP' },
    ];

    function boundedClient(failOlder: boolean) {
        return {
            from: (table: string) => {
                const q: { gte?: string; lt?: string } = {};
                const chain: any = {};
                for (const m of ['select', 'eq', 'neq', 'is', 'or', 'order', 'limit']) chain[m] = () => chain;
                chain.gte = (col: string, v: string) => { if (col === 'created_at') q.gte = v; return chain; };
                chain.lt = (col: string, v: string) => { if (col === 'created_at') q.lt = v; return chain; };
                const data = table === 'profiles' ? profile : table === 'spend_plans' ? [comeback] : [];
                chain.single = () => Promise.resolve({ data: table === 'profiles' ? profile : null, error: null });
                chain.maybeSingle = () => Promise.resolve({ data: null, error: null });
                chain.then = (res: any, rej: any) => {
                    if (table === 'transactions') {
                        if (failOlder && q.lt) return Promise.resolve({ data: null, error: { message: 'timeout', code: '57014' } }).then(res, rej);
                        return Promise.resolve({ data: rows.filter(t => (!q.gte || t.created_at >= q.gte) && (!q.lt || t.created_at < q.lt)), error: null }).then(res, rej);
                    }
                    return Promise.resolve({ data, error: null }).then(res, rej);
                };
                return chain;
            },
        };
    }

    it('counts the earlier days: the £60 day (28 Sep) is missed, the days before and after it are kept', async () => {
        const snap = await loadPlanSheetSnapshot('u1', { now: FIRST, client: boundedClient(false) });
        expect(snap.inputs.planHistory?.complete).toBe(true);
        expect(snap.state.comebackProgress).toMatchObject({ started: true, finished: false, dayIndex: 5, totalDays: 14, missed: 1, kept: 3 });
        expect(snap.state.comebackProgress?.tallyKnown).toBeUndefined();
    });

    it('if the older read fails the tally is withheld, never counted over days that read as £0', async () => {
        const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
        const snap = await loadPlanSheetSnapshot('u1', { now: FIRST, client: boundedClient(true) });
        expect(snap.inputs.planHistory?.complete).toBe(false);
        expect(snap.state.comebackProgress).toMatchObject({ started: true, dayIndex: 5, totalDays: 14, tallyKnown: false, kept: 0, missed: 0, dots: [] });
        expect(snap.supported).toBe(true);                                   // the figure itself is unaffected
        warn.mockRestore();
    });
});

describe('planUnsupportedReason', () => {
    const ok = { isStretchMode: false, hasActiveRunway: false, allowanceWithoutPlans: 30 };
    it('supported when there is a payday, no runway and a daily number', () => {
        expect(planUnsupportedReason(ok)).toBeNull();
    });
    it('a runway outranks everything; stretch mode next; then no daily number', () => {
        expect(planUnsupportedReason({ ...ok, hasActiveRunway: true, isStretchMode: true, allowanceWithoutPlans: 0 })).toBe('runway');
        expect(planUnsupportedReason({ ...ok, isStretchMode: true, allowanceWithoutPlans: 0 })).toBe('stretch');
        expect(planUnsupportedReason({ ...ok, allowanceWithoutPlans: 0 })).toBe('no_budget');
    });
    it('a plan that already exists can still be changed or cancelled with no daily number', () => {
        expect(planUnsupportedReason({ ...ok, allowanceWithoutPlans: 0, hasPlans: true })).toBeNull();
    });
});

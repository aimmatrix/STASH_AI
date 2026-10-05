// lib/spendPlanStore.ts records, on this device, WHEN the user's plans last changed
// (lib/planChangedMarker) after every SUCCESSFUL write, and before it tells the
// dashboard to refetch: a failed Home refresh then knows an older cached snapshot
// cannot include the plan (hooks/useDashboardData; __tests__/dashboardPlanChangeStale).
// A failed or refused write records nothing, and recording can never fail the write.

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));
jest.mock('../lib/analytics', () => ({
    Analytics: { planDayCreated: jest.fn(), planDayCancelled: jest.fn(), comebackStarted: jest.fn(), comebackFinished: jest.fn() },
}));

type Result = { data?: unknown; error?: { message: string; code?: string } | null };
let mockResults: Result[] = [];
let mockSessionUser: string | null = 'user-1';
let mockSessionThrows = false;
const mockOrder: string[] = [];

const mockNext = (): Result =>
    mockResults.length > 1 ? (mockResults.shift() as Result) : mockResults[0] ?? { data: [], error: null };

jest.mock('../lib/offlineEvents', () => ({
    emitDashboardInvalidate: (reason: string) => { mockOrder.push(`emit:${reason}`); },
}));
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getSession: async () => {
                if (mockSessionThrows) throw new Error('auth down');
                return { data: { session: mockSessionUser ? { user: { id: mockSessionUser } } : null } };
            },
        },
        rpc: () => Promise.resolve(mockNext()),
        from: () => {
            const b: any = {};
            for (const name of ['insert', 'update', 'select', 'eq', 'neq', 'gte', 'lt', 'or', 'order', 'limit']) {
                b[name] = () => b;
            }
            b.single = () => Promise.resolve(mockNext());
            b.then = (res: any, rej: any) => Promise.resolve(mockNext()).then(res, rej);
            return b;
        },
    },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as planChangedMarker from '../lib/planChangedMarker';
import { clearPlanChangedMarkers, getPlanChangedAt } from '../lib/planChangedMarker';
import { cancelPlan, markDone, planBigDay, startComeback, updateBigDay } from '../lib/spendPlanStore';

const row = (over: Record<string, unknown> = {}) => ({
    id: 'row-1', kind: 'big_day', day: '2026-09-20', ends_on: null, amount: '60.00', daily_amount: null, normal_daily: null,
    label: 'Night out', currency_code: 'GBP', source: 'atlas', status: 'active', created_at: '2026-09-18T10:00:00Z', ...over,
});
const comeback = (over: Record<string, unknown> = {}) => row({ id: 'cb-1', kind: 'comeback', day: '2026-09-19', ends_on: '2026-09-30', amount: '15.00', daily_amount: '8.00', ...over });

const REAL_TIMERS = ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'hrtime'] as const;
const TODAY = new Date(2026, 8, 18, 12, 0, 0);
const input = { day: '2026-09-20', amount: 60, label: 'Night out', currencyCode: 'GBP', source: 'atlas' as const };
const comebackInput = { startDay: '2026-09-19', endsOn: '2026-09-30', over: 15, dailyAmount: 8, currencyCode: 'GBP', source: 'comeback_sheet' as never };

beforeEach(async () => {
    jest.useFakeTimers({ now: TODAY, doNotFake: [...REAL_TIMERS] });
    mockResults = [];
    mockSessionUser = 'user-1';
    mockSessionThrows = false;
    mockOrder.length = 0;
    await clearPlanChangedMarkers();
});
afterEach(() => { jest.useRealTimers(); });

const marked = () => getPlanChangedAt('user-1');

describe('every successful plan write records when the plans changed', () => {
    it('planning a new date', async () => {
        mockResults = [{ data: [], error: null }, { data: row(), error: null }];
        expect((await planBigDay(input)).ok).toBe(true);
        expect(await marked()).toBe(TODAY.getTime());
    });

    it('re-planning an existing date', async () => {
        mockResults = [{ data: [row({ amount: '40.00' })], error: null }, { data: row(), error: null }];
        expect((await planBigDay(input)).ok).toBe(true);
        expect(await marked()).toBe(TODAY.getTime());
    });

    it('editing a plan', async () => {
        mockResults = [{ data: row({ amount: '75.00' }), error: null }];
        expect((await updateBigDay('row-1', { amount: 75, currencyCode: 'GBP' })).ok).toBe(true);
        expect(await marked()).toBe(TODAY.getTime());
    });

    it('cancelling a plan', async () => {
        mockResults = [{ data: row({ status: 'cancelled' }), error: null }];
        expect((await cancelPlan('row-1')).ok).toBe(true);
        expect(await marked()).toBe(TODAY.getTime());
    });

    it('starting a comeback', async () => {
        mockResults = [{ data: comeback(), error: null }];
        expect((await startComeback(comebackInput)).ok).toBe(true);
        expect(await marked()).toBe(TODAY.getTime());
    });

    it('closing a plan', async () => {
        mockResults = [{ data: comeback({ status: 'done' }), error: null }];
        expect((await markDone('cb-1')).ok).toBe(true);
        expect(await marked()).toBe(TODAY.getTime());
    });
});

describe('the marker is written BEFORE the dashboard is told to refetch', () => {
    it('so it is already there if that refetch fails', async () => {
        mockResults = [{ data: [], error: null }, { data: row(), error: null }];
        const realRecord = planChangedMarker.recordPlanChanged;
        const spy = jest.spyOn(planChangedMarker, 'recordPlanChanged').mockImplementation(async (...args) => {
            await realRecord(...args);
            mockOrder.push('marker');
        });
        try {
            await planBigDay(input);
        } finally { spy.mockRestore(); }
        expect(mockOrder).toEqual(['marker', 'emit:plan-created']);
    });
});

describe('nothing is recorded when nothing changed', () => {
    it('a write the database refuses', async () => {
        mockResults = [{ data: [], error: null }, { data: null, error: { message: 'permission denied', code: '42501' } }];
        expect((await planBigDay(input)).ok).toBe(false);
        expect(await marked()).toBeNull();
        expect(mockOrder).toEqual([]);
    });

    it('a stale write (a racing device planned the date first)', async () => {
        mockResults = [{ data: [], error: null }, { data: null, error: { message: 'duplicate key', code: '23505' } }];
        expect(await planBigDay(input)).toEqual({ ok: false, error: 'stale' });
        expect(await marked()).toBeNull();
    });

    it('a write refused before it is sent (invalid input)', async () => {
        expect((await planBigDay({ ...input, amount: -5 })).ok).toBe(false);
        expect(await marked()).toBeNull();
    });
});

describe('recording can never fail or block the write', () => {
    it('no signed-in user: the write still succeeds, nothing is recorded', async () => {
        mockSessionUser = null;
        mockResults = [{ data: [], error: null }, { data: row(), error: null }];
        expect((await planBigDay(input)).ok).toBe(true);
        expect(await marked()).toBeNull();
        expect(mockOrder).toEqual(['emit:plan-created']);
    });

    it('the session read throws: the write still succeeds and the dashboard is still told', async () => {
        mockSessionThrows = true;
        mockResults = [{ data: row({ status: 'cancelled' }), error: null }];
        expect((await cancelPlan('row-1')).ok).toBe(true);
        expect(mockOrder).toEqual(['emit:plan-cancelled']);
    });

    it('storage fails: the write still succeeds and the dashboard is still told', async () => {
        mockResults = [{ data: row({ status: 'cancelled' }), error: null }];
        const setItem = jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
        try {
            expect((await cancelPlan('row-1')).ok).toBe(true);
        } finally { setItem.mockRestore(); }
        expect(mockOrder).toEqual(['emit:plan-cancelled']);
    });
});

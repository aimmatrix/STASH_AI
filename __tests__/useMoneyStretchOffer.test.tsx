/**
 * The host for the "Make it last" offer (hooks/useMoneyStretchOffer.ts):
 *  - flag off = inert (no sheet, no row, no queries, no events);
 *  - the automatic sheet opens once, at a quiet moment, never over another surface, and
 *    "Not now" is remembered for the period;
 *  - accept re-reads first (changed numbers are shown, never committed silently), creates a
 *    Runway with the INCLUSIVE end date (the day BEFORE the money lands) for salaried users,
 *    only records it for stretch-mode users, and a double tap creates one runway;
 *  - shortfall routes to review, and the quiet rows behave.
 */
process.env.TZ = 'Europe/London';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { useMoneyStretchOffer, type UseMoneyStretchOfferArgs } from '../hooks/useMoneyStretchOffer';
import { loadOfferHistory } from '../lib/moneyStretch';
import type { DashboardData } from '../hooks/useDashboardData';

const mockFlag = { on: true };
jest.mock('../lib/featureFlags', () => ({ isMoneyStretchOfferEnabled: () => mockFlag.on }));
const mockTrack = jest.fn();
jest.mock('../lib/analytics', () => ({ track: (...a: unknown[]) => mockTrack(...a), Analytics: new Proxy({}, { get: () => jest.fn() }) }));
const mockCreateRunway = jest.fn();
jest.mock('../lib/runwayStore', () => ({ createRunway: (...a: unknown[]) => mockCreateRunway(...a) }));
// A balance confirmed two days ago: older than 24h, inside the 7 days that let a day's manual expense carry it.
const mockCheckIn: { at: string | null } = { at: null };
jest.mock('../lib/balanceCheckIn', () => ({ fetchLastCheckInAt: jest.fn(async () => mockCheckIn.at) }));
// The Runway's own bill reserve (lib/billReserves) over the same end date.
const mockReserve = { value: 60, fail: false };
jest.mock('../lib/billScheduleStore', () => ({
    fetchBillSchedule: jest.fn(async () => { if (mockReserve.fail) throw new Error('offline'); return { obligations: [], subscriptions: [], planned: [] }; }),
}));
jest.mock('../lib/billReserves', () => ({ reserveBills: jest.fn(() => ({ reserved: mockReserve.value, paidToday: 0 })) }));
jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(() => Promise.resolve()), selectionAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success', Error: 'error' },
}));
const mockBusy = { on: false };
jest.mock('../lib/analyticsBus', () => ({ isAnyBusySurfaceVisible: () => mockBusy.on, noteBusySurface: jest.fn() }));

const mockTables: Record<string, unknown[]> = { transactions: [], bank_connections: [] };
// Lets a test hold a read open: while `hold` is set every read waits for it.
const mockGate: { hold: Promise<void> | null } = { hold: null };
const mockFrom = jest.fn((table: string) => {
    const chain: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'gte', 'order', 'limit', 'in']) chain[m] = () => chain;
    chain.then = (resolve: (v: unknown) => unknown) =>
        (mockGate.hold ?? Promise.resolve()).then(() => ({ data: mockTables[table] ?? [], error: null })).then(resolve);
    return chain;
});
jest.mock('../lib/supabase', () => ({ supabase: { from: (t: string) => mockFrom(t) } }));

// Thursday 5 November 2026, midday. Money arrives Thursday 19 November (14 covered days: 5-18 Nov).
const NOW = new Date(2026, 10, 5, 12, 0);

function dayAgo(n: number, hour = 13): string {
    return new Date(2026, 10, 5 - n, hour, 0).toISOString();
}
/** £14 of groceries every day for the last 14 days (pace £14/day), each typed in by hand. */
function steadyManualSpend() {
    return Array.from({ length: 14 }, (_, i) => ({
        id: `s${i}`, amount: -14, category: 'Food', merchant: 'Tesco', created_at: dayAgo(i + 1), recorded_at: dayAgo(i + 1),
        source: 'manual', bank_account_id: null,
    }));
}
const coffeeToday = { id: 'c', amount: -3, category: 'Food', merchant: 'Cafe', created_at: dayAgo(0, 9), recorded_at: dayAgo(0, 9), source: 'manual', bank_account_id: null };

function makeData(over: Partial<DashboardData> & { cash?: number | null } = {}): DashboardData {
    const { cash = 240, ...rest } = over;
    return {
        computedAt: 1000,
        isStretchMode: false,
        stretchNeedsDate: false,
        stretchEndDate: null,
        categoryBudgets: [],
        activeComeback: null,
        moneyStretch: {
            cash,
            bills: [{ name: 'Rent', due: '2026-11-06', amount: 60 }],
            keptAside: 40,
            linkedSpendToday: 0,
            budgetPerDay: null,
            nextMoneyDate: '2026-11-19',
            accounts: [],
        },
        ...rest,
    } as unknown as DashboardData;
}

function makeArgs(data: DashboardData, over: Partial<UseMoneyStretchOfferArgs> = {}): UseMoneyStretchOfferArgs {
    return {
        userId: 'u1',
        data,
        currencyCode: 'GBP',
        isOnline: true,
        dashboardLoading: false,
        allowanceUnavailable: false,
        activeStretch: false,
        localSheetOpen: false,
        screenFocused: true,
        refetch: jest.fn(async () => undefined),
        onOpenBills: jest.fn(),
        onOpenKeptAside: jest.fn(),
        onOpenBudget: jest.fn(),
        onChooseDate: jest.fn(),
        readLatest: jest.fn(async () => data),
        ...over,
    };
}

/** Two rounds: the first lets the reads land (their state flushes when the act ends and arms the settle timer); the second runs it. */
async function settle(ms = 2000) {
    await act(async () => { await jest.advanceTimersByTimeAsync(50); });
    await act(async () => { await jest.advanceTimersByTimeAsync(ms); });
}

function mount(data: DashboardData, over: Partial<UseMoneyStretchOfferArgs> = {}) {
    const args = makeArgs(data, over);
    const hook = renderHook((props: UseMoneyStretchOfferArgs) => useMoneyStretchOffer(props), { initialProps: args });
    return { ...hook, args };
}

const events = (name: string) => mockTrack.mock.calls.filter(([n]) => n === name).map(([, p]) => p);

beforeEach(async () => {
    jest.useFakeTimers();
    jest.setSystemTime(NOW);
    mockFlag.on = true;
    mockBusy.on = false;
    mockTrack.mockClear();
    mockCheckIn.at = new Date(NOW.getTime() - 2 * 24 * 3600_000).toISOString();
    mockReserve.value = 60;
    mockReserve.fail = false;
    mockCreateRunway.mockReset().mockResolvedValue({ id: 'r1' });
    mockFrom.mockClear();
    mockGate.hold = null;
    mockTables.transactions = [coffeeToday, ...steadyManualSpend()];
    mockTables.bank_connections = [];
    await AsyncStorage.clear();
});
afterEach(() => {
    jest.useRealTimers();
});

describe('flag off', () => {
    it('is inert: no sheet, no row, no queries, no events', async () => {
        mockFlag.on = false;
        const { result } = mount(makeData());
        await settle(10_000);
        expect(result.current.enabled).toBe(false);
        expect(result.current.sheet).toBeNull();
        expect(result.current.row).toBeNull();
        expect(mockFrom).not.toHaveBeenCalled();
        expect(mockTrack).not.toHaveBeenCalled();
    });
});

describe('the automatic sheet', () => {
    it('opens once at the fixture numbers and records "shown"', async () => {
        const { result } = mount(makeData());
        expect(result.current.sheet).toBeNull(); // never instantly
        await settle();
        expect(result.current.sheet?.model).toMatchObject({ kind: 'plan', perDay: 10, days: 14, spendable: 140 });
        expect(result.current.sheet?.manual).toBe(false);
        expect(events('stretch_offer_shown')).toEqual([{ trigger: 'cash_at_risk', kind: 'plan', confidence: 'high', surface: 'sheet' }]);
        expect(events('stretch_offer_eligible')).toHaveLength(1);
        const history = await loadOfferHistory('u1');
        expect(history?.map((r) => [r.type, r.periodKey, r.surface])).toEqual([['shown', 'cash:2026-11-19', 'sheet']]);
        // Holding it: more time and more refreshes never re-decide or reopen a second sheet.
        await settle(20_000);
        expect(events('stretch_offer_shown')).toHaveLength(1);
    });

    it('analytics never carry money, merchants or categories', async () => {
        mount(makeData());
        await settle();
        const blob = JSON.stringify(mockTrack.mock.calls);
        expect(blob).not.toMatch(/Tesco|Cafe|Food|240|140|£/);
    });

    it('"Not now" is remembered for the period and the sheet does not come back', async () => {
        const { result } = mount(makeData());
        await settle();
        await act(async () => { result.current.notNow(); await jest.advanceTimersByTimeAsync(10); });
        expect(result.current.sheet).toBeNull();
        const history = await loadOfferHistory('u1');
        expect(history?.find((r) => r.type === 'dismissed')).toMatchObject({ periodKey: 'cash:2026-11-19', surface: 'sheet' });
        expect(events('stretch_offer_dismissed')).toHaveLength(1);
        await settle(30_000);
        expect(result.current.sheet).toBeNull();
    });

    it.each([
        ['an active comeback', { activeComeback: { id: 'c1' } } as Partial<DashboardData>, {}],
        ['an open comeback offer', { planDetail: { comebackOffer: { over: 5 } } } as unknown as Partial<DashboardData>, {}],
        ['offline', {}, { isOnline: false }],
        ['the dashboard still loading', {}, { dashboardLoading: true }],
        ['an unavailable allowance', {}, { allowanceUnavailable: true }],
        ['an active runway or plan', {}, { activeStretch: true }],
    ])('stays quiet with %s', async (_name, dataOver, argOver) => {
        const { result } = mount(makeData(dataOver), argOver);
        await settle(30_000);
        expect(result.current.sheet).toBeNull();
        expect(result.current.row).toBeNull();
    });

    it('waits while one of Home\'s own sheets is open, then opens when it closes', async () => {
        const { result, rerender, args } = mount(makeData(), { localSheetOpen: true });
        await settle(10_000);
        expect(result.current.sheet).toBeNull();
        rerender({ ...args, localSheetOpen: false });
        await settle(10_000);
        expect(result.current.sheet).not.toBeNull();
    });

    it('never presents while Home is not the focused screen (nobody would see it), then opens on return', async () => {
        const { result, rerender, args } = mount(makeData(), { screenFocused: false });
        await settle(10_000);
        expect(result.current.sheet).toBeNull();
        expect(events('stretch_offer_shown')).toHaveLength(0);
        rerender({ ...args, screenFocused: true });
        await settle(10_000);
        expect(result.current.sheet).not.toBeNull();
    });

    it('waits while any other overlay is up (the analytics bus busy list), then opens', async () => {
        mockBusy.on = true;
        const { result } = mount(makeData());
        await settle(6000);
        expect(result.current.sheet).toBeNull();
        mockBusy.on = false;
        await settle(10_000);
        expect(result.current.sheet).not.toBeNull();
    });

    it('stale cash offers nothing: an expense typed today does not make a balance nobody confirmed look current', async () => {
        mockCheckIn.at = null;
        const { result } = mount(makeData());
        await settle(10_000);
        expect(result.current.sheet).toBeNull();
        expect(result.current.row).toBeNull();
    });

    it('a months-old check-in plus an expense today is still stale', async () => {
        mockCheckIn.at = new Date(NOW.getTime() - 60 * 24 * 3600_000).toISOString();
        const { result } = mount(makeData());
        await settle(10_000);
        expect(result.current.sheet).toBeNull();
    });

    it('a balance confirmed within 7 days plus an expense today is fresh enough (people who log every day)', async () => {
        mockCheckIn.at = new Date(NOW.getTime() - 6 * 24 * 3600_000).toISOString();
        const { result } = mount(makeData());
        await settle();
        expect(result.current.sheet).not.toBeNull();
    });

    it('the plan marker\'s opening balance counts as a confirmation', async () => {
        mockCheckIn.at = null;
        await AsyncStorage.setItem('plan_home_v1', JSON.stringify({
            userId: 'u1', endDate: '2026-11-19', dateMode: 'date', savedAt: '2026-11-01T10:00:00Z',
            openingBalanceAt: new Date(NOW.getTime() - 3 * 24 * 3600_000).toISOString(),
        }));
        const { result } = mount(makeData());
        await settle();
        expect(result.current.sheet).not.toBeNull();
    });

    it('a cached snapshot without the Money Stretch inputs offers nothing', async () => {
        const { result } = mount(makeData({ moneyStretch: undefined }));
        await settle(10_000);
        expect(result.current.sheet).toBeNull();
    });
});

describe('accept: salaried (a Runway)', () => {
    it('creates a runway ending the day BEFORE the money lands, from the cash less the kept-aside money', async () => {
        const { result, args } = mount(makeData());
        await settle();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(mockCreateRunway).toHaveBeenCalledTimes(1);
        const call = mockCreateRunway.mock.calls[0][0] as { userId: string; amount: number; currency: string; endDate: Date };
        expect(call).toMatchObject({ userId: 'u1', amount: 200, currency: 'GBP' });
        // 19 Nov is when the money arrives: the runway's INCLUSIVE end date is the 18th.
        expect([call.endDate.getFullYear(), call.endDate.getMonth(), call.endDate.getDate()]).toEqual([2026, 10, 18]);
        expect(result.current.sheet).toBeNull();
        expect(events('stretch_offer_accepted')).toHaveLength(1);
        expect(events('stretch_period_started')).toEqual([{ trigger: 'cash_at_risk', kind: 'plan', confidence: 'high', surface: 'sheet', source: 'runway' }]);
        expect((await loadOfferHistory('u1'))?.some((r) => r.type === 'accepted')).toBe(true);
        // The hero picks the runway up through Home's refetch.
        expect(args.refetch).toHaveBeenCalled();
    });

    it('a double tap creates one runway', async () => {
        let release: (v: unknown) => void = () => {};
        mockCreateRunway.mockImplementation(() => new Promise((r) => { release = r; }));
        const { result } = mount(makeData());
        await settle();
        await act(async () => {
            result.current.accept();
            result.current.accept();
            result.current.accept();
            await jest.advanceTimersByTimeAsync(10);
        });
        expect(mockCreateRunway).toHaveBeenCalledTimes(1);
        expect(result.current.sheet?.accepting).toBe(true);
        await act(async () => { release({ id: 'r1' }); await jest.advanceTimersByTimeAsync(10); });
        expect(mockCreateRunway).toHaveBeenCalledTimes(1);
        expect(result.current.sheet).toBeNull();
    });

    it('a salaried plan leaves the goal money out, so the sheet, the button and the Runway agree', async () => {
        const base = makeData();
        const held = makeData({ moneyStretch: { ...base.moneyStretch, goalHoldPerDay: 5 } as DashboardData['moneyStretch'] });
        const { result } = mount(held);
        await settle();
        const model = result.current.sheet?.model;
        expect(model).toMatchObject({ kind: 'plan', goalHold: 70, spendable: 70, perDay: 5 });
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(mockCreateRunway).toHaveBeenCalledWith(expect.objectContaining({ amount: 130 })); // £5 x 14 + £60 of bills
    });

    it('offers nothing when goals take all the spare money: no £0 plan, no made-up shortfall', async () => {
        const base = makeData();
        const held = makeData({ moneyStretch: { ...base.moneyStretch, goalHoldPerDay: 10 } as DashboardData['moneyStretch'] });
        const { result } = mount(held);
        await settle();
        expect(result.current.sheet).toBeNull();
        expect(result.current.row).toBeNull();
    });

    it('re-reads first: changed numbers are shown, never committed silently', async () => {
        const changed = makeData({ cash: 260, computedAt: 2000 });
        const { result } = mount(makeData(), { readLatest: jest.fn(async () => changed) });
        await settle();
        const before = result.current.sheet?.model;
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(mockCreateRunway).not.toHaveBeenCalled();
        expect(result.current.sheet?.notice).toBe('changed');
        const after = result.current.sheet?.model;
        expect(after?.kind === 'plan' && after.perDayMinor).toBe(1142); // (260 - 60 - 40) / 14, floored to the penny
        expect(after).not.toEqual(before);
    });

    it('commits after the user has seen changed numbers and taps again', async () => {
        const changed = makeData({ cash: 260, computedAt: 2000 });
        const { result } = mount(makeData(), { readLatest: jest.fn(async () => changed) });
        await settle();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(mockCreateRunway).toHaveBeenCalledTimes(1);
        expect((mockCreateRunway.mock.calls[0][0] as { amount: number }).amount).toBe(219.88); // 11.42 x 14 + £60 of bills
    });

    it('a failed re-read shows one retry and creates nothing', async () => {
        const readLatest = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(makeData());
        const { result } = mount(makeData(), { readLatest });
        await settle();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(result.current.sheet?.notice).toBe('unverified');
        expect(mockCreateRunway).not.toHaveBeenCalled();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(mockCreateRunway).toHaveBeenCalledTimes(1);
    });

    it('a failed create keeps the sheet open with a retry and records no acceptance', async () => {
        mockCreateRunway.mockResolvedValueOnce(null);
        const { result } = mount(makeData());
        await settle();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(result.current.sheet?.notice).toBe('failed');
        expect(result.current.sheet?.accepting).toBe(false);
        expect(events('stretch_offer_accepted')).toHaveLength(0);
        expect((await loadOfferHistory('u1'))?.some((r) => r.type === 'accepted')).toBe(false);
    });

    it('offline: accepting does nothing', async () => {
        const { result, rerender, args } = mount(makeData());
        await settle();
        rerender({ ...args, isOnline: false });
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(mockCreateRunway).not.toHaveBeenCalled();
    });

    it('with one covered day left nothing is offered: no Runway could be created for the plan it would promise', async () => {
        const oneDay = makeData();
        (oneDay.moneyStretch as { nextMoneyDate: string }).nextMoneyDate = '2026-11-06';
        (oneDay.moneyStretch as { bills: unknown[] }).bills = [];
        const { result } = mount(oneDay);
        await settle(30_000);
        expect(result.current.sheet).toBeNull();
        expect(result.current.row).toBeNull();
        mockTables.transactions = [coffeeToday]; // and not from the quiet row either
        const quiet = mount(oneDay);
        await settle(30_000);
        expect(quiet.result.current.row).toBeNull();
        expect(mockCreateRunway).not.toHaveBeenCalled();
    });

    it('two covered days is the smallest plan offered', async () => {
        mockTables.transactions = [coffeeToday];
        const twoDays = makeData();
        (twoDays.moneyStretch as { nextMoneyDate: string }).nextMoneyDate = '2026-11-07';
        (twoDays.moneyStretch as { bills: unknown[] }).bills = [];
        const { result } = mount(twoDays);
        await settle();
        expect(result.current.row).toEqual({ kind: 'plan' });
    });

    it('a shortfall is still shown with one day left (it is true, and it promises no plan)', async () => {
        const short = makeData({ cash: 10 });
        (short.moneyStretch as { nextMoneyDate: string }).nextMoneyDate = '2026-11-06';
        const { result } = mount(short);
        await settle();
        expect(result.current.sheet?.model).toMatchObject({ kind: 'shortfall' });
    });
});

describe('the Runway pot: sized so its own per-day is the figure on the button', () => {
    const lastCreate = () => mockCreateRunway.mock.calls[0][0] as { amount: number; endDate: Date };

    it('a budget ceiling caps the figure AND the pot: £5,000 over 20 days at £360/month is £11.83 a day, a £236.60 pot', async () => {
        mockTables.transactions = [coffeeToday]; // pace unknown: the plan arrives through the quiet row
        mockReserve.value = 0;
        const rich = makeData({ cash: 5000 });
        Object.assign(rich.moneyStretch as object, { bills: [], keptAside: 0, nextMoneyDate: '2026-11-25', budgetPerDay: (360 * 12) / 365 });
        const { result } = mount(rich, { readLatest: jest.fn(async () => rich) });
        await settle();
        await act(async () => { result.current.pressRow(); await jest.advanceTimersByTimeAsync(10); });
        expect(result.current.sheet?.model).toMatchObject({ kind: 'plan', perDay: 11.83, days: 20 });
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(lastCreate().amount).toBe(236.6);
        expect(mockCreateRunway).toHaveBeenCalledTimes(1);
    });

    it('adds back today\'s linked spend that the synced balance already lost', async () => {
        const data = makeData();
        (data.moneyStretch as { linkedSpendToday: number }).linkedSpendToday = 20;
        const { result } = mount(data, { readLatest: jest.fn(async () => data) });
        await settle();
        expect(result.current.sheet?.model).toMatchObject({ kind: 'plan', perDay: 11.42, available: 260 });
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        // 11.42 x 14 + the runway's £60 of bills = 219.88, vs £200 without the £20.
        expect(lastCreate().amount).toBe(219.88);
    });

    it('does not add linked spend back for a stretch user: their hero does not, so the two must agree', async () => {
        const data = makeData({ isStretchMode: true, stretchEndDate: '2026-11-19' });
        (data.moneyStretch as { linkedSpendToday: number }).linkedSpendToday = 20;
        const { result } = mount(data);
        await settle();
        // £240 of cash, not the £260 a Runway-bound user starts from in the test above.
        expect(result.current.sheet?.model).toMatchObject({ kind: 'plan', available: 240 });
    });

    it('sizes the pot with the same reserve arguments as useRunway, so a bill paid today counts', async () => {
        const data = makeData();
        const { result } = mount(data, { readLatest: jest.fn(async () => data) });
        await settle();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        const { reserveBills } = jest.requireMock('../lib/billReserves') as { reserveBills: jest.Mock };
        const call = reserveBills.mock.calls[reserveBills.mock.calls.length - 1];
        expect(call[3]).toBeInstanceOf(Date);
        expect(Array.isArray(call[4])).toBe(true);
    });

    it('uses the runway\'s own bill reserve: capped, there is room, so its per-day still matches when it reserves more', async () => {
        mockTables.transactions = [coffeeToday];
        mockReserve.value = 75;
        const rich = makeData({ cash: 5000 });
        Object.assign(rich.moneyStretch as object, { bills: [], keptAside: 0, nextMoneyDate: '2026-11-25', budgetPerDay: (360 * 12) / 365 });
        const { result } = mount(rich, { readLatest: jest.fn(async () => rich) });
        await settle();
        await act(async () => { result.current.pressRow(); await jest.advanceTimersByTimeAsync(10); });
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(lastCreate().amount).toBe(311.6); // 11.83 x 20 + 75
    });

    it('never invents cash: with no headroom the pot is held to the money there less the kept-aside money', async () => {
        mockReserve.value = 75;
        const { result } = mount(makeData());
        await settle();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(lastCreate().amount).toBe(200); // £240 - £40 kept aside, not 10 x 14 + 75
    });

    it('falls back to the sheet\'s bills if the runway\'s bill schedule cannot be read', async () => {
        mockReserve.fail = true;
        const { result } = mount(makeData());
        await settle();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(lastCreate().amount).toBe(200);
    });
});

describe('robustness', () => {
    it('a refresh that lands while the extras read is in flight does not drop it: the read runs again afterwards', async () => {
        let release: () => void = () => {};
        mockGate.hold = new Promise<void>((r) => { release = r; });
        const { result, rerender, args } = mount(makeData());
        await act(async () => { await jest.advanceTimersByTimeAsync(50); });
        expect(mockFrom.mock.calls.filter(([t]) => t === 'transactions')).toHaveLength(1);
        // The dashboard refreshes (new computedAt) inside the 60s throttle, while that read is still pending.
        rerender({ ...args, data: makeData({ computedAt: 2000 }) });
        await act(async () => { await jest.advanceTimersByTimeAsync(50); });
        mockGate.hold = null;
        await act(async () => { release(); await jest.advanceTimersByTimeAsync(50); });
        await settle();
        expect(mockFrom.mock.calls.filter(([t]) => t === 'transactions').length).toBeGreaterThanOrEqual(2);
        expect(result.current.sheet).not.toBeNull(); // and the first read's result was kept, not lost
    });

    it('"Not now" works while the re-read hangs, and the accept does not go on to create anything', async () => {
        const { result } = mount(makeData(), { readLatest: undefined, refetch: jest.fn(() => new Promise<void>(() => {})) });
        await settle();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(100); });
        expect(result.current.sheet?.accepting).toBe(true);
        await act(async () => { result.current.notNow(); await jest.advanceTimersByTimeAsync(10); });
        expect(result.current.sheet).toBeNull();
        expect((await loadOfferHistory('u1'))?.some((r) => r.type === 'dismissed')).toBe(true);
        await act(async () => { await jest.advanceTimersByTimeAsync(20_000); });
        expect(mockCreateRunway).not.toHaveBeenCalled();
        expect(result.current.sheet).toBeNull();
    });

    it('a re-read that never answers times out with one retry instead of spinning forever', async () => {
        const { result } = mount(makeData(), { readLatest: undefined, refetch: jest.fn(() => new Promise<void>(() => {})) });
        await settle();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(9000); });
        expect(result.current.sheet?.notice).toBe('unverified');
        expect(result.current.sheet?.accepting).toBe(false);
        expect(mockCreateRunway).not.toHaveBeenCalled();
    });
});

describe('accept: the numbers moved before Start', () => {
    it('ignores a refresh that started before the tap, and shows the date that moved', async () => {
        const base = makeData();
        const withDate = (computedAt: number, nextMoneyDate: string) =>
            makeData({ computedAt, moneyStretch: { ...base.moneyStretch, nextMoneyDate } as DashboardData['moneyStretch'] });
        const { result, rerender, args } = mount(base, { readLatest: undefined });
        await settle();
        expect(result.current.sheet?.planDate).toBe('2026-11-18');
        const tappedAt = Date.now();

        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        // Publishes after the tap and is newer than what the sheet holds, but it read the database before the tap.
        rerender({ ...args, readLatest: undefined, data: withDate(tappedAt - 500, '2026-11-19') });
        await act(async () => { await jest.advanceTimersByTimeAsync(200); });
        expect(result.current.sheet?.accepting).toBe(true);
        expect(mockCreateRunway).not.toHaveBeenCalled();

        rerender({ ...args, readLatest: undefined, data: withDate(tappedAt + 100, '2026-11-21') });
        await act(async () => { await jest.advanceTimersByTimeAsync(200); });
        expect(result.current.sheet?.notice).toBe('changed');
        expect(result.current.sheet?.planDate).toBe('2026-11-20');
        expect(mockCreateRunway).not.toHaveBeenCalled();

        // Turning down the revised plan rests the NEW period, not the one that moved away.
        await act(async () => { result.current.notNow(); await jest.advanceTimersByTimeAsync(10); });
        const dismissed = (await loadOfferHistory('u1'))?.find((r) => r.type === 'dismissed');
        expect(dismissed?.periodKey).toBe('cash:2026-11-21');
    });

    it('names a salaried plan by the Runway\'s last day, so the sheet and the hero agree', async () => {
        const { result } = mount(makeData());
        await settle();
        expect(result.current.sheet?.planDate).toBe('2026-11-18');
    });

    it('says so when the fresh numbers no longer need a plan, and creates nothing', async () => {
        const better = makeData({ cash: 2000, computedAt: 2000 });
        const { result } = mount(makeData(), { readLatest: jest.fn(async () => better) });
        await settle();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(result.current.sheet?.outcome).toBe('on_track');
        expect(mockCreateRunway).not.toHaveBeenCalled();
    });

    it('shows the shortfall when the bills stopped being covered, never "on track"', async () => {
        const worse = makeData({ cash: 30, computedAt: 2000 });
        const { result } = mount(makeData(), { readLatest: jest.fn(async () => worse) });
        await settle();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(result.current.sheet?.model.kind).toBe('shortfall');
        expect(result.current.sheet?.notice).toBe('changed');
        expect(result.current.sheet?.outcome).toBeNull();
        expect(mockCreateRunway).not.toHaveBeenCalled();
    });

    it('asks to try again when the cash can no longer be read', async () => {
        const unread = makeData({ cash: null, computedAt: 2000 });
        const { result } = mount(makeData(), { readLatest: jest.fn(async () => unread) });
        await settle();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(result.current.sheet?.notice).toBe('unverified');
        expect(result.current.sheet?.outcome).toBeNull();
    });
});

describe('accept: stretch-mode users', () => {
    it('only records acceptance (the hero already counts down to next_payday); no runway is created', async () => {
        const stretch = makeData({ isStretchMode: true, stretchEndDate: '2026-11-19' });
        const { result } = mount(stretch);
        await settle();
        expect(result.current.sheet).not.toBeNull();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(mockCreateRunway).not.toHaveBeenCalled();
        // Home looks the same as before, so the sheet confirms it and stays until read.
        expect(result.current.sheet?.outcome).toBe('plan_on');
        expect((await loadOfferHistory('u1'))?.some((r) => r.type === 'accepted')).toBe(true);
        expect(events('stretch_period_started')[0]).toMatchObject({ source: 'stretch_mode' });
        await act(async () => { result.current.notNow(); await jest.advanceTimersByTimeAsync(10); });
        expect(result.current.sheet).toBeNull();
        // "Got it" is not turning the offer down.
        expect((await loadOfferHistory('u1'))?.some((r) => r.type === 'dismissed')).toBe(false);
        expect(events('stretch_offer_dismissed')).toHaveLength(0);
    });

    it('names the plan by the day the money lands, like the stretch hero', async () => {
        const { result } = mount(makeData({ isStretchMode: true, stretchEndDate: '2026-11-19' }));
        await settle();
        expect(result.current.sheet?.planDate).toBe('2026-11-19');
    });

    it('if the date lapsed before accept, it opens the date chooser instead', async () => {
        const lapsed = makeData({ isStretchMode: true, stretchEndDate: null, stretchNeedsDate: true });
        (lapsed.moneyStretch as { nextMoneyDate: string | null }).nextMoneyDate = null;
        const { result, args } = mount(makeData({ isStretchMode: true, stretchEndDate: '2026-11-19' }), { readLatest: jest.fn(async () => lapsed) });
        await settle();
        await act(async () => { result.current.accept(); await jest.advanceTimersByTimeAsync(10); });
        expect(args.onChooseDate).toHaveBeenCalledTimes(1);
        expect(mockCreateRunway).not.toHaveBeenCalled();
        expect(result.current.sheet).toBeNull();
    });
});

describe('shortfall', () => {
    it('opens the shortfall sheet; reviewing bills closes it, opens the bills sheet and records the action', async () => {
        const { result, args } = mount(makeData({ cash: 30 }));
        await settle();
        expect(result.current.sheet?.model).toMatchObject({ kind: 'shortfall', gap: 30 });
        await act(async () => { result.current.reviewBills(); await jest.advanceTimersByTimeAsync(10); });
        expect(args.onOpenBills).toHaveBeenCalledTimes(1);
        expect(result.current.sheet).toBeNull();
        expect((await loadOfferHistory('u1'))?.some((r) => r.type === 'accepted')).toBe(true);
        // The gap stays visible inline once the sheet is gone.
        await settle();
        expect(result.current.row).toMatchObject({ kind: 'shortfall', amount: 30, moneyArrives: '2026-11-19' });
    });

    it('reviewing the kept-aside money opens that sheet', async () => {
        const keptHeavy = makeData({ cash: 120 });
        (keptHeavy.moneyStretch as { keptAside: number }).keptAside = 100; // £120 - £60 bills - £100 kept aside: the kept-aside money causes the gap
        const { result, args } = mount(keptHeavy);
        await settle();
        expect(result.current.sheet?.model).toMatchObject({ kind: 'shortfall', keptAsideCausesGap: true });
        await act(async () => { result.current.reviewKeptAside(); await jest.advanceTimersByTimeAsync(10); });
        expect(args.onOpenKeptAside).toHaveBeenCalledTimes(1);
        expect(args.onOpenBills).not.toHaveBeenCalled();
    });
});

describe('the quiet row', () => {
    const noPace = () => { mockTables.transactions = [coffeeToday]; };

    it('"Plan to your next money date" when the cash is fresh but the pace is unknown; it opens the offer in preview mode', async () => {
        noPace();
        const { result } = mount(makeData());
        await settle();
        expect(result.current.sheet).toBeNull(); // not an automatic sheet
        expect(result.current.row).toEqual({ kind: 'plan' });
        expect(events('stretch_offer_shown')).toEqual([{ trigger: 'plan_to_date', kind: 'plan_to_date', confidence: 'medium', surface: 'row' }]);

        await act(async () => { result.current.pressRow(); await jest.advanceTimersByTimeAsync(10); });
        expect(result.current.sheet).toMatchObject({ manual: true });
        expect(result.current.sheet?.model).toMatchObject({ kind: 'plan', perDay: 10, pace: null });
        expect(result.current.row).toBeNull(); // not twice
        // Opening it by hand never counts against the weekly cap for automatic sheets.
        expect((await loadOfferHistory('u1'))?.some((r) => r.type === 'shown' && r.surface === 'sheet')).toBe(false);

        await act(async () => { result.current.notNow(); await jest.advanceTimersByTimeAsync(10); });
        expect((await loadOfferHistory('u1'))?.find((r) => r.type === 'dismissed')).toMatchObject({ surface: 'row', periodKey: 'cash:2026-11-19' });
        await settle();
        expect(result.current.row).toBeNull(); // dismissed for the period
    });

    it('a stretch-mode user already counts down to the date: no "plan to your next money date" row', async () => {
        noPace();
        const { result } = mount(makeData({ isStretchMode: true, stretchEndDate: '2026-11-19' }));
        await settle();
        expect(result.current.row).toBeNull();
    });

    it('budget pace: "{left} left in {category}", opening that category, and resting for the week once tapped', async () => {
        noPace();
        const data = makeData({ categoryBudgets: [{ category: 'Food', limit: 50, spent: 40, emoji: '', monthlyLimit: 217 }] as DashboardData['categoryBudgets'] });
        const { result, args } = mount(data);
        await settle();
        expect(result.current.row).toEqual({ kind: 'budget', category: 'Food', amount: 10 });
        await act(async () => { result.current.pressRow(); await jest.advanceTimersByTimeAsync(10); });
        expect(args.onOpenBudget).toHaveBeenCalledWith('Food');
        expect((await loadOfferHistory('u1'))?.find((r) => r.type === 'accepted')).toMatchObject({ surface: 'row', periodKey: 'budget:week:2026-11-02' });
        await settle();
        expect(result.current.row?.kind).not.toBe('budget');
    });

    it('over the limit: "{category} is {overBy} over"', async () => {
        noPace();
        const data = makeData({ categoryBudgets: [{ category: 'Shopping', limit: 20, spent: 32.5, emoji: '', monthlyLimit: 87 }] as DashboardData['categoryBudgets'] });
        const { result } = mount(data);
        await settle();
        expect(result.current.row).toEqual({ kind: 'over', category: 'Shopping', amount: 12.5 });
    });

    it('no row while a comeback is active', async () => {
        noPace();
        const { result } = mount(makeData({ activeComeback: { id: 'c1' } as never }));
        await settle();
        expect(result.current.row).toBeNull();
    });
});

/**
 * Review findings on the bill-matching fix (4 Nov 2026), reproduced as scenarios:
 *
 *  1. A late payment must settle ONE occurrence, never also the next one; the same charge applied twice is a no-op.
 *  2. A lower-than-tracked payment near the due date still advances (no regression vs origin/main), and the reserve agrees.
 *  3. A loose merchant match ("Uber" ride vs "Uber One") must not release another bill's reserve from the widened early window.
 *  4. The auto-biller's earlier-day path settles only the occurrence the charge pays (CAS on next_billing_date), the rest is left to catch-up.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { advanceSubscriptionIfMatch, processSubscriptionBilling } from '../lib/subscriptionBilling';
import { deriveSafeToSpend, type SafeToSpendProfile, type SafeToSpendSubscription, type SafeToSpendTxn } from '../lib/safeToSpend';
import { reserveBills, type BillSchedule } from '../lib/billReserves';
import { computeRunwayState, type RunwayRecord, type RunwayTxn } from '../lib/runway';
import { __resetBillSettlementsForTests } from '../lib/billSettlements';

jest.mock('expo-calendar', () => ({
    getCalendarsAsync: jest.fn(), createEventAsync: jest.fn(), requestCalendarPermissionsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));

type Row = Record<string, any>;
const db: { subscriptions: Row[]; transactions: Row[] } = { subscriptions: [], transactions: [] };
const updates: { table: string; patch: Row; filters: [string, unknown][] }[] = [];
const mockRpc = jest.fn();
let mockToday = '2026-11-07';

function mockBuilder(table: 'subscriptions' | 'transactions' | 'profiles') {
    const filters: [string, unknown][] = [];
    const preds: ((r: Row) => boolean)[] = [];
    let patch: Row | null = null;
    const chain: any = {};
    chain.select = () => chain;
    chain.eq = (c: string, v: unknown) => { filters.push([c, v]); preds.push((r) => r[c] === v); return chain; };
    chain.neq = () => chain;
    chain.is = (c: string, v: unknown) => { preds.push((r) => (r[c] ?? null) === v); return chain; };
    chain.gte = (c: string, v: string) => { preds.push((r) => new Date(r[c]).getTime() >= new Date(v).getTime()); return chain; };
    chain.lte = (c: string, v: string) => { preds.push((r) => new Date(r[c]).getTime() <= new Date(v).getTime()); return chain; };
    chain.lt = (c: string, v: number) => { preds.push((r) => Number(r[c]) < v); return chain; };
    chain.limit = () => chain;
    chain.update = (p: Row) => { patch = p; return chain; };
    chain.single = () => Promise.resolve({ data: { manual_wallet_balance: 500, currency_symbol: '£', currency_code: 'GBP' }, error: null });
    chain.then = (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => {
        const rows = table === 'profiles' ? [] : db[table].filter((r) => preds.every((p) => p(r)));
        if (patch) {
            updates.push({ table, patch, filters: [...filters] });
            rows.forEach((r) => Object.assign(r, patch));
        }
        return Promise.resolve({ data: rows, error: null }).then(res, rej);
    };
    return chain;
}
jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getUser: jest.fn(async () => ({ data: { user: { id: 'u1' } } })) },
        rpc: (...a: unknown[]) => mockRpc(...a),
        from: (t: 'subscriptions' | 'transactions' | 'profiles') => mockBuilder(t),
    },
}));
jest.mock('../lib/access/accessGateRegistry', () => ({ accessBlocks: () => false }));
jest.mock('../lib/access/accessNotes', () => ({ noteReturnAction: jest.fn() }));
jest.mock('../lib/subscriptionDetector', () => ({ hydrateSubscriptionSource: (x: unknown) => x, SUBSCRIPTION_WITH_SOURCE_SELECT: '*' }));
jest.mock('../lib/subscriptionNotifications', () => ({ scheduleSubscriptionReminder: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));
jest.mock('../lib/plan/planMath', () => ({ todayIso: () => mockToday }));
jest.mock('../lib/bnpl', () => ({ applyBnplPayment: jest.fn(), catchUpBnpl: jest.fn() }));

const at = (iso: string, h = 12) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, h); };
function setNow(iso: string) {
    mockToday = iso;
    jest.useFakeTimers({ now: at(iso), doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'clearTimeout', 'clearInterval', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'hrtime'] });
}
const sub = (over: Row = {}): Row => ({
    id: 'sub-1', user_id: 'u1', merchant: 'Gym', amount: 20, cycle: 'weekly', billing_day: 1, next_billing_date: '2026-11-03', is_active: true,
    is_sample: false, is_bnpl: false, source_bank_account_id: null, currency_code: null, ...over,
});
const tx = (id: string, merchant: string, amount: number, iso: string, over: Row = {}): Row => ({
    id, user_id: 'u1', merchant, amount: -amount, created_at: at(iso, 9).toISOString(), bank_account_id: null, ...over,
});

beforeEach(async () => {
    await AsyncStorage.clear();
    db.subscriptions = []; db.transactions = []; updates.length = 0;
    mockRpc.mockReset().mockResolvedValue({ data: { amount: 20, next_billing_date: '2026-11-17', new_balance: 400 }, error: null });
    __resetBillSettlementsForTests();
});
afterEach(() => jest.useRealTimers());

// ─── The reserve views ───────────────────────────────────────────────────────
const reserveOf = (now: Date, txns: SafeToSpendTxn[], subs: SafeToSpendSubscription[], horizonDays = 5) => {
    const profile: SafeToSpendProfile = { pay_frequency: 'ondemand', monthly_income: 0, stretch_horizon_days: horizonDays };
    return deriveSafeToSpend({ profile, transactions: txns, totalLocked: 0, walletBalance: 300, now, subscriptions: subs }).upcomingBillsReserve;
};
const asSubs = (rows: Row[]) => rows.map((r) => ({ ...r })) as unknown as SafeToSpendSubscription[];
const asTxns = (rows: Row[]) => rows.map((r) => ({ ...r })) as unknown as SafeToSpendTxn[];

describe('1. a late payment settles ONE occurrence', () => {
    it('weekly £20 due Mon 3 Nov, paid Fri 7 Nov: the date moves to 10 Nov and the 7 Nov charge does NOT also pay 10 Nov (reserve + runway keep 10 Nov)', async () => {
        setNow('2026-11-07');
        db.subscriptions = [sub()];
        await advanceSubscriptionIfMatch('u1', 'Gym', '2026-11-07', 20);
        expect(String(db.subscriptions[0].next_billing_date).slice(0, 10)).toBe('2026-11-10');
        const charge = tx('t1', 'Gym', 20, '2026-11-07');
        expect(reserveOf(at('2026-11-07'), asTxns([charge]), asSubs(db.subscriptions))).toBeCloseTo(20, 6);
        const schedule: BillSchedule = { subscriptions: db.subscriptions as never, obligations: [], planned: [] };
        expect(reserveBills(schedule, 'GBP', new Date(2026, 10, 14), at('2026-11-07'), [charge as unknown as RunwayTxn]).reserved).toBeCloseTo(20, 6);
    });

    it('...and on 10 Nov the biller DEBITS the week (it does not mistake the 7 Nov charge for 10 Nov\'s payment)', async () => {
        setNow('2026-11-07');
        db.subscriptions = [sub()];
        db.transactions = [tx('t1', 'Gym', 20, '2026-11-07')];
        await advanceSubscriptionIfMatch('u1', 'Gym', '2026-11-07', 20);
        // Dates are stored as 12:00 UTC of the calendar day, which a device 12+ hours ahead of UTC (NZ) sees as due the next local day.
        const openDay = -new Date(2026, 10, 10).getTimezoneOffset() >= 12 * 60 ? '2026-11-11' : '2026-11-10';
        jest.setSystemTime(at(openDay));
        mockToday = openDay;
        await processSubscriptionBilling();
        expect(mockRpc).toHaveBeenCalledWith('bill_subscription', expect.objectContaining({ p_expected_due: '2026-11-10', p_matching_transaction: null }));
    });

    it('applying the advance twice for the same charge (live save, then the offline flush / qe_net_fallback retry) is a no-op: no skipped cycle', async () => {
        setNow('2026-11-07');
        db.subscriptions = [sub()];
        await advanceSubscriptionIfMatch('u1', 'Gym', '2026-11-07', 20);
        await advanceSubscriptionIfMatch('u1', 'Gym', '2026-11-07', 20);
        expect(String(db.subscriptions[0].next_billing_date).slice(0, 10)).toBe('2026-11-10');
        expect(updates.filter((u) => u.table === 'subscriptions')).toHaveLength(1);
    });

    it('monthly £100 paid 20 days late (more than half a cycle): the charge pays the late occurrence only', async () => {
        setNow('2026-10-25');
        db.subscriptions = [sub({ id: 'rent', merchant: 'Rent', amount: 100, cycle: 'monthly', billing_day: 5, next_billing_date: '2026-10-05' })];
        await advanceSubscriptionIfMatch('u1', 'Rent', '2026-10-25', 100);
        expect(String(db.subscriptions[0].next_billing_date).slice(0, 10)).toBe('2026-11-05');
        const charge = tx('t1', 'Rent', 100, '2026-10-25');
        expect(reserveOf(at('2026-10-25'), asTxns([charge]), asSubs(db.subscriptions), 20)).toBeCloseTo(100, 6);
    });

    it('an auto-biller catch-up charge stamped on a late open day (7 Nov, row advanced to 10 Nov) does not pay 10 Nov', () => {
        setNow('2026-11-07');
        const marker = tx('m1', 'Gym', 20, '2026-11-07', { description: 'Gym – auto-billed subscription' });
        expect(reserveOf(at('2026-11-07'), asTxns([marker]), asSubs([sub({ next_billing_date: '2026-11-10' })]))).toBeCloseTo(20, 6);
        const schedule: BillSchedule = { subscriptions: [sub({ next_billing_date: '2026-11-10' }) as never], obligations: [], planned: [] };
        expect(reserveBills(schedule, 'GBP', new Date(2026, 10, 14), at('2026-11-07'), [marker as unknown as RunwayTxn]).reserved).toBeCloseTo(20, 6);
    });
});

describe('2. a lower-than-tracked payment near the due date still advances', () => {
    const netflix = () => sub({ id: 'nf', merchant: 'Netflix', amount: 10.99, cycle: 'monthly', billing_day: 9, next_billing_date: '2026-11-09' });

    it('Netflix tracked £10.99, £9.99 logged 2 days before the due date: the date advances (as on origin/main)', async () => {
        setNow('2026-11-07');
        db.subscriptions = [netflix()];
        await advanceSubscriptionIfMatch('u1', 'Netflix', '2026-11-07', 9.99);
        expect(String(db.subscriptions[0].next_billing_date).slice(0, 10)).toBe('2026-12-09');
    });

    it('...and the reserve agrees: the £9.99 releases the £10.99 bill (as sumTrackedSubscriptionCharges absorbs it)', () => {
        setNow('2026-11-07');
        expect(reserveOf(at('2026-11-07'), asTxns([tx('t1', 'Netflix', 9.99, '2026-11-07')]), asSubs([netflix()]))).toBeCloseTo(0, 6);
    });

    it('on the due date the biller does NOT debit £10.99 on top of the £9.99 already logged: it only moves the date', async () => {
        setNow('2026-11-09');
        db.subscriptions = [netflix()];
        db.transactions = [tx('t1', 'Netflix', 9.99, '2026-11-09')];
        mockRpc.mockResolvedValue({ data: { amount: 10.99, next_billing_date: '2026-12-09', new_balance: 400 }, error: null });
        await processSubscriptionBilling();
        expect(mockRpc).not.toHaveBeenCalled();
        expect(String(db.subscriptions[0].next_billing_date).slice(0, 10)).toBe('2026-12-09');
    });
});

describe('3. a loose merchant match must not release another bill from the widened early window', () => {
    const uberOne = () => sub({ id: 'uber-one', merchant: 'Uber One', amount: 5.99, cycle: 'monthly', billing_day: 26, next_billing_date: '2026-10-26' });

    it('a £6.50 "Uber" ride 11 days early does not release the £5.99 "Uber One" reserve', () => {
        setNow('2026-10-15');
        expect(reserveOf(at('2026-10-15'), asTxns([tx('t1', 'Uber', 6.5, '2026-10-15')]), asSubs([uberOne()]), 20)).toBeCloseTo(5.99, 6);
        const schedule: BillSchedule = { subscriptions: [uberOne() as never], obligations: [], planned: [] };
        expect(reserveBills(schedule, 'GBP', new Date(2026, 10, 14), at('2026-10-15'), [tx('t1', 'Uber', 6.5, '2026-10-15') as unknown as RunwayTxn]).reserved).toBeCloseTo(5.99, 6);
    });

    it('...nor does it advance the Uber One date', async () => {
        setNow('2026-10-15');
        db.subscriptions = [uberOne()];
        await advanceSubscriptionIfMatch('u1', 'Uber', '2026-10-15', 6.5);
        expect(updates).toHaveLength(0);
    });

    it('two similar subscriptions: the charge picks the one with the closest amount, and the reserve agrees with the date mover', async () => {
        setNow('2026-10-15');
        db.subscriptions = [uberOne(), sub({ id: 'uber', merchant: 'Uber', amount: 6.5, cycle: 'monthly', billing_day: 26, next_billing_date: '2026-10-26' })];
        await advanceSubscriptionIfMatch('u1', 'Uber', '2026-10-15', 6.5);
        expect(db.subscriptions.find((s) => s.id === 'uber')!.next_billing_date).not.toBe('2026-10-26');
        expect(String(db.subscriptions.find((s) => s.id === 'uber-one')!.next_billing_date)).toBe('2026-10-26');
        const charge = tx('t1', 'Uber', 6.5, '2026-10-15');
        const fresh = [uberOne(), sub({ id: 'uber', merchant: 'Uber', amount: 6.5, cycle: 'monthly', billing_day: 26, next_billing_date: '2026-10-26' })];
        // The reserve rule alone, on the un-advanced rows (forget what the advance above wrote down): Uber One stays (5.99); Uber's
        // occurrence is the one the charge pays. Same pick as the date mover made.
        __resetBillSettlementsForTests();
        expect(reserveOf(at('2026-10-15'), asTxns([charge]), asSubs(fresh), 20)).toBeCloseTo(5.99, 6);
    });

    it('an exact, strong match is still released early (control): "Uber One" £5.99 paid 11 days early', () => {
        setNow('2026-10-15');
        expect(reserveOf(at('2026-10-15'), asTxns([tx('t1', 'Uber One', 5.99, '2026-10-15')]), asSubs([uberOne()]), 20)).toBeCloseTo(0, 6);
    });
});

describe('4. the biller\'s earlier-day path settles only the occurrence the charge pays', () => {
    it('weekly bill due 13 Oct, paid 12 Oct, opened on 26 Oct: the date moves ONE cycle (20 Oct), guarded by the date it read; catch-up is left to the next pass', async () => {
        setNow('2026-10-26');
        db.subscriptions = [sub({ next_billing_date: '2026-10-13' })];
        db.transactions = [tx('t1', 'Gym', 20, '2026-10-12')];
        await processSubscriptionBilling();
        expect(mockRpc).not.toHaveBeenCalled();
        const moves = updates.filter((u) => u.table === 'subscriptions');
        expect(moves).toHaveLength(1);
        expect(String(moves[0].patch.next_billing_date).slice(0, 10)).toBe('2026-10-20');
        expect(moves[0].filters).toContainEqual(['next_billing_date', '2026-10-13']);
    });

    it('a row another device already moved (the saved date no longer matches) is left alone', async () => {
        setNow('2026-10-26');
        db.subscriptions = [sub({ next_billing_date: '2026-10-13' })];
        db.transactions = [tx('t1', 'Gym', 20, '2026-10-12')];
        // another device advances the row between the biller's read and its write
        const original = db.subscriptions[0];
        const read = jest.spyOn(db.subscriptions, 'filter').mockImplementationOnce(() => { const copy = [{ ...original }]; original.next_billing_date = '2026-10-20'; return copy; });
        await processSubscriptionBilling();
        read.mockRestore();
        expect(String(original.next_billing_date).slice(0, 10)).toBe('2026-10-20');
        expect(mockRpc).not.toHaveBeenCalled();
    });
});

describe('runway: the same late-payment rule', () => {
    it('a settled charge counts once as a bill payment, not twice', () => {
        setNow('2026-11-03');
        const runway: RunwayRecord = { id: 'r', starting_amount: 400, currency: 'GBP', start_date: '2026-11-01', end_date: '2026-11-14', status: 'active', topups: [], created_at: '2026-11-01T08:00:00.000Z' };
        const charge = tx('t1', 'Gym', 20, '2026-11-03') as unknown as RunwayTxn;
        const schedule: BillSchedule = { subscriptions: [sub() as never], obligations: [], planned: [] };
        const reserve = reserveBills(schedule, 'GBP', new Date(2026, 10, 14), at('2026-11-03'), [charge]);
        const state = computeRunwayState({ runway, transactions: [charge], now: at('2026-11-03'), billReserve: reserve });
        expect(reserve.paidToday).toBeCloseTo(20, 6);
        expect(state.everydaySpentToday).toBeCloseTo(0, 6);
    });
});

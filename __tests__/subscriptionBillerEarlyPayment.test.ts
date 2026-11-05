/**
 * The auto-biller must not charge a bill the person already paid early (logging-habit gate, 4 Nov 2026).
 *
 * processSubscriptionBilling's idempotency check used to look only at charges created TODAY, so rent paid by a
 * typed / scanned expense on the 21st was billed AGAIN on the 26th. It now looks back to the start of the
 * occurrence's settle window (half a cycle before the due date: after last cycle's own charge, before a
 * payment a week ahead). bill_subscription only accepts a matching charge from yesterday on, so an earlier
 * payment moves the date on client-side and charges nothing.
 */
const mockSub: { current: Record<string, unknown> } = { current: {} };
const mockTxns: { current: Record<string, unknown>[] } = { current: [] };
const mockSubUpdates: Record<string, unknown>[] = [];
const mockRpc = jest.fn();
const mockGte: string[] = [];

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getUser: jest.fn(async () => ({ data: { user: { id: 'u1' } } })) },
        rpc: (...a: unknown[]) => mockRpc(...a),
        from: jest.fn((table: string) => {
            const chain: any = {};
            let gte: string | null = null;
            let amountEq: number | null = null;
            chain.select = () => chain;
            chain.eq = (col: string, val: unknown) => { if (col === 'amount') amountEq = Number(val); return chain; };
            chain.neq = () => chain;
            chain.is = () => chain;
            chain.lte = () => chain;
            chain.limit = () => chain;
            chain.gte = (_col: string, iso: string) => { gte = iso; mockGte.push(iso); return chain; };
            chain.lt = () => chain;
            chain.update = (patch: Record<string, unknown>) => { mockSubUpdates.push(patch); return chain; };
            chain.single = () => Promise.resolve({ data: { manual_wallet_balance: 500, currency_symbol: '£', currency_code: 'GBP' }, error: null });
            chain.then = (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => {
                let data: unknown = [];
                if (table === 'subscriptions') data = [mockSub.current];
                if (table === 'transactions') {
                    // the DB applies the lookback bound itself
                    data = mockTxns.current
                        .filter((t) => !gte || new Date(t.created_at as string).getTime() >= new Date(gte).getTime())
                        .filter((t) => amountEq === null || Number(t.amount) === amountEq);
                }
                return Promise.resolve({ data, error: null }).then(res, rej);
            };
            return chain;
        }),
    },
}));
jest.mock('../lib/access/accessGateRegistry', () => ({ accessBlocks: () => false }));
jest.mock('../lib/access/accessNotes', () => ({ noteReturnAction: jest.fn() }));
jest.mock('../lib/subscriptionDetector', () => ({ hydrateSubscriptionSource: (x: unknown) => x, SUBSCRIPTION_WITH_SOURCE_SELECT: '*' }));
jest.mock('../lib/subscriptionNotifications', () => ({ scheduleSubscriptionReminder: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));
jest.mock('../lib/plan/planMath', () => ({ todayIso: () => '2026-10-26' }));
jest.mock('../lib/bnpl', () => ({ applyBnplPayment: jest.fn(), catchUpBnpl: jest.fn() }));

import { processSubscriptionBilling } from '../lib/subscriptionBilling';

const NOW = new Date(2026, 9, 26, 12);
const tx = (id: string, created: Date, over: Record<string, unknown> = {}) => ({ id, merchant: 'Rent', amount: -100, created_at: created.toISOString(), ...over });

beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['setTimeout', 'setInterval', 'setImmediate', 'clearTimeout', 'clearInterval', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance', 'hrtime'] });
    mockSub.current = {
        id: 'sub-rent', merchant: 'Rent', amount: 100, cycle: 'monthly', billing_day: 26, next_billing_date: '2026-10-26',
        is_sample: false, is_bnpl: false, source_bank_account_id: null, currency_code: null,
    };
    mockTxns.current = [];
    mockSubUpdates.length = 0;
    mockGte.length = 0;
    mockRpc.mockReset().mockResolvedValue({ data: { amount: 100, next_billing_date: '2026-11-26', new_balance: 400 }, error: null });
});
afterEach(() => jest.useRealTimers());

describe('processSubscriptionBilling: a bill paid early is not charged again', () => {
    it('nothing paid: the biller charges the due bill (no matching transaction passed)', async () => {
        const result = await processSubscriptionBilling();
        expect(mockRpc).toHaveBeenCalledWith('bill_subscription', expect.objectContaining({ p_subscription_id: 'sub-rent', p_matching_transaction: null }));
        expect(result?.billed).toHaveLength(1);
    });

    it('paid TODAY by a typed row: unchanged, the row is handed to bill_subscription as the match (it only advances the date)', async () => {
        mockTxns.current = [tx('t-today', new Date(2026, 9, 26, 9))];
        await processSubscriptionBilling();
        expect(mockRpc).toHaveBeenCalledWith('bill_subscription', expect.objectContaining({ p_matching_transaction: 't-today' }));
    });

    it('paid 5 days EARLY (21 Oct): nothing is charged; the date moves to the next cycle', async () => {
        mockTxns.current = [tx('t-early', new Date(2026, 9, 21, 9))];
        const result = await processSubscriptionBilling();
        expect(mockRpc).not.toHaveBeenCalled();
        expect(result).toBeNull();
        expect(mockSubUpdates).toHaveLength(1);
        expect(String(mockSubUpdates[0].next_billing_date).slice(0, 10)).toBe('2026-11-26');
    });

    it('last month\'s rent (26 Sep) is NOT this month\'s payment: the lookback starts after it, so October is charged', async () => {
        mockTxns.current = [tx('t-sep', new Date(2026, 8, 26, 6))];
        await processSubscriptionBilling();
        expect(mockRpc).toHaveBeenCalledWith('bill_subscription', expect.objectContaining({ p_matching_transaction: null }));
        // lower bound: local midnight of 11 Oct (half a cycle before the 26th), well after 26 Sep
        expect(new Date(mockGte[0]).getTime()).toBe(new Date(2026, 9, 11).getTime());
    });

    it('a different amount at the same merchant is not the bill (the lookup is amount-exact): the £100 rent is charged', async () => {
        mockTxns.current = [tx('t-small', new Date(2026, 9, 21, 9), { amount: -20 })];
        await processSubscriptionBilling();
        expect(mockRpc).toHaveBeenCalledWith('bill_subscription', expect.objectContaining({ p_matching_transaction: null }));
        expect(mockSubUpdates).toHaveLength(0);
    });
});

/**
 * Seven-day access pilot, review finding H6: a balance RPC (debt payment, pot
 * move, bill auto-posting) is allowed by the database while the ledger row after
 * it is refused, so for a member without access these must stop BEFORE any
 * balance moves — never a changed balance with no record of why.
 */
import { setAccessGateRegistry, accessRefusalSource } from '../lib/access/accessGateRegistry';
import { payDebt } from '../lib/debtPayments';
import { moveMoneyToPot, withdrawFromPot } from '../lib/wallet';
import { processSubscriptionBilling } from '../lib/subscriptionBilling';

// jest.mock calls below are hoisted above these imports by babel-jest.
const mockRpc = jest.fn(() => Promise.resolve({ data: null, error: null }));
const mockFrom = jest.fn();
jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: (...a: unknown[]) => mockRpc(...(a as [])),
        from: (...a: unknown[]) => mockFrom(...a),
        auth: { getUser: jest.fn(() => Promise.resolve({ data: { user: { id: 'u1' } } })) },
    },
}));
jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn() }));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn(), fetch: jest.fn() } }));
jest.mock('expo-calendar', () => ({}));
jest.mock('expo-notifications', () => ({}));
jest.mock('../lib/subscriptionNotifications', () => ({ scheduleSubscriptionReminder: jest.fn() }));
jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn() } }));
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }), markActivatedOnce: jest.fn() }));

const SUBSCRIBE = 'Adding this needs Stash Pro now that your free week has ended. Nothing was changed.';

describe('a member without access: no balance moves', () => {
    beforeEach(() => {
        mockRpc.mockClear(); mockFrom.mockClear();
        setAccessGateRegistry({ door: () => 'subscribe', redirectsPaywall: () => true, openFor: () => {} });
    });
    afterAll(() => setAccessGateRegistry(null));

    test('the refusal names the way forward', () => {
        expect(accessRefusalSource('coreWrite')).toBe(SUBSCRIBE);
        setAccessGateRegistry({ door: () => 'start', redirectsPaywall: () => true, openFor: () => {} });
        expect(accessRefusalSource('coreWrite')).toBe('Start your free week to add this. Nothing was changed.');
    });

    test('debt payment, pot deposit and pot withdrawal stop before any RPC or read', async () => {
        expect(await payDebt({ userId: 'u1', potId: 'p', potName: 'Card', amount: 20, sourceAccountId: null })).toEqual({ success: false, error: SUBSCRIBE });
        expect(await moveMoneyToPot('u1', 20, 'p', 'Trip')).toMatchObject({ success: false, error: SUBSCRIBE });
        expect(await withdrawFromPot('u1', 20, 'p', 'Trip')).toMatchObject({ success: false, error: SUBSCRIBE });
        expect(mockRpc).not.toHaveBeenCalled();
        expect(mockFrom).not.toHaveBeenCalled();
    });

    test('bill auto-posting skips quietly instead of failing on every open', async () => {
        expect(await processSubscriptionBilling()).toBeNull();
        expect(mockFrom).not.toHaveBeenCalled();
    });

    test('legacy / entitled (nothing registered or allow): no refusal', () => {
        setAccessGateRegistry(null);
        expect(accessRefusalSource('coreWrite')).toBeNull();
        setAccessGateRegistry({ door: () => 'allow', redirectsPaywall: () => false, openFor: () => {} });
        expect(accessRefusalSource('coreWrite')).toBeNull();
    });
});

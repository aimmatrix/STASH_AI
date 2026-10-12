/**
 * Offline-queued transactions keep the wallet currency they were typed in.
 *
 * Regression for 2026-09-22: queued rows never carried currency_code, so the
 * flush inserted them with the column default 'GBP' — an NGN wallet's offline
 * expenses then dropped out of Atlas's spending review as foreign currency.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { enqueue, flushQueue, type OfflineTransaction } from '../lib/offlineQueue';
import { rememberWalletCurrency } from '../lib/walletCurrency';

jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(),
    setItem: jest.fn(),
    removeItem: jest.fn(),
}));
jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: jest.fn(), fetch: jest.fn() },
}));
// The queue's analytics (offline_record_resolved) reach PostHog through lib/analytics: never the network here.
jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn() } }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: jest.fn() }));

const USER = 'user-1';

const txn = (over: Partial<OfflineTransaction> = {}): OfflineTransaction => ({
    localId: 'l1',
    user_id: USER,
    amount: -1500,
    merchant: 'Shoprite',
    category: 'Food',
    created_at: '2026-09-22T10:00:00.000Z',
    queued_at: '2026-09-22T10:00:00.000Z',
    type: 'expense',
    ...over,
});

/** The queue as AsyncStorage last stored it. */
function storedQueue(): OfflineTransaction[] {
    const calls = (AsyncStorage.setItem as jest.Mock).mock.calls;
    return JSON.parse(calls[calls.length - 1][1]);
}

/** A client whose profiles read answers `profileCurrency`. */
function makeSupabase(profileCurrency: string | null = null) {
    const insert = jest.fn().mockResolvedValue({ error: null });
    const maybeSingle = jest.fn().mockResolvedValue({ data: { currency_code: profileCurrency }, error: null });
    const from = jest.fn((table: string) => (table === 'profiles'
        ? { select: () => ({ eq: () => ({ maybeSingle }) }) }
        : { insert }));
    return {
        insert,
        maybeSingle,
        from,
        rpc: jest.fn().mockResolvedValue({ error: null }),
        auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: USER } } }) },
    };
}

beforeEach(() => {
    jest.clearAllMocks();
    rememberWalletCurrency('someone-else', 'USD');
    (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify([]));
});

describe('enqueue', () => {
    it('stamps the remembered wallet currency on a row that has none', async () => {
        rememberWalletCurrency(USER, 'NGN');
        await enqueue(txn());
        expect(storedQueue()[0].currency_code).toBe('NGN');
    });

    it("keeps a row's own currency", async () => {
        rememberWalletCurrency(USER, 'NGN');
        await enqueue(txn({ currency_code: 'eur' }));
        expect(storedQueue()[0].currency_code).toBe('EUR');
    });

    it('leaves it unset when the wallet currency is not known yet', async () => {
        await enqueue(txn());
        expect(storedQueue()[0].currency_code).toBeUndefined();
    });
});

describe('flushQueue', () => {
    it('inserts the currency the row was queued with, without reading the profile', async () => {
        (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify([txn({ currency_code: 'NGN' })]));
        const sb = makeSupabase('EUR');

        await flushQueue(sb as never);

        expect(sb.insert).toHaveBeenCalledWith(expect.objectContaining({ currency_code: 'NGN', amount: -1500 }));
        expect(sb.from).not.toHaveBeenCalledWith('profiles');
    });

    it('stamps a row queued before the fix with the current wallet currency', async () => {
        (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify([txn()]));
        const sb = makeSupabase('NGN');

        await flushQueue(sb as never);

        expect(sb.from).toHaveBeenCalledWith('profiles');
        expect(sb.insert).toHaveBeenCalledWith(expect.objectContaining({ currency_code: 'NGN' }));
    });

    it('still syncs the row when the wallet currency cannot be read', async () => {
        (AsyncStorage.getItem as jest.Mock).mockResolvedValue(JSON.stringify([txn()]));
        const sb = makeSupabase(null);

        const res = await flushQueue(sb as never);

        expect(res.synced).toBe(1);
        expect(sb.insert.mock.calls[0][0]).not.toHaveProperty('currency_code');
    });
});

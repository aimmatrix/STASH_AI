/**
 * The queue primitives Quick Expense's write-ahead save leans on
 * (components/QuickExpenseModal.tsx): a silent enqueue, writes that cannot lose
 * each other's updates, and a hold that keeps the flush off a row whose own live
 * save is still running. Real AsyncStorage mock, no per-call stubs.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import { OFFLINE_QUEUE_CHANGED_EVENT } from '../lib/offlineEvents';
import {
    dequeue,
    enqueue,
    flushQueue,
    getQueue,
    holdForLiveSave,
    type OfflineTransaction,
} from '../lib/offlineQueue';

jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: jest.fn(), fetch: jest.fn() },
}));
jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn() } }));
jest.mock('../lib/roundupSweep', () => ({ maybeSweepRoundup: jest.fn() }));

const USER = 'user-1';
const txn = (localId: string): OfflineTransaction => ({
    localId,
    user_id: USER,
    amount: -5,
    merchant: 'Coffee',
    category: 'Food',
    type: 'expense',
    created_at: '2026-10-12T09:00:00.000Z',
    queued_at: '2026-10-12T09:00:00.000Z',
    currency_code: 'GBP',
});
const ids = async () => (await getQueue()).map((row) => row.localId);

function makeSupabase() {
    const insert = jest.fn().mockResolvedValue({ error: null });
    return {
        insert,
        rpc: jest.fn().mockResolvedValue({ error: null }),
        auth: { getUser: jest.fn().mockResolvedValue({ data: { user: { id: USER } } }) },
        from: jest.fn(() => ({ insert })),
    };
}

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
});

describe('enqueue({ silent })', () => {
    it('tells the banner and dashboard about a normal enqueue, and nobody about a silent one', async () => {
        const changed = jest.fn();
        const sub = DeviceEventEmitter.addListener(OFFLINE_QUEUE_CHANGED_EVENT, changed);
        try {
            await enqueue(txn('a'), { silent: true });
            expect(changed).not.toHaveBeenCalled();
            await enqueue(txn('b'));
            expect(changed).toHaveBeenCalledTimes(1);
            expect(await ids()).toEqual(['a', 'b']);
        } finally {
            sub.remove();
        }
    });
});

describe('queue writes are serialised', () => {
    it('overlapping enqueues and dequeues keep every row that should survive, in call order', async () => {
        await enqueue(txn('old'));
        await Promise.all([enqueue(txn('a')), dequeue('old', { silent: true }), enqueue(txn('b')), enqueue(txn('c'))]);
        expect(await ids()).toEqual(['a', 'b', 'c']);
    });

    it('one failing write does not wedge the writes behind it', async () => {
        const setItem = AsyncStorage.setItem as jest.Mock;
        const real = setItem.getMockImplementation();
        setItem.mockRejectedValueOnce(new Error('disk full'));
        try {
            const failed = enqueue(txn('a'));
            const ok = enqueue(txn('b'));
            await expect(failed).rejects.toThrow('disk full');
            await expect(ok).resolves.toBeUndefined();
            expect(await ids()).toEqual(['b']);
        } finally {
            setItem.mockImplementation(real);
        }
    });
});

describe('holdForLiveSave', () => {
    it('keeps the flush off a held row until it is released, then the flush sends it once', async () => {
        const supabase = makeSupabase();
        await enqueue(txn('live'), { silent: true });
        const release = holdForLiveSave('live');

        const held = await flushQueue(supabase, undefined, { ignoreBackoff: true });
        expect(held).toEqual({ synced: 0, failed: 0, parked: 0 });
        expect(supabase.insert).not.toHaveBeenCalled();
        expect(await ids()).toEqual(['live']);

        release();
        const freed = await flushQueue(supabase, undefined, { ignoreBackoff: true });
        expect(freed).toMatchObject({ synced: 1, failed: 0, parked: 0 });
        expect(supabase.insert).toHaveBeenCalledTimes(1);
        expect(supabase.insert).toHaveBeenCalledWith(expect.objectContaining({ external_id: 'local:live' }));
        expect(await ids()).toEqual([]);
    });

    it('holds only the row it names: other queued rows still flush', async () => {
        const supabase = makeSupabase();
        await enqueue(txn('live'), { silent: true });
        await enqueue(txn('other'), { silent: true });
        const release = holdForLiveSave('live');
        try {
            const result = await flushQueue(supabase, undefined, { ignoreBackoff: true });
            expect(result).toMatchObject({ synced: 1, failed: 0 });
            expect(await ids()).toEqual(['live']);
        } finally {
            release();
        }
    });
});

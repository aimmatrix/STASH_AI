/**
 * The offline queue's analytics (analytics schema 2, final_design.md §A.2):
 *   - offline_record_resolved when a queued row leaves the active queue
 *     (synced, already on the server, parked, removed by the user), with a
 *     per-row resolution counter (`res_n`) that survives park + restore;
 *   - offline_queue_discarded when rows are destroyed (sign-out / deletion via
 *     measureOfflineDiscard, a cleared dead letter).
 * The analytics meta on a queued row never reaches the insert, nothing the user
 * typed (amount, merchant, date, localId) is ever sent, and an analytics failure
 * never changes what the queue does. Every captured event is checked against the
 * catalogue on its own (RULE 7).
 */

const asyncStore: Record<string, string> = {};
/** Every AsyncStorage call in order, e.g. ['getItem', key], ['clear']. */
const mockStorageCalls: string[][] = [];
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn((k: string) => {
            mockStorageCalls.push(['getItem', k]);
            return Promise.resolve(asyncStore[k] ?? null);
        }),
        setItem: jest.fn((k: string, v: string) => {
            mockStorageCalls.push(['setItem', k]);
            asyncStore[k] = v;
            return Promise.resolve();
        }),
        removeItem: jest.fn((k: string) => {
            mockStorageCalls.push(['removeItem', k]);
            delete asyncStore[k];
            return Promise.resolve();
        }),
        clear: jest.fn(() => {
            mockStorageCalls.push(['clear']);
            for (const k of Object.keys(asyncStore)) delete asyncStore[k];
            return Promise.resolve();
        }),
        multiGet: jest.fn(),
    },
}));

const mockNetInfoListeners: ((state: { isConnected: boolean; isInternetReachable: boolean }) => void)[] = [];
jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: {
        addEventListener: jest.fn((fn: (state: { isConnected: boolean; isInternetReachable: boolean }) => void) => {
            mockNetInfoListeners.push(fn);
            return jest.fn();
        }),
    },
}));
jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn() } }));
jest.mock('../lib/roundupSweep', () => ({ __esModule: true, maybeSweepRoundup: jest.fn(() => Promise.resolve(null)) }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    clearDeadLetter,
    enqueue,
    flushQueue,
    flushQueueSafe,
    getDeadLetter,
    getQueue,
    measureOfflineDiscard,
    MAX_FLUSH_ATTEMPTS,
    removeParked,
    restoreDeadLetter,
    startAutoSync,
    type OfflineTransaction,
} from '../lib/offlineQueue';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import { validateCanonical } from '../lib/analyticsCatalogue';

const { posthog } = jest.requireMock('../lib/posthog') as { posthog: { capture: jest.Mock } };

const USER = 'user-1';
const QK = '6f1d2c3b-4a5e-4f60-8172-93a4b5c6d7e8';
const JID = '0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d';
const LOCAL_ID = 'local-77-secret';

const row = (overrides: Partial<OfflineTransaction> = {}): OfflineTransaction => ({
    localId: LOCAL_ID,
    user_id: USER,
    amount: -12.34,
    merchant: 'Pret Victoria',
    category: 'Food',
    created_at: '2026-10-11T08:15:00.000Z',
    queued_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    type: 'expense',
    currency_code: 'GBP',
    analytics: { qk: QK, jid: JID, origin: 'qe_offline', input_method: 'typed' },
    ...overrides,
});

const supabaseWith = (insertResults: { error: unknown }[]) => {
    const inserts: Record<string, unknown>[] = [];
    let n = 0;
    return {
        inserts,
        client: {
            auth: { getUser: () => Promise.resolve({ data: { user: { id: USER } } }) },
            from: () => ({
                insert: (payload: Record<string, unknown>) => {
                    inserts.push(payload);
                    return Promise.resolve(insertResults[Math.min(n++, insertResults.length - 1)]);
                },
            }),
            rpc: () => Promise.resolve({ error: null }),
        },
    };
};

/** The captured canonical events (policy/feature stamps dropped), each RULE-7 validated. */
function events(name?: string): Record<string, unknown>[] {
    return posthog.capture.mock.calls
        .filter(([event]) => (name ? event === name : String(event).startsWith('offline_')))
        .map(([event, props]) => {
            const { feature: _f, feature_area: _a, policy_edits: _p, ...rest } = props as Record<string, unknown>;
            const before = getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length;
            expect(validateCanonical(event as string, rest).edits).toBe(0);
            expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length).toBe(before);
            return rest;
        });
}

/** Nothing the user typed or a DB/queue key: only enums, bands, ints and the local uuids. */
function expectNoContent(): void {
    const sent = JSON.stringify(posthog.capture.mock.calls);
    for (const value of ['Pret', '12.34', '2026-10-11', LOCAL_ID, 'local:', USER]) expect(sent).not.toContain(value);
}

const flushMicrotasks = async () => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
};

beforeEach(() => {
    for (const k of Object.keys(asyncStore)) delete asyncStore[k];
    mockStorageCalls.length = 0;
    posthog.capture.mockReset();
    resetPolicyViolations();
});

describe('offline_record_resolved', () => {
    it('a synced row: the meta never reaches the insert, and the resolution carries only its keys and buckets', async () => {
        await enqueue(row());
        const { inserts, client } = supabaseWith([{ error: null }]);
        await flushQueue(client, undefined, { trigger: 'banner_retry' });

        expect(inserts).toHaveLength(1);
        expect(inserts[0]).not.toHaveProperty('analytics');
        expect(Object.keys(inserts[0]).sort()).toEqual(
            ['amount', 'category', 'created_at', 'currency_code', 'external_id', 'merchant', 'type', 'user_id'],
        );
        expect(events('offline_record_resolved')).toEqual([{
            origin: 'qe_offline', record_kind: 'expense', resolution: 'synced', res_n: 1, attempts: 0,
            queue_age: '1_6h', trigger: 'banner_retry', qk: QK, journey_id: JID, input_method: 'typed',
        }]);
        expectNoContent();
    });

    it('a row already on the server (23505) is already_on_server', async () => {
        await enqueue(row());
        const { client } = supabaseWith([{ error: { code: '23505', message: 'duplicate key value violates unique constraint "idx_transactions_user_external_id"' } }]);
        await flushQueue(client);
        expect(events('offline_record_resolved')).toEqual([expect.objectContaining({ resolution: 'already_on_server', trigger: 'unknown', res_n: 1 })]);
    });

    it('a permanently rejected row is parked rejected_permanent with its closed code', async () => {
        await enqueue(row());
        const { client } = supabaseWith([{ error: { code: '23514', message: 'violates check constraint "transactions_type_check"' } }]);
        await flushQueue(client, undefined, { trigger: 'netinfo' });
        expect(events('offline_record_resolved')).toEqual([expect.objectContaining({
            resolution: 'parked', park_reason: 'rejected_permanent', error_code: 'constraint', attempts: 1, res_n: 1, trigger: 'netinfo',
        })]);
        expectNoContent();
    });

    it('a row out of attempts is parked max_attempts', async () => {
        await enqueue(row({ attempts: MAX_FLUSH_ATTEMPTS - 1, lastAttemptAt: new Date(0).toISOString() }));
        const { client } = supabaseWith([{ error: { message: 'Network request failed' } }]);
        await flushQueue(client);
        expect(events('offline_record_resolved')).toEqual([expect.objectContaining({
            resolution: 'parked', park_reason: 'max_attempts', error_code: 'network', attempts: MAX_FLUSH_ATTEMPTS,
        })]);
    });

    it('a transient failure that still has attempts left resolves nothing', async () => {
        await enqueue(row());
        const { client } = supabaseWith([{ error: { message: 'Network request failed' } }]);
        await flushQueue(client);
        expect(events()).toEqual([]);
    });

    it('res_n survives park + restore: parked (1), then synced (2), the same qk throughout', async () => {
        await enqueue(row());
        const rejected = supabaseWith([{ error: { code: '23514', message: 'check' } }]);
        await flushQueue(rejected.client);
        expect((await getDeadLetter())[0].analytics).toMatchObject({ qk: QK, res_n: 1 });

        await restoreDeadLetter();
        expect((await getQueue())[0].analytics).toMatchObject({ qk: QK, res_n: 1 });
        const ok = supabaseWith([{ error: null }]);
        await flushQueue(ok.client, undefined, { trigger: 'needs_attention_retry' });

        const resolved = events('offline_record_resolved');
        expect(resolved.map((e) => [e.resolution, e.res_n, e.qk])).toEqual([['parked', 1, QK], ['synced', 2, QK]]);
        expect(ok.inserts[0]).not.toHaveProperty('analytics');
    });

    it('a row queued before schema 2 (no meta) is legacy_unknown with no qk', async () => {
        const legacy = row();
        delete legacy.analytics;
        delete legacy.type;
        await enqueue(legacy);
        const { client } = supabaseWith([{ error: null }]);
        await flushQueue(client);
        const [resolved] = events('offline_record_resolved');
        expect(resolved).toMatchObject({ origin: 'legacy_unknown', record_kind: 'expense', resolution: 'synced', res_n: 1 });
        expect(resolved).not.toHaveProperty('qk');
        expect(resolved).not.toHaveProperty('journey_id');
    });

    it('a parked row the user removes is removed_by_user (trigger user)', async () => {
        await enqueue(row());
        await flushQueue(supabaseWith([{ error: { code: '23514', message: 'check' } }]).client);
        posthog.capture.mockReset();
        expect(await removeParked(LOCAL_ID)).toBe(true);
        expect(events('offline_record_resolved')).toEqual([expect.objectContaining({
            resolution: 'removed_by_user', trigger: 'user', res_n: 2, qk: QK,
        })]);
        // A localId that is not there removes and reports nothing.
        posthog.capture.mockReset();
        expect(await removeParked('nope')).toBe(false);
        expect(events()).toEqual([]);
    });

    it('auto-sync flushes with trigger netinfo; flushQueueSafe passes its caller\'s trigger', async () => {
        await enqueue(row());
        const { client } = supabaseWith([{ error: null }]);
        const stop = startAutoSync(client);
        mockNetInfoListeners[mockNetInfoListeners.length - 1]({ isConnected: true, isInternetReachable: true });
        await flushMicrotasks();
        await new Promise((resolve) => setTimeout(resolve, 0));
        stop();
        expect(events('offline_record_resolved')).toEqual([expect.objectContaining({ trigger: 'netinfo' })]);

        posthog.capture.mockReset();
        await enqueue(row({ localId: 'local-78', analytics: { qk: QK, origin: 'pot_transfer_audit' }, type: 'transfer', skipWalletAdjust: true }));
        await flushQueueSafe(supabaseWith([{ error: null }]).client, undefined, { trigger: 'bank_account_screen' });
        expect(events('offline_record_resolved')).toEqual([expect.objectContaining({
            trigger: 'bank_account_screen', origin: 'pot_transfer_audit', record_kind: 'transfer',
        })]);
    });

    it('a throwing PostHog never changes what the flush does', async () => {
        posthog.capture.mockImplementation(() => { throw new Error('analytics down'); });
        await enqueue(row());
        const { inserts, client } = supabaseWith([{ error: null }]);
        await expect(flushQueue(client)).resolves.toEqual({ synced: 1, failed: 0, parked: 0 });
        expect(inserts).toHaveLength(1);
        expect(await getQueue()).toEqual([]);
    });
});

describe('offline_queue_discarded', () => {
    it('sign-out: both reads are dispatched before the clear that follows in the same tick', async () => {
        await enqueue(row());
        await enqueue(row({ localId: 'local-2', analytics: undefined }));
        asyncStore['@stashai_offline_dead_letter'] = JSON.stringify([{ ...row({ localId: 'local-3' }), parkedAt: 'x', parkedReason: 'y' }]);
        mockStorageCalls.length = 0;

        measureOfflineDiscard('sign_out');
        await AsyncStorage.clear();

        // The reads went out first (native AsyncStorage keeps request order); never multiGet.
        expect(mockStorageCalls.slice(0, 3)).toEqual([
            ['getItem', '@stashai_offline_queue'],
            ['getItem', '@stashai_offline_dead_letter'],
            ['clear'],
        ]);
        expect(AsyncStorage.multiGet).not.toHaveBeenCalled();
        await flushMicrotasks();
        expect(events('offline_queue_discarded')).toEqual([{
            reason: 'sign_out', pending_band: '2-5', parked_band: '1', read_ok: true, oldest_pending_age: '1_6h',
        }]);
        expectNoContent();
    });

    it('nothing to lose: no event', async () => {
        measureOfflineDiscard('account_delete');
        await flushMicrotasks();
        expect(events()).toEqual([]);
    });

    it('a read that fails reports read_ok:false, and nothing ever throws into the sign-out', async () => {
        (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(() => Promise.reject(new Error('disk')));
        expect(() => measureOfflineDiscard('sign_out')).not.toThrow();
        await flushMicrotasks();
        expect(events('offline_queue_discarded')).toEqual([{ reason: 'sign_out', pending_band: '0', parked_band: '0', read_ok: false }]);

        (AsyncStorage.getItem as jest.Mock).mockImplementationOnce(() => { throw new Error('sync throw'); });
        expect(() => measureOfflineDiscard('account_delete')).not.toThrow();
        posthog.capture.mockImplementation(() => { throw new Error('analytics down'); });
        await enqueue(row());
        expect(() => measureOfflineDiscard('sign_out')).not.toThrow();
        await flushMicrotasks();
    });

    it('clearing the dead letter reports what was parked (the active queue is untouched)', async () => {
        await enqueue(row());
        asyncStore['@stashai_offline_dead_letter'] = JSON.stringify([
            { ...row({ localId: 'p1' }), parkedAt: 'x', parkedReason: 'y' },
            { ...row({ localId: 'p2' }), parkedAt: 'x', parkedReason: 'y' },
        ]);
        await clearDeadLetter();
        await flushMicrotasks();
        expect(await getDeadLetter()).toEqual([]);
        expect(await getQueue()).toHaveLength(1);
        expect(events('offline_queue_discarded')).toEqual([{
            reason: 'user_cleared_dead_letter', pending_band: '0', parked_band: '2-5', read_ok: true,
        }]);

        posthog.capture.mockReset();
        await clearDeadLetter();
        await flushMicrotasks();
        expect(events()).toEqual([]);
    });
});

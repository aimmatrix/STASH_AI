/**
 * __tests__/accessAllowanceOfflineQueue.test.ts
 *
 * Offline expenses of an expired member on the free weekly allowance (DECISIONS D26), through the REAL offline queue
 * against a small fake of the database rule:
 *   - an expired member has no admission, so a queued expense takes a slot of the week in which the server receives it;
 *   - the ones beyond the allowance are refused with PT402 access_required and the hint allowance_used: KEPT on the
 *     phone (the existing access-blocked path), never parked, never dropped, never retried by an ordinary flush;
 *   - when a new week brings room, the kept ones go up (flush with retryAccessBlocked, what the provider does), each
 *     exactly once, and the rest stay kept;
 *   - the refusal hint is not what keeps a row: the plain refusal behaves identically;
 *   - a free expense is TAGGED in the persisted queue (allowance_save), and countQueuedAllowanceUses counts the tagged rows
 *     of one account, so a restart offline still knows how many free ones are spoken for (A1) - leaving out a row whose
 *     own live save is running, and asking for a recount when that hold is released;
 *   - a flush reports the tagged rows it took off the queue, once, so the provider can count them and say
 *     access_allowance_used once per row the server took now (A4).
 */
import { DeviceEventEmitter } from 'react-native';
import { countAccessBlocked, countQueuedAllowanceUses, dequeue, enqueue, flushQueue, getQueue, holdForLiveSave, type OfflineTransaction } from '../lib/offlineQueue';
import { subscribeToAllowanceFlush, type AllowanceFlushReport } from '../lib/access/allowanceQueueEvents';
import { OFFLINE_QUEUE_CHANGED_EVENT } from '../lib/offlineEvents';
import { txnExternalIdForLocalId } from '../lib/txnIdempotency';

const asyncStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn((k: string) => Promise.resolve(asyncStore[k] ?? null)),
        setItem: jest.fn((k: string, v: string) => { asyncStore[k] = v; return Promise.resolve(); }),
        removeItem: jest.fn((k: string) => { delete asyncStore[k]; return Promise.resolve(); }),
        multiRemove: jest.fn((keys: string[]) => { for (const k of keys) delete asyncStore[k]; return Promise.resolve(); }),
    },
}));
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn(() => jest.fn()) } }));
jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn() } }));
jest.mock('../lib/roundupSweep', () => ({ __esModule: true, maybeSweepRoundup: jest.fn(() => Promise.resolve(null)) }));

const USER = 'user-1';
const row = (localId: string, extra: Partial<OfflineTransaction> = {}): OfflineTransaction => ({
    localId, user_id: USER, amount: -4.5, merchant: 'Greggs', category: 'Food', type: 'expense',
    created_at: '2026-10-24T10:00:00.000Z', queued_at: '2026-10-24T10:00:00.000Z', ...extra,
});
const free = (localId: string, extra: Partial<OfflineTransaction> = {}) => row(localId, { allowance_save: true, ...extra });
const ALLOWANCE_USED = { code: 'PT402', message: 'access_required', details: null, hint: 'allowance_used' };
const PLAIN = { code: 'PT402', message: 'access_required', details: null, hint: 'Subscribe to Stash Pro to add new records.' };

/** The database rule for an expired member: `room` manual expenses a week, then the refusal; deleting never gives one back. */
function server(opts: { room: number; refusal?: typeof ALLOWANCE_USED | typeof PLAIN }) {
    const state = { room: opts.room, inserted: [] as string[], attempts: 0 };
    const client = {
        auth: { getUser: () => Promise.resolve({ data: { user: { id: USER } } }) },
        from: () => ({
            insert: (payload: Record<string, unknown>) => {
                const key = String(payload.external_id);
                state.attempts += 1;
                if (state.inserted.includes(key)) return Promise.resolve({ error: { code: '23505', message: 'duplicate key value violates unique constraint "idx_transactions_user_external_id"' } });
                if (state.room <= 0) return Promise.resolve({ error: opts.refusal ?? ALLOWANCE_USED });
                state.room -= 1;
                state.inserted.push(key);
                return Promise.resolve({ error: null });
            },
        }),
        rpc: jest.fn(() => Promise.resolve({ data: null, error: null })),
    };
    return { client, state };
}

beforeEach(() => { for (const k of Object.keys(asyncStore)) delete asyncStore[k]; });

describe('expired member, offline expenses with the allowance on', () => {
    it('within the allowance every queued expense goes up once; beyond it the rest are KEPT, not parked', async () => {
        for (const id of ['a', 'b', 'c']) await enqueue(row(id), { silent: true });
        const srv = server({ room: 2 });
        const res = await flushQueue(srv.client, undefined, { ignoreBackoff: true });
        expect(res).toMatchObject({ synced: 2, parked: 0 });
        expect(srv.state.inserted).toEqual([txnExternalIdForLocalId('a'), txnExternalIdForLocalId('b')]);
        const left = await getQueue();
        expect(left.map(r => r.localId)).toEqual(['c']);
        expect(left[0].access_blocked_at).toBeTruthy();
        expect(await countAccessBlocked(USER)).toBe(1);
        // Never lost: no retry budget burnt either.
        expect(left[0].attempts ?? 0).toBe(0);
    });

    it('an ordinary flush leaves a kept expense alone: no request, no retry loop', async () => {
        await enqueue(row('c'), { silent: true });
        await flushQueue(server({ room: 0 }).client, undefined, { ignoreBackoff: true });
        expect(await countAccessBlocked(USER)).toBe(1);
        const srv = server({ room: 5 });
        const res = await flushQueue(srv.client, undefined, { ignoreBackoff: true });
        expect(res).toMatchObject({ synced: 0, failed: 0, parked: 0 });
        expect(srv.state.attempts).toBe(0);
        expect((await getQueue()).map(r => r.localId)).toEqual(['c']);
    });

    it('when a new week brings room the kept ones go up (retryAccessBlocked), each exactly once, and the rest stay kept', async () => {
        for (const id of ['a', 'b', 'c']) await enqueue(row(id), { silent: true });
        await flushQueue(server({ room: 0 }).client, undefined, { ignoreBackoff: true });
        expect(await countAccessBlocked(USER)).toBe(3);

        const nextWeek = server({ room: 2 });
        const res = await flushQueue(nextWeek.client, undefined, { ignoreBackoff: true, retryAccessBlocked: true });
        expect(res).toMatchObject({ synced: 2, parked: 0 });
        expect(nextWeek.state.inserted).toHaveLength(2);
        expect((await getQueue()).map(r => r.localId)).toEqual(['c']);
        expect(await countAccessBlocked(USER)).toBe(1);

        // A replay of the same flush cannot take a slot twice: the third waits for the week after.
        const again = await flushQueue(nextWeek.client, undefined, { ignoreBackoff: true, retryAccessBlocked: true });
        expect(again.synced).toBe(0);
        expect(nextWeek.state.inserted).toHaveLength(2);
        expect((await getQueue()).map(r => r.localId)).toEqual(['c']);
    });

    it('the hint does not decide anything here: the plain refusal keeps the row the same way', async () => {
        await enqueue(row('a'), { silent: true });
        const res = await flushQueue(server({ room: 0, refusal: PLAIN }).client, undefined, { ignoreBackoff: true });
        expect(res).toMatchObject({ synced: 0, parked: 0 });
        expect(await countAccessBlocked(USER)).toBe(1);
    });

    it('a queued expense carries no admission (an expired member has none) and is a plain manual expense', async () => {
        await enqueue(row('a'), { silent: true });
        const [queued] = await getQueue();
        expect(queued.access_admission_id).toBeUndefined();
        expect(queued).toMatchObject({ type: 'expense' });
        expect(queued.source).toBeUndefined(); // the column's default is 'manual', which is what the allowance counts
    });
});

describe('free expenses are tagged in the persisted queue and counted from it (A1)', () => {
    it('counts the tagged rows of one account, whether on their way or kept because the week was used up', async () => {
        await enqueue(free('a'), { silent: true });
        await enqueue(free('b'), { silent: true });
        await enqueue(row('plain'), { silent: true });
        await enqueue(free('theirs', { user_id: 'user-2' }), { silent: true });
        expect(await countQueuedAllowanceUses(USER)).toBe(2);
        expect(await countQueuedAllowanceUses('user-2')).toBe(1);
        expect(await countQueuedAllowanceUses('nobody')).toBe(0);
        // Kept (the week was used up): still spoken for, they take the next week's slots first.
        await flushQueue(server({ room: 0 }).client, undefined, { ignoreBackoff: true });
        expect(await countAccessBlocked(USER)).toBe(3);
        expect(await countQueuedAllowanceUses(USER)).toBe(2);
    });

    it('the tag is stored with the row and survives a fresh read of storage (a restart), and never goes to the server', async () => {
        await enqueue(free('a'), { silent: true });
        const [stored] = await getQueue();
        expect(stored.allowance_save).toBe(true);
        const sent: Record<string, unknown>[] = [];
        const client = { ...server({ room: 5 }).client, from: () => ({ insert: (p: Record<string, unknown>) => { sent.push(p); return Promise.resolve({ error: null }); } }) };
        await flushQueue(client, undefined, { ignoreBackoff: true });
        expect(sent).toHaveLength(1);
        expect(Object.keys(sent[0])).not.toContain('allowance_save');
    });

    it('a row whose own live save is running is not counted (that save counts it), and is again once released while still queued', async () => {
        const release = holdForLiveSave('live', { allowance: true });
        await enqueue(free('live'), { silent: true });
        await enqueue(free('other'), { silent: true });
        expect(await countQueuedAllowanceUses(USER)).toBe(1);
        const changed = jest.fn();
        const sub = DeviceEventEmitter.addListener(OFFLINE_QUEUE_CHANGED_EVENT, changed);
        release();
        sub.remove();
        // The release of an allowance hold asks for a recount (the row may have stayed queued).
        expect(changed).toHaveBeenCalledTimes(1);
        expect(await countQueuedAllowanceUses(USER)).toBe(2);
    });

    it('releasing any other hold stays silent', () => {
        const changed = jest.fn();
        const sub = DeviceEventEmitter.addListener(OFFLINE_QUEUE_CHANGED_EVENT, changed);
        holdForLiveSave('plain-live')();
        sub.remove();
        expect(changed).not.toHaveBeenCalled();
    });

    it('a row the live save finished (dequeued) is no longer counted', async () => {
        await enqueue(free('a'), { silent: true });
        expect(await countQueuedAllowanceUses(USER)).toBe(1);
        await dequeue('a', { silent: true });
        expect(await countQueuedAllowanceUses(USER)).toBe(0);
    });
});

describe('a flush reports the free expenses it took off the queue (A4)', () => {
    let reports: AllowanceFlushReport[];
    let unsubscribe: () => void;
    beforeEach(() => { reports = []; unsubscribe = subscribeToAllowanceFlush(r => reports.push(r)); });
    afterEach(() => unsubscribe());

    it('once per flush, with the tagged rows the server took now; untagged rows are not in it', async () => {
        for (const r of [free('a'), free('b'), row('plain')]) await enqueue(r, { silent: true });
        const res = await flushQueue(server({ room: 9 }).client, undefined, { ignoreBackoff: true });
        expect(res.synced).toBe(3);
        expect(reports).toEqual([{ userId: USER, inserted: 2, alreadyThere: 0 }]);
    });

    it('rows beyond the allowance (kept) are not reported; the ones within it are', async () => {
        for (const id of ['a', 'b', 'c']) await enqueue(free(id), { silent: true });
        await flushQueue(server({ room: 2 }).client, undefined, { ignoreBackoff: true });
        expect(reports).toEqual([{ userId: USER, inserted: 2, alreadyThere: 0 }]);
        // The kept one goes up in a later week: reported then, exactly once.
        await flushQueue(server({ room: 5 }).client, undefined, { ignoreBackoff: true, retryAccessBlocked: true });
        expect(reports).toEqual([
            { userId: USER, inserted: 2, alreadyThere: 0 },
            { userId: USER, inserted: 1, alreadyThere: 0 },
        ]);
    });

    it('a row the server already had (23505) counts as already there, not as inserted', async () => {
        await enqueue(free('a'), { silent: true });
        const srv = server({ room: 5 });
        srv.state.inserted.push(txnExternalIdForLocalId('a'));
        await flushQueue(srv.client, undefined, { ignoreBackoff: true });
        expect(reports).toEqual([{ userId: USER, inserted: 0, alreadyThere: 1 }]);
    });

    it('nothing is reported when nothing tagged left the queue (no empty report), and a parked row is not reported', async () => {
        await enqueue(row('plain'), { silent: true });
        await flushQueue(server({ room: 9 }).client, undefined, { ignoreBackoff: true });
        expect(reports).toEqual([]);
        await enqueue(free('bad'), { silent: true });
        const rejecting = { ...server({ room: 9 }).client, from: () => ({ insert: () => Promise.resolve({ error: { code: '23514', message: 'check violation' } }) }) };
        const res = await flushQueue(rejecting, undefined, { ignoreBackoff: true });
        expect(res.parked).toBe(1);
        expect(reports).toEqual([]);
        expect(await countQueuedAllowanceUses(USER)).toBe(0);
    });

    it('is told before the queue-changed event, so the provider moves the count before it recounts', async () => {
        await enqueue(free('a'), { silent: true });
        const order: string[] = [];
        const off = subscribeToAllowanceFlush(() => order.push('report'));
        const sub = DeviceEventEmitter.addListener(OFFLINE_QUEUE_CHANGED_EVENT, () => order.push('queue-changed'));
        await flushQueue(server({ room: 5 }).client, undefined, { ignoreBackoff: true });
        off();
        sub.remove();
        expect(order).toEqual(['report', 'queue-changed']);
    });

    it('a listener that throws cannot break a flush', async () => {
        await enqueue(free('a'), { silent: true });
        const off = subscribeToAllowanceFlush(() => { throw new Error('boom'); });
        const res = await flushQueue(server({ room: 5 }).client, undefined, { ignoreBackoff: true });
        off();
        expect(res.synced).toBe(1);
    });
});

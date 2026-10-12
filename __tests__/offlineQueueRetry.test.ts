/**
 * __tests__/offlineQueueRetry.test.ts
 *
 * Coverage for the offline queue's retry policy (lib/offlineQueue.ts):
 *   - permanent vs transient failure classification
 *   - exponential backoff and its due-check
 *   - a server-rejected row parks on the FIRST failure (the Aug 2026 incident)
 *   - a transient failure retries, then parks once the attempt budget runs out
 *   - backoff defers automatic flushes but never a user-initiated retry
 *   - parked rows stay restorable — parking is not deleting
 *   - parked state is reported to the banner as non-retryable
 *
 * The regression this locks down: lib/wallet.ts wrote type:'transfer' while the
 * DB CHECK still only allowed income/expense, so a pot audit row could never
 * insert. The old queue had no attempt cap, so it retried that doomed insert on
 * every reconnect forever behind a "1 expense needs attention · Tap to retry"
 * banner that no amount of tapping could clear.
 */

const asyncStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn((k: string) => Promise.resolve(asyncStore[k] ?? null)),
        setItem: jest.fn((k: string, v: string) => {
            asyncStore[k] = v;
            return Promise.resolve();
        }),
        removeItem: jest.fn((k: string) => {
            delete asyncStore[k];
            return Promise.resolve();
        }),
        multiRemove: jest.fn((keys: string[]) => {
            for (const k of keys) delete asyncStore[k];
            return Promise.resolve();
        }),
    },
}));

jest.mock('@react-native-community/netinfo', () => ({
    __esModule: true,
    default: { addEventListener: jest.fn(() => jest.fn()) },
}));

// The queue's analytics (offline_record_resolved) reach PostHog through lib/analytics: never the network here.
jest.mock('../lib/posthog', () => ({ posthog: { capture: jest.fn() } }));
// Round-ups reach into supabase/wallet/analytics; the queue only fires them on
// a successful sync and none of that is under test here.
jest.mock('../lib/roundupSweep', () => ({
    __esModule: true,
    maybeSweepRoundup: jest.fn(() => Promise.resolve(null)),
}));

import {
    enqueue,
    flushQueue,
    getDeadLetter,
    getQueue,
    isDueForRetry,
    isPermanentFailure,
    MAX_FLUSH_ATTEMPTS,
    nextRetryDelayMs,
    removeParked,
    restoreDeadLetter,
    type OfflineTransaction,
} from '../lib/offlineQueue';
import { formatParkedMessage, syncStatusFromResult } from '../lib/offlineEvents';
import { txnExternalIdForLocalId } from '../lib/txnIdempotency';
import { deriveOfflineBannerState } from '../lib/offlineBannerState';

const USER = 'user-1';

const txn = (overrides: Partial<OfflineTransaction> = {}): OfflineTransaction => ({
    localId: 'local-1',
    user_id: USER,
    amount: -20,
    merchant: 'Stashed to Saving',
    category: 'Manual Stash',
    created_at: '2026-08-10T20:31:35.000Z',
    queued_at: '2026-08-10T20:31:35.000Z',
    type: 'transfer',
    skipWalletAdjust: true,
    ...overrides,
});

/** Minimal supabase stub whose insert always resolves to `insertResult`. */
const supabaseStub = (insertResult: { error: unknown }) => ({
    auth: { getUser: () => Promise.resolve({ data: { user: { id: USER } } }) },
    from: () => ({ insert: () => Promise.resolve(insertResult) }),
    rpc: () => Promise.resolve({ error: null }),
});

const OK = { error: null };
/** 23514 — exactly what prod returned for every pot transfer since 2026-06-29. */
const CHECK_VIOLATION = {
    error: { code: '23514', message: 'violates check constraint "transactions_type_check"' },
};
const NETWORK_ERROR = { error: { message: 'Network request failed' } };
/**
 * 23505 on the partial unique index — what the server now returns when a retry
 * re-sends a row whose FIRST attempt actually landed but whose response we lost.
 */
const DUPLICATE_EXTERNAL_ID = {
    error: {
        code: '23505',
        message:
            'duplicate key value violates unique constraint "idx_transactions_user_external_id"',
    },
};

/**
 * Stub that records what was inserted and which RPCs fired, so the idempotency
 * tests can assert on the payload and on the follow-up wallet adjust.
 */
const capturingSupabase = (insertResult: { error: unknown }) => {
    const inserts: Record<string, unknown>[] = [];
    const rpc = jest.fn(() => Promise.resolve({ error: null }));
    return {
        inserts,
        rpc,
        client: {
            auth: { getUser: () => Promise.resolve({ data: { user: { id: USER } } }) },
            from: () => ({
                insert: (payload: Record<string, unknown>) => {
                    inserts.push(payload);
                    return Promise.resolve(insertResult);
                },
            }),
            rpc,
        },
    };
};

beforeEach(() => {
    for (const k of Object.keys(asyncStore)) delete asyncStore[k];
});

describe('isPermanentFailure', () => {
    it('treats payload-caused rejections as permanent', () => {
        expect(isPermanentFailure({ code: '23514' })).toBe(true); // CHECK
        expect(isPermanentFailure({ code: '23505' })).toBe(true); // unique
        expect(isPermanentFailure({ code: '23503' })).toBe(true); // FK
        expect(isPermanentFailure({ code: '22003' })).toBe(true); // numeric overflow
        expect(isPermanentFailure({ code: '42703' })).toBe(true); // undefined column
        expect(isPermanentFailure({ code: '42P01' })).toBe(true); // undefined table
    });

    it('treats recoverable conditions as transient so they keep their budget', () => {
        // An expired JWT clears on the next session refresh.
        expect(isPermanentFailure({ code: 'PGRST301' })).toBe(false);
        // An RLS denial can clear once the session carries the right claims.
        expect(isPermanentFailure({ code: '42501' })).toBe(false);
        // Transport failures carry no SQLSTATE at all.
        expect(isPermanentFailure({ message: 'Network request failed' })).toBe(false);
        expect(isPermanentFailure(null)).toBe(false);
        expect(isPermanentFailure(undefined)).toBe(false);
    });
});

describe('backoff', () => {
    it('doubles each attempt and caps at 30 minutes', () => {
        expect(nextRetryDelayMs(1)).toBe(30_000);
        expect(nextRetryDelayMs(2)).toBe(60_000);
        expect(nextRetryDelayMs(3)).toBe(120_000);
        expect(nextRetryDelayMs(4)).toBe(240_000);
        expect(nextRetryDelayMs(50)).toBe(30 * 60_000);
    });

    it('always lets a never-attempted row through', () => {
        const now = Date.parse('2026-08-11T12:00:00.000Z');
        expect(isDueForRetry(txn(), now)).toBe(true);
        expect(isDueForRetry(txn({ attempts: 0 }), now)).toBe(true);
    });

    it('holds a row inside its window and releases it after', () => {
        const now = Date.parse('2026-08-11T12:00:00.000Z');
        const attempted = (secondsAgo: number) =>
            txn({ attempts: 1, lastAttemptAt: new Date(now - secondsAgo * 1000).toISOString() });

        expect(isDueForRetry(attempted(5), now)).toBe(false);
        expect(isDueForRetry(attempted(29), now)).toBe(false);
        expect(isDueForRetry(attempted(31), now)).toBe(true);
    });

    it('does not strand a row on an unparseable timestamp', () => {
        const now = Date.parse('2026-08-11T12:00:00.000Z');
        expect(isDueForRetry(txn({ attempts: 2, lastAttemptAt: 'not-a-date' }), now)).toBe(true);
    });
});

describe('flushQueue — permanent rejection', () => {
    it('parks a server-rejected row on the first failure instead of retrying forever', async () => {
        await enqueue(txn());

        const result = await flushQueue(supabaseStub(CHECK_VIOLATION));

        // Never counted as synced, and never left dangling as "retryable".
        expect(result).toEqual({ synced: 0, failed: 0, parked: 1 });
        expect(await getQueue()).toHaveLength(0);

        const parked = await getDeadLetter();
        expect(parked).toHaveLength(1);
        expect(parked[0].localId).toBe('local-1');
        expect(parked[0].parkedReason).toContain('transactions_type_check');
        expect(parked[0].parkedAt).toBeTruthy();
    });

    it('leaves nothing behind for a later flush to retry', async () => {
        await enqueue(txn());
        await flushQueue(supabaseStub(CHECK_VIOLATION));

        // The bug was that this second flush re-attempted the same doomed row.
        const second = await flushQueue(supabaseStub(CHECK_VIOLATION));
        expect(second).toEqual({ synced: 0, failed: 0, parked: 0 });
        expect(await getDeadLetter()).toHaveLength(1);
    });
});

describe('flushQueue — transient failure', () => {
    it('keeps the row queued and records the attempt', async () => {
        await enqueue(txn());

        const result = await flushQueue(supabaseStub(NETWORK_ERROR));

        expect(result).toEqual({ synced: 0, failed: 1, parked: 0 });
        const queue = await getQueue();
        expect(queue).toHaveLength(1);
        expect(queue[0].attempts).toBe(1);
        expect(queue[0].lastError).toBe('Network request failed');
        expect(await getDeadLetter()).toHaveLength(0);
    });

    it('parks the row once the attempt budget is spent', async () => {
        await enqueue(txn());

        for (let i = 1; i < MAX_FLUSH_ATTEMPTS; i++) {
            const r = await flushQueue(supabaseStub(NETWORK_ERROR), undefined, {
                ignoreBackoff: true,
            });
            expect(r.failed).toBe(1);
            expect(r.parked).toBe(0);
        }

        const final = await flushQueue(supabaseStub(NETWORK_ERROR), undefined, {
            ignoreBackoff: true,
        });
        expect(final).toEqual({ synced: 0, failed: 0, parked: 1 });
        expect(await getQueue()).toHaveLength(0);

        const parked = await getDeadLetter();
        expect(parked[0].parkedReason).toContain(`${MAX_FLUSH_ATTEMPTS} attempts`);
    });

    it('recovers normally if the server comes back before the budget runs out', async () => {
        await enqueue(txn());
        await flushQueue(supabaseStub(NETWORK_ERROR));

        const result = await flushQueue(supabaseStub(OK), undefined, { ignoreBackoff: true });

        expect(result).toEqual({ synced: 1, failed: 0, parked: 0 });
        expect(await getQueue()).toHaveLength(0);
        expect(await getDeadLetter()).toHaveLength(0);
    });
});

describe('flushQueue — retry idempotency', () => {
    it('sends the external_id derived from the localId with every insert', async () => {
        await enqueue(txn({ localId: 'local-abc' }));

        const sb = capturingSupabase(OK);
        await flushQueue(sb.client);

        expect(sb.inserts).toHaveLength(1);
        expect(sb.inserts[0].external_id).toBe(txnExternalIdForLocalId('local-abc'));
        expect(sb.inserts[0].external_id).toBe('local:local-abc');
    });

    it('re-sends the SAME key on a retry, so the server can recognise the row', async () => {
        await enqueue(txn({ localId: 'local-abc' }));

        const first = capturingSupabase(NETWORK_ERROR);
        await flushQueue(first.client);
        const second = capturingSupabase(OK);
        await flushQueue(second.client, undefined, { ignoreBackoff: true });

        expect(second.inserts[0].external_id).toBe(first.inserts[0].external_id);
    });

    it('treats a duplicate-key rejection as synced and STILL runs the wallet adjust', async () => {
        // A wallet-funded row whose insert 23505s: the prior attempt inserted
        // the row but the insert alone never moves the visible wallet (the
        // trigger only touches the dead current_account_balance column), and
        // in the dominant lost-response case that attempt died BEFORE its
        // adjust_wallet_balance call. Running the adjust here is correct in
        // that case and merely conservative (understates cash) in the rare
        // died-after-RPC window. The staged log_manual_transaction RPC makes
        // this atomic and retires the ambiguity.
        await enqueue(txn({ skipWalletAdjust: undefined, type: 'expense' }));

        const sb = capturingSupabase(DUPLICATE_EXTERNAL_ID);
        const result = await flushQueue(sb.client);

        expect(result).toEqual({ synced: 1, failed: 0, parked: 0 });
        expect(sb.rpc).toHaveBeenCalledWith('adjust_wallet_balance', expect.objectContaining({
            p_delta: expect.any(Number),
        }));
    });

    it('does NOT run the wallet adjust on the dedup path for skipWalletAdjust rows', async () => {
        // Audit/mirror rows (goal saves, wallet-audit trails) never adjust —
        // the money already moved through their own RPC.
        await enqueue(txn({ skipWalletAdjust: true, type: 'expense' }));

        const sb = capturingSupabase(DUPLICATE_EXTERNAL_ID);
        const result = await flushQueue(sb.client);

        expect(result).toEqual({ synced: 1, failed: 0, parked: 0 });
        expect(sb.rpc).not.toHaveBeenCalled();
    });

    it('dequeues the duplicate row instead of parking it as a 23xxx rejection', async () => {
        // Without the dedup check isPermanentFailure() sees 23505, calls it a
        // payload rejection, and parks a row that in fact synced.
        await enqueue(txn());

        await flushQueue(capturingSupabase(DUPLICATE_EXTERNAL_ID).client);

        expect(await getQueue()).toHaveLength(0);
        expect(await getDeadLetter()).toHaveLength(0);
    });
});

describe('flushQueue — backoff gating', () => {
    it('skips a cooling-off row without counting it as a failure', async () => {
        await enqueue(txn());
        await flushQueue(supabaseStub(NETWORK_ERROR));

        // Immediately afterwards: still inside the 30s window.
        const result = await flushQueue(supabaseStub(NETWORK_ERROR));

        expect(result).toEqual({ synced: 0, failed: 0, parked: 0 });
        const queue = await getQueue();
        expect(queue).toHaveLength(1);
        // Attempt count untouched — the row was never tried, so it never burned
        // a retry. This is what stops a reconnect storm eating the budget.
        expect(queue[0].attempts).toBe(1);
    });

    it('lets a user-initiated retry through the window', async () => {
        await enqueue(txn());
        await flushQueue(supabaseStub(NETWORK_ERROR));

        const result = await flushQueue(supabaseStub(NETWORK_ERROR), undefined, {
            ignoreBackoff: true,
        });

        expect(result.failed).toBe(1);
        expect((await getQueue())[0].attempts).toBe(2);
    });
});

describe('dead letter', () => {
    it('restores parked rows with a clean attempt count', async () => {
        await enqueue(txn());
        await flushQueue(supabaseStub(CHECK_VIOLATION));
        expect(await getQueue()).toHaveLength(0);

        const restored = await restoreDeadLetter();

        expect(restored).toBe(1);
        expect(await getDeadLetter()).toHaveLength(0);
        const queue = await getQueue();
        expect(queue).toHaveLength(1);
        expect(queue[0].localId).toBe('local-1');
        // Reset, or the row would re-park immediately on its stale count.
        expect(queue[0].attempts).toBe(0);
        expect(queue[0].lastAttemptAt).toBeUndefined();
    });

    it('syncs a restored row once the underlying cause is fixed', async () => {
        await enqueue(txn());
        await flushQueue(supabaseStub(CHECK_VIOLATION));
        await restoreDeadLetter();

        // Stand-in for the migration landing: the same row now inserts.
        const result = await flushQueue(supabaseStub(OK));

        expect(result).toEqual({ synced: 1, failed: 0, parked: 0 });
        expect(await getQueue()).toHaveLength(0);
    });

    it('does not duplicate a row that is already queued again', async () => {
        await enqueue(txn());
        await flushQueue(supabaseStub(CHECK_VIOLATION));
        await enqueue(txn()); // same localId re-enqueued from elsewhere

        await restoreDeadLetter();

        expect(await getQueue()).toHaveLength(1);
    });
});

describe('removeParked', () => {
    it('drops only the named row and leaves the rest parked', async () => {
        await enqueue(txn({ localId: 'keep' }));
        await enqueue(txn({ localId: 'drop', merchant: 'Coffee' }));
        await flushQueue(supabaseStub(CHECK_VIOLATION));
        expect(await getDeadLetter()).toHaveLength(2);

        expect(await removeParked('drop')).toBe(true);

        const left = await getDeadLetter();
        expect(left).toHaveLength(1);
        expect(left[0].localId).toBe('keep');
        expect(await getQueue()).toHaveLength(0);
    });

    it('clears the dead letter when the last row is removed', async () => {
        await enqueue(txn());
        await flushQueue(supabaseStub(CHECK_VIOLATION));

        expect(await removeParked('local-1')).toBe(true);
        expect(await getDeadLetter()).toHaveLength(0);
    });

    it('is a no-op for an unknown id or an empty id', async () => {
        await enqueue(txn());
        await flushQueue(supabaseStub(CHECK_VIOLATION));

        expect(await removeParked('nope')).toBe(false);
        expect(await removeParked('')).toBe(false);
        expect(await getDeadLetter()).toHaveLength(1);
    });

    it('does not touch the active queue', async () => {
        await enqueue(txn({ localId: 'park-me' }));
        await flushQueue(supabaseStub(CHECK_VIOLATION));
        await enqueue(txn({ localId: 'still-queued', merchant: 'Queued' }));

        expect(await removeParked('park-me')).toBe(true);
        const queue = await getQueue();
        expect(queue).toHaveLength(1);
        expect(queue[0].localId).toBe('still-queued');
        expect(await getDeadLetter()).toHaveLength(0);
    });
});

describe('parked reporting', () => {
    it('formats parked copy without offering a retry', () => {
        expect(formatParkedMessage(1, 0)).toBe("1 expense couldn't be saved");
        expect(formatParkedMessage(3, 0)).toBe("3 expenses couldn't be saved");
        expect(formatParkedMessage(1, 2)).toBe("2 expenses synced, 1 couldn't be saved");
        expect(formatParkedMessage(0, 5)).toBeNull();
    });

    it('maps a parked result to the parked phase', () => {
        expect(syncStatusFromResult({ synced: 0, failed: 0, parked: 2 })).toEqual({
            phase: 'parked',
            parked: 2,
            synced: 0,
        });
    });

    it('lets a still-retryable failure outrank parked rows', () => {
        expect(syncStatusFromResult({ synced: 0, failed: 1, parked: 1 })).toEqual({
            phase: 'failure',
            failed: 1,
        });
    });

    it('leaves existing results untouched when nothing parked', () => {
        expect(syncStatusFromResult({ synced: 2, failed: 0 })).toEqual({
            phase: 'success',
            synced: 2,
        });
    });

    it('shows parked rows as non-retryable in the banner', () => {
        expect(
            deriveOfflineBannerState({
                isOnline: true,
                pendingCount: 0,
                syncStatus: { phase: 'parked', parked: 1, synced: 0 },
                retrying: false,
            }),
        ).toEqual({
            phase: 'parked',
            message: "1 expense couldn't be saved · Tap to view",
            canRetry: false,
        });
    });
});

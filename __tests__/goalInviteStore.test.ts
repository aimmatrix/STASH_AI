/**
 * __tests__/goalInviteStore.test.ts
 *
 * Unit tests for lib/goalInviteStore.ts — the shared 30s cache + in-flight
 * dedupe over `list_goal_invites` (kills the duplicate RPC when
 * InvitesBanner and JoinGoalSheet both want the same data), the
 * present-card event channel, the 60s foreground-check throttle, and the
 * goal-invite "seen" set relocated here from InvitesBanner.
 */

const mockRpc = jest.fn();

// goalInviteStore imports lib/supabase — mock it out so the module loads
// without a real Supabase client (this test env has no .env / EXPO_PUBLIC_*).
// The mock closes over the outer `mockRpc` so it stays the same jest.fn()
// instance across jest.isolateModules() reloads below.
jest.mock('../lib/supabase', () => ({
    supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';

const OVERVIEW_A = {
    incoming: [
        {
            invite_id: 'inv-1',
            goal_id: 'goal-1',
            goal_name: 'Trip to Japan',
            goal_target: 500,
            goal_currency: 'GBP',
            sender_id: 'sender-1',
            sender_username: 'alex',
            sender_full_name: 'Alex Carter',
            created_at: '2026-01-01T00:00:00Z',
        },
    ],
    outgoing: [],
};

// Fresh module registry per test so the module-level cache, in-flight
// promise, and foreground-throttle clock all start clean (same idiom as
// __tests__/exchangeRateCache.test.ts).
async function freshModule() {
    let mod: typeof import('../lib/goalInviteStore');
    jest.isolateModules(() => {
        mod = require('../lib/goalInviteStore');
    });
    return mod!;
}

beforeEach(async () => {
    mockRpc.mockReset();
    await AsyncStorage.clear();
});

describe('fetchGoalInvites — cache TTL', () => {
    it('serves the cache within 30s without calling the RPC again', async () => {
        mockRpc.mockResolvedValue({ data: OVERVIEW_A, error: null });
        const { fetchGoalInvites } = await freshModule();

        const first = await fetchGoalInvites();
        expect(first).toEqual(OVERVIEW_A);
        expect(mockRpc).toHaveBeenCalledTimes(1);

        const second = await fetchGoalInvites();
        expect(second).toEqual(OVERVIEW_A);
        expect(mockRpc).toHaveBeenCalledTimes(1); // cache hit — no second call
    });

    it('re-fetches once the cache is older than 30s', async () => {
        mockRpc.mockResolvedValue({ data: OVERVIEW_A, error: null });
        const { fetchGoalInvites } = await freshModule();

        let now = 1_000_000;
        const spy = jest.spyOn(Date, 'now').mockImplementation(() => now);
        try {
            await fetchGoalInvites();
            expect(mockRpc).toHaveBeenCalledTimes(1);

            now += 30_001;
            await fetchGoalInvites();
            expect(mockRpc).toHaveBeenCalledTimes(2);
        } finally {
            spy.mockRestore();
        }
    });

    it('keeps serving the stale cache when the RPC errors', async () => {
        mockRpc.mockResolvedValueOnce({ data: OVERVIEW_A, error: null });
        const { fetchGoalInvites } = await freshModule();
        await fetchGoalInvites();

        mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'boom' } });
        const result = await fetchGoalInvites({ force: true });
        expect(result).toEqual(OVERVIEW_A);
    });
});

describe('fetchGoalInvites — concurrent-fetch dedupe', () => {
    it('shares one in-flight RPC call between overlapping callers', async () => {
        let resolveRpc!: (value: { data: unknown; error: null }) => void;
        mockRpc.mockReturnValue(new Promise((resolve) => { resolveRpc = resolve; }));
        const { fetchGoalInvites } = await freshModule();

        const p1 = fetchGoalInvites();
        const p2 = fetchGoalInvites();
        expect(mockRpc).toHaveBeenCalledTimes(1); // dedupe, not two calls

        resolveRpc({ data: OVERVIEW_A, error: null });
        const [r1, r2] = await Promise.all([p1, p2]);

        expect(r1).toEqual(OVERVIEW_A);
        expect(r2).toEqual(OVERVIEW_A);
        expect(mockRpc).toHaveBeenCalledTimes(1);
    });
});

describe('fetchGoalInvites — force', () => {
    it('bypasses a still-fresh cache when force:true', async () => {
        mockRpc.mockResolvedValue({ data: OVERVIEW_A, error: null });
        const { fetchGoalInvites } = await freshModule();

        await fetchGoalInvites();
        expect(mockRpc).toHaveBeenCalledTimes(1);

        await fetchGoalInvites({ force: true });
        expect(mockRpc).toHaveBeenCalledTimes(2);
    });
});

describe('clearGoalInvitesCache', () => {
    it('forces the next fetch to hit the RPC even within the TTL window', async () => {
        mockRpc.mockResolvedValue({ data: OVERVIEW_A, error: null });
        const { fetchGoalInvites, clearGoalInvitesCache } = await freshModule();

        await fetchGoalInvites();
        expect(mockRpc).toHaveBeenCalledTimes(1);

        clearGoalInvitesCache();
        await fetchGoalInvites();
        expect(mockRpc).toHaveBeenCalledTimes(2);
    });
});

describe('subscribe — cache update notifications', () => {
    it('notifies subscribers once a fresh fetch lands', async () => {
        mockRpc.mockResolvedValue({ data: OVERVIEW_A, error: null });
        const { fetchGoalInvites, subscribe } = await freshModule();

        const received: unknown[] = [];
        const unsub = subscribe((data) => received.push(data));

        await fetchGoalInvites();
        expect(received).toEqual([OVERVIEW_A]);

        unsub();
    });
});

describe('present-card event channel', () => {
    it('delivers the inviteId to subscribers and stops after unsubscribe', async () => {
        const { presentGoalInviteCard, onPresentGoalInviteCard } = await freshModule();

        const received: (string | undefined)[] = [];
        const unsub = onPresentGoalInviteCard((payload) => received.push(payload.inviteId));

        presentGoalInviteCard('inv-42');
        expect(received).toEqual(['inv-42']);

        unsub();
        presentGoalInviteCard('inv-99');
        expect(received).toEqual(['inv-42']); // no further delivery post-unsubscribe
    });

    it('supports presenting without a specific inviteId', async () => {
        const { presentGoalInviteCard, onPresentGoalInviteCard } = await freshModule();

        const received: (string | undefined)[] = [];
        const unsub = onPresentGoalInviteCard((payload) => received.push(payload.inviteId));

        presentGoalInviteCard();
        expect(received).toEqual([undefined]);

        unsub();
    });
});

describe('shouldCheckOnForeground — 60s throttle', () => {
    it('allows the first check, blocks within 60s, allows again at the boundary', async () => {
        const { shouldCheckOnForeground } = await freshModule();
        const t0 = 1_000_000;

        expect(shouldCheckOnForeground(t0)).toBe(true);
        expect(shouldCheckOnForeground(t0 + 30_000)).toBe(false);
        expect(shouldCheckOnForeground(t0 + 59_999)).toBe(false);
        expect(shouldCheckOnForeground(t0 + 60_000)).toBe(true);
    });

    it('does not advance the clock on a blocked (false) check', async () => {
        const { shouldCheckOnForeground } = await freshModule();
        const t0 = 1_000_000;

        expect(shouldCheckOnForeground(t0)).toBe(true);
        expect(shouldCheckOnForeground(t0 + 10_000)).toBe(false); // blocked
        // 60s measured from t0 (the last ALLOWED check), not from the blocked
        // call above — proves the throttle only updates its clock on success.
        expect(shouldCheckOnForeground(t0 + 60_000)).toBe(true);
    });

    it('defaults to Date.now() when no `now` is passed', async () => {
        const { shouldCheckOnForeground } = await freshModule();
        expect(shouldCheckOnForeground()).toBe(true);
    });
});

describe('goal-invite seen set', () => {
    it('round-trips ids through AsyncStorage, keyed per-user', async () => {
        const { readSeenGoalInvites, markGoalInvitesSeen } = await freshModule();

        expect(await readSeenGoalInvites('user-a')).toEqual(new Set());

        await markGoalInvitesSeen('user-a', ['inv-1', 'inv-2']);
        expect(await readSeenGoalInvites('user-a')).toEqual(new Set(['inv-1', 'inv-2']));

        // A different user's seen-set is untouched — no shared-device leakage.
        expect(await readSeenGoalInvites('user-b')).toEqual(new Set());
    });

    it('is a no-op for an empty id list', async () => {
        const { readSeenGoalInvites, markGoalInvitesSeen } = await freshModule();
        await markGoalInvitesSeen('user-a', []);
        expect(await readSeenGoalInvites('user-a')).toEqual(new Set());
    });
});

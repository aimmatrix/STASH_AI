/**
 * lib/scanAllowance.ts — the free-scan allowance read (get_free_scan_allowance)
 * and its per-user cache.
 */
const mockStorage: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (key: string) => mockStorage[key] ?? null),
        setItem: jest.fn(async (key: string, value: string) => { mockStorage[key] = value; }),
        removeItem: jest.fn(async (key: string) => { delete mockStorage[key]; }),
    },
}));
jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn(), auth: { getSession: jest.fn() } } }));
jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: jest.fn() }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { useScanAccess } from '../hooks/useScanAccess';
import {
    SCAN_ALLOWANCE_CACHE_TTL_MS,
    SCAN_HANDOFF_KEY,
    SCAN_HANDOFF_MAX_AGE_MS,
    SCAN_HANDOFF_MAX_ATTEMPTS,
    applyServerScanAllowance,
    beginScanHandoff,
    claimPendingScanHandoff,
    markScanAllowanceSpent,
    readCachedScanAllowance,
    readLiveScanAllowance,
    refreshScanAllowance,
    scanAllowanceKey,
} from '../lib/scanAllowance';
import { supabase } from '../lib/supabase';

const rpc = supabase.rpc as jest.Mock;
const getSession = supabase.auth.getSession as jest.Mock;
const mockUseAuth = useAuth as jest.Mock;
const mockUseProStatus = useProStatus as jest.Mock;

beforeEach(() => {
    jest.resetAllMocks();
    jest.useRealTimers();
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    (AsyncStorage.getItem as jest.Mock).mockImplementation(async (key: string) => mockStorage[key] ?? null);
    (AsyncStorage.setItem as jest.Mock).mockImplementation(async (key: string, value: string) => { mockStorage[key] = value; });
    (AsyncStorage.removeItem as jest.Mock).mockImplementation(async (key: string) => { delete mockStorage[key]; });
});

it('keys the cache per user', () => {
    expect(scanAllowanceKey('u1')).toBe('scan-allowance:v1:u1');
});

describe('refreshScanAllowance', () => {
    it('maps the first RPC row and writes the cache', async () => {
        rpc.mockResolvedValueOnce({ data: [{ used_count: 0, cap_count: 1, remaining: 1 }], error: null });
        const a = await refreshScanAllowance('u1');
        expect(rpc).toHaveBeenCalledWith('get_free_scan_allowance');
        expect(a).toEqual({ remaining: 1, cap: 1, fetchedAt: expect.any(String) });
        expect(Number.isNaN(Date.parse(a!.fetchedAt))).toBe(false);
        await expect(readCachedScanAllowance('u1')).resolves.toEqual(a);
    });

    it('maps a used-up allowance', async () => {
        rpc.mockResolvedValueOnce({ data: [{ used_count: 1, cap_count: 1, remaining: 0 }], error: null });
        await expect(refreshScanAllowance('u1')).resolves.toMatchObject({ remaining: 0, cap: 1 });
    });

    it('accepts a single-object response too', async () => {
        rpc.mockResolvedValueOnce({ data: { used_count: 0, cap_count: 1, remaining: 1 }, error: null });
        await expect(refreshScanAllowance('u1')).resolves.toMatchObject({ remaining: 1, cap: 1 });
    });

    it('falls back to a fresh cache on a transient RPC error', async () => {
        const fetchedAt = new Date(Date.now() - 60_000).toISOString();
        mockStorage[scanAllowanceKey('u1')] = JSON.stringify({ remaining: 1, cap: 1, fetchedAt });
        rpc.mockResolvedValueOnce({ data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } });
        await expect(refreshScanAllowance('u1')).resolves.toEqual({ remaining: 1, cap: 1, fetchedAt });
    });

    it.each(['PGRST202', '42883'])('a missing allowance function (%s: before the migration, or after its rollback) is 0 left, and replaces a cached 1', async (code) => {
        mockStorage[scanAllowanceKey('u1')] = JSON.stringify({ remaining: 1, cap: 1, fetchedAt: new Date().toISOString() });
        rpc.mockResolvedValueOnce({ data: null, error: { code, message: 'Could not find the function' } });
        await expect(refreshScanAllowance('u1')).resolves.toMatchObject({ remaining: 0 });
        await expect(readCachedScanAllowance('u1')).resolves.toMatchObject({ remaining: 0 });
    });

    it('falls back to the cache when the RPC throws, and to null with no cache', async () => {
        rpc.mockRejectedValueOnce(new Error('offline'));
        await expect(refreshScanAllowance('u1')).resolves.toBeNull();
    });

    it('treats an empty or malformed row as an error', async () => {
        rpc.mockResolvedValueOnce({ data: [], error: null });
        await expect(refreshScanAllowance('u1')).resolves.toBeNull();
        rpc.mockResolvedValueOnce({ data: [{ used_count: 0 }], error: null });
        await expect(refreshScanAllowance('u1')).resolves.toBeNull();
        expect(mockStorage[scanAllowanceKey('u1')]).toBeUndefined();
    });

    it('still returns the live value when the cache write fails', async () => {
        (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
        rpc.mockResolvedValueOnce({ data: [{ used_count: 0, cap_count: 1, remaining: 1 }], error: null });
        await expect(refreshScanAllowance('u1')).resolves.toMatchObject({ remaining: 1 });
    });

    it('does nothing without a user id', async () => {
        await expect(refreshScanAllowance('')).resolves.toBeNull();
        expect(rpc).not.toHaveBeenCalled();
    });
});

describe('readCachedScanAllowance', () => {
    it('is null on a miss, a malformed value or a storage error', async () => {
        await expect(readCachedScanAllowance('u1')).resolves.toBeNull();
        mockStorage[scanAllowanceKey('u1')] = 'not json';
        await expect(readCachedScanAllowance('u1')).resolves.toBeNull();
        mockStorage[scanAllowanceKey('u1')] = JSON.stringify({ remaining: 'x', cap: 1, fetchedAt: 'y' });
        await expect(readCachedScanAllowance('u1')).resolves.toBeNull();
        (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('io'));
        await expect(readCachedScanAllowance('u1')).resolves.toBeNull();
    });

    it('never returns another user\'s cache', async () => {
        mockStorage[scanAllowanceKey('u1')] = JSON.stringify({ remaining: 1, cap: 1, fetchedAt: new Date().toISOString() });
        await expect(readCachedScanAllowance('u2')).resolves.toBeNull();
    });

    it('does not trust a count older than the TTL, or one with no readable time', async () => {
        const at = Date.parse('2026-09-23T12:00:00.000Z');
        mockStorage[scanAllowanceKey('u1')] = JSON.stringify({ remaining: 1, cap: 1, fetchedAt: new Date(at).toISOString() });
        await expect(readCachedScanAllowance('u1', at + SCAN_ALLOWANCE_CACHE_TTL_MS)).resolves.toMatchObject({ remaining: 1 });
        await expect(readCachedScanAllowance('u1', at + SCAN_ALLOWANCE_CACHE_TTL_MS + 1)).resolves.toBeNull();
        mockStorage[scanAllowanceKey('u1')] = JSON.stringify({ remaining: 1, cap: 1, fetchedAt: 'x' });
        await expect(readCachedScanAllowance('u1')).resolves.toBeNull();
    });
});

describe('markScanAllowanceSpent', () => {
    it('caches 0 left at once, keeping the cap', async () => {
        mockStorage[scanAllowanceKey('u1')] = JSON.stringify({ remaining: 1, cap: 1, fetchedAt: new Date().toISOString() });
        await markScanAllowanceSpent('u1');
        await expect(readCachedScanAllowance('u1')).resolves.toMatchObject({ remaining: 0, cap: 1 });
    });

    it('works with no cache, and never throws on a storage error', async () => {
        await markScanAllowanceSpent('u2');
        await expect(readCachedScanAllowance('u2')).resolves.toMatchObject({ remaining: 0 });
        (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
        await expect(markScanAllowanceSpent('u3')).resolves.toBeUndefined();
    });
});

const sessionOf = (id: string, anonymous: boolean) => ({ data: { session: { user: { id, is_anonymous: anonymous } } } });
const storedHandoff = (over: Record<string, unknown> = {}) => JSON.stringify({
    token: 'tok-1', anonUserId: 'anon-1', createdAt: new Date().toISOString(), attempts: 0, ...over,
});

describe('applyServerScanAllowance', () => {
    it('caches the count a scan response carried, with its cap', async () => {
        const a = await applyServerScanAllowance('u1', { remaining: 2, cap: 3 });
        expect(a).toMatchObject({ remaining: 2, cap: 3 });
        await expect(readCachedScanAllowance('u1')).resolves.toMatchObject({ remaining: 2, cap: 3 });
    });

    it('clamps remaining to the cap and ignores unusable numbers (nothing is cached)', async () => {
        await expect(applyServerScanAllowance('u1', { remaining: 9, cap: 3 })).resolves.toMatchObject({ remaining: 3, cap: 3 });
        await expect(applyServerScanAllowance('u2', { remaining: 'x', cap: 3 })).resolves.toBeNull();
        await expect(applyServerScanAllowance('u2', { remaining: 1, cap: undefined })).resolves.toBeNull();
        await expect(applyServerScanAllowance('', { remaining: 1, cap: 3 })).resolves.toBeNull();
        await expect(readCachedScanAllowance('u2')).resolves.toBeNull();
    });

    it('never throws when the cache write fails', async () => {
        (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
        await expect(applyServerScanAllowance('u1', { remaining: 1, cap: 3 })).resolves.toMatchObject({ remaining: 1 });
    });
});

describe('beginScanHandoff', () => {
    it('anonymous session: asks the server and stores the token device-level with the anon id', async () => {
        getSession.mockResolvedValue(sessionOf('anon-1', true));
        rpc.mockResolvedValueOnce({ data: 'tok-1', error: null });
        await expect(beginScanHandoff()).resolves.toBe('tok-1');
        expect(rpc).toHaveBeenCalledWith('begin_scan_handoff');
        expect(JSON.parse(mockStorage[SCAN_HANDOFF_KEY])).toMatchObject({ token: 'tok-1', anonUserId: 'anon-1', attempts: 0 });
        expect(SCAN_HANDOFF_KEY).toBe('scan-handoff:v1');
    });

    it('a durable session never begins a hand-off', async () => {
        getSession.mockResolvedValue(sessionOf('u1', false));
        await expect(beginScanHandoff()).resolves.toBeNull();
        expect(rpc).not.toHaveBeenCalled();
        expect(mockStorage[SCAN_HANDOFF_KEY]).toBeUndefined();
    });

    it('no session: nothing happens', async () => {
        getSession.mockResolvedValue({ data: { session: null } });
        await expect(beginScanHandoff()).resolves.toBeNull();
        expect(rpc).not.toHaveBeenCalled();
    });

    it('keeps the token already held for the same guest instead of asking again', async () => {
        getSession.mockResolvedValue(sessionOf('anon-1', true));
        mockStorage[SCAN_HANDOFF_KEY] = storedHandoff();
        await expect(beginScanHandoff()).resolves.toBe('tok-1');
        expect(rpc).not.toHaveBeenCalled();
    });

    it.each([
        ['an RPC error', { data: null, error: { code: 'PGRST202', message: 'missing' } }],
        ['a null token', { data: null, error: null }],
        ['an empty token', { data: '', error: null }],
    ])('%s: returns null and stores nothing', async (_label, response) => {
        getSession.mockResolvedValue(sessionOf('anon-1', true));
        rpc.mockResolvedValueOnce(response);
        await expect(beginScanHandoff()).resolves.toBeNull();
        expect(mockStorage[SCAN_HANDOFF_KEY]).toBeUndefined();
    });

    it('never throws: a rejecting RPC, a throwing session read, a storage failure', async () => {
        getSession.mockResolvedValue(sessionOf('anon-1', true));
        rpc.mockRejectedValueOnce(new Error('offline'));
        await expect(beginScanHandoff()).resolves.toBeNull();
        getSession.mockRejectedValueOnce(new Error('boom'));
        await expect(beginScanHandoff()).resolves.toBeNull();
        rpc.mockResolvedValueOnce({ data: 'tok-2', error: null });
        (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('disk full'));
        await expect(beginScanHandoff()).resolves.toBe('tok-2');
    });

    it('gives up after 5 seconds on a hung RPC', async () => {
        jest.useFakeTimers();
        getSession.mockResolvedValue(sessionOf('anon-1', true));
        rpc.mockReturnValueOnce(new Promise(() => {}));
        const p = beginScanHandoff();
        await jest.advanceTimersByTimeAsync(5001);
        await expect(p).resolves.toBeNull();
    });
});

describe('claimPendingScanHandoff', () => {
    beforeEach(() => {
        getSession.mockResolvedValue(sessionOf('u1', false));
        mockStorage[SCAN_HANDOFF_KEY] = storedHandoff();
    });

    it.each(['claimed', 'already_claimed', 'claimed_elsewhere', 'invalid', 'expired', 'not_allowed'])(
        'terminal outcome %s deletes the token',
        async (outcome) => {
            rpc.mockResolvedValueOnce({ data: [{ outcome, carried: 1, remaining: 2 }], error: null });
            await expect(claimPendingScanHandoff('u1')).resolves.toMatchObject({ outcome, carried: 1, remaining: 2 });
            expect(rpc).toHaveBeenCalledWith('claim_scan_handoff', { p_token: 'tok-1' });
            expect(mockStorage[SCAN_HANDOFF_KEY]).toBeUndefined();
        },
    );

    it('an RPC error keeps the token and counts the attempt', async () => {
        rpc.mockResolvedValueOnce({ data: null, error: { code: '57014', message: 'timeout' } });
        await expect(claimPendingScanHandoff('u1')).resolves.toBeNull();
        expect(JSON.parse(mockStorage[SCAN_HANDOFF_KEY])).toMatchObject({ token: 'tok-1', attempts: 1 });
    });

    it('a rejected call and an unknown outcome are retryable too', async () => {
        rpc.mockRejectedValueOnce(new Error('offline'));
        await claimPendingScanHandoff('u1');
        rpc.mockResolvedValueOnce({ data: [{ outcome: 'something_new' }], error: null });
        await claimPendingScanHandoff('u1');
        expect(JSON.parse(mockStorage[SCAN_HANDOFF_KEY])).toMatchObject({ attempts: 2 });
    });

    it('drops the token on the 5th failed attempt', async () => {
        mockStorage[SCAN_HANDOFF_KEY] = storedHandoff({ attempts: SCAN_HANDOFF_MAX_ATTEMPTS - 1 });
        rpc.mockRejectedValueOnce(new Error('offline'));
        await claimPendingScanHandoff('u1');
        expect(mockStorage[SCAN_HANDOFF_KEY]).toBeUndefined();
    });

    it('drops a token that is already at the attempt limit, or older than 30 days, without calling the server', async () => {
        mockStorage[SCAN_HANDOFF_KEY] = storedHandoff({ attempts: SCAN_HANDOFF_MAX_ATTEMPTS });
        await claimPendingScanHandoff('u1');
        expect(mockStorage[SCAN_HANDOFF_KEY]).toBeUndefined();
        mockStorage[SCAN_HANDOFF_KEY] = storedHandoff({ createdAt: new Date(Date.now() - SCAN_HANDOFF_MAX_AGE_MS - 1000).toISOString() });
        await claimPendingScanHandoff('u1');
        expect(mockStorage[SCAN_HANDOFF_KEY]).toBeUndefined();
        expect(rpc).not.toHaveBeenCalled();
    });

    it('only a durable session claims: an anonymous session, another user id, or no session keeps the token untouched', async () => {
        getSession.mockResolvedValueOnce(sessionOf('anon-1', true));
        await expect(claimPendingScanHandoff('anon-1')).resolves.toBeNull();
        getSession.mockResolvedValueOnce(sessionOf('u2', false));
        await expect(claimPendingScanHandoff('u1')).resolves.toBeNull();
        getSession.mockResolvedValueOnce({ data: { session: null } });
        await expect(claimPendingScanHandoff('u1')).resolves.toBeNull();
        expect(rpc).not.toHaveBeenCalled();
        expect(JSON.parse(mockStorage[SCAN_HANDOFF_KEY])).toMatchObject({ token: 'tok-1', attempts: 0 });
    });

    it('does nothing with no stored token or no user id', async () => {
        delete mockStorage[SCAN_HANDOFF_KEY];
        await expect(claimPendingScanHandoff('u1')).resolves.toBeNull();
        await expect(claimPendingScanHandoff('')).resolves.toBeNull();
        expect(rpc).not.toHaveBeenCalled();
    });

    it('is single-flight per user id: two overlapping claims make one RPC', async () => {
        let resolveRpc: (v: unknown) => void = () => {};
        rpc.mockReturnValueOnce(new Promise((r) => { resolveRpc = r; }));
        const first = claimPendingScanHandoff('u1');
        const second = claimPendingScanHandoff('u1');
        expect(second).toBe(first);
        await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
        resolveRpc({ data: [{ outcome: 'claimed', carried: 1, remaining: 2 }], error: null });
        await first;
        expect(rpc).toHaveBeenCalledTimes(1);
    });

    it('never throws on storage failures', async () => {
        (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('io'));
        await expect(claimPendingScanHandoff('u1')).resolves.toBeNull();
    });
});

describe('refreshScanAllowance with a pending hand-off', () => {
    it('claims first, then reads the allowance (the read sees the carried count)', async () => {
        getSession.mockResolvedValue(sessionOf('u1', false));
        mockStorage[SCAN_HANDOFF_KEY] = storedHandoff();
        const order: string[] = [];
        rpc.mockImplementation(async (name: string) => {
            order.push(name);
            if (name === 'claim_scan_handoff') return { data: [{ outcome: 'claimed', carried: 1, remaining: 2 }], error: null };
            return { data: [{ used_count: 1, cap_count: 3, remaining: 2 }], error: null };
        });
        await expect(refreshScanAllowance('u1')).resolves.toMatchObject({ remaining: 2, cap: 3 });
        expect(order).toEqual(['claim_scan_handoff', 'get_free_scan_allowance']);
    });

    it('a failing claim does not block the read, and never invents a count', async () => {
        getSession.mockResolvedValue(sessionOf('u1', false));
        mockStorage[SCAN_HANDOFF_KEY] = storedHandoff();
        rpc.mockImplementation(async (name: string) => {
            if (name === 'claim_scan_handoff') throw new Error('offline');
            return { data: null, error: { code: '57014', message: 'timeout' } };
        });
        await expect(refreshScanAllowance('u1')).resolves.toBeNull();
        expect(JSON.parse(mockStorage[SCAN_HANDOFF_KEY]).attempts).toBe(1);
    });

    it('a cache older than the TTL is not a fallback: an RPC error gives null', async () => {
        const fetchedAt = new Date(Date.now() - SCAN_ALLOWANCE_CACHE_TTL_MS - 5000).toISOString();
        mockStorage[scanAllowanceKey('u1')] = JSON.stringify({ remaining: 2, cap: 3, fetchedAt });
        rpc.mockResolvedValueOnce({ data: null, error: { code: '57014', message: 'timeout' } });
        await expect(refreshScanAllowance('u1')).resolves.toBeNull();
    });
});

// Review 2026-10-14: a count read while a guest hand-off is still unclaimed is
// not the final server number (a later claim can lower it), so it is never
// reported as server-confirmed: the one-time announcement defers on it.
describe('readLiveScanAllowance with an unclaimed hand-off', () => {
    const ALLOWANCE_ROW = { data: [{ used_count: 0, cap_count: 3, remaining: 3 }], error: null };

    it('a claim that fails (network) leaves the token, so the count is not live', async () => {
        getSession.mockResolvedValue(sessionOf('u1', false));
        mockStorage[SCAN_HANDOFF_KEY] = storedHandoff();
        rpc.mockImplementation(async (name: string) => {
            if (name === 'claim_scan_handoff') throw new Error('offline');
            return ALLOWANCE_ROW;
        });
        const r = await readLiveScanAllowance('u1');
        expect(r.live).toBe(false);
        // The scanner may still show the number.
        expect(r.allowance).toMatchObject({ remaining: 3, cap: 3 });
        expect(mockStorage[SCAN_HANDOFF_KEY]).toBeDefined();
    });

    it('a claim that times out or errors is not live either', async () => {
        getSession.mockResolvedValue(sessionOf('u1', false));
        mockStorage[SCAN_HANDOFF_KEY] = storedHandoff();
        rpc.mockImplementation(async (name: string) => (
            name === 'claim_scan_handoff' ? { data: null, error: { code: '57014', message: 'timeout' } } : ALLOWANCE_ROW
        ));
        await expect(readLiveScanAllowance('u1')).resolves.toMatchObject({ live: false });
    });

    it('a terminal outcome clears the token and the count is live', async () => {
        getSession.mockResolvedValue(sessionOf('u1', false));
        mockStorage[SCAN_HANDOFF_KEY] = storedHandoff();
        rpc.mockImplementation(async (name: string) => (
            name === 'claim_scan_handoff'
                ? { data: [{ outcome: 'claimed', carried: 1, remaining: 2 }], error: null }
                : { data: [{ used_count: 1, cap_count: 3, remaining: 2 }], error: null }
        ));
        await expect(readLiveScanAllowance('u1')).resolves.toMatchObject({ live: true, allowance: { remaining: 2 } });
    });

    it('the fifth failed attempt drops the token and the count is live again', async () => {
        getSession.mockResolvedValue(sessionOf('u1', false));
        mockStorage[SCAN_HANDOFF_KEY] = storedHandoff({ attempts: SCAN_HANDOFF_MAX_ATTEMPTS - 1 });
        rpc.mockImplementation(async (name: string) => {
            if (name === 'claim_scan_handoff') throw new Error('offline');
            return ALLOWANCE_ROW;
        });
        await expect(readLiveScanAllowance('u1')).resolves.toMatchObject({ live: true });
        expect(mockStorage[SCAN_HANDOFF_KEY]).toBeUndefined();
    });

    it('no stored token: the read is live as before', async () => {
        rpc.mockResolvedValueOnce(ALLOWANCE_ROW);
        await expect(readLiveScanAllowance('u1')).resolves.toMatchObject({ live: true });
    });

    it('useScanAccess keeps fromServer false (announcement defers) but still shows the count', async () => {
        mockUseAuth.mockReturnValue({ user: { id: 'u1', is_anonymous: false } });
        mockUseProStatus.mockReturnValue({ viewerIsPro: false, proStatusLoading: false });
        getSession.mockResolvedValue(sessionOf('u1', false));
        mockStorage[SCAN_HANDOFF_KEY] = storedHandoff();
        rpc.mockImplementation(async (name: string) => {
            if (name === 'claim_scan_handoff') throw new Error('offline');
            return ALLOWANCE_ROW;
        });
        const { result } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.loading).toBe(false));
        await waitFor(() => expect(result.current.freeLeft).toBe(3));
        expect(result.current.fromServer).toBe(false);
        expect(result.current.canScan).toBe(true);
    });
});

describe('useScanAccess', () => {
    const row = (remaining: number) => ({ data: [{ used_count: 1 - remaining, cap_count: 1, remaining }], error: null });

    beforeEach(() => {
        mockUseAuth.mockReturnValue({ user: { id: 'u1', is_anonymous: false } });
        mockUseProStatus.mockReturnValue({ viewerIsPro: false, proStatusLoading: false });
    });

    it.each([
        ['an anonymous user', { id: 'anon', is_anonymous: true }],
        ['no user', null],
    ])('gives %s no access and reads nothing', async (_label, user) => {
        mockUseAuth.mockReturnValue({ user });
        mockUseProStatus.mockReturnValue({ viewerIsPro: true, proStatusLoading: true });
        const { result } = renderHook(() => useScanAccess());
        expect(result.current).toMatchObject({ loading: false, isPro: false, freeLeft: null, canScan: false });
        await act(async () => { await result.current.refresh(); });
        expect(rpc).not.toHaveBeenCalled();
    });

    it('is loading until the allowance settles, then allows one free scan', async () => {
        rpc.mockResolvedValueOnce(row(1));
        const { result } = renderHook(() => useScanAccess());
        expect(result.current.loading).toBe(true);
        expect(result.current.canScan).toBe(false);
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current).toMatchObject({ isPro: false, freeLeft: 1, canScan: true });
    });

    it('settles on a cache hit, then the live read wins', async () => {
        mockStorage[scanAllowanceKey('u1')] = JSON.stringify({ remaining: 1, cap: 1, fetchedAt: new Date().toISOString() });
        let resolveRpc: (v: unknown) => void = () => {};
        rpc.mockReturnValueOnce(new Promise((r) => { resolveRpc = r; }));
        const { result } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current).toMatchObject({ freeLeft: 1, canScan: true });
        await act(async () => { resolveRpc(row(0)); });
        await waitFor(() => expect(result.current.freeLeft).toBe(0));
        expect(result.current.canScan).toBe(false);
    });

    it('settles offline with no cache as freeLeft null (no scan, not loading)', async () => {
        rpc.mockRejectedValueOnce(new Error('offline'));
        const { result } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current).toMatchObject({ freeLeft: null, canScan: false });
    });

    it('lets Pro scan without waiting for the allowance', async () => {
        mockUseProStatus.mockReturnValue({ viewerIsPro: true, proStatusLoading: false });
        rpc.mockReturnValueOnce(new Promise(() => {}));
        const { result } = renderHook(() => useScanAccess());
        expect(result.current).toMatchObject({ loading: false, isPro: true, canScan: true });
    });

    it('stays loading while Pro status is unread', async () => {
        mockUseProStatus.mockReturnValue({ viewerIsPro: false, proStatusLoading: true });
        rpc.mockResolvedValueOnce(row(1));
        const { result } = renderHook(() => useScanAccess());
        await waitFor(() => expect(rpc).toHaveBeenCalled());
        expect(result.current.loading).toBe(true);
    });

    it('refresh() re-reads after a scan', async () => {
        rpc.mockResolvedValueOnce(row(1));
        const { result } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.freeLeft).toBe(1));
        rpc.mockResolvedValueOnce(row(0));
        await act(async () => { await result.current.refresh(); });
        expect(result.current).toMatchObject({ freeLeft: 0, canScan: false });
    });

    it('does not refetch when the auth user object is re-issued with the same id', async () => {
        rpc.mockResolvedValue(row(1));
        const { result, rerender } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.freeLeft).toBe(1));
        mockUseAuth.mockReturnValue({ user: { id: 'u1', is_anonymous: false } });
        rerender({});
        await act(async () => {});
        expect(rpc).toHaveBeenCalledTimes(1);
    });
});

describe('useScanAccess: cap, fromServer and per-user counts', () => {
    const row = (remaining: number, cap = 3) => ({ data: [{ used_count: cap - remaining, cap_count: cap, remaining }], error: null });

    beforeEach(() => {
        mockUseAuth.mockReturnValue({ user: { id: 'u1', is_anonymous: false } });
        mockUseProStatus.mockReturnValue({ viewerIsPro: false, proStatusLoading: false });
        getSession.mockResolvedValue(sessionOf('u1', false));
    });

    it('a live read gives the cap and fromServer = true', async () => {
        rpc.mockResolvedValueOnce(row(2));
        const { result } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.freeLeft).toBe(2));
        expect(result.current).toMatchObject({ cap: 3, fromServer: true, canScan: true });
    });

    it('a cache hit is shown but is not fromServer until the live read lands', async () => {
        mockStorage[scanAllowanceKey('u1')] = JSON.stringify({ remaining: 2, cap: 3, fetchedAt: new Date().toISOString() });
        let resolveRpc: (v: unknown) => void = () => {};
        rpc.mockReturnValueOnce(new Promise((r) => { resolveRpc = r; }));
        const { result } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.freeLeft).toBe(2));
        expect(result.current).toMatchObject({ cap: 3, fromServer: false });
        await act(async () => { resolveRpc(row(1)); });
        await waitFor(() => expect(result.current.fromServer).toBe(true));
        expect(result.current.freeLeft).toBe(1);
    });

    it('a failed live read falling back to the cache is NOT fromServer', async () => {
        mockStorage[scanAllowanceKey('u1')] = JSON.stringify({ remaining: 2, cap: 3, fetchedAt: new Date().toISOString() });
        rpc.mockRejectedValueOnce(new Error('offline'));
        const { result } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.loading).toBe(false));
        await act(async () => {});
        expect(result.current).toMatchObject({ freeLeft: 2, cap: 3, fromServer: false });
    });

    it('offline with no cache: no count, no cap, not fromServer', async () => {
        rpc.mockRejectedValueOnce(new Error('offline'));
        const { result } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.loading).toBe(false));
        expect(result.current).toMatchObject({ freeLeft: null, cap: null, fromServer: false });
    });

    it('switching account A -> B never shows A\'s count for B', async () => {
        rpc.mockResolvedValueOnce(row(3));
        const { result, rerender } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.freeLeft).toBe(3));
        expect(result.current.fromServer).toBe(true);

        let resolveB: (v: unknown) => void = () => {};
        rpc.mockReturnValueOnce(new Promise((r) => { resolveB = r; }));
        mockUseAuth.mockReturnValue({ user: { id: 'u2', is_anonymous: false } });
        rerender({});
        // B's read is pending: nothing of A's leaks (the hook is loading, no count, no cap).
        expect(result.current).toMatchObject({ loading: true, freeLeft: null, cap: null, fromServer: false, canScan: false });
        await act(async () => { resolveB(row(1)); });
        await waitFor(() => expect(result.current.freeLeft).toBe(1));
        expect(result.current.fromServer).toBe(true);
    });

    it('a late answer for A after switching to B is ignored', async () => {
        let resolveA: (v: unknown) => void = () => {};
        rpc.mockReturnValueOnce(new Promise((r) => { resolveA = r; }));
        const { result, rerender } = renderHook(() => useScanAccess());
        // A's read is on its way to the server before the account switches.
        await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
        rpc.mockResolvedValueOnce(row(2));
        mockUseAuth.mockReturnValue({ user: { id: 'u2', is_anonymous: false } });
        rerender({});
        await waitFor(() => expect(result.current.freeLeft).toBe(2));
        await act(async () => { resolveA(row(3)); });
        expect(result.current.freeLeft).toBe(2);
    });

    it('applyServerCount shows the scan response\'s number at once, marks it fromServer and caches it for other screens', async () => {
        rpc.mockResolvedValueOnce(row(3));
        const { result } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.freeLeft).toBe(3));
        act(() => { result.current.applyServerCount(2, 3); });
        expect(result.current).toMatchObject({ freeLeft: 2, cap: 3, fromServer: true, canScan: true });
        await waitFor(async () => expect(await readCachedScanAllowance('u1')).toMatchObject({ remaining: 2, cap: 3 }));
        act(() => { result.current.applyServerCount(0, 3); });
        expect(result.current).toMatchObject({ freeLeft: 0, canScan: false });
    });

    it('applyServerCount ignores non-numbers and does nothing for an anonymous user', async () => {
        rpc.mockResolvedValueOnce(row(3));
        const { result } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.freeLeft).toBe(3));
        act(() => { result.current.applyServerCount(Number.NaN, 3); });
        expect(result.current.freeLeft).toBe(3);
        mockUseAuth.mockReturnValue({ user: { id: 'anon', is_anonymous: true } });
        const anon = renderHook(() => useScanAccess());
        act(() => { anon.result.current.applyServerCount(2, 3); });
        expect(anon.result.current).toMatchObject({ freeLeft: null, cap: null, fromServer: false });
    });

    it('a failed re-read keeps the last server-confirmed count instead of a staler cache', async () => {
        rpc.mockResolvedValueOnce(row(3));
        const { result } = renderHook(() => useScanAccess());
        await waitFor(() => expect(result.current.freeLeft).toBe(3));
        act(() => { result.current.applyServerCount(1, 3); });
        // The cache now says 1 (applyServerCount wrote it); make the next read fail with an older cached value.
        mockStorage[scanAllowanceKey('u1')] = JSON.stringify({ remaining: 3, cap: 3, fetchedAt: new Date().toISOString() });
        rpc.mockRejectedValueOnce(new Error('offline'));
        await act(async () => { await result.current.refresh(); });
        expect(result.current).toMatchObject({ freeLeft: 1, fromServer: true });
    });
});

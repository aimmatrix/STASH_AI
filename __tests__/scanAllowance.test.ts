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
    },
}));
jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: jest.fn() }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { useScanAccess } from '../hooks/useScanAccess';
import {
    SCAN_ALLOWANCE_CACHE_TTL_MS,
    markScanAllowanceSpent,
    readCachedScanAllowance,
    refreshScanAllowance,
    scanAllowanceKey,
} from '../lib/scanAllowance';
import { supabase } from '../lib/supabase';

const rpc = supabase.rpc as jest.Mock;
const mockUseAuth = useAuth as jest.Mock;
const mockUseProStatus = useProStatus as jest.Mock;

beforeEach(() => {
    jest.clearAllMocks();
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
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

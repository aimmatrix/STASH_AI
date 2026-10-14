/**
 * __tests__/freeTries.test.ts
 *
 * lib/freeTries.ts reads a free user's one free Nearby try and free statement
 * scan through get_free_tries(). Anything the server can't answer (RPC not
 * deployed yet, an error, no row, a malformed row, a thrown fetch) must read as
 * null, which the screens treat as "show nothing, behave as before".
 */
jest.mock('../lib/supabase', () => ({
    supabase: { rpc: jest.fn() },
}));

const mockAuth: { user: { id: string; is_anonymous?: boolean } | null } = { user: { id: 'u1' } };
jest.mock('../context/AuthContext', () => ({
    useAuth: () => mockAuth,
}));

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { supabase } from '../lib/supabase';
import { fetchFreeTries, useFreeTries } from '../lib/freeTries';

const rpc = supabase.rpc as jest.Mock;

beforeEach(() => {
    rpc.mockReset();
    mockAuth.user = { id: 'u1' };
});

describe('fetchFreeTries', () => {
    it('maps the row', async () => {
        rpc.mockResolvedValue({ data: [{ nearby_remaining: 1, statement_scan_remaining: 0 }], error: null });
        // A database that predates audit_remaining has no such column: 0, never null.
        await expect(fetchFreeTries()).resolves.toEqual({ nearby: 1, statementScan: 0, audit: 0 });
        expect(rpc).toHaveBeenCalledWith('get_free_tries');
    });

    it('reads the free Strategic Audit from audit_remaining', async () => {
        rpc.mockResolvedValue({ data: [{ nearby_remaining: 0, statement_scan_remaining: 0, audit_remaining: 1 }], error: null });
        await expect(fetchFreeTries()).resolves.toEqual({ nearby: 0, statementScan: 0, audit: 1 });
        rpc.mockResolvedValue({ data: [{ nearby_remaining: 1, statement_scan_remaining: 1, audit_remaining: '0' }], error: null });
        await expect(fetchFreeTries()).resolves.toEqual({ nearby: 1, statementScan: 1, audit: 0 });
    });

    it('a garbage audit_remaining never nulls the read and never offers a try', async () => {
        rpc.mockResolvedValue({ data: [{ nearby_remaining: 1, statement_scan_remaining: 1, audit_remaining: 'lots' }], error: null });
        await expect(fetchFreeTries()).resolves.toEqual({ nearby: 1, statementScan: 1, audit: 0 });
        rpc.mockResolvedValue({ data: [{ nearby_remaining: 1, statement_scan_remaining: 1, audit_remaining: -3 }], error: null });
        await expect(fetchFreeTries()).resolves.toEqual({ nearby: 1, statementScan: 1, audit: 0 });
    });

    it('accepts a single object and numeric strings', async () => {
        rpc.mockResolvedValue({ data: { nearby_remaining: '0', statement_scan_remaining: '1' }, error: null });
        await expect(fetchFreeTries()).resolves.toEqual({ nearby: 0, statementScan: 1, audit: 0 });
    });

    it('never reports a negative count', async () => {
        rpc.mockResolvedValue({ data: [{ nearby_remaining: -2, statement_scan_remaining: 1 }], error: null });
        await expect(fetchFreeTries()).resolves.toEqual({ nearby: 0, statementScan: 1, audit: 0 });
    });

    it('is null when the RPC is not deployed', async () => {
        rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'Could not find the function' } });
        await expect(fetchFreeTries()).resolves.toBeNull();
    });

    it('is null on any other error', async () => {
        rpc.mockResolvedValue({ data: null, error: { code: '500', message: 'boom' } });
        await expect(fetchFreeTries()).resolves.toBeNull();
    });

    it('is null on an empty result', async () => {
        rpc.mockResolvedValue({ data: [], error: null });
        await expect(fetchFreeTries()).resolves.toBeNull();
        rpc.mockResolvedValue({ data: null, error: null });
        await expect(fetchFreeTries()).resolves.toBeNull();
    });

    it('is null on a malformed row', async () => {
        rpc.mockResolvedValue({ data: [{ nearby_remaining: 'lots', statement_scan_remaining: 1 }], error: null });
        await expect(fetchFreeTries()).resolves.toBeNull();
        rpc.mockResolvedValue({ data: [{ nearby_remaining: 1 }], error: null });
        await expect(fetchFreeTries()).resolves.toBeNull();
        rpc.mockResolvedValue({ data: [{ nearby_remaining: '', statement_scan_remaining: 1 }], error: null });
        await expect(fetchFreeTries()).resolves.toBeNull();
    });

    it('is null when the call throws', async () => {
        rpc.mockRejectedValue(new Error('Network request failed'));
        await expect(fetchFreeTries()).resolves.toBeNull();
    });
});

describe('useFreeTries', () => {
    it('does not call the server while disabled (Pro, or not resolved)', async () => {
        const { result } = renderHook(() => useFreeTries(false));
        expect(result.current.tries).toBeNull();
        await act(async () => {
            await expect(result.current.refresh()).resolves.toBeNull();
        });
        expect(rpc).not.toHaveBeenCalled();
    });

    it('never calls the server for an anonymous user', () => {
        mockAuth.user = { id: 'anon', is_anonymous: true };
        const { result } = renderHook(() => useFreeTries(true));
        expect(result.current.tries).toBeNull();
        expect(rpc).not.toHaveBeenCalled();
    });

    it('loads, marks a try spent at once, then refreshes', async () => {
        rpc.mockResolvedValue({ data: [{ nearby_remaining: 1, statement_scan_remaining: 1, audit_remaining: 1 }], error: null });
        const { result } = renderHook(() => useFreeTries(true));
        await waitFor(() => expect(result.current.tries).toEqual({ nearby: 1, statementScan: 1, audit: 1 }));

        act(() => result.current.markSpent('nearby'));
        expect(result.current.tries).toEqual({ nearby: 0, statementScan: 1, audit: 1 });
        act(() => result.current.markSpent('audit'));
        expect(result.current.tries).toEqual({ nearby: 0, statementScan: 1, audit: 0 });

        rpc.mockResolvedValue({ data: [{ nearby_remaining: 0, statement_scan_remaining: 0, audit_remaining: 0 }], error: null });
        await act(async () => {
            await result.current.refresh();
        });
        expect(result.current.tries).toEqual({ nearby: 0, statementScan: 0, audit: 0 });
    });

    it('keeps refresh and markSpent stable across renders', async () => {
        rpc.mockResolvedValue({ data: [{ nearby_remaining: 1, statement_scan_remaining: 1 }], error: null });
        const { result, rerender } = renderHook(() => useFreeTries(true));
        const first = result.current;
        await waitFor(() => expect(result.current.tries).not.toBeNull());
        rerender({});
        expect(result.current.refresh).toBe(first.refresh);
        expect(result.current.markSpent).toBe(first.markSpent);
    });

    it('shows nothing when the server cannot say', async () => {
        rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'missing' } });
        const { result } = renderHook(() => useFreeTries(true));
        await waitFor(() => expect(rpc).toHaveBeenCalled());
        expect(result.current.tries).toBeNull();
    });
});

describe('free-try copy is translated and is what the UI renders', () => {
    const SOURCES = ['1 free try', 'Nearby recommendations, 1 free try'];
    const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');

    it.each(NON_ENGLISH)('%s has every free-try string', (lang) => {
        const table = getAutoTranslations(lang);
        for (const src of SOURCES) {
            expect(typeof table[src]).toBe('string');
            expect(table[src].trim()).not.toBe('');
            expect(table[src]).not.toBe(src);
        }
        // The screenshot scanner's own allowance label.
        expect(table['1 free scan left']).toBeTruthy();
    });

    it('the assistant and the Money Scan render these exact sources', () => {
        const assistant = readFileSync(join(__dirname, '..', 'app', 'assistant', '[id].tsx'), 'utf8');
        expect(assistant).toContain("translateUiString('1 free try')");
        expect(assistant).toContain("'Nearby recommendations, 1 free try'");
        const moneyScan = readFileSync(join(__dirname, '..', 'components', 'BankImportScreen.tsx'), 'utf8');
        // Its own words: a statement check is a separate quota from screenshot scans.
        expect(moneyScan).toContain("translateUiString('1 free statement check left')");
    });
});

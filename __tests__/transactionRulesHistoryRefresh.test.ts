/**
 * applyRuleToHistory re-categorises past rows in two updates (by merchant,
 * then rows with no merchant by description). A new category can move rows in
 * or out of counted spend, so the home ring must re-read. Until 2026-09-24 the
 * refresh ran only when BOTH updates succeeded: if the merchant update landed
 * and the description one failed, rows had changed and the dashboard was not
 * told.
 */
import { DeviceEventEmitter } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';

let mockDescriptionError: { message: string } | null = null;

jest.mock('../lib/merchantCategoryCache', () => ({ getCachedCategory: jest.fn(async () => null) }));
jest.mock('../lib/supabase', () => {
    // Anything the hook reads on mount resolves to an empty list.
    const empty: any = new Proxy({}, {
        get: (_t, prop) => (prop === 'then' ? (res: (v: unknown) => unknown) => res({ data: [], error: null }) : () => empty),
    });
    const historyUpdate = () => {
        let byDescription = false;
        const c: any = {
            eq: () => c,
            is: () => { byDescription = true; return c; },
            ilike: () => c,
            select: async () => (byDescription
                ? { data: null, error: mockDescriptionError }
                : { data: [{ id: 'row-1' }, { id: 'row-2' }], error: null }),
        };
        return c;
    };
    return {
        supabase: {
            auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) },
            from: (table: string) => (table === 'transactions' ? { update: historyUpdate, select: () => empty } : empty),
        },
    };
});

import { DASHBOARD_INVALIDATE_EVENT } from '../lib/offlineEvents';
import { useTransactionRules } from '../hooks/useTransactionRules';

const RULE = { id: 'r1', match_pattern: 'tesco*', category_name: 'Transfer', target_pot_id: null } as any;

function listen() {
    const invalidated = jest.fn();
    const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, invalidated);
    return { invalidated, remove: () => sub.remove() };
}

it('tells the dashboard when the rule changed rows, even if the second update failed', async () => {
    mockDescriptionError = { message: 'description update failed' };
    const { result } = renderHook(() => useTransactionRules());
    const { invalidated, remove } = listen();
    try {
        await act(async () => { await result.current.applyRuleToHistory(RULE); });
        expect(invalidated).toHaveBeenCalledTimes(1);
    } finally {
        remove();
    }
});

it('tells the dashboard once when both updates land', async () => {
    mockDescriptionError = null;
    const { result } = renderHook(() => useTransactionRules());
    const { invalidated, remove } = listen();
    try {
        let updated = 0;
        await act(async () => { updated = await result.current.applyRuleToHistory(RULE); });
        expect(updated).toBe(2);
        expect(invalidated).toHaveBeenCalledTimes(1);
    } finally {
        remove();
    }
});

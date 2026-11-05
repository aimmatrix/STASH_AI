/**
 * __tests__/goalContributionGate.test.tsx
 *
 * Adding to a goal is new work for the 14-day free-Pro pilot (P8, GAP P-G09).
 * The balance RPCs behind it are allowed by the database while the ledger row
 * after them is refused, so for a member without access every entry point stops
 * BEFORE anything moves:
 *   - the add-savings sheet (goals list, Home) opens the right screen instead of
 *     the sheet;
 *   - addSavings (useGoals) and saveToGoal (useGoalWithdrawals) refuse before
 *     reading or writing, with the one-line refusal as their message;
 *   - an account with access is untouched.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, renderHook, render } from '@testing-library/react-native';
import { setAccessGateRegistry } from '../lib/access/accessGateRegistry';

const mockRpc = jest.fn();
const mockFrom = jest.fn();
const mockGetUser = jest.fn();
jest.mock('../lib/supabase', () => {
    const chain = () => {
        const c: any = {};
        for (const m of ['select', 'eq', 'in', 'order', 'limit', 'maybeSingle', 'single', 'insert', 'update', 'delete', 'is', 'neq']) c[m] = () => c;
        c.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(res);
        return c;
    };
    const channel: any = { on: () => channel, subscribe: () => channel };
    return {
        supabase: {
            rpc: (...a: unknown[]) => mockRpc(...a),
            from: (...a: unknown[]) => { mockFrom(...a); return chain(); },
            channel: () => channel,
            removeChannel: () => {},
            auth: {
                getUser: (...a: unknown[]) => mockGetUser(...a),
                onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
                // Identity is read from the local session (lib/sessionUser); it mirrors
                // whatever user mockGetUser is set to return.
                getSession: async () => {
                    const r = await mockGetUser();
                    return { data: { session: r?.data?.user ? { user: r.data.user } : null } };
                },
            },
        },
    };
});
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }) }));
jest.mock('../lib/notificationService', () => ({ scheduleGoalReachedNotification: jest.fn(async () => {}) }));
jest.mock('../lib/exchangeRates', () => ({ convertAmount: jest.fn(), getExchangeRate: jest.fn() }));
jest.mock('../lib/offlineQueue', () => ({ enqueue: jest.fn() }));
jest.mock('../lib/walletCurrency', () => ({ currencyCodeField: () => ({}), resolveWalletCurrency: async () => 'GBP' }));

// The bottom sheet's own native machinery is not under test.
const mockExpand = jest.fn();
jest.mock('@gorhom/bottom-sheet', () => {
    const React = jest.requireActual('react');
    const { View } = jest.requireActual('react-native');
    const BottomSheet = React.forwardRef((props: { children?: React.ReactNode }, ref: React.Ref<unknown>) => {
        React.useImperativeHandle(ref, () => ({ expand: mockExpand, close: jest.fn() }));
        const footer = (props as { footerComponent?: (p: object) => React.ReactNode }).footerComponent;
        return React.createElement(View, null, props.children, footer ? footer({}) : null);
    });
    return { __esModule: true, default: BottomSheet, BottomSheetFooter: View, BottomSheetScrollView: View, BottomSheetTextInput: View };
});
jest.mock('../components/BottomSheetTextInput', () => ({ BottomSheetTextInput: () => null }));
jest.mock('../components/animations/GoalReachedCelebration', () => ({ GoalReachedCelebration: () => null }));
jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(), impactAsync: jest.fn(), selectionAsync: jest.fn() }));

import { useGoals } from '../hooks/useGoals';
import { useGoalWithdrawals } from '../hooks/useGoalWithdrawals';
import { AddSavingsBottomSheet, type AddSavingsBottomSheetRef } from '../components/AddSavingsBottomSheet';

const SUBSCRIBE = 'Adding this needs Stash Pro now that your free Pro has ended. Nothing was changed.';
const START = 'Start your free Pro to add this. Nothing was changed.';
const GOAL = { id: 'g1', name: 'Trip', emoji: '🏖️', target_amount: 500, current_amount: 20, currency_code: 'GBP' } as never;

const open = jest.fn();
const block = (door: 'subscribe' | 'start' | 'allow') => setAccessGateRegistry({
    door: () => door, redirectsPaywall: () => door !== 'allow', openFor: (t: string) => open(t),
});

let alertSpy: jest.SpyInstance;
beforeEach(() => {
    jest.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    mockRpc.mockResolvedValue({ data: null, error: null });
    alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => {
    alertSpy.mockRestore();
    setAccessGateRegistry(null);
});

describe('saveToGoal (useGoalWithdrawals)', () => {
    it.each([['subscribe', SUBSCRIBE], ['start', START]] as const)('door %s: refused before anything is read or written', async (door, message) => {
        block(door);
        const { result } = renderHook(() => useGoalWithdrawals(null));
        await act(async () => {});
        mockGetUser.mockClear();
        let res: unknown;
        await act(async () => { res = await result.current.saveToGoal('g1', 10, { name: 'Trip' }); });
        expect(res).toEqual({ success: false, error: 'access_required', message });
        expect(mockGetUser).not.toHaveBeenCalled();
        expect(mockRpc).not.toHaveBeenCalled();
    });

    it('an account with access goes on to read the user (the legacy path)', async () => {
        block('allow');
        const { result } = renderHook(() => useGoalWithdrawals(null));
        await act(async () => {});
        mockGetUser.mockClear();
        mockGetUser.mockResolvedValue({ data: { user: null } });
        let res: unknown;
        await act(async () => { res = await result.current.saveToGoal('g1', 10, { name: 'Trip' }); });
        expect(res).toEqual({ success: false, error: 'not_authenticated' });
        expect(mockGetUser).toHaveBeenCalled();
    });
});

describe('addSavings (useGoals)', () => {
    it('door subscribe: the one-line refusal is shown and no goal, balance or ledger row is touched', async () => {
        block('subscribe');
        const { result } = renderHook(() => useGoals());
        await act(async () => {});
        mockRpc.mockClear();
        mockFrom.mockClear();
        let ok: boolean | undefined;
        await act(async () => { ok = await result.current.addSavings('g1', 10); });
        expect(ok).toBe(false);
        expect(alertSpy).toHaveBeenCalledWith('Could not add savings', SUBSCRIBE);
        expect(mockRpc).not.toHaveBeenCalled();
        expect(mockFrom).not.toHaveBeenCalled();
    });
});

describe('the add-savings sheet', () => {
    const openSheet = async () => {
        const ref = React.createRef<AddSavingsBottomSheetRef>();
        render(<AddSavingsBottomSheet ref={ref} onSavingsAdded={jest.fn(async () => true)} currencySymbol="£" currencyCode="GBP" />);
        await act(async () => {});
        act(() => ref.current?.open(GOAL));
    };

    it('door subscribe: the access screen opens in place of the sheet', async () => {
        block('subscribe');
        await openSheet();
        expect(open).toHaveBeenCalledWith('goal_contribution');
        expect(mockExpand).not.toHaveBeenCalled();
    });

    it('door allow: the sheet opens and nothing else happens', async () => {
        block('allow');
        await openSheet();
        expect(mockExpand).toHaveBeenCalledTimes(1);
        expect(open).not.toHaveBeenCalled();
    });

    it('nothing registered (pilot off, tests): the sheet opens', async () => {
        await openSheet();
        expect(mockExpand).toHaveBeenCalledTimes(1);
    });
});

describe('the goal screen\'s save panel', () => {
    // app/(tabs)/goals/[id].tsx is a 2,500-line screen that does not render in isolation. Its
    // personal save panel IS the shared add-savings sheet now (one review for every entry point),
    // so the gate lives in the sheet's open(); the screen only has to open that sheet.
    const read = (rel: string) => {
        const fs = jest.requireActual('fs') as typeof import('fs');
        const path = jest.requireActual('path') as typeof import('path');
        return fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
    };

    it('opens the shared sheet instead of keeping its own save panel', () => {
        const source = read('app/(tabs)/goals/[id].tsx');
        const body = source.slice(source.indexOf('const openAddSavings = useCallback('));
        expect(body.slice(0, 600)).toContain('addSheetRef.current?.open(');
        expect(source).toContain('<AddSavingsBottomSheet');
        expect(source).not.toContain("rpc('add_personal_goal_savings'");
        expect(source).not.toContain('saveToGoal(');
    });

    it('the sheet asks for access in open(), before anything is minted or expanded', () => {
        const source = read('components/AddSavingsBottomSheet.tsx');
        const body = source.slice(source.indexOf('const openFor = ('));
        const gate = body.indexOf("if (accessBlocks('coreWrite'))");
        expect(gate).toBeGreaterThan(0);
        expect(body.slice(gate, gate + 120)).toContain("openAccessFor('goal_contribution')");
        expect(gate).toBeLessThan(body.indexOf('keeperRef.current.reset()'));
        expect(gate).toBeLessThan(body.indexOf('bottomSheetRef.current?.expand()'));
    });
});

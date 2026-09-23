/**
 * Regression guard: a new student's dashboard layout must follow the income
 * mode onboarding saves, not the one the dashboard happened to mount with.
 *
 * lib/plan/planPersist.ts writes income_mode 'irregular' after sign-in and
 * calls notifyProfileChanged(); IncomeModeProvider (hooks/useIncomeMode.ts)
 * re-reads asynchronously. If the dashboard mounts first, the provider still
 * says 'unset' (salary). useDashboardLayout used to (1) seed that salary
 * DEFAULT to profiles.dashboard_layout, which every later load reads back as a
 * customised layout, and (2) only re-load on a userId change, so the student
 * kept the salary layout — permanently, on every device.
 */
import { act, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { Text } from 'react-native';

const mockProfile = { income_mode: 'unset', income_sources: [] as string[] };
const mockLayoutReads = { count: 0 };
const mockLayoutWrites: { order: string[]; hidden: string[] }[] = [];

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getSession: jest.fn(async () => ({ data: { session: { user: { id: 'new-user' } } } })),
            onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } })),
        },
        from: jest.fn(() => {
            const builder: any = {
                select: jest.fn(() => builder),
                eq: jest.fn(() => builder),
                // IncomeModeProvider's read.
                single: jest.fn(async () => ({ data: { ...mockProfile }, error: null })),
                // fetchRemoteLayout: no server layout saved yet.
                maybeSingle: jest.fn(async () => {
                    mockLayoutReads.count += 1;
                    return { data: { dashboard_layout: null }, error: null };
                }),
                update: jest.fn((payload: { dashboard_layout: { order: string[]; hidden: string[] } }) => ({
                    eq: async () => {
                        mockLayoutWrites.push(payload.dashboard_layout);
                        return { error: null };
                    },
                })),
            };
            return builder;
        }),
    },
}));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        copyModeActive: jest.fn(),
        incomeModeChanged: jest.fn(),
        dashboardLayoutChanged: jest.fn(),
        dashboardLayoutModeApplied: jest.fn(),
    },
    setIncomeModeProperty: jest.fn(),
}));

import { useDashboardLayout } from '../hooks/useDashboardLayout';
import { IncomeModeProvider, useIncomeMode } from '../hooks/useIncomeMode';
import { defaultLayout, saveDashboardLayout } from '../lib/dashboardLayout';
import { notifyProfileChanged } from '../lib/profileEvents';

// Same wiring as app/(tabs)/index.tsx.
const Dashboard = () => {
    const { incomeMode } = useIncomeMode();
    const layout = useDashboardLayout('new-user', incomeMode);
    return <Text testID="order">{layout.order.join(',')}</Text>;
};

const salaryOrder = defaultLayout('unset').order.join(',');
const irregularOrder = defaultLayout('irregular').order.join(',');

beforeEach(async () => {
    mockProfile.income_mode = 'unset';
    mockLayoutReads.count = 0;
    mockLayoutWrites.length = 0;
    await AsyncStorage.clear();
});

it('the two defaults differ, so the test below can tell them apart', () => {
    expect(irregularOrder).not.toBe(salaryOrder);
});

it('follows the income mode onboarding saves after the dashboard mounted, and never saves a default', async () => {
    const ui = render(
        <IncomeModeProvider>
            <Dashboard />
        </IncomeModeProvider>,
    );
    const order = () => ui.getByTestId('order').props.children as string;

    // Mounted before the plan save: the provider says 'unset' → salary default,
    // and the cross-device reconcile has run (confirmed: no server layout).
    await waitFor(() => expect(mockLayoutReads.count).toBeGreaterThanOrEqual(1));
    expect(order()).toBe(salaryOrder);

    // savePlan writes the no-paycheck shape, then says so.
    mockProfile.income_mode = 'irregular';
    await act(async () => { notifyProfileChanged(); });

    await waitFor(() => expect(order()).toBe(irregularOrder));
    // Let the re-load's reconcile settle, then check nothing was saved.
    await waitFor(() => expect(mockLayoutReads.count).toBeGreaterThanOrEqual(2));
    expect(mockLayoutWrites).toEqual([]);
    expect((await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('dashboard_layout'))).toEqual([]);
});

it('keeps a layout the user saved when the income mode changes', async () => {
    const saved = [...defaultLayout('unset').order].reverse();
    // A real edit writes the local cache through the same function.
    await saveDashboardLayout('new-user', { order: saved, hidden: [] });

    const ui = render(
        <IncomeModeProvider>
            <Dashboard />
        </IncomeModeProvider>,
    );
    const order = () => ui.getByTestId('order').props.children as string;

    await waitFor(() => expect(mockLayoutReads.count).toBeGreaterThanOrEqual(1));
    await waitFor(() => expect(order()).toBe(saved.join(',')));

    mockProfile.income_mode = 'irregular';
    await act(async () => { notifyProfileChanged(); });

    // The saved layout is theirs; the new default is only offered, never imposed.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(order()).toBe(saved.join(','));
});

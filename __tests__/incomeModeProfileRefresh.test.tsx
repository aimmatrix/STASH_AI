/**
 * Regression guard: IncomeModeProvider (hooks/useIncomeMode.ts) must pick up
 * the income mode the onboarding plan save writes.
 *
 * Same root cause as __tests__/currencyProviderRefresh.test.tsx. The provider
 * reads the profile at sign-in, when a new account still holds the column
 * default ('unset', which behaves as salary). lib/plan/planPersist.ts then
 * writes income_mode 'irregular', so a student with no paycheck never gets
 * payday reveals, sweeps or reminders. Nothing re-read it, so they did get
 * them until a restart. The old onboarding called refreshIncomeMode() after
 * saving; the weekly-plan flow (2f4ced12) dropped that call.
 */
import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

const mockProfile = { income_mode: 'unset', income_sources: [] as string[] };
const mockReads = { count: 0 };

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
                single: jest.fn(async () => {
                    mockReads.count += 1;
                    return { data: { ...mockProfile }, error: null };
                }),
            };
            return builder;
        }),
    },
}));
jest.mock('../lib/analytics', () => ({
    Analytics: { copyModeActive: jest.fn(), incomeModeChanged: jest.fn() },
    setIncomeModeProperty: jest.fn(),
}));

import { IncomeModeProvider, useIncomeMode } from '../hooks/useIncomeMode';
import { notifyProfileChanged } from '../lib/profileEvents';

const Probe = () => {
    const { incomeMode, hidePaydayFeatures } = useIncomeMode();
    return <Text testID="mode">{`${incomeMode} payday:${hidePaydayFeatures ? 'hidden' : 'shown'}`}</Text>;
};

it('re-reads the income mode the onboarding plan save writes after sign-in', async () => {
    const ui = render(
        <IncomeModeProvider>
            <Probe />
        </IncomeModeProvider>,
    );
    const mode = () => ui.getByTestId('mode').props.children as string;
    await waitFor(() => expect(mockReads.count).toBe(1));
    expect(mode()).toBe('unset payday:shown');

    // savePlan writes the no-paycheck shape, then says so.
    mockProfile.income_mode = 'irregular';
    await act(async () => { notifyProfileChanged(); });

    await waitFor(() => expect(mode()).toBe('irregular payday:hidden'));
});

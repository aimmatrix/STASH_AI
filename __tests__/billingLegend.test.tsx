/**
 * __tests__/billingLegend.test.tsx
 *
 * app/(tabs)/billing.tsx: the screen is titled "Bills" (what the Bills sheet's
 * "Review bills" link promises), and its legend only names a kind of dot that is
 * on the grid for the month on show.
 */

import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockGetUser = jest.fn();
const mockFrom = jest.fn();

jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (cb: () => void) => {
        const R = require('react');
        R.useEffect(() => cb(), [cb]);
    },
}));

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getUser: (...args: unknown[]) => mockGetUser(...args) },
        from: (...args: unknown[]) => mockFrom(...args),
    },
}));

jest.mock('../context/CurrencyContext', () => ({
    useCurrency: () => ({ currencyCode: 'GBP' }),
}));

jest.mock('../lib/subscriptionDetector', () => ({
    SUBSCRIPTION_WITH_SOURCE_SELECT: '*',
    hydrateSubscriptionSource: (row: Record<string, unknown>) => row,
}));

jest.mock('../lib/subscriptionEvents', () => ({
    subscribeToSubscriptionChanges: () => () => {},
}));

jest.mock('../lib/navigation', () => ({ safeGoBack: jest.fn() }));

jest.mock('../utils/paydayLogic', () => {
    const pad = (n: number) => String(n).padStart(2, '0');
    return {
        getActualPaydayForMonth: (_payDay: number, year: number, month: number) => new Date(year, month, 25),
        getHolidayDates: jest.fn().mockResolvedValue([]),
        toDateString: (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    };
});

jest.mock('react-native-safe-area-context', () => {
    const { View } = require('react-native');
    return { SafeAreaView: ({ children, ...p }: any) => <View {...p}>{children}</View> };
});

// The real calendar is a heavy library; the screen only needs its month callback.
let mockMonthTarget = { year: 2030, month: 1 };
jest.mock('react-native-calendars', () => {
    const { Pressable } = require('react-native');
    return {
        Calendar: (props: any) => (
            <Pressable testID="cal-jump" onPress={() => props.onMonthChange(mockMonthTarget)} />
        ),
    };
});

import BillingCalendar from '../app/(tabs)/billing';

const chain = (result: unknown) => {
    const c: any = new Proxy({}, {
        get: (_t, key) => {
            if (key === 'then') return (resolve: (v: unknown) => void) => resolve(result);
            if (key === 'single') return () => Promise.resolve(result);
            return () => c;
        },
    });
    return c;
};

const pad = (n: number) => String(n).padStart(2, '0');

function setup({ withWindfall }: { withWindfall: boolean }) {
    const now = new Date();
    // Mid-month, so the date is on the grid whatever today is.
    const bill = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-15`;
    mockGetUser.mockResolvedValue({ data: { user: { id: 'u1' } } });
    mockFrom.mockImplementation((table: string) => {
        if (table === 'profiles') return chain({ data: { pay_day: 25, working_days_only: false, monthly_income: 2000, region: '' } });
        if (table === 'subscriptions') {
            return chain({ data: [{ id: 's1', merchant: 'Cloud', amount: 5, cycle: 'yearly', billing_day: 15, next_billing_date: bill }] });
        }
        return chain({
            data: withWindfall
                ? [{ id: 't1', description: 'Gift', amount: 50, created_at: new Date(now.getFullYear(), now.getMonth(), 15, 12).toISOString(), is_one_off: true }]
                : [],
        });
    });
    // A month well past anything the screen projects bills or windfalls into.
    const far = new Date(now.getFullYear(), now.getMonth() + 6, 1);
    mockMonthTarget = { year: far.getFullYear(), month: far.getMonth() + 1 };
}

describe('billing screen', () => {
    it('is titled "Bills", not "Billing Calendar"', async () => {
        setup({ withWindfall: false });
        const ui = render(<BillingCalendar />);
        await waitFor(() => expect(ui.getByText('Bills')).toBeTruthy());
        expect(ui.queryByText('Billing Calendar')).toBeNull();
    });

    it('lists only the kinds of dot in the month on show', async () => {
        setup({ withWindfall: false });
        const ui = render(<BillingCalendar />);
        await waitFor(() => expect(ui.getByText('Bill Due')).toBeTruthy());
        expect(ui.getByText('Payday')).toBeTruthy();
        // No windfall this month: no legend entry for it.
        expect(ui.queryByText('Windfall')).toBeNull();
    });

    it('names a windfall once the month has one', async () => {
        setup({ withWindfall: true });
        const ui = render(<BillingCalendar />);
        await waitFor(() => expect(ui.getByText('Windfall')).toBeTruthy());
    });

    it('drops the entries a month without those dots does not have', async () => {
        setup({ withWindfall: true });
        const ui = render(<BillingCalendar />);
        await waitFor(() => expect(ui.getByText('Bill Due')).toBeTruthy());
        expect(ui.getByText('Windfall')).toBeTruthy();
        await act(async () => { fireEvent.press(ui.getByTestId('cal-jump')); });
        expect(ui.queryByText('Bill Due')).toBeNull();
        expect(ui.queryByText('Windfall')).toBeNull();
        // Paydays are projected around whichever month is on show.
        expect(ui.getByText('Payday')).toBeTruthy();
    });
});

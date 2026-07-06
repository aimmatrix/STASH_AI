import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import CashflowScreen from '../app/cashflow';

const mockBack = jest.fn();
const mockHandleEdgeError = jest.fn();
const mockAuthState: { current: { id: string } | null } = { current: { id: 'user-1' } };

jest.mock('expo-router', () => ({
    Stack: { Screen: () => null },
    useRouter: () => ({ back: mockBack }),
}));

jest.mock('lucide-react-native', () => ({
    ArrowLeft: () => null,
    ArrowRight: () => null,
}));

jest.mock('react-native-chart-kit', () => ({
    PieChart: () => null,
}));

jest.mock('react-native-safe-area-context', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
        useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    };
});

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ user: mockAuthState.current }),
}));

jest.mock('../context/CurrencyContext', () => ({
    useCurrency: () => ({ currencyCode: 'GBP' }),
}));

jest.mock('../hooks/useEdgeFunctionError', () => ({
    useEdgeFunctionError: () => mockHandleEdgeError,
}));

jest.mock('../lib/banking/trueLayer', () => ({
    formatBalance: (minor: number | null, currency: string) => {
        if (minor == null) return '—';
        const { currencyFractionDigits, currencyMinorUnitFactor } = require('../constants/Currencies');
        const code = currency || 'GBP';
        const digits = currencyFractionDigits(code);
        return new Intl.NumberFormat('en-GB', {
            style: 'currency',
            currency: code,
            minimumFractionDigits: digits,
            maximumFractionDigits: digits,
        }).format(minor / currencyMinorUnitFactor(code));
    },
}));

jest.mock('../components/ProPaywallModal', () => {
    const React = require('react');
    const { Pressable, Text } = require('react-native');
    return {
        ProPaywallModal: ({ visible, onSubscribe }: { visible: boolean; onSubscribe?: () => void }) =>
            visible ? (
                <Pressable onPress={onSubscribe} testID="mock-paywall">
                    <Text>Mock Paywall</Text>
                </Pressable>
            ) : null,
    };
});

jest.mock('../lib/subscription', () => ({
    getSubscriptionStatus: jest.fn(),
    ensureStashProSync: jest.fn(),
}));

jest.mock('../lib/edgeFunctions', () => ({
    invokeEdgeFunction: jest.fn(),
}));

import { invokeEdgeFunction } from '../lib/edgeFunctions';
import { ensureStashProSync, getSubscriptionStatus } from '../lib/subscription';

const mockInvokeEdgeFunction = invokeEdgeFunction as jest.Mock;
const mockGetSubscriptionStatus = getSubscriptionStatus as jest.Mock;
const mockEnsureStashProSync = ensureStashProSync as jest.Mock;

const CASHFLOW_PRO_CTA =
    'Cashflow Prediction is a Pro feature — see exactly how your pay cycle will land before it happens. Upgrade to Pro.';

function buildSummary() {
    return {
        cycle: 'current',
        currency: 'GBP',
        cycleStart: '2026-05-01',
        cycleEnd: '2026-05-12',
        daysElapsed: 12,
        daysRemaining: 19,
        income: { expectedMinor: 300000, actualMinor: 300000, deltaMinor: 0 },
        expenses: {
            totalMinor: 0,
            byCategory: [],
            dailyAvgMinor: 0,
            largestMerchants: [],
        },
        subscriptions: {
            monthlyEstMinor: 0,
            dueThisCycle: [],
        },
        comparison: null,
        safeToSpendPerDayMinor: 15789,
    };
}

beforeEach(() => {
    jest.clearAllMocks();
    mockAuthState.current = { id: 'user-1' };
});

describe('CashflowScreen', () => {
    it('renders the Pro gate without invoking cashflow-summary for free users', async () => {
        mockGetSubscriptionStatus.mockResolvedValue({ isPro: false });
        mockEnsureStashProSync.mockResolvedValue({ isPro: false });

        const { getByText } = render(<CashflowScreen />);

        await waitFor(() => expect(getByText(CASHFLOW_PRO_CTA)).toBeTruthy());
        expect(mockInvokeEdgeFunction).not.toHaveBeenCalled();

        fireEvent.press(getByText(CASHFLOW_PRO_CTA));
        expect(getByText('Mock Paywall')).toBeTruthy();
    });

    it('loads the cashflow summary for Pro users', async () => {
        mockGetSubscriptionStatus.mockResolvedValue({ isPro: true });
        mockInvokeEdgeFunction.mockResolvedValue(buildSummary());

        const { getByText, queryByText } = render(<CashflowScreen />);

        await waitFor(() => expect(getByText('£3,000.00')).toBeTruthy());
        expect(mockInvokeEdgeFunction).toHaveBeenCalledWith('cashflow-summary', { cycle: 'current' });
        expect(queryByText(CASHFLOW_PRO_CTA)).toBeNull();
    });
});

/**
 * __tests__/calendarLoading.test.tsx
 *
 * Screen-level coverage for app/(tabs)/calendar.tsx: the loading handoff and
 * month navigation.
 *
 * The screen used to render react-native-calendars and this file drove that
 * library's `dayComponent` / `customHeader` injection points. The grid is now
 * our own component, so month navigation is asserted through real behaviour
 * (press a chevron, the heading changes) instead of through a library callback.
 * Per-cell rendering lives in monthGrid.test.tsx, where props can be fixed.
 */

import React from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

const mockGetUser = jest.fn();
const mockFrom = jest.fn();

jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (cb: () => void) => {
        const React = require('react');
        React.useEffect(() => cb(), [cb]);
    },
}));

jest.mock('expo-router', () => ({
    useRouter: () => ({ push: jest.fn() }),
}));

// The payday panel's progress bar is a gradient; the real module reaches for
// native code and fails to load under jest.
jest.mock('expo-linear-gradient', () => {
    const React = require('react');
    const { View } = require('react-native');
    return { LinearGradient: (props: Record<string, any>) => <View {...props} /> };
});

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getUser: (...args: unknown[]) => mockGetUser(...args) },
        from: (...args: unknown[]) => mockFrom(...args),
    },
}));

// The screen reads the income mode to decide whether a scheduled payday exists
// at all. Mocked here so the test doesn't pull lib/analytics → expo-constants.
jest.mock('../hooks/useIncomeMode', () => ({
    useIncomeMode: () => ({ hidePaydayFeatures: false }),
}));

jest.mock('../context/CurrencyContext', () => ({
    useCurrency: () => ({ currencyCode: 'GBP' }),
}));

// The screen now imports runtime values (not just types) from the detector,
// which would otherwise pull lib/subscriptionNotifications → expo-notifications.
jest.mock('../lib/subscriptionDetector', () => ({
    SUBSCRIPTION_WITH_SOURCE_SELECT: '*',
    hydrateSubscriptionSource: (row: Record<string, unknown>) => row,
}));

jest.mock('../utils/paydayLogic', () => ({
    calculateNextPayday: () => new Date('2026-07-25'),
    daysUntil: () => 14,
    getActualPaydayForMonth: () => new Date('2026-06-25'),
    getHolidayDates: jest.fn().mockResolvedValue([]),
    getIntendedPaydayForMonth: () => new Date('2026-07-25'),
    getOrdinalSuffix: (n: number) => `${n}th`,
    isIrregularFrequency: () => false,
    parseLocalDate: (s: string) => new Date(s),
    toAppPayFrequency: (v?: string | null) => v ?? 'monthly',
    toDateString: (d: Date) => d.toISOString().slice(0, 10),
}));

jest.mock('react-native-safe-area-context', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
    };
});

jest.mock('lucide-react-native', () => ({
    Calendar: () => null,
    CalendarPlus: () => null,
    ChevronLeft: () => null,
    ChevronRight: () => null,
    Clock: () => null,
    CreditCard: () => null,
    TrendingUp: () => null,
    X: () => null,
}));

// The forecast card chain (chart-kit → svg) and the nudge/runway chains pull
// native modules this suite doesn't stub — mock at the leaves the screen
// imports (same pattern as the mocks above).
jest.mock('../components/calendar/BalanceForecastCard', () => ({
    BalanceForecastCard: () => null,
}));
jest.mock('../lib/forecastCard', () => ({
    buildForecastCardModel: () => null,
}));
jest.mock('../hooks/useFeatureNudge', () => ({
    useFeatureNudge: () => ({
        shouldShow: false,
        visible: false,
        dismiss: jest.fn(),
        markActed: jest.fn(),
    }),
}));
jest.mock('../lib/runwayStore', () => ({
    fetchActiveRunway: jest.fn(async () => null),
}));

import PaydayCalendar from '../app/(tabs)/calendar';

/** The grid opens on the current month, so expectations are derived from it. */
function monthLabel(offset: number): string {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + offset, 1).toLocaleDateString('en-GB', {
        month: 'long',
        year: 'numeric',
    });
}

function buildFromMock() {
    const terminal = {
        single: () => Promise.resolve({
            data: {
                pay_day: 25,
                working_days_only: false,
                monthly_income: 3000,
                region: 'GB',
                pay_frequency: 'monthly',
            },
        }),
        order: () => Promise.resolve({ data: [] }),
    };
    const chain = {
        eq: () => chain,
        not: () => ({ order: () => Promise.resolve({ data: [] }) }),
        ...terminal,
    };
    return {
        select: () => chain,
    };
}

describe('PaydayCalendar initial loading', () => {
    beforeEach(() => {
        mockFrom.mockImplementation(() => buildFromMock());
    });

    it('shows calendar skeleton before profile data resolves', () => {
        mockGetUser.mockReturnValue(new Promise(() => {}));
        const { getByTestId, queryByTestId } = render(<PaydayCalendar />);
        expect(getByTestId('calendar-loading-skeleton')).toBeTruthy();
        expect(queryByTestId('calendar-loaded')).toBeNull();
    });

    it('renders the month grid after profile data loads', async () => {
        mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
        const { getByTestId, queryByTestId } = render(<PaydayCalendar />);
        await waitFor(() => {
            expect(getByTestId('calendar-loaded')).toBeTruthy();
        });
        expect(queryByTestId('calendar-loading-skeleton')).toBeNull();
    });

    it('opens on the current month', async () => {
        mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
        const { getByText, getByTestId } = render(<PaydayCalendar />);
        await waitFor(() => expect(getByTestId('calendar-loaded')).toBeTruthy());

        expect(getByText(monthLabel(0))).toBeTruthy();
    });

    it('gives the month chevrons labels and 44-point touch targets', async () => {
        mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
        const { getByLabelText, getByTestId } = render(<PaydayCalendar />);
        await waitFor(() => expect(getByTestId('calendar-loaded')).toBeTruthy());

        for (const label of ['Previous month', 'Next month']) {
            const button = getByLabelText(label);
            const style = StyleSheet.flatten(button.props.style);
            expect(button.props.accessibilityRole).toBe('button');
            // The chevron is drawn at 34pt but must be tappable at 44pt.
            expect(style.width).toBeGreaterThanOrEqual(44);
            expect(style.height).toBeGreaterThanOrEqual(44);
        }
    });

    it('steps forward and back a month when the chevrons are pressed', async () => {
        mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
        const { getByLabelText, getByText, getByTestId } = render(<PaydayCalendar />);
        await waitFor(() => expect(getByTestId('calendar-loaded')).toBeTruthy());

        fireEvent.press(getByLabelText('Next month'));
        expect(getByText(monthLabel(1))).toBeTruthy();

        fireEvent.press(getByLabelText('Previous month'));
        expect(getByText(monthLabel(0))).toBeTruthy();

        fireEvent.press(getByLabelText('Previous month'));
        expect(getByText(monthLabel(-1))).toBeTruthy();
    });

    it('crosses a year boundary correctly', async () => {
        mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
        const { getByLabelText, getByText, getByTestId } = render(<PaydayCalendar />);
        await waitFor(() => expect(getByTestId('calendar-loaded')).toBeTruthy());

        // Walk forward a full year; December -> January must roll the year.
        for (let i = 0; i < 12; i++) {
            fireEvent.press(getByLabelText('Next month'));
        }
        expect(getByText(monthLabel(12))).toBeTruthy();
    });
});

import React from 'react';
import { AccessibilityInfo, StyleSheet } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

const mockGetUser = jest.fn();
const mockFrom = jest.fn();
let mockCalendarProps: Record<string, any> = {};

jest.mock('@react-navigation/native', () => ({
    useFocusEffect: (cb: () => void) => {
        const React = require('react');
        React.useEffect(() => cb(), [cb]);
    },
}));

jest.mock('expo-router', () => ({
    useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('react-native-calendars', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        Calendar: (props: Record<string, any>) => {
            mockCalendarProps = props;
            return <View testID="calendar-loaded" />;
        },
    };
});

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: { getUser: (...args: unknown[]) => mockGetUser(...args) },
        from: (...args: unknown[]) => mockFrom(...args),
    },
}));

jest.mock('../context/CurrencyContext', () => ({
    useCurrency: () => ({ currencyCode: 'GBP' }),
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
    ChevronLeft: () => null,
    ChevronRight: () => null,
    Clock: () => null,
    CreditCard: () => null,
    TrendingUp: () => null,
}));

import PaydayCalendar from '../app/(tabs)/calendar';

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
        mockCalendarProps = {};
        mockFrom.mockImplementation(() => buildFromMock());
    });

    it('shows calendar skeleton before profile data resolves', () => {
        mockGetUser.mockReturnValue(new Promise(() => {}));
        const { getByTestId, queryByTestId } = render(<PaydayCalendar />);
        expect(getByTestId('calendar-loading-skeleton')).toBeTruthy();
        expect(queryByTestId('calendar-loaded')).toBeNull();
    });

    it('renders the calendar after profile data loads', async () => {
        mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
        const { getByTestId, queryByTestId } = render(<PaydayCalendar />);
        await waitFor(() => {
            expect(getByTestId('calendar-loaded')).toBeTruthy();
        });
        expect(queryByTestId('calendar-loading-skeleton')).toBeNull();
    });

    it('uses 44-point day targets and selects only today', async () => {
        mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
        render(<PaydayCalendar />);
        await waitFor(() => expect(mockCalendarProps.dayComponent).toBeTruthy());

        const DayComponent = mockCalendarProps.dayComponent as React.ComponentType<any>;
        const markedDay = render(
            <DayComponent
                date={{ dateString: '2026-07-15', day: 15, month: 7, year: 2026, timestamp: 0 }}
                state=""
                marking={{ _markKinds: ['payday'], customStyles: { container: { backgroundColor: '#10B981' } } }}
                onPress={jest.fn()}
            />,
        );
        const markedButton = markedDay.getByRole('button');
        const markedStyle = StyleSheet.flatten(markedButton.props.style);
        expect(markedStyle.width).toBeGreaterThanOrEqual(44);
        expect(markedStyle.height).toBeGreaterThanOrEqual(44);
        expect(markedButton.props.accessibilityState.selected).toBeUndefined();

        markedDay.unmount();
        const today = render(
            <DayComponent
                date={{ dateString: '2026-07-11', day: 11, month: 7, year: 2026, timestamp: 0 }}
                state="today"
                marking={{ _markKinds: ['goal'] }}
                onPress={jest.fn()}
            />,
        );
        const todayButton = today.getByRole('button');
        expect(todayButton.props.accessibilityState.selected).toBe(true);
        expect(todayButton.props.accessibilityLabel).toContain('today');
    });

    it('renders labeled 44-point chevron buttons in the custom header', async () => {
        mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
        render(<PaydayCalendar />);
        await waitFor(() => expect(mockCalendarProps.customHeader).toBeTruthy());

        const HeaderComponent = mockCalendarProps.customHeader as React.ComponentType<any>;
        const addMonth = jest.fn();
        const header = render(
            <HeaderComponent
                month={{ toString: () => 'July 2026' }}
                addMonth={addMonth}
                firstDay={0}
            />,
        );

        const previous = header.getByLabelText('Previous month');
        const next = header.getByLabelText('Next month');
        const previousStyle = StyleSheet.flatten(previous.props.style);
        const nextStyle = StyleSheet.flatten(next.props.style);

        expect(previous.props.accessibilityRole).toBe('button');
        expect(previousStyle.width).toBeGreaterThanOrEqual(44);
        expect(previousStyle.height).toBeGreaterThanOrEqual(44);
        expect(next.props.accessibilityRole).toBe('button');
        expect(nextStyle.width).toBeGreaterThanOrEqual(44);
        expect(nextStyle.height).toBeGreaterThanOrEqual(44);

        fireEvent.press(previous);
        fireEvent.press(next);
        expect(addMonth).toHaveBeenNthCalledWith(1, -1);
        expect(addMonth).toHaveBeenNthCalledWith(2, 1);
    });
});

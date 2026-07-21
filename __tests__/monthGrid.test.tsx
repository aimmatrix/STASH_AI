/**
 * __tests__/monthGrid.test.tsx
 *
 * Rendering coverage for components/calendar/MonthGrid.tsx, the grid that
 * replaced react-native-calendars on the payday screen.
 *
 * The month arithmetic and dot selection are unit-tested in
 * calendarMarks.test.ts. What's pinned here is what only shows up once it is
 * rendered: which day gets today's ring, that padding days stay silent for
 * screen readers, and that day cells are only buttons when they actually do
 * something.
 */

// MonthGrid reaches paydayLogic for date formatting, which imports
// expo-calendar and blows up loading expo-modules-core under jest.
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

jest.mock('lucide-react-native', () => ({
    ChevronLeft: () => null,
    ChevronRight: () => null,
}));

import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render, within } from '@testing-library/react-native';
import MonthGrid, { type MarkMap } from '../components/calendar/MonthGrid';
import { accent, text as textToken } from '../constants/designTokens';

const JULY_2026 = new Date(2026, 6, 1);
const TODAY = new Date(2026, 6, 20);

function renderGrid(overrides: Partial<React.ComponentProps<typeof MonthGrid>> = {}) {
    return render(
        <MonthGrid
            viewMonth={JULY_2026}
            marks={{}}
            today={TODAY}
            onPrevMonth={jest.fn()}
            onNextMonth={jest.fn()}
            {...overrides}
        />,
    );
}

describe('MonthGrid', () => {
    it('renders the month heading', () => {
        const { getByText } = renderGrid();
        expect(getByText('July 2026')).toBeTruthy();
    });

    it('renders every day of the month plus the padding days', () => {
        const { getByTestId, queryByTestId } = renderGrid();

        // July 2026 runs Wed 1st to Fri 31st, so the grid borrows Jun 28-30
        // and Aug 1 to make five whole weeks.
        expect(getByTestId('day-2026-06-28')).toBeTruthy();
        expect(getByTestId('day-2026-07-01')).toBeTruthy();
        expect(getByTestId('day-2026-07-31')).toBeTruthy();
        expect(getByTestId('day-2026-08-01')).toBeTruthy();
        expect(queryByTestId('day-2026-06-27')).toBeNull();
        expect(queryByTestId('day-2026-08-02')).toBeNull();
    });

    it("distinguishes today, ordinary days, and padding days", () => {
        const { getByTestId } = renderGrid();

        const numberStyle = (testID: string, day: string) =>
            StyleSheet.flatten(within(getByTestId(testID)).getByText(day).props.style);

        const today = numberStyle('day-2026-07-20', '20');
        const ordinary = numberStyle('day-2026-07-21', '21');
        const padding = numberStyle('day-2026-08-01', '1');

        expect(today.color).toBe(textToken.today);
        expect(today.fontWeight).toBe('600');

        expect(ordinary.color).toBe(textToken.day);
        expect(ordinary.fontWeight).toBe('500');

        // Padding days are dimmed so the current month reads as the subject.
        expect(padding.color).toBe(textToken.dayMuted);

        expect(getByTestId('day-2026-07-20').props.accessibilityLabel).toContain('today');
        expect(getByTestId('day-2026-07-21').props.accessibilityLabel).not.toContain('today');
    });

    it("rings today and leaves every other day unringed", () => {
        const { getByTestId } = renderGrid();

        // The ring is a coloured border on the pill wrapping the number; every
        // pill carries a transparent border so the ring cannot shift the layout.
        const pillStyle = (dateStr: string) =>
            StyleSheet.flatten(getByTestId(`day-pill-${dateStr}`).props.style);

        expect(pillStyle('2026-07-20').borderColor).toBe(accent.base);
        expect(pillStyle('2026-07-20').backgroundColor).toBe(accent.todayFill);

        expect(pillStyle('2026-07-21').borderColor).toBe('transparent');
        expect(pillStyle('2026-07-21').backgroundColor).toBeUndefined();

        // Both pills reserve the same border width, so the ring cannot nudge
        // the number off-centre when it appears.
        expect(pillStyle('2026-07-20').borderWidth).toBe(pillStyle('2026-07-21').borderWidth);
    });

    it('announces a day together with everything happening on it', () => {
        const marks: MarkMap = {
            '2026-07-25': ['payday'],
            '2026-07-22': ['subscription', 'goal'],
        };
        const { getByTestId } = renderGrid({ marks });

        expect(getByTestId('day-2026-07-25').props.accessibilityLabel).toContain('payday');

        const busy = getByTestId('day-2026-07-22').props.accessibilityLabel;
        expect(busy).toContain('subscription billing');
        expect(busy).toContain('goal deadline');
    });

    it('keeps padding days out of the screen reader', () => {
        // Announcing "30 June" inside the July grid would be noise, and its
        // events belong to a month that isn't on screen.
        const { getByTestId } = renderGrid({ marks: { '2026-06-30': ['payday'] } });

        const padding = getByTestId('day-2026-06-30');
        expect(padding.props.accessible).toBe(false);
        expect(padding.props.accessibilityLabel).toBeUndefined();
    });

    it('does not make day cells buttons when there is nothing to tap', () => {
        const { getByTestId } = renderGrid();
        expect(getByTestId('day-2026-07-20').props.accessibilityRole).toBeUndefined();
    });

    it('makes in-month days buttons when a handler is supplied', () => {
        const onSelectDay = jest.fn();
        const { getByTestId } = renderGrid({ onSelectDay });

        const cell = getByTestId('day-2026-07-15');
        expect(cell.props.accessibilityRole).toBe('button');

        fireEvent.press(cell);
        expect(onSelectDay).toHaveBeenCalledTimes(1);
        expect(onSelectDay.mock.calls[0][0].getDate()).toBe(15);
    });

    it('never makes a padding day tappable', () => {
        const onSelectDay = jest.fn();
        const { getByTestId } = renderGrid({ onSelectDay });

        expect(getByTestId('day-2026-08-01').props.accessibilityRole).toBeUndefined();
    });

    it('drives month navigation through its callbacks', () => {
        const onPrevMonth = jest.fn();
        const onNextMonth = jest.fn();
        const { getByLabelText } = renderGrid({ onPrevMonth, onNextMonth });

        fireEvent.press(getByLabelText('Previous month'));
        fireEvent.press(getByLabelText('Next month'));

        expect(onPrevMonth).toHaveBeenCalledTimes(1);
        expect(onNextMonth).toHaveBeenCalledTimes(1);
    });

    it('labels the weekday header row for screen readers', () => {
        const { getByLabelText } = renderGrid();
        expect(getByLabelText('Sunday')).toBeTruthy();
        expect(getByLabelText('Saturday')).toBeTruthy();
    });
});

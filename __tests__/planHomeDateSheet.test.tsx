import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { ScrollView } from 'react-native';
import { DateSheet } from '../components/onboarding/plan/sheets/DateSheet';
import { daysBetweenIso } from '../lib/plan/planMath';
import { setActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

beforeEach(() => { setActiveTranslationLanguage('en'); jest.clearAllMocks(); });
afterEach(() => setActiveTranslationLanguage('en'));

const props = {
    visible: true, onClose: jest.fn(), today: '2026-10-01', endDate: '2026-10-29',
    formatLongDate: (iso: string) => iso,
    daysFromToday: (iso: string) => daysBetweenIso('2026-10-01', iso), onSave: jest.fn(),
};

test('the selected date and submit controls stay outside the scrolling calendar', () => {
    const ui = render(<DateSheet {...props} />);
    const scroll = ui.UNSAFE_getByType(ScrollView);
    const save = ui.getByRole('button', { name: 'Save' });
    expect(scroll.findAll((node: { props: { children?: unknown } }) => node === save)).toHaveLength(0);
    expect(scroll.findAll((node: { props: { children?: unknown } }) => node.props.children === 'in 28 days')).toHaveLength(0);
    // Days are spoken as dates, not ISO keys; the testID keeps the key.
    expect(ui.getByTestId('plan-day-2026-10-30').props.accessibilityLabel).toBe('Friday 30 October');
    fireEvent.press(ui.getByRole('button', { name: 'Friday 30 October' }));
    expect(ui.getByText('in 29 days')).toBeTruthy();
    fireEvent.press(save);
    expect(props.onSave).toHaveBeenCalledWith('2026-10-30');
});

test('saving prevents duplicate submission, and a failed save keeps the selection visible', () => {
    const ui = render(<DateSheet {...props} saving />);
    expect(ui.getByRole('button', { name: 'Saving…' }).props.accessibilityState.disabled).toBe(true);
    expect(ui.getByRole('button', { name: 'Cancel' }).props.accessibilityState.disabled).toBe(true);
    ui.rerender(<DateSheet {...props} error="Could not save the new date. Please try again." />);
    expect(ui.getByRole('alert')).toBeTruthy();
    expect(ui.getByText('in 28 days')).toBeTruthy();
});

test('a payment due today or tomorrow says so instead of "in 0 days"', () => {
    const ui = render(<DateSheet {...props} endDate="2026-10-01" allowToday />);
    expect(ui.getByText('Today')).toBeTruthy();
    fireEvent.press(ui.getByTestId('plan-day-2026-10-02'));
    expect(ui.getByText('Tomorrow')).toBeTruthy();
    expect(ui.queryByText(/in [01] days/)).toBeNull();
});


test('the existing calendar uses Arabic month and weekday labels without changing calendar-date selection', () => {
    setActiveTranslationLanguage('ar');
    const ui = render(<DateSheet {...props} />);
    const month = new Intl.DateTimeFormat('ar', { month: 'long', year: 'numeric' }).format(new Date(2026, 9, 15));
    expect(ui.getByText(month)).toBeTruthy();
    expect(ui.queryByText('October 2026')).toBeNull();
    const day = ui.getByTestId('plan-day-2026-10-30');
    expect(day.props.accessibilityLabel).not.toBe('2026-10-30');
    fireEvent.press(day);
    fireEvent.press(ui.getByRole('button', { name: translateUiString('Save') }));
    expect(props.onSave).toHaveBeenCalledWith('2026-10-30');
});

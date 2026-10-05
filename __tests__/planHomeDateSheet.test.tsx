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
    expect(scroll.findAll((node: { props: { children?: unknown } }) => String(node.props.children).includes('in 28 days'))).toHaveLength(0);
    fireEvent.press(ui.getByRole('button', { name: '2026-10-30' }));
    expect(ui.getByText(/in 29 days/)).toBeTruthy();
    fireEvent.press(save);
    expect(props.onSave).toHaveBeenCalledWith('2026-10-30');
});

test('saving prevents duplicate submission, and a failed save keeps the selection visible', () => {
    const ui = render(<DateSheet {...props} saving />);
    expect(ui.getByRole('button', { name: 'Saving…' }).props.accessibilityState.disabled).toBe(true);
    expect(ui.getByRole('button', { name: 'Cancel' }).props.accessibilityState.disabled).toBe(true);
    ui.rerender(<DateSheet {...props} error="Could not save the new date. Please try again." />);
    expect(ui.getByRole('alert')).toBeTruthy();
    expect(ui.getByText(/in 28 days/)).toBeTruthy();
});


test('the existing calendar uses Arabic month and weekday labels without changing calendar-date selection', () => {
    setActiveTranslationLanguage('ar');
    const ui = render(<DateSheet {...props} />);
    const month = new Intl.DateTimeFormat('ar', { month: 'long', year: 'numeric' }).format(new Date(2026, 9, 15));
    expect(ui.getByText(month)).toBeTruthy();
    expect(ui.queryByText('October 2026')).toBeNull();
    fireEvent.press(ui.getByRole('button', { name: '2026-10-30' }));
    fireEvent.press(ui.getByRole('button', { name: translateUiString('Save') }));
    expect(props.onSave).toHaveBeenCalledWith('2026-10-30');
});


test('the summary is one plain line, and absent until a day is picked', () => {
    const ui = render(<DateSheet {...props} preselect={false} />);
    expect(ui.queryByText(/in \d+ days/)).toBeNull();
    expect(ui.queryByText('Pick a date')).toBeNull();
    fireEvent.press(ui.getByRole('button', { name: '2026-10-30' }));
    expect(ui.getByText('2026-10-30')).toBeTruthy();
    expect(ui.getByText(/in 29 days/)).toBeTruthy();
});

test('today with allowToday shows the date only, never "in 0 days"', () => {
    const ui = render(<DateSheet {...props} preselect={false} allowToday />);
    fireEvent.press(ui.getByRole('button', { name: '2026-10-01' }));
    expect(ui.getByText('2026-10-01')).toBeTruthy();
    expect(ui.queryByText(/in 0 days/)).toBeNull();
    expect(ui.getByRole('button', { name: 'Save' }).props.accessibilityState.disabled).toBe(false);
});

test('preselect={false} opens on today with nothing picked and Save disabled', () => {
    // endDate is next month: a preselected sheet would open there.
    const ui = render(<DateSheet {...props} endDate="2026-11-12" preselect={false} />);
    expect(ui.getByText('October 2026')).toBeTruthy();
    expect(ui.getByRole('button', { name: '2026-10-30' }).props.accessibilityState.selected).toBe(false);
    expect(ui.getByRole('button', { name: 'Save' }).props.accessibilityState.disabled).toBe(true);
    ui.rerender(<DateSheet {...props} endDate="2026-11-12" />);
    expect(ui.getByText('November 2026')).toBeTruthy();
    expect(ui.getByRole('button', { name: 'Save' }).props.accessibilityState.disabled).toBe(false);
});

test('the previous-month button is disabled on today\'s month and enabled after paging forward', () => {
    const ui = render(<DateSheet {...props} />);
    const prev = () => ui.getByRole('button', { name: 'Previous month' });
    expect(prev().props.accessibilityState.disabled).toBe(true);
    fireEvent.press(ui.getByRole('button', { name: 'Next month' }));
    expect(ui.getByText('November 2026')).toBeTruthy();
    expect(prev().props.accessibilityState.disabled).toBe(false);
    fireEvent.press(prev());
    expect(ui.getByText('October 2026')).toBeTruthy();
});

test('the next-month button is disabled once the shown month is max\'s month', () => {
    const ui = render(<DateSheet {...props} max="2026-10-29" />);
    expect(ui.getByRole('button', { name: 'Next month' }).props.accessibilityState.disabled).toBe(true);
});

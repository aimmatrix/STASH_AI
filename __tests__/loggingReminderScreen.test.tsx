/**
 * app/logging-reminder.tsx — the daily reminder settings screen.
 *
 * Pins:
 *   - the switch shows what is scheduled: nothing stored means off, with
 *     20:30 preselected, even when the device could deliver
 *   - a stored reminder shows its own state
 *   - saving an enabled reminder under quiet (iOS provisional) permission
 *     offers the lock screen once via requestFullPermission; full and
 *     disabled saves never ask
 *   - Save is the one filled primary action and reports disabled after a
 *     load error
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
    Stack: { Screen: () => null },
    useRouter: () => ({ back: mockBack }),
}));
jest.mock('@react-native-community/datetimepicker', () => 'DateTimePicker');
jest.mock('react-native-safe-area-context', () => {
    const React = require('react');
    const { View } = require('react-native');
    return {
        SafeAreaView: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
        useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
    };
});
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../lib/loggingReminder', () => ({
    DEFAULT_REMINDER: { hour: 20, minute: 30 },
    loadLoggingReminder: jest.fn(),
    saveLoggingReminder: jest.fn(async () => undefined),
}));
jest.mock('../lib/notificationService', () => ({ cancelDailyCheckInReminder: jest.fn(async () => undefined) }));
jest.mock('../lib/notificationPermission', () => ({
    getNotificationPermissionState: jest.fn(),
    requestFullPermission: jest.fn(async () => 'full'),
}));

import LoggingReminderScreen from '../app/logging-reminder';
import { loadLoggingReminder, saveLoggingReminder } from '../lib/loggingReminder';
import { getNotificationPermissionState, requestFullPermission } from '../lib/notificationPermission';

const load = loadLoggingReminder as jest.Mock;
const save = saveLoggingReminder as jest.Mock;
const getState = getNotificationPermissionState as jest.Mock;
const requestFull = requestFullPermission as jest.Mock;

beforeEach(() => {
    jest.clearAllMocks();
    load.mockResolvedValue(null);
    getState.mockResolvedValue('full');
});

async function renderScreen() {
    const ui = render(<LoggingReminderScreen />);
    await waitFor(() => expect(ui.getByLabelText('Save reminder').props.accessibilityState).toEqual({ disabled: false }));
    return ui;
}

const switchOf = (ui: ReturnType<typeof render>) => ui.getByLabelText('Daily logging reminder');

test('nothing stored: the switch is off, even when the device can deliver', async () => {
    const ui = await renderScreen();
    expect(switchOf(ui).props.value).toBe(false);
    // 20:30 stays preselected for when the user switches it on.
    fireEvent(switchOf(ui), 'valueChange', true);
    expect(ui.getByText(/Change time/)).toBeTruthy();
});

test('a stored reminder shows its own state', async () => {
    load.mockResolvedValue({ enabled: true, hour: 21, minute: 15 });
    const ui = await renderScreen();
    expect(switchOf(ui).props.value).toBe(true);
});

test('saving an enabled reminder under quiet permission offers the lock screen once, then saves', async () => {
    load.mockResolvedValue({ enabled: true, hour: 20, minute: 30, source: 'default' });
    getState.mockResolvedValue('quiet');
    const ui = await renderScreen();

    await act(async () => { fireEvent.press(ui.getByLabelText('Save reminder')); });

    expect(requestFull).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('u1', { enabled: true, hour: 20, minute: 30, source: 'settings' });
    expect(requestFull.mock.invocationCallOrder[0]).toBeLessThan(save.mock.invocationCallOrder[0]);
    expect(mockBack).toHaveBeenCalled();
});

test.each([
    ['full permission', 'full', true],
    ['a disabled save', 'quiet', false],
] as const)('%s never asks for more permission', async (_label, state, enabled) => {
    load.mockResolvedValue({ enabled, hour: 20, minute: 30 });
    getState.mockResolvedValue(state);
    const ui = await renderScreen();

    await act(async () => { fireEvent.press(ui.getByLabelText('Save reminder')); });

    expect(requestFull).not.toHaveBeenCalled();
    expect(save).toHaveBeenCalledTimes(1);
});

test('after a load error, Save reports itself disabled and does nothing', async () => {
    load.mockRejectedValue(new Error('storage'));
    const ui = render(<LoggingReminderScreen />);
    await waitFor(() => expect(ui.getByText('Could not load your reminder · Try again')).toBeTruthy());

    const button = ui.getByLabelText('Save reminder');
    expect(button.props.accessibilityState).toEqual({ disabled: true });
    await act(async () => { fireEvent.press(button); });
    expect(save).not.toHaveBeenCalled();
});

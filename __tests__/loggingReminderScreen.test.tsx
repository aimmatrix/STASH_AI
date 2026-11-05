/**
 * app/logging-reminder.tsx. Flag off: the screen is the pre-pilot one (a
 * switch, no cadence choice, no notice). Flag on: Daily / Weekly / Off with
 * the selected value visible, a weekday row only for Weekly, one plain line
 * telling an existing reminder user the reminder now asks about spending, and
 * a save that writes cadence and weekday beside the time.
 */
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

const mockFlag = { on: true };
const mockLoad = jest.fn();
const mockSave = jest.fn();
const mockBack = jest.fn();

jest.mock('../lib/featureFlags', () => ({ isLoggingCatchUpEnabled: jest.fn(() => mockFlag.on) }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s, fillTokens: (s: string) => s }));
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, useRouter: () => ({ back: mockBack }) }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../lib/notificationService', () => ({ cancelDailyCheckInReminder: jest.fn(async () => undefined) }));
jest.mock('../lib/notificationPermission', () => ({
    canDeliver: (state: string) => state === 'full' || state === 'quiet',
    getNotificationPermissionState: jest.fn(async () => 'full'),
}));
jest.mock('../lib/loggingReminder', () => ({
    DEFAULT_REMINDER: { hour: 20, minute: 30 },
    DEFAULT_WEEKLY_WEEKDAY: 0,
    loadLoggingReminder: (...args: unknown[]) => mockLoad(...args),
    saveLoggingReminder: (...args: unknown[]) => mockSave(...args),
}));

import LoggingReminderScreen from '../app/logging-reminder';

const NOTICE = /now asks if you have anything to add from today/;

beforeEach(() => {
    jest.clearAllMocks();
    mockFlag.on = true;
    mockLoad.mockResolvedValue({ enabled: true, hour: 20, minute: 30 });
    mockSave.mockResolvedValue(undefined);
});

async function open() {
    const screen = render(<LoggingReminderScreen />);
    await waitFor(() => expect(mockLoad).toHaveBeenCalled());
    await screen.findByText('Save reminder');
    return screen;
}

describe('flag on', () => {
    it('shows Daily / Weekly / Off with the stored choice selected, and the notice for an existing reminder', async () => {
        const screen = await open();
        expect(screen.getByLabelText('Daily').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
        expect(screen.getByLabelText('Weekly').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
        expect(screen.getByLabelText('Off').props.accessibilityState).toEqual(expect.objectContaining({ selected: false }));
        expect(screen.getByText(NOTICE)).toBeTruthy();
        expect(screen.queryByText('Which day?')).toBeNull();
    });

    it('an existing reminder shows the notice instead of the generic intro, and Off drops the time explainer', async () => {
        const screen = await open();
        expect(screen.queryByText('Pick a time that suits you. Logging what you spent takes a few seconds.')).toBeNull();
        expect(screen.getByText(/uses this device’s local time/)).toBeTruthy();
        fireEvent.press(screen.getByLabelText('Off'));
        expect(screen.queryByText(/uses this device’s local time/)).toBeNull();
    });

    it('shows no notice when there was no reminder before', async () => {
        mockLoad.mockResolvedValue(null);
        const screen = await open();
        expect(screen.queryByText(NOTICE)).toBeNull();
    });

    it('Weekly reveals the weekday row (Sunday selected by default) and saves cadence and weekday', async () => {
        const screen = await open();
        fireEvent.press(screen.getByLabelText('Weekly'));
        expect(screen.getByText('Which day?')).toBeTruthy();
        expect(screen.getByLabelText('Weekly').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
        fireEvent.press(screen.getByLabelText('Save reminder'));
        await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
        expect(mockSave).toHaveBeenCalledWith('u1', { enabled: true, hour: 20, minute: 30, source: 'settings', cadence: 'weekly', weekday: 0 });
        expect(mockBack).toHaveBeenCalled();
    });

    it('Off saves enabled false and keeps the cadence', async () => {
        mockLoad.mockResolvedValue({ enabled: true, hour: 8, minute: 0, cadence: 'weekly', weekday: 3 });
        const screen = await open();
        fireEvent.press(screen.getByLabelText('Off'));
        expect(screen.queryByText('Which day?')).toBeNull();
        fireEvent.press(screen.getByLabelText('Save reminder'));
        await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
        expect(mockSave).toHaveBeenCalledWith('u1', { enabled: false, hour: 8, minute: 0, source: 'settings', cadence: 'weekly', weekday: 3 });
    });

    it('a stored reminder with no cadence opens as Daily', async () => {
        const screen = await open();
        expect(screen.getByLabelText('Daily').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    });
});

describe('flag off', () => {
    beforeEach(() => { mockFlag.on = false; });

    it('is the pre-pilot screen: a switch, no cadence choice, no notice, the old save shape', async () => {
        const screen = await open();
        expect(screen.queryByLabelText('Weekly')).toBeNull();
        expect(screen.queryByText(NOTICE)).toBeNull();
        expect(screen.getByLabelText('Daily logging reminder')).toBeTruthy();
        fireEvent.press(screen.getByLabelText('Save reminder'));
        await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
        expect(mockSave).toHaveBeenCalledWith('u1', { enabled: true, hour: 20, minute: 30, source: 'settings' });
    });
});

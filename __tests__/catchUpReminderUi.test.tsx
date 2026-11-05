/**
 * Catch-up pilot reminder UI (slice R): the ReminderChoiceSheet gains
 * daily / weekly / off with the day and time visible BEFORE confirming, and its
 * flag-off form is unchanged; the one-time change notice shows only for a
 * migrated reminder and has an easy off.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

import { ReminderChoiceSheet } from '../components/plan/ReminderChoiceSheet';
import { CatchUpReminderChangeNotice } from '../components/reminders/CatchUpReminderChangeNotice';
import { takeStagedPilotSchedule } from '../lib/plan/pilotReminderStage';

process.env.TZ = 'Europe/London';

jest.mock('../components/onboarding/plan/ui/PlanSheet', () => ({
    PlanSheet: ({ visible, title, children }: { visible: boolean; title: string; children: React.ReactNode }) => {
        const { Text: RNText, View } = require('react-native');
        return visible ? <View><RNText>{title}</RNText>{children}</View> : null;
    },
}));
jest.mock('@react-native-community/datetimepicker', () => () => null);
jest.mock('../lib/analytics', () => ({ Analytics: new Proxy({}, { get: () => jest.fn() }), track: jest.fn(), setPersonProps: jest.fn() }));
const mockPilot = { on: false };
jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => mockPilot.on }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
const mockReminder: { value: unknown } = { value: null };
const mockAck = jest.fn(async () => undefined);
const mockTurnOff = jest.fn(async () => undefined);
jest.mock('../lib/loggingReminder', () => ({
    DEFAULT_REMINDER: { hour: 20, minute: 30 },
    loadLoggingReminder: jest.fn(async () => mockReminder.value),
    acknowledgeCatchUpPurposeNotice: (...a: unknown[]) => (mockAck as unknown as (...x: unknown[]) => Promise<void>)(...a),
    turnOffCatchUpReminder: (...a: unknown[]) => (mockTurnOff as unknown as (...x: unknown[]) => Promise<void>)(...a),
}));

const mockTurnedOff = jest.fn();
jest.mock('../lib/catchUpTelemetry', () => ({ trackCatchUpReminderTurnedOff: (...a: unknown[]) => mockTurnedOff(...a) }));

beforeEach(() => {
    mockTurnedOff.mockClear();
    mockPilot.on = false;
    mockReminder.value = null;
    mockAck.mockClear();
    mockTurnOff.mockClear();
    takeStagedPilotSchedule();
});

describe('ReminderChoiceSheet, flag off', () => {
    it('is the daily sheet it was: no choice, onSet(time) with no second argument, nothing staged', () => {
        const onSet = jest.fn();
        const ui = render(<ReminderChoiceSheet visible busy={false} onClose={jest.fn()} onSet={onSet} initialTime={{ hour: 7, minute: 15 }} />);
        expect(ui.getByText('Daily reminder')).toBeTruthy();
        expect(ui.queryByText('Once a week')).toBeNull();
        expect(ui.queryByText('Off')).toBeNull();
        fireEvent.press(ui.getByText('Set reminder'));
        expect(onSet).toHaveBeenCalledTimes(1);
        expect(onSet).toHaveBeenCalledWith({ hour: 7, minute: 15 });
        expect(takeStagedPilotSchedule()).toBeUndefined();
    });
});

describe('ReminderChoiceSheet, catch-up pilot', () => {
    beforeEach(() => { mockPilot.on = true; });

    it('shows daily / weekly / off and the resulting day and time before anything is confirmed', () => {
        const ui = render(<ReminderChoiceSheet visible busy={false} onClose={jest.fn()} onSet={jest.fn()} initialTime={{ hour: 20, minute: 30 }} />);
        expect(ui.getByText('Catch-up reminder')).toBeTruthy();
        for (const label of ['Every day', 'Once a week', 'Off']) expect(ui.getByText(label)).toBeTruthy();
        expect(ui.getByTestId('reminder-schedule-summary').props.children).toMatch(/^Every day at /);
        fireEvent.press(ui.getByText('Once a week'));
        expect(ui.getByText('Day of the week')).toBeTruthy();
        expect(ui.getByLabelText('Wednesday')).toBeTruthy();
        fireEvent.press(ui.getByLabelText('Wednesday'));
        expect(ui.getByTestId('reminder-schedule-summary').props.children).toMatch(/^Every Wednesday at /);
        expect(ui.getByLabelText('Wednesday').props.accessibilityState).toMatchObject({ selected: true });
    });

    it('confirms with the pick: one primary action, never labelled Done, and stages the pick for Home’s handler', () => {
        const onSet = jest.fn();
        const ui = render(<ReminderChoiceSheet visible busy={false} onClose={jest.fn()} onSet={onSet} initialTime={{ hour: 18, minute: 0 }} />);
        fireEvent.press(ui.getByText('Once a week'));
        fireEvent.press(ui.getByLabelText('Friday'));
        expect(ui.queryByText('Done')).toBeNull();
        fireEvent.press(ui.getByText('Set reminder'));
        expect(onSet).toHaveBeenCalledWith({ hour: 18, minute: 0 }, { cadence: 'weekly', weekday: 5 });
        expect(takeStagedPilotSchedule()).toEqual({ cadence: 'weekly', weekday: 5 });
    });

    it('Off hides the time and turns the one action into "Turn reminders off"', () => {
        const onSet = jest.fn();
        const ui = render(<ReminderChoiceSheet visible busy={false} onClose={jest.fn()} onSet={onSet} />);
        fireEvent.press(ui.getByText('Off'));
        expect(ui.queryByTestId('reminder-schedule-summary')).toBeNull();
        expect(ui.queryByText('Set reminder')).toBeNull();
        fireEvent.press(ui.getByText('Turn reminders off'));
        expect(onSet).toHaveBeenCalledWith({ hour: 20, minute: 30 }, { cadence: 'off', weekday: 7 });
    });

    it('opens on the stored weekly choice', () => {
        const ui = render(<ReminderChoiceSheet visible busy={false} onClose={jest.fn()} onSet={jest.fn()} initialSchedule={{ cadence: 'weekly', weekday: 2 }} />);
        expect(ui.getByTestId('reminder-schedule-summary').props.children).toMatch(/^Every Tuesday at /);
    });

    it('a stale staged pick is not inherited by a later call', () => {
        const { stagePilotReminderSchedule } = require('../lib/plan/pilotReminderStage');
        stagePilotReminderSchedule({ cadence: 'weekly', weekday: 4 }, Date.now() - 60_000);
        expect(takeStagedPilotSchedule()).toBeUndefined();
    });
});

describe('CatchUpReminderChangeNotice', () => {
    const migrated = { enabled: true, hour: 7, minute: 15, cadence: 'daily', purposeNotice: 'pending' };

    it('flag off: renders nothing and reads nothing', async () => {
        mockReminder.value = migrated;
        const ui = render(<CatchUpReminderChangeNotice />);
        await act(async () => { await Promise.resolve(); });
        expect(ui.queryByTestId('catch-up-reminder-notice')).toBeNull();
    });

    it('shows once for a migrated reminder, with the schedule and a Keep it / Turn it off choice', async () => {
        mockPilot.on = true;
        mockReminder.value = migrated;
        const ui = render(<CatchUpReminderChangeNotice />);
        await waitFor(() => expect(ui.getByTestId('catch-up-reminder-notice')).toBeTruthy());
        expect(ui.getByText('Your reminder now asks about spending')).toBeTruthy();
        expect(ui.getByTestId('catch-up-reminder-notice')).toHaveTextContent(/Now it reminds you to add what you spent: Every day at /);
        fireEvent.press(ui.getByText('Keep it'));
        expect(mockAck).toHaveBeenCalledWith('u1');
        expect(mockTurnedOff).not.toHaveBeenCalled(); // keeping it sends nothing
        expect(ui.queryByTestId('catch-up-reminder-notice')).toBeNull();
        expect(mockTurnOff).not.toHaveBeenCalled();
    });

    it('Turn it off stores an explicit off and closes the notice', async () => {
        mockPilot.on = true;
        mockReminder.value = migrated;
        const ui = render(<CatchUpReminderChangeNotice />);
        await waitFor(() => expect(ui.getByText('Turn it off')).toBeTruthy());
        fireEvent.press(ui.getByText('Turn it off'));
        await waitFor(() => expect(ui.queryByTestId('catch-up-reminder-notice')).toBeNull());
        expect(mockTurnOff).toHaveBeenCalledWith('u1');
        // One schedule change with source `migration` (EVENTS.md has no notice event), with the cadence it had.
        expect(mockTurnedOff).toHaveBeenCalledTimes(1);
        expect(mockTurnedOff).toHaveBeenCalledWith('daily');
    });

    it('a failed Turn it off keeps the card and reports nothing', async () => {
        mockPilot.on = true;
        mockReminder.value = { ...migrated, cadence: 'weekly', weekday: 3 };
        mockTurnOff.mockRejectedValueOnce(new Error('denied'));
        const ui = render(<CatchUpReminderChangeNotice />);
        await waitFor(() => expect(ui.getByText('Turn it off')).toBeTruthy());
        fireEvent.press(ui.getByText('Turn it off'));
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(ui.getByTestId('catch-up-reminder-notice')).toBeTruthy();
        expect(mockTurnedOff).not.toHaveBeenCalled();
        // The retry succeeds and reports the weekly cadence it had.
        fireEvent.press(ui.getByText('Turn it off'));
        await waitFor(() => expect(ui.queryByTestId('catch-up-reminder-notice')).toBeNull());
        expect(mockTurnedOff).toHaveBeenCalledWith('weekly');
    });

    it.each([
        ['already seen', { ...migrated, purposeNotice: 'seen' }],
        ['off', { ...migrated, enabled: false }],
        ['no reminder', null],
    ])('does not show when %s', async (_name, value) => {
        mockPilot.on = true;
        mockReminder.value = value;
        const ui = render(<CatchUpReminderChangeNotice />);
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(ui.queryByTestId('catch-up-reminder-notice')).toBeNull();
    });
});

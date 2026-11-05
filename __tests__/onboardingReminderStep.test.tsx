/**
 * The two W4 reminder screens.
 *
 * components/onboarding/ReminderStep.tsx — the last sign-up step (PLAN step 7,
 * decision D14). Pins:
 *   - on mount it sets up the quiet default reminder and, once quiet can
 *     deliver, registers the push token (AuthContext's sign-in attempt ran
 *     before quiet permission existed). The ask counts against Home's
 *     pre-prompt budget only when answered (Allow / Not now), so an app killed
 *     on this step can still be offered the full ask on Home
 *   - quiet (or Android 'none') renders one "Allow notifications" button and a
 *     quiet "Not now", under the spec headline
 *   - full or denied has nothing to offer: it tracks 'skipped' and finishes
 *   - a returning user whose savePlan found the account already onboarded
 *     (planSaved false) or one with a reminder already stored finishes at once
 *     without asking or scheduling anything (D4); account age plays no part,
 *     so a weeks-old half-onboarded account that finishes the plan is asked
 *   - Allow asks for full permission, keeps the reminder, registers the push
 *     token, mirrors the state, then finishes; a decline never registers
 *   - Not now finishes and never prompts; a quiet user still has a push token
 *   - no user (or an anonymous one) finishes at once, touching nothing
 *
 * app/logging-reminder.tsx — the reminder settings screen, with the REAL
 * saveLoggingReminder (only the permission layer and the OS are mocked). Pins:
 *   - nothing stored shows 20:30, on exactly when the device can deliver
 *   - Save only saves: under quiet it never asks for more permission, even
 *     though a "Don't Allow" would kill the working quiet reminder
 *   - a never-asked device declining the save's prompt gets the Settings way
 *     back; a denied device is offered only Settings
 *   - iOS shows the inline spinner and no dead "Change time" link
 */
import React from 'react';
import { Alert, Linking } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

type MockUser = { id: string; is_anonymous?: boolean; created_at?: string };
const mockAuth: { user: MockUser | null } = { user: null };
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
    Stack: { Screen: () => null },
    useRouter: () => ({ back: mockBack }),
}));
jest.mock('@react-native-community/datetimepicker', () => 'DateTimePicker');
jest.mock('react-native-safe-area-context', () => {
    const { View } = jest.requireActual('react-native');
    return {
        SafeAreaView: View,
        useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    };
});
jest.mock('expo-notifications', () => ({
    scheduleNotificationAsync: jest.fn().mockResolvedValue('scheduled'),
    cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
    getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
    SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date' },
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../lib/analytics', () => ({
    Analytics: { onboardingReminderStep: jest.fn(), loggingReminderSet: jest.fn() },
    setPersonProps: jest.fn(),
}));
// Logging habit pilot off: the pre-pilot screen is what this file pins.
jest.mock('../lib/featureFlags', () => ({ isLoggingCatchUpEnabled: jest.fn(() => false) }));
// The real module (the settings screen saves through it); the step's two
// entry points are stubbed so each test picks the permission outcome.
jest.mock('../lib/loggingReminder', () => ({
    ...jest.requireActual('../lib/loggingReminder'),
    ensureDefaultLoggingReminder: jest.fn(),
    loadLoggingReminder: jest.fn(),
}));
jest.mock('../lib/notificationPermission', () => ({
    canDeliver: (s: string) => s === 'full' || s === 'quiet',
    getNotificationPermissionState: jest.fn(),
    requestFullPermission: jest.fn(),
    syncNotificationStateToProfile: jest.fn(async () => undefined),
}));
// Only so the Android case below can load the real permission mapping.
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/notificationPrePromptState', () => ({ recordPrepromptShown: jest.fn(async () => undefined) }));
jest.mock('../lib/notificationService', () => ({
    registerPushToken: jest.fn(async () => true),
    cancelDailyCheckInReminder: jest.fn(async () => undefined),
    scheduleTrialEndingReminder: jest.fn(async () => undefined),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import LoggingReminderScreen from '../app/logging-reminder';
import { ReminderStep } from '../components/onboarding/ReminderStep';
import { Analytics } from '../lib/analytics';
import { ensureDefaultLoggingReminder, loadLoggingReminder } from '../lib/loggingReminder';
import {
    getNotificationPermissionState,
    requestFullPermission,
    syncNotificationStateToProfile,
} from '../lib/notificationPermission';
import { recordPrepromptShown } from '../lib/notificationPrePromptState';
import { cancelDailyCheckInReminder, registerPushToken, scheduleTrialEndingReminder } from '../lib/notificationService';

const ensureDefault = ensureDefaultLoggingReminder as jest.Mock;
const load = loadLoggingReminder as jest.Mock;
const getState = getNotificationPermissionState as jest.Mock;
const requestFull = requestFullPermission as jest.Mock;
const track = Analytics.onboardingReminderStep as jest.Mock;
const schedule = Notifications.scheduleNotificationAsync as jest.Mock;

const NEW_ACCOUNT = (): MockUser => ({ id: 'u1', is_anonymous: false, created_at: new Date().toISOString() });

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockAuth.user = NEW_ACCOUNT();
    load.mockResolvedValue(null);
    getState.mockResolvedValue('quiet');
    ensureDefault.mockResolvedValue('quiet');
    requestFull.mockResolvedValue('full');
});

describe('ReminderStep', () => {
    const H1 = /We’ll remind you at .+ to log today\./;
    const QUIET_BODY = 'Allow notifications so the reminder shows on your lock screen. You can change the time in Profile.';
    const NONE_BODY = 'Allow notifications so we can remind you.';

    async function renderStep(planSaved = true) {
        const onFinish = jest.fn();
        const ui = render(<ReminderStep planSaved={planSaved} onFinish={onFinish} />);
        return { ui, onFinish };
    }

    test('quiet permission renders the step after setting up the quiet default', async () => {
        const { ui, onFinish } = await renderStep();
        await waitFor(() => expect(ui.getByText(H1)).toBeTruthy());

        expect(ui.getByText(QUIET_BODY)).toBeTruthy();
        expect(ui.getByLabelText('Allow notifications')).toBeTruthy();
        expect(ui.getByLabelText('Not now')).toBeTruthy();
        expect(ensureDefault).toHaveBeenCalledWith('u1', { askQuiet: true });
        // Not counted until the student answers: a kill here keeps Home's ask.
        expect(recordPrepromptShown).not.toHaveBeenCalled();
        expect(onFinish).not.toHaveBeenCalled();
        expect(requestFull).not.toHaveBeenCalled();
        expect(registerPushToken).toHaveBeenCalledWith('u1');
    });

    test('nothing renders until the permission state is known', async () => {
        let resolve: (s: string) => void = () => {};
        ensureDefault.mockReturnValue(new Promise(r => { resolve = r; }));
        const { ui } = await renderStep();
        expect(ui.queryByText(H1)).toBeNull();
        expect(ui.queryByLabelText('Allow notifications')).toBeNull();
        await waitFor(() => expect(ensureDefault).toHaveBeenCalled());
        await act(async () => { resolve('quiet'); });
        expect(ui.getByText(H1)).toBeTruthy();
    });

    test('Android (no quiet level) asks to allow so the reminder can be set, without promising one', async () => {
        ensureDefault.mockResolvedValue('none');
        const { ui } = await renderStep();
        await waitFor(() => expect(ui.getByText(NONE_BODY)).toBeTruthy());
        // Nothing is scheduled in this state, so the heading is a question.
        expect(ui.getByText(/Want a reminder at .+ to log today\?/)).toBeTruthy();
        expect(ui.queryByText(H1)).toBeNull();
        expect(registerPushToken).not.toHaveBeenCalled();
    });

    test.each(['full', 'denied'] as const)('%s permission has nothing to offer: tracks skipped and finishes', async state => {
        ensureDefault.mockResolvedValue(state);
        const { ui, onFinish } = await renderStep();
        await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
        expect(track).toHaveBeenCalledWith({ action: 'skipped', state });
        expect(ui.queryByLabelText('Allow notifications')).toBeNull();
        if (state === 'full') expect(registerPushToken).toHaveBeenCalledWith('u1');
        else expect(registerPushToken).not.toHaveBeenCalled();
    });

    // D4: PlanOnboardingFlow completes through this step when savePlan finds
    // the account already onboarded (a returning user signing in on the save
    // screen). An existing account keeps its one-off check-in.
    test.each([
        ['a returning user whose savePlan wrote nothing', false, () => {}],
        ['a reminder already stored on this device', true, () => { load.mockResolvedValue({ enabled: false, hour: 7, minute: 45 }); }],
    ] as const)('%s finishes at once without asking or scheduling', async (_label, planSaved, arrange) => {
        arrange();
        getState.mockResolvedValue('full');
        const { ui, onFinish } = await renderStep(planSaved);
        await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
        expect(track).toHaveBeenCalledWith({ action: 'skipped', state: 'full' });
        expect(recordPrepromptShown).not.toHaveBeenCalled();
        expect(ensureDefault).not.toHaveBeenCalled();
        expect(registerPushToken).not.toHaveBeenCalled();
        expect(ui.queryByLabelText('Allow notifications')).toBeNull();
    });

    test.each([
        ['weeks old (half-onboarded, now finishing the plan)', '2026-01-10T12:00:00Z'],
        ['with no created_at', undefined],
    ])('an account %s whose plan was just saved still gets the reminder and the ask', async (_label, createdAt) => {
        mockAuth.user = { id: 'u1', is_anonymous: false, created_at: createdAt };
        const { ui, onFinish } = await renderStep(true);
        await waitFor(() => expect(ui.getByLabelText('Allow notifications')).toBeTruthy());
        expect(ensureDefault).toHaveBeenCalledWith('u1', { askQuiet: true });
        expect(onFinish).not.toHaveBeenCalled();
    });

    test('Android 13+ never-asked (denied + canAskAgain) is offered the OS dialog, not skipped', async () => {
        const { permissionStateOf } = jest.requireActual('../lib/notificationPermission') as typeof import('../lib/notificationPermission');
        const androidNeverAsked = permissionStateOf({ status: 'denied', granted: false, canAskAgain: true } as never);
        ensureDefault.mockResolvedValue(androidNeverAsked);
        const { ui, onFinish } = await renderStep();
        await waitFor(() => expect(ui.getByLabelText('Allow notifications')).toBeTruthy());
        expect(onFinish).not.toHaveBeenCalled();
        await act(async () => { fireEvent.press(ui.getByLabelText('Allow notifications')); });
        expect(requestFull).toHaveBeenCalledTimes(1);
    });

    test('Allow asks for full permission, keeps the reminder, registers the push token and finishes', async () => {
        const { ui, onFinish } = await renderStep();
        await waitFor(() => expect(ui.getByLabelText('Allow notifications')).toBeTruthy());

        await act(async () => { fireEvent.press(ui.getByLabelText('Allow notifications')); });

        await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
        expect(requestFull).toHaveBeenCalledTimes(1);
        expect(ensureDefault).toHaveBeenLastCalledWith('u1', { askQuiet: false });
        expect(registerPushToken).toHaveBeenCalledWith('u1');
        expect(syncNotificationStateToProfile).toHaveBeenCalledWith('u1');
        expect(track).toHaveBeenCalledWith({ action: 'allow', state: 'full' });
        expect(recordPrepromptShown).toHaveBeenCalledTimes(1);
        expect((recordPrepromptShown as jest.Mock).mock.invocationCallOrder[0])
            .toBeLessThan(requestFull.mock.invocationCallOrder[0]);
    });

    test('declining the OS prompt still finishes, without a second push token or reminder setup', async () => {
        requestFull.mockResolvedValue('denied');
        const { ui, onFinish } = await renderStep();
        await waitFor(() => expect(ui.getByLabelText('Allow notifications')).toBeTruthy());

        await act(async () => { fireEvent.press(ui.getByLabelText('Allow notifications')); });

        await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
        expect(ensureDefault).toHaveBeenCalledTimes(1);
        // Only the mount's quiet registration; nothing after the decline.
        expect(registerPushToken).toHaveBeenCalledTimes(1);
        expect(syncNotificationStateToProfile).toHaveBeenCalledWith('u1');
        expect(track).toHaveBeenCalledWith({ action: 'allow', state: 'denied' });
    });

    test('Not now after quiet finishes without prompting, and the account already has a push token', async () => {
        const { ui, onFinish } = await renderStep();
        await waitFor(() => expect(ui.getByLabelText('Not now')).toBeTruthy());

        fireEvent.press(ui.getByLabelText('Not now'));

        expect(onFinish).toHaveBeenCalledTimes(1);
        expect(track).toHaveBeenCalledWith({ action: 'not_now', state: 'quiet' });
        expect(requestFull).not.toHaveBeenCalled();
        expect(recordPrepromptShown).toHaveBeenCalledTimes(1);
        // Lifecycle pushes (d1_log) read push_tokens: a quiet user who taps
        // "Not now" must not wait for the next foreground to be reachable.
        expect(registerPushToken).toHaveBeenCalledTimes(1);
        expect(registerPushToken).toHaveBeenCalledWith('u1');
    });

    test('no user finishes once and touches nothing', async () => {
        mockAuth.user = null;
        const { ui, onFinish } = await renderStep();
        ui.rerender(<ReminderStep planSaved onFinish={onFinish} />);
        await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
        expect(recordPrepromptShown).not.toHaveBeenCalled();
        expect(ensureDefault).not.toHaveBeenCalled();
        expect(onFinish).toHaveBeenCalledTimes(1);
    });

    test('an anonymous session never sets up a reminder or a push token', async () => {
        mockAuth.user = { id: 'anon', is_anonymous: true, created_at: new Date().toISOString() };
        const { onFinish } = await renderStep();
        await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
        expect(ensureDefault).not.toHaveBeenCalled();
        expect(registerPushToken).not.toHaveBeenCalled();
    });
});

describe('logging reminder settings screen', () => {
    let alert: jest.SpyInstance;
    let openSettings: jest.SpyInstance;

    beforeEach(() => {
        alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    });
    afterEach(() => {
        alert.mockRestore();
        openSettings.mockRestore();
    });

    async function renderScreen() {
        const ui = render(<LoggingReminderScreen />);
        await waitFor(() => expect(ui.getByLabelText('Save reminder').props.accessibilityState).toEqual({ disabled: false }));
        return ui;
    }
    const switchOf = (ui: ReturnType<typeof render>) => ui.getByLabelText('Daily logging reminder');
    const pressSave = async (ui: ReturnType<typeof render>) => {
        await act(async () => { fireEvent.press(ui.getByLabelText('Save reminder')); });
    };

    test.each([
        ['full', true],
        ['quiet', true],
        ['none', false],
    ] as const)('nothing stored under %s permission: 20:30, switched on only when it can deliver', async (state, on) => {
        getState.mockResolvedValue(state);
        const ui = await renderScreen();
        expect(switchOf(ui).props.value).toBe(on);
    });

    test('an existing account with nothing stored gets the daily reminder when it saves the default', async () => {
        getState.mockResolvedValue('quiet');
        const ui = await renderScreen();
        await pressSave(ui);
        // One dated reminder per local day (lib/loggingReminder.ts), at 20:30.
        expect(schedule).toHaveBeenCalledWith(expect.objectContaining({
            identifier: expect.stringMatching(/^daily-log:u1:\d{4}-\d{2}-\d{2}$/),
            trigger: { type: 'date', date: expect.any(Date) },
        }));
        const first = (schedule.mock.calls[0][0] as { trigger: { date: Date } }).trigger.date;
        expect([first.getHours(), first.getMinutes()]).toEqual([20, 30]);
        expect(mockBack).toHaveBeenCalled();
    });

    test('a stored reminder shows its own state', async () => {
        load.mockResolvedValue({ enabled: false, hour: 21, minute: 15 });
        getState.mockResolvedValue('full');
        const ui = await renderScreen();
        expect(switchOf(ui).props.value).toBe(false);
    });

    test('Save only saves: under quiet it never asks for more permission', async () => {
        // A "Don't Allow" here would turn quiet into denied and kill the
        // working quiet reminder, so the prompt must never appear.
        load.mockResolvedValue({ enabled: true, hour: 20, minute: 30, source: 'default' });
        getState.mockResolvedValue('quiet');
        requestFull.mockResolvedValue('denied');
        const ui = await renderScreen();

        await pressSave(ui);

        expect(requestFull).not.toHaveBeenCalled();
        expect(schedule).toHaveBeenCalledWith(expect.objectContaining({ identifier: expect.stringMatching(/^daily-log:u1:/) }));
        expect(await jest.requireActual('../lib/loggingReminder').loadLoggingReminder('u1'))
            .toEqual({ enabled: true, hour: 20, minute: 30, source: 'settings' });
        expect(cancelDailyCheckInReminder).toHaveBeenCalled();
        expect(alert).not.toHaveBeenCalled();
        expect(mockBack).toHaveBeenCalled();
    });

    test('a never-asked device that declines the save prompt is shown the way to Settings', async () => {
        getState.mockResolvedValue('none');
        requestFull.mockImplementation(async () => {
            getState.mockResolvedValue('denied');
            return 'denied';
        });
        const ui = await renderScreen();
        fireEvent(switchOf(ui), 'valueChange', true);

        await pressSave(ui);

        expect(requestFull).toHaveBeenCalledTimes(1);
        expect(schedule).not.toHaveBeenCalled();
        expect(alert).toHaveBeenCalledWith('Reminder not saved', 'Allow notifications in your device settings to receive reminders.');
        expect(mockBack).not.toHaveBeenCalled();
        await waitFor(() => expect(ui.getByText('Notifications are off for Stash')).toBeTruthy());
        expect(ui.getByLabelText('Open Settings')).toBeTruthy();
    });

    test('denied: the screen offers only Settings', async () => {
        load.mockResolvedValue({ enabled: true, hour: 20, minute: 30, source: 'default' });
        getState.mockResolvedValue('denied');
        const ui = render(<LoggingReminderScreen />);
        await waitFor(() => expect(ui.getByText('Notifications are off for Stash')).toBeTruthy());

        expect(ui.queryByLabelText('Save reminder')).toBeNull();
        expect(ui.queryByLabelText('Daily logging reminder')).toBeNull();
        fireEvent.press(ui.getByLabelText('Open Settings'));
        expect(openSettings).toHaveBeenCalledTimes(1);
    });

    test('iOS shows the inline spinner and no dead "Change time" link', async () => {
        load.mockResolvedValue({ enabled: true, hour: 21, minute: 15 });
        getState.mockResolvedValue('full');
        const ui = await renderScreen();
        expect(ui.UNSAFE_getAllByType('DateTimePicker' as unknown as React.ComponentType)).toHaveLength(1);
        expect(ui.queryByText(/Change time/)).toBeNull();
    });

    test('after a load error, Save reports itself disabled and does nothing', async () => {
        load.mockRejectedValue(new Error('storage'));
        const ui = render(<LoggingReminderScreen />);
        await waitFor(() => expect(ui.getByText('Could not load your reminder · Try again')).toBeTruthy());

        const button = ui.getByLabelText('Save reminder');
        expect(button.props.accessibilityState).toEqual({ disabled: true });
        await act(async () => { fireEvent.press(button); });
        expect(schedule).not.toHaveBeenCalled();
    });
});

describe('ReminderStep after the onboarding offer started a trial', () => {
    const trial = { days: 7, endsAt: new Date(2026, 9, 5, 12).toISOString() };

    it('says Pro is on and until when, and that we will warn before the trial ends', async () => {
        getState.mockResolvedValue('none');
        ensureDefault.mockResolvedValue('none');
        const { findByText, getByText } = render(<ReminderStep planSaved trial={trial} onFinish={jest.fn()} />);
        await findByText('Pro is on');
        getByText('Free until 5 October');
        getByText('Allow notifications and we’ll also tell you 2 days before your free trial ends.');
        expect(scheduleTrialEndingReminder).not.toHaveBeenCalled();
    });

    it('schedules the trial-ending push once the viewer allows notifications', async () => {
        getState.mockResolvedValue('none');
        ensureDefault.mockResolvedValue('none');
        const onFinish = jest.fn();
        const { findByText } = render(<ReminderStep planSaved trial={trial} onFinish={onFinish} />);
        const allow = await findByText('Allow notifications');
        await act(async () => { fireEvent.press(allow); });
        await waitFor(() => expect(onFinish).toHaveBeenCalled());
        expect(scheduleTrialEndingReminder).toHaveBeenCalledWith({ trialDays: 7 });
    });

    it('schedules it straight away when quiet permission can already deliver', async () => {
        const { findByText } = render(<ReminderStep planSaved trial={trial} onFinish={jest.fn()} />);
        await findByText('We’ll also tell you 2 days before your free trial ends.');
        expect(scheduleTrialEndingReminder).toHaveBeenCalledWith({ trialDays: 7 });
    });

    it('shows no Pro card and schedules nothing without a trial', async () => {
        const { findByText, queryByText } = render(<ReminderStep planSaved onFinish={jest.fn()} />);
        await findByText('Allow notifications');
        expect(queryByText('Pro is on')).toBeNull();
        expect(scheduleTrialEndingReminder).not.toHaveBeenCalled();
    });
});

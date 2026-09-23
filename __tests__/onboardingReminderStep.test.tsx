/**
 * components/onboarding/ReminderStep.tsx — the last sign-up step (PLAN step 7,
 * decision D14).
 *
 * Pins:
 *   - on mount it records the ask, then sets up the quiet default reminder
 *   - quiet (or Android 'none') renders one "Allow notifications" button and a
 *     quiet "Not now"
 *   - full or denied has nothing to offer: it tracks 'skipped' and finishes
 *   - Allow asks for full permission, keeps the reminder, registers the push
 *     token, mirrors the state, then finishes; a decline never registers
 *   - Not now finishes and never prompts
 *   - no user (or an anonymous one) finishes at once, touching nothing
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockAuth: { user: { id: string; is_anonymous?: boolean } | null } = { user: { id: 'u1', is_anonymous: false } };

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('../lib/analytics', () => ({ Analytics: { onboardingReminderStep: jest.fn() } }));
jest.mock('../lib/loggingReminder', () => ({
    DEFAULT_REMINDER: { hour: 20, minute: 30 },
    ensureDefaultLoggingReminder: jest.fn(),
}));
jest.mock('../lib/notificationPermission', () => ({
    canDeliver: (s: string) => s === 'full' || s === 'quiet',
    requestFullPermission: jest.fn(),
    syncNotificationStateToProfile: jest.fn(async () => undefined),
}));
jest.mock('../lib/notificationPrePromptState', () => ({ recordPrepromptShown: jest.fn(async () => undefined) }));
jest.mock('../lib/notificationService', () => ({ registerPushToken: jest.fn(async () => true) }));

import { ReminderStep } from '../components/onboarding/ReminderStep';
import { Analytics } from '../lib/analytics';
import { ensureDefaultLoggingReminder } from '../lib/loggingReminder';
import { requestFullPermission, syncNotificationStateToProfile } from '../lib/notificationPermission';
import { recordPrepromptShown } from '../lib/notificationPrePromptState';
import { registerPushToken } from '../lib/notificationService';

const ensureDefault = ensureDefaultLoggingReminder as jest.Mock;
const requestFull = requestFullPermission as jest.Mock;
const track = Analytics.onboardingReminderStep as jest.Mock;

const H1 = /We’ll remind you at .+ to log today\./;
const QUIET_BODY = 'Allow notifications so the reminder shows on your lock screen. You can change the time in Profile.';
const NONE_BODY = 'Allow notifications so we can remind you.';

beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.user = { id: 'u1', is_anonymous: false };
    ensureDefault.mockResolvedValue('quiet');
    requestFull.mockResolvedValue('full');
});

async function renderStep() {
    const onFinish = jest.fn();
    const ui = render(<ReminderStep onFinish={onFinish} />);
    return { ui, onFinish };
}

test('quiet permission renders the step, after recording the ask and setting up the quiet default', async () => {
    const { ui, onFinish } = await renderStep();
    await waitFor(() => expect(ui.getByText(H1)).toBeTruthy());

    expect(ui.getByText(QUIET_BODY)).toBeTruthy();
    expect(ui.getByLabelText('Allow notifications')).toBeTruthy();
    expect(ui.getByLabelText('Not now')).toBeTruthy();
    expect(recordPrepromptShown).toHaveBeenCalledTimes(1);
    expect(ensureDefault).toHaveBeenCalledWith('u1', { askQuiet: true });
    expect((recordPrepromptShown as jest.Mock).mock.invocationCallOrder[0])
        .toBeLessThan(ensureDefault.mock.invocationCallOrder[0]);
    expect(onFinish).not.toHaveBeenCalled();
    expect(requestFull).not.toHaveBeenCalled();
});

test('nothing renders until the permission state is known', async () => {
    let resolve: (s: string) => void = () => {};
    ensureDefault.mockReturnValue(new Promise(r => { resolve = r; }));
    const { ui } = await renderStep();
    expect(ui.queryByText(H1)).toBeNull();
    expect(ui.queryByLabelText('Allow notifications')).toBeNull();
    await act(async () => { resolve('quiet'); });
    expect(ui.getByText(H1)).toBeTruthy();
});

test('Android (no quiet level) shows the plain ask', async () => {
    ensureDefault.mockResolvedValue('none');
    const { ui } = await renderStep();
    await waitFor(() => expect(ui.getByText(NONE_BODY)).toBeTruthy());
});

test.each(['full', 'denied'] as const)('%s permission has nothing to offer: tracks skipped and finishes', async state => {
    ensureDefault.mockResolvedValue(state);
    const { ui, onFinish } = await renderStep();
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    expect(track).toHaveBeenCalledWith({ action: 'skipped', state });
    expect(ui.queryByLabelText('Allow notifications')).toBeNull();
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
});

test('declining the OS prompt still finishes, without a push token or a second reminder setup', async () => {
    requestFull.mockResolvedValue('denied');
    const { ui, onFinish } = await renderStep();
    await waitFor(() => expect(ui.getByLabelText('Allow notifications')).toBeTruthy());

    await act(async () => { fireEvent.press(ui.getByLabelText('Allow notifications')); });

    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    expect(ensureDefault).toHaveBeenCalledTimes(1);
    expect(registerPushToken).not.toHaveBeenCalled();
    expect(syncNotificationStateToProfile).toHaveBeenCalledWith('u1');
    expect(track).toHaveBeenCalledWith({ action: 'allow', state: 'denied' });
});

test('Not now finishes and keeps the quiet reminder, without prompting', async () => {
    const { ui, onFinish } = await renderStep();
    await waitFor(() => expect(ui.getByLabelText('Not now')).toBeTruthy());

    fireEvent.press(ui.getByLabelText('Not now'));

    expect(onFinish).toHaveBeenCalledTimes(1);
    expect(track).toHaveBeenCalledWith({ action: 'not_now', state: 'quiet' });
    expect(requestFull).not.toHaveBeenCalled();
    expect(registerPushToken).not.toHaveBeenCalled();
});

test('no user finishes once and touches nothing', async () => {
    mockAuth.user = null;
    const { ui, onFinish } = await renderStep();
    ui.rerender(<ReminderStep onFinish={onFinish} />);
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    expect(recordPrepromptShown).not.toHaveBeenCalled();
    expect(ensureDefault).not.toHaveBeenCalled();
    expect(onFinish).toHaveBeenCalledTimes(1);
});

test('an anonymous session never sets up a reminder or a push token', async () => {
    mockAuth.user = { id: 'anon', is_anonymous: true };
    const { onFinish } = await renderStep();
    await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    expect(ensureDefault).not.toHaveBeenCalled();
    expect(registerPushToken).not.toHaveBeenCalled();
});

/**
 * An Off pick on the reminder sheet (catch-up pilot) is a chosen answer, not a permission denial: the sheet's outcome
 * maps to `off`, the done card never says notifications are off for Stash, and it is stored so the question is not asked
 * again - while the reminder screen (which does not read this answer) can still turn the reminder back on.
 */
import React from 'react';
import { render } from '@testing-library/react-native';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: {} }));
const mockSave = jest.fn(async (..._a: unknown[]) => undefined);
jest.mock('../lib/loggingReminder', () => ({
    saveLoggingReminder: (...a: unknown[]) => mockSave(...a),
    enableReminderFromPrompt: jest.fn(async () => true),
}));
jest.mock('../lib/notificationPermission', () => ({
    canDeliver: () => false,
    getNotificationPermissionState: jest.fn(async () => 'none'),
    syncNotificationStateToProfile: jest.fn(async () => undefined),
}));
jest.mock('../lib/notificationPrePromptState', () => ({ recordPrepromptShown: jest.fn(async () => undefined) }));
jest.mock('../lib/notificationService', () => ({ requestPermissionsInteractively: jest.fn(), registerPushToken: jest.fn() }));

import { FirstMoneyActionCard, type FirstMoneyActionCardProps } from '../components/plan/FirstMoneyActionCard';
import { reminderAnswerForOutcome, setFirstUseReminder } from '../lib/plan/firstUseReminder';

const action = { kind: 'scan' as const, count: 2, alreadyCounted: 0, balanceAfter: null, at: '' };
const card = (over: Partial<FirstMoneyActionCardProps>) => render(
    <FirstMoneyActionCard
        mode="done" savedNotice={false} action={action} freeScansLabel={null}
        reminderAsk="ask" reminderAnswered={null} reminderTimeLabel={null}
        onScan={jest.fn()} onManual={jest.fn()} onSeeScanAccess={jest.fn()}
        onSetReminder={jest.fn()} onReminderNotNow={jest.fn()} onOpenSettings={jest.fn()} onDismiss={jest.fn()}
        {...over}
    />,
);

it('Off, with notifications not allowed on the device, is still an Off pick: stored as off, never denied', async () => {
    const { outcome } = await setFirstUseReminder('u1', { hour: 20, minute: 30 }, { cadence: 'off' });
    expect(outcome).toBe('off');
    expect(reminderAnswerForOutcome(outcome)).toBe('off');
    // A refused permission is the only thing that maps to a denial.
    expect(reminderAnswerForOutcome('denied')).toBe('denied');
    expect(mockSave).toHaveBeenCalledWith('u1', expect.objectContaining({ enabled: false }), { prompt: false });
});

it('the done card does not claim notifications are off after an Off pick, and offers no Settings link', () => {
    const ui = card({ reminderAsk: 'none', reminderAnswered: null });
    expect(ui.queryByText(/Notifications are off for Stash/)).toBeNull();
    expect(ui.queryByLabelText('Open Settings')).toBeNull();
});

it('control: a real denial still says so and links to Settings', () => {
    const ui = card({ reminderAsk: 'none', reminderAnswered: 'denied' });
    expect(ui.getByText(/Notifications are off for Stash, so no reminder was set/)).toBeTruthy();
    expect(ui.getByLabelText('Open Settings')).toBeTruthy();
});

it('Home never maps a non-set outcome straight to denied', () => {
    const home = readFileSync(join(__dirname, '..', 'app/(tabs)/index.tsx'), 'utf8');
    expect(home).not.toMatch(/answerReminder\([^)]*'denied'\)/);
    expect(home).toContain('reminderAnswerForOutcome(outcome)');
});

it('Home\'s quiet "Set a reminder" in the catch-up sheet stays away after an Off pick', () => {
    const home = readFileSync(join(__dirname, '..', 'app/(tabs)/index.tsx'), 'utf8');
    expect(home).toMatch(/reminderAllowed=\{[^}]*firstUse\.reminderAnswered === null && !firstUse\.reminderOff\}/);
});

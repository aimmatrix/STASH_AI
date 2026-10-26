/**
 * __tests__/accessAllowanceStart.test.tsx
 *
 * The start notice's closing sentence with the free weekly allowance (DECISIONS D26, app/access/start.tsx):
 *   - switch on and enforcing: "After that, you can still see and export everything and add 5 expenses a week.
 *     Everything else new needs Stash Pro." with the server's number (and the singular for a weekly number of 1);
 *   - anything else (switch off, an older server, enforcement off, no state yet): the original sentence, byte for byte;
 *   - the rest of the notice (timeline, reminder line, one button) is unchanged.
 */
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';

jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ source: 'home_first_visit' }) }));
jest.mock('../lib/navigation', () => ({ dismissModal: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: jest.fn() }));
jest.mock('../lib/haptics', () => ({ hapticSuccess: jest.fn() }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
jest.mock('../lib/loggingReminder', () => ({
    DEFAULT_REMINDER: { hour: 20, minute: 30 },
    loadLoggingReminder: async () => null,
    enableReminderFromPrompt: jest.fn(async () => true),
    reminderWords: () => ({ title: '', body: '' }),
}));
jest.mock('../lib/notificationPermission', () => ({
    getNotificationPermissionState: async () => 'full',
    requestFullPermission: jest.fn(),
    syncNotificationStateToProfile: jest.fn(),
    canDeliver: (s: string) => s === 'full' || s === 'quiet',
}));

const START = Date.parse('2026-10-23T12:00:00Z');
const mockGrant = { id: 'g1', startedAt: START, endsAt: START + 336 * 3_600_000 };
let mockState: unknown = null;
jest.mock('../context/accessValue', () => ({
    useAccess: () => ({
        grant: mockGrant,
        state: mockState,
        prepareOffer: jest.fn(),
        start: jest.fn(),
        syncReminders: jest.fn(),
        noteStartFailed: jest.fn(),
        serverNow: () => Date.now(),
    }),
}));

import StartAccessScreen from '../app/access/start';

const allowance = (over: Record<string, unknown> = {}) => ({
    enabled: true, perWeek: 5, applies: false, usedThisWeek: 0, remaining: 0, resetsAt: Date.parse('2026-11-09T00:00:00Z'), ...over,
});
const OFF_SENTENCE = 'After that, you can still see and export everything. Adding new things needs Stash Pro.';
const ON_SENTENCE = 'After that, you can still see and export everything and add 5 expenses a week. Everything else new needs Stash Pro.';

const shown = async () => {
    render(<StartAccessScreen />);
    await screen.findByTestId('access-start-started');
    await act(async () => {});
};

afterEach(() => setActiveTranslationLanguage('en'));

test('the switch is on and the server enforces: the sentence promises the weekly number', async () => {
    mockState = { enforcementEnabled: true, expiredAllowance: allowance() };
    await shown();
    expect(screen.getByTestId('access-start-allowance').props.children).toBe(ON_SENTENCE);
    expect(screen.queryByText(OFF_SENTENCE)).toBeNull();
    expect(screen.queryByText(/£/)).toBeNull();
});

test('a weekly number of 1 is said in the singular', async () => {
    mockState = { enforcementEnabled: true, expiredAllowance: allowance({ perWeek: 1 }) };
    await shown();
    expect(screen.getByTestId('access-start-allowance').props.children)
        .toBe('After that, you can still see and export everything and add 1 expense a week. Everything else new needs Stash Pro.');
});

test.each([
    ['the switch off', { enforcementEnabled: true, expiredAllowance: allowance({ enabled: false }) }],
    ['an older server (no allowance in the answer)', { enforcementEnabled: true, expiredAllowance: null }],
    ['enforcement off (nothing is restricted, so nothing is promised)', { enforcementEnabled: false, expiredAllowance: allowance() }],
    ['no state yet', null],
])('%s: no allowance sentence, and no generic closing sentence either (the timeline says it)', async (_name, state) => {
    mockState = state;
    await shown();
    expect(screen.queryByText(OFF_SENTENCE)).toBeNull();
    expect(screen.queryByTestId('access-start-allowance')).toBeNull();
    expect(screen.getByText('Pro ends. Nothing is charged. Your records stay.')).toBeTruthy();
});

test('the rest of the notice is untouched: the timeline, the reminder line and the one button', async () => {
    mockState = { enforcementEnabled: true, expiredAllowance: allowance() };
    await shown();
    expect(screen.getByTestId('access-start-timeline')).toBeTruthy();
    expect(screen.getByTestId('access-start-reminder')).toBeTruthy();
    expect(screen.getAllByText("Let's go").length).toBeGreaterThan(0);
});

test('the sentence is translated (German), with the number filled in', async () => {
    setActiveTranslationLanguage('de');
    mockState = { enforcementEnabled: true, expiredAllowance: allowance() };
    await shown();
    expect(screen.getByTestId('access-start-allowance').props.children)
        .toBe('Danach kannst du weiterhin alles sehen und exportieren und 5 Ausgaben pro Woche hinzufügen. Für alles andere Neue brauchst du Stash Pro.');
});

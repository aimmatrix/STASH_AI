/**
 * Pilot wording: with the catch-up pilot on, the legacy 20:30 one-off check-in (accounts with no stored reminder) and the
 * notification pre-prompt describe the catch-up reminder, in every language the other reminder strings cover; with it off
 * the text and the tap payload are exactly what they were.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { act, render, waitFor } from '@testing-library/react-native';

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) },
}));
jest.mock('expo-notifications', () => ({
    setNotificationHandler: jest.fn(),
    getPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true, ios: { status: 2 } })),
    scheduleNotificationAsync: jest.fn(),
    cancelScheduledNotificationAsync: jest.fn(),
    getAllScheduledNotificationsAsync: jest.fn().mockResolvedValue([]),
    SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date', WEEKLY: 'weekly' },
}));
jest.mock('../lib/analytics', () => ({ track: jest.fn(), Analytics: {} }));
jest.mock('../lib/reviewPrompt', () => ({ shouldScheduleRatingPush: jest.fn(async () => false) }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn() }, from: jest.fn() } }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) => (visible ? children : null),
    useScreenOverlaySafeInsets: () => ({ top: 0, bottom: 20, left: 0, right: 0 }),
}));
const mockPilot = { on: false };
jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => mockPilot.on }));
jest.mock('../lib/loggingReminder', () => ({
    DEFAULT_REMINDER: { hour: 20, minute: 30 },
    loadLoggingReminder: jest.fn(async () => null),
    reminderWords: () => ({ title: 'T', body: 'B' }),
}));

import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { NotificationPrePrompt } from '../components/NotificationPrePrompt';
import { setActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { dailyCheckInReminderContent } from '../lib/notificationService';

const OLD_BODY = 'Keeps your safe-to-spend right. We’ll also tell you before a bill or subscription charges.';
const NEW_BODY = 'Helps you add what you spent. We’ll also tell you before a bill or subscription charges.';

beforeEach(() => {
    mockPilot.on = false;
    setActiveTranslationLanguage('en');
});
afterAll(() => setActiveTranslationLanguage('en'));

describe('the 20:30 one-off check-in', () => {
    it('flag off: the balance words and the balance check-in, exactly as before', () => {
        expect(dailyCheckInReminderContent()).toEqual({
            title: 'What’s in your account now?',
            body: 'Update it in 5 seconds.',
            data: { action: 'scan_expenses' },
        });
    });

    it('pilot on: the catch-up words, and a tap that opens the catch-up entry', () => {
        mockPilot.on = true;
        expect(dailyCheckInReminderContent()).toEqual({
            title: 'Anything to add from today?',
            body: 'Catch up on your spending.',
            data: { action: 'catch_up', cadence: 'daily' },
        });
    });

    it.each(SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en'))('pilot on, %s: the words are translated, with no number or currency', (lang) => {
        mockPilot.on = true;
        setActiveTranslationLanguage(lang);
        const content = dailyCheckInReminderContent();
        expect(content.title).not.toBe('Anything to add from today?');
        expect(content.body).not.toBe('Catch up on your spending.');
        expect(`${content.title} ${content.body}`).not.toMatch(/[0-9£$€]/);
    });

    it('the scheduler uses this content', () => {
        const source = readFileSync(join(__dirname, '..', 'lib/notificationService.ts'), 'utf8');
        expect(source).toMatch(/const words = dailyCheckInReminderContent\(\);[\s\S]*?title: words\.title,[\s\S]*?body: words\.body,[\s\S]*?data: words\.data,/);
    });
});

describe('the notification pre-prompt', () => {
    it('flag off: "Keeps your safe-to-spend right…", unchanged', async () => {
        const view = render(<NotificationPrePrompt visible onEnable={jest.fn()} onDismiss={jest.fn()} />);
        expect(view.getByText(OLD_BODY)).toBeTruthy();
        expect(view.queryByText(NEW_BODY)).toBeNull();
        await waitFor(() => expect(view.getByText('Remind me at 8:30 PM')).toBeTruthy());
    });

    it('pilot on: describes the catch-up reminder, and keeps the line about bills', async () => {
        mockPilot.on = true;
        const view = render(<NotificationPrePrompt visible onEnable={jest.fn()} onDismiss={jest.fn()} />);
        expect(view.getByText(NEW_BODY)).toBeTruthy();
        expect(view.queryByText(OLD_BODY)).toBeNull();
        expect(view.queryByText(/safe-to-spend/)).toBeNull();
        await waitFor(() => expect(view.getByText('Remind me at 8:30 PM')).toBeTruthy());
    });

    it.each(SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en'))('pilot on, %s: the new line is translated and the old one is not shown', async (lang) => {
        mockPilot.on = true;
        expect(translateUiString(NEW_BODY, lang)).not.toBe(NEW_BODY);
        setActiveTranslationLanguage(lang);
        const view = render(<NotificationPrePrompt visible onEnable={jest.fn()} onDismiss={jest.fn()} />);
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        expect(view.getByText(translateUiString(NEW_BODY, lang))).toBeTruthy();
        expect(view.queryByText(translateUiString(OLD_BODY, lang))).toBeNull();
    });
});

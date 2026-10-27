/**
 * __tests__/accessExistingAccount.test.tsx
 *
 * The 14-day free Pro for accounts that have been using Stash free (migration 20261028120000,
 * docs/implementation/stash-experience/EXISTING-ACCOUNTS.md):
 *   - access_state's `existing_account` is parsed, and a server that does not say it means "new";
 *   - the start notice words itself for an existing account ("You've been using Stash free…") and says ON THIS SCREEN
 *     that adding new things needs Pro when the days end, while a new account's notice is unchanged;
 *   - the existing-account sources are translated and listed for native review (they state what is free and what is not).
 */
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';

const mockDismiss = jest.fn();
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ source: 'home_first_visit' }) }));
jest.mock('../lib/navigation', () => ({ dismissModal: () => mockDismiss() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../lib/access/accessEvents', () => ({ emitAccessEvent: jest.fn() }));
jest.mock('../lib/haptics', () => ({ hapticSuccess: jest.fn() }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
jest.mock('../lib/loggingReminder', () => ({
    DEFAULT_REMINDER: { hour: 20, minute: 30 },
    loadLoggingReminder: async () => null,
    enableReminderFromPrompt: jest.fn(),
    reminderWords: () => ({ title: '', body: '' }),
}));
jest.mock('../lib/notificationPermission', () => ({
    getNotificationPermissionState: async () => 'none',
    requestFullPermission: jest.fn(),
    syncNotificationStateToProfile: jest.fn(),
    canDeliver: (s: string) => s === 'full' || s === 'quiet',
}));

const START = Date.parse('2026-10-29T12:00:00Z');
const grant = { id: 'g1', startedAt: START, endsAt: START + 336 * 3_600_000 };
let mockExisting = false;
const mockPrepare = jest.fn();
const mockStart = jest.fn();
jest.mock('../context/accessValue', () => ({
    useAccess: () => ({
        grant: null,
        state: { existingAccount: mockExisting },
        prepareOffer: mockPrepare,
        start: mockStart,
        syncReminders: jest.fn(),
        noteStartFailed: jest.fn(),
        serverNow: () => Date.now(),
    }),
}));

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import StartAccessScreen from '../app/access/start';
import { parseAccessState } from '../lib/access/accessPolicy';
import { ACCESS_PILOT_MONEY_STRINGS, ACCESS_PILOT_TRANSLATIONS, ACCESS_PILOT_UI_STRINGS } from '../constants/i18n/accessPilotStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const member = (existing: boolean) => ({ member: true, existingAccount: existing, eligibility: 'member', grant: null, experiment: null });

beforeEach(() => {
    mockPrepare.mockReset();
    mockStart.mockReset();
});

const open = async (existing: boolean) => {
    mockExisting = existing;
    mockPrepare.mockResolvedValue(member(existing));
    mockStart.mockResolvedValue({ ok: true, status: 'started', state: { ...member(existing), grant } });
    render(<StartAccessScreen />);
    await screen.findByTestId('access-start-started');
    await act(async () => {});
};

const SUBTITLE_EXISTING = "You've been using Stash free. Now every Pro feature is yours too. No card, nothing to pay.";
const END_EXISTING = 'Pro ends. Nothing is charged. Your records stay. Adding new things needs Pro.';
const SUBTITLE_NEW = 'Every Pro feature is yours. No card, nothing to pay.';
const END_NEW = 'Pro ends. Nothing is charged. Your records stay.';

describe('access_state.existing_account', () => {
    const raw = (extra: Record<string, unknown>) => ({ server_now: '2026-10-29T12:00:00Z', eligibility: 'eligible', ...extra });

    it('is read as a boolean', () => {
        expect(parseAccessState(raw({ existing_account: true }))?.existingAccount).toBe(true);
        expect(parseAccessState(raw({ existing_account: false }))?.existingAccount).toBe(false);
    });

    it('is false when the server does not say it (an older server) or says something else', () => {
        expect(parseAccessState(raw({}))?.existingAccount).toBe(false);
        expect(parseAccessState(raw({ existing_account: 'true' }))?.existingAccount).toBe(false);
        expect(parseAccessState(raw({ existing_account: 1 }))?.existingAccount).toBe(false);
    });
});

describe('the start notice', () => {
    it('tells an existing account it has been using Stash free, and that adding new things needs Pro when the days end', async () => {
        await open(true);
        expect(screen.getByText('14 days of Stash Pro, free')).toBeTruthy();
        expect(screen.getByText(SUBTITLE_EXISTING)).toBeTruthy();
        expect(screen.getByText(END_EXISTING)).toBeTruthy();
        expect(screen.queryByText(SUBTITLE_NEW)).toBeNull();
        expect(screen.queryByText(END_NEW)).toBeNull();
        // Still calm: one button, no price, no "Not now".
        expect(screen.getByText("Let's go")).toBeTruthy();
        expect(screen.queryByText('Not now')).toBeNull();
        expect(screen.queryByText(/£/)).toBeNull();
    });

    it('is unchanged for a new account', async () => {
        await open(false);
        expect(screen.getByText(SUBTITLE_NEW)).toBeTruthy();
        expect(screen.getByText(END_NEW)).toBeTruthy();
        expect(screen.queryByText(SUBTITLE_EXISTING)).toBeNull();
        expect(screen.queryByText(END_EXISTING)).toBeNull();
    });
});

describe('the existing-account copy is translated and reviewed like the other money promises', () => {
    const SOURCES = [SUBTITLE_EXISTING, END_EXISTING];
    const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');

    it.each(SOURCES)('lists %s for translation and for native review', source => {
        expect(ACCESS_PILOT_UI_STRINGS as readonly string[]).toContain(source);
        expect(ACCESS_PILOT_MONEY_STRINGS as readonly string[]).toContain(source);
    });

    it.each(NON_ENGLISH)('%s has both, different from English', lang => {
        for (const source of SOURCES) {
            const translated = ACCESS_PILOT_TRANSLATIONS[lang]?.[source] ?? '';
            expect(translated.trim().length).toBeGreaterThan(0);
            expect(translated).not.toBe(source);
        }
    });

    it('is rendered by the start screen as literal sources', () => {
        const start = readFileSync(join(__dirname, '..', 'app', 'access', 'start.tsx'), 'utf8');
        for (const source of SOURCES) expect(start.includes(`"${source}"`) || start.includes(`'${source}'`)).toBe(true);
    });
});

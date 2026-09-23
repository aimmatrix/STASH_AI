/**
 * __tests__/remindersOffBanner.test.tsx
 *
 * The "Reminders are off" card is the only way back for someone who denied
 * notifications, so it must show for exactly them: denied permission, a
 * reminder they never switched off, no active 14-day snooze, and the caller
 * not hiding it (pre-prompt up, or the account's quiet first days). "Denied"
 * means only Settings can undo it: Android 13+ reports a never-asked app as
 * denied with canAskAgain true, and that user must not be sent to Settings.
 * The same rule (readNotificationAsk) makes Home's pre-prompt ask that user
 * in the app instead, so a fresh Android install is not left with neither.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, Linking } from 'react-native';

const mockGetState = jest.fn();
const mockLoadReminder = jest.fn();
const mockShown = jest.fn();
const mockTapped = jest.fn();
const mockOsPermissions = jest.fn();

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../lib/analytics', () => ({
    Analytics: {
        remindersOffBannerShown: () => mockShown(),
        remindersOffBannerTapped: (p: unknown) => mockTapped(p),
    },
}));
jest.mock('../lib/notificationPermission', () => ({
    getNotificationPermissionState: () => mockGetState(),
}));
jest.mock('expo-notifications', () => ({
    getPermissionsAsync: () => mockOsPermissions(),
}));
jest.mock('../lib/loggingReminder', () => ({
    loadLoggingReminder: (userId: string) => mockLoadReminder(userId),
}));
jest.mock('@react-navigation/native', () => {
    const { useEffect } = jest.requireActual('react');
    return { useFocusEffect: (cb: () => void) => useEffect(() => cb(), [cb]) };
});

import {
    REMINDERS_OFF_SNOOZE_MS,
    RemindersOffBanner,
    isRemindersOffBannerDue,
    notificationAskOf,
    readNotificationAsk,
    remindersOffHiddenUntilKey,
} from '../components/dashboard/RemindersOffBanner';

const USER = 'user-1';
const TITLE = 'Reminders are off';

let appStateHandler: ((s: string) => void) | null = null;
let openSettings: jest.SpyInstance;

beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
    mockGetState.mockResolvedValue('denied');
    // iOS after "Don't Allow": denied, and the OS will never ask again.
    mockOsPermissions.mockResolvedValue({ status: 'denied', granted: false, canAskAgain: false });
    mockLoadReminder.mockResolvedValue({ enabled: true, hour: 20, minute: 30 });
    appStateHandler = null;
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, handler: (s: string) => void) => {
        appStateHandler = handler;
        return { remove: jest.fn() };
    }) as never);
    openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined as never);
});

afterEach(() => jest.restoreAllMocks());

async function flush() {
    for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); });
}

async function renderBanner(props: { hidden?: boolean; userId?: string } = {}) {
    const screen = render(<RemindersOffBanner userId={props.userId ?? USER} hidden={props.hidden} />);
    await flush();
    return screen;
}

describe('RemindersOffBanner', () => {
    it('shows for a denied user whose reminder is on, and counts one impression', async () => {
        const screen = await renderBanner();
        expect(screen.getByText(TITLE)).toBeTruthy();
        expect(screen.getByText('Turn them on in Settings so Stash can remind you to log.')).toBeTruthy();
        expect(screen.getByText('Open Settings')).toBeTruthy();
        expect(mockShown).toHaveBeenCalledTimes(1);
    });

    it('shows for a denied user with no reminder stored yet', async () => {
        mockLoadReminder.mockResolvedValue(null);
        const screen = await renderBanner();
        expect(screen.getByText(TITLE)).toBeTruthy();
    });

    it.each(['none', 'quiet', 'full'])('stays hidden when permission is %s', async (state) => {
        mockGetState.mockResolvedValue(state);
        const screen = await renderBanner();
        expect(screen.queryByText(TITLE)).toBeNull();
        expect(mockShown).not.toHaveBeenCalled();
    });

    it('stays hidden on Android 13+ for a user who was never asked (denied, canAskAgain true)', async () => {
        mockOsPermissions.mockResolvedValue({ status: 'denied', granted: false, canAskAgain: true });
        const screen = await renderBanner();
        expect(screen.queryByText(TITLE)).toBeNull();
        expect(mockShown).not.toHaveBeenCalled();
    });

    it('counts a denial whose canAskAgain is missing or unreadable as Settings-only', async () => {
        mockOsPermissions.mockResolvedValue({ status: 'denied', granted: false });
        const first = await renderBanner();
        expect(first.getByText(TITLE)).toBeTruthy();
        first.unmount();

        mockOsPermissions.mockRejectedValue(new Error('native module missing'));
        const second = await renderBanner();
        expect(second.getByText(TITLE)).toBeTruthy();
    });

    it('stays hidden when the user switched the reminder off themselves', async () => {
        mockLoadReminder.mockResolvedValue({ enabled: false, hour: 20, minute: 30 });
        const screen = await renderBanner();
        expect(screen.queryByText(TITLE)).toBeNull();
    });

    it('`hidden` wins over every check, and lifting it shows the card once', async () => {
        const screen = render(<RemindersOffBanner userId={USER} hidden />);
        await flush();
        expect(screen.queryByText(TITLE)).toBeNull();
        expect(mockShown).not.toHaveBeenCalled();

        screen.rerender(<RemindersOffBanner userId={USER} hidden={false} />);
        await flush();
        expect(screen.getByText(TITLE)).toBeTruthy();
        expect(mockShown).toHaveBeenCalledTimes(1);
    });

    it('Open Settings opens the system settings and tracks the tap', async () => {
        const screen = await renderBanner();
        fireEvent.press(screen.getByTestId('reminders-off-banner-settings'));
        expect(openSettings).toHaveBeenCalledTimes(1);
        expect(mockTapped).toHaveBeenCalledWith({ action: 'settings' });
    });

    it('Hide for now snoozes it for 14 days, across remounts', async () => {
        const before = Date.now();
        const screen = await renderBanner();
        fireEvent.press(screen.getByTestId('reminders-off-banner-hide'));
        await flush();
        expect(screen.queryByText(TITLE)).toBeNull();
        expect(mockTapped).toHaveBeenCalledWith({ action: 'hide' });

        const until = Number(await AsyncStorage.getItem(remindersOffHiddenUntilKey(USER)));
        expect(until).toBeGreaterThanOrEqual(before + REMINDERS_OFF_SNOOZE_MS);
        expect(until).toBeLessThanOrEqual(Date.now() + REMINDERS_OFF_SNOOZE_MS);

        screen.unmount();
        const again = await renderBanner();
        expect(again.queryByText(TITLE)).toBeNull();
    });

    it('comes back once the snooze has run out', async () => {
        await AsyncStorage.setItem(remindersOffHiddenUntilKey(USER), String(Date.now() - 1000));
        const screen = await renderBanner();
        expect(screen.getByText(TITLE)).toBeTruthy();
    });

    it('the snooze is per account', async () => {
        await AsyncStorage.setItem(remindersOffHiddenUntilKey('someone-else'), String(Date.now() + REMINDERS_OFF_SNOOZE_MS));
        const screen = await renderBanner();
        expect(screen.getByText(TITLE)).toBeTruthy();
    });

    it('re-checks when the app comes back to the foreground (back from Settings)', async () => {
        const screen = await renderBanner();
        expect(screen.getByText(TITLE)).toBeTruthy();

        mockGetState.mockResolvedValue('full');
        await act(async () => { appStateHandler?.('active'); });
        await flush();
        await waitFor(() => expect(screen.queryByText(TITLE)).toBeNull());
    });
});

describe('isRemindersOffBannerDue', () => {
    it('is false for an empty user id and never throws', async () => {
        await expect(isRemindersOffBannerDue('')).resolves.toBe(false);
        mockGetState.mockRejectedValue(new Error('boom'));
        await expect(isRemindersOffBannerDue(USER)).resolves.toBe(false);
    });

    it('treats an unreadable snooze value as no snooze', async () => {
        await AsyncStorage.setItem(remindersOffHiddenUntilKey(USER), 'not-a-number');
        await expect(isRemindersOffBannerDue(USER)).resolves.toBe(true);
    });
});

describe('notificationAskOf / readNotificationAsk (shared with Home\'s pre-prompt)', () => {
    it.each([
        ['none', undefined, 'ask'],
        ['quiet', undefined, 'ask'],
        ['full', undefined, 'on'],
        // Android 13+: never asked, or denied once — the OS can still ask.
        ['denied', true, 'ask'],
        // iOS "Don't Allow", Android "don't ask again" / pre-13 switched off.
        ['denied', false, 'settings'],
        ['denied', undefined, 'settings'],
        ['denied', null, 'settings'],
    ] as const)('%s with canAskAgain %s → %s', (state, canAskAgain, expected) => {
        expect(notificationAskOf(state, canAskAgain)).toBe(expected);
    });

    it("gives the pre-prompt a fresh Android 13+ install ('denied', canAskAgain true)", async () => {
        mockOsPermissions.mockResolvedValue({ status: 'denied', granted: false, canAskAgain: true });
        await expect(readNotificationAsk()).resolves.toBe('ask');
    });

    it('gives the banner an iOS denial', async () => {
        await expect(readNotificationAsk()).resolves.toBe('settings');
    });

    it('reads canAskAgain only for a denial, and never throws', async () => {
        mockGetState.mockResolvedValue('none');
        await expect(readNotificationAsk()).resolves.toBe('ask');
        expect(mockOsPermissions).not.toHaveBeenCalled();

        mockGetState.mockRejectedValue(new Error('boom'));
        await expect(readNotificationAsk()).resolves.toBe('ask');
    });
});

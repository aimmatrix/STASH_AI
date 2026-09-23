/**
 * lib/notificationPermission.ts — one permission vocabulary (none/quiet/full/denied),
 * the quiet (provisional) and full asks, and the best-effort profile mirror.
 */
const mockStorage: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (key: string) => mockStorage[key] ?? null),
        setItem: jest.fn(async (key: string, value: string) => { mockStorage[key] = value; }),
    },
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-notifications', () => ({
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
}));
jest.mock('../lib/analytics', () => ({ setPersonProps: jest.fn() }));
jest.mock('../lib/supabase', () => ({
    supabase: { auth: { getSession: jest.fn() }, from: jest.fn() },
}));

import * as Notifications from 'expo-notifications';
import { setPersonProps } from '../lib/analytics';
import {
    canDeliver,
    getNotificationPermissionState,
    notificationStateCacheKey,
    permissionStateOf,
    requestFullPermission,
    requestQuietPermission,
    syncNotificationStateToProfile,
} from '../lib/notificationPermission';
import { supabase } from '../lib/supabase';

const platform = (require('react-native') as { Platform: { OS: string } }).Platform;
const getPerms = Notifications.getPermissionsAsync as jest.Mock;
const requestPerms = Notifications.requestPermissionsAsync as jest.Mock;
const getSession = supabase.auth.getSession as jest.Mock;
const from = supabase.from as jest.Mock;

let update: jest.Mock;
let eq: jest.Mock;

function session(user: { id: string; is_anonymous?: boolean } | null) {
    getSession.mockResolvedValue({ data: { session: user ? { user } : null }, error: null });
}

beforeEach(() => {
    jest.clearAllMocks();
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    platform.OS = 'ios';
    getPerms.mockResolvedValue({ status: 'undetermined', granted: false, ios: { status: 0 } });
    requestPerms.mockResolvedValue({ status: 'undetermined', granted: false, ios: { status: 0 } });
    eq = jest.fn(async () => ({ error: null }));
    update = jest.fn(() => ({ eq }));
    from.mockReturnValue({ update });
    session({ id: 'u1', is_anonymous: false });
});

describe('permissionStateOf', () => {
    it.each([
        [undefined, 'none'],
        [null, 'none'],
        [{}, 'none'],
        [{ status: 'granted' }, 'full'],
        [{ granted: true }, 'full'],
        [{ granted: true, status: 'undetermined', ios: { status: 3 } }, 'full'],
        [{ granted: false, status: 'undetermined', ios: { status: 3 } }, 'quiet'],
        [{ granted: false, status: 'undetermined', ios: { status: 4 } }, 'quiet'],
        [{ granted: false, status: 'undetermined', ios: { status: 0 } }, 'none'],
        [{ granted: false, status: 'undetermined', ios: null }, 'none'],
        [{ granted: false, status: 'denied', ios: { status: 1 } }, 'denied'],
        [{ status: 'denied' }, 'denied'],
        [{ status: 'denied', canAskAgain: false }, 'denied'],
        // Android 13+: never asked (or refused once) is 'denied' + canAskAgain,
        // and the OS dialog can still appear.
        [{ status: 'denied', granted: false, canAskAgain: true }, 'none'],
        [{ status: 'undetermined' }, 'none'],
    ])('%j → %s', (input, expected) => {
        expect(permissionStateOf(input as never)).toBe(expected);
    });

    it('only full and quiet can deliver', () => {
        expect(canDeliver('full')).toBe(true);
        expect(canDeliver('quiet')).toBe(true);
        expect(canDeliver('none')).toBe(false);
        expect(canDeliver('denied')).toBe(false);
    });
});

describe('getNotificationPermissionState', () => {
    it('maps the OS answer', async () => {
        getPerms.mockResolvedValueOnce({ status: 'granted', granted: true });
        await expect(getNotificationPermissionState()).resolves.toBe('full');
    });

    it('is none on web without touching the module', async () => {
        platform.OS = 'web';
        await expect(getNotificationPermissionState()).resolves.toBe('none');
        expect(getPerms).not.toHaveBeenCalled();
    });

    it('is none on error', async () => {
        getPerms.mockRejectedValueOnce(new Error('native module missing'));
        await expect(getNotificationPermissionState()).resolves.toBe('none');
    });
});

describe('requestQuietPermission', () => {
    it('asks for provisional on iOS when nothing has been asked', async () => {
        requestPerms.mockResolvedValueOnce({ status: 'undetermined', granted: false, ios: { status: 3 } });
        await expect(requestQuietPermission()).resolves.toBe('quiet');
        expect(requestPerms).toHaveBeenCalledWith({
            ios: { allowAlert: true, allowBadge: true, allowSound: true, allowProvisional: true },
        });
    });

    it('never prompts on Android', async () => {
        platform.OS = 'android';
        await expect(requestQuietPermission()).resolves.toBe('none');
        expect(requestPerms).not.toHaveBeenCalled();
    });

    it.each([
        [{ status: 'granted', granted: true }, 'full'],
        [{ status: 'denied', granted: false, ios: { status: 1 } }, 'denied'],
        [{ status: 'undetermined', granted: false, ios: { status: 3 } }, 'quiet'],
    ])('is a no-op when the state is not none (%j)', async (perms, expected) => {
        getPerms.mockResolvedValue(perms);
        await expect(requestQuietPermission()).resolves.toBe(expected);
        expect(requestPerms).not.toHaveBeenCalled();
    });

    it('never throws when the request fails', async () => {
        requestPerms.mockRejectedValueOnce(new Error('boom'));
        await expect(requestQuietPermission()).resolves.toBe('none');
    });
});

describe('requestFullPermission', () => {
    it('upgrades quiet to full on iOS without the provisional flag', async () => {
        getPerms.mockResolvedValue({ status: 'undetermined', granted: false, ios: { status: 3 } });
        requestPerms.mockResolvedValueOnce({ status: 'granted', granted: true, ios: { status: 2 } });
        await expect(requestFullPermission()).resolves.toBe('full');
        expect(requestPerms).toHaveBeenCalledWith({ ios: { allowAlert: true, allowBadge: true, allowSound: true } });
    });

    it('asks with no options on Android', async () => {
        platform.OS = 'android';
        getPerms.mockResolvedValue({ status: 'undetermined', granted: false });
        requestPerms.mockResolvedValueOnce({ status: 'denied', granted: false });
        await expect(requestFullPermission()).resolves.toBe('denied');
        expect(requestPerms).toHaveBeenCalledWith();
    });

    it('shows the Android 13 dialog for a never-asked app (denied + canAskAgain)', async () => {
        platform.OS = 'android';
        getPerms.mockResolvedValue({ status: 'denied', granted: false, canAskAgain: true });
        requestPerms.mockResolvedValueOnce({ status: 'granted', granted: true, canAskAgain: true });
        await expect(getNotificationPermissionState()).resolves.toBe('none');
        await expect(requestFullPermission()).resolves.toBe('full');
        expect(requestPerms).toHaveBeenCalledWith();
    });

    it.each([
        [{ status: 'granted', granted: true }, 'full'],
        [{ status: 'denied', granted: false }, 'denied'],
        [{ status: 'denied', granted: false, canAskAgain: false }, 'denied'],
    ])('does not prompt when already decided (%j)', async (perms, expected) => {
        getPerms.mockResolvedValue(perms);
        await expect(requestFullPermission()).resolves.toBe(expected);
        expect(requestPerms).not.toHaveBeenCalled();
    });

    it('never throws when the request fails', async () => {
        requestPerms.mockRejectedValueOnce(new Error('boom'));
        await expect(requestFullPermission()).resolves.toBe('none');
    });
});

describe('syncNotificationStateToProfile', () => {
    it('writes the state with update().eq(id), caches it and stamps the person property', async () => {
        getPerms.mockResolvedValue({ status: 'undetermined', granted: false, ios: { status: 3 } });
        await syncNotificationStateToProfile('u1', { reminderMinutes: 1230 });
        expect(from).toHaveBeenCalledWith('profiles');
        expect(update).toHaveBeenCalledWith({
            notification_state: 'quiet',
            notification_state_at: expect.any(String),
            logging_reminder_minutes: 1230,
        });
        expect(eq).toHaveBeenCalledWith('id', 'u1');
        expect(JSON.parse(mockStorage[notificationStateCacheKey('u1')])).toEqual({ state: 'quiet', reminderMinutes: 1230 });
        expect(setPersonProps).toHaveBeenCalledWith({ notification_state: 'quiet' });
    });

    it('leaves logging_reminder_minutes out when no minutes are given', async () => {
        await syncNotificationStateToProfile('u1');
        const payload = update.mock.calls[0][0];
        expect(payload).not.toHaveProperty('logging_reminder_minutes');
        expect(payload.notification_state).toBe('none');
    });

    it('passes a null reminder (reminder off) through', async () => {
        await syncNotificationStateToProfile('u1', { reminderMinutes: null });
        expect(update.mock.calls[0][0].logging_reminder_minutes).toBeNull();
    });

    it.each([
        ['no session', null],
        ['an anonymous session', { id: 'u1', is_anonymous: true }],
        ['a different user', { id: 'someone-else', is_anonymous: false }],
    ])('skips %s', async (_label, user) => {
        session(user);
        await syncNotificationStateToProfile('u1');
        expect(from).not.toHaveBeenCalled();
        expect(setPersonProps).not.toHaveBeenCalled();
    });

    it('skips unchanged values', async () => {
        mockStorage[notificationStateCacheKey('u1')] = JSON.stringify({ state: 'none', reminderMinutes: 1230 });
        await syncNotificationStateToProfile('u1');
        await syncNotificationStateToProfile('u1', { reminderMinutes: 1230 });
        expect(from).not.toHaveBeenCalled();
    });

    it('writes when only the minutes changed', async () => {
        mockStorage[notificationStateCacheKey('u1')] = JSON.stringify({ state: 'none', reminderMinutes: 1230 });
        await syncNotificationStateToProfile('u1', { reminderMinutes: 1260 });
        expect(update).toHaveBeenCalledTimes(1);
        expect(JSON.parse(mockStorage[notificationStateCacheKey('u1')])).toEqual({ state: 'none', reminderMinutes: 1260 });
    });

    it('keeps the cached minutes when a state-only sync writes', async () => {
        mockStorage[notificationStateCacheKey('u1')] = JSON.stringify({ state: 'none', reminderMinutes: 1230 });
        getPerms.mockResolvedValue({ status: 'granted', granted: true });
        await syncNotificationStateToProfile('u1');
        expect(update.mock.calls[0][0]).not.toHaveProperty('logging_reminder_minutes');
        expect(JSON.parse(mockStorage[notificationStateCacheKey('u1')])).toEqual({ state: 'full', reminderMinutes: 1230 });
    });

    it('swallows an update error without writing the cache (column missing before the migration)', async () => {
        eq.mockResolvedValueOnce({ error: { code: '42703', message: 'column "notification_state" does not exist' } });
        await expect(syncNotificationStateToProfile('u1')).resolves.toBeUndefined();
        expect(mockStorage[notificationStateCacheKey('u1')]).toBeUndefined();
        expect(setPersonProps).not.toHaveBeenCalled();
    });

    it('swallows a thrown error', async () => {
        eq.mockRejectedValueOnce(new Error('offline'));
        await expect(syncNotificationStateToProfile('u1')).resolves.toBeUndefined();
        expect(mockStorage[notificationStateCacheKey('u1')]).toBeUndefined();
    });

    it('swallows a getSession failure', async () => {
        getSession.mockRejectedValueOnce(new Error('offline'));
        await expect(syncNotificationStateToProfile('u1')).resolves.toBeUndefined();
        expect(from).not.toHaveBeenCalled();
    });
});

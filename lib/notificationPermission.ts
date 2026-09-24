/**
 * One vocabulary for notification permission across the app:
 *
 *   none   → never asked, or the OS dialog can still appear (or unknown /
 *            unsupported / web)
 *   quiet  → iOS provisional or ephemeral: delivered silently to Notification
 *            Centre, no pop-up was ever shown
 *   full   → granted
 *   denied → the user said no (only Settings can undo it)
 *
 * Android 13+ reports an app that has never asked for POST_NOTIFICATIONS (or
 * was refused once) as status 'denied' with canAskAgain true. The OS dialog
 * is still available there, so that is 'none', not 'denied': every caller
 * that asks on 'none' (the sign-up reminder step, the reminder editor, the
 * bill and subscription reminders) shows it. iOS reports canAskAgain false
 * for every real denial.
 *
 * `full` and `quiet` can both deliver a scheduled reminder.
 *
 * Must NOT import lib/notificationService.ts: the service consumes this module
 * and the reverse import would create a cycle.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { setPersonProps } from './analytics';
import { supabase } from './supabase';

export type NotificationPermissionState = 'none' | 'quiet' | 'full' | 'denied';
export const NOTIFICATION_PERMISSION_STATES = ['none', 'quiet', 'full', 'denied'] as const;

/** iOS UNAuthorizationStatus values as expo-notifications reports them (ios.status). */
const IOS_STATUS_PROVISIONAL = 3;
const IOS_STATUS_EPHEMERAL = 4;

type PermissionLike = {
    status?: string;
    granted?: boolean;
    canAskAgain?: boolean | null;
    ios?: { status?: number | null } | null;
} | null | undefined;

/**
 * Pure mapping from an expo-notifications permission response.
 * iOS reports provisional as status 'undetermined' + granted false, so the
 * ios.status number is what tells quiet apart from never-asked.
 */
export function permissionStateOf(p: PermissionLike): NotificationPermissionState {
    if (!p) return 'none';
    if (p.granted === true || p.status === 'granted') return 'full';
    const iosStatus = p.ios?.status;
    if (iosStatus === IOS_STATUS_PROVISIONAL || iosStatus === IOS_STATUS_EPHEMERAL) return 'quiet';
    if (p.status === 'denied') return p.canAskAgain === true ? 'none' : 'denied';
    return 'none';
}

export function canDeliver(s: NotificationPermissionState): boolean {
    return s === 'full' || s === 'quiet';
}

function supported(): boolean {
    return Platform.OS !== 'web'
        && typeof Notifications?.getPermissionsAsync === 'function'
        && typeof Notifications?.requestPermissionsAsync === 'function';
}

/** Current state, without prompting. 'none' on web, unsupported or any error. Never throws. */
export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
    if (!supported()) return 'none';
    try {
        return permissionStateOf(await Notifications.getPermissionsAsync());
    } catch {
        return 'none';
    }
}

/**
 * iOS only, and only when nothing has been asked yet: request provisional
 * authorisation, which shows no pop-up and delivers quietly. Any other
 * platform or state returns the current state and never prompts. Never throws.
 */
export async function requestQuietPermission(): Promise<NotificationPermissionState> {
    const current = await getNotificationPermissionState();
    if (Platform.OS !== 'ios' || current !== 'none' || !supported()) return current;
    try {
        return permissionStateOf(await Notifications.requestPermissionsAsync({
            ios: { allowAlert: true, allowBadge: true, allowSound: true, allowProvisional: true },
        }));
    } catch {
        return current;
    }
}

/**
 * The real OS ask. Only when the state is 'none' or 'quiet' (iOS lets an app
 * holding provisional permission ask once for full). 'full' and 'denied'
 * return as they are without prompting. Never throws.
 */
export async function requestFullPermission(): Promise<NotificationPermissionState> {
    const current = await getNotificationPermissionState();
    if (!supported() || (current !== 'none' && current !== 'quiet')) return current;
    try {
        const res = Platform.OS === 'ios'
            ? await Notifications.requestPermissionsAsync({
                ios: { allowAlert: true, allowBadge: true, allowSound: true },
            })
            : await Notifications.requestPermissionsAsync();
        return permissionStateOf(res);
    } catch {
        return current;
    }
}

export function notificationStateCacheKey(userId: string): string {
    return `notif-state:v1:${userId}`;
}

interface CachedNotificationState {
    state: NotificationPermissionState;
    reminderMinutes?: number | null;
}

async function readCache(userId: string): Promise<CachedNotificationState | null> {
    try {
        const raw = await AsyncStorage.getItem(notificationStateCacheKey(userId));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !(NOTIFICATION_PERMISSION_STATES as readonly string[]).includes(parsed.state)) return null;
        return parsed as CachedNotificationState;
    } catch {
        return null;
    }
}

/**
 * Best-effort mirror of the permission state (and optionally the reminder
 * time, in minutes after midnight) onto profiles, so the server can tell who
 * can receive a push. No-op unless the current session is this same, real
 * (non-anonymous) user. Skips when the per-user cache already holds the same
 * values. Swallows every error — including the columns not existing before
 * migration 20260923100100 — and only writes the cache after a clean update.
 * Never throws.
 */
export async function syncNotificationStateToProfile(
    userId: string,
    opts?: { reminderMinutes?: number | null },
): Promise<void> {
    try {
        if (!userId) return;
        const { data } = await supabase.auth.getSession();
        const sessionUser = data?.session?.user;
        if (!sessionUser || sessionUser.id !== userId || sessionUser.is_anonymous) return;

        const state = await getNotificationPermissionState();
        const minutes = opts?.reminderMinutes;
        const cached = await readCache(userId);
        if (cached && cached.state === state && (minutes === undefined || cached.reminderMinutes === minutes)) {
            return;
        }

        const { error } = await supabase
            .from('profiles')
            .update({
                notification_state: state,
                notification_state_at: new Date().toISOString(),
                ...(minutes !== undefined ? { logging_reminder_minutes: minutes } : {}),
            })
            .eq('id', userId);
        if (error) return;

        const next: CachedNotificationState = { state };
        const keptMinutes = minutes !== undefined ? minutes : cached?.reminderMinutes;
        if (keptMinutes !== undefined) next.reminderMinutes = keptMinutes;
        try {
            await AsyncStorage.setItem(notificationStateCacheKey(userId), JSON.stringify(next));
        } catch {
            // cache is an optimisation only
        }
        setPersonProps({ notification_state: state });
    } catch {
        // best-effort: never surface a sync failure
    }
}

/**
 * Custom Stash sounds for local reminders (2.3.3+).
 *
 * The .wav files ship inside the binary (app.json, expo-notifications
 * `sounds`), so an OTA served to an older binary must keep the system sound:
 * iOS would fall back on its own, but an Android channel pointing at a
 * missing raw resource is not something to bet on. Hence the native-version
 * gate rather than a check of the JS bundle.
 *
 * Android plays the sound of the notification's CHANNEL, and a channel's
 * sound is frozen once created. Each sound therefore has its own channel id;
 * to change a sound later, ship it under a NEW channel id.
 *
 * Must stay import-light (no lib/appUpdate, which pulls in expo-localization):
 * lib/loggingReminder.ts and lib/notificationService.ts both use this, and
 * their tests mock only expo-notifications.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

export type ReminderSound = 'logExpense' | 'subscriptionDue';

const FILES: Record<ReminderSound, string> = {
    logExpense: 'stash_log_expense.wav',
    subscriptionDue: 'stash_subscription_due.wav',
};

const CHANNELS: Record<ReminderSound, { id: string; name: string }> = {
    logExpense: { id: 'stash-log-expense-v1', name: 'Expense reminders' },
    subscriptionDue: { id: 'stash-subscription-due-v1', name: 'Subscription reminders' },
};

/** First binary that bundles the sound files. */
export const FIRST_VERSION_WITH_SOUNDS = '2.3.3';

function nativeVersion(): string | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Application = require('expo-application') as { nativeApplicationVersion?: string | null };
        return Application.nativeApplicationVersion?.trim() || null;
    } catch {
        return null;
    }
}

/** True when this binary carries the sound files. Unknown or unparseable version = no. */
export function customSoundsAvailable(version: string | null = nativeVersion()): boolean {
    if (Platform.OS === 'web' || !version) return false;
    const have = version.split('.').map(Number);
    const need = FIRST_VERSION_WITH_SOUNDS.split('.').map(Number);
    if (have.some((n) => !Number.isInteger(n) || n < 0)) return false;
    for (let i = 0; i < need.length; i++) {
        const h = have[i] ?? 0;
        if (h !== need[i]) return h > need[i];
    }
    return true;
}

let channelsReady: Promise<boolean> | null = null;

/** Creates the Android channels once per launch. False when that failed. */
function ensureChannels(): Promise<boolean> {
    if (Platform.OS !== 'android') return Promise.resolve(true);
    channelsReady ??= Promise.all(
        (Object.keys(CHANNELS) as ReminderSound[]).map((kind) =>
            Notifications.setNotificationChannelAsync(CHANNELS[kind].id, {
                name: CHANNELS[kind].name,
                importance: Notifications.AndroidImportance.DEFAULT,
                sound: FILES[kind],
            }),
        ),
    ).then(() => true, () => {
        channelsReady = null;
        return false;
    });
    return channelsReady;
}

/**
 * What a reminder passes to scheduleNotificationAsync: `sound` goes in the
 * content, `channelId` (Android only) in the trigger. Falls back to the
 * system sound on older binaries or when the channel could not be made.
 */
export async function reminderSound(kind: ReminderSound): Promise<{ sound: string; channelId?: string }> {
    if (!customSoundsAvailable() || !(await ensureChannels())) return { sound: 'default' };
    return Platform.OS === 'android'
        ? { sound: FILES[kind], channelId: CHANNELS[kind].id }
        : { sound: FILES[kind] };
}

/**
 * Whether a scheduled notification's sound, as the OS reports it back, is the
 * kind `expected` (a reminderSound() result) would schedule. expo-notifications
 * never returns a custom file name: both platforms report 'default' or a
 * placeholder ('custom' on Android, 'custom'/'unknown' on iOS), so only
 * system-vs-custom can be compared. Anything not a string is not a mismatch.
 */
export function scheduledSoundMatches(reported: unknown, expected: string): boolean {
    if (typeof reported !== 'string') return true;
    return (reported === 'default') === (expected === 'default');
}

/**
 * Notification pre-prompt snooze state (push-notif-batch U3a), shared by Home
 * and the reminder surfaces. Moved verbatim out of app/(tabs)/index.tsx so
 * several screens can agree on one budget of asks.
 *
 * Replaces the old permanent 'notif_preprompt_seen'='1' latch, which meant
 * most users who dismissed the one-time pre-prompt never saw the OS
 * permission prompt again for the lifetime of the install. Up to
 * PREPROMPT_MAX_COUNT shows total, each ≥PREPROMPT_SNOOZE_MS apart, as long
 * as OS permission status stays 'undetermined'.
 *
 * AsyncStorage only: no posthog or native imports, so it is jest-safe.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const PREPROMPT_STATE_KEY = 'notif_preprompt_state';
export const PREPROMPT_LEGACY_KEY = 'notif_preprompt_seen';
export const PREPROMPT_MAX_COUNT = 3;
export const PREPROMPT_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

export interface PrepromptState { count: number; last: number }

/**
 * Reads the current snooze state. Migrates the legacy permanent latch: if the
 * old key is '1' and the new key has never been written, treat that as one
 * prior show at time 0 — i.e. eligible to re-show immediately (count=1 < max,
 * and `last`=0 is always further than the snooze window in the past) — so
 * users stuck behind the old permanent latch get their remaining chances
 * instead of staying silenced forever.
 */
export async function getPrepromptState(): Promise<PrepromptState> {
    try {
        const raw = await AsyncStorage.getItem(PREPROMPT_STATE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (typeof parsed?.count === 'number' && typeof parsed?.last === 'number') {
                return { count: parsed.count, last: parsed.last };
            }
        }
        const legacy = await AsyncStorage.getItem(PREPROMPT_LEGACY_KEY);
        if (legacy === '1') return { count: 1, last: 0 };
    } catch {
        // fall through to default
    }
    return { count: 0, last: 0 };
}

/**
 * Records that the pre-prompt was just shown (called from BOTH the Enable and
 * Dismiss handlers — not just Enable). If only one handler wrote the new key,
 * a user who always dismisses would never get a new-format record, so the
 * legacy-migration branch above would keep re-triggering "eligible now" every
 * session forever instead of respecting the snooze window.
 */
export async function recordPrepromptShown(now: number = Date.now()): Promise<void> {
    try {
        const state = await getPrepromptState();
        const next: PrepromptState = { count: state.count + 1, last: now };
        await AsyncStorage.setItem(PREPROMPT_STATE_KEY, JSON.stringify(next));
    } catch {
        // best-effort — never block dismiss/enable on storage failure
    }
}

/** True while shows remain and the last one is at least the snooze window ago (or never happened). */
export function isPrepromptDue(s: PrepromptState, now: number = Date.now()): boolean {
    return s.count < PREPROMPT_MAX_COUNT && (s.last === 0 || now - s.last >= PREPROMPT_SNOOZE_MS);
}

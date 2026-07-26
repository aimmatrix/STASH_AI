// lib/notifPreprompt.ts
//
// Snooze state for the notification pre-prompt (push-notif-batch U3a).
//
// Replaces the original permanent `notif_preprompt_seen`='1' latch, which was
// set on the first dismiss and never re-read: most users who dismissed the
// one-time pre-prompt never saw the OS permission prompt again for the lifetime
// of the install, even though the profile toggles made them believe
// notifications were on. Verified in prod at the time: 10 of 19 recently-active
// users had no push token at all.
//
// The replacement is a SNOOZE — up to PREPROMPT_MAX_COUNT shows total, each at
// least PREPROMPT_SNOOZE_MS apart, and only while OS permission status is still
// 'undetermined' (that last check is the caller's, since it needs the native
// module).
//
// Extracted from app/(tabs)/index.tsx so the eligibility rule is unit-testable:
// it silenced a large share of installs once already, and it is the kind of
// date-plus-counter logic that is easy to get subtly wrong and impossible to
// notice in QA (the failure mode is a prompt that never appears).

import AsyncStorage from '@react-native-async-storage/async-storage';

/** Storage keys — MUST keep these exact strings or existing installs reset. */
const PREPROMPT_STATE_KEY = 'notif_preprompt_state';
const PREPROMPT_LEGACY_KEY = 'notif_preprompt_seen';

/** Total number of times the pre-prompt may ever be shown. */
export const PREPROMPT_MAX_COUNT = 3;
/** Minimum gap between two shows. */
export const PREPROMPT_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

export interface PrepromptState {
    /** How many times the pre-prompt has been shown. */
    count: number;
    /** Epoch ms of the most recent show; 0 means "never / unknown". */
    last: number;
}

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
export async function recordPrepromptShown(): Promise<void> {
    try {
        const state = await getPrepromptState();
        const next: PrepromptState = { count: state.count + 1, last: Date.now() };
        await AsyncStorage.setItem(PREPROMPT_STATE_KEY, JSON.stringify(next));
    } catch {
        // best-effort — never block dismiss/enable on storage failure
    }
}

/**
 * Pure eligibility rule: may the pre-prompt be shown at `now`?
 *
 * `last === 0` deliberately bypasses the snooze window rather than comparing
 * against the epoch — it is the "never shown / migrated from the legacy latch"
 * sentinel, and those users are due immediately.
 *
 * Does NOT consider OS permission status; the caller checks that separately
 * because it needs the native module.
 */
export function isPrepromptDue(state: PrepromptState, now: number): boolean {
    if (state.count >= PREPROMPT_MAX_COUNT) return false;
    if (state.last !== 0 && now - state.last < PREPROMPT_SNOOZE_MS) return false;
    return true;
}

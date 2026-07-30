// lib/goalNudgeStore.ts
//
// "When did we last PROMPT the user about this goal?" — the persistence half of
// the priority-driven nudge cadence. The cadence rules themselves are pure and
// live in lib/goalPriority.ts (`goalNudgeIntervalDays` / `shouldNudgeGoal`):
//
//   HIGH   → at most weekly
//   MEDIUM → at most monthly
//   LOW    → never (celebrations still fire; only the asking is off)
//
// Device-local on purpose. A nudge is a UI interruption, not account state, and
// failing open on a read (treat as "never nudged") at worst shows one card the
// user then dismisses — which persists.

import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_PREFIX = '@stashai:goal_nudge_v1';

function keyFor(userId: string, goalId: string): string {
    return `${KEY_PREFIX}:${userId}:${goalId}`;
}

/** ISO timestamp of the last prompt for this goal, or null if never. */
export async function getLastGoalNudgeAt(
    userId: string,
    goalId: string,
): Promise<string | null> {
    if (!userId || !goalId) return null;
    try {
        return await AsyncStorage.getItem(keyFor(userId, goalId));
    } catch {
        return null; // fail open — see header note
    }
}

/** Stamp "we prompted about this goal just now". Best-effort. */
export async function markGoalNudged(
    userId: string,
    goalId: string,
    at: Date = new Date(),
): Promise<void> {
    if (!userId || !goalId) return;
    try {
        await AsyncStorage.setItem(keyFor(userId, goalId), at.toISOString());
    } catch {
        // best-effort; worst case the nudge appears once more
    }
}

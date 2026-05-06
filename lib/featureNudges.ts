import AsyncStorage from '@react-native-async-storage/async-storage';
import { track } from './analytics';

export const NUDGE_KEYS = {
    importSubsToFindThem: 'importSubsToFindThem',
    siriQuickExpense: 'siriQuickExpense',
    shareGoalsWithFriends: 'shareGoalsWithFriends',
} as const;

export type NudgeKey = typeof NUDGE_KEYS[keyof typeof NUDGE_KEYS];

const ALL_NUDGE_KEYS: NudgeKey[] = Object.values(NUDGE_KEYS);

function storageKey(userId: string, key: NudgeKey): string {
    return `@stashai:nudge_seen:${userId}:${key}`;
}

export async function hasSeenNudge(userId: string, key: NudgeKey): Promise<boolean> {
    if (!userId) return true;
    try {
        const v = await AsyncStorage.getItem(storageKey(userId, key));
        return v === '1';
    } catch {
        return true;
    }
}

export async function markNudgeSeen(
    userId: string,
    key: NudgeKey,
    reason: 'dismissed' | 'acted',
): Promise<void> {
    if (!userId) return;
    try {
        await AsyncStorage.setItem(storageKey(userId, key), '1');
    } catch {
        return;
    }
    try {
        track(reason === 'acted' ? 'feature_nudge_acted' : 'feature_nudge_dismissed', { key });
    } catch {
        // analytics never crashes the app
    }
}

export function trackNudgeShown(key: NudgeKey, surface: string): void {
    try {
        track('feature_nudge_shown', { key, surface });
    } catch {
        // analytics never crashes the app
    }
}

export async function resetAllNudges(userId: string): Promise<void> {
    if (!userId) return;
    try {
        await Promise.all(
            ALL_NUDGE_KEYS.map((k) => AsyncStorage.removeItem(storageKey(userId, k))),
        );
    } catch {
        // best effort
    }
}

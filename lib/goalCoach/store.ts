// lib/goalCoach/store.ts
//
// Device-local coach state, namespaced by ACCOUNT so switching accounts never
// shows the previous user's checkpoint or cached Atlas note. Everything here is
// a convenience: losing it at worst re-celebrates nothing (the high-water mark
// only suppresses repeats) or re-fetches one note. The plan itself lives in the
// database (lib/goalPlans.ts), never here.

import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = '@stashai:goal_coach_v1';

const key = (userId: string, goalId: string, field: string) => `${PREFIX}:${userId}:${goalId}:${field}`;

/** Highest checkpoint already celebrated for this goal (goal currency). */
export async function getCelebratedCheckpoint(userId: string, goalId: string): Promise<number | null> {
    if (!userId || !goalId) return null;
    try {
        const raw = await AsyncStorage.getItem(key(userId, goalId, 'checkpoint'));
        const n = raw == null ? NaN : Number(raw);
        return Number.isFinite(n) ? n : null;
    } catch {
        return null;
    }
}

export async function markCheckpointCelebrated(userId: string, goalId: string, amount: number): Promise<void> {
    if (!userId || !goalId || !(amount > 0)) return;
    try {
        const current = await getCelebratedCheckpoint(userId, goalId);
        if (current != null && current >= amount) return;
        await AsyncStorage.setItem(key(userId, goalId, 'checkpoint'), String(amount));
    } catch {
        // best-effort
    }
}

export interface CachedCoachNote {
    /** Hash of the material facts + plan revision the note was written for. */
    factsKey: string;
    note: string;
    at: string;
}

export async function getCachedCoachNote(userId: string, goalId: string): Promise<CachedCoachNote | null> {
    if (!userId || !goalId) return null;
    try {
        const raw = await AsyncStorage.getItem(key(userId, goalId, 'note'));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as CachedCoachNote;
        return typeof parsed?.factsKey === 'string' && typeof parsed?.note === 'string' ? parsed : null;
    } catch {
        return null;
    }
}

export async function setCachedCoachNote(userId: string, goalId: string, value: CachedCoachNote): Promise<void> {
    if (!userId || !goalId) return;
    try {
        await AsyncStorage.setItem(key(userId, goalId, 'note'), JSON.stringify(value));
    } catch {
        // best-effort
    }
}

// Session-only (in memory): which goals already reported an eligible exposure,
// so analytics counts one per goal per app session, not one per render.
const shownThisSession = new Set<string>();

export function claimCoachExposure(userId: string, goalId: string): boolean {
    const k = `${userId}:${goalId}`;
    if (shownThisSession.has(k)) return false;
    shownThisSession.add(k);
    return true;
}

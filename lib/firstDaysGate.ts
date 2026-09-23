/**
 * "First days" and "active days": the two clocks that keep a new user's first
 * sessions quiet (no tours, roasts, review or survey asks).
 *
 *   First days  → now − auth user.created_at < 72h. A missing or unparseable
 *                 created_at is NOT first days (fail open to today's app).
 *   Active day  → a distinct local YYYY-MM-DD on which a signed-in user opened
 *                 the app, stored per install (newest 30).
 *
 * AsyncStorage only: no posthog or native imports, so it is jest-safe (same
 * reason as lib/activationFlag.ts).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const FIRST_DAYS_MS = 72 * 60 * 60 * 1000;
export const ACTIVE_DAYS_KEY = '@stashai:active_days_v1';
export const MIN_ACTIVE_DAYS_FOR_ASKS = 5;
const MAX_ACTIVE_DAYS_KEPT = 30;
const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isInFirstDays(createdAt: string | null | undefined, now: number = Date.now()): boolean {
    if (typeof createdAt !== 'string' || createdAt.trim() === '') return false;
    const created = Date.parse(createdAt);
    if (!Number.isFinite(created)) return false;
    return now - created < FIRST_DAYS_MS;
}

/** Local calendar day, YYYY-MM-DD. */
export function localDayKey(d: Date = new Date()): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

async function readActiveDays(): Promise<string[]> {
    const raw = await AsyncStorage.getItem(ACTIVE_DAYS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((x): x is string => typeof x === 'string' && DAY_KEY_RE.test(x)))];
}

/** Adds today (local) to the distinct-day list, keeping the newest 30. Never throws. */
export async function recordActiveDay(now: Date = new Date()): Promise<void> {
    try {
        const today = localDayKey(now);
        const days = await readActiveDays().catch(() => [] as string[]);
        if (days.includes(today) && days.length <= MAX_ACTIVE_DAYS_KEPT) return;
        const next = [...new Set([...days, today])].sort().reverse().slice(0, MAX_ACTIVE_DAYS_KEPT);
        await AsyncStorage.setItem(ACTIVE_DAYS_KEY, JSON.stringify(next));
    } catch {
        // best-effort
    }
}

/** Distinct active days recorded on this install; 0 on any error. */
export async function getActiveDayCount(): Promise<number> {
    try {
        return (await readActiveDays()).length;
    } catch {
        return 0;
    }
}

/** True once the user has opened the app on at least `min` distinct days. False on error (fail closed). */
export async function hasEnoughActiveDays(min: number = MIN_ACTIVE_DAYS_FOR_ASKS): Promise<boolean> {
    try {
        return (await getActiveDayCount()) >= min;
    } catch {
        return false;
    }
}

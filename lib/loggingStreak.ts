// lib/loggingStreak.ts
//
// Daily logging-streak tracking (growth plan — logging habit).
// Mirrors the insight-streak logic in components/AIWhisper.tsx exactly,
// but for transaction-log events rather than AI-insight views.
//
// AsyncStorage-only: resets on reinstall (acceptable — habit nudge, not
// a permanent record). Milestones fire exactly once per tier. Never throws.

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Analytics } from './analytics';
import { scheduleStreakReminder } from './notificationService';

export const LOGGING_STREAK_KEY = '@stashai:logging_streak';
export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];

// ─── helpers ─────────────────────────────────────────────────────────────────

/**
 * Calendar-based yesterday string — DST-safe.
 * Uses setDate(getDate()-1) rather than subtracting a fixed 24 h so that
 * DST transitions (which can make a day 23 h or 25 h long) never skip or
 * repeat a calendar day. Storage format is still toDateString() (local time)
 * so existing streak data is not affected.
 */
function calendarYesterdayStr(): string {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    return y.toDateString();
}

/**
 * Record today as a logging streak day. Idempotent per calendar day: the
 * first call each day increments (or resets if a day was missed), later
 * calls return the same count with isNewDay=false. Never throws.
 *
 * NOTE: uses `new Date().toDateString()` for day keys — local (device) time.
 * The yesterday comparison is calendar-based (DST-safe via setDate-1).
 */
export async function recordLoggingStreakDay(
    userId: string,
): Promise<{ count: number; isNewDay: boolean }> {
    try {
        const key = `${LOGGING_STREAK_KEY}:${userId}`;
        const todayStr = new Date().toDateString();
        const raw = await AsyncStorage.getItem(key);
        let count = 0;
        let last = '';
        if (raw) {
            try {
                const p = JSON.parse(raw);
                count = p.count ?? 0;
                last = p.date ?? '';
            } catch { /* corrupt → reset */ }
        }
        if (last === todayStr) return { count, isNewDay: false };
        const yesterdayStr = calendarYesterdayStr();
        const next = last === yesterdayStr ? count + 1 : 1; // continue or restart
        await AsyncStorage.setItem(key, JSON.stringify({ date: todayStr, count: next }));
        return { count: next, isNewDay: true };
    } catch {
        return { count: 0, isNewDay: false };
    }
}

/**
 * READ-ONLY streak accessor — never mutates. Returns the current streak
 * count if it is still live (logged today OR yesterday), otherwise 0.
 * Use this to display the chip without incrementing the streak.
 */
export async function getLoggingStreak(userId: string): Promise<number> {
    try {
        const key = `${LOGGING_STREAK_KEY}:${userId}`;
        const raw = await AsyncStorage.getItem(key);
        if (!raw) return 0;
        let count = 0;
        let date = '';
        try {
            const p = JSON.parse(raw);
            count = p.count ?? 0;
            date = p.date ?? '';
        } catch { return 0; }
        const todayStr = new Date().toDateString();
        const yesterdayStr = calendarYesterdayStr();
        if (date === todayStr || date === yesterdayStr) return count;
        return 0; // gap — streak broken
    } catch {
        return 0;
    }
}

/**
 * Single entry point called on every successful transaction log.
 * Increments the streak, fires milestone analytics, and reschedules the
 * streak-protection push so it only ever fires after a missed day.
 * Must NEVER throw.
 */
export async function bumpLoggingStreak(userId: string): Promise<void> {
    if (!userId) return;
    try {
        const { count, isNewDay } = await recordLoggingStreakDay(userId);
        if (isNewDay && STREAK_MILESTONES.includes(count)) {
            Analytics.loggingStreakMilestone(count);
        }
        if (count >= 3) {
            // Reschedule regardless of isNewDay so every log pushes the
            // reminder forward — it only fires when tomorrow arrives without a log.
            try {
                await scheduleStreakReminder(count, userId);
            } catch { /* never propagate */ }
        }
    } catch { /* never propagate */ }
}

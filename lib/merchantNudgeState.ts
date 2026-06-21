/**
 * lib/merchantNudgeState.ts
 *
 * AsyncStorage-backed cooldown / opt-out state for the merchant nudge card.
 * All functions are best-effort: on any error they return safe defaults
 * (false / no-op) so the nudge never crashes the app.
 *
 * Key schema:
 *   @stashai:merchant_nudge:optout:{category}   — "1" if opted out
 *   @stashai:merchant_nudge:dismissed:{category} — ISO timestamp of last dismiss
 *   @stashai:merchant_nudge:last_shown            — ISO timestamp of last shown nudge (any category)
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export const NUDGE_COOLDOWN_MS = 28 * 24 * 60 * 60 * 1000;  // 28 days

const optoutKey = (category: string) => `@stashai:merchant_nudge:optout:${category}`;
const dismissedKey = (category: string) => `@stashai:merchant_nudge:dismissed:${category}`;
const LAST_SHOWN_KEY = '@stashai:merchant_nudge:last_shown';

// ─── Opt-out ─────────────────────────────────────────────────────────────────

/** Returns true if the user has permanently opted out of nudges for this category. */
export async function isCategoryOptedOut(category: string): Promise<boolean> {
    try {
        const val = await AsyncStorage.getItem(optoutKey(category));
        return val === '1';
    } catch {
        return false;
    }
}

/** Permanently opt out of nudges for this category. */
export async function optOutCategory(category: string): Promise<void> {
    try {
        await AsyncStorage.setItem(optoutKey(category), '1');
    } catch {
        // best-effort
    }
}

// ─── Cooldown (per-category dismiss) ─────────────────────────────────────────

/**
 * Returns true if the nudge for this category was dismissed within the last 28 days.
 * @param now  Optional override for "now" (ms since epoch) — useful in tests.
 */
export async function isInCooldown(category: string, now?: number): Promise<boolean> {
    try {
        const val = await AsyncStorage.getItem(dismissedKey(category));
        if (!val) return false;
        const dismissedAt = new Date(val).getTime();
        const nowMs = now ?? Date.now();
        return nowMs - dismissedAt < NUDGE_COOLDOWN_MS;
    } catch {
        return false;
    }
}

/**
 * Record that the user dismissed the nudge for this category.
 * @param now  Optional override for "now" (ms since epoch).
 */
export async function dismissCategory(category: string, now?: number): Promise<void> {
    try {
        const ts = new Date(now ?? Date.now()).toISOString();
        await AsyncStorage.setItem(dismissedKey(category), ts);
    } catch {
        // best-effort
    }
}

// ─── Global frequency cap (≤1 nudge shown per day) ───────────────────────────

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns true if we are allowed to show a nudge today (i.e. none has been
 * shown in the past 24 hours). Global cap across all categories.
 */
export async function canShowNudgeToday(now?: number): Promise<boolean> {
    try {
        const val = await AsyncStorage.getItem(LAST_SHOWN_KEY);
        if (!val) return true;
        const lastShownAt = new Date(val).getTime();
        const nowMs = now ?? Date.now();
        return nowMs - lastShownAt >= ONE_DAY_MS;
    } catch {
        return true;  // fail open — don't block the nudge on a storage error
    }
}

/**
 * Record that a nudge was shown right now.
 * @param now  Optional override (ms since epoch).
 */
export async function markNudgeShown(now?: number): Promise<void> {
    try {
        const ts = new Date(now ?? Date.now()).toISOString();
        await AsyncStorage.setItem(LAST_SHOWN_KEY, ts);
    } catch {
        // best-effort
    }
}

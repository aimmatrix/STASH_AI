/**
 * lib/merchantNudgeState.ts
 *
 * AsyncStorage-backed cooldown / opt-out state for the merchant nudge card.
 * All functions are best-effort: on any error they return safe defaults
 * (false / no-op) so the nudge never crashes the app.
 *
 * Keys are namespaced per userId — without this, opt-outs/cooldowns/the daily
 * cap were shared across every account signed into the same device, and lost
 * entirely on reinstall while the server (notify-merchant-nudge) kept its own
 * independent 28-day log, so a user who opted out in-app kept getting the
 * weekly server push for that category.
 *
 * Key schema:
 *   @stashai:merchant_nudge:{userId}:optout:{category}   — "1" if opted out
 *   @stashai:merchant_nudge:{userId}:dismissed:{category} — ISO timestamp of last dismiss
 *   @stashai:merchant_nudge:{userId}:last_shown            — ISO timestamp of last shown nudge (any category)
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

export const NUDGE_COOLDOWN_MS = 28 * 24 * 60 * 60 * 1000;  // 28 days

const optoutKey = (userId: string, category: string) => `@stashai:merchant_nudge:${userId}:optout:${category}`;
const dismissedKey = (userId: string, category: string) => `@stashai:merchant_nudge:${userId}:dismissed:${category}`;
const lastShownKey = (userId: string) => `@stashai:merchant_nudge:${userId}:last_shown`;

// ─── Opt-out ─────────────────────────────────────────────────────────────────

/** Returns true if the user has permanently opted out of nudges for this category. */
export async function isCategoryOptedOut(userId: string, category: string): Promise<boolean> {
    try {
        const val = await AsyncStorage.getItem(optoutKey(userId, category));
        return val === '1';
    } catch {
        return false;
    }
}

/**
 * Permanently opt out of nudges for this category — client-side immediately,
 * and best-effort mirrored to profiles.merchant_nudge_opt_out so the weekly
 * server push (supabase/functions/notify-merchant-nudge) can honor it too.
 *
 * CLAUDE: notify-merchant-nudge does not currently read this column before
 * sending — it needs to filter candidates against it. Server-side, not
 * client scope (see agent-build/PLAN.md P7 task 9).
 */
export async function optOutCategory(userId: string, category: string): Promise<void> {
    try {
        await AsyncStorage.setItem(optoutKey(userId, category), '1');
    } catch {
        // best-effort
    }
    try {
        const { data: profile } = await supabase
            .from('profiles')
            .select('merchant_nudge_opt_out')
            .eq('id', userId)
            .maybeSingle();
        const existing: string[] = Array.isArray(profile?.merchant_nudge_opt_out)
            ? (profile!.merchant_nudge_opt_out as string[])
            : [];
        if (!existing.includes(category)) {
            await supabase
                .from('profiles')
                .update({ merchant_nudge_opt_out: [...existing, category] })
                .eq('id', userId);
        }
    } catch {
        // best-effort — the client-side opt-out above still applies even if
        // the server-side sync fails (e.g. offline).
    }
}

// ─── Cooldown (per-category dismiss) ─────────────────────────────────────────

/**
 * Returns true if the nudge for this category was dismissed within the last 28 days.
 * @param now  Optional override for "now" (ms since epoch) — useful in tests.
 */
export async function isInCooldown(userId: string, category: string, now?: number): Promise<boolean> {
    try {
        const val = await AsyncStorage.getItem(dismissedKey(userId, category));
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
export async function dismissCategory(userId: string, category: string, now?: number): Promise<void> {
    try {
        const ts = new Date(now ?? Date.now()).toISOString();
        await AsyncStorage.setItem(dismissedKey(userId, category), ts);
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
export async function canShowNudgeToday(userId: string, now?: number): Promise<boolean> {
    try {
        const val = await AsyncStorage.getItem(lastShownKey(userId));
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
export async function markNudgeShown(userId: string, now?: number): Promise<void> {
    try {
        const ts = new Date(now ?? Date.now()).toISOString();
        await AsyncStorage.setItem(lastShownKey(userId), ts);
    } catch {
        // best-effort
    }
}

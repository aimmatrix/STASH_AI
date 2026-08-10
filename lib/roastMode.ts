// lib/roastMode.ts
//
// "Roast Me" — the shareable moment where Atlas takes the piss out of the
// user's spending. The roast itself is FREE; it just needs something to roast.
//
// This module owns the ONE rule that decides whether a roast is worth running:
// is there enough real spend in the trailing window to be specific about? A
// roast built on three transactions is generic filler ("you like coffee") and
// burns the joke, so below the threshold we redirect the user to the statement
// scanner (app/scan-expenses — Pro-gated by its own <ProGate featureKey="scanReceipts">;
// nothing new is gated here) and invite them back afterwards.
//
// Counting reuses the SAME definitions as the rest of the app: the trailing
// calendar-month window from lib/categorySpendingHistory (so "3 months" means
// exactly what Atlas's spending_history context block means) and the shared
// isCountableSpend filter (so internal pot/goal transfers and manual
// adjustments never inflate the count).

import AsyncStorage from '@react-native-async-storage/async-storage';
import { categoryWindowStart } from './categorySpendingHistory';
import { supabase } from './supabase';
import { isCountableSpend } from './transactionFilters';

/** Trailing window the roast reasons over — matches Atlas's spending_history. */
export const ROAST_WINDOW_MONTHS = 3;

/**
 * Minimum countable spend transactions in the window before a roast can be
 * personal rather than generic. ~15 over 3 months is roughly "logged something
 * most weeks" — enough for at least two categories with repeat merchants.
 */
export const ROAST_MIN_TRANSACTIONS = 15;

export interface RoastDataCheck {
    /** Countable spend rows found in the window. */
    transactions: number;
    /** True when there's enough to roast; false → send them to the scanner. */
    enough: boolean;
}

/**
 * Count the user's countable spend transactions over the trailing window.
 *
 * Fail-SOFT in the direction of running the roast: a query error returns
 * `enough: true` with a -1 count, because silently telling a user with real
 * data to "go scan your statements" is a much worse failure than a slightly
 * thin roast. The count is never persisted or sent to the server.
 */
export async function checkRoastData(
    userId: string,
    now: Date = new Date(),
    months: number = ROAST_WINDOW_MONTHS,
): Promise<RoastDataCheck> {
    try {
        const windowStart = categoryWindowStart(now, months).toISOString();
        const { data, error } = await supabase
            .from('transactions')
            // bank_account_id/merchant/description are what isCountableSpend
            // reads to spot a linked credit-card repayment — omitting them made
            // every repayment count as spend.
            .select('amount, category, bank_account_id, merchant, description')
            .eq('user_id', userId)
            .lt('amount', 0)
            .gte('created_at', windowStart)
            .limit(500);

        if (error || !data) return { transactions: -1, enough: true };

        let count = 0;
        for (const row of data) {
            if (isCountableSpend({
                amount: row.amount,
                category: row.category,
                bank_account_id: row.bank_account_id,
                merchant: row.merchant,
                description: row.description,
            })) count += 1;
            if (count >= ROAST_MIN_TRANSACTIONS) break; // early out — we only need the verdict
        }
        return { transactions: count, enough: count >= ROAST_MIN_TRANSACTIONS };
    } catch {
        return { transactions: -1, enough: true };
    }
}

// ---------------------------------------------------------------------------
// Roast heat — how hard the user asked to be roasted.
//
// The level is chosen on the RoastHeatSheet slider (components/RoastHeatSheet)
// and sent to gemini-proxy as `roast_level` alongside the existing
// `roast_mode` flag. Old clients omit it; the server treats missing/invalid
// as level 3 (the pre-slider tone), so nothing here is load-bearing for
// correctness — it's a comedy dial. Persistence is per-user AsyncStorage:
// leaking a heat preference across reinstall is harmless, so local-only.

export type RoastLevel = 1 | 2 | 3 | 4;

/** Slider default for first-time roasters — cheeky but not scary. */
export const DEFAULT_ROAST_LEVEL: RoastLevel = 2;

/**
 * English display copy per stop — UI layers translate via translateUiString.
 * Labels are deliberately short (they sit on slider stops); the CTA escalates
 * with the heat so the button itself reads as part of the dial.
 */
export const ROAST_LEVEL_META: Record<RoastLevel, { label: string; tagline: string; cta: string }> = {
    1: { label: 'Mild', tagline: 'A gentle nudge.', cta: 'Roast me gently' },
    2: { label: 'Medium', tagline: 'Receipts attached. Politely highlighted.', cta: 'Roast me' },
    3: { label: 'Savage', tagline: 'You asked for this. Twice.', cta: 'Bring the heat' },
    4: {
        label: 'No Mercy',
        tagline: "Hope you weren't emotionally attached to that takeaway habit.",
        cta: 'Show no mercy',
    },
};

export function isRoastLevel(value: unknown): value is RoastLevel {
    return value === 1 || value === 2 || value === 3 || value === 4;
}

const lastLevelKey = (userId: string) => `roast_last_level:${userId}`;
const heatSheetSeenKey = (userId: string) => `roast_heat_sheet_seen:${userId}`;

/** Last level the user roasted at, for pre-setting the slider. */
export async function getLastRoastLevel(userId: string): Promise<RoastLevel> {
    try {
        const raw = await AsyncStorage.getItem(lastLevelKey(userId));
        const parsed = raw ? Number(raw) : NaN;
        return isRoastLevel(parsed) ? parsed : DEFAULT_ROAST_LEVEL;
    } catch {
        return DEFAULT_ROAST_LEVEL;
    }
}

export async function setLastRoastLevel(userId: string, level: RoastLevel): Promise<void> {
    try {
        await AsyncStorage.setItem(lastLevelKey(userId), String(level));
    } catch {
        // best-effort — worst case the slider forgets its position.
    }
}

/**
 * Has this user ever seen the heat sheet? Deep-link roasts (?roast=1 without
 * an explicit roast_level) show the sheet on the first roast only, then fire
 * immediately at the last-used level.
 */
export async function hasSeenRoastHeatSheet(userId: string): Promise<boolean> {
    try {
        return (await AsyncStorage.getItem(heatSheetSeenKey(userId))) === '1';
    } catch {
        return false;
    }
}

export async function markRoastHeatSheetSeen(userId: string): Promise<void> {
    try {
        await AsyncStorage.setItem(heatSheetSeenKey(userId), '1');
    } catch {
        // best-effort
    }
}

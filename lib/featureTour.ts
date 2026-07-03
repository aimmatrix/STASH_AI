/**
 * Feature tour orchestration — decides which tour deck (if any) to show on
 * the dashboard and records that it was seen.
 *
 * Two modes, one deck:
 *   'welcome'  — brand-new user who just finished onboarding this session.
 *                Intro slide welcomes them; the rest of the deck is shared.
 *   'whatsnew' — existing user who has never seen the current tour version.
 *                Intro slide frames the deck as "what's new".
 *
 * Seen-state lives in the DB-backed nudge table (lib/featureNudges.ts) under
 * NUDGE_KEYS.featureTourV2, so "show once" survives reinstalls and second
 * devices — and "Reset feature tips" in Profile re-arms the tour for QA.
 * The welcome/whatsnew mode marker is a local AsyncStorage flag written at
 * onboarding completion: mode selection only matters on the device where
 * onboarding just happened, so local-only is correct there.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { NUDGE_KEYS, hasSeenNudge, markNudgeSeen, type NudgeReason } from './featureNudges';

export type FeatureTourMode = 'welcome' | 'whatsnew';

const WELCOME_PENDING_KEY = 'feature_tour_welcome_pending';

/** Called when onboarding completes so the first dashboard visit shows the welcome variant. */
export async function markWelcomeTourPending(): Promise<void> {
    try {
        await AsyncStorage.setItem(WELCOME_PENDING_KEY, '1');
    } catch {
        // Best-effort: worst case the new user sees the "what's new" intro slide instead.
    }
}

/**
 * Which tour should the dashboard show right now?
 * Returns null when the current tour version has already been seen (or the
 * seen-check errors — hasSeenNudge fails closed, so we never nag on flaky
 * network at the cost of occasionally showing nothing).
 */
export async function resolvePendingTour(userId: string | undefined | null): Promise<FeatureTourMode | null> {
    if (!userId) return null;
    const seen = await hasSeenNudge(userId, NUDGE_KEYS.featureTourV2);
    if (seen) return null;
    try {
        const pending = await AsyncStorage.getItem(WELCOME_PENDING_KEY);
        return pending === '1' ? 'welcome' : 'whatsnew';
    } catch {
        return 'whatsnew';
    }
}

/**
 * Record the tour as seen. 'acted' when the user finished the deck or tapped
 * a slide CTA; 'dismissed' when they skipped out early.
 */
export async function markTourSeen(userId: string | undefined | null, reason: NudgeReason): Promise<void> {
    if (!userId) return;
    await markNudgeSeen(userId, NUDGE_KEYS.featureTourV2, reason);
    try {
        await AsyncStorage.removeItem(WELCOME_PENDING_KEY);
    } catch {
        // Stale flag is harmless: resolvePendingTour checks the seen-state first.
    }
}

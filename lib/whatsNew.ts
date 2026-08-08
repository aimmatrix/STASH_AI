/**
 * "What's New" version gating — shows the release-highlights carousel once per
 * app version, re-firing on every update.
 *
 * This is the deliberate counterpart to the one-time feature tour
 * (lib/featureTour.ts), which is DB-backed precisely so it NEVER repeats.
 * What's New is supposed to repeat — a fresh card deck every release — so its
 * seen-state is simply the last app version the user dismissed it on, stored
 * locally in AsyncStorage. A reinstall re-showing the current release notes
 * once is harmless (arguably welcome), so local-only is the right scope here;
 * we don't burn a DB nudge key per version.
 *
 * The deck CONTENT lives in lib/whatsStashDoesSlides.ts — an evergreen
 * "What Stash does" capability deck (not a per-release changelog), so every
 * version bump re-shows the same deck until its content is refreshed. The
 * gate in this file is purely "has the running app version changed since the
 * user last saw What's New".
 *
 * Brand-new users don't get release notes for features they just onboarded
 * into: onboarding completion stamps the current version seen
 * (see app/(auth)/onboarding.tsx), so isWhatsNewDue() is false for them on the
 * first session. "Reset feature tips" in Profile clears this too (resetWhatsNew).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import Constants from 'expo-constants';

const LAST_SEEN_VERSION_KEY = 'whats_new_last_seen_version';

/**
 * The running app version, e.g. "2.0.7". Empty string when unavailable.
 *
 * Prefers expo-application's nativeApplicationVersion (read from the native
 * Info.plist CFBundleShortVersionString — always populated in any dev or
 * release build), falling back to the Expo manifest version. Constants.expoConfig
 * can be null in non-Expo-Go builds, so it must not be the sole source.
 */
export function currentAppVersion(): string {
    return (Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? '').trim();
}

/**
 * Should the dashboard show the What's New deck right now?
 *
 * True when we have a version AND the user hasn't dismissed What's New on this
 * exact version yet. Any read error fails closed (returns false) so a flaky
 * AsyncStorage call never nags. Note this does NOT check whether a deck has
 * content — the caller owns that. Unknown app versions should be marked seen
 * without showing so stale release notes never replay on an unregistered build.
 */
export async function isWhatsNewDue(): Promise<boolean> {
    const current = currentAppVersion();
    if (!current) return false;
    try {
        const seen = await AsyncStorage.getItem(LAST_SEEN_VERSION_KEY);
        return seen !== current;
    } catch {
        return false;
    }
}

/**
 * Record that the user has seen What's New for the current version. Idempotent.
 * Also called when the legacy feature tour shows, so a user catching up via the
 * one-time deck doesn't immediately get the per-version deck on top of it.
 */
export async function markWhatsNewSeen(): Promise<void> {
    const current = currentAppVersion();
    if (!current) return;
    try {
        await AsyncStorage.setItem(LAST_SEEN_VERSION_KEY, current);
    } catch {
        // best-effort; worst case it shows once more on the next cold launch.
    }
}

/** QA / "Reset feature tips" helper — re-arms What's New for the next mount. */
export async function resetWhatsNew(): Promise<void> {
    try {
        await AsyncStorage.removeItem(LAST_SEEN_VERSION_KEY);
    } catch {
        // best-effort
    }
}

// lib/homeFocused.ts
//
// The gate for "Home B · Focused" (spec: docs/design/home-focused-build-spec-2026-10-08.md §0).
// Focused Home ships ONLY to app binaries 2.3.3 and later. Below that, Home must render
// and behave exactly as it always has.
//
// The version read is the NATIVE binary's (expo-application), never the JS bundle's
// app.json version: an OTA can carry a newer app.json than the binary running it, and
// would switch the redesign on for a binary that was never meant to get it.

/** First native binary that may show Focused Home. */
export const FOCUSED_HOME_MIN_VERSION = '2.3.3';

/** Design decision D7: no title above the ring. Flip to true to show
 *  "Weekly Safe to Spend" / "Daily Safe to Spend". */
export const FOCUSED_HERO_TITLE = false;

/** Numeric [major, minor, patch] of a version string, or null when it is not one. */
function parseVersion(version: string | null | undefined): [number, number, number] | null {
    if (typeof version !== 'string') return null;
    const match = /^\s*v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?=$|[.+\s-])/.exec(version);
    if (!match) return null;
    return [Number(match[1]), Number(match[2] ?? 0), Number(match[3] ?? 0)];
}

/** True when `version` is 2.3.3 or later. '', null, undefined and garbage are false. */
export function isFocusedHomeVersion(version: string | null | undefined): boolean {
    const have = parseVersion(version);
    const need = parseVersion(FOCUSED_HOME_MIN_VERSION);
    if (!have || !need) return false;
    for (let i = 0; i < 3; i++) {
        if (have[i] !== need[i]) return have[i] > need[i];
    }
    return true;
}

/** The native binary's version. expo-application is required lazily: the hero imports the
 *  title constant above, and must not drag a native module into every file that renders it. */
function nativeVersion(): string | null {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Application = require('expo-application') as typeof import('expo-application');
        return Application.nativeApplicationVersion ?? null;
    } catch {
        return null;
    }
}

/** Whether this binary shows Focused Home. Dev builds can force it on with
 *  EXPO_PUBLIC_FORCE_FOCUSED_HOME=1 (never in a production bundle: __DEV__ gates it). */
export function isFocusedHomeEnabled(): boolean {
    if (__DEV__ && process.env.EXPO_PUBLIC_FORCE_FOCUSED_HOME === '1') return true;
    return isFocusedHomeVersion(nativeVersion());
}

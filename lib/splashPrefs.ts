import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Why: launch review 2026-09-27 found the 3.8s animated splash playing on
 * every cold start, including reminder taps back into the app. The brand
 * moment should only play in full once per install — every later launch
 * uses the short static presentation instead.
 */
export const SPLASH_SEEN_KEY = '@stashai:splash_full_seen_v1';

const READ_TIMEOUT_MS = 300;

/**
 * 'quick' once the full splash has already played on this device (or on any
 * read failure/timeout — a returning user is the common case, and the splash
 * must never be held up by a hung storage read). 'full' only for a fresh
 * install that hasn't seen it yet.
 */
export async function readSplashMode(): Promise<'full' | 'quick'> {
    const TIMED_OUT = Symbol('splashPrefsReadTimeout');
    try {
        const result = await Promise.race([
            AsyncStorage.getItem(SPLASH_SEEN_KEY),
            new Promise<typeof TIMED_OUT>((resolve) => setTimeout(() => resolve(TIMED_OUT), READ_TIMEOUT_MS)),
        ]);
        if (result === TIMED_OUT) return 'quick';
        return result === '1' ? 'quick' : 'full';
    } catch {
        return 'quick';
    }
}

export async function markFullSplashSeen(): Promise<void> {
    try {
        await AsyncStorage.setItem(SPLASH_SEEN_KEY, '1');
    } catch {
        // ignore — worst case the full splash plays once more next launch
    }
}

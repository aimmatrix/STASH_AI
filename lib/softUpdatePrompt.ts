/**
 * The soft "a new version is ready" prompt on Home: dismissible, once per store
 * version, linking to the App Store (iOS) or Google Play (Android).
 *
 * WHY: OTA fixes only reach a binary whose version string equals the runtime they
 * were published for (runtimeVersion policy `appVersion`, docs/ops/build-runtime-map.md),
 * so once the store moves on, everyone behind it is stranded: 43% of people active in
 * the 30 days to 9 Oct 2026 were on 2.2.6, 9% on the live build. The dashboard banner
 * (components/UpdateAvailableBanner) is quiet, iOS-only and re-shows daily; this is the
 * single deliberate ask: one time per release, with a way out.
 *
 * WHO SEES IT: a release build behind the latest store version, once per latest version
 * (the stamp is the LATEST version at the time it was shown, written when it is shown, so
 * an ignored prompt is not repeated, and the next store release earns exactly one more).
 * Because this code ships by OTA, it can only ever reach builds that can still receive an
 * OTA, and only once an OTA has been published to that build's runtime.
 *
 * SOURCES OF "latest":
 *   iOS     the iTunes lookup already used by lib/appUpdate.getStoreVersion() (24 h cache).
 *   Android `app_config` row `latest_android_version` (a JSON string such as "2.3.2"), set by
 *           hand when a version reaches Play Production. There is no public Play lookup. No
 *           row, or a malformed one, means no prompt: it fails closed.
 *
 * Every function fails closed: no throw reaches the UI, and any storage, network or parse
 * failure means "do not show".
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { APP_STORE_URL, PLAY_STORE_URL, compareVersions, getStoreVersion } from './appUpdate';
import { currentAppVersion } from './whatsNew';

// The listing URL lives in lib/appUpdate (the Android update wall needs it too); re-exported
// here so existing callers keep importing it from this module.
export { PLAY_STORE_URL };

/** The `app_config` row holding the newest version live on Google Play. */
export const ANDROID_LATEST_CONFIG_KEY = 'latest_android_version';

export const SOFT_UPDATE_PROMPTED_KEY = '@stashai:soft_update_prompted_version';
const ANDROID_LATEST_CACHE_KEY = '@stashai:soft_update_android_latest_cache';
const ANDROID_LATEST_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;

export interface SoftUpdatePrompt {
    /** The store version the prompt is about; stamp it with markSoftUpdatePrompted when shown. */
    latestVersion: string;
    /** The App Store or Google Play listing. */
    url: string;
}

/** The store listing for a platform, or null where there is no store to send someone to. */
export function listingUrlFor(os: string): string | null {
    if (os === 'ios') return APP_STORE_URL;
    if (os === 'android') return PLAY_STORE_URL;
    return null;
}

/**
 * PURE. Show only when the installed build is strictly behind the latest store version
 * AND this latest version has not been prompted before. Unparseable versions compare
 * equal (compareVersions), so garbage never shows a prompt.
 */
export function shouldShowSoftUpdatePrompt(input: {
    installedVersion: string | null;
    latestVersion: string | null;
    promptedVersion: string | null;
}): boolean {
    const { installedVersion, latestVersion, promptedVersion } = input;
    if (!installedVersion || !latestVersion) return false;
    if (compareVersions(installedVersion, latestVersion) >= 0) return false;
    return promptedVersion !== latestVersion;
}

/** `app_config` stores jsonb: accept "2.3.2" as a string, nothing else. */
function coerceVersion(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const trimmed = value.trim();
    return /^\d+(\.\d+){1,3}$/.test(trimmed) ? trimmed : null;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout')), ms);
        promise.then(
            (value) => { clearTimeout(timer); resolve(value); },
            (error) => { clearTimeout(timer); reject(error); },
        );
    });
}

async function fetchAndroidLatestVersion(): Promise<string | null> {
    // Lazy for the same reason as lib/appUpdate.fetchMinSupportedBuild: lib/supabase throws at
    // module scope without env vars, which would make importing this module fragile.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { supabase } = require('./supabase') as typeof import('./supabase');
    const { data, error } = await supabase
        .from('app_config')
        .select('value')
        .eq('key', ANDROID_LATEST_CONFIG_KEY)
        .maybeSingle();
    if (error || !data) return null;
    return coerceVersion((data as { value?: unknown }).value);
}

/** Newest Android version on Play, from a 24 h cache when fresh. Null on any failure. */
export async function getAndroidLatestVersion(): Promise<string | null> {
    const now = Date.now();
    try {
        const raw = await AsyncStorage.getItem(ANDROID_LATEST_CACHE_KEY);
        if (raw) {
            const cached = JSON.parse(raw) as { version?: unknown; fetchedAt?: unknown } | null;
            if (cached && typeof cached.fetchedAt === 'number' && now - cached.fetchedAt <= ANDROID_LATEST_CACHE_TTL_MS) {
                const version = coerceVersion(cached.version);
                if (version) return version;
            }
        }
    } catch {
        // fall through to a live read
    }
    try {
        const fetched = await withTimeout(fetchAndroidLatestVersion(), FETCH_TIMEOUT_MS);
        if (fetched) {
            await AsyncStorage.setItem(ANDROID_LATEST_CACHE_KEY, JSON.stringify({ version: fetched, fetchedAt: now })).catch(() => {});
        }
        return fetched;
    } catch {
        return null;
    }
}

const UNREADABLE = Symbol('unreadable');

async function readPromptedVersion(): Promise<string | null | typeof UNREADABLE> {
    try {
        return (await AsyncStorage.getItem(SOFT_UPDATE_PROMPTED_KEY)) || null;
    } catch {
        return UNREADABLE;
    }
}

/** Record that the prompt for this latest version has been shown. Best-effort. */
export async function markSoftUpdatePrompted(latestVersion: string): Promise<void> {
    try {
        await AsyncStorage.setItem(SOFT_UPDATE_PROMPTED_KEY, latestVersion);
    } catch {
        // Worst case the prompt is offered once more.
    }
}

/**
 * What to show right now, or null. Not on dev builds or simulators running a Metro bundle
 * (no store to go to, and their native version lags), not on web, not when the installed
 * version, the latest version or the stamp cannot be read.
 */
export async function getSoftUpdatePrompt(): Promise<SoftUpdatePrompt | null> {
    try {
        if (__DEV__) return null;
        const url = listingUrlFor(Platform.OS);
        if (!url) return null;
        const installedVersion = currentAppVersion() || null;
        if (!installedVersion) return null;

        const promptedVersion = await readPromptedVersion();
        // A stamp we cannot read reads as "already prompted": never a repeat, never a crash.
        if (promptedVersion === UNREADABLE) return null;

        const latestVersion = Platform.OS === 'ios' ? await getStoreVersion() : await getAndroidLatestVersion();
        if (!shouldShowSoftUpdatePrompt({ installedVersion, latestVersion, promptedVersion })) return null;
        return { latestVersion: latestVersion as string, url };
    } catch {
        return null;
    }
}

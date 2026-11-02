/**
 * In-app "update available" support, in two modes. The NUDGE mode is a
 * dismissable dashboard banner shown when the App Store has a newer version
 * than the installed one. The BLOCKING mode is a full-screen, non-dismissable
 * wall shown when the installed NATIVE BUILD is below a server-set minimum
 * (`app_config.min_supported_ios_build` on iOS,
 * `app_config.min_supported_android_version_code` on Android), because such a
 * build can never receive a JS fix at all and a dismissal must not be able to
 * hide that.
 *
 * WHY THIS EXISTS: runtimeVersion policy is `appVersion` (see
 * env_no_ota_channel_configured), so an OTA update only ever reaches a device
 * that is already running the exact native version the update was published
 * against. A user stuck on an older app version gets NO update at all through
 * expo-updates — OTA cannot reach them by definition. The only way to pull
 * them forward is to tell them, in-app, that a newer build exists on the
 * App Store and let them go get it themselves. That is all this file does;
 * it has nothing to do with expo-updates' own OTA check.
 *
 * Android gets the BLOCKING mode only. The nudge banner needs a "what's the
 * latest version" lookup, and the Play Store has no public, unauthenticated one
 * the way iTunes does (scraping the listing is fragile and against its terms;
 * the Play Developer API needs server credentials). The wall needs no lookup:
 * it compares the installed versionCode with a number set by hand in
 * `app_config`, exactly like iOS. Android's once-per-release soft prompt lives
 * in lib/softUpdatePrompt.ts.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import { Linking, Platform } from 'react-native';
import { currentAppVersion } from './whatsNew';

const STORE_VERSION_CACHE_KEY = '@stashai:app_update_store_version_cache';
const MIN_BUILD_CACHE_KEY = '@stashai:app_update_min_build_cache';
const MIN_ANDROID_BUILD_CACHE_KEY = '@stashai:app_update_min_android_build_cache';
const DISMISSAL_KEY = '@stashai:app_update_dismissed';

const STORE_VERSION_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // one lookup a day, max
const MIN_BUILD_CACHE_TTL_MS = 60 * 60 * 1000; // re-check the floor hourly: it is the only remote off-switch for the wall
const DISMISS_WINDOW_MS = 24 * 60 * 60 * 1000; // re-show a day after a dismiss: we want everyone on the latest build
const FETCH_TIMEOUT_MS = 8000;

/** The `app_config` row holding the oldest iOS native build (CFBundleVersion) we still support. */
export const MIN_IOS_BUILD_CONFIG_KEY = 'min_supported_ios_build';
/** The `app_config` row holding the oldest Android versionCode we still support. */
export const MIN_ANDROID_BUILD_CONFIG_KEY = 'min_supported_android_version_code';

/** apps.apple.com id for STASH AI — see itunes.apple.com/lookup?id=... */
const APP_STORE_ID = '6760971684';

export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

/** Google Play package (app.json android.package). */
const ANDROID_PACKAGE = 'com.ammadd04.stashai';
export const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`;
/** Opens the Play Store app straight on the listing; PLAY_STORE_URL is the fallback. */
export const PLAY_STORE_MARKET_URL = `market://details?id=${ANDROID_PACKAGE}`;

// ---------------------------------------------------------------------------
// Pure version comparison — no I/O, fully unit-testable.
// ---------------------------------------------------------------------------

/**
 * Parse a version string into its numeric dot-segments. Tolerates a leading
 * "v"/"V" and surrounding whitespace. Returns null for anything that isn't a
 * clean run of digit segments (empty string, "abc", "1.2.x", ...) so the
 * caller can fail closed rather than guess.
 */
function parseVersionSegments(input: string): number[] | null {
    const trimmed = input.trim().replace(/^v/i, '');
    if (!trimmed) return null;
    const parts = trimmed.split('.');
    const segments: number[] = [];
    for (const part of parts) {
        // Digits only (leading zeros are fine — parseInt handles those).
        if (!/^\d+$/.test(part)) return null;
        segments.push(parseInt(part, 10));
    }
    return segments.length > 0 ? segments : null;
}

/**
 * Compare two dot-separated version strings numerically, segment by segment.
 * Missing trailing segments count as 0 (so "2.2" === "2.2.0" and "2.2" is
 * older than "2.2.5"). Either side failing to parse (empty, garbage, a
 * non-numeric segment) makes the whole comparison "equal" (0) — the safe
 * default that keeps the update banner from ever appearing on bad input.
 */
export function compareVersions(a: string, b: string): -1 | 0 | 1 {
    const segmentsA = parseVersionSegments(a);
    const segmentsB = parseVersionSegments(b);
    if (!segmentsA || !segmentsB) return 0;

    const len = Math.max(segmentsA.length, segmentsB.length);
    for (let i = 0; i < len; i++) {
        const na = segmentsA[i] ?? 0;
        const nb = segmentsB[i] ?? 0;
        if (na > nb) return 1;
        if (na < nb) return -1;
    }
    return 0;
}

// ---------------------------------------------------------------------------
// Dismissal + show decision — also pure, given the stored dismissal record.
// ---------------------------------------------------------------------------

export interface UpdateDismissal {
    /** The store version that was on-screen when the user dismissed it. */
    version: string;
    /** Epoch ms. */
    dismissedAt: number;
}

export interface ShouldShowUpdateBannerInput {
    installedVersion: string;
    storeVersion: string;
    dismissal: UpdateDismissal | null;
    /** Epoch ms "now" — injected for testability. */
    now: number;
}

/**
 * Decide whether the banner should be visible, given the installed version,
 * the (already-resolved) store version, and any stored dismissal.
 *
 * - Never shows when the installed build is newer than or equal to the store
 *   (dev/TestFlight builds run ahead of the store and must not be nagged).
 * - A dismissal only suppresses the SAME store version, and only for a day —
 *   a newer store version appearing resets the dismissal immediately, and an
 *   old dismissal past the window re-shows the banner.
 */
export function shouldShowUpdateBanner(input: ShouldShowUpdateBannerInput): boolean {
    const { installedVersion, storeVersion, dismissal, now } = input;
    if (!installedVersion || !storeVersion) return false;
    if (compareVersions(installedVersion, storeVersion) >= 0) return false;

    if (dismissal && dismissal.version === storeVersion) {
        if (now - dismissal.dismissedAt < DISMISS_WINDOW_MS) return false;
    }
    return true;
}

// ---------------------------------------------------------------------------
// I/O: region lookup, store-version fetch + 24h cache, dismissal storage.
// Every function here fails closed — no throw ever escapes to the caller.
// ---------------------------------------------------------------------------

/** Device region, lowercased, falling back to "gb". Never throws. */
function deviceCountryCode(): string {
    try {
        const region = Localization.getLocales()?.[0]?.regionCode;
        return region ? region.toLowerCase() : 'gb';
    } catch {
        return 'gb';
    }
}

interface StoreVersionCacheEntry {
    version: string;
    fetchedAt: number;
}

async function readCachedStoreVersion(now: number): Promise<string | null> {
    try {
        const raw = await AsyncStorage.getItem(STORE_VERSION_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<StoreVersionCacheEntry> | null;
        if (!parsed || typeof parsed.version !== 'string' || typeof parsed.fetchedAt !== 'number') {
            return null;
        }
        if (now - parsed.fetchedAt > STORE_VERSION_CACHE_TTL_MS) return null;
        return parsed.version || null;
    } catch {
        return null;
    }
}

async function writeCachedStoreVersion(version: string, now: number): Promise<void> {
    try {
        const entry: StoreVersionCacheEntry = { version, fetchedAt: now };
        await AsyncStorage.setItem(STORE_VERSION_CACHE_KEY, JSON.stringify(entry));
    } catch {
        // best-effort — worst case we fetch again next call.
    }
}

/**
 * Hit the iTunes lookup API for the live App Store version. The `country`
 * param is mandatory: without it the lookup can return an empty/wrong result
 * for storefronts other than the US. Bounded by an explicit timeout so a
 * hung request can never block the caller.
 */
async function fetchStoreVersion(): Promise<string | null> {
    const country = deviceCountryCode();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
        const response = await fetch(
            `https://itunes.apple.com/lookup?id=${APP_STORE_ID}&country=${country}`,
            { signal: controller.signal },
        );
        if (!response.ok) return null;
        const json = await response.json();
        const version = json?.results?.[0]?.version;
        return typeof version === 'string' && version.trim() ? version.trim() : null;
    } catch {
        return null;
    } finally {
        clearTimeout(timeout);
    }
}

/**
 * The current App Store version, from a 24h AsyncStorage cache when fresh,
 * else a live iTunes lookup (which is then cached). Never throws; returns
 * null on any failure so callers fail closed.
 */
export async function getStoreVersion(): Promise<string | null> {
    const now = Date.now();
    try {
        const cached = await readCachedStoreVersion(now);
        if (cached) return cached;
    } catch {
        // fall through to a live fetch
    }
    const fetched = await fetchStoreVersion();
    if (fetched) {
        await writeCachedStoreVersion(fetched, now);
    }
    return fetched;
}

async function readDismissal(): Promise<UpdateDismissal | null> {
    try {
        const raw = await AsyncStorage.getItem(DISMISSAL_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<UpdateDismissal> | null;
        if (!parsed || typeof parsed.version !== 'string' || typeof parsed.dismissedAt !== 'number') {
            return null;
        }
        return { version: parsed.version, dismissedAt: parsed.dismissedAt };
    } catch {
        return null;
    }
}

/** Record that the user dismissed the banner for this store version. */
export async function dismissUpdateBanner(storeVersion: string): Promise<void> {
    try {
        const entry: UpdateDismissal = { version: storeVersion, dismissedAt: Date.now() };
        await AsyncStorage.setItem(DISMISSAL_KEY, JSON.stringify(entry));
    } catch {
        // best-effort; worst case the banner reappears next launch.
    }
}

// ---------------------------------------------------------------------------
// Blocking mode: server-set minimum native build.
// ---------------------------------------------------------------------------

/**
 * The running native build number: iOS CFBundleVersion (e.g. 154) or Android
 * versionCode (e.g. 27); expo-application reports both as `nativeBuildVersion`. Null when
 * expo-application can't supply it or it isn't a clean integer, so callers
 * fail open rather than guess. Never throws.
 */
export function currentNativeBuild(): number | null {
    try {
        // Required at call time so a test that mocks './whatsNew' (and so never
        // loads expo-application) can still import this module's pure helpers.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const Application = require('expo-application') as { nativeBuildVersion?: string | number | null };
        const raw = Application?.nativeBuildVersion;
        if (typeof raw !== 'string' && typeof raw !== 'number') return null;
        // Strict: Apple allows a dotted CFBundleVersion ("2.2.6"); parseInt would
        // read that as build 2 and wall every device. Anything but digits = unknown.
        return coerceBuildValue(raw);
    } catch {
        return null;
    }
}

/**
 * PURE. Is this install below the supported floor?
 *
 * True only when both numbers are finite integers greater than zero and the
 * installed build is strictly below the minimum. Anything else — a null, a
 * NaN, a zero, a negative, a fractional value — fails OPEN (false). The wall
 * locks a user out of their own money app, so an unreadable config must never
 * be able to raise it.
 */
export function isBuildBlocked(
    installedBuild: number | null,
    minSupportedBuild: number | null,
): boolean {
    if (typeof installedBuild !== 'number' || typeof minSupportedBuild !== 'number') return false;
    if (!Number.isInteger(installedBuild) || !Number.isInteger(minSupportedBuild)) return false;
    if (installedBuild <= 0 || minSupportedBuild <= 0) return false;
    return installedBuild < minSupportedBuild;
}

interface MinBuildCacheEntry {
    build: number;
    fetchedAt: number;
}

/** The floor's config row for a platform, or null where there is no wall (web). */
export function minBuildConfigKeyFor(os: string): string | null {
    if (os === 'ios') return MIN_IOS_BUILD_CONFIG_KEY;
    if (os === 'android') return MIN_ANDROID_BUILD_CONFIG_KEY;
    return null;
}

/** One cache per config row, so a value cached for one key is never read as the other. */
function minBuildCacheKeyFor(configKey: string): string {
    return configKey === MIN_ANDROID_BUILD_CONFIG_KEY ? MIN_ANDROID_BUILD_CACHE_KEY : MIN_BUILD_CACHE_KEY;
}

async function readCachedMinBuild(configKey: string, now: number): Promise<number | null> {
    try {
        const raw = await AsyncStorage.getItem(minBuildCacheKeyFor(configKey));
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<MinBuildCacheEntry> | null;
        if (!parsed || typeof parsed.build !== 'number' || typeof parsed.fetchedAt !== 'number') {
            return null;
        }
        if (now - parsed.fetchedAt > MIN_BUILD_CACHE_TTL_MS) return null;
        return Number.isInteger(parsed.build) && parsed.build > 0 ? parsed.build : null;
    } catch {
        return null;
    }
}

async function writeCachedMinBuild(configKey: string, build: number, now: number): Promise<void> {
    try {
        const entry: MinBuildCacheEntry = { build, fetchedAt: now };
        await AsyncStorage.setItem(minBuildCacheKeyFor(configKey), JSON.stringify(entry));
    } catch {
        // best-effort — worst case we read the row again next call.
    }
}

/** jsonb comes back as a number or a numeric string; accept both, else null. */
function coerceBuildValue(value: unknown): number | null {
    if (typeof value === 'number') {
        return Number.isInteger(value) && value > 0 ? value : null;
    }
    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!/^\d+$/.test(trimmed)) return null;
        const parsed = parseInt(trimmed, 10);
        return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
    }
    return null;
}

/** Reject a promise after `ms` so a hung request can never block the caller. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('timeout')), ms);
        promise.then(
            (value) => { clearTimeout(timer); resolve(value); },
            (error) => { clearTimeout(timer); reject(error); },
        );
    });
}

async function fetchMinSupportedBuild(configKey: string): Promise<number | null> {
    // Required lazily, not imported: lib/supabase throws at module scope without
    // env vars and drags in the whole client, which would make merely importing
    // this module (e.g. for the pure comparison helpers) expensive and fragile.
    // `require` rather than `await import()` because a real dynamic import is
    // not available in the test VM.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { supabase } = require('./supabase') as typeof import('./supabase');
    const { data, error } = await supabase
        .from('app_config')
        .select('value')
        .eq('key', configKey)
        .maybeSingle();
    if (error || !data) return null;
    return coerceBuildValue((data as { value?: unknown }).value);
}

/**
 * The server-set minimum supported native build for this platform (iOS build
 * number or Android versionCode), from a 1h AsyncStorage cache when fresh, else
 * a bounded read of the platform's `app_config` row (which is then cached).
 * Fails OPEN — any error, timeout, missing row or garbage value returns null,
 * which means no wall. Null on web. Never throws.
 */
export async function getMinSupportedBuild(): Promise<number | null> {
    const configKey = minBuildConfigKeyFor(Platform.OS);
    if (!configKey) return null;
    // Dev clients and simulators run whatever native build was last compiled
    // (often far behind the store) and have no App Store to go to — a wall
    // there is a lock-out with no exit. The floor only applies to release builds.
    if (__DEV__) return null;
    const now = Date.now();
    try {
        const cached = await readCachedMinBuild(configKey, now);
        if (cached) return cached;
    } catch {
        // fall through to a live read
    }
    try {
        const fetched = await withTimeout(fetchMinSupportedBuild(configKey), FETCH_TIMEOUT_MS);
        if (fetched) await writeCachedMinBuild(configKey, fetched, now);
        return fetched;
    } catch {
        return null;
    }
}

export interface UpdateAvailability {
    visible: boolean;
    /** True when this install is below the supported floor: full-screen wall. */
    blocking: boolean;
    storeVersion: string | null;
    minSupportedBuild: number | null;
}

const NOT_AVAILABLE: UpdateAvailability = {
    visible: false,
    blocking: false,
    storeVersion: null,
    minSupportedBuild: null,
};

/**
 * Full decision for what to render right now. iOS gets the wall and the nudge
 * banner; Android gets the wall only (see the file header for why it has no
 * store lookup); web gets nothing. Fails closed on every error path: any
 * AsyncStorage/network/parse failure means no banner and no wall, never a
 * thrown error into a UI path.
 *
 * The blocking check runs FIRST and ignores both the dismissal record and the
 * store-version comparison: a build below the floor cannot receive a fix, so
 * a previous dismissal must never be able to suppress the wall.
 */
export async function getUpdateAvailability(): Promise<UpdateAvailability> {
    if (Platform.OS === 'android') {
        try {
            const minSupportedBuild = await getMinSupportedBuild();
            const blocking = isBuildBlocked(currentNativeBuild(), minSupportedBuild);
            return { visible: blocking, blocking, storeVersion: null, minSupportedBuild };
        } catch {
            return NOT_AVAILABLE;
        }
    }
    if (Platform.OS !== 'ios') return NOT_AVAILABLE;
    try {
        const minSupportedBuild = await getMinSupportedBuild();
        const blocking = isBuildBlocked(currentNativeBuild(), minSupportedBuild);

        const installed = currentAppVersion();
        const storeVersion = installed ? await getStoreVersion() : null;

        if (blocking) {
            return { visible: true, blocking: true, storeVersion, minSupportedBuild };
        }

        if (!installed || !storeVersion) {
            return { ...NOT_AVAILABLE, storeVersion, minSupportedBuild };
        }

        const dismissal = await readDismissal();
        const visible = shouldShowUpdateBanner({
            installedVersion: installed,
            storeVersion,
            dismissal,
            now: Date.now(),
        });
        return { visible, blocking: false, storeVersion, minSupportedBuild };
    } catch {
        return NOT_AVAILABLE;
    }
}

/**
 * Open this platform's store listing. Android tries the Play Store app first
 * (`market://`) and falls back to the web listing when there is no Play Store
 * to handle it; iOS opens the App Store. Never throws.
 */
export async function openStoreListing(os: string = Platform.OS): Promise<void> {
    try {
        if (os === 'android') {
            try {
                await Linking.openURL(PLAY_STORE_MARKET_URL);
                return;
            } catch {
                // No Play Store app (e.g. a de-Googled phone): the web listing still works.
            }
            await Linking.openURL(PLAY_STORE_URL);
            return;
        }
        await Linking.openURL(APP_STORE_URL);
    } catch {
        // Nothing to do: the wall stays up and the button can be pressed again.
    }
}

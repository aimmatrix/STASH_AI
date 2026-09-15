/**
 * In-app "update available" banner support.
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
 * Android is deliberately out of scope: there is no public, unauthenticated
 * "what's the latest version" lookup for the Play Store the way iTunes
 * provides one for the App Store. Scraping the Play Store listing page is
 * fragile and against its terms, and the Play Developer API needs server
 * credentials this client doesn't have. A future Android path would need a
 * small backend endpoint (e.g. an edge function that holds Play API
 * credentials) to mirror this.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Localization from 'expo-localization';
import { Platform } from 'react-native';
import { currentAppVersion } from './whatsNew';

const STORE_VERSION_CACHE_KEY = '@stashai:app_update_store_version_cache';
const DISMISSAL_KEY = '@stashai:app_update_dismissed';

const STORE_VERSION_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // one lookup a day, max
const DISMISS_WINDOW_MS = 7 * 24 * 60 * 60 * 1000; // re-show a week after a dismiss
const FETCH_TIMEOUT_MS = 8000;

/** apps.apple.com id for STASH AI — see itunes.apple.com/lookup?id=... */
const APP_STORE_ID = '6760971684';

export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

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
 * - A dismissal only suppresses the SAME store version, and only for 7 days —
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

export interface UpdateAvailability {
    visible: boolean;
    storeVersion: string | null;
}

/**
 * Full decision for whether to render the banner right now. iOS only — see
 * the file header for why Android has no equivalent lookup and is out of
 * scope. No-op (never visible) on web and Android. Fails closed on every
 * error path: any AsyncStorage/network/parse failure means no banner, never
 * a thrown error into a UI path.
 */
export async function getUpdateAvailability(): Promise<UpdateAvailability> {
    if (Platform.OS !== 'ios') return { visible: false, storeVersion: null };
    try {
        const installed = currentAppVersion();
        if (!installed) return { visible: false, storeVersion: null };

        const storeVersion = await getStoreVersion();
        if (!storeVersion) return { visible: false, storeVersion: null };

        const dismissal = await readDismissal();
        const visible = shouldShowUpdateBanner({
            installedVersion: installed,
            storeVersion,
            dismissal,
            now: Date.now(),
        });
        return { visible, storeVersion };
    } catch {
        return { visible: false, storeVersion: null };
    }
}

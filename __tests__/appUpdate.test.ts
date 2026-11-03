/**
 * lib/appUpdate.ts tests — pure version comparison and the should-show
 * decision. AsyncStorage is mocked as an in-memory map, mirroring the idiom
 * in __tests__/whatsNew.test.ts.
 */

const mockMemoryStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => mockMemoryStore.get(k) ?? null),
        setItem: jest.fn(async (k: string, v: string) => { mockMemoryStore.set(k, v); }),
        removeItem: jest.fn(async (k: string) => { mockMemoryStore.delete(k); }),
    },
}));

jest.mock('expo-localization', () => ({
    __esModule: true,
    getLocales: jest.fn(() => [{ regionCode: 'US' }]),
}));

let mockPlatformOS: 'ios' | 'android' | 'web' = 'ios';
const mockOpenURL = jest.fn(async (_url: string) => true);
jest.mock('react-native', () => ({
    __esModule: true,
    Platform: {
        get OS() {
            return mockPlatformOS;
        },
    },
    Linking: { openURL: (url: string) => mockOpenURL(url) },
}));

let mockVersion = '2.2.5';
jest.mock('../lib/whatsNew', () => ({
    __esModule: true,
    currentAppVersion: jest.fn(() => mockVersion),
}));

let mockNativeBuild: string | null = '129';
jest.mock('expo-application', () => ({
    __esModule: true,
    get nativeBuildVersion() {
        return mockNativeBuild;
    },
}));

// The min-build row is read through the shared client; mocked so the test
// never touches the network and can drive the value row-by-row.
let mockMinBuildRow: { data: unknown; error: unknown } = { data: null, error: null };
const mockConfigKeysRead: string[] = [];
jest.mock('../lib/supabase', () => ({
    __esModule: true,
    supabase: {
        from: jest.fn(() => ({
            select: jest.fn(() => ({
                eq: jest.fn((_col: string, key: string) => {
                    mockConfigKeysRead.push(key);
                    return { maybeSingle: jest.fn(async () => mockMinBuildRow) };
                }),
            })),
        })),
    },
}));

import {
    APP_STORE_URL,
    MIN_ANDROID_BUILD_CONFIG_KEY,
    MIN_IOS_BUILD_CONFIG_KEY,
    PLAY_STORE_MARKET_URL,
    PLAY_STORE_URL,
    compareVersions,
    dismissUpdateBanner,
    getMinSupportedBuild,
    getUpdateAvailability,
    isBuildBlocked,
    currentNativeBuild,
    minBuildConfigKeyFor,
    openStoreListing,
    shouldShowUpdateBanner,
} from '../lib/appUpdate';

const DAY_MS = 24 * 60 * 60 * 1000;

// The wall only applies to release builds: getMinSupportedBuild() returns null
// under __DEV__ so a simulator / dev client (whose native build lags the store)
// can never be locked out. Jest runs with __DEV__ = true, so the wall tests
// model a release build explicitly and restore the flag afterwards.
const ORIGINAL_DEV = (global as any).__DEV__;

beforeEach(() => {
    mockMemoryStore.clear();
    mockPlatformOS = 'ios';
    mockVersion = '2.2.5';
    mockNativeBuild = '129';
    mockMinBuildRow = { data: null, error: null };
    mockConfigKeysRead.length = 0;
    mockOpenURL.mockReset();
    mockOpenURL.mockResolvedValue(true);
    (global as any).fetch = undefined;
    (global as any).__DEV__ = false;
});

afterEach(() => {
    (global as any).__DEV__ = ORIGINAL_DEV;
});

describe('compareVersions', () => {
    it('treats identical versions as equal', () => {
        expect(compareVersions('2.2.5', '2.2.5')).toBe(0);
    });

    it('reports the second arg newer', () => {
        expect(compareVersions('2.2.5', '2.2.6')).toBe(-1);
    });

    it('reports the first arg newer', () => {
        expect(compareVersions('2.3.0', '2.2.9')).toBe(1);
    });

    it('treats a missing trailing segment as 0 ("2.2" vs "2.2.5")', () => {
        expect(compareVersions('2.2', '2.2.5')).toBe(-1);
        expect(compareVersions('2.2.5', '2.2')).toBe(1);
        expect(compareVersions('2.2', '2.2.0')).toBe(0);
    });

    it('tolerates a leading "v"', () => {
        expect(compareVersions('v2.2.5', '2.2.6')).toBe(-1);
        expect(compareVersions('2.2.6', 'V2.2.6')).toBe(0);
    });

    it('treats empty input as equal (fails closed)', () => {
        expect(compareVersions('', '2.2.5')).toBe(0);
        expect(compareVersions('2.2.5', '')).toBe(0);
        expect(compareVersions('', '')).toBe(0);
    });

    it('treats garbage input as equal (fails closed)', () => {
        expect(compareVersions('abc', '2.2.5')).toBe(0);
        expect(compareVersions('2.2.5', 'not-a-version')).toBe(0);
        expect(compareVersions('2.2.x', '2.2.5')).toBe(0);
    });

    it('tolerates leading zeros in segments', () => {
        expect(compareVersions('2.02.5', '2.2.5')).toBe(0);
        expect(compareVersions('2.02.6', '2.2.5')).toBe(1);
    });
});

describe('shouldShowUpdateBanner', () => {
    const now = 1_700_000_000_000;

    it('shows when installed is behind the store and never dismissed', () => {
        expect(shouldShowUpdateBanner({
            installedVersion: '2.2.4',
            storeVersion: '2.2.5',
            dismissal: null,
            now,
        })).toBe(true);
    });

    it('never shows when installed equals the store version', () => {
        expect(shouldShowUpdateBanner({
            installedVersion: '2.2.5',
            storeVersion: '2.2.5',
            dismissal: null,
            now,
        })).toBe(false);
    });

    it('never shows when installed is newer than the store (dev/TestFlight)', () => {
        expect(shouldShowUpdateBanner({
            installedVersion: '2.3.0',
            storeVersion: '2.2.5',
            dismissal: null,
            now,
        })).toBe(false);
    });

    it('stays hidden inside the 1-day dismissal window for the same store version', () => {
        expect(shouldShowUpdateBanner({
            installedVersion: '2.2.4',
            storeVersion: '2.2.5',
            dismissal: { version: '2.2.5', dismissedAt: now - (DAY_MS - 60_000) },
            now,
        })).toBe(false);
    });

    it('re-shows a day after the dismissal: we want everyone on the latest build', () => {
        expect(shouldShowUpdateBanner({
            installedVersion: '2.2.4',
            storeVersion: '2.2.5',
            dismissal: { version: '2.2.5', dismissedAt: now - DAY_MS - 1 },
            now,
        })).toBe(true);
    });

    it('resets a dismissal immediately when a newer store version appears', () => {
        expect(shouldShowUpdateBanner({
            installedVersion: '2.2.4',
            storeVersion: '2.2.6',
            dismissal: { version: '2.2.5', dismissedAt: now - 1000 },
            now,
        })).toBe(true);
    });

    it('fails closed with no store version', () => {
        expect(shouldShowUpdateBanner({
            installedVersion: '2.2.4',
            storeVersion: '',
            dismissal: null,
            now,
        })).toBe(false);
    });
});

describe('getUpdateAvailability', () => {
    function mockFetchOnce(version: string | null, ok = true) {
        (global as any).fetch = jest.fn(async () => ({
            ok,
            json: async () => (version ? { results: [{ version }] } : { results: [] }),
        }));
    }

    it('never shows the nudge card on Android (no store lookup there), and never fetches iTunes', async () => {
        mockPlatformOS = 'android';
        mockFetchOnce('2.2.9');
        const result = await getUpdateAvailability();
        expect(result).toEqual({ visible: false, blocking: false, storeVersion: null, minSupportedBuild: null });
        expect((global as any).fetch).not.toHaveBeenCalled();
    });

    it('is never visible on web', async () => {
        mockPlatformOS = 'web';
        mockMinBuildRow = { data: { value: '999' }, error: null };
        mockFetchOnce('2.2.9');
        const result = await getUpdateAvailability();
        expect(result).toEqual({ visible: false, blocking: false, storeVersion: null, minSupportedBuild: null });
        expect(mockConfigKeysRead).toEqual([]);
    });

    it('is visible on iOS when the store is ahead of the installed version', async () => {
        mockVersion = '2.2.4';
        mockFetchOnce('2.2.5');
        const result = await getUpdateAvailability();
        expect(result).toEqual({ visible: true, blocking: false, storeVersion: '2.2.5', minSupportedBuild: null });
        expect((global as any).fetch).toHaveBeenCalledWith(
            expect.stringMatching(/itunes\.apple\.com\/lookup\?id=6760971684&country=us/),
            expect.anything(),
        );
    });

    it('is not visible when the installed version matches or beats the store', async () => {
        mockVersion = '2.2.5';
        mockFetchOnce('2.2.5');
        const result = await getUpdateAvailability();
        expect(result).toEqual({ visible: false, blocking: false, storeVersion: '2.2.5', minSupportedBuild: null });
    });

    it('fails closed when the network call throws', async () => {
        mockVersion = '2.2.4';
        (global as any).fetch = jest.fn(async () => { throw new Error('network down'); });
        const result = await getUpdateAvailability();
        expect(result).toEqual({ visible: false, blocking: false, storeVersion: null, minSupportedBuild: null });
    });

    it('respects a stored dismissal for the same store version', async () => {
        mockVersion = '2.2.4';
        mockFetchOnce('2.2.5');
        await dismissUpdateBanner('2.2.5');
        const result = await getUpdateAvailability();
        expect(result).toEqual({ visible: false, blocking: false, storeVersion: '2.2.5', minSupportedBuild: null });
    });
});

describe('isBuildBlocked', () => {
    it('blocks only when the installed build is strictly below the minimum', () => {
        expect(isBuildBlocked(128, 129)).toBe(true);
        expect(isBuildBlocked(1, 129)).toBe(true);
    });

    it('does not block at or above the minimum', () => {
        expect(isBuildBlocked(129, 129)).toBe(false);
        expect(isBuildBlocked(130, 129)).toBe(false);
    });

    it('fails open when either side is missing', () => {
        expect(isBuildBlocked(null, 129)).toBe(false);
        expect(isBuildBlocked(128, null)).toBe(false);
        expect(isBuildBlocked(null, null)).toBe(false);
    });

    it('fails open on NaN, zero, negative and fractional values', () => {
        expect(isBuildBlocked(NaN, 129)).toBe(false);
        expect(isBuildBlocked(128, NaN)).toBe(false);
        expect(isBuildBlocked(0, 129)).toBe(false);
        expect(isBuildBlocked(128, 0)).toBe(false);
        expect(isBuildBlocked(-1, 129)).toBe(false);
        expect(isBuildBlocked(128, -129)).toBe(false);
        expect(isBuildBlocked(128.5, 129)).toBe(false);
        expect(isBuildBlocked(128, 129.5)).toBe(false);
    });
});

describe('currentNativeBuild', () => {
    it('reads a plain integer CFBundleVersion', () => {
        mockNativeBuild = '131';
        expect(currentNativeBuild()).toBe(131);
    });

    it('refuses a dotted CFBundleVersion instead of reading "2.2.6" as build 2', () => {
        mockNativeBuild = '2.2.6';
        expect(currentNativeBuild()).toBeNull();
    });
});

describe('getMinSupportedBuild', () => {
    it('never reads the floor in a dev build, so a simulator cannot be walled', async () => {
        (global as any).__DEV__ = true;
        mockMinBuildRow = { data: { value: '999' }, error: null };
        expect(await getMinSupportedBuild()).toBeNull();
    });

    it('reads the app_config row and accepts a numeric string in jsonb', async () => {
        mockMinBuildRow = { data: { value: '129' }, error: null };
        expect(await getMinSupportedBuild()).toBe(129);
    });

    it('accepts a plain number in jsonb', async () => {
        mockMinBuildRow = { data: { value: 140 }, error: null };
        expect(await getMinSupportedBuild()).toBe(140);
    });

    it('fails open on an error, a missing row or a garbage value', async () => {
        mockMinBuildRow = { data: null, error: { message: 'boom' } };
        expect(await getMinSupportedBuild()).toBeNull();
        mockMemoryStore.clear();
        mockMinBuildRow = { data: null, error: null };
        expect(await getMinSupportedBuild()).toBeNull();
        mockMemoryStore.clear();
        mockMinBuildRow = { data: { value: 'nope' }, error: null };
        expect(await getMinSupportedBuild()).toBeNull();
    });

    it('reads the iOS row on iOS', async () => {
        mockMinBuildRow = { data: { value: '154' }, error: null };
        expect(await getMinSupportedBuild()).toBe(154);
        expect(mockConfigKeysRead).toEqual([MIN_IOS_BUILD_CONFIG_KEY]);
    });

    it('reads the Android row on Android, never the iOS one', async () => {
        mockPlatformOS = 'android';
        mockMinBuildRow = { data: { value: 28 }, error: null };
        expect(await getMinSupportedBuild()).toBe(28);
        expect(mockConfigKeysRead).toEqual([MIN_ANDROID_BUILD_CONFIG_KEY]);
    });

    it('keeps the two platforms in separate caches', async () => {
        // An iOS build number (154) cached under the Android key would wall every
        // Android versionCode (27) — the caches must never be shared.
        mockMinBuildRow = { data: { value: '154' }, error: null };
        expect(await getMinSupportedBuild()).toBe(154);
        mockPlatformOS = 'android';
        mockMinBuildRow = { data: null, error: null };
        expect(await getMinSupportedBuild()).toBeNull();
    });

    it('is null on web', async () => {
        mockPlatformOS = 'web';
        mockMinBuildRow = { data: { value: '129' }, error: null };
        expect(await getMinSupportedBuild()).toBeNull();
    });

    it('never reads the Android floor in a dev build either', async () => {
        (global as any).__DEV__ = true;
        mockPlatformOS = 'android';
        mockMinBuildRow = { data: { value: '999' }, error: null };
        expect(await getMinSupportedBuild()).toBeNull();
    });
});

describe('getUpdateAvailability — blocking wall', () => {
    it('blocks a build below the server minimum even after a dismissal', async () => {
        // The exact situation the wall exists for: the user dismissed the
        // nudge banner for this store version, and their build can still never
        // receive a fix. A dismissal must not be able to suppress the wall.
        mockVersion = '2.2.3';
        mockNativeBuild = '120';
        mockMinBuildRow = { data: { value: '129' }, error: null };
        (global as any).fetch = jest.fn(async () => ({
            ok: true,
            json: async () => ({ results: [{ version: '2.2.6' }] }),
        }));
        await dismissUpdateBanner('2.2.6');

        const result = await getUpdateAvailability();
        expect(result.blocking).toBe(true);
        expect(result.visible).toBe(true);
        expect(result.minSupportedBuild).toBe(129);
    });

    it('does not block a build at the minimum', async () => {
        mockVersion = '2.2.6';
        mockNativeBuild = '129';
        mockMinBuildRow = { data: { value: '129' }, error: null };
        (global as any).fetch = jest.fn(async () => ({
            ok: true,
            json: async () => ({ results: [{ version: '2.2.6' }] }),
        }));
        const result = await getUpdateAvailability();
        expect(result).toEqual({
            visible: false,
            blocking: false,
            storeVersion: '2.2.6',
            minSupportedBuild: 129,
        });
    });

    it('does not block when the config row is unreadable (fails open)', async () => {
        mockVersion = '2.2.3';
        mockNativeBuild = '120';
        mockMinBuildRow = { data: null, error: { message: 'offline' } };
        (global as any).fetch = jest.fn(async () => ({
            ok: true,
            json: async () => ({ results: [{ version: '2.2.6' }] }),
        }));
        const result = await getUpdateAvailability();
        expect(result.blocking).toBe(false);
        expect(result.minSupportedBuild).toBeNull();
    });
});

describe('minBuildConfigKeyFor', () => {
    it('maps each platform to its own row, and web to none', () => {
        expect(minBuildConfigKeyFor('ios')).toBe('min_supported_ios_build');
        expect(minBuildConfigKeyFor('android')).toBe('min_supported_android_version_code');
        expect(minBuildConfigKeyFor('web')).toBeNull();
    });
});

describe('getUpdateAvailability — Android blocking wall', () => {
    beforeEach(() => {
        mockPlatformOS = 'android';
        mockVersion = '2.3.5';
        mockNativeBuild = '27'; // versionCode of 2.3.5
        (global as any).fetch = jest.fn(async () => { throw new Error('must not fetch iTunes on Android'); });
    });

    it('walls a versionCode below the server minimum', async () => {
        mockMinBuildRow = { data: { value: '28' }, error: null };
        const result = await getUpdateAvailability();
        expect(result).toEqual({ visible: true, blocking: true, storeVersion: null, minSupportedBuild: 28 });
        expect((global as any).fetch).not.toHaveBeenCalled();
    });

    it('does not wall at or above the minimum', async () => {
        mockMinBuildRow = { data: { value: '27' }, error: null };
        expect(await getUpdateAvailability()).toEqual({ visible: false, blocking: false, storeVersion: null, minSupportedBuild: 27 });
    });

    it('fails open with no row (the state before the migration is applied)', async () => {
        mockMinBuildRow = { data: null, error: null };
        expect(await getUpdateAvailability()).toEqual({ visible: false, blocking: false, storeVersion: null, minSupportedBuild: null });
    });

    it('fails open on a read error, a garbage value, zero or a negative', async () => {
        for (const row of [
            { data: null, error: { message: 'offline' } },
            { data: { value: 'soon' }, error: null },
            { data: { value: 0 }, error: null },
            { data: { value: -5 }, error: null },
            { data: { value: 27.5 }, error: null },
            { data: { value: '2.3.6' }, error: null },
        ]) {
            mockMemoryStore.clear();
            mockMinBuildRow = row;
            const result = await getUpdateAvailability();
            expect(result.blocking).toBe(false);
            expect(result.visible).toBe(false);
        }
    });

    it('fails open when the versionCode cannot be read', async () => {
        mockMinBuildRow = { data: { value: '999' }, error: null };
        mockNativeBuild = null;
        expect((await getUpdateAvailability()).blocking).toBe(false);
        mockMemoryStore.clear();
        mockNativeBuild = '2.3.5';
        expect((await getUpdateAvailability()).blocking).toBe(false);
    });

    it('releases the wall when the floor is lowered (after the 1 h cache)', async () => {
        mockMinBuildRow = { data: { value: '28' }, error: null };
        expect((await getUpdateAvailability()).blocking).toBe(true);
        mockMinBuildRow = { data: { value: '24' }, error: null };
        mockMemoryStore.clear(); // what the hour does
        expect((await getUpdateAvailability()).blocking).toBe(false);
    });

    it('never walls a dev build', async () => {
        (global as any).__DEV__ = true;
        mockMinBuildRow = { data: { value: '999' }, error: null };
        expect((await getUpdateAvailability()).blocking).toBe(false);
    });
});

describe('openStoreListing', () => {
    it('opens the App Store on iOS', async () => {
        await openStoreListing('ios');
        expect(mockOpenURL.mock.calls).toEqual([[APP_STORE_URL]]);
    });

    it('opens the Play Store app on Android', async () => {
        await openStoreListing('android');
        expect(mockOpenURL.mock.calls).toEqual([[PLAY_STORE_MARKET_URL]]);
        expect(PLAY_STORE_MARKET_URL).toBe('market://details?id=com.ammadd04.stashai');
    });

    it('falls back to the web listing when there is no Play Store app', async () => {
        mockOpenURL.mockImplementationOnce(async () => { throw new Error('No Activity found'); });
        await openStoreListing('android');
        expect(mockOpenURL.mock.calls).toEqual([[PLAY_STORE_MARKET_URL], [PLAY_STORE_URL]]);
        expect(PLAY_STORE_URL).toBe('https://play.google.com/store/apps/details?id=com.ammadd04.stashai');
    });

    it('never throws, even when nothing can open', async () => {
        mockOpenURL.mockImplementation(async () => { throw new Error('nope'); });
        await expect(openStoreListing('android')).resolves.toBeUndefined();
        await expect(openStoreListing('ios')).resolves.toBeUndefined();
    });
});

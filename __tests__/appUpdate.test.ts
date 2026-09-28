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
jest.mock('react-native', () => ({
    __esModule: true,
    Platform: {
        get OS() {
            return mockPlatformOS;
        },
    },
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
jest.mock('../lib/supabase', () => ({
    __esModule: true,
    supabase: {
        from: jest.fn(() => ({
            select: jest.fn(() => ({
                eq: jest.fn(() => ({
                    maybeSingle: jest.fn(async () => mockMinBuildRow),
                })),
            })),
        })),
    },
}));

import {
    compareVersions,
    dismissUpdateBanner,
    getMinSupportedBuild,
    getUpdateAvailability,
    isBuildBlocked,
    currentNativeBuild,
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

    it('is never visible on non-iOS platforms (no-op on web/Android)', async () => {
        mockPlatformOS = 'android';
        mockFetchOnce('2.2.9');
        const result = await getUpdateAvailability();
        expect(result).toEqual({ visible: false, blocking: false, storeVersion: null, minSupportedBuild: null });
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

    it('is null off iOS', async () => {
        mockPlatformOS = 'android';
        mockMinBuildRow = { data: { value: '129' }, error: null };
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

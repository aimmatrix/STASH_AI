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

import {
    compareVersions,
    dismissUpdateBanner,
    getUpdateAvailability,
    shouldShowUpdateBanner,
} from '../lib/appUpdate';

const DAY_MS = 24 * 60 * 60 * 1000;

beforeEach(() => {
    mockMemoryStore.clear();
    mockPlatformOS = 'ios';
    mockVersion = '2.2.5';
    (global as any).fetch = undefined;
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

    it('stays hidden inside the 7-day dismissal window for the same store version', () => {
        expect(shouldShowUpdateBanner({
            installedVersion: '2.2.4',
            storeVersion: '2.2.5',
            dismissal: { version: '2.2.5', dismissedAt: now - (6 * DAY_MS) },
            now,
        })).toBe(false);
    });

    it('re-shows once 7 days have passed since the dismissal', () => {
        expect(shouldShowUpdateBanner({
            installedVersion: '2.2.4',
            storeVersion: '2.2.5',
            dismissal: { version: '2.2.5', dismissedAt: now - (7 * DAY_MS) - 1 },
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
        expect(result).toEqual({ visible: false, storeVersion: null });
    });

    it('is visible on iOS when the store is ahead of the installed version', async () => {
        mockVersion = '2.2.4';
        mockFetchOnce('2.2.5');
        const result = await getUpdateAvailability();
        expect(result).toEqual({ visible: true, storeVersion: '2.2.5' });
        expect((global as any).fetch).toHaveBeenCalledWith(
            expect.stringMatching(/itunes\.apple\.com\/lookup\?id=6760971684&country=us/),
            expect.anything(),
        );
    });

    it('is not visible when the installed version matches or beats the store', async () => {
        mockVersion = '2.2.5';
        mockFetchOnce('2.2.5');
        const result = await getUpdateAvailability();
        expect(result).toEqual({ visible: false, storeVersion: '2.2.5' });
    });

    it('fails closed when the network call throws', async () => {
        mockVersion = '2.2.4';
        (global as any).fetch = jest.fn(async () => { throw new Error('network down'); });
        const result = await getUpdateAvailability();
        expect(result).toEqual({ visible: false, storeVersion: null });
    });

    it('respects a stored dismissal for the same store version', async () => {
        mockVersion = '2.2.4';
        mockFetchOnce('2.2.5');
        await dismissUpdateBanner('2.2.5');
        const result = await getUpdateAvailability();
        expect(result).toEqual({ visible: false, storeVersion: '2.2.5' });
    });
});

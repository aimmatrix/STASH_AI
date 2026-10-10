/**
 * The once-per-release "a new version is ready" prompt on Home.
 *
 *  - lib/softUpdatePrompt.ts: who sees it (a release build behind the latest store version),
 *    once per latest version, iOS from the store lookup and Android from app_config, and every
 *    failure reads as "do not show".
 * The component and the Home wiring are in softUpdatePromptUi.test.tsx.
 */

const mockStorage: Record<string, string> = {};
let mockStorageFails = false;
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn(async (k: string) => {
            if (mockStorageFails) throw new Error('storage down');
            return mockStorage[k] ?? null;
        }),
        setItem: jest.fn(async (k: string, v: string) => {
            if (mockStorageFails) throw new Error('storage down');
            mockStorage[k] = v;
        }),
    },
}));
jest.mock('expo-localization', () => ({ __esModule: true, getLocales: jest.fn(() => [{ regionCode: 'GB' }]) }));

let mockOS: 'ios' | 'android' | 'web' = 'ios';
jest.mock('react-native', () => ({
    __esModule: true,
    Platform: { get OS() { return mockOS; } },
}));

let mockInstalled = '2.3.0';
jest.mock('../lib/whatsNew', () => ({ __esModule: true, currentAppVersion: jest.fn(() => mockInstalled) }));

let mockStoreVersion: string | null = '2.3.2';
const mockGetStoreVersion = jest.fn(async () => mockStoreVersion);
jest.mock('../lib/appUpdate', () => ({
    __esModule: true,
    ...jest.requireActual('../lib/appUpdate'),
    getStoreVersion: () => mockGetStoreVersion(),
}));

let mockConfigRow: { data: unknown; error: unknown } = { data: null, error: null };
const mockFrom = jest.fn();
jest.mock('../lib/supabase', () => ({
    __esModule: true,
    supabase: {
        from: (...a: unknown[]) => {
            mockFrom(...a);
            return { select: () => ({ eq: () => ({ maybeSingle: async () => mockConfigRow }) }) };
        },
    },
}));

import { APP_STORE_URL } from '../lib/appUpdate';
import {
    ANDROID_LATEST_CONFIG_KEY,
    PLAY_STORE_URL,
    SOFT_UPDATE_PROMPTED_KEY,
    getAndroidLatestVersion,
    getSoftUpdatePrompt,
    listingUrlFor,
    markSoftUpdatePrompted,
    shouldShowSoftUpdatePrompt,
} from '../lib/softUpdatePrompt';

const ORIGINAL_DEV = (global as any).__DEV__;

beforeEach(() => {
    jest.clearAllMocks();
    for (const k of Object.keys(mockStorage)) delete mockStorage[k];
    mockStorageFails = false;
    mockOS = 'ios';
    mockInstalled = '2.3.0';
    mockStoreVersion = '2.3.2';
    mockConfigRow = { data: null, error: null };
    (global as any).__DEV__ = false; // Jest runs with __DEV__ = true; the prompt is release-only
});
afterAll(() => { (global as any).__DEV__ = ORIGINAL_DEV; });

describe('shouldShowSoftUpdatePrompt (pure)', () => {
    const base = { installedVersion: '2.3.0', latestVersion: '2.3.2', promptedVersion: null as string | null };

    it('shows when the build is behind and this latest version was never prompted', () => {
        expect(shouldShowSoftUpdatePrompt(base)).toBe(true);
    });

    it('does not repeat for the same latest version, but does once for the next release', () => {
        expect(shouldShowSoftUpdatePrompt({ ...base, promptedVersion: '2.3.2' })).toBe(false);
        expect(shouldShowSoftUpdatePrompt({ ...base, latestVersion: '2.3.3', promptedVersion: '2.3.2' })).toBe(true);
    });

    it.each([
        ['up to date', { ...base, installedVersion: '2.3.2' }],
        ['ahead of the store (TestFlight / internal)', { ...base, installedVersion: '2.3.4' }],
        ['installed unknown', { ...base, installedVersion: null }],
        ['latest unknown', { ...base, latestVersion: null }],
        ['garbage version', { ...base, latestVersion: 'abc' }],
    ])('does not show: %s', (_label, input) => {
        expect(shouldShowSoftUpdatePrompt(input)).toBe(false);
    });

    it('compares numerically, not as text', () => {
        expect(shouldShowSoftUpdatePrompt({ ...base, installedVersion: '2.3.10', latestVersion: '2.3.9' })).toBe(false);
        expect(shouldShowSoftUpdatePrompt({ ...base, installedVersion: '2.3.9', latestVersion: '2.3.10' })).toBe(true);
    });
});

describe('listingUrlFor', () => {
    it('sends iOS to the App Store, Android to Google Play, and nobody else anywhere', () => {
        expect(listingUrlFor('ios')).toBe(APP_STORE_URL);
        expect(listingUrlFor('android')).toBe(PLAY_STORE_URL);
        expect(PLAY_STORE_URL).toContain('id=com.ammadd04.stashai');
        expect(listingUrlFor('web')).toBeNull();
    });
});

describe('getSoftUpdatePrompt', () => {
    it('iOS: behind the store lookup shows the App Store listing', async () => {
        expect(await getSoftUpdatePrompt()).toEqual({ latestVersion: '2.3.2', url: APP_STORE_URL });
    });

    it('is once per latest version once stamped', async () => {
        await markSoftUpdatePrompted('2.3.2');
        expect(mockStorage[SOFT_UPDATE_PROMPTED_KEY]).toBe('2.3.2');
        expect(await getSoftUpdatePrompt()).toBeNull();
        mockStoreVersion = '2.3.3';
        expect(await getSoftUpdatePrompt()).toEqual({ latestVersion: '2.3.3', url: APP_STORE_URL });
    });

    it('never on a dev build, never on web', async () => {
        (global as any).__DEV__ = true;
        expect(await getSoftUpdatePrompt()).toBeNull();
        (global as any).__DEV__ = false;
        mockOS = 'web';
        expect(await getSoftUpdatePrompt()).toBeNull();
    });

    it('fails closed: store lookup down, version unreadable, storage failing', async () => {
        mockStoreVersion = null;
        expect(await getSoftUpdatePrompt()).toBeNull();
        mockStoreVersion = '2.3.2';
        mockInstalled = '';
        expect(await getSoftUpdatePrompt()).toBeNull();
        mockInstalled = '2.3.0';
        mockStorageFails = true; // an unreadable stamp must read as "already prompted"
        expect(await getSoftUpdatePrompt()).toBeNull();
        mockGetStoreVersion.mockRejectedValueOnce(new Error('boom'));
        mockStorageFails = false;
        expect(await getSoftUpdatePrompt()).toBeNull();
    });

    it('does not ask the store lookup anything when the stamp cannot be read', async () => {
        mockStorageFails = true;
        await getSoftUpdatePrompt();
        expect(mockGetStoreVersion).not.toHaveBeenCalled();
    });

    describe('Android', () => {
        beforeEach(() => { mockOS = 'android'; });

        it('uses the app_config row, not the iTunes lookup, and links to Google Play', async () => {
            mockConfigRow = { data: { value: '2.3.2' }, error: null };
            expect(await getSoftUpdatePrompt()).toEqual({ latestVersion: '2.3.2', url: PLAY_STORE_URL });
            expect(mockFrom).toHaveBeenCalledWith('app_config');
            expect(mockGetStoreVersion).not.toHaveBeenCalled();
            expect(ANDROID_LATEST_CONFIG_KEY).toBe('latest_android_version');
        });

        it('shows nothing when the row is missing, malformed or the read fails', async () => {
            for (const row of [{ data: null, error: null }, { data: { value: 232 }, error: null }, { data: { value: 'latest' }, error: null }, { data: null, error: { message: 'x' } }]) {
                mockConfigRow = row;
                for (const k of Object.keys(mockStorage)) delete mockStorage[k];
                expect(await getSoftUpdatePrompt()).toBeNull();
            }
        });

        it('caches the row for a day', async () => {
            mockConfigRow = { data: { value: '2.3.2' }, error: null };
            expect(await getAndroidLatestVersion()).toBe('2.3.2');
            mockConfigRow = { data: null, error: null };
            expect(await getAndroidLatestVersion()).toBe('2.3.2');
            expect(mockFrom).toHaveBeenCalledTimes(1);
        });
    });
});

/**
 * "What's New" version-gating tests (lib/whatsNew.ts).
 *
 * AsyncStorage is an in-memory map and expo-constants is mocked so the suite
 * never touches native modules. The mocked app version is mutable so we can
 * simulate an update between launches.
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

let mockVersion: string = '2.0.7';
jest.mock('expo-application', () => ({
    __esModule: true,
    get nativeApplicationVersion() {
        return mockVersion || null;
    },
}));
jest.mock('expo-constants', () => ({
    __esModule: true,
    default: {
        get expoConfig() {
            return { version: mockVersion };
        },
    },
}));

import {
    currentAppVersion,
    isWhatsNewDue,
    markWhatsNewSeen,
    resetWhatsNew,
} from '../lib/whatsNew';

beforeEach(() => {
    mockMemoryStore.clear();
    mockVersion = '2.0.7';
});

describe('isWhatsNewDue', () => {
    it('is due on first run (nothing seen yet)', async () => {
        await expect(isWhatsNewDue()).resolves.toBe(true);
    });

    it('is not due once the current version has been marked seen', async () => {
        await markWhatsNewSeen();
        await expect(isWhatsNewDue()).resolves.toBe(false);
    });

    it('becomes due again after the app version bumps', async () => {
        await markWhatsNewSeen();
        await expect(isWhatsNewDue()).resolves.toBe(false);
        mockVersion = '2.0.8';
        await expect(isWhatsNewDue()).resolves.toBe(true);
    });

    it('is never due when the version is unavailable (fails closed)', async () => {
        mockVersion = '';
        await expect(isWhatsNewDue()).resolves.toBe(false);
    });
});

describe('markWhatsNewSeen', () => {
    it('stores the current version', async () => {
        await markWhatsNewSeen();
        expect(mockMemoryStore.get('whats_new_last_seen_version')).toBe('2.0.7');
    });

    it('does nothing when there is no version', async () => {
        mockVersion = '';
        await markWhatsNewSeen();
        expect(mockMemoryStore.has('whats_new_last_seen_version')).toBe(false);
    });
});

describe('resetWhatsNew', () => {
    it('re-arms the deck for the current version', async () => {
        await markWhatsNewSeen();
        await expect(isWhatsNewDue()).resolves.toBe(false);
        await resetWhatsNew();
        await expect(isWhatsNewDue()).resolves.toBe(true);
    });
});

describe('currentAppVersion', () => {
    it('reads and trims the expo config version', async () => {
        mockVersion = '  2.1.0  ';
        expect(currentAppVersion()).toBe('2.1.0');
    });
});

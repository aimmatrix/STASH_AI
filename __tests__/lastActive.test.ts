/**
 * touchLastActive — writes last_active_at plus app_version/platform, throttled
 * to 6h, bypassed when the recorded version changes so an update is visible
 * immediately rather than up to six hours later.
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

let mockPlatformOS: 'ios' | 'android' | 'web' = 'ios';
jest.mock('react-native', () => ({
    Platform: {
        get OS() {
            return mockPlatformOS;
        },
    },
}));

let mockVersion = '2.2.5';
jest.mock('../lib/whatsNew', () => ({
    currentAppVersion: jest.fn(() => mockVersion),
}));

const mockUpdateCalls: unknown[] = [];
let mockFailFirstUpdate = false;
jest.mock('../lib/supabase', () => ({
    supabase: {
        from: () => ({
            update: (payload: unknown) => {
                mockUpdateCalls.push(payload);
                const error = mockFailFirstUpdate && mockUpdateCalls.length === 1
                    ? { message: 'column app_version does not exist' }
                    : null;
                return {
                    eq: () => Promise.resolve({ error }),
                };
            },
        }),
    },
}));

import { touchLastActive } from '../lib/lastActive';

beforeEach(() => {
    mockMemoryStore.clear();
    mockPlatformOS = 'ios';
    mockVersion = '2.2.5';
    mockUpdateCalls.length = 0;
    mockFailFirstUpdate = false;
});

describe('touchLastActive', () => {
    it('is a no-op on web and without a user id', async () => {
        mockPlatformOS = 'web';
        await touchLastActive('user-1');
        expect(mockUpdateCalls).toHaveLength(0);

        mockPlatformOS = 'ios';
        await touchLastActive(null);
        expect(mockUpdateCalls).toHaveLength(0);
    });

    it('writes last_active_at, app_version and platform on a first open', async () => {
        await touchLastActive('user-1');
        expect(mockUpdateCalls).toHaveLength(1);
        const payload = mockUpdateCalls[0] as { app_version: string; platform: string; last_active_at: string };
        expect(payload.app_version).toBe('2.2.5');
        expect(payload.platform).toBe('ios');
        expect(typeof payload.last_active_at).toBe('string');
    });

    it('throttles a second write within 6h for the same version', async () => {
        await touchLastActive('user-1');
        mockUpdateCalls.length = 0;
        await touchLastActive('user-1');
        expect(mockUpdateCalls).toHaveLength(0);
    });

    it('bypasses the throttle when the installed version has changed', async () => {
        await touchLastActive('user-1');
        mockUpdateCalls.length = 0;
        mockVersion = '2.2.6';
        await touchLastActive('user-1');
        expect(mockUpdateCalls).toHaveLength(1);
        expect((mockUpdateCalls[0] as { app_version: string }).app_version).toBe('2.2.6');
    });

    it('falls back to last_active_at only when the version columns are missing', async () => {
        mockFailFirstUpdate = true;
        await touchLastActive('user-1');
        expect(mockUpdateCalls).toHaveLength(2);
        expect(mockUpdateCalls[1]).toEqual({
            last_active_at: expect.any(String),
        });
    });
});

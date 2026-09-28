/**
 * __tests__/splashPrefs.test.ts
 *
 * Coverage for lib/splashPrefs.ts:
 *   - fresh storage (nothing written yet) -> 'full'
 *   - after markFullSplashSeen -> 'quick'
 *   - a rejecting AsyncStorage.getItem -> 'quick' (never block the launch)
 */

const asyncStore: Record<string, string> = {};
jest.mock('@react-native-async-storage/async-storage', () => ({
    __esModule: true,
    default: {
        getItem: jest.fn((k: string) => Promise.resolve(asyncStore[k] ?? null)),
        setItem: jest.fn((k: string, v: string) => {
            asyncStore[k] = v;
            return Promise.resolve();
        }),
    },
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { markFullSplashSeen, readSplashMode, SPLASH_SEEN_KEY } from '../lib/splashPrefs';

beforeEach(() => {
    for (const k of Object.keys(asyncStore)) delete asyncStore[k];
    jest.clearAllMocks();
});

it('reads full on fresh storage', async () => {
    await expect(readSplashMode()).resolves.toBe('full');
});

it('reads quick after markFullSplashSeen', async () => {
    await markFullSplashSeen();
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(SPLASH_SEEN_KEY, '1');
    await expect(readSplashMode()).resolves.toBe('quick');
});

it('reads quick when getItem rejects, never throwing', async () => {
    (AsyncStorage.getItem as jest.Mock).mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(readSplashMode()).resolves.toBe('quick');
});

it('reads quick when a hung getItem never resolves within the read timeout', async () => {
    jest.useFakeTimers();
    (AsyncStorage.getItem as jest.Mock).mockReturnValueOnce(new Promise(() => {}));
    const pending = readSplashMode();
    await jest.advanceTimersByTimeAsync(300);
    await expect(pending).resolves.toBe('quick');
    jest.useRealTimers();
});

it('markFullSplashSeen swallows a setItem rejection', async () => {
    (AsyncStorage.setItem as jest.Mock).mockRejectedValueOnce(new Error('storage full'));
    await expect(markFullSplashSeen()).resolves.toBeUndefined();
});

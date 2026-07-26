// Background-continuation policy for a Solon call.
//
// The subtle bit under test: solonCall's staysActiveInBackground probe is a
// MEANINGFUL capability check on iOS (expo-av throws without
// UIBackgroundModes:["audio"]) but a MEANINGLESS one on Android, where expo-av
// accepts it on every build while the OS still mutes the mic in the background.
// Trusting the probe alone would leave an Android call sitting in `listening`
// against a dead input stream until the no-speech tally hung up on the user.

import { Platform } from 'react-native';

import {
    canContinueCallInBackground,
    isCallForegroundServiceRunning,
    startCallForegroundService,
    stopCallForegroundService,
} from '../lib/solon/callForegroundService';

const mockStart = jest.fn(async (..._args: unknown[]) => {});
const mockStop = jest.fn(async (..._args: unknown[]) => {});

jest.mock('react-native-background-actions', () => ({
    __esModule: true,
    default: {
        start: (...args: unknown[]) => mockStart(...args),
        stop: (...args: unknown[]) => mockStop(...args),
    },
}));

function setPlatform(os: 'ios' | 'android') {
    Object.defineProperty(Platform, 'OS', { get: () => os, configurable: true });
}

beforeEach(async () => {
    mockStart.mockClear().mockResolvedValue(undefined);
    mockStop.mockClear().mockResolvedValue(undefined);
    // Reset module state between cases (the service holds a running flag).
    setPlatform('android');
    await stopCallForegroundService();
});

describe('canContinueCallInBackground', () => {
    it('is false whenever the audio session itself cannot survive backgrounding', async () => {
        setPlatform('ios');
        expect(canContinueCallInBackground(false)).toBe(false);
        setPlatform('android');
        expect(canContinueCallInBackground(false)).toBe(false);
    });

    it('trusts the probe on iOS — UIBackgroundModes is the real gate there', () => {
        setPlatform('ios');
        expect(canContinueCallInBackground(true)).toBe(true);
    });

    it('does NOT trust the probe alone on Android without the mic service', () => {
        setPlatform('android');
        // expo-av accepted staysActiveInBackground, but the mic is still muted
        // in the background — this is the case that must stay false.
        expect(isCallForegroundServiceRunning()).toBe(false);
        expect(canContinueCallInBackground(true)).toBe(false);
    });

    it('allows background calling on Android once the mic service is held', async () => {
        setPlatform('android');
        await startCallForegroundService();
        expect(isCallForegroundServiceRunning()).toBe(true);
        expect(canContinueCallInBackground(true)).toBe(true);
    });

    it('reverts to false after the service is released', async () => {
        setPlatform('android');
        await startCallForegroundService();
        await stopCallForegroundService();
        expect(canContinueCallInBackground(true)).toBe(false);
    });
});

describe('startCallForegroundService', () => {
    it('requests the microphone foreground service type', async () => {
        setPlatform('android');
        await startCallForegroundService();
        expect(mockStart).toHaveBeenCalledTimes(1);
        const options = mockStart.mock.calls[0]![1] as unknown as {
            foregroundServiceType?: string[];
        };
        // Without this the runtime asks for a plain dataSync service and the mic
        // stays muted — the entire point of the service.
        expect(options.foregroundServiceType).toEqual(['microphone']);
    });

    it('is a no-op on iOS', async () => {
        setPlatform('ios');
        await expect(startCallForegroundService()).resolves.toBe(false);
        expect(mockStart).not.toHaveBeenCalled();
    });

    it('is idempotent — a second start does not stack services', async () => {
        setPlatform('android');
        await startCallForegroundService();
        await startCallForegroundService();
        expect(mockStart).toHaveBeenCalledTimes(1);
    });

    it('degrades to foreground-only instead of throwing when the service is refused', async () => {
        setPlatform('android');
        mockStart.mockRejectedValueOnce(new Error('ForegroundServiceStartNotAllowedException'));
        await expect(startCallForegroundService()).resolves.toBe(false);
        expect(isCallForegroundServiceRunning()).toBe(false);
        // The call must carry on foreground-only, not die.
        expect(canContinueCallInBackground(true)).toBe(false);
    });
});

describe('stopCallForegroundService', () => {
    it('never throws when the native stop fails', async () => {
        setPlatform('android');
        await startCallForegroundService();
        mockStop.mockRejectedValueOnce(new Error('not running'));
        await expect(stopCallForegroundService()).resolves.toBeUndefined();
        // A failed stop must still clear local state, or the next call's start()
        // would short-circuit on a stale running flag and never hold the mic.
        expect(isCallForegroundServiceRunning()).toBe(false);
    });

    it('is safe to call without a prior start', async () => {
        setPlatform('android');
        await expect(stopCallForegroundService()).resolves.toBeUndefined();
        expect(mockStop).not.toHaveBeenCalled();
    });
});

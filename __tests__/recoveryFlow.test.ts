/**
 * Unit tests for the password-recovery in-progress flag (lib/recoveryFlow).
 *
 * This flag is the guard that stops a short-lived Supabase RECOVERY session
 * (verifyOtp / setSession) from being adopted by AuthContext as an app-wide
 * login. While it is set, AuthContext must keep `user` null so the navigator
 * doesn't remount the reset wizard and the protected-route guard can't drop the
 * user into the app without a password. See lib/recoveryFlow for the full why.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    beginPasswordRecovery,
    endPasswordRecovery,
    isPasswordRecoveryInProgress,
    consumeRecoveryPendingMarker,
} from '../lib/recoveryFlow';

beforeEach(async () => {
    // Module state is process-global; reset both the in-memory flag and the
    // durable marker between tests.
    endPasswordRecovery();
    await AsyncStorage.clear();
});

describe('recoveryFlow', () => {
    it('defaults to not in progress', () => {
        expect(isPasswordRecoveryInProgress()).toBe(false);
    });

    it('begin sets it, end clears it', () => {
        beginPasswordRecovery();
        expect(isPasswordRecoveryInProgress()).toBe(true);
        endPasswordRecovery();
        expect(isPasswordRecoveryInProgress()).toBe(false);
    });

    it('begin is idempotent', () => {
        beginPasswordRecovery();
        beginPasswordRecovery();
        expect(isPasswordRecoveryInProgress()).toBe(true);
        endPasswordRecovery();
        expect(isPasswordRecoveryInProgress()).toBe(false);
    });

    it('end is idempotent and safe before any begin', () => {
        endPasswordRecovery();
        endPasswordRecovery();
        expect(isPasswordRecoveryInProgress()).toBe(false);
    });
});

describe('recoveryFlow durable marker (survives a process kill)', () => {
    it('begin writes a durable marker that consume reads then clears', async () => {
        beginPasswordRecovery();
        // First consume sees the marker (the killed-mid-flow signal)...
        await expect(consumeRecoveryPendingMarker()).resolves.toBe(true);
        // ...and it is one-shot: a second consume sees nothing.
        await expect(consumeRecoveryPendingMarker()).resolves.toBe(false);
    });

    it('end clears the durable marker so a completed flow is not flagged on restart', async () => {
        beginPasswordRecovery();
        endPasswordRecovery();
        // Give the fire-and-forget removeItem a tick to settle.
        await Promise.resolve();
        await expect(consumeRecoveryPendingMarker()).resolves.toBe(false);
    });

    it('consume returns false when no flow ever started', async () => {
        await expect(consumeRecoveryPendingMarker()).resolves.toBe(false);
    });
});

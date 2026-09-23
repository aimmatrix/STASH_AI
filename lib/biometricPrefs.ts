import AsyncStorage from '@react-native-async-storage/async-storage';

// User preference for Face ID / Touch ID vault lock.
// Default = true (lock when hardware available) to preserve existing behaviour
// for users who upgraded from a previous build. New users can turn it off
// from Profile → Preferences.
const BIOMETRIC_LOCK_KEY = 'biometric_lock_enabled';

const listeners = new Set<(enabled: boolean) => void>();

export async function getBiometricLockEnabled(): Promise<boolean> {
    try {
        const v = await AsyncStorage.getItem(BIOMETRIC_LOCK_KEY);
        // null (unset) → default to true so the vault keeps working for existing users
        return v === null ? true : v === '1';
    } catch {
        return true;
    }
}

/**
 * 'on' / 'off' = chosen in Profile → Preferences; 'default' = never chosen.
 * The vault treats 'default' as on, except during a quiet start
 * (lib/vaultLockPolicy.ts). A read error reads as 'default'.
 */
export type BiometricLockSetting = 'on' | 'off' | 'default';

export async function getBiometricLockSetting(): Promise<BiometricLockSetting> {
    try {
        const v = await AsyncStorage.getItem(BIOMETRIC_LOCK_KEY);
        if (v === null) return 'default';
        return v === '1' ? 'on' : 'off';
    } catch {
        return 'default';
    }
}

export async function setBiometricLockEnabled(enabled: boolean): Promise<void> {
    try {
        await AsyncStorage.setItem(BIOMETRIC_LOCK_KEY, enabled ? '1' : '0');
        listeners.forEach((cb) => cb(enabled));
    } catch {
        // ignore
    }
}

export function onBiometricLockChange(cb: (enabled: boolean) => void): () => void {
    listeners.add(cb);
    return () => listeners.delete(cb);
}

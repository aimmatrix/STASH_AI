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

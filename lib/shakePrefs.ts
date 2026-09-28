import AsyncStorage from '@react-native-async-storage/async-storage';

// Whether the user has opted into shake-to-log-expense. Default = false
// (disabled) so users don't get spammed with notifications every time they
// move their phone. They opt in from the Profile tab. (The 30% "Enable shake
// to add?" overlay on the log sheet was removed on 2026-09-28: it sat on top
// of the one thing we ask new users to do.)
const SHAKE_ENABLED_KEY = 'shake_to_log_enabled';

const listeners = new Set<(enabled: boolean) => void>();

export async function getShakeEnabled(): Promise<boolean> {
    try {
        const v = await AsyncStorage.getItem(SHAKE_ENABLED_KEY);
        return v === '1';
    } catch {
        return false;
    }
}

export async function setShakeEnabled(enabled: boolean): Promise<void> {
    try {
        await AsyncStorage.setItem(SHAKE_ENABLED_KEY, enabled ? '1' : '0');
        listeners.forEach((cb) => cb(enabled));
    } catch {
        // ignore
    }
}

export function onShakeEnabledChange(cb: (enabled: boolean) => void): () => void {
    listeners.add(cb);
    return () => listeners.delete(cb);
}

import AsyncStorage from '@react-native-async-storage/async-storage';

// Whether the user has opted into shake-to-log-expense. Default = false
// (disabled) so users don't get spammed with notifications every time they
// move their phone. They opt-in from the Profile tab or via the one-time
// prompt shown when logging an expense manually.
const SHAKE_ENABLED_KEY = 'shake_to_log_enabled';
const SHAKE_PROMPT_SHOWN_KEY = 'shake_prompt_shown';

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

export async function hasShownShakePrompt(): Promise<boolean> {
    try {
        return (await AsyncStorage.getItem(SHAKE_PROMPT_SHOWN_KEY)) === '1';
    } catch {
        return true; // Fail safe — don't spam
    }
}

export async function markShakePromptShown(): Promise<void> {
    try {
        await AsyncStorage.setItem(SHAKE_PROMPT_SHOWN_KEY, '1');
    } catch {
        // ignore
    }
}

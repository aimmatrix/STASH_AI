import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = '@stashai:pending_referral_redemption:';
export const REDEMPTION_TTL_MS = 10 * 60 * 1000;
export type PendingRedemption = { userId: string; openedAt: number; wasPro: boolean };

// Only the server-linked invitation writes this, before opening Apple. No URL/code.
export async function savePendingRedemption(userId: string, wasPro: boolean): Promise<void> {
    await AsyncStorage.setItem(PREFIX + userId, JSON.stringify({ userId, openedAt: Date.now(), wasPro }));
}
export async function clearPendingRedemption(userId: string): Promise<void> {
    await AsyncStorage.removeItem(PREFIX + userId).catch(() => {});
}
export async function clearAllPendingRedemptions(): Promise<void> {
    try {
        const keys = (await AsyncStorage.getAllKeys()).filter(key => key.startsWith(PREFIX));
        if (keys.length) await AsyncStorage.multiRemove(keys);
    } catch { /* best effort sign-out cleanup; identity and TTL also gate reads */ }
}
export async function readPendingRedemption(userId: string): Promise<PendingRedemption | null> {
    try {
        const raw = await AsyncStorage.getItem(PREFIX + userId);
        if (!raw) return null;
        const pending = JSON.parse(raw) as PendingRedemption;
        const age = Date.now() - pending.openedAt;
        if (pending.userId === userId && typeof pending.wasPro === 'boolean'
            && Number.isFinite(age) && age >= 0 && age < REDEMPTION_TTL_MS) return pending;
    } catch { /* corrupt/unavailable storage must not block the app */ }
    await clearPendingRedemption(userId);
    return null;
}

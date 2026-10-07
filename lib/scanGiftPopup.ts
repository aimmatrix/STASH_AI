/**
 * The one-time "you've got 1 free scan" gift popup (components/ScanGiftPopup).
 *
 * Every non-Pro account already gets one lifetime screenshot scan from the
 * server (lib/scanAllowance.ts, hooks/useScanAccess). Nobody knew, so the popup
 * says so once, on Home, and offers to use it. It owns no allowance of its own:
 * the server count decides who is eligible, this module only decides who has
 * already been told.
 *
 * Shown at most once per account: the seen-key is written when the popup is
 * SHOWN, not when it is actioned, so an ignored gift is not nagged about.
 * AsyncStorage only, every call wrapped: a storage failure reads as "already
 * seen" (no popup), never a crash and never a repeat.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export function scanGiftSeenKey(userId: string): string {
    return `scanGiftPopupSeen:v1:${userId}`;
}

/**
 * Pure: is there a free scan to gift right now? Pro users never see it, and
 * neither does anyone whose count is unknown (offline, still loading) or spent.
 */
export function hasScanToGift(access: { loading: boolean; isPro: boolean; freeLeft: number | null }): boolean {
    return !access.loading && !access.isPro && access.freeLeft !== null && access.freeLeft > 0;
}

/** True when this account was already shown the popup (or storage can't say). */
export async function hasSeenScanGift(userId: string): Promise<boolean> {
    try {
        return (await AsyncStorage.getItem(scanGiftSeenKey(userId))) === '1';
    } catch {
        return true;
    }
}

export async function markScanGiftSeen(userId: string): Promise<void> {
    try {
        await AsyncStorage.setItem(scanGiftSeenKey(userId), '1');
    } catch {
        // best-effort: worst case the gift is offered once more
    }
}

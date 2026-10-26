/**
 * The one-time "3 free scans" announcement (components/ScanGiftPopup).
 *
 * Accounts get a lifetime allowance of transaction screenshot scans from the
 * server (lib/scanAllowance.ts, hooks/useScanAccess). This module decides, as
 * pure functions, whether to tell a user about it, and persists the "already
 * told" acknowledgement per account.
 *
 * Rules:
 *  - Only a live server read may promise anything: cache-only / offline / loading
 *    defer. Pro (paid, promo, trial) and any member of the free-Pro pilot never see it. A server that has not rolled
 *    the 3-scan cap out yet (cap < 3) never triggers it.
 *  - Acknowledged = Not now / X / backdrop ('dismissed') or Try a scan ('acted').
 *    The local cache is written FIRST (suppresses immediately), then the server
 *    row; a failed server write stays `pendingSync` and is retried on later Home
 *    visits, at most MAX_SYNC_ATTEMPTS times. Nothing here blocks the UI.
 *  - `shownCount` only counts times the popup was actually visible. Two
 *    showings without an acknowledgement (app killed while open) count as
 *    acknowledged, so it can never loop.
 *  - Everything is keyed by user id: account A never suppresses account B.
 *  - Unknown is never "show": a failed server or storage read defers.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    markNudgeSeenChecked,
    readNudgeSeen,
    SCAN_ANNOUNCEMENT_NUDGE_KEY,
    type NudgeReason,
} from './featureNudges';

export const SCAN_ANNOUNCEMENT_CAMPAIGN = SCAN_ANNOUNCEMENT_NUDGE_KEY;
/** The server cap this announcement describes. Lower means the rollout is not live. */
export const SCAN_ANNOUNCEMENT_MIN_CAP = 3;
export const MAX_SYNC_ATTEMPTS = 5;
export const MAX_UNACKED_SHOWINGS = 2;

export type ScanAnnouncementVariant = 'unlocked' | 'remaining';

export interface ScanAnnouncement {
    variant: ScanAnnouncementVariant;
    remaining: number;
    cap: number;
}

export interface ScanAnnouncementAccess {
    loading: boolean;
    isPro: boolean;
    /** A member of the 14-day free-Pro pilot: free scans are not part of their story. */
    pilotMember?: boolean;
    freeLeft: number | null;
    cap: number | null;
    fromServer: boolean;
}

/** 'unknown' = the ack could not be read (storage or server failure): defer. */
export type ScanAnnouncementAck = 'acked' | 'not_acked' | 'unknown';

/** Pure: what, if anything, to announce right now. */
export function scanAnnouncementFor(
    access: ScanAnnouncementAccess,
    ack: ScanAnnouncementAck,
): ScanAnnouncement | null {
    if (access.loading || !access.fromServer || access.isPro || access.pilotMember) return null;
    if (ack !== 'not_acked') return null;
    const { freeLeft, cap } = access;
    if (freeLeft === null || freeLeft <= 0) return null;
    if (cap === null || cap < SCAN_ANNOUNCEMENT_MIN_CAP) return null;
    if (freeLeft > cap) return null;
    return { variant: freeLeft === cap ? 'unlocked' : 'remaining', remaining: freeLeft, cap };
}

// ── Persistence ─────────────────────────────────────────────────────────────

export interface ScanAnnouncementLocalState {
    acked: boolean;
    reason: NudgeReason | null;
    pendingSync: boolean;
    syncAttempts: number;
    shownCount: number;
}

const EMPTY_STATE: ScanAnnouncementLocalState = {
    acked: false,
    reason: null,
    pendingSync: false,
    syncAttempts: 0,
    shownCount: 0,
};

export function scanAnnouncementKey(userId: string): string {
    return `scanAnnouncement:v1:${userId}`;
}

/** null = storage unreadable (callers defer, never show). */
async function readState(userId: string): Promise<ScanAnnouncementLocalState | null> {
    try {
        const raw = await AsyncStorage.getItem(scanAnnouncementKey(userId));
        if (!raw) return { ...EMPTY_STATE };
        const p = JSON.parse(raw) as Partial<ScanAnnouncementLocalState>;
        const reason = p.reason === 'acted' || p.reason === 'dismissed' ? p.reason : null;
        return {
            acked: p.acked === true,
            reason,
            pendingSync: p.pendingSync === true,
            syncAttempts: typeof p.syncAttempts === 'number' ? p.syncAttempts : 0,
            shownCount: typeof p.shownCount === 'number' ? p.shownCount : 0,
        };
    } catch {
        return null;
    }
}

/**
 * Per-user serial queue for read-modify-write of the local state. "Shown" is
 * recorded when the popup appears and the ack when it is tapped; without this a
 * fast "Not now" could be overwritten by the slower "shown" write and lost.
 */
const queues = new Map<string, Promise<unknown>>();
function serial<T>(userId: string, task: () => Promise<T>): Promise<T> {
    const prev = queues.get(userId) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(task);
    const tail = next.catch(() => undefined);
    queues.set(userId, tail);
    void tail.then(() => {
        if (queues.get(userId) === tail) queues.delete(userId);
    });
    return next;
}

async function writeState(userId: string, state: ScanAnnouncementLocalState): Promise<boolean> {
    try {
        await AsyncStorage.setItem(scanAnnouncementKey(userId), JSON.stringify(state));
        return true;
    } catch {
        return false;
    }
}

/**
 * Has this account been told? Local cache first; when it says no, the server row
 * (so an ack from another device counts, and is cached). A failed read of either
 * is 'unknown', never 'not_acked'.
 */
export async function loadScanAnnouncementAck(userId: string): Promise<ScanAnnouncementAck> {
    if (!userId) return 'unknown';
    const local = await readState(userId);
    if (!local) return 'unknown';
    if (local.acked) return 'acked';
    if (local.shownCount >= MAX_UNACKED_SHOWINGS) {
        // Shown twice and never answered (killed while open): stop, and tell the server.
        await writeState(userId, { ...local, acked: true, reason: 'dismissed', pendingSync: true });
        return 'acked';
    }
    const server = await readNudgeSeen(userId, SCAN_ANNOUNCEMENT_CAMPAIGN);
    if (server === null) return 'unknown';
    if (server) {
        await writeState(userId, { ...local, acked: true, reason: 'dismissed', pendingSync: false });
        return 'acked';
    }
    return 'not_acked';
}

/** Call once the popup is actually VISIBLE (not when it was merely queued). */
export async function recordScanAnnouncementShown(userId: string): Promise<void> {
    if (!userId) return;
    return serial(userId, () => recordShownNow(userId));
}

async function recordShownNow(userId: string): Promise<void> {
    const local = await readState(userId);
    if (!local || local.acked) return;
    const shownCount = local.shownCount + 1;
    if (shownCount >= MAX_UNACKED_SHOWINGS) {
        await writeState(userId, { ...local, shownCount, acked: true, reason: 'dismissed', pendingSync: true });
        return;
    }
    await writeState(userId, { ...local, shownCount });
}

const syncing = new Set<string>();

async function pushToServer(userId: string, local: ScanAnnouncementLocalState): Promise<void> {
    const ok = await markNudgeSeenChecked(userId, SCAN_ANNOUNCEMENT_CAMPAIGN, local.reason ?? 'dismissed');
    // Re-read inside the queue so a concurrent local write is never clobbered.
    await serial(userId, async () => {
        const current = (await readState(userId)) ?? local;
        await writeState(userId, ok
            ? { ...current, acked: true, pendingSync: false }
            : { ...current, acked: true, pendingSync: true, syncAttempts: current.syncAttempts + 1 });
    });
}

/**
 * Acknowledge: local first (so the popup is suppressed immediately), then the
 * server. Never throws; a server failure leaves `pendingSync` for a later retry.
 */
export async function ackScanAnnouncement(userId: string, reason: NudgeReason): Promise<void> {
    if (!userId) return;
    try {
        const local = await serial(userId, async () => {
            const prev = (await readState(userId)) ?? { ...EMPTY_STATE };
            const next: ScanAnnouncementLocalState = { ...prev, acked: true, reason, pendingSync: true };
            await writeState(userId, next);
            return next;
        });
        if (syncing.has(userId)) return;
        syncing.add(userId);
        try {
            await pushToServer(userId, local);
        } finally {
            syncing.delete(userId);
        }
    } catch {
        // best-effort: the local ack already suppresses it
    }
}

/** Retry an unsynced ack on a later Home visit. Bounded, silent, never blocks. */
export async function syncPendingScanAnnouncement(userId: string): Promise<void> {
    if (!userId || syncing.has(userId)) return;
    try {
        const local = await readState(userId);
        if (!local || !local.acked || !local.pendingSync || local.syncAttempts >= MAX_SYNC_ATTEMPTS) return;
        syncing.add(userId);
        try {
            await pushToServer(userId, local);
        } finally {
            syncing.delete(userId);
        }
    } catch {
        // best-effort
    }
}

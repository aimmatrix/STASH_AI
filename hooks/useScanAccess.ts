/**
 * Can this user scan a screenshot right now? Pro, or a free scan left
 * (lib/scanAllowance.ts). Anonymous or signed-out users never can.
 *
 * `loading` stays true while Pro status is unread, and for non-Pro users
 * until the allowance has settled (a cache hit settles it; the live refresh
 * then overwrites). Offline with no cache settles with freeLeft = null.
 *
 * `cap` is the account's lifetime cap (3 today) and `fromServer` is true only
 * once the server itself has told this hook instance the count for the CURRENT
 * user id (a live read, or the count a scan response carried). A cached number
 * is shown but is not `fromServer`. The count is never derived by counting
 * scans on the device: after a scan the screen hands the server's own
 * `free_scan` numbers to `applyServerCount`, or calls `refresh()`.
 *
 * Effects key on the user id only (never the `user` object, which AuthContext
 * re-issues on token refresh), with an `alive` guard; every state write checks
 * the user id still matches, so account A's count is never shown for account B.
 *
 * Free Pro (the 14-day access pilot, P8): a member has no free-scan story at
 * all. During the free days scanning is simply included (no count, no label,
 * no "free scans left"); once it has ended — or before it has started — and the
 * server is enforcing, `canScan` is false with no count, so no screen promises
 * a scan the server would refuse and the scan-gift popup never fires
 * (`pilotMember` also tells scanAnnouncementFor to stay silent). With the pilot
 * off, or the account not in it, nothing here changes.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { useAccess } from '../context/accessValue';
import { applyServerScanAllowance, readCachedScanAllowance, readLiveScanAllowance } from '../lib/scanAllowance';

/** What a successful live re-read found: the server's own number, nothing cached. */
export interface ScanRefreshResult {
    freeLeft: number | null;
    cap: number | null;
}

export interface ScanAccess {
    loading: boolean;
    isPro: boolean;
    freeLeft: number | null;
    /** Lifetime free-scan cap for this account; null until known. */
    cap: number | null;
    /** True only after a live server read (or a server-provided count) for the current user. */
    fromServer: boolean;
    canScan: boolean;
    /** A member of the free-Pro pilot: there is no free-scan count to show and no gift to announce. */
    pilotMember: boolean;
    /**
     * Re-read the server. Resolves with the server-confirmed count when this
     * read reached it (so a caller holding a local stand-in, like the 402
     * ceiling, can let the server's number win), or null when it did not.
     */
    refresh: () => Promise<ScanRefreshResult | null>;
    /** Take the count a scan response carried (`free_scan`); the server's number, shown at once. */
    applyServerCount: (remaining: number, cap: number) => void;
}

interface Settled { userId: string; freeLeft: number | null; cap: number | null; fromServer: boolean }

export function useScanAccess(): ScanAccess {
    const { user } = useAuth();
    const userId = user?.id && user.is_anonymous !== true ? user.id : null;
    const { viewerIsPro, proStatusLoading } = useProStatus();
    const pilot = useAccess();
    const [settled, setSettled] = useState<Settled | null>(null);
    const userIdRef = useRef<string | null>(userId);
    userIdRef.current = userId;

    useEffect(() => {
        if (!userId) return;
        let alive = true;
        void (async () => {
            const cached = await readCachedScanAllowance(userId);
            if (!alive) return;
            if (cached) setSettled({ userId, freeLeft: cached.remaining, cap: cached.cap, fromServer: false });
            const { allowance, live } = await readLiveScanAllowance(userId);
            if (!alive) return;
            setSettled({
                userId,
                freeLeft: allowance ? allowance.remaining : null,
                cap: allowance ? allowance.cap : null,
                fromServer: live && allowance !== null,
            });
        })();
        return () => {
            alive = false;
        };
    }, [userId]);

    const refresh = useCallback(async (): Promise<ScanRefreshResult | null> => {
        if (!userId) return null;
        const { allowance, live } = await readLiveScanAllowance(userId);
        if (userIdRef.current !== userId) return null;
        setSettled((prev) => {
            // A failed re-read must not wipe a server-confirmed count with a
            // staler cache hit for the same user: keep what the server said last.
            if (!live && prev && prev.userId === userId && prev.fromServer) return prev;
            return {
                userId,
                freeLeft: allowance ? allowance.remaining : null,
                cap: allowance ? allowance.cap : null,
                fromServer: live && allowance !== null,
            };
        });
        return live && allowance ? { freeLeft: allowance.remaining, cap: allowance.cap } : null;
    }, [userId]);

    const applyServerCount = useCallback((remaining: number, cap: number) => {
        if (!userId) return;
        if (!Number.isFinite(remaining) || !Number.isFinite(cap)) return;
        const r = Math.max(0, Math.floor(remaining));
        const c = Math.max(0, Math.floor(cap));
        if (userIdRef.current !== userId) return;
        setSettled({ userId, freeLeft: Math.min(r, c), cap: c, fromServer: true });
        void applyServerScanAllowance(userId, { remaining: r, cap: c });
    }, [userId]);

    if (!userId) {
        return { loading: false, isPro: false, freeLeft: null, cap: null, fromServer: false, canScan: false, pilotMember: false, refresh, applyServerCount };
    }

    // The pilot decides first for a member of it.
    const pilotMember = pilot.enabled && (pilot.phase === 'active' || pilot.phase === 'ending_soon' || pilot.phase === 'expired' || pilot.phase === 'not_started');
    if (pilotMember) {
        const door = pilot.capabilities.premium;
        const included = pilot.phase === 'active' || pilot.phase === 'ending_soon';
        if (included || door === 'start' || door === 'subscribe') {
            return {
                loading: false,
                // Included during the free days; the server owns Pro status after.
                isPro: included || viewerIsPro,
                freeLeft: null,
                cap: null,
                fromServer: false,
                canScan: included || door === 'allow',
                pilotMember: true,
                refresh,
                applyServerCount,
            };
        }
    }

    const current = settled && settled.userId === userId ? settled : null;
    const isPro = viewerIsPro;
    const freeLeft = current ? current.freeLeft : null;
    return {
        loading: proStatusLoading || (!isPro && current === null),
        isPro,
        freeLeft,
        cap: current ? current.cap : null,
        fromServer: current ? current.fromServer : false,
        canScan: isPro || (freeLeft ?? 0) > 0,
        pilotMember,
        refresh,
        applyServerCount,
    };
}

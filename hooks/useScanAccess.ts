/**
 * Can this user scan a screenshot right now? Pro, or a free scan left
 * (lib/scanAllowance.ts). Anonymous or signed-out users never can.
 *
 * `loading` stays true while Pro status is unread, and for non-Pro users
 * until the allowance has settled (a cache hit settles it; the live refresh
 * then overwrites). Offline with no cache settles with freeLeft = null.
 *
 * Effects key on the user id only (never the `user` object, which AuthContext
 * re-issues on token refresh), with an `alive` guard.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useProStatus } from '../context/ProStatusContext';
import { readCachedScanAllowance, refreshScanAllowance } from '../lib/scanAllowance';

export interface ScanAccess {
    loading: boolean;
    isPro: boolean;
    freeLeft: number | null;
    /** The server's free-scan total (lifetime cap) from the same read; null when unknown. */
    cap: number | null;
    canScan: boolean;
    refresh: () => Promise<void>;
}

interface Settled { userId: string; freeLeft: number | null; cap: number | null }

export function useScanAccess(): ScanAccess {
    const { user } = useAuth();
    const userId = user?.id && user.is_anonymous !== true ? user.id : null;
    const { viewerIsPro, proStatusLoading } = useProStatus();
    const [settled, setSettled] = useState<Settled | null>(null);
    const userIdRef = useRef<string | null>(userId);
    userIdRef.current = userId;

    useEffect(() => {
        if (!userId) return;
        let alive = true;
        void (async () => {
            const cached = await readCachedScanAllowance(userId);
            if (!alive) return;
            if (cached) setSettled({ userId, freeLeft: cached.remaining, cap: cached.cap });
            const fresh = await refreshScanAllowance(userId);
            if (!alive) return;
            setSettled({ userId, freeLeft: fresh ? fresh.remaining : null, cap: fresh ? fresh.cap : null });
        })();
        return () => {
            alive = false;
        };
    }, [userId]);

    const refresh = useCallback(async () => {
        if (!userId) return;
        const fresh = await refreshScanAllowance(userId);
        if (userIdRef.current !== userId) return;
        setSettled({ userId, freeLeft: fresh ? fresh.remaining : null, cap: fresh ? fresh.cap : null });
    }, [userId]);

    if (!userId) {
        return { loading: false, isPro: false, freeLeft: null, cap: null, canScan: false, refresh };
    }

    const current = settled && settled.userId === userId ? settled : null;
    const isPro = viewerIsPro;
    const freeLeft = current ? current.freeLeft : null;
    const cap = current ? current.cap : null;
    return {
        loading: proStatusLoading || (!isPro && current === null),
        isPro,
        freeLeft,
        cap,
        canScan: isPro || (freeLeft ?? 0) > 0,
        refresh,
    };
}

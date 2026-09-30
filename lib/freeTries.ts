/**
 * One free try of each Pro action for free users (owner decision 2026-09-28,
 * after the all-Pro promo ends on 1 Oct): a Nearby search in Atlas and a Money
 * Scan of a statement, plus (2026-09-29) ONE lifetime Strategic Audit. The
 * server owns the counts and spends them; this module only reads what is left
 * through `get_free_tries()` so the app can show it.
 *
 * Any failure (network, RPC not deployed yet, empty or malformed row) reads as
 * null, and null means "show nothing": the app behaves exactly as it did before
 * free tries existed. Never throws.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from './supabase';

export interface FreeTries {
    nearby: number;
    statementScan: number;
    /**
     * The one free Strategic Audit. A database that predates the column has no
     * `audit_remaining`, and that reads as 0: the app must never offer a try the
     * server would refuse.
     */
    audit: number;
}

function toCount(v: unknown): number | null {
    const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
    return typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : null;
}

/** The caller's free tries left, or null when they can't be read. */
export async function fetchFreeTries(): Promise<FreeTries | null> {
    try {
        const { data, error } = await supabase.rpc('get_free_tries');
        if (error) return null;
        const row = (Array.isArray(data) ? data[0] : data) as Record<string, unknown> | null | undefined;
        if (!row || typeof row !== 'object') return null;
        const nearby = toCount(row.nearby_remaining);
        const statementScan = toCount(row.statement_scan_remaining);
        if (nearby === null || statementScan === null) return null;
        return { nearby, statementScan, audit: toCount(row.audit_remaining) ?? 0 };
    } catch {
        return null;
    }
}

export interface FreeTriesState {
    /** Null while loading, when disabled, or when the server can't say. */
    tries: FreeTries | null;
    /** True until the first read for this user settles (tries is null meanwhile). */
    loading: boolean;
    /** Re-read from the server. Resolves to what it read (null on failure). */
    refresh: () => Promise<FreeTries | null>;
    /** The server just spent this try: show 0 at once, before the re-read lands. */
    markSpent: (kind: keyof FreeTries) => void;
}

interface Settled { userId: string; tries: FreeTries | null }

/**
 * Free tries for the signed-in user. Pass `enabled` = "this user is resolved as
 * not Pro" so Pro users never make the call. Effects key on the user id only
 * (never the `user` object, which AuthContext re-issues on token refresh).
 * `refresh` and `markSpent` keep one identity for the screen's lifetime and
 * always act on the current user, so a stale closure can still call them.
 */
export function useFreeTries(enabled: boolean): FreeTriesState {
    const { user } = useAuth();
    const userId = enabled && user?.id && user.is_anonymous !== true ? user.id : null;
    const [settled, setSettled] = useState<Settled | null>(null);
    const userIdRef = useRef<string | null>(userId);
    userIdRef.current = userId;

    useEffect(() => {
        if (!userId) return;
        let alive = true;
        void fetchFreeTries().then((tries) => {
            if (alive) setSettled({ userId, tries });
        });
        return () => {
            alive = false;
        };
    }, [userId]);

    const refresh = useCallback(async () => {
        const id = userIdRef.current;
        if (!id) return null;
        const tries = await fetchFreeTries();
        if (userIdRef.current === id) setSettled({ userId: id, tries });
        return tries;
    }, []);

    const markSpent = useCallback((kind: keyof FreeTries) => {
        const id = userIdRef.current;
        if (!id) return;
        setSettled((prev) => (prev && prev.userId === id && prev.tries
            ? { userId: id, tries: { ...prev.tries, [kind]: 0 } }
            : prev));
    }, []);

    const isSettled = !!userId && !!settled && settled.userId === userId;
    const tries = isSettled ? settled.tries : null;
    return { tries, loading: !!userId && !isSettled, refresh, markSpent };
}

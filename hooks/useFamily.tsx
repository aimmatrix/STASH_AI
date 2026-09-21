/**
 * hooks/useFamily.tsx
 *
 * Single chokepoint for Family Chores data: active family links + chores
 * across them. Fetch-hook style mirrors hooks/useGoalInvites.ts; realtime
 * subscription mirrors hooks/useGoalChat.ts's channel-per-id idiom, except
 * the channel here is keyed by the viewer's own user id (RLS makes
 * server-side filtering by link membership impossible for postgres_changes,
 * so any INSERT/UPDATE on family_chores just triggers a debounced refetch).
 *
 * "Single chokepoint" was the intent but not the behaviour: this was a
 * per-screen hook, so each of the three family screens owned a private copy,
 * and a push does not unmount the parent — opening a chore or a monitor from
 * app/family/index.tsx left two live at once on the default path. Because the
 * topic is keyed on the viewer's own id rather than a route param, that is a
 * collision for ANY two concurrent mounts.
 *
 * supabase-js dedupes channel() BY TOPIC, so the second copy was handed the
 * FIRST one's RealtimeChannel, appended its bindings to that shared object, and
 * its subscribe() no-opped because the channel was no longer 'closed'. The
 * server then ACKed the join with fewer bindings than the client held, which
 * realtime-js treats as fatal ("mismatch between server and client bindings for
 * postgres changes"), and it errored the channel. Two mounted screens therefore
 * meant NO chore realtime at all, not two refetches — and whichever screen
 * unmounted first called removeChannel on the shared object, killing it for the
 * one still on display. It is now instantiated once by `FamilyProvider`.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { countActionable, fetchFamilyChores, fetchFamilyLinks, type FamilyChore, type FamilyLink, type FamilyRole } from '../lib/family';
import { setAppBadgeCount } from '../lib/notificationService';

const REFRESH_DEBOUNCE_MS = 500;

interface UseFamilyReturn {
    links: FamilyLink[];
    chores: FamilyChore[];
    loading: boolean;
    refresh: () => Promise<void>;
    myRole: FamilyRole | null;
    /**
     * True when the last completed refresh failed. Consumers must NOT render an
     * "you have no family" empty state while this is set — the data is unknown,
     * not empty.
     */
    error: boolean;
}

/**
 * The full family data layer. Instantiated exactly once by `FamilyProvider`
 * and shared through context.
 *
 * `enabled` exists so the fallback instance inside `useFamily()` can sit inert
 * when a provider is present. Hooks cannot be called conditionally, so the
 * fallback is always constructed; this flag stops it doing any work.
 */
function useFamilyStore(enabled: boolean): UseFamilyReturn {
    const { user } = useAuth();
    const userId = user?.id ?? null;

    const [links, setLinks] = useState<FamilyLink[]>([]);
    const [chores, setChores] = useState<FamilyChore[]>([]);
    const [loading, setLoading] = useState<boolean>(true);
    const [error, setError] = useState<boolean>(false);

    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    // Single-flight + generation guard (same class of fix as the dashboard's
    // af5a3c99): a pull-to-refresh and the 500ms realtime debounce can fire
    // together, and without these a stale resolve clobbers newer state and the
    // duplicated fetches thrash the RefreshControl.
    //   - inFlightRef holds the userId of the running refresh, so a concurrent
    //     refresh for the SAME account is dropped while an account switch is
    //     still allowed straight through.
    //   - generationRef makes any superseded resolve a no-op.
    const inFlightRef = useRef<string | null>(null);
    const generationRef = useRef(0);

    const refresh = useCallback(async () => {
        if (!enabled) return; // Inert fallback instance — a provider is supplying the real one.
        if (!userId) {
            setLinks([]);
            setChores([]);
            setError(false);
            setLoading(false);
            return;
        }
        if (inFlightRef.current === userId) return;
        inFlightRef.current = userId;
        const generation = ++generationRef.current;
        const isCurrent = () => mountedRef.current && generation === generationRef.current;

        setLoading(true);
        try {
            const fetchedLinks = await fetchFamilyLinks();
            const fetchedChores = await fetchFamilyChores(fetchedLinks.map((l) => l.id));
            if (!isCurrent()) return;
            // Commit links and chores together: publishing links first left a
            // render where a real family showed zero chores.
            setLinks(fetchedLinks);
            setChores(fetchedChores);
            setError(false);
            // Every load path (mount, pull, realtime, post-action) lands here,
            // so the icon badge tracks the same truth the screen shows.
            void setAppBadgeCount(countActionable(fetchedChores, userId));
        } catch {
            // KEEP the previous links/chores. A flaky refresh must never demote a
            // real family to the invite empty state — the screen gates that state
            // on `!error`.
            if (isCurrent()) setError(true);
        } finally {
            if (inFlightRef.current === userId) inFlightRef.current = null;
            if (isCurrent()) setLoading(false);
        }
    }, [enabled, userId]);

    // Initial load (and reload on account switch).
    useEffect(() => {
        void refresh();
    }, [refresh]);

    // Realtime subscription — debounced refetch on any chore INSERT/UPDATE.
    // No server-side filter is possible here (link membership isn't a column
    // on family_chores we can filter by in the channel), so every event just
    // triggers the same refresh() the mount effect uses.
    //
    // family_links changes are watched too, filtered to the viewer's own seat
    // (same two-filter idiom as useFriends): monitoring consent/decline/stop
    // and friend→family accepts are all UPDATEs on this table, and without
    // them the OTHER side's screen sat on "Waiting on {name}" until a manual
    // pull-to-refresh.
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => {
        if (!enabled || !userId) return;
        const debouncedRefresh = () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            debounceRef.current = setTimeout(() => {
                void refresh();
            }, REFRESH_DEBOUNCE_MS);
        };
        const channel = supabase
            .channel(`family-chores-${userId}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'family_chores' },
                debouncedRefresh,
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'family_chores' },
                debouncedRefresh,
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'family_links', filter: `parent_id=eq.${userId}` },
                debouncedRefresh,
            )
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'family_links', filter: `member_id=eq.${userId}` },
                debouncedRefresh,
            )
            // A status callback is what makes the failure above visible at all:
            // without one nothing throws and nothing logs, the chore list just
            // stops updating.
            .subscribe((status) => {
                if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
                    console.warn(`[useFamily] realtime ${status}`);
                }
            });
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            supabase.removeChannel(channel);
        };
    }, [enabled, userId, refresh]);

    const myRole = useMemo<FamilyRole | null>(() => {
        if (links.some((l) => l.myRole === 'parent')) return 'parent';
        if (links.some((l) => l.myRole === 'member')) return 'member';
        return null;
    }, [links]);

    return useMemo(
        () => ({ links, chores, loading, refresh, myRole, error }),
        [links, chores, loading, refresh, myRole, error],
    );
}

const FamilyContext = createContext<UseFamilyReturn | null>(null);

/**
 * Owns the single shared family instance. Mount once, above anything that reads
 * family links or chores.
 *
 * A root-mounted provider never unmounts, so unlike the old per-screen
 * instances its state does not die with the screen on sign-out. It does not
 * need its own auth listener for that: every piece of work here is keyed on
 * `userId` from AuthContext, which already nulls on SIGNED_OUT and changes on
 * an account switch, so the next account cannot be shown the previous one's
 * family. Keyed on the id, not the `user` object — AuthContext re-issues that
 * object on every TOKEN_REFRESHED.
 */
export function FamilyProvider({ children }: { children: React.ReactNode }) {
    const value = useFamilyStore(true);
    return <FamilyContext.Provider value={value}>{children}</FamilyContext.Provider>;
}

/**
 * Reads the shared family instance.
 *
 * Falls back to a private instance when no provider is mounted, so components
 * rendered in isolation (unit tests, storybook-style harnesses) keep working
 * exactly as they did before. In the app the provider is always present, so the
 * fallback stays inert and costs nothing.
 */
export function useFamily(): UseFamilyReturn {
    const shared = useContext(FamilyContext);
    const fallback = useFamilyStore(shared === null);
    return shared ?? fallback;
}

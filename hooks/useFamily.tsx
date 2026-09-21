/**
 * hooks/useFamily.tsx
 *
 * Single chokepoint for Family Chores data: active family links + chores
 * across them.
 *
 * SHARED, NOT PER-SCREEN. `FamilyProvider` mounts the one instance in
 * app/family/_layout.tsx and every screen in the family stack reads it through
 * context. This used to be a plain per-screen hook, which was fine only while
 * the hub was the sole consumer: pushing `chore/[id]` or `monitor/[linkId]`
 * does NOT unmount the hub, so opening either one put two instances on the
 * same realtime topic — and that does not give you two subscriptions, it
 * gives you none.
 *
 *   supabase-js dedupes `channel()` by topic, so the second instance received
 *   the SAME RealtimeChannel object, appended its four bindings to it, and its
 *   `subscribe()` was a no-op (the channel was no longer `closed`). The join
 *   payload had already been snapshotted with only the first instance's
 *   bindings, so the server ACKed four while the client now held eight; the
 *   reconciliation loop in realtime-js's join callback hits `undefined`,
 *   unsubscribes, and errors the channel with "mismatch between server and
 *   client bindings for postgres changes". Nothing here passes a status
 *   callback to `.subscribe()`, so it failed completely silently: open a chore
 *   and live chore updates were dead, not doubled. Separately, whichever
 *   screen closed first called `removeChannel` on the shared object and tore
 *   realtime down for the screen still mounted.
 *
 * The provider is scoped to the family stack rather than the root layout:
 * nothing outside app/family/ reads this hook, and the stack is a root-level
 * route (not a tab), so mounting it here keeps the fetch off the launch path
 * and lets the whole store unmount when the user leaves Family.
 *
 * The channel is keyed on the viewer's own user id (RLS makes server-side
 * filtering by link membership impossible for postgres_changes, so any
 * INSERT/UPDATE on family_chores just triggers a debounced refetch). That id
 * comes from AuthContext state, not an async getUser() inside the effect, so
 * teardown is deterministic.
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
 * The whole family data layer: fetch + realtime.
 *
 * `enabled` exists so the fallback instance inside `useFamily()` can sit inert
 * when a provider is present. Hooks cannot be called conditionally, so the
 * fallback is always constructed; this flag stops it doing any work — no
 * fetch, no channel.
 */
function useFamilyStore(enabled: boolean): UseFamilyReturn {
    const { user } = useAuth();
    // Key everything on the id STRING, never the `user` object: AuthContext
    // re-issues that object on every TOKEN_REFRESHED, which would restart the
    // fetch and re-open the channel on a timer.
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
        if (!enabled) return;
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
            // Warned about because the failure this whole file exists to
            // prevent is SILENT: nothing throws and nothing logs, the chore
            // list just stops updating. If a second owner ever reappears, this
            // is what says so.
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

export type FamilyApi = ReturnType<typeof useFamilyStore>;

const FamilyContext = createContext<FamilyApi | null>(null);

/**
 * Owns the single shared family instance. Mounted in app/family/_layout.tsx,
 * wrapping the <Stack> — so the hub and anything pushed on top of it (a chore,
 * a monitor screen) read the same store and share the one realtime channel.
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
 * exactly as they did before. Inside the family stack the provider is always
 * present, so the fallback stays inert and costs nothing.
 */
export function useFamily(): FamilyApi {
    const shared = useContext(FamilyContext);
    const fallback = useFamilyStore(shared === null);
    return shared ?? fallback;
}

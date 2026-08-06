/**
 * hooks/useFamily.ts
 *
 * Single chokepoint for Family Chores data: active family links + chores
 * across them. Fetch-hook style mirrors hooks/useGoalInvites.ts; realtime
 * subscription mirrors hooks/useGoalChat.ts's channel-per-id idiom, except
 * the channel here is keyed by the viewer's own user id (RLS makes
 * server-side filtering by link membership impossible for postgres_changes,
 * so any INSERT/UPDATE on family_chores just triggers a debounced refetch).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { fetchFamilyChores, fetchFamilyLinks, type FamilyChore, type FamilyLink, type FamilyRole } from '../lib/family';

const REFRESH_DEBOUNCE_MS = 500;

interface UseFamilyReturn {
    links: FamilyLink[];
    chores: FamilyChore[];
    loading: boolean;
    refresh: () => Promise<void>;
    myRole: FamilyRole | null;
}

export function useFamily(): UseFamilyReturn {
    const { user } = useAuth();
    const userId = user?.id ?? null;

    const [links, setLinks] = useState<FamilyLink[]>([]);
    const [chores, setChores] = useState<FamilyChore[]>([]);
    const [loading, setLoading] = useState<boolean>(true);

    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    const refresh = useCallback(async () => {
        if (!userId) {
            setLinks([]);
            setChores([]);
            setLoading(false);
            return;
        }
        setLoading(true);
        try {
            const fetchedLinks = await fetchFamilyLinks();
            if (!mountedRef.current) return;
            setLinks(fetchedLinks);

            const linkIds = fetchedLinks.map((l) => l.id);
            const fetchedChores = await fetchFamilyChores(linkIds);
            if (!mountedRef.current) return;
            setChores(fetchedChores);
        } finally {
            if (mountedRef.current) setLoading(false);
        }
    }, [userId]);

    // Initial load (and reload on account switch).
    useEffect(() => {
        void refresh();
    }, [refresh]);

    // Realtime subscription — debounced refetch on any chore INSERT/UPDATE.
    // No server-side filter is possible here (link membership isn't a column
    // on family_chores we can filter by in the channel), so every event just
    // triggers the same refresh() the mount effect uses.
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    useEffect(() => {
        if (!userId) return;
        const channel = supabase
            .channel(`family-chores-${userId}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'family_chores' },
                () => {
                    if (debounceRef.current) clearTimeout(debounceRef.current);
                    debounceRef.current = setTimeout(() => {
                        void refresh();
                    }, REFRESH_DEBOUNCE_MS);
                },
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'family_chores' },
                () => {
                    if (debounceRef.current) clearTimeout(debounceRef.current);
                    debounceRef.current = setTimeout(() => {
                        void refresh();
                    }, REFRESH_DEBOUNCE_MS);
                },
            )
            .subscribe();
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
            supabase.removeChannel(channel);
        };
    }, [userId, refresh]);

    const myRole = useMemo<FamilyRole | null>(() => {
        if (links.some((l) => l.myRole === 'parent')) return 'parent';
        if (links.some((l) => l.myRole === 'member')) return 'member';
        return null;
    }, [links]);

    return useMemo(
        () => ({ links, chores, loading, refresh, myRole }),
        [links, chores, loading, refresh, myRole],
    );
}

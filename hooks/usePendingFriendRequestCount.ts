// hooks/usePendingFriendRequestCount.ts
//
// Lightweight count-only fetcher for incoming pending friend requests. Used
// by the tab bar to render a red badge on the Friends tab. Subscribes to
// realtime changes on `friend_requests` so the badge updates as soon as a
// request lands, without the user needing to open the Friends tab.

import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export function usePendingFriendRequestCount() {
    const { user } = useAuth();
    const [count, setCount] = useState(0);

    const refresh = useCallback(async () => {
        if (!user?.id) {
            setCount(0);
            return;
        }
        const { count: c, error } = await supabase
            .from('friend_requests')
            .select('id', { count: 'exact', head: true })
            .eq('recipient_id', user.id)
            .eq('status', 'pending');
        if (!error) setCount(c ?? 0);
    }, [user?.id]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    useEffect(() => {
        if (!user?.id) return;
        const channel = supabase
            .channel(`friend_requests_count:${user.id}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'friend_requests',
                    filter: `recipient_id=eq.${user.id}`,
                },
                () => {
                    void refresh();
                },
            )
            .subscribe((status) => { if (status === 'SUBSCRIBED') void refresh(); });
        return () => {
            void supabase.removeChannel(channel);
        };
    }, [user?.id, refresh]);

    useEffect(() => {
        const subscription = AppState.addEventListener('change', state => {
            if (state === 'active') void refresh();
        });
        return () => subscription.remove();
    }, [refresh]);

    return { count, refresh };
}

// hooks/usePendingFriendRequestCount.ts
//
// Lightweight count-only fetcher for incoming pending friend requests. Used
// by the tab bar (red badge on Profile), Profile's Friends row and the Home
// friend-request card. Subscribes to realtime changes on `friend_requests` so
// the count updates as soon as a request lands, without opening Friends.
// Mounted three times at once, so the realtime topic is per instance: a shared
// topic makes supabase.channel() hand every mount one channel, and the first
// unmount kills realtime for the rest.

import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useInstanceTopic } from '../lib/realtimeTopic';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

export function usePendingFriendRequestCount() {
    const { user } = useAuth();
    const [count, setCount] = useState(0);
    const realtimeTopic = useInstanceTopic(`friend_requests_count:${user?.id ?? ''}`);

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
            .channel(realtimeTopic)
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
    }, [user?.id, refresh, realtimeTopic]);

    useEffect(() => {
        const subscription = AppState.addEventListener('change', state => {
            if (state === 'active') void refresh();
        });
        return () => subscription.remove();
    }, [refresh]);

    return { count, refresh };
}

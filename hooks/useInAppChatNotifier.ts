// hooks/useInAppChatNotifier.ts
// Fires a LOCAL notification (which the foreground handler renders as a
// banner) whenever a new goal_chat_message arrives via realtime AND the user
// is not currently on that goal's chat screen.
//
// This is the fallback that makes notifications visible on:
//   - iOS Simulator (cannot receive remote APNS pushes at all)
//   - Foreground app sessions where the OS already delivered a remote push
//     (the foreground handler still needs a notification object to display)

import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { usePathname } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';

interface MessageRow {
    id: string;
    goal_id: string;
    sender_id: string;
    body: string;
}

export function useInAppChatNotifier() {
    const { user } = useAuth();
    const pathname = usePathname();

    useEffect(() => {
        if (!user) return;

        const channel = supabase
            .channel(`inapp-chat-notifier-${user.id}`)
            .on(
                'postgres_changes',
                { event: 'INSERT', schema: 'public', table: 'goal_chat_messages' },
                async (payload) => {
                    const row = payload.new as MessageRow;
                    if (!row?.goal_id || !row.sender_id) return;
                    if (row.sender_id === user.id) return; // ignore my own messages

                    // Suppress if user is already viewing this goal chat.
                    if (pathname && pathname.includes(`/goal-chat/${row.goal_id}`)) return;

                    // Pull goal name + sender first name for a useful banner.
                    const [goalRes, profRes] = await Promise.all([
                        supabase.from('goals').select('name').eq('id', row.goal_id).maybeSingle(),
                        supabase.from('profiles').select('nickname, full_name, name').eq('id', row.sender_id).maybeSingle(),
                    ]);

                    const goalName = (goalRes.data as { name?: string } | null)?.name ?? 'Group chat';
                    const prof = profRes.data as { nickname?: string; full_name?: string; name?: string } | null;
                    const senderName =
                        (prof?.nickname && String(prof.nickname).trim()) ||
                        (prof?.full_name && String(prof.full_name).trim().split(/\s+/)[0]) ||
                        (prof?.name && String(prof.name).trim().split(/\s+/)[0]) ||
                        'Someone';

                    const bodyPreview = (row.body ?? '').slice(0, 140);

                    await Notifications.scheduleNotificationAsync({
                        content: {
                            title: goalName,
                            body: `${senderName}: ${bodyPreview}`,
                            data: { type: 'goal_chat_message', goal_id: row.goal_id },
                            sound: 'default',
                        },
                        trigger: null, // fire immediately
                    });
                },
            )
            .subscribe();

        return () => { supabase.removeChannel(channel); };
    }, [user, pathname]);
}

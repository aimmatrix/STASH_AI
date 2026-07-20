// hooks/useInAppChatNotifier.ts
// Fires a LOCAL notification (which the foreground handler renders as a
// banner) whenever a new goal_chat_message arrives via realtime AND the user
// is not currently on that goal's chat screen.
//
// This is the fallback that makes notifications visible on:
//   - iOS Simulator (cannot receive remote APNS pushes at all)
//   - Foreground app sessions where the OS already delivered a remote push
//     (the foreground handler still needs a notification object to display)

import { useEffect, useRef } from 'react';
import * as Notifications from 'expo-notifications';
import { usePathname } from 'expo-router';
import { useAuth } from '../context/AuthContext';
import { supportsLocalNotifications } from '../lib/notificationService';
import { supabase } from '../lib/supabase';
import { resolveFirstName } from '../lib/userDisplay';

interface MessageRow {
    id: string;
    goal_id: string;
    sender_id: string;
    body: string;
}

export function useInAppChatNotifier() {
    const { user } = useAuth();
    const pathname = usePathname();

    // `pathname` is only read inside the realtime callback, to suppress a banner
    // for the chat you are already looking at. Keeping it in a ref (rather than
    // in the effect deps) stops the subscription being torn down and re-created
    // on EVERY navigation — that was a websocket round trip per tab tap.
    const pathnameRef = useRef(pathname);
    pathnameRef.current = pathname;

    useEffect(() => {
        if (!user || !supportsLocalNotifications()) return;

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
                    const currentPath = pathnameRef.current;
                    if (currentPath && currentPath.includes(`/goal-chat/${row.goal_id}`)) return;

                    // Pull goal name + sender display name. Use get_member_profiles
                    // (not profiles SELECT) — RLS only exposes your own profile row.
                    const [goalRes, profRes] = await Promise.all([
                        supabase.from('goals').select('name').eq('id', row.goal_id).maybeSingle(),
                        supabase.rpc('get_member_profiles', { p_user_ids: [row.sender_id] }),
                    ]);

                    const goalName = (goalRes.data as { name?: string } | null)?.name ?? 'Group chat';
                    const prof = (profRes.data as Array<{
                        nickname?: string | null;
                        username?: string | null;
                        full_name?: string | null;
                        email_prefix?: string | null;
                    }> | null)?.[0];
                    const senderName = resolveFirstName(
                        prof
                            ? {
                                  nickname: prof.nickname,
                                  username: prof.username,
                                  full_name: prof.full_name,
                                  email: prof.email_prefix ? `${prof.email_prefix}@example.com` : null,
                              }
                            : null,
                    );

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
    }, [user]);
}

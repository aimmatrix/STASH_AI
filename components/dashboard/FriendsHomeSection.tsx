/**
 * components/dashboard/FriendsHomeSection.tsx
 *
 * Friends on Home, always: a "Friends" row that opens the Friends screen,
 * where people add and manage friends. Under it, only while someone is
 * waiting on you, the Accept / Ignore card (FriendRequestHomeCard).
 *
 * On trial since 2026-09-28, when Friends left the tab bar. The row records
 * friends_opened { source: 'home' }, next to the other ways in (Profile,
 * push, tour, shared link) in lib/friendsTracking.ts. A weekly report goes out
 * every Monday and the 2 Nov review decides whether it stays. Removing the row
 * is the QuietRow below; the request card is a separate trial with its own
 * rule, so keep it unless that rule says otherwise.
 */

import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Users } from 'lucide-react-native';
import React, { useCallback } from 'react';
import { usePendingFriendRequestCount } from '../../hooks/usePendingFriendRequestCount';
import { friendsRoute } from '../../lib/friendsTracking';
import { FriendRequestHomeCard } from './FriendRequestHomeCard';
import { QuietRow } from './QuietCard';

export function FriendsHomeSection({ visible }: {
    /** Home is focused and uncovered; passed on to the request card. */
    visible: boolean;
}) {
    // One count for the row and the card: one query, one realtime channel.
    const { count, refresh } = usePendingFriendRequestCount();

    const openFriends = useCallback(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        router.push(friendsRoute('home') as never);
    }, []);

    return (
        <>
            {/* No count here: the request card below already says someone is
                waiting, and "Friends 2" would read as "you have 2 friends". */}
            <QuietRow
                icon={Users}
                title="Friends"
                onPress={openFriends}
                testID="home-friends-row"
            />
            <FriendRequestHomeCard visible={visible} count={count} refreshCount={refresh} />
        </>
    );
}

/**
 * components/dashboard/FriendsHomeSection.tsx
 *
 * Friends on Home, always, in two pieces:
 *
 *   FriendsHomeCard     a half-width tile in the Home grid, next to Split
 *                       Bills (friends are who you split with), that opens
 *                       the Friends screen.
 *   FriendsHomeSection  only while someone is waiting on you, the Accept /
 *                       Ignore card (FriendRequestHomeCard) in the stack.
 *
 * On trial since 2026-09-28, when Friends left the tab bar. The tile records
 * friends_opened { source: 'home' }, next to the other ways in (Profile,
 * push, tour, shared link) in lib/friendsTracking.ts. A weekly report goes out
 * every Monday and the 2 Nov review decides whether it stays. Removing it is
 * FriendsHomeCard; the request card is a separate trial with its own rule, so
 * keep it unless that rule says otherwise.
 */

import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { ChevronRight, Users } from 'lucide-react-native';
import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePendingFriendRequestCount } from '../../hooks/usePendingFriendRequestCount';
import { friendsRoute } from '../../lib/friendsTracking';
import { translateUiString } from '../../lib/i18n/translationStore';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { FriendRequestHomeCard } from './FriendRequestHomeCard';

/** Grid tile. No count here: the request card already says someone is
 *  waiting, and "Friends 2" would read as "you have 2 friends". */
export function FriendsHomeCard() {
    const openFriends = useCallback(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        router.push(friendsRoute('home') as never);
    }, []);

    return (
        <Pressable
            style={styles.card}
            onPress={openFriends}
            accessibilityRole="button"
            accessibilityLabel={`${translateUiString('Friends')}, ${translateUiString('Split bills & share goals')}`}
            testID="home-friends-row"
        >
            <View style={styles.header}>
                <Users color="#10B981" size={24} strokeWidth={1.5} />
                <Text style={styles.title}>Friends</Text>
                <ChevronRight size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
            </View>
            <Text style={styles.body} numberOfLines={2}>Split bills & share goals</Text>
        </Pressable>
    );
}

export function FriendsHomeSection({ visible }: {
    /** Home is focused and uncovered; passed on to the request card. */
    visible: boolean;
}) {
    const { count, refresh } = usePendingFriendRequestCount();
    return <FriendRequestHomeCard visible={visible} count={count} refreshCount={refresh} />;
}

// Same surface as the grid's other half cards (SplitBillCard, Activity).
const styles = StyleSheet.create({
    card: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
        width: '47%',
        minHeight: 150,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 16,
    },
    title: {
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    body: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 17,
    },
});

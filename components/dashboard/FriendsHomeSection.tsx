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
import { router, useFocusEffect } from 'expo-router';
import { ChevronRight, Users } from 'lucide-react-native';
import React, { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFriends } from '../../hooks/useFriends';
import { usePendingFriendRequestCount } from '../../hooks/usePendingFriendRequestCount';
import { friendsRoute } from '../../lib/friendsTracking';
import { translateUiString } from '../../lib/i18n/translationStore';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { friendsHomeCardCopy } from '../friends/friendsCopy';
import { FriendRequestHomeCard } from './FriendRequestHomeCard';

// Same red as the Profile tab's request badge (app/(tabs)/_layout.tsx).
const BADGE_RED = '#EF4444';

/** Grid tile. Says how many friends you have ("3 friends", never a bare
 *  number) and, when someone is waiting on you, a red dot on the icon plus a
 *  green "1 friend request" line. Nothing is shown for a count that has not
 *  loaded or is zero: the old line stays, so "0 friends" never flashes. */
export function FriendsHomeCard() {
    const { data, error, refresh } = useFriends();
    const { count: pending, refresh: refreshPending } = usePendingFriendRequestCount();
    // Removing a friend or withdrawing a request is a DELETE, which the
    // filtered realtime feeds do not deliver, so both are re-read on every
    // focus (Home can mount unfocused under a pushed Friends route).
    useFocusEffect(useCallback(() => {
        void refresh();
        void refreshPending();
    }, [refresh, refreshPending]));
    const copy = friendsHomeCardCopy();
    const friendCount = error ? 0 : data.friends.length;
    const body = friendCount > 0 ? copy.friendCount(friendCount) : copy.emptyBody;
    const requests = pending > 0 ? copy.requestCount(pending) : null;

    const openFriends = useCallback(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        router.push(friendsRoute('home') as never);
    }, []);

    return (
        <Pressable
            style={styles.card}
            onPress={openFriends}
            accessibilityRole="button"
            accessibilityLabel={[translateUiString('Friends'), body, requests].filter(Boolean).join(', ')}
            testID="home-friends-row"
        >
            <View style={styles.header}>
                <View>
                    <Users color="#10B981" size={24} strokeWidth={1.5} />
                    {requests ? (
                        <View style={styles.badge} testID="home-friends-badge">
                            <Text style={styles.badgeText}>{pending > 9 ? '9+' : String(pending)}</Text>
                        </View>
                    ) : null}
                </View>
                <Text style={styles.title}>Friends</Text>
                <ChevronRight size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
            </View>
            <Text style={styles.body} numberOfLines={2}>{body}</Text>
            {requests ? <Text style={styles.requests} numberOfLines={1}>{requests}</Text> : null}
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
    badge: {
        position: 'absolute',
        top: -6,
        right: -8,
        minWidth: 16,
        height: 16,
        borderRadius: 8,
        paddingHorizontal: 4,
        backgroundColor: BADGE_RED,
        alignItems: 'center',
        justifyContent: 'center',
    },
    badgeText: {
        fontSize: 10,
        lineHeight: 12,
        color: '#FFFFFF',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    requests: {
        marginTop: 6,
        fontSize: 12,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        lineHeight: 17,
    },
    body: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 17,
    },
});

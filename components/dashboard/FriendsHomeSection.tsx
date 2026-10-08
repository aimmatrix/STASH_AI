/**
 * components/dashboard/FriendsHomeSection.tsx
 *
 * Friends on Home, always, in two pieces:
 *
 *   FriendsHomeCard     a half-width tile in the Home grid, next to Split
 *                       Bills (friends are who you split with), that opens
 *                       the Friends screen. Shows the friends count, a few
 *                       faces, and who is waiting on you.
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
import { ChevronRight, Plus, Users } from 'lucide-react-native';
import React, { useCallback, useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { FriendRow, PendingRow } from '../../hooks/useFriends';
import { useSharedFriendsOverview } from '../../hooks/useSharedFriendsOverview';
import { usePendingFriendRequestCount } from '../../hooks/usePendingFriendRequestCount';
import { avatarColor, avatarInitial } from '../../lib/avatarColor';
import { friendsRoute } from '../../lib/friendsTracking';
import { translateUiString } from '../../lib/i18n/translationStore';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { friendShortName } from '../friends/friendName';
import { friendsRequestsCopy } from '../friends/friendsCopy';
import { FriendRequestHomeCard } from './FriendRequestHomeCard';

/** Avatars shown on the tile; the rest are a "+N" chip. */
const TILE_AVATARS = 3;

/** The request that has waited longest, the one the Accept / Ignore card
 *  shows first. Kept here, not imported, so the tile does not depend on that
 *  card's module. */
function oldestRequest(rows: PendingRow[]): PendingRow | null {
    let oldest: PendingRow | null = null;
    for (const row of rows) {
        if (!oldest || Date.parse(row.created_at) < Date.parse(oldest.created_at)) oldest = row;
    }
    return oldest;
}

function MiniAvatar({ person, size, ring, overlap }: {
    person: Pick<FriendRow, 'username' | 'avatar_url'>;
    size: number;
    ring: string;
    overlap?: boolean;
}) {
    const box = {
        width: size,
        height: size,
        borderRadius: size / 2,
        borderColor: ring,
        marginLeft: overlap ? -8 : 0,
    };
    if (person.avatar_url) {
        return <Image source={{ uri: person.avatar_url }} style={[styles.avatar, box]} accessibilityIgnoresInvertColors />;
    }
    return (
        <View style={[styles.avatar, box, { backgroundColor: avatarColor(person.username) }]}>
            <Text style={styles.avatarInitial} translate={false}>{avatarInitial(person.username)}</Text>
        </View>
    );
}

/** Grid tile, next to Split Bills. Says how many friends you have, who is
 *  waiting on you, and (with none yet) what to do next. The count is the
 *  friends count, never the request count: that rides on the green badge,
 *  where "Friends 2" cannot be misread as "you have 2 friends". */
export function FriendsHomeCard({ focused = false }: {
    /** Focused Home: a red count badge for a pending request, "Add a friend"
     *  when there are none, and no hint lines. */
    focused?: boolean;
} = {}) {
    const { data, loaded, error, refresh } = useSharedFriendsOverview();
    const failed = Boolean(error);
    // A failed load still opens Friends, like every other state: that screen has
    // its own load error and Try again, so the tile must never trap anyone out
    // of it. The tap also refreshes in the background, and the tile refreshes
    // again on the next Home focus.
    const onPress = useCallback(() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => { });
        router.push(friendsRoute('home') as never);
        if (failed) void refresh();
    }, [failed, refresh]);

    // A withdrawn request deletes its row, and realtime never delivers a
    // filtered DELETE, so the tile could keep naming someone who withdrew until
    // the app is backgrounded. Refresh whenever Home regains focus. The first
    // focus is skipped: useFriends already fetches on mount.
    const firstFocus = useRef(true);
    useFocusEffect(useCallback(() => {
        if (firstFocus.current) {
            firstFocus.current = false;
            return;
        }
        void refresh();
    }, [refresh]));

    // Say nothing about friends until the list has loaded, and again after a
    // failed load: the store empties the data on error, which must never read
    // as "No friends yet". The store tracks `loaded` per user, so a new account
    // or a sign-out never shows the previous one's numbers or a premature "No
    // friends yet". A refetch after the first load keeps the numbers on screen
    // instead of flashing back.
    const settled = loaded && !error;

    const friendCount = settled ? data.friends.length : 0;
    const requestCount = settled ? data.incoming_pending.length : 0;
    const requester = settled ? oldestRequest(data.incoming_pending) : null;
    const requesterName = requester ? friendShortName(requester) : '';
    const hasFriends = friendCount > 0;
    const extra = friendCount - TILE_AVATARS;

    const label = focused && settled && !failed
        ? [
            translateUiString('Friends'),
            hasFriends ? String(friendCount) : translateUiString('Add a friend'),
            requester ? `${requesterName}, ${translateUiString('Wants to be friends')}` : null,
            requestCount > 1 ? friendsRequestsCopy().toggleAccessibilityLabel(false, requestCount) : null,
        ].filter(Boolean).join(', ')
        : failed
        ? `${translateUiString('Friends')}, ${translateUiString("Couldn't load")}`
        : !settled
        ? `${translateUiString('Friends')}, ${translateUiString('Split bills & share goals')}`
        : [
            translateUiString('Friends'),
            hasFriends ? String(friendCount) : translateUiString('No friends yet'),
            requester ? `${requesterName}, ${translateUiString('Wants to be friends')}` : null,
            requestCount > 1 ? friendsRequestsCopy().toggleAccessibilityLabel(false, requestCount) : null,
        ].filter(Boolean).join(', ');

    return (
        <Pressable
            style={styles.card}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
            testID="home-friends-row"
        >
            <View style={styles.header}>
                <Users color="#10B981" size={24} strokeWidth={1.5} />
                <Text style={styles.title} numberOfLines={1}>Friends</Text>
                <View style={styles.headerRight}>
                    {requestCount > 0 ? (
                        <View style={[styles.badge, focused && styles.badgeRed]} testID="home-friends-badge">
                            <Text style={[styles.badgeText, focused && styles.badgeTextRed]} translate={false}>{String(requestCount)}</Text>
                        </View>
                    ) : null}
                    <ChevronRight size={12} color="#4B5563" />
                </View>
            </View>

            {failed ? (
                // Deliberately a string that is already translated everywhere.
                <View testID="home-friends-error">
                    <Text style={styles.body}>Couldn't load</Text>
                </View>
            ) : !settled ? (
                <Text style={styles.body} numberOfLines={2}>Split bills & share goals</Text>
            ) : (
                <>
                    {hasFriends ? (
                        <Text style={styles.count} translate={false} testID="home-friends-count">{String(friendCount)}</Text>
                    ) : focused ? (
                        <View testID="home-friends-empty">
                            <Text style={styles.focusedEmpty}>Add a friend</Text>
                        </View>
                    ) : (
                        <View testID="home-friends-empty">
                            <Text style={styles.emptyTitle}>No friends yet</Text>
                            {requester ? null : <Text style={styles.body} numberOfLines={2}>Split bills & share goals</Text>}
                        </View>
                    )}

                    <View style={styles.footer}>
                        {requester ? (
                            <View testID="home-friends-request">
                                <View style={styles.requestRow}>
                                    <MiniAvatar person={requester} size={28} ring="#10B981" />
                                    <Text style={styles.requestName} numberOfLines={1} translate={false}>{requesterName}</Text>
                                </View>
                                <Text style={styles.requestLine} numberOfLines={2}>Wants to be friends</Text>
                            </View>
                        ) : hasFriends ? (
                            <View style={styles.stack} testID="home-friends-avatars">
                                {data.friends.slice(0, TILE_AVATARS).map((f, i) => (
                                    <MiniAvatar key={f.user_id} person={f} size={28} ring="#1F2937" overlap={i > 0} />
                                ))}
                                {extra > 0 ? (
                                    <View style={styles.more}>
                                        <Text style={styles.moreText} translate={false}>{`+${extra}`}</Text>
                                    </View>
                                ) : null}
                            </View>
                        ) : focused ? null : (
                            <View style={styles.addHint}>
                                <Plus size={14} color="#10B981" strokeWidth={2.5} />
                                <Text style={styles.addHintText}>Add a friend</Text>
                            </View>
                        )}
                    </View>
                </>
            )}
        </Pressable>
    );
}

export function FriendsHomeSection({ visible, focused = false, onDismiss }: {
    /** Home is focused and uncovered; passed on to the request card. */
    visible: boolean;
    /** Focused Home: the request is a next-step slot card (outlined buttons, X). */
    focused?: boolean;
    /** Focused Home: the card's X. */
    onDismiss?: () => void;
}) {
    const { count, refresh } = usePendingFriendRequestCount();
    return (
        <FriendRequestHomeCard
            visible={visible}
            count={count}
            refreshCount={refresh}
            {...(focused ? { focused, onDismiss } : {})}
        />
    );
}

// Same surface as the grid's other half cards (SplitBillCard, Activity),
// including its 1px transparent border, so the two tiles are the same size.
const styles = StyleSheet.create({
    card: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
        width: '47%',
        minHeight: 150,
        borderWidth: 1,
        borderColor: 'transparent',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 16,
    },
    headerRight: {
        marginLeft: 'auto',
        flexShrink: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    title: {
        flexShrink: 1,
        fontSize: 14,
        color: '#FFFFFF',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    badge: {
        minWidth: 18,
        height: 18,
        borderRadius: 9,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 5,
    },
    // Focused Home: a pending request is news that needs you, so the count is red.
    badgeRed: {
        backgroundColor: '#EF4444',
    },
    badgeTextRed: {
        color: '#FFFFFF',
    },
    focusedEmpty: {
        fontSize: 14,
        lineHeight: 20,
        color: '#34D399',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    badgeText: {
        color: '#04130C',
        fontSize: 11,
        fontWeight: '800',
        fontFamily: 'Inter_700Bold',
    },
    body: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        lineHeight: 17,
    },
    count: {
        fontSize: 30,
        lineHeight: 34,
        color: '#F9FAFB',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -0.8,
    },
    emptyTitle: {
        fontSize: 15,
        color: '#F9FAFB',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 4,
    },
    footer: {
        marginTop: 'auto',
        paddingTop: 12,
    },
    stack: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatar: {
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
    },
    avatarInitial: {
        color: '#05070B',
        fontSize: 11,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        includeFontPadding: false,
    },
    more: {
        height: 28,
        marginLeft: -8,
        paddingHorizontal: 9,
        borderRadius: 14,
        borderWidth: 2,
        borderColor: '#1F2937',
        backgroundColor: '#374151',
        alignItems: 'center',
        justifyContent: 'center',
    },
    moreText: {
        fontSize: 11,
        color: '#D1D5DB',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    requestRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    requestName: {
        flexShrink: 1,
        fontSize: 12,
        color: '#F9FAFB',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    requestLine: {
        marginTop: 6,
        fontSize: 12,
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    addHint: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    addHintText: {
        fontSize: 12,
        color: '#10B981',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});

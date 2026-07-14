// app/(tabs)/friends.tsx
//
// Friends tab. Matches the Pots / Goals visual language: dark-blue surface
// (#111827), card surface (#1F2937, radius 16, padding 20), title 28/700,
// muted subtitle, and the same emerald primary actions.

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, RefreshControl, StyleSheet, View } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { TextInput } from '../../components/TextInput';
import { Text } from '../../components/Text';
import { Check, ChevronDown, ChevronUp, Search, Share2, UserMinus, UserPlus, Users, X } from 'lucide-react-native';
import {
    cancelFriendRequest,
    removeFriend,
    respondToFriendRequest,
    searchUsersByPrefix,
    sendFriendRequest,
    useFriends,
    type UserSearchHit,
} from '../../hooks/useFriends';
import { confirmAction } from '../../lib/webConfirm';
import { shareInvite } from '../../lib/referral';
import { useAuth } from '../../context/AuthContext';
import { resolveDisplayName } from '../../lib/userDisplay';
import { avatarColor } from '../../lib/avatarColor';
import { ProBadge } from '../../components/ProBadge';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import FriendsListSkeleton from '../../components/skeletons/FriendsListSkeleton';

const ACCENT = '#10B981';
const BG = '#111827';
const SURFACE = '#1F2937';
const INPUT_BG = '#111827';
const INPUT_BORDER = '#222222';
const TEXT_PRIMARY = '#FFFFFF';
const TEXT_MUTED = '#666666';
const TEXT_MUTED_LIGHT = '#9CA3AF';
const DANGER = '#EF4444';

function badge(n: number): string {
    return n > 9 ? '9+' : String(n);
}

function Avatar({ username, avatarUrl }: { username: string; avatarUrl?: string | null }) {
    if (avatarUrl) {
        return (
            <Image
                source={{ uri: avatarUrl }}
                style={styles.avatar}
                accessibilityIgnoresInvertColors
            />
        );
    }
    const initial = username.charAt(0).toUpperCase();
    return (
        <View style={[styles.avatar, { backgroundColor: avatarColor(username) }]}>
            <Text style={styles.avatarText}>{initial}</Text>
        </View>
    );
}

type FriendItem = ReturnType<typeof useFriends>['data']['friends'][number];

// Memoized friend row so the friends FlatList virtualizes off-screen rows and
// typing in the search box (which re-renders the header) does NOT re-render the
// friend list — only the row whose busy state changes reconciles.
const FriendRow = memo(function FriendRow({
    row,
    isBusy,
    onRemove,
}: {
    row: FriendItem;
    isBusy: boolean;
    onRemove: (friendUserId: string, username: string) => void;
}) {
    // Nickname (or best available display name) on top, @username on the bottom.
    // Skip the top line if it would just duplicate the username.
    const topName = resolveDisplayName(row, '').trim();
    const showTop = !!topName && topName.toLowerCase() !== row.username.toLowerCase();
    return (
        <View style={styles.card}>
            <View style={styles.cardRow}>
                <Avatar username={row.username} avatarUrl={row.avatar_url} />
                <View style={{ flex: 1 }}>
                    {showTop ? (
                        <>
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                <Text style={[styles.itemTitle, { flexShrink: 1 }]}>{topName}</Text>
                                <VerifiedBadge isVerified={row.is_verified} size="sm" style={{ marginLeft: 6 }} /><ProBadge isPro={row.is_pro} size="sm" style={{ marginLeft: 6 }} />
                            </View>
                            <Text style={styles.itemSubtle}>@{row.username}</Text>
                        </>
                    ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <Text style={[styles.itemTitle, { flexShrink: 1 }]}>@{row.username}</Text>
                            <VerifiedBadge isVerified={row.is_verified} size="sm" style={{ marginLeft: 6 }} /><ProBadge isPro={row.is_pro} size="sm" style={{ marginLeft: 6 }} />
                        </View>
                    )}
                </View>
                <Pressable
                    onPress={() => onRemove(row.user_id, row.username)}
                    disabled={isBusy}
                    hitSlop={8}
                    style={({ pressed }) => [styles.iconBtnGhost, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${row.username} from friends`}
                >
                    <UserMinus size={18} color={TEXT_MUTED_LIGHT} />
                </Pressable>
            </View>
        </View>
    );
});

export default function FriendsScreen() {
    const { data, loading, error, refresh } = useFriends();
    const { username: myUsername, nickname: myNickname } = useAuth();
    const [query, setQuery] = useState('');
    const [searching, setSearching] = useState(false);
    const [searchHits, setSearchHits] = useState<UserSearchHit[]>([]);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [requestsOpen, setRequestsOpen] = useState(false);
    const [sendingFor, setSendingFor] = useState<string | null>(null);
    const searchToken = useRef(0);
    const showEmptyListSkeleton = loading && data.friends.length === 0;

    const incomingCount = data.incoming_pending.length;
    const trimmedQuery = query.trim();
    const dropdownOpen = trimmedQuery.length > 0;

    // The RPC returns one row per user, but guard the render against any duplicate
    // (e.g. a transient state) by keying on user_id — and when a dupe exists, keep
    // the entry that carries a nickname so each person always renders once with
    // their nickname on top and @username beneath.
    const visibleHits = useMemo(() => {
        const byId = new Map<string, UserSearchHit>();
        for (const hit of searchHits) {
            const existing = byId.get(hit.user_id);
            if (!existing || (!existing.nickname && hit.nickname)) byId.set(hit.user_id, hit);
        }
        return Array.from(byId.values());
    }, [searchHits]);

    // Debounced typeahead — every keystroke triggers a fresh prefix search
    // 200 ms after the last change. A monotonically-increasing token guards
    // against stale responses arriving after newer keystrokes.
    useEffect(() => {
        if (!trimmedQuery) {
            setSearchHits([]);
            setSearching(false);
            return;
        }
        setSearching(true);
        const token = ++searchToken.current;
        const timer = setTimeout(async () => {
            const hits = await searchUsersByPrefix(trimmedQuery, 8);
            if (token !== searchToken.current) return;
            setSearchHits(hits);
            setSearching(false);
        }, 200);
        return () => clearTimeout(timer);
    }, [trimmedQuery]);

    const handleSearchChange = useCallback((text: string) => {
        setQuery(text);
    }, []);

    const handleClearSearch = useCallback(() => {
        setQuery('');
        setSearchHits([]);
    }, []);

    const handleSendRequest = useCallback(async (username: string) => {
        setSendingFor(username);
        const res = await sendFriendRequest(username);
        setSendingFor(null);
        if (!res.ok) {
            const msg = res.code === 'already_friends'
                ? 'You are already friends.'
                : res.code === 'already_pending'
                    ? 'A request is already pending.'
                    : res.code === 'not_found'
                        ? 'No user with that username.'
                        : res.code === 'self'
                            ? "You can't add yourself."
                            : 'Could not send the request.';
            Alert.alert('Friend request', msg);
            return;
        }
        if (res.result === 'accepted_reciprocal') {
            Alert.alert('Friend added', "They had already requested you — now you're friends.");
        }
        // Optimistically update the row in the dropdown so the user sees the
        // state change without waiting for the next debounced refetch.
        setSearchHits((curr) => curr.map((h) =>
            h.username.toLowerCase() === username.toLowerCase()
                ? { ...h, relationship: res.result === 'accepted_reciprocal' ? 'friends' : 'pending_sent' }
                : h,
        ));
        await refresh();
    }, [refresh]);

    const handleRespond = useCallback(async (requestId: string, accept: boolean) => {
        setBusyId(requestId);
        const res = await respondToFriendRequest(requestId, accept);
        setBusyId(null);
        if (!res.ok) Alert.alert('Action failed', 'Please try again.');
        await refresh();
    }, [refresh]);

    const handleCancel = useCallback((requestId: string, recipientUsername: string) => {
        confirmAction(
            'Cancel friend request',
            `Cancel the request to @${recipientUsername}?`,
            [
                { text: 'Keep', style: 'cancel' },
                {
                    text: 'Cancel request',
                    style: 'destructive',
                    onPress: async () => {
                        setBusyId(requestId);
                        await cancelFriendRequest(requestId);
                        setBusyId(null);
                        await refresh();
                    },
                },
            ],
        );
    }, [refresh]);

    const handleInvite = useCallback(() => {
        void shareInvite(myUsername, myNickname, 'friends');
    }, [myUsername, myNickname]);

    const handleRemoveFriend = useCallback((friendUserId: string, username: string) => {
        confirmAction(
            'Remove friend',
            `Remove @${username} from your friends?`,
            [
                { text: 'Keep', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        setBusyId(friendUserId);
                        await removeFriend(friendUserId);
                        setBusyId(null);
                        await refresh();
                    },
                },
            ],
        );
    }, [refresh]);

    const renderHitAction = (hit: UserSearchHit) => {
        const sending = sendingFor === hit.username;
        if (hit.relationship === 'friends') return <Text style={styles.tagMuted}>Friends</Text>;
        if (hit.relationship === 'pending_sent') return <Text style={styles.tagMuted}>Pending</Text>;
        if (hit.relationship === 'pending_received') return <Text style={styles.tagMuted}>Requested you</Text>;
        return (
            <Pressable
                onPress={() => handleSendRequest(hit.username)}
                disabled={sending}
                style={({ pressed }) => [pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel={`Send friend request to ${hit.username}`}
            >
                {/* Green fill on the inner View — a Pressable's own backgroundColor
                    doesn't paint on iOS Fabric (RN 0.81), which rendered this as
                    invisible black-on-dark. */}
                <View style={[styles.primaryAction, sending && styles.actionDisabled]}>
                    {sending ? <ActivityIndicator color="#000000" size="small" /> : (
                        <>
                            <UserPlus size={14} color="#000000" />
                            <Text style={styles.primaryActionText}>Add</Text>
                        </>
                    )}
                </View>
            </Pressable>
        );
    };

    const renderFriend = useCallback(({ item: row }: { item: FriendItem }) => (
        <FriendRow row={row} isBusy={busyId === row.user_id} onRemove={handleRemoveFriend} />
    ), [busyId, handleRemoveFriend]);

    return (
        <FlatList
            style={styles.container}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={ACCENT} colors={[ACCENT]} />}
            data={data.friends}
            keyExtractor={(row) => row.request_id}
            renderItem={renderFriend}
            removeClippedSubviews
            initialNumToRender={10}
            maxToRenderPerBatch={10}
            windowSize={11}
            ListHeaderComponent={
                <View style={{ gap: 16 }}>
            <View style={styles.header}>
                <Text style={styles.title}>Friends</Text>
                <Text style={styles.subtitle}>Add friends to share goals and split bills together.</Text>
            </View>

            {/* Search */}
            <View style={[styles.searchRow, dropdownOpen && styles.searchRowAttached]}>
                <Search size={18} color={TEXT_MUTED_LIGHT} />
                <TextInput
                    value={query}
                    onChangeText={handleSearchChange}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="Start typing a username or nickname…"
                    placeholderTextColor="#6B7280"
                    style={styles.searchInput}
                    accessibilityLabel="Search by username or nickname"
                />
                {searching ? (
                    <ActivityIndicator size="small" color={TEXT_MUTED_LIGHT} />
                ) : query ? (
                    <Pressable
                        onPress={handleClearSearch}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel="Clear search"
                    >
                        <X size={16} color={TEXT_MUTED_LIGHT} />
                    </Pressable>
                ) : null}
            </View>

            {/* Dropdown — attached visually to the search bar */}
            {dropdownOpen ? (
                <View style={styles.dropdown}>
                    {searching && visibleHits.length === 0 ? (
                        <View style={styles.dropdownEmpty}>
                            <ActivityIndicator color={TEXT_MUTED_LIGHT} size="small" />
                            <Text style={styles.dropdownEmptyText}>Looking up…</Text>
                        </View>
                    ) : visibleHits.length === 0 ? (
                        <View style={styles.dropdownEmpty}>
                            <Text style={styles.dropdownEmptyText}>
                                No users matching “{trimmedQuery}”.
                            </Text>
                        </View>
                    ) : (
                        visibleHits.map((hit, idx) => (
                            <View
                                key={hit.user_id}
                                style={[
                                    styles.dropdownRow,
                                    idx < visibleHits.length - 1 && styles.dropdownRowDivider,
                                ]}
                            >
                                <Avatar username={hit.username} avatarUrl={hit.avatar_url} />
                                <View style={{ flex: 1 }}>
                                    {/* Lead with the nickname when it's set and differs from the
                                        @username (so a nickname-matched hit reads clearly); else
                                        fall back to @username + full name. */}
                                    {hit.nickname && hit.nickname.trim().toLowerCase() !== hit.username.toLowerCase() ? (
                                        <>
                                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                <Text style={[styles.itemTitle, { flexShrink: 1 }]}>{hit.nickname.trim()}</Text>
                                                <VerifiedBadge isVerified={hit.is_verified} size="sm" style={{ marginLeft: 6 }} /><ProBadge isPro={hit.is_pro} size="sm" style={{ marginLeft: 6 }} />
                                            </View>
                                            <Text style={styles.itemSubtle}>@{hit.username}</Text>
                                        </>
                                    ) : (
                                        <>
                                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                <Text style={[styles.itemTitle, { flexShrink: 1 }]}>@{hit.username}</Text>
                                                <VerifiedBadge isVerified={hit.is_verified} size="sm" style={{ marginLeft: 6 }} /><ProBadge isPro={hit.is_pro} size="sm" style={{ marginLeft: 6 }} />
                                            </View>
                                            {hit.full_name ? (
                                                <Text style={styles.itemSubtle}>{hit.full_name}</Text>
                                            ) : null}
                                        </>
                                    )}
                                </View>
                                {renderHitAction(hit)}
                            </View>
                        ))
                    )}
                </View>
            ) : null}

            {/* Requests link, right-aligned — hidden while searching */}
            {!dropdownOpen ? (
                <View style={styles.requestsRow}>
                    <Pressable
                        onPress={() => setRequestsOpen((v) => !v)}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`${requestsOpen ? 'Hide' : 'Show'} friend requests${incomingCount > 0 ? `, ${badge(incomingCount)} pending` : ''}`}
                        style={styles.requestsLink}
                    >
                        <Text style={styles.requestsLinkText}>
                            Requests{incomingCount > 0 ? ` (${badge(incomingCount)})` : ''}
                        </Text>
                        {requestsOpen
                            ? <ChevronUp size={14} color={ACCENT} />
                            : <ChevronDown size={14} color={ACCENT} />}
                    </Pressable>
                </View>
            ) : null}

            {/* Incoming requests (collapsible) */}
            {requestsOpen ? (
                incomingCount === 0 ? (
                    <View style={styles.card}>
                        <Text style={styles.mutedText}>No incoming requests right now.</Text>
                    </View>
                ) : (
                    <View style={styles.cardList}>
                        {data.incoming_pending.map((row) => (
                            <View key={row.request_id} style={styles.card}>
                                <View style={styles.cardRow}>
                                    <Avatar username={row.username} avatarUrl={row.avatar_url} />
                                    <View style={{ flex: 1 }}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                            <Text style={[styles.itemTitle, { flexShrink: 1 }]}>@{row.username}</Text>
                                            <VerifiedBadge isVerified={row.is_verified} size="sm" style={{ marginLeft: 6 }} /><ProBadge isPro={row.is_pro} size="sm" style={{ marginLeft: 6 }} />
                                        </View>
                                        {row.full_name ? <Text style={styles.itemSubtle}>{row.full_name}</Text> : null}
                                    </View>
                                    <Pressable
                                        onPress={() => handleRespond(row.request_id, true)}
                                        disabled={busyId === row.request_id}
                                        style={({ pressed }) => [pressed && styles.pressed]}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Accept request from ${row.username}`}
                                    >
                                        {/* fill on inner View — Pressable bg doesn't paint on iOS Fabric */}
                                        <View style={styles.iconBtnAccept}>
                                            <Check size={18} color="#000000" />
                                        </View>
                                    </Pressable>
                                    <Pressable
                                        onPress={() => handleRespond(row.request_id, false)}
                                        disabled={busyId === row.request_id}
                                        style={({ pressed }) => [styles.iconBtnReject, pressed && styles.pressed]}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Reject request from ${row.username}`}
                                    >
                                        <X size={18} color={DANGER} />
                                    </Pressable>
                                </View>
                            </View>
                        ))}
                    </View>
                )
            ) : null}

            {/* Friends list label — mirrors the "Pending requests" label below
                so the list doesn't float unanchored under the search bar. */}
            {data.friends.length > 0 ? (
                <View style={styles.sectionLabelRow}>
                    <Text style={styles.sectionLabel}>Your friends</Text>
                    <Text style={styles.sectionCount}>{data.friends.length}</Text>
                </View>
            ) : null}

                </View>
            }
            ListEmptyComponent={
                showEmptyListSkeleton ? (
                    <FriendsListSkeleton testID="friends-loading-skeleton" />
                ) : (
                    <View style={styles.emptyState}>
                        <View style={styles.emptyIconCircle}>
                            <Users size={28} color={ACCENT} />
                        </View>
                        <Text style={styles.emptyTitle}>No friends yet</Text>
                        <Text style={styles.emptySubtitle}>
                            Search a username above to send your first friend request.
                        </Text>
                        <Pressable
                            onPress={handleInvite}
                            style={({ pressed }) => [pressed && styles.pressed]}
                            accessibilityRole="button"
                            accessibilityLabel="Invite a friend to Stash AI"
                        >
                            {/* fill on inner View — Pressable bg doesn't paint on iOS Fabric */}
                            <View style={styles.inviteBtn}>
                                <Share2 size={16} color="#000000" />
                                <Text style={styles.inviteBtnText}>Invite a friend</Text>
                            </View>
                        </Pressable>
                    </View>
                )
            }
            ListFooterComponent={
                <View style={{ gap: 16 }}>

            {/* Outgoing pending */}
            {data.outgoing_pending.length > 0 ? (
                <View style={styles.section}>
                    <Text style={styles.sectionLabel}>Pending requests</Text>
                    <View style={styles.cardList}>
                        {data.outgoing_pending.map((row) => (
                            <View key={row.request_id} style={styles.card}>
                                <View style={styles.cardRow}>
                                    <Avatar username={row.username} avatarUrl={row.avatar_url} />
                                    <View style={{ flex: 1 }}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                            <Text style={[styles.itemTitle, { flexShrink: 1 }]}>@{row.username}</Text>
                                            <VerifiedBadge isVerified={row.is_verified} size="sm" style={{ marginLeft: 6 }} /><ProBadge isPro={row.is_pro} size="sm" style={{ marginLeft: 6 }} />
                                        </View>
                                        {row.full_name ? <Text style={styles.itemSubtle}>{row.full_name}</Text> : null}
                                    </View>
                                    <Pressable
                                        onPress={() => handleCancel(row.request_id, row.username)}
                                        disabled={busyId === row.request_id}
                                        style={({ pressed }) => [styles.cancelBtn, pressed && styles.pressed]}
                                        accessibilityRole="button"
                                        accessibilityLabel={`Cancel request to ${row.username}`}
                                    >
                                        <Text style={styles.cancelBtnText}>Cancel</Text>
                                    </Pressable>
                                </View>
                            </View>
                        ))}
                    </View>
                </View>
            ) : null}

                {error ? <Text style={styles.errorText}>{error}</Text> : null}
                </View>
            }
        />
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: BG },
    content: {
        padding: 20,
        paddingBottom: 100,
        gap: 16,
    },

    header: {
        marginBottom: 4,
    },
    title: {
        fontSize: 28,
        fontWeight: '700',
        color: TEXT_PRIMARY,
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        fontSize: 16,
        color: TEXT_MUTED,
        marginTop: 4,
        fontFamily: 'Inter_400Regular',
    },

    searchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: INPUT_BG,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: INPUT_BORDER,
        paddingHorizontal: 14,
        paddingVertical: 12,
        gap: 10,
    },
    // When the dropdown is open, squeeze the bottom corners flat so the
    // input + dropdown read as a single attached element.
    searchRowAttached: {
        borderBottomLeftRadius: 0,
        borderBottomRightRadius: 0,
        borderBottomWidth: 0,
    },
    searchInput: {
        flex: 1,
        color: TEXT_PRIMARY,
        fontSize: 16,
        fontFamily: 'Inter_400Regular',
    },

    dropdown: {
        marginTop: -16, // pull up to butt against searchRow's bottom edge (overrides the content gap)
        backgroundColor: SURFACE,
        borderBottomLeftRadius: 12,
        borderBottomRightRadius: 12,
        borderWidth: 1,
        borderTopWidth: 0,
        borderColor: INPUT_BORDER,
        overflow: 'hidden',
    },
    dropdownRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    dropdownRowDivider: {
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#2D3748',
    },
    dropdownEmpty: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        paddingVertical: 14,
    },
    dropdownEmptyText: {
        color: TEXT_MUTED_LIGHT,
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
    },

    requestsRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        marginTop: -8,
    },
    requestsLink: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 4,
        paddingVertical: 2,
    },
    requestsLinkText: {
        color: ACCENT,
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },

    section: {
        gap: 12,
    },
    sectionLabel: {
        color: TEXT_MUTED_LIGHT,
        fontSize: 12,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginTop: 8,
    },
    sectionLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 4,
    },
    sectionCount: {
        color: TEXT_MUTED,
        fontSize: 12,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        marginTop: 8,
    },

    cardList: { gap: 12 },
    card: {
        backgroundColor: SURFACE,
        borderRadius: 16,
        padding: 16,
    },
    cardRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },

    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: {
        color: '#0A0A0A',
        fontSize: 16,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },

    itemTitle: {
        color: TEXT_PRIMARY,
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    itemSubtle: {
        color: TEXT_MUTED_LIGHT,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },

    mutedText: {
        color: TEXT_MUTED,
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
    },
    tagMuted: {
        color: TEXT_MUTED_LIGHT,
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
    },

    primaryAction: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: ACCENT,
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 8,
    },
    primaryActionText: {
        color: '#000000',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    actionDisabled: { opacity: 0.6 },
    pressed: { opacity: 0.75 },

    iconBtnAccept: {
        backgroundColor: ACCENT,
        borderRadius: 999,
        width: 32,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconBtnReject: {
        borderColor: DANGER,
        borderWidth: 1,
        borderRadius: 999,
        width: 32,
        height: 32,
        alignItems: 'center',
        justifyContent: 'center',
    },
    iconBtnGhost: { padding: 6 },

    cancelBtn: {
        borderRadius: 999,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#2D3748',
    },
    cancelBtnText: {
        color: TEXT_MUTED_LIGHT,
        fontSize: 13,
        fontFamily: 'Inter_500Medium',
    },

    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 48,
    },
    emptyIconCircle: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: TEXT_PRIMARY,
        marginBottom: 8,
        fontFamily: 'Inter_600SemiBold',
    },
    emptySubtitle: {
        fontSize: 14,
        color: TEXT_MUTED,
        textAlign: 'center',
        paddingHorizontal: 24,
        fontFamily: 'Inter_400Regular',
        lineHeight: 20,
    },
    inviteBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: ACCENT,
        borderRadius: 999,
        paddingHorizontal: 20,
        paddingVertical: 12,
        marginTop: 20,
    },
    inviteBtnText: {
        color: '#000000',
        fontSize: 14,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },

    errorText: {
        color: DANGER,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
});

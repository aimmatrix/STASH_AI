// app/(tabs)/friends.tsx
//
// Friends tab, rebuilt to the "Friends Redesign" design doc.
//
// Structure: a single FlatList (so friend rows stay virtualised) whose header
// holds the title, the search field, and — depending on state — either the
// search results or the default view (requests accordion + friends heading).
// Overlays (action sheet, share-goal sheet, remove dialog, toast) are siblings
// of the list inside a flex root.
//
// Deliberate departures from the design doc, all forced by what the backend
// actually supports:
//   - The search placeholder says "username or nickname", not "username,
//     phone, or email" — search_users_by_prefix matches those two columns only.
//   - No "mutual friends" line: no RPC exposes it and RLS forbids reading
//     another user's friend list.
//   - No "View profile" / "Start chat" in the action sheet: the app has no
//     user-profile screen and no 1:1 messaging, so both would be dead ends.
//   - No sort control: list_friends_overview returns username-alphabetical
//     order and carries no friendship timestamp, so "Recent" and "Balances"
//     have nothing to sort by.
// The friend context line ("3 shared goals") is derived client-side — see
// hooks/useSharedGoalCounts.ts.
//
// All copy lives in components/friends/friendsCopy.ts so interpolated strings
// stay translatable; see the note at the top of that file.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ChevronRight, Search, Share2, Trophy, UserPlus, Users, WifiOff } from 'lucide-react-native';
import { Text } from '../../components/Text';
import {
    cancelFriendRequest,
    removeFriend,
    respondToFriendRequest,
    searchUsers,
    sendFriendRequest,
    useFriends,
    type FriendRow as FriendRowData,
    type UserSearchHit,
} from '../../hooks/useFriends';
import { useSharedGoalCounts } from '../../hooks/useSharedGoalCounts';
// Imported from its own module, not hooks/useChallenges: that file pulls in
// lib/analytics → posthog, which this screen has no need for.
import { useChallengesAvailable } from '../../hooks/useChallengesAvailable';
import { confirmAction } from '../../lib/webConfirm';
import { shareInvite } from '../../lib/referral';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import FriendsListSkeleton from '../../components/skeletons/FriendsListSkeleton';
import { FriendRow } from '../../components/friends/FriendRow';
import { SearchResultRow } from '../../components/friends/SearchResultRow';
import { RequestsSection } from '../../components/friends/RequestsSection';
import { FriendsSearchField } from '../../components/friends/FriendsSearchField';
import { FriendsEmptyState, EMPTY_STATE_ICON_COLOR } from '../../components/friends/FriendsEmptyState';
import { FriendsToast } from '../../components/friends/FriendsToast';
import { RemoveFriendDialog } from '../../components/friends/RemoveFriendDialog';
import {
    FriendActionSheet,
    type FriendActionSheetRef,
} from '../../components/friends/FriendActionSheet';
import { ShareGoalSheet, type ShareGoalSheetRef } from '../../components/friends/ShareGoalSheet';
import { AddFamilySheet, type AddFamilySheetRef } from '../../components/friends/AddFamilySheet';
import { isFeatureInNav } from '../../lib/featureGates';
import { friendsRemoveDialogCopy, useFriendsCopy } from '../../components/friends/friendsCopy';
import { F, MOTION, SPACING } from '../../components/friends/friendsTokens';
import { Pressable } from '../../components/Pressable';

/** Best short name for toasts and dialog titles — a first name where we have one. */
function shortName(row: FriendRowData): string {
    const nickname = row.nickname?.trim();
    if (nickname) return nickname.split(' ')[0];
    const full = row.full_name?.trim();
    if (full) return full.split(' ')[0];
    return `@${row.username}`;
}

export default function FriendsScreen() {
    const { data, loading, error, refresh } = useFriends();
    const { username: myUsername, nickname: myNickname } = useAuth();
    const { isOnline } = useNetwork();
    // null until resolved — see the entry row below for why that matters.
    const challengesAvailable = useChallengesAvailable();
    const c = useFriendsCopy();

    const [query, setQuery] = useState('');
    const [focused, setFocused] = useState(false);
    const [searching, setSearching] = useState(false);
    const [searchFailed, setSearchFailed] = useState(false);
    const [searchHits, setSearchHits] = useState<UserSearchHit[]>([]);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [sendingFor, setSendingFor] = useState<string | null>(null);
    const [requestsOpen, setRequestsOpen] = useState(false);
    const [toast, setToast] = useState<string | null>(null);
    const [pendingRemoval, setPendingRemoval] = useState<FriendRowData | null>(null);
    const [removing, setRemoving] = useState(false);
    const [searchNonce, setSearchNonce] = useState(0);

    const searchToken = useRef(0);
    const actionSheet = useRef<FriendActionSheetRef>(null);
    const shareGoalSheet = useRef<ShareGoalSheetRef>(null);
    const addFamilySheet = useRef<AddFamilySheetRef>(null);

    const trimmedQuery = query.trim();
    const isSearchMode = trimmedQuery.length > 0;

    // Only worth deriving while there are friends to annotate.
    const { counts: sharedGoals, refresh: refreshSharedGoals } = useSharedGoalCounts(
        data.friends.length > 0,
    );

    const showEmptyListSkeleton = loading && data.friends.length === 0;
    const showOffline = !isOnline && data.friends.length === 0 && !loading;

    // ── Search ──────────────────────────────────────────────────────────────
    // Debounced typeahead. A monotonically-increasing token guards against a
    // slow response for an older query overwriting a newer one.
    useEffect(() => {
        if (!trimmedQuery) {
            setSearchHits([]);
            setSearching(false);
            setSearchFailed(false);
            return;
        }
        setSearching(true);
        setSearchFailed(false);
        const token = ++searchToken.current;
        const timer = setTimeout(async () => {
            const { ok, hits } = await searchUsers(trimmedQuery, 8);
            if (token !== searchToken.current) return;
            setSearchHits(hits);
            setSearchFailed(!ok);
            setSearching(false);
        }, MOTION.searchDebounce);
        return () => clearTimeout(timer);
        // searchNonce is the retry trigger — bumping it re-runs the same query.
    }, [trimmedQuery, searchNonce]);

    // The RPC returns one row per user, but guard against a transient duplicate
    // by keying on user_id — preferring the entry carrying a nickname so the
    // person always renders once, with their nickname on top.
    const visibleHits = useMemo(() => {
        const byId = new Map<string, UserSearchHit>();
        for (const hit of searchHits) {
            const existing = byId.get(hit.user_id);
            if (!existing || (!existing.nickname && hit.nickname)) byId.set(hit.user_id, hit);
        }
        return Array.from(byId.values());
    }, [searchHits]);

    const retrySearch = useCallback(() => setSearchNonce((n) => n + 1), []);

    // ── Mutations ───────────────────────────────────────────────────────────
    const showToast = useCallback((message: string) => setToast(message), []);

    const handleSendRequest = useCallback(async (username: string) => {
        setSendingFor(username);
        const res = await sendFriendRequest(username);
        setSendingFor(null);

        if (!res.ok) {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => { });
            const msg = res.code === 'already_friends'
                ? c.alerts.alreadyFriends
                : res.code === 'already_pending'
                    ? c.alerts.alreadyPending
                    : res.code === 'not_found'
                        ? c.alerts.notFound
                        : res.code === 'self'
                            ? c.alerts.self
                            : c.alerts.couldNotSend;
            Alert.alert(c.alerts.friendRequestTitle, msg);
            return;
        }

        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
        showToast(
            res.result === 'accepted_reciprocal'
                ? c.screen.reciprocalFriends
                : c.screen.requestSentTo(username),
        );

        // Optimistically flip the row so the state change is immediate rather
        // than waiting for the next debounced refetch.
        setSearchHits((curr) => curr.map((h) =>
            h.username.toLowerCase() === username.toLowerCase()
                ? { ...h, relationship: res.result === 'accepted_reciprocal' ? 'friends' : 'pending_sent' }
                : h,
        ));
        await refresh();
    }, [refresh, showToast, c]);

    const handleRespond = useCallback(async (requestId: string, accept: boolean) => {
        const row = data.incoming_pending.find((r) => r.request_id === requestId);
        setBusyId(requestId);
        const res = await respondToFriendRequest(requestId, accept);
        setBusyId(null);

        if (!res.ok) {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => { });
            Alert.alert(c.alerts.actionFailedTitle, c.alerts.pleaseTryAgain);
            await refresh();
            return;
        }

        void Haptics.selectionAsync().catch(() => { });
        showToast(
            accept && row
                ? c.screen.nowFriendsWith(shortName(row))
                : c.screen.requestDeclined,
        );
        await refresh();
        void refreshSharedGoals();
    }, [data.incoming_pending, refresh, refreshSharedGoals, showToast, c]);

    const handleCancel = useCallback((requestId: string, recipientUsername: string) => {
        confirmAction(
            c.alerts.cancelRequestTitle,
            c.alerts.cancelRequestBody(recipientUsername),
            [
                { text: c.alerts.keep, style: 'cancel' },
                {
                    text: c.alerts.cancelRequest,
                    style: 'destructive',
                    onPress: async () => {
                        setBusyId(requestId);
                        const res = await cancelFriendRequest(requestId);
                        setBusyId(null);
                        // The old screen ignored this result, so a failed cancel
                        // looked identical to a successful one.
                        showToast(res.ok ? c.screen.requestCanceled : c.screen.couldNotCancel);
                        await refresh();
                    },
                },
            ],
        );
    }, [refresh, showToast, c]);

    const handleInvite = useCallback(() => {
        void shareInvite(myUsername, myNickname, 'friends');
    }, [myUsername, myNickname]);

    const handleConfirmRemove = useCallback(async () => {
        const target = pendingRemoval;
        if (!target) return;
        setRemoving(true);
        const res = await removeFriend(target.user_id);
        setRemoving(false);
        setPendingRemoval(null);

        if (!res.ok) {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => { });
            showToast(c.screen.couldNotRemove);
            return;
        }
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => { });
        showToast(c.screen.removedFriend(shortName(target)));
        await refresh();
        void refreshSharedGoals();
    }, [pendingRemoval, refresh, refreshSharedGoals, showToast, c]);

    const handleSplitBill = useCallback((friend: FriendRowData) => {
        router.push({
            pathname: '/split-bill/create',
            params: {
                friendId: friend.user_id,
                friendName: friend.nickname?.trim() || friend.full_name || friend.username,
            },
        });
    }, []);

    const openMenu = useCallback((friend: FriendRowData) => {
        actionSheet.current?.open(friend);
    }, []);

    // ── Rows ────────────────────────────────────────────────────────────────
    const renderFriend = useCallback(({ item }: { item: FriendRowData }) => {
        const count = sharedGoals[item.user_id] ?? 0;
        return (
            <FriendRow
                row={item}
                sharedGoals={count}
                contextLabel={count > 0 ? c.screen.sharedGoals(count) : null}
                onOpenMenu={openMenu}
                menuAccessibilityLabel={c.screen.moreOptionsFor(item.username)}
            />
        );
    }, [sharedGoals, openMenu, c]);

    const removeCopy = friendsRemoveDialogCopy(pendingRemoval ? shortName(pendingRemoval) : '');

    const searchBody = (
        <View style={styles.searchBody}>
            {searching ? (
                <>
                    <Text style={styles.eyebrow}>Searching…</Text>
                    <FriendsListSkeleton rows={2} variant="search" />
                </>
            ) : searchFailed ? (
                <FriendsEmptyState
                    icon={<Search size={28} color={EMPTY_STATE_ICON_COLOR.danger} strokeWidth={1.75} />}
                    tone="danger"
                    tileSize={60}
                    title={c.screen.searchFailedTitle}
                    body={c.screen.searchFailedBody}
                    action={{
                        label: c.screen.tryAgain,
                        onPress: retrySearch,
                        variant: 'neutral',
                        height: 44,
                    }}
                />
            ) : visibleHits.length > 0 ? (
                <>
                    <Text style={styles.eyebrow}>Results</Text>
                    {visibleHits.map((hit) => (
                        <SearchResultRow
                            key={hit.user_id}
                            hit={hit}
                            sending={sendingFor === hit.username}
                            onAdd={handleSendRequest}
                            copy={c.search}
                        />
                    ))}
                </>
            ) : (
                <FriendsEmptyState
                    icon={<Search size={30} color={EMPTY_STATE_ICON_COLOR.neutral} strokeWidth={1.75} />}
                    tileSize={64}
                    title={c.screen.noMatchTitle(trimmedQuery)}
                    body={c.screen.noMatchBody}
                    action={{
                        label: c.screen.sendInvite,
                        onPress: handleInvite,
                        variant: 'outline',
                        height: 46,
                        icon: <UserPlus size={17} color={F.textPrimary} strokeWidth={1.9} />,
                    }}
                />
            )}
        </View>
    );

    const defaultBody = (
        <View style={styles.defaultBody}>
            {/* Group challenges live here as well as in their own hub: the
                feature only works with people you already know, and this is the
                screen where those people are.

                Hidden outright until the challenges migration is applied —
                this is the feature's main discovery path, and an entry point
                that leads to a hub where nothing can be created reads as a
                broken feature rather than a dormant one. `null` (still
                resolving) renders nothing, so the row never flashes in and
                then disappears. */}
            {challengesAvailable === true ? (
                <Pressable
                    onPress={() => {
                        void Haptics.selectionAsync().catch(() => { });
                        router.push('/challenges');
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={c.screen.groupChallenges}
                    style={styles.challengeRow}
                >
                    <View style={styles.challengeIcon}>
                        <Trophy size={18} color={F.accent} strokeWidth={2.2} />
                    </View>
                    <View style={styles.challengeText}>
                        <Text style={styles.challengeTitle}>{c.screen.groupChallenges}</Text>
                        <Text style={styles.challengeDesc}>{c.screen.groupChallengesDesc}</Text>
                    </View>
                    <ChevronRight size={18} color={F.textTertiary} strokeWidth={2.2} />
                </Pressable>
            ) : null}

            <RequestsSection
                incoming={data.incoming_pending}
                outgoing={data.outgoing_pending}
                open={requestsOpen}
                onToggle={() => {
                    void Haptics.selectionAsync().catch(() => { });
                    setRequestsOpen((v) => !v);
                }}
                busyId={busyId}
                onRespond={handleRespond}
                onCancel={handleCancel}
                copy={c.requests}
            />

            {data.friends.length > 0 ? (
                <View style={styles.sectionHead}>
                    <Text style={styles.sectionLabel}>Your friends</Text>
                    <Text style={styles.sectionCount} translate={false}>
                        {String(data.friends.length)}
                    </Text>
                </View>
            ) : null}
        </View>
    );

    return (
        <View style={styles.root}>
            <FlatList
                style={styles.list}
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
                refreshControl={
                    <RefreshControl
                        refreshing={loading}
                        onRefresh={refresh}
                        tintColor={F.accent}
                        colors={[F.accent]}
                    />
                }
                // In search mode the friends list is replaced by results, so the
                // list renders nothing and everything lives in the header.
                data={isSearchMode ? [] : data.friends}
                keyExtractor={(row) => row.request_id}
                renderItem={renderFriend}
                removeClippedSubviews
                initialNumToRender={10}
                maxToRenderPerBatch={10}
                windowSize={11}
                ItemSeparatorComponent={Separator}
                ListHeaderComponent={
                    <View style={styles.header}>
                        <View style={styles.titleBlock}>
                            <Text style={styles.title}>Friends</Text>
                            <Text style={styles.subtitle}>
                                Share goals and split bills with the people you save alongside.
                            </Text>
                        </View>

                        <FriendsSearchField
                            value={query}
                            onChangeText={setQuery}
                            onClear={() => setQuery('')}
                            searching={searching}
                            focused={focused}
                            onFocus={() => setFocused(true)}
                            onBlur={() => setFocused(false)}
                            placeholder={c.screen.searchPlaceholder}
                            accessibilityLabel={c.screen.searchAccessibilityLabel}
                            clearAccessibilityLabel={c.screen.clearSearch}
                        />

                        {isSearchMode ? searchBody : defaultBody}
                    </View>
                }
                ListEmptyComponent={
                    isSearchMode ? null : showEmptyListSkeleton ? (
                        <FriendsListSkeleton testID="friends-loading-skeleton" />
                    ) : showOffline ? (
                        <FriendsEmptyState
                            icon={<WifiOff size={32} color={EMPTY_STATE_ICON_COLOR.neutral} strokeWidth={1.6} />}
                            title={c.screen.offlineTitle}
                            body={c.screen.offlineBody}
                            action={{ label: c.screen.retry, onPress: refresh, variant: 'outline' }}
                        />
                    ) : (
                        <FriendsEmptyState
                            icon={<Users size={34} color={EMPTY_STATE_ICON_COLOR.accent} strokeWidth={1.6} />}
                            tone="accent"
                            title={c.screen.emptyTitle}
                            body={c.screen.emptyBody}
                            action={{
                                label: c.screen.inviteFriend,
                                onPress: handleInvite,
                                height: 50,
                                icon: <Share2 size={18} color={F.onAccent} strokeWidth={2.2} />,
                                accessibilityLabel: c.screen.inviteFriendAccessibility,
                            }}
                        />
                    )
                }
                ListFooterComponent={
                    error && !isSearchMode ? (
                        <Text style={styles.error} translate={false}>
                            {error}
                        </Text>
                    ) : null
                }
            />

            <FriendActionSheet
                ref={actionSheet}
                copy={c.actions}
                onShareGoal={(friend) => shareGoalSheet.current?.open(friend)}
                onSplitBill={isFeatureInNav('splitBill') ? handleSplitBill : null}
                onAddFamily={isFeatureInNav('family') ? (friend) => addFamilySheet.current?.open(friend) : null}
                onRemove={setPendingRemoval}
            />

            <ShareGoalSheet ref={shareGoalSheet} copy={c.shareGoal} onResult={showToast} />

            <AddFamilySheet ref={addFamilySheet} copy={c.addFamily} onResult={showToast} />

            <RemoveFriendDialog
                visible={pendingRemoval !== null}
                title={removeCopy.title}
                body={removeCopy.body}
                cancelLabel={removeCopy.cancel}
                confirmLabel={removeCopy.confirm}
                busy={removing}
                onCancel={() => setPendingRemoval(null)}
                onConfirm={handleConfirmRemove}
            />

            <FriendsToast message={toast} onDismiss={() => setToast(null)} />
        </View>
    );
}

function Separator() {
    return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: F.bg },
    list: { flex: 1 },
    content: {
        paddingHorizontal: SPACING.screenX,
        paddingTop: 20,
        // Clears the tab bar; matches the other tab screens.
        paddingBottom: 100,
    },
    header: { gap: 20, marginBottom: 20 },
    titleBlock: { gap: 6 },
    title: {
        color: F.textPrimary,
        fontFamily: 'Inter_700Bold',
        fontSize: 34,
        letterSpacing: -0.8,
    },
    subtitle: {
        color: F.textSecondary,
        fontFamily: 'Inter_400Regular',
        fontSize: 15,
        lineHeight: 22,
    },
    searchBody: { gap: 10 },
    defaultBody: { gap: SPACING.sectionGap },
    eyebrow: {
        color: F.textTertiary,
        fontFamily: 'Inter_700Bold',
        fontSize: 12,
        letterSpacing: 1.4,
        textTransform: 'uppercase',
    },
    challengeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: F.surface,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: F.borderSubtle,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    challengeIcon: {
        width: 36,
        height: 36,
        borderRadius: 11,
        backgroundColor: F.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
    },
    challengeText: {
        flex: 1,
        gap: 2,
    },
    challengeTitle: {
        color: F.textPrimary,
        fontFamily: 'Inter_700Bold',
        fontSize: 14,
    },
    challengeDesc: {
        color: F.textTertiary,
        fontFamily: 'Inter_400Regular',
        fontSize: 12,
    },
    sectionHead: {
        flexDirection: 'row',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        paddingHorizontal: 2,
        marginBottom: -12,
    },
    sectionLabel: {
        color: F.textPrimary,
        fontFamily: 'Inter_700Bold',
        fontSize: 13,
        letterSpacing: 1.4,
        textTransform: 'uppercase',
    },
    sectionCount: {
        color: F.textTertiary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 13,
    },
    separator: { height: 10 },
    error: {
        color: F.danger,
        fontFamily: 'Inter_400Regular',
        fontSize: 13,
        textAlign: 'center',
        marginTop: 16,
    },
});

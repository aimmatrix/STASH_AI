// app/(tabs)/friends.tsx
//
// Friends tab, rebuilt to the "Friends, simplified" redesign (2026-09-21).
//
// The screen answers one question per row: does this person owe me, or do I
// owe them. Everything that did not change what the user does next came off:
//
//   - the subtitle ("Share goals and split bills with…") — marketing copy on a
//     tab the user already chose.
//   - the Group challenges promo row. /challenges now has NO entry point in
//     the app; that was an explicit product call, not an oversight. The
//     feature is already behind a migration gate (useChallengesAvailable), so
//     it was dormant either way — it needs its own home before it comes back.
//   - the Requests accordion. The most time-sensitive thing on the screen was
//     collapsed by default; incoming requests now sit at the top, open, and
//     render nothing at all when there are none. OUTGOING requests moved to
//     app/add-friend/index.tsx, which is where they were sent from.
//   - the "YOUR FRIENDS" eyebrow and its count — a header for the only list.
//   - the ⋮ overflow button. The row itself is the tap target now and ends in
//     a chevron; the menu it used to open became the person sheet.
//   - the always-on user search, which moved wholesale to /add-friend. What is
//     left here is a LOCAL filter over your own list, and it only appears once
//     the list is long enough to need one (FILTER_THRESHOLD).
//
// Money: every figure comes from computeNetByPerson via hooks/useFriendBalances
// — the same pipeline the dashboard tile and app/split-bill/debts.tsx read. No
// arithmetic happens in this file, so these rows can never disagree with them.
// A friend with nothing outstanding, or whose legs need an FX rate we could not
// fetch, simply has no money line; we never render a placeholder.
//
// All copy lives in components/friends/friendsCopy.ts so interpolated strings
// stay translatable; see the note at the top of that file.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { UserPlus, Users, WifiOff } from 'lucide-react-native';
import { Text } from '../../components/Text';
import {
    removeFriend,
    respondToFriendRequest,
    isFriendRequestGone,
    useFriends,
    type FriendRow as FriendRowData,
    type PendingRow,
} from '../../hooks/useFriends';
import { useSharedGoalCounts } from '../../hooks/useSharedGoalCounts';
import { useFriendBalances } from '../../hooks/useFriendBalances';
import { friendBalanceRoute } from '../../lib/friendBalanceRoute';
import { formatSplitAmountIsolated } from '../../lib/splitBill';
import { useNetwork } from '../../context/NetworkContext';
import FriendsListSkeleton from '../../components/skeletons/FriendsListSkeleton';
import { FriendRow } from '../../components/friends/FriendRow';
import { PendingRequests } from '../../components/friends/PendingRequests';
import { friendShortName } from '../../components/friends/friendName';
import { FriendsSearchField } from '../../components/friends/FriendsSearchField';
import { FriendsEmptyState, EMPTY_STATE_ICON_COLOR } from '../../components/friends/FriendsEmptyState';
import { FriendsToast } from '../../components/friends/FriendsToast';
import { RemoveFriendDialog } from '../../components/friends/RemoveFriendDialog';
import {
    FriendActionSheet,
    type FriendActionSheetRef,
    type FriendSheetBalance,
} from '../../components/friends/FriendActionSheet';
import { ShareGoalSheet, type ShareGoalSheetRef } from '../../components/friends/ShareGoalSheet';
import { AddFamilySheet, type AddFamilySheetRef } from '../../components/friends/AddFamilySheet';
import { isFeatureInNav } from '../../lib/featureGates';
import { friendsRemoveDialogCopy, useFriendsCopy } from '../../components/friends/friendsCopy';
import { F, SPACING } from '../../components/friends/friendsTokens';
import { Pressable } from '../../components/Pressable';
import { parseFriendsOpenSource, trackFriendsOpened } from '../../lib/friendsTracking';

/**
 * How many friends before the list earns a filter field. Below this you can see
 * everyone without scrolling, so a search box is furniture — see rule 5 in
 * docs/design/PRINCIPLES.md.
 */
export const FILTER_THRESHOLD = 8;

export default function FriendsScreen() {
    const { data, loading, error, refresh } = useFriends();
    const { isOnline } = useNetwork();
    const c = useFriendsCopy();

    // How they got here (Home row, Profile, a push, the tour, a shared link):
    // recorded once per arrival, then cleared so coming back from Add a friend
    // doesn't count as another arrival.
    const { from } = useLocalSearchParams<{ from?: string }>();
    useEffect(() => {
        const source = parseFriendsOpenSource(from);
        if (!source) return;
        trackFriendsOpened(source);
        try {
            router.setParams({ from: undefined });
        } catch {
            // non-fatal: at worst a later arrival from the same source isn't recorded
        }
    }, [from]);

    const [busyId, setBusyId] = useState<string | null>(null);
    const [toast, setToast] = useState<string | null>(null);
    const [pendingRemoval, setPendingRemoval] = useState<FriendRowData | null>(null);
    const [removing, setRemoving] = useState(false);
    const [filter, setFilter] = useState('');
    const [filterFocused, setFilterFocused] = useState(false);
    // Which friend the person sheet is showing. Kept here rather than inside
    // the sheet so the screen can resolve that person's balance and route.
    const [sheetFriend, setSheetFriend] = useState<FriendRowData | null>(null);

    const actionSheet = useRef<FriendActionSheetRef>(null);
    const shareGoalSheet = useRef<ShareGoalSheetRef>(null);
    const addFamilySheet = useRef<AddFamilySheetRef>(null);

    const hasFriends = data.friends.length > 0;
    // Both are only worth deriving while there are friends to annotate.
    const { counts: sharedGoals, refresh: refreshSharedGoals } = useSharedGoalCounts(hasFriends);
    const { balances, refresh: refreshBalances } = useFriendBalances(hasFriends);

    const showEmptyListSkeleton = loading && !hasFriends;
    const showOffline = !isOnline && !hasFriends && !loading;
    const showFilter = data.friends.length >= FILTER_THRESHOLD;

    const visibleFriends = useMemo(() => {
        const q = filter.trim().toLowerCase();
        if (!q) return data.friends;
        return data.friends.filter((row) =>
            row.username.toLowerCase().includes(q)
            || (row.nickname ?? '').toLowerCase().includes(q)
            || (row.full_name ?? '').toLowerCase().includes(q),
        );
    }, [data.friends, filter]);

    // ── Money ───────────────────────────────────────────────────────────────
    // One formatter for every money string on the screen, so the row line, the
    // sheet line and the settle button can never render the same balance two
    // different ways.
    const amountFor = useCallback(
        (userId: string): string | null => {
            const b = balances[userId];
            if (!b) return null;
            return formatSplitAmountIsolated(Math.abs(b.netMinor) / 100, b.currencyCode);
        },
        [balances],
    );

    const balanceLabelFor = useCallback(
        (userId: string): string | null => {
            const b = balances[userId];
            const amount = amountFor(userId);
            if (!b || !amount) return null;
            return b.owesYou ? c.screen.owesYou(amount) : c.screen.youOwe(amount);
        },
        [balances, amountFor, c],
    );

    /** The sheet's money block — null when this person has nothing outstanding. */
    const sheetBalance = useMemo((): FriendSheetBalance | null => {
        if (!sheetFriend) return null;
        const b = balances[sheetFriend.user_id];
        const label = balanceLabelFor(sheetFriend.user_id);
        if (!b || !label) return null;
        return {
            label,
            owesYou: b.owesYou,
            settleLabel: c.screen.settleUp,
            accessibilityLabel: b.owesYou
                ? c.screen.seeWhatTheyOwe(friendShortName(sheetFriend))
                : c.screen.settleUp,
        };
    }, [sheetFriend, balances, balanceLabelFor, c]);

    const handleBalanceAction = useCallback(() => {
        if (!sheetFriend) return;
        const b = balances[sheetFriend.user_id];
        if (!b) return;
        router.push(friendBalanceRoute(b) as never);
    }, [sheetFriend, balances]);

    // A bill settled on the split-bill screen must not linger here. This tab
    // never unmounts, so without this the row keeps reading "You owe £8.00"
    // after you have paid, and the sheet keeps offering to settle it again.
    // app/split-bill/debts.tsx carries the same guard for the same reason.
    useFocusEffect(useCallback(() => { refreshBalances(); }, [refreshBalances]));

    // ── Mutations ───────────────────────────────────────────────────────────
    const showToast = useCallback((message: string) => setToast(message), []);

    const refreshAll = useCallback(async () => {
        await refresh();
        void refreshSharedGoals();
        void refreshBalances();
    }, [refresh, refreshSharedGoals, refreshBalances]);

    const handleRespond = useCallback(async (row: PendingRow, accept: boolean) => {
        setBusyId(row.request_id);
        const res = await respondToFriendRequest(row.request_id, accept, {
            source: 'friends_screen',
            createdAt: row.created_at,
        });
        setBusyId(null);

        if (!res.ok) {
            // Answered elsewhere or withdrawn by the sender: just drop it.
            if (!isFriendRequestGone(res.code)) {
                void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => { });
                Alert.alert(c.alerts.actionFailedTitle, c.alerts.pleaseTryAgain);
            }
            await refresh();
            return;
        }

        void Haptics.selectionAsync().catch(() => { });
        showToast(accept ? c.screen.nowFriendsWith(friendShortName(row)) : c.screen.requestDeclined);
        await refreshAll();
    }, [refresh, refreshAll, showToast, c]);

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
        showToast(c.screen.removedFriend(friendShortName(target)));
        await refreshAll();
    }, [pendingRemoval, refreshAll, showToast, c]);

    const handleSplitBill = useCallback((friend: FriendRowData) => {
        router.push({
            pathname: '/split-bill/create',
            params: {
                friendId: friend.user_id,
                friendName: friend.nickname?.trim() || friend.full_name || friend.username,
            },
        });
    }, []);

    const openPerson = useCallback((friend: FriendRowData) => {
        setSheetFriend(friend);
        actionSheet.current?.open(friend);
    }, []);

    const openAddFriend = useCallback(() => {
        void Haptics.selectionAsync().catch(() => { });
        router.push('/add-friend' as never);
    }, []);

    // ── Rows ────────────────────────────────────────────────────────────────
    const renderFriend = useCallback(({ item }: { item: FriendRowData }) => {
        const count = sharedGoals[item.user_id] ?? 0;
        return (
            <FriendRow
                row={item}
                balance={balances[item.user_id] ?? null}
                balanceLabel={balanceLabelFor(item.user_id)}
                contextLabel={count > 0 ? c.screen.sharedGoals(count) : null}
                onPress={openPerson}
                accessibilityLabel={c.screen.openPerson(item.username)}
                // The row is one button, which hides its children from
                // VoiceOver — without this the balance, the whole point of the
                // row, is never announced. Already-translated, so it needs no
                // key of its own.
                accessibilityValue={balanceLabelFor(item.user_id)}
            />
        );
    }, [sharedGoals, balances, balanceLabelFor, openPerson, c]);

    const removeCopy = friendsRemoveDialogCopy(pendingRemoval ? friendShortName(pendingRemoval) : '');

    return (
        <View style={styles.root}>
            <FlatList
                style={styles.list}
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
                refreshControl={
                    <RefreshControl
                        refreshing={loading}
                        onRefresh={refreshAll}
                        tintColor={F.accent}
                        colors={[F.accent]}
                    />
                }
                data={visibleFriends}
                keyExtractor={(row) => row.request_id}
                renderItem={renderFriend}
                removeClippedSubviews
                initialNumToRender={10}
                maxToRenderPerBatch={10}
                windowSize={11}
                ItemSeparatorComponent={Separator}
                ListHeaderComponent={
                    <View style={styles.header}>
                        <View style={styles.titleRow}>
                            <Text style={styles.title}>Friends</Text>
                            <Pressable
                                onPress={openAddFriend}
                                accessibilityRole="button"
                                accessibilityLabel={c.screen.addFriend}
                                style={styles.addBtn}
                            >
                                <UserPlus size={21} color={F.accent} strokeWidth={2} />
                            </Pressable>
                        </View>

                        <PendingRequests
                            incoming={data.incoming_pending}
                            busyId={busyId}
                            onRespond={handleRespond}
                            copy={c.requests}
                        />

                        {showFilter ? (
                            <FriendsSearchField
                                value={filter}
                                onChangeText={setFilter}
                                onClear={() => setFilter('')}
                                searching={false}
                                focused={filterFocused}
                                onFocus={() => setFilterFocused(true)}
                                onBlur={() => setFilterFocused(false)}
                                placeholder={c.screen.filterPlaceholder}
                                accessibilityLabel={c.screen.filterAccessibilityLabel}
                                clearAccessibilityLabel={c.screen.clearFilter}
                            />
                        ) : null}
                    </View>
                }
                ListEmptyComponent={
                    showEmptyListSkeleton ? (
                        <FriendsListSkeleton testID="friends-loading-skeleton" />
                    ) : showOffline ? (
                        <FriendsEmptyState
                            icon={<WifiOff size={32} color={EMPTY_STATE_ICON_COLOR.neutral} strokeWidth={1.6} />}
                            title={c.screen.offlineTitle}
                            body={c.screen.offlineBody}
                            action={{ label: c.screen.retry, onPress: refreshAll, variant: 'outline' }}
                        />
                    ) : hasFriends ? (
                        // The list is non-empty but the filter matched nothing.
                        <FriendsEmptyState
                            icon={<Users size={30} color={EMPTY_STATE_ICON_COLOR.neutral} strokeWidth={1.75} />}
                            tileSize={64}
                            title={c.screen.noFilterMatchTitle(filter.trim())}
                            body={c.screen.noFilterMatchBody}
                        />
                    ) : (
                        <FriendsEmptyState
                            icon={<Users size={34} color={EMPTY_STATE_ICON_COLOR.accent} strokeWidth={1.6} />}
                            tone="accent"
                            title={c.screen.emptyTitle}
                            body={c.screen.emptyBody}
                            action={{
                                label: c.screen.addFriend,
                                onPress: openAddFriend,
                                height: 50,
                                icon: <UserPlus size={18} color={F.onAccent} strokeWidth={2.2} />,
                            }}
                        />
                    )
                }
                ListFooterComponent={
                    error ? (
                        <Text style={styles.error} translate={false}>
                            {error}
                        </Text>
                    ) : null
                }
            />

            <FriendActionSheet
                ref={actionSheet}
                copy={c.actions}
                balance={sheetBalance}
                onBalanceAction={sheetBalance ? handleBalanceAction : null}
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
    header: { gap: 20, marginBottom: 12 },
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 44,
    },
    title: {
        color: F.textPrimary,
        fontFamily: 'Inter_700Bold',
        fontSize: 28,
        letterSpacing: -0.6,
    },
    addBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: F.surface,
        borderWidth: 1,
        borderColor: F.borderSubtle,
        alignItems: 'center',
        justifyContent: 'center',
    },
    separator: { height: 1, backgroundColor: F.borderSubtle, marginLeft: 63 },
    error: {
        color: F.danger,
        fontFamily: 'Inter_400Regular',
        fontSize: 13,
        textAlign: 'center',
        marginTop: 16,
    },
});

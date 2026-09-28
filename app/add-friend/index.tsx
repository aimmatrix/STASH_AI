// app/add-friend/index.tsx
//
// Dedicated "add a friend" screen: find someone by username/nickname, send or
// cancel a request, or fall back to an invite link when they're not on STASH.
// Pushed from app/(tabs)/friends.tsx's header button and empty-state CTA.
//
// This is where the Friends tab's always-on user search moved to (see the
// "Friends, simplified" redesign note at the top of app/(tabs)/friends.tsx) —
// the debounced typeahead, the send/cancel mutations and the invite fallback
// are lifted from that screen's previous implementation essentially unchanged,
// just re-homed here now that they have their own screen instead of living
// inline above the friends list.
//
// All copy lives in components/friends/friendsCopy.ts (see friendsAddFriendCopy
// and the shared friendsScreenCopy/friendsRequestsCopy/friendsSearchCopy/
// friendsAlertCopy builders) so interpolated strings stay translatable.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { ChevronLeft, Link2, Search, UserPlus } from 'lucide-react-native';
import { Text } from '../../components/Text';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import {
    cancelFriendRequest,
    searchUsers,
    sendFriendRequest,
    useFriends,
    type PendingRow,
    type UserSearchHit,
} from '../../hooks/useFriends';
import { confirmAction } from '../../lib/webConfirm';
import { shareInvite } from '../../lib/referral';
import { useAuth } from '../../context/AuthContext';
import { FriendAvatar } from '../../components/friends/FriendAvatar';
import { FriendsSearchField } from '../../components/friends/FriendsSearchField';
import { SearchResultRow } from '../../components/friends/SearchResultRow';
import { FriendsEmptyState, EMPTY_STATE_ICON_COLOR } from '../../components/friends/FriendsEmptyState';
import { FriendsToast } from '../../components/friends/FriendsToast';
import { useFriendsCopy } from '../../components/friends/friendsCopy';
import { F, HIT, MOTION, PRESS_SCALE, RADIUS, SPACING } from '../../components/friends/friendsTokens';
import { friendsRoute } from '../../lib/friendsTracking';

export default function AddFriendScreen() {
    // The friend-request emails say "Open Stash to accept" and link to
    // https://stashai.co.uk/add-friend (the universal link lands here). With
    // ?from=email the person came to answer a request, and requests live on
    // Friends, not in search: pass them straight through.
    const { from } = useLocalSearchParams<{ from?: string }>();
    useEffect(() => {
        if (from === 'email') router.replace(friendsRoute('email') as never);
    }, [from]);

    const { data, refresh } = useFriends();
    const { username: myUsername, nickname: myNickname } = useAuth();
    const c = useFriendsCopy();

    const [query, setQuery] = useState('');
    // Real focus state — the field autoFocuses on mount and reports back
    // through onFocus, so the emerald ring tracks the keyboard rather than
    // being faked on first render.
    const [focused, setFocused] = useState(false);
    const [searching, setSearching] = useState(false);
    const [searchFailed, setSearchFailed] = useState(false);
    const [searchHits, setSearchHits] = useState<UserSearchHit[]>([]);
    const [sendingFor, setSendingFor] = useState<string | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [toast, setToast] = useState<string | null>(null);
    const [searchNonce, setSearchNonce] = useState(0);

    const searchToken = useRef(0);
    const trimmedQuery = query.trim();

    // ── Search ──────────────────────────────────────────────────────────────
    // Debounced typeahead, copied as-is from the Friends tab's previous inline
    // search: a monotonically-increasing token guards against a slow response
    // for an older query overwriting a newer one.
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
        const res = await sendFriendRequest(username, { source: 'friends_search' });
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

    // Mirrors app/(tabs)/friends.tsx's previous handleCancel exactly: a native
    // confirm before the mutation, and a busy flag on the row while it's in
    // flight (see components/friends/RequestsSection.tsx's OutgoingRow, which
    // this screen's own OutgoingRow below is modelled on).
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

    // ── Body, by state ─────────────────────────────────────────────────────
    const outgoing = data.outgoing_pending;

    let body: React.ReactNode = null;
    if (!trimmedQuery) {
        body = outgoing.length > 0 ? (
            <View style={styles.outgoingSection}>
                <Text style={styles.sectionEyebrow}>{c.requests.sentByYou}</Text>
                {outgoing.map((row) => (
                    <OutgoingRow
                        key={row.request_id}
                        row={row}
                        busy={busyId === row.request_id}
                        onCancel={handleCancel}
                        cancelLabel={c.addFriend.cancelButtonLabel}
                        cancelAccessibilityLabel={c.requests.cancelAccessibilityLabel(row.username)}
                    />
                ))}
            </View>
        ) : null;
    } else if (searching) {
        // The search field itself already shows a spinner — no separate
        // loading affordance needed below it.
        body = null;
    } else if (searchFailed) {
        body = (
            <FriendsEmptyState
                icon={<Search size={28} color={EMPTY_STATE_ICON_COLOR.danger} strokeWidth={1.75} />}
                tone="danger"
                tileSize={60}
                title={c.screen.searchFailedTitle}
                body={c.screen.searchFailedBody}
                action={{ label: c.screen.tryAgain, onPress: retrySearch, variant: 'neutral', height: 44 }}
            />
        );
    } else if (visibleHits.length > 0) {
        body = (
            <View style={styles.hitsSection}>
                {visibleHits.map((hit) => (
                    <SearchResultRow
                        key={hit.user_id}
                        hit={hit}
                        sending={sendingFor === hit.username}
                        onAdd={handleSendRequest}
                        copy={c.search}
                    />
                ))}
            </View>
        );
    } else {
        body = (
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
        );
    }

    return (
        <SafeAreaView style={styles.root} edges={['top']}>
            <View style={styles.header}>
                <Pressable
                    onPress={() => router.back()}
                    accessibilityRole="button"
                    accessibilityLabel={c.addFriend.backAccessibilityLabel}
                    style={styles.backBtn}
                >
                    <ChevronLeft size={24} color={F.textPrimary} strokeWidth={2} />
                </Pressable>
                <Text style={styles.title}>{c.addFriend.title}</Text>
            </View>

            <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
            >
                <FriendsSearchField
                    value={query}
                    onChangeText={setQuery}
                    onClear={() => setQuery('')}
                    searching={searching}
                    focused={focused}
                    autoFocus
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    placeholder={c.screen.searchPlaceholder}
                    accessibilityLabel={c.screen.searchAccessibilityLabel}
                    clearAccessibilityLabel={c.screen.clearSearch}
                />

                {body}

                <Pressable
                    onPress={handleInvite}
                    accessibilityRole="button"
                    accessibilityLabel={c.addFriend.inviteRowLabel}
                    style={({ pressed }) => [
                        styles.inviteRow,
                        pressed && { transform: [{ scale: PRESS_SCALE.row }] },
                    ]}
                >
                    <View style={styles.inviteIconTile}>
                        <Link2 size={20} color={F.textSecondary} strokeWidth={1.9} />
                    </View>
                    <Text style={styles.inviteLabel}>{c.addFriend.inviteRowLabel}</Text>
                </Pressable>
            </ScrollView>

            <FriendsToast message={toast} onDismiss={() => setToast(null)} />
        </SafeAreaView>
    );
}

/** One outgoing (sent-by-you) pending request row. */
function OutgoingRow({
    row,
    busy,
    onCancel,
    cancelLabel,
    cancelAccessibilityLabel,
}: {
    row: PendingRow;
    busy: boolean;
    onCancel: (requestId: string, username: string) => void;
    cancelLabel: string;
    cancelAccessibilityLabel: string;
}) {
    // Same naming rule as components/friends/SearchResultRow.tsx: lead with
    // the nickname when it's set and differs from the @username, otherwise
    // show @username with full_name underneath.
    const nickname = row.nickname?.trim();
    const leadWithNickname = !!nickname && nickname.toLowerCase() !== row.username.toLowerCase();
    const title = leadWithNickname ? nickname : `@${row.username}`;
    const subtitle = leadWithNickname ? `@${row.username}` : row.full_name;

    return (
        <View style={styles.outgoingRow}>
            <FriendAvatar username={row.username} avatarUrl={row.avatar_url} size={46} />
            <View style={styles.outgoingBody}>
                <Text style={styles.outgoingName} numberOfLines={1} translate={false}>
                    {title}
                </Text>
                {subtitle ? (
                    <Text style={styles.outgoingHandle} numberOfLines={1} translate={false}>
                        {subtitle}
                    </Text>
                ) : null}
            </View>
            <Pressable
                onPress={() => onCancel(row.request_id, row.username)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityState={{ disabled: busy, busy }}
                accessibilityLabel={cancelAccessibilityLabel}
                style={({ pressed }) => [
                    styles.cancelBtn,
                    pressed && !busy && { transform: [{ scale: PRESS_SCALE.button }] },
                    busy && styles.cancelBtnBusy,
                ]}
            >
                {busy ? (
                    <ActivityIndicator size="small" color={F.textSecondary} />
                ) : (
                    <Text style={styles.cancelBtnLabel}>{cancelLabel}</Text>
                )}
            </Pressable>
        </View>
    );
}

const styles = StyleSheet.create({
    root: {
        flex: 1,
        backgroundColor: F.bg,
        paddingHorizontal: SPACING.screenX,
        // SafeAreaView supplies the device inset (59pt on Dynamic Island,
        // 24-48dp on Android); this is just breathing room under it. The
        // sibling route app/add-friend/[username].tsx does the same.
        paddingTop: 12,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        height: HIT,
        gap: 8,
    },
    backBtn: {
        width: HIT,
        height: HIT,
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: -10,
    },
    title: {
        color: F.textPrimary,
        fontFamily: 'Inter_700Bold',
        fontSize: 22,
        flexShrink: 1,
    },
    scroll: { flex: 1 },
    scrollContent: {
        gap: SPACING.sectionGap,
        paddingTop: 20,
        paddingBottom: 40,
    },
    outgoingSection: { gap: SPACING.rowGap },
    sectionEyebrow: {
        color: F.textTertiary,
        fontFamily: 'Inter_700Bold',
        fontSize: 12,
        letterSpacing: 1.4,
        textTransform: 'uppercase',
        marginBottom: 2,
    },
    hitsSection: { gap: SPACING.rowGap },
    outgoingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: RADIUS.row,
        backgroundColor: F.surface,
    },
    outgoingBody: { flex: 1, minWidth: 0 },
    outgoingName: {
        color: F.textPrimary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 15.5,
    },
    outgoingHandle: {
        color: F.textTertiary,
        fontFamily: 'Inter_400Regular',
        fontSize: 13,
        marginTop: 2,
    },
    cancelBtn: {
        height: HIT,
        paddingHorizontal: 16,
        borderRadius: RADIUS.button,
        borderWidth: 1,
        borderColor: F.borderStrong,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    cancelBtnBusy: { opacity: 0.6 },
    cancelBtnLabel: {
        color: F.textSecondary,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 14,
    },
    inviteRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 14,
    },
    inviteIconTile: {
        width: 46,
        height: 46,
        borderRadius: 15,
        backgroundColor: F.surface,
        borderWidth: 1,
        borderColor: F.borderStrong,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    inviteLabel: {
        color: F.textPrimary,
        fontFamily: 'Inter_500Medium',
        fontSize: 15.5,
        flexShrink: 1,
    },
});

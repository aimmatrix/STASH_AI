import { useUiLanguage } from '../../lib/i18n/useUiLanguage';
import { router, useLocalSearchParams } from 'expo-router';
import { pushSolonCall } from '@/lib/solonCallRoute';
import * as Haptics from 'expo-haptics';
import { Check, CheckCheck, ChevronRight, MessageCircle, Phone } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { useGoals } from '../../hooks/useGoals';
import type { Goal } from '../../hooks/useGoals';
import {
    useChatPreviews,
    formatChatTime,
    type ChatStatus,
} from '../../hooks/useChatPreviews';
import { useChatListTyping } from '../../hooks/useChatListTyping';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../lib/supabase';
import { canUseSolonCall } from '../../lib/subscription';
import { isSolonFreeCallEligible } from '../../lib/solonFreeCall';
import { ProPaywallModal } from '../../components/ProPaywallModal';
import { Analytics } from '../../lib/analytics';
import { translateUiString } from '../../lib/i18n/translationStore';
import TypingDots from '../../components/TypingDots';
import ChatListSkeleton from '../../components/skeletons/ChatListSkeleton';
import { orderChatsByRecentActivity } from '../../lib/chatListOrder';
import { HOME_WIDE_MIN_WIDTH, useWideLayout } from '../../hooks/useWideLayout';
import { ChatPaneContext, type ChatPane } from '../../context/ChatPaneContext';
import AssistantChat from '../assistant/[id]';
import GoalChatScreen from '../goal-chat/[id]';

// The Chat tab used to present Atlas / Solon / Simulator as three co-equal
// rows — the single clearest activation-path confusion: a new user had no idea
// who to talk to. It now leads with ONE coach offering two actions (Message →
// Atlas text, Call → Solon voice, the differentiator), the Simulator demoted to
// a tool, and group chats below. See lib/analytics coachMessageTapped/coachCallTapped.
type GoalRow = { kind: 'goal'; key: string; goal: Goal };
// Wide screens open a conversation beside the list instead of pushing it.
type OpenChat = { kind: 'assistant'; persona: string } | { kind: 'goal'; goalId: string };

const COLORS = {
    bg: '#0B1220',
    surface: '#111827',
    surfaceAlt: '#0F1623',
    border: '#1F2937',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    amber: '#F59E0B',
    sectionLabel: '#6B7280',
};

const STATUS_LABELS: Record<ChatStatus, string> = {
    new_chat: 'New Chat',
    new_message: 'New message',
    received: 'Received',
    read: 'Read',
    delivered: 'Delivered',
};

interface StatusPreview {
    status: ChatStatus;
    lastActivityAt: string | null;
}

function StatusIndicator({ status }: { status: ChatStatus }) {
    if (status === 'new_chat') {
        return <View style={[styles.statusGlyph, styles.statusGlyphNewChat]} />;
    }
    if (status === 'new_message') {
        // Filled emerald dot to draw attention. No check — the badge does that.
        return <View style={[styles.statusGlyph, styles.statusGlyphNewMessage]} />;
    }
    if (status === 'received') {
        return <Check size={14} color={COLORS.amber} strokeWidth={3} />;
    }
    if (status === 'read') {
        return <CheckCheck size={14} color="#3B82F6" strokeWidth={2.5} />;
    }
    // delivered
    return <Check size={14} color={COLORS.textMuted} strokeWidth={2.5} />;
}

// The unified coach front door. One identity, two doors — Message (Atlas text)
// and Call (Solon voice). The unread dot reflects an unopened coach message so a
// proactive nudge still pulls the user in, without re-introducing two strangers.
const CoachCard = memo(function CoachCard({
    hasUnread,
    showFreeCallOffer,
    selected = false,
    onMessage,
    onCall,
}: {
    hasUnread: boolean;
    showFreeCallOffer: boolean;
    /** Wide screens: the coach's chat is the one open beside the list. */
    selected?: boolean;
    onMessage: () => void;
    onCall: () => void;
}) {
    const subtitle = hasUnread
        ? translateUiString('Your coach has a new message for you')
        : showFreeCallOffer
            ? translateUiString('Try a free call with Solon — ask before you splurge')
            : translateUiString('Your AI money team — ask anything, or get a call');

    return (
        <View style={[styles.coachCard, selected && styles.coachCardSelected]}>
            <View style={styles.coachHeader}>
                <View style={styles.coachAvatarWrap}>
                    <View style={styles.coachAvatar}>
                        <Text style={styles.coachAvatarEmoji}>🤖</Text>
                    </View>
                    <View style={styles.onlineDot} />
                </View>
                <View style={styles.coachHeaderText}>
                    <Text style={styles.coachTitle} numberOfLines={1}>
                        {translateUiString('Your Coach')}
                    </Text>
                    <Text style={styles.coachSubtitle} numberOfLines={2}>
                        {subtitle}
                    </Text>
                </View>
                {hasUnread ? <View style={styles.coachUnreadDot} /> : null}
            </View>
            <View style={styles.coachActions}>
                <Pressable
                    ph-label="chats.message-coach"
                    onPress={onMessage}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Message your coach')}
                    style={[styles.coachBtn, styles.coachBtnPrimary]}
                >
                    <MessageCircle size={18} color="#0B1220" strokeWidth={2.5} />
                    <Text style={styles.coachBtnPrimaryText}>{translateUiString('Message')}</Text>
                </Pressable>
                <Pressable
                    ph-label="chats.call-coach"
                    onPress={onCall}
                    accessibilityRole="button"
                    accessibilityLabel={
                        showFreeCallOffer
                            ? translateUiString('Call your coach — 1 free call available')
                            : translateUiString('Call your coach')
                    }
                    style={[styles.coachBtn, styles.coachBtnSecondary, showFreeCallOffer && styles.coachBtnWithBadge]}
                >
                    <Phone size={18} color={COLORS.emerald} strokeWidth={2.5} />
                    <Text style={styles.coachBtnSecondaryText}>{translateUiString('Call')}</Text>
                    {showFreeCallOffer ? (
                        <View style={styles.freeCallBadge}>
                            <Text style={styles.freeCallBadgeText} numberOfLines={1}>
                                {translateUiString('1 free call')}
                            </Text>
                        </View>
                    ) : null}
                </Pressable>
            </View>
        </View>
    );
});

// The Time Travel Simulator is a one-shot tool, not a conversation, so it lives
// under TOOLS rather than masquerading as an assistant.
const ToolsSection = memo(function ToolsSection({ onSimulator }: { onSimulator: () => void }) {
    return (
        <>
            <Text style={styles.sectionLabel}>{translateUiString('TOOLS')}</Text>
            <Pressable
                ph-label="chats.simulator"
                onPress={onSimulator}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Open the what-if simulator')}
                style={styles.rowTouch}
            >
                <View style={styles.row}>
                    <View style={styles.avatarWrap}>
                        <View style={styles.avatar}>
                            <Text style={styles.avatarEmoji}>🔮</Text>
                        </View>
                    </View>
                    <View style={styles.rowContent}>
                        <Text style={styles.rowTitle} numberOfLines={1}>
                            {translateUiString('What-if simulator')}
                        </Text>
                        <View style={styles.statusRow}>
                            <Text style={[styles.statusLabel, styles.statusLabelDelivered]} numberOfLines={1}>
                                {translateUiString('See your balance after a purchase')}
                            </Text>
                        </View>
                    </View>
                    <ChevronRight size={18} color={COLORS.textMuted} />
                </View>
            </Pressable>
        </>
    );
});

// Memoized goal row receiving only primitives, so a typing event or preview
// update for ONE chat re-renders only that row instead of the whole list.
const ChatRow = memo(function ChatRow({
    item,
    showGroupsHeader,
    status,
    lastActivityAt,
    unreadCount,
    typingNow,
    selected = false,
    onPress,
}: {
    item: GoalRow;
    showGroupsHeader: boolean;
    status: ChatStatus;
    lastActivityAt: string | null;
    unreadCount: number;
    typingNow: boolean;
    selected?: boolean;
    onPress: (row: GoalRow) => void;
}) {
    const timeLabel = formatChatTime(lastActivityAt);
    const hasUnread = status === 'new_message' && unreadCount > 0;
    const unreadDisplay = unreadCount > 9 ? '9+' : String(unreadCount);

    return (
        <View>
            {showGroupsHeader && (
                <Text style={[styles.sectionLabel, styles.sectionLabelGroup]}>
                    {translateUiString('GROUP CHATS')}
                </Text>
            )}
            <Pressable
                ph-label="chats.open"
                onPress={() => onPress(item)}
                accessibilityRole="button"
                accessibilityLabel={`${translateUiString('Open')} ${item.goal.name ?? translateUiString('group goal')} ${translateUiString('chat —')} ${translateUiString(STATUS_LABELS[status])}${
                    hasUnread ? `, ${unreadCount} ${translateUiString('unread')}` : ''
                }`}
                accessibilityState={{ selected }}
                style={[styles.rowTouch, selected && styles.rowSelected]}
            >
                <View style={styles.row}>
                    <View style={styles.avatarWrap}>
                        <View style={styles.avatar}>
                            <Text style={styles.avatarEmoji}>{item.goal.emoji || '🎯'}</Text>
                        </View>
                    </View>
                    <View style={styles.rowContent}>
                        <Text
                            style={[styles.rowTitle, hasUnread && styles.rowTitleUnread]}
                            numberOfLines={1}
                        >
                            {item.goal.name ?? 'Untitled goal'}
                        </Text>
                        <View style={styles.statusRow}>
                            {typingNow ? (
                                <>
                                    <TypingDots size={5} color={COLORS.emerald} />
                                    <Text
                                        style={[styles.statusLabel, styles.statusLabelRead]}
                                        numberOfLines={1}
                                    >
                                        typing…
                                    </Text>
                                </>
                            ) : (
                                <>
                                    <StatusIndicator status={status} />
                                    <Text
                                        style={[
                                            styles.statusLabel,
                                            status === 'new_chat' && styles.statusLabelNewChat,
                                            status === 'new_message' && styles.statusLabelNewMessage,
                                            status === 'received' && styles.statusLabelReceived,
                                            status === 'read' && styles.statusLabelRead,
                                            status === 'delivered' && styles.statusLabelDelivered,
                                        ]}
                                        numberOfLines={1}
                                    >
                                        {STATUS_LABELS[status]}
                                        {timeLabel ? (
                                            <Text style={styles.statusTime}>{`  ·  ${timeLabel}`}</Text>
                                        ) : null}
                                    </Text>
                                </>
                            )}
                        </View>
                    </View>
                    {hasUnread ? (
                        <View style={styles.unreadCountBadge}>
                            <Text style={styles.unreadCountBadgeText} numberOfLines={1}>
                                {unreadDisplay}
                            </Text>
                        </View>
                    ) : null}
                    <ChevronRight size={18} color={COLORS.textMuted} />
                </View>
            </Pressable>
        </View>
    );
});

export default function ChatList() {
    const memoLanguage = useUiLanguage();
    const { goals, loading: goalsLoading, refetch: refetchGoals } = useGoals();
    const params = useLocalSearchParams<{ solonImpulse?: string; solonFlag?: string }>();
    const { user } = useAuth();
    const [paywallVisible, setPaywallVisible] = useState(false);
    const [showFreeCallOffer, setShowFreeCallOffer] = useState(false);
    const freeCallBadgeShownRef = useRef(false);

    // Forward legacy deep-links that used to land on the Atlas chat directly.
    useEffect(() => {
        const qs: string[] = [];
        if (params.solonImpulse) qs.push(`solonImpulse=${encodeURIComponent(params.solonImpulse)}`);
        if (params.solonFlag) qs.push(`solonFlag=${encodeURIComponent(params.solonFlag)}`);
        if (qs.length > 0) {
            const url = `/assistant/atlas?${qs.join('&')}`;
            router.replace(url as never);
        }
    }, [params.solonImpulse, params.solonFlag]);

    const sharedGoals: Goal[] = useMemo(
        () => (goals ?? []).filter((g) => g.is_shared),
        [goals],
    );

    const sharedGoalIds = useMemo(() => sharedGoals.map((g) => g.id), [sharedGoals]);
    const { assistants, groups, loading: previewsLoading, refresh: refreshPreviews, markOpenedLocal } = useChatPreviews(sharedGoalIds);
    const { isTyping } = useChatListTyping(sharedGoalIds, user?.id ?? null);

    // Pull-to-refresh reloads both the goal list and the chat previews.
    const [refreshing, setRefreshing] = useState(false);
    const handleRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await Promise.all([refetchGoals(), refreshPreviews()]);
        } finally {
            setRefreshing(false);
        }
    }, [refetchGoals, refreshPreviews]);

    // A proactive coach message lands as 'new_message' on either persona's
    // conversation row; surface it on the single coach card so the nudge isn't lost.
    const coachHasUnread =
        assistants.atlas.status === 'new_message' || assistants.solon.status === 'new_message';

    // Growth plan #7 — surface the one free Solon call on the Coach card for
    // eligible free users. Re-check on mount so a spent call clears the badge.
    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const eligible = await isSolonFreeCallEligible();
                if (cancelled) return;
                setShowFreeCallOffer(eligible);
                if (eligible && !freeCallBadgeShownRef.current) {
                    freeCallBadgeShownRef.current = true;
                    try { Analytics.solonFreeCallBadgeShown(); } catch { /* best-effort */ }
                }
            } catch { /* non-fatal */ }
        })();
        return () => { cancelled = true; };
    }, []);

    const rows: GoalRow[] = useMemo(
        () => orderChatsByRecentActivity(sharedGoals, groups)
            .map((g) => ({ kind: 'goal', key: `goal-${g.id}`, goal: g })),
        [sharedGoals, groups],
    );

    // Unfolded foldable or iPad in landscape: the list on the left half, the open
    // chat on the right, so the divider sits on the fold. Atlas is open to start.
    const wide = useWideLayout(HOME_WIDE_MIN_WIDTH);
    const { width: windowWidth } = useWindowDimensions();
    const listWidth = Math.round(Math.min(460, Math.max(320, windowWidth / 2)));
    const [openChat, setOpenChat] = useState<OpenChat>({ kind: 'assistant', persona: 'atlas' });
    // A group chat the user has since left falls back to the coach.
    const shownChat: OpenChat =
        openChat.kind === 'goal' && !sharedGoals.some((g) => g.id === openChat.goalId)
            ? { kind: 'assistant', persona: 'atlas' }
            : openChat;
    const shownKey = shownChat.kind === 'goal' ? `goal-${shownChat.goalId}` : `assistant-${shownChat.persona}`;
    const pane: ChatPane = useMemo(
        () => shownChat.kind === 'goal'
            ? { embedded: true, params: { id: shownChat.goalId } }
            : {
                embedded: true,
                params: { id: shownChat.persona },
                onSwitchPersona: (persona: string) => setOpenChat({ kind: 'assistant', persona }),
            },
        // shownKey captures everything the pane depends on.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [shownKey],
    );
    const selectedGoalId = wide && shownChat.kind === 'goal' ? shownChat.goalId : null;

    const openMessage = useCallback(() => {
        Haptics.selectionAsync();
        Analytics.coachMessageTapped();
        markOpenedLocal('assistant', 'atlas');
        if (wide) {
            setOpenChat({ kind: 'assistant', persona: 'atlas' });
            return;
        }
        router.push('/assistant/atlas' as never);
    }, [markOpenedLocal, wide]);

    // Mirror the assistant screen's gate exactly: Pro is unlimited; a free user
    // gets ONE call, ever, else the paywall. The authoritative
    // consume still happens server-side per voice turn.
    const startCall = useCallback(async () => {
        Haptics.selectionAsync();
        Analytics.coachCallTapped();
        const access = await canUseSolonCall();
        if (!access.allowed) {
            setPaywallVisible(true);
            return;
        }
        if (access.isFreeCall) {
            try { Analytics.solonFreeCallStarted(); } catch { /* best-effort */ }
            try { Analytics.solonFreeCallTaken(); } catch { /* best-effort */ }
        }
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        pushSolonCall((path) => router.push(path), access.isFreeCall);
    }, []);

    const openSimulator = useCallback(() => {
        Haptics.selectionAsync();
        router.push('/simulator' as never);
    }, []);

    const handlePress = useCallback((row: GoalRow) => {
        Haptics.selectionAsync();
        markOpenedLocal('goal', row.goal.id);
        // Fire an immediate upsert so the focus refetch on return cannot
        // resurrect the badge if the chat screen's own upsert hasn't yet
        // reached the DB. Fire-and-forget; the chat screen will also do
        // its own upsert on mount + on every new realtime message.
        if (user?.id) {
            const goalId = row.goal.id;
            void supabase
                .from('goal_chat_views')
                .upsert(
                    { user_id: user.id, goal_id: goalId, last_viewed_at: new Date().toISOString() },
                    { onConflict: 'user_id,goal_id' },
                );
        }
        if (wide) {
            setOpenChat({ kind: 'goal', goalId: row.goal.id });
            return;
        }
        router.push(`/goal-chat/${row.goal.id}` as never);
    }, [markOpenedLocal, user?.id, wide]);

    const previewFor = useCallback((row: GoalRow): StatusPreview & { unreadCount: number } => {
        const g = groups[row.goal.id];
        if (!g) return { status: 'new_chat', lastActivityAt: null, unreadCount: 0 };
        return g;
    }, [groups]);

    const renderRow = useCallback(({ item, index }: { item: GoalRow; index: number }) => {
        const preview = previewFor(item);
        return (
            <ChatRow
                item={item}
                showGroupsHeader={index === 0}
                status={preview.status}
                lastActivityAt={preview.lastActivityAt}
                unreadCount={preview.unreadCount}
                typingNow={isTyping(item.goal.id)}
                selected={item.goal.id === selectedGoalId}
                onPress={handlePress}
            />
        );
    }, [previewFor, isTyping, handlePress, selectedGoalId]);

    const listHeader = useMemo(
        () => (
            <View>
                <CoachCard
                    hasUnread={coachHasUnread}
                    showFreeCallOffer={showFreeCallOffer}
                    selected={wide && shownChat.kind === 'assistant'}
                    onMessage={openMessage}
                    onCall={startCall}
                />
                <ToolsSection onSimulator={openSimulator} />
            </View>
        ),
        [coachHasUnread, showFreeCallOffer, wide, shownChat.kind, openMessage, startCall, openSimulator],
    );

    const chatDataLoading = goalsLoading || previewsLoading;
    const showChatSkeleton = chatDataLoading && rows.length === 0;

    const listFooter = useMemo(() => {
        if (showChatSkeleton) {
            return <ChatListSkeleton testID="chat-loading-skeleton" />;
        }
        if (sharedGoals.length === 0) {
            return (
                <View style={styles.emptyHint}>
                    <Text style={styles.emptyHintText}>
                        {translateUiString(
                            'No group chats yet. Convert a personal goal to a shared goal from the Goals tab to start one with friends.', memoLanguage
                        )}
                    </Text>
                </View>
            );
        }
        return null;
    }, [showChatSkeleton, sharedGoals.length, memoLanguage]);

    return (
        <View style={[styles.container, wide && styles.split]}>
            <View style={wide ? [styles.listPane, { width: listWidth }] : styles.fill}>
            <FlatList
                data={rows}
                keyExtractor={(r) => r.key}
                renderItem={renderRow}
                ListHeaderComponent={listHeader}
                contentContainerStyle={styles.listContent}
                ItemSeparatorComponent={() => <View style={styles.divider} />}
                ListFooterComponent={listFooter}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor="#10B981" colors={['#10B981']} />
                }
            />
            </View>
            {wide ? (
                <View style={styles.chatPane} testID="chat-wide-pane">
                    <ChatPaneContext.Provider value={pane}>
                        {shownChat.kind === 'goal'
                            ? <GoalChatScreen key={shownKey} />
                            : <AssistantChat key={shownKey} />}
                    </ChatPaneContext.Provider>
                </View>
            ) : null}
            <ProPaywallModal
                visible={paywallVisible}
                onClose={() => setPaywallVisible(false)}
                trigger="solon_call"
            />
        </View>
    );
}

const AVATAR_SIZE = 52;
const ROW_HORIZONTAL_PADDING = 16;
const AVATAR_GAP = 14;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: COLORS.bg,
    },
    split: {
        flexDirection: 'row',
    },
    fill: {
        flex: 1,
    },
    listPane: {
        borderRightWidth: StyleSheet.hairlineWidth,
        borderRightColor: COLORS.border,
    },
    chatPane: {
        flex: 1,
        minWidth: 0,
    },
    listContent: {
        paddingTop: 4,
        paddingBottom: 32,
    },
    // ── Coach front door ────────────────────────────────────────────────
    coachCard: {
        marginHorizontal: ROW_HORIZONTAL_PADDING,
        marginTop: 12,
        marginBottom: 4,
        padding: 16,
        borderRadius: 18,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.22)',
    },
    coachCardSelected: {
        borderColor: COLORS.emerald,
        backgroundColor: '#16202E',
    },
    coachHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    coachAvatarWrap: {
        width: AVATAR_SIZE,
        height: AVATAR_SIZE,
        marginRight: AVATAR_GAP,
        position: 'relative',
    },
    coachAvatar: {
        width: AVATAR_SIZE,
        height: AVATAR_SIZE,
        borderRadius: AVATAR_SIZE / 2,
        backgroundColor: 'rgba(16,185,129,0.12)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.28)',
    },
    coachAvatarEmoji: {
        fontSize: 28,
        lineHeight: 32,
    },
    coachHeaderText: {
        flex: 1,
        minWidth: 0,
    },
    coachTitle: {
        color: COLORS.text,
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
        marginBottom: 3,
    },
    coachSubtitle: {
        color: COLORS.textMuted,
        fontSize: 13,
        lineHeight: 18,
        fontFamily: 'Inter_400Regular',
    },
    coachUnreadDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: COLORS.emerald,
        marginLeft: 8,
        alignSelf: 'flex-start',
        marginTop: 4,
    },
    coachActions: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 16,
    },
    coachBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        minHeight: 46,
        borderRadius: 12,
    },
    coachBtnPrimary: {
        backgroundColor: COLORS.emerald,
    },
    coachBtnPrimaryText: {
        color: '#0B1220',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    coachBtnSecondary: {
        backgroundColor: 'transparent',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.45)',
    },
    coachBtnSecondaryText: {
        color: COLORS.emerald,
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    coachBtnWithBadge: {
        position: 'relative',
    },
    freeCallBadge: {
        position: 'absolute',
        top: -8,
        right: -4,
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 999,
        backgroundColor: COLORS.emerald,
        borderWidth: 1,
        borderColor: COLORS.surface,
    },
    freeCallBadgeText: {
        color: '#0B1220',
        fontSize: 10,
        lineHeight: 12,
        fontFamily: 'Inter_700Bold',
    },
    // ── Section labels + rows (tools / group chats) ─────────────────────
    sectionLabel: {
        color: COLORS.sectionLabel,
        fontSize: 11,
        fontFamily: 'Inter_700Bold',
        letterSpacing: 1.2,
        paddingHorizontal: ROW_HORIZONTAL_PADDING,
        paddingTop: 22,
        paddingBottom: 6,
    },
    sectionLabelGroup: {
        paddingTop: 22,
    },
    // alignSelf, not width: '100%'. The White theme reads a percentage width on a
    // filled view as a progress bar and tints it, which painted these rows as
    // grey edge-to-edge bars. They are meant to sit flat on the page.
    rowTouch: {
        alignSelf: 'stretch',
        backgroundColor: COLORS.bg,
    },
    rowSelected: {
        backgroundColor: '#16202E',
    },
    row: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: ROW_HORIZONTAL_PADDING,
        paddingVertical: 12,
    },
    avatarWrap: {
        width: AVATAR_SIZE,
        height: AVATAR_SIZE,
        marginRight: AVATAR_GAP,
        position: 'relative',
    },
    avatar: {
        width: AVATAR_SIZE,
        height: AVATAR_SIZE,
        borderRadius: AVATAR_SIZE / 2,
        backgroundColor: 'rgba(16,185,129,0.10)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.22)',
    },
    avatarEmoji: {
        fontSize: 26,
        lineHeight: 30,
    },
    onlineDot: {
        position: 'absolute',
        right: 0,
        bottom: 2,
        width: 12,
        height: 12,
        borderRadius: 6,
        backgroundColor: COLORS.emerald,
        borderWidth: 2,
        borderColor: COLORS.surface,
    },
    rowTitleUnread: {
        color: COLORS.text,
    },
    rowContent: {
        flex: 1,
        minWidth: 0,
        justifyContent: 'center',
    },
    rowTitle: {
        color: COLORS.text,
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
        marginBottom: 4,
    },
    statusRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    statusGlyph: {
        width: 12,
        height: 12,
        borderRadius: 2,
    },
    statusGlyphNewChat: {
        backgroundColor: COLORS.emerald,
    },
    statusGlyphNewMessage: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: COLORS.emerald,
    },
    statusLabel: {
        color: COLORS.textMuted,
        fontSize: 13,
        fontFamily: 'Inter_600SemiBold',
        flexShrink: 1,
    },
    statusLabelNewChat: {
        color: COLORS.emerald,
    },
    statusLabelNewMessage: {
        color: COLORS.emerald,
        fontFamily: 'Inter_700Bold',
    },
    statusLabelReceived: {
        color: COLORS.amber,
    },
    statusLabelRead: {
        color: '#3B82F6',
    },
    statusLabelDelivered: {
        color: COLORS.textMuted,
    },
    unreadCountBadge: {
        minWidth: 22,
        height: 22,
        borderRadius: 11,
        paddingHorizontal: 7,
        backgroundColor: '#3B82F6',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 8,
    },
    unreadCountBadgeText: {
        color: '#fff',
        fontSize: 12,
        fontFamily: 'Inter_700Bold',
        lineHeight: 14,
    },
    statusTime: {
        color: COLORS.textMuted,
        fontFamily: 'Inter_400Regular',
    },
    divider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: COLORS.border,
        marginLeft: ROW_HORIZONTAL_PADDING + AVATAR_SIZE + AVATAR_GAP,
    },
    emptyHint: {
        marginTop: 24,
        marginHorizontal: ROW_HORIZONTAL_PADDING,
        padding: 14,
        borderRadius: 12,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    emptyHintText: {
        color: COLORS.textMuted,
        fontSize: 13,
        lineHeight: 19,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
});

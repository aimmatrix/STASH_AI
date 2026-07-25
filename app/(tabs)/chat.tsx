import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Check, CheckCheck, ChevronRight, MessageCircle, Phone } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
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

// The Chat tab used to present Atlas / Solon / Simulator as three co-equal
// rows — the single clearest activation-path confusion: a new user had no idea
// who to talk to. It now leads with ONE coach offering two actions (Message →
// Atlas text, Call → Solon voice, the differentiator), the Simulator demoted to
// a tool, and group chats below. See lib/analytics coachMessageTapped/coachCallTapped.
type GoalRow = { kind: 'goal'; key: string; goal: Goal };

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
    onMessage,
    onCall,
}: {
    hasUnread: boolean;
    showFreeCallOffer: boolean;
    onMessage: () => void;
    onCall: () => void;
}) {
    const subtitle = hasUnread
        ? translateUiString('Your coach has a new message for you')
        : showFreeCallOffer
            ? translateUiString('Try a free call with Solon — ask before you splurge')
            : translateUiString('Your AI money team — ask anything, or get a call');

    return (
        <View style={styles.coachCard}>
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
                    onPress={onMessage}
                    accessibilityRole="button"
                    accessibilityLabel={translateUiString('Message your coach')}
                    style={[styles.coachBtn, styles.coachBtnPrimary]}
                >
                    <MessageCircle size={18} color="#0B1220" strokeWidth={2.5} />
                    <Text style={styles.coachBtnPrimaryText}>{translateUiString('Message')}</Text>
                </Pressable>
                <Pressable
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
                onPress={onSimulator}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Open Time Travel Simulator')}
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
                            {translateUiString('Time Travel Simulator')}
                        </Text>
                        <View style={styles.statusRow}>
                            <Text style={[styles.statusLabel, styles.statusLabelDelivered]} numberOfLines={1}>
                                {translateUiString('See the future impact of a purchase')}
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
    onPress,
}: {
    item: GoalRow;
    showGroupsHeader: boolean;
    status: ChatStatus;
    lastActivityAt: string | null;
    unreadCount: number;
    typingNow: boolean;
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
                onPress={() => onPress(item)}
                accessibilityRole="button"
                accessibilityLabel={`${translateUiString('Open')} ${item.goal.name ?? translateUiString('group goal')} ${translateUiString('chat —')} ${translateUiString(STATUS_LABELS[status])}${
                    hasUnread ? `, ${unreadCount} ${translateUiString('unread')}` : ''
                }`}
                style={styles.rowTouch}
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

// The impulse door. Deliberately NOT a third button on the coach card — three
// co-equal choices is the exact activation-path confusion the card above was
// built to remove. This is framed as an *intent* ("about to buy something?"),
// which is the job the user actually arrives with, and it opens Solon's text
// chat so they can talk it out without having to take a call.
const ImpulseRow = memo(function ImpulseRow({
    hasUnread,
    onPress,
}: {
    hasUnread: boolean;
    onPress: () => void;
}) {
    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={translateUiString('About to buy something? Talk it through with Solon')}
            style={styles.impulseRow}
        >
            <View style={styles.impulseAvatar}>
                <Text style={styles.impulseAvatarEmoji}>🦉</Text>
            </View>
            <View style={styles.impulseText}>
                <Text style={styles.impulseTitle} numberOfLines={1}>
                    {translateUiString('About to buy something?')}
                </Text>
                <Text style={styles.impulseSubtitle} numberOfLines={2}>
                    {translateUiString('Talk it through with Solon — no call needed')}
                </Text>
            </View>
            {hasUnread ? <View style={styles.impulseUnreadDot} /> : null}
            <ChevronRight size={18} color={COLORS.textMuted} />
        </Pressable>
    );
});

export default function ChatList() {
    const { goals, loading: goalsLoading, refetch: refetchGoals } = useGoals();
    const params = useLocalSearchParams<{ solonImpulse?: string; solonFlag?: string }>();
    const { user } = useAuth();
    const [paywallVisible, setPaywallVisible] = useState(false);
    const [showFreeCallOffer, setShowFreeCallOffer] = useState(false);
    const freeCallBadgeShownRef = useRef(false);

    // Forward legacy deep-links that used to land on the Atlas chat directly.
    // A pre-spend handoff belongs to Solon, not Atlas — Atlas never read the
    // payload, so these links used to open an empty chat with the verdict
    // silently discarded. solonFlag keeps its existing Atlas destination.
    useEffect(() => {
        if (params.solonImpulse) {
            router.replace(
                `/assistant/solon?solonImpulse=${encodeURIComponent(params.solonImpulse)}` as never,
            );
            return;
        }
        if (params.solonFlag) {
            router.replace(`/assistant/atlas?solonFlag=${encodeURIComponent(params.solonFlag)}` as never);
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

    // Each persona's unread now sits on the door that actually opens it. The
    // card used to OR both in, but Message hard-routed to Atlas — so a proactive
    // Solon nudge lit the coach dot and then sent the user to the wrong chat,
    // leaving the message unread and the dot stuck on.
    const coachHasUnread = assistants.atlas.status === 'new_message';
    const solonHasUnread = assistants.solon.status === 'new_message';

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
        () => sharedGoals.map((g) => ({ kind: 'goal', key: `goal-${g.id}`, goal: g })),
        [sharedGoals],
    );

    const openMessage = useCallback(() => {
        Haptics.selectionAsync();
        Analytics.coachMessageTapped();
        markOpenedLocal('assistant', 'atlas');
        router.push('/assistant/atlas' as never);
    }, [markOpenedLocal]);

    // Mirror the assistant screen's gate exactly: Pro is unlimited; a free user
    // gets ONE call in their first 7 days, else the paywall. The authoritative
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
        router.push(access.isFreeCall ? '/solon-call?freeCall=1' : '/solon-call');
    }, []);

    // Text door to Solon. No pre-spend payload here — the user hasn't named a
    // purchase yet, so Solon's own opener does the asking.
    const openSolonText = useCallback(() => {
        Haptics.selectionAsync();
        try { Analytics.solonTextTapped({ source: 'chat_row', seeded: false }); } catch { /* best-effort */ }
        markOpenedLocal('assistant', 'solon');
        router.push('/assistant/solon' as never);
    }, [markOpenedLocal]);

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
        router.push(`/goal-chat/${row.goal.id}` as never);
    }, [markOpenedLocal, user?.id]);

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
                onPress={handlePress}
            />
        );
    }, [previewFor, isTyping, handlePress]);

    const listHeader = useMemo(
        () => (
            <View>
                <CoachCard
                    hasUnread={coachHasUnread}
                    showFreeCallOffer={showFreeCallOffer}
                    onMessage={openMessage}
                    onCall={startCall}
                />
                <ImpulseRow hasUnread={solonHasUnread} onPress={openSolonText} />
                <ToolsSection onSimulator={openSimulator} />
            </View>
        ),
        [coachHasUnread, solonHasUnread, showFreeCallOffer, openMessage, startCall, openSolonText, openSimulator],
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
                            'No group chats yet. Convert a personal goal to a shared goal from the Goals tab to start one with friends.'
                        )}
                    </Text>
                </View>
            );
        }
        return null;
    }, [showChatSkeleton, sharedGoals.length]);

    return (
        <View style={styles.container}>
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
    listContent: {
        paddingTop: 4,
        paddingBottom: 32,
    },
    // ── Coach front door ────────────────────────────────────────────────
    // Quieter than the coach card by design — a secondary intent, not a rival
    // front door. Flat surface, no emerald border, smaller avatar.
    impulseRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: ROW_HORIZONTAL_PADDING,
        marginTop: 8,
        marginBottom: 4,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 16,
        backgroundColor: COLORS.surfaceAlt,
        borderWidth: 1,
        borderColor: COLORS.border,
    },
    impulseAvatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        marginRight: 12,
        backgroundColor: 'rgba(245,158,11,0.12)',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(245,158,11,0.26)',
    },
    impulseAvatarEmoji: {
        fontSize: 20,
        lineHeight: 24,
    },
    impulseText: {
        flex: 1,
        minWidth: 0,
    },
    impulseTitle: {
        color: COLORS.text,
        fontSize: 15,
        fontFamily: 'Inter_600SemiBold',
        marginBottom: 2,
    },
    impulseSubtitle: {
        color: COLORS.textMuted,
        fontSize: 12.5,
        lineHeight: 17,
        fontFamily: 'Inter_400Regular',
    },
    impulseUnreadDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: COLORS.emerald,
        marginRight: 8,
    },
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
    rowTouch: {
        width: '100%',
        backgroundColor: COLORS.bg,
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

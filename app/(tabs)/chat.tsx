import { router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Check, CheckCheck, ChevronRight } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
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
import TypingDots from '../../components/TypingDots';

type Row =
    | { kind: 'assistant'; key: 'atlas' | 'solon' | 'simulator'; title: string; emoji: string; online: boolean }
    | { kind: 'goal'; key: string; goal: Goal };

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

const ASSISTANT_ROWS: Row[] = [
    { kind: 'assistant', key: 'atlas', title: 'Atlas', emoji: '🤖', online: true },
    { kind: 'assistant', key: 'solon', title: 'Solon', emoji: '🦉', online: true },
    { kind: 'assistant', key: 'simulator', title: 'Simulator', emoji: '🔮', online: true },
];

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

// Memoized row receiving only primitives, so a typing event or preview update
// for ONE chat re-renders only that row instead of the whole list. (Previously
// the inline renderRow re-created every render → all rows reconciled on every
// realtime typing/preview tick.)
const ChatRow = memo(function ChatRow({
    item,
    showAssistantHeader,
    showGroupsHeader,
    status,
    lastActivityAt,
    unreadCount,
    online,
    typingNow,
    onPress,
}: {
    item: Row;
    showAssistantHeader: boolean;
    showGroupsHeader: boolean;
    status: ChatStatus;
    lastActivityAt: string | null;
    unreadCount: number;
    online: boolean;
    typingNow: boolean;
    onPress: (row: Row) => void;
}) {
    const timeLabel = formatChatTime(lastActivityAt);
    const hasUnread = status === 'new_message' && unreadCount > 0;
    const unreadDisplay = unreadCount > 9 ? '9+' : String(unreadCount);

    return (
        <View>
            {showAssistantHeader && (
                <Text style={styles.sectionLabel}>ASSISTANTS</Text>
            )}
            {showGroupsHeader && (
                <Text style={[styles.sectionLabel, styles.sectionLabelGroup]}>
                    GROUP CHATS
                </Text>
            )}
            <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => onPress(item)}
                accessibilityRole="button"
                accessibilityLabel={
                    item.kind === 'assistant'
                        ? `Open ${item.title} chat — ${STATUS_LABELS[status]}`
                        : `Open ${item.goal.name ?? 'group goal'} chat — ${STATUS_LABELS[status]}${
                              hasUnread ? `, ${unreadCount} unread` : ''
                          }`
                }
                style={styles.rowTouch}
            >
                <View style={styles.row}>
                    <View style={styles.avatarWrap}>
                        <View style={styles.avatar}>
                            <Text style={styles.avatarEmoji}>
                                {item.kind === 'assistant' ? item.emoji : item.goal.emoji || '🎯'}
                            </Text>
                        </View>
                        {item.kind === 'assistant' && online && !hasUnread && (
                            <View style={styles.onlineDot} />
                        )}
                    </View>
                    <View style={styles.rowContent}>
                        <Text
                            style={[styles.rowTitle, hasUnread && styles.rowTitleUnread]}
                            numberOfLines={1}
                        >
                            {item.kind === 'assistant'
                                ? item.title
                                : item.goal.name ?? 'Untitled goal'}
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
            </TouchableOpacity>
        </View>
    );
});

export default function ChatList() {
    const { goals, loading: goalsLoading } = useGoals();
    const params = useLocalSearchParams<{ solonImpulse?: string; solonFlag?: string }>();
    const { user } = useAuth();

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
    const { assistants, groups, loading: previewsLoading, markOpenedLocal } = useChatPreviews(sharedGoalIds);
    const { isTyping } = useChatListTyping(sharedGoalIds, user?.id ?? null);

    const rows: Row[] = useMemo(() => {
        const list: Row[] = [...ASSISTANT_ROWS];
        sharedGoals.forEach((g) => {
            list.push({ kind: 'goal', key: `goal-${g.id}`, goal: g });
        });
        return list;
    }, [sharedGoals]);

    const firstGoalIndex = useMemo(
        () => rows.findIndex((r) => r.kind === 'goal'),
        [rows],
    );

    const handlePress = useCallback((row: Row) => {
        Haptics.selectionAsync();
        if (row.kind === 'assistant') {
            // The Simulator is a one-shot tool screen, not a conversation —
            // open the existing Time Travel Simulator instead of /assistant/<persona>.
            if (row.key === 'simulator') {
                router.push('/simulator' as never);
                return;
            }
            markOpenedLocal('assistant', row.key);
            router.push(`/assistant/${row.key}` as never);
        } else {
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
        }
    }, [markOpenedLocal, user?.id]);

    const previewFor = useCallback((row: Row): StatusPreview & { unreadCount: number } => {
        if (row.kind === 'assistant') {
            // Simulator has no conversation row — show a static "New Chat" prompt.
            if (row.key === 'simulator') return { status: 'new_chat', lastActivityAt: null, unreadCount: 0 };
            return { ...assistants[row.key], unreadCount: 0 };
        }
        const g = groups[row.goal.id];
        if (!g) return { status: 'new_chat', lastActivityAt: null, unreadCount: 0 };
        return g;
    }, [assistants, groups]);

    const renderRow = useCallback(({ item, index }: { item: Row; index: number }) => {
        const preview = previewFor(item);
        return (
            <ChatRow
                item={item}
                showAssistantHeader={index === 0}
                showGroupsHeader={item.kind === 'goal' && index === firstGoalIndex}
                status={preview.status}
                lastActivityAt={preview.lastActivityAt}
                unreadCount={preview.unreadCount}
                online={item.kind === 'assistant' ? item.online : false}
                typingNow={item.kind === 'goal' && isTyping(item.goal.id)}
                onPress={handlePress}
            />
        );
    }, [previewFor, isTyping, firstGoalIndex, handlePress]);

    const initialLoad = goalsLoading && previewsLoading && rows.length === ASSISTANT_ROWS.length;

    return (
        <View style={styles.container}>
            {initialLoad ? (
                <View style={styles.loadingWrap}>
                    <ActivityIndicator color={COLORS.emerald} />
                </View>
            ) : (
                <FlatList
                    data={rows}
                    keyExtractor={(r) => r.key}
                    renderItem={renderRow}
                    contentContainerStyle={styles.listContent}
                    ItemSeparatorComponent={() => <View style={styles.divider} />}
                    ListFooterComponent={
                        sharedGoals.length === 0 ? (
                            <View style={styles.emptyHint}>
                                <Text style={styles.emptyHintText}>
                                    No group chats yet. Convert a personal goal to a shared goal
                                    from the Goals tab to start one with friends.
                                </Text>
                            </View>
                        ) : null
                    }
                />
            )}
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
    loadingWrap: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    listContent: {
        paddingTop: 4,
        paddingBottom: 32,
    },
    sectionLabel: {
        color: COLORS.sectionLabel,
        fontSize: 11,
        fontFamily: 'Inter_700Bold',
        letterSpacing: 1.2,
        paddingHorizontal: ROW_HORIZONTAL_PADDING,
        paddingTop: 14,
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
        borderColor: COLORS.bg,
    },
    unreadBadge: {
        position: 'absolute',
        top: -4,
        right: -4,
        minWidth: 22,
        height: 22,
        borderRadius: 11,
        paddingHorizontal: 6,
        backgroundColor: COLORS.amber,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: COLORS.bg,
    },
    unreadBadgeText: {
        color: '#0B1220',
        fontSize: 11,
        fontFamily: 'Inter_700Bold',
        lineHeight: 13,
    },
    unreadLabel: {
        color: COLORS.amber,
        fontSize: 13,
        fontFamily: 'Inter_700Bold',
        flexShrink: 1,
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

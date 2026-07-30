// app/challenge-chat/[id].tsx
//
// Lightweight thread per challenge, same shape as app/goal-chat/[id].tsx but
// deliberately much smaller: no attachments, no AI persona, no reply threads.
// The point is banter next to the roster, not a second messaging product.
//
// System messages arrive from challenge-daily-eval as tokens ('#day|pass|3|id')
// rather than sentences, so each member reads them in their own language — see
// parseSystemDayToken in lib/challenges.ts. An unparseable body falls through to
// its raw text so a future token shape degrades instead of rendering blank.
//
// Copy rule, enforced by which strings we pick here: a ❌ is never piled on.
// "Day 4 got Sam. It happens." The day is the antagonist, not the person.

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, Send } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    StyleSheet,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/Text';
import { TextInput } from '../../components/TextInput';
import { useAuth } from '../../context/AuthContext';
import { useTranslation } from '../../context/LanguageContext';
import { parseSystemDayToken } from '../../lib/challenges';
import {
    fetchChallengeMessages,
    fetchMemberProfiles,
    fetchMembers,
    sendChallengeMessage,
    type ChallengeMessage,
    type MemberProfile,
} from '../../lib/challengeStore';
import { fillTemplate } from '../../lib/runway';

const COLORS = {
    bg: '#0B1120',
    surface: '#111827',
    surfaceAlt: '#1F2937',
    border: 'rgba(148,163,184,0.18)',
    text: '#F9FAFB',
    textMuted: '#9CA3AF',
    emerald: '#10B981',
    mine: 'rgba(16,185,129,0.16)',
};

export default function ChallengeChatScreen() {
    const { t } = useTranslation();
    const router = useRouter();
    const { user } = useAuth();
    const { id } = useLocalSearchParams<{ id: string }>();
    const listRef = useRef<FlatList<ChallengeMessage>>(null);

    const [messages, setMessages] = useState<ChallengeMessage[]>([]);
    const [profiles, setProfiles] = useState<Map<string, MemberProfile>>(new Map());
    const [draft, setDraft] = useState('');
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);

    const load = useCallback(async () => {
        if (!id) { setLoading(false); return; }
        const [rows, members] = await Promise.all([
            fetchChallengeMessages(id),
            fetchMembers(id),
        ]);
        setMessages(rows);
        setProfiles(await fetchMemberProfiles(members.map(m => m.user_id)));
        setLoading(false);
    }, [id]);

    useEffect(() => { void load(); }, [load]);

    const displayName = useCallback((userId: string | null): string => {
        if (!userId) return '';
        const profile = profiles.get(userId);
        return (
            profile?.nickname
            || profile?.username
            || profile?.full_name?.split(' ')[0]
            || profile?.email_prefix
            || '—'
        );
    }, [profiles]);

    /** Localized text for a system row, or the raw body if we can't parse it. */
    const systemText = useCallback((body: string): string => {
        const event = parseSystemDayToken(body);
        if (!event) return body;
        const name = displayName(event.userId) || t('challenge_you');
        if (event.kind === 'all') {
            return fillTemplate(t('challenge_all_survived'), { day: String(event.day) });
        }
        if (event.kind === 'pass') {
            return fillTemplate(t('challenge_day_survived'), { name, day: String(event.day) });
        }
        return fillTemplate(t('challenge_day_got_them'), { name, day: String(event.day) });
    }, [displayName, t]);

    const send = useCallback(async () => {
        const text = draft.trim();
        if (!text || !id || !user?.id || sending) return;
        setSending(true);
        const result = await sendChallengeMessage(id, user.id, text);
        setSending(false);
        if (result.ok) {
            setDraft('');
            setMessages(prev => [...prev, result.data]);
            requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
        }
    }, [draft, id, user?.id, sending]);

    const renderItem = useCallback(({ item }: { item: ChallengeMessage }) => {
        if (item.kind === 'system') {
            return (
                <View style={styles.systemRow}>
                    <Text style={styles.systemText}>{systemText(item.body)}</Text>
                </View>
            );
        }
        const mine = item.sender_id === user?.id;
        return (
            <View style={[styles.bubbleRow, mine && styles.bubbleRowMine]}>
                <View style={[styles.bubble, mine && styles.bubbleMine]}>
                    {!mine ? (
                        <Text style={styles.sender}>{displayName(item.sender_id)}</Text>
                    ) : null}
                    <Text style={styles.body}>{item.body}</Text>
                </View>
            </View>
        );
    }, [user?.id, displayName, systemText]);

    const empty = useMemo(() => (
        <Text style={styles.empty}>{t('challenge_chat_empty')}</Text>
    ), [t]);

    return (
        <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
            <Stack.Screen options={{ headerShown: false }} />

            {/* Every pushed screen renders its OWN back button. */}
            <View style={styles.header}>
                <Pressable
                    onPress={() => router.back()}
                    hitSlop={12}
                    accessibilityRole="button"
                    accessibilityLabel={t('cancel')}
                    style={styles.backBtn}
                >
                    <ArrowLeft size={22} color={COLORS.text} />
                </Pressable>
                <Text style={styles.headerTitle}>{t('challenge_chat_title')}</Text>
                <View style={styles.backBtn} />
            </View>

            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                {loading ? (
                    <ActivityIndicator color={COLORS.emerald} style={styles.loader} />
                ) : (
                    <FlatList
                        ref={listRef}
                        data={messages}
                        keyExtractor={item => item.id}
                        renderItem={renderItem}
                        contentContainerStyle={styles.list}
                        ListEmptyComponent={empty}
                        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
                    />
                )}

                <View style={styles.composer}>
                    <TextInput
                        value={draft}
                        onChangeText={setDraft}
                        placeholder={t('challenge_chat_placeholder')}
                        placeholderTextColor={COLORS.textMuted}
                        style={styles.input}
                        multiline
                        maxLength={2000}
                    />
                    <Pressable
                        onPress={send}
                        disabled={!draft.trim() || sending}
                        accessibilityRole="button"
                        accessibilityLabel={t('challenge_chat_placeholder')}
                        style={styles.sendWrap}
                    >
                        <View style={[styles.send, (!draft.trim() || sending) && styles.sendDisabled]}>
                            <Send size={17} color={!draft.trim() || sending ? COLORS.textMuted : '#051310'} strokeWidth={2.4} />
                        </View>
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: COLORS.bg },
    flex: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: COLORS.text, fontSize: 17, fontFamily: 'Inter_700Bold' },
    loader: { marginTop: 32 },
    list: { padding: 16, gap: 8, flexGrow: 1 },
    empty: {
        color: COLORS.textMuted,
        fontSize: 13,
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginTop: 40,
    },
    systemRow: { alignItems: 'center', paddingVertical: 4 },
    systemText: {
        color: COLORS.textMuted,
        fontSize: 12,
        fontFamily: 'Inter_500Medium',
        textAlign: 'center',
    },
    bubbleRow: { flexDirection: 'row' },
    bubbleRowMine: { justifyContent: 'flex-end' },
    bubble: {
        maxWidth: '80%',
        backgroundColor: COLORS.surfaceAlt,
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 9,
        gap: 3,
    },
    bubbleMine: { backgroundColor: COLORS.mine },
    sender: { color: COLORS.emerald, fontSize: 11, fontFamily: 'Inter_600SemiBold' },
    body: { color: COLORS.text, fontSize: 14, fontFamily: 'Inter_400Regular', lineHeight: 20 },
    composer: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderTopWidth: 1,
        borderTopColor: COLORS.border,
    },
    input: {
        flex: 1,
        minHeight: 42,
        maxHeight: 110,
        borderRadius: 14,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        paddingHorizontal: 14,
        paddingTop: 11,
        paddingBottom: 11,
        color: COLORS.text,
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
    },
    sendWrap: { borderRadius: 21, overflow: 'hidden' },
    send: {
        width: 42,
        height: 42,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: COLORS.emerald,
    },
    sendDisabled: { backgroundColor: COLORS.surfaceAlt },
});

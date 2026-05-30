import { useLocalSearchParams, useRouter } from 'expo-router';
import { BookOpen, Bot, ChevronLeft, CornerUpLeft, Crown, Send, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
    KeyboardAvoidingView,
    NativeSyntheticEvent,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    TextInputSelectionChangeEventData,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useProStatus } from '../../context/ProStatusContext';
import type { ChatMessage, ReplySnapshot, SendReplyContext } from '../../hooks/useGoalChat';
import { useGoalChat } from '../../hooks/useGoalChat';
import { useGoalChatReceipts, formatReceipt } from '../../hooks/useGoalChatReceipts';
import { useGroupTyping } from '../../hooks/useGroupTyping';
import { canScrollFullChatHistory, canUseAtlas, incrementAtlasCount } from '../../lib/subscription';
import { supabase } from '../../lib/supabase';
import { resolveDisplayName } from '../../lib/userDisplay';
import { buildGroupChatAiContextLines } from '../../lib/groupChatAiContext';
import { buildGroupChatTranscript } from '../../lib/groupChatTranscript';
import {
    applyMention,
    detectMentionQuery,
    filterMentionOptions,
    type MentionPersona,
} from '../../lib/groupChatMentions';
import { getGroupChatAdvice, type AssistantPersona } from '../../lib/gemini_v2';
import { GroupTypingIndicator } from '../../components/GroupTypingIndicator';
import { SwipeToReply } from '../../components/SwipeToReply';
import { ProBadge } from '../../components/ProBadge';

type ProfileLite = {
    id: string;
    nickname: string | null;
    username: string | null;
    full_name?: string | null;
    email_prefix?: string | null;
    name?: string | null;
    avatar_url: string | null;
    is_pro?: boolean | null;
};

// Resolve the display name for a bubble. Uses the shared resolver so the
// fallback chain matches the rest of the app:
//   nickname > username > full_name > email_prefix > 'Member'.
// Chat bubbles render the first whitespace-separated token only so labels stay
// compact (e.g. "Sarah Johnson" → "Sarah") — keeps multi-word legal names from
// blowing out the bubble header. Nicknames/usernames are typically single
// tokens already, so this is a no-op for them.
export function deriveDisplayName(p: ProfileLite | null | undefined): string {
    const adapted = p
        ? {
              nickname: p.nickname ?? null,
              username: p.username ?? null,
              full_name: p.full_name ?? null,
              name: p.name ?? null,
              email: p.email_prefix ? `${p.email_prefix}@example.com` : null,
          }
        : null;
    const resolved = resolveDisplayName(adapted, 'Member');
    if (resolved === 'Member') return resolved;
    const firstToken = resolved.trim().split(/\s+/)[0];
    return firstToken || 'Member';
}

export function deriveInitials(name: string): string {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Detect @atlas / @solon mentions in a freshly-sent message.
// Returns the LAST persona mentioned (if multiple) so user intent is the most
// recent one. Case-insensitive.
function detectMention(body: string): AssistantPersona | null {
    const matches = body.match(/@(atlas|solon)/gi);
    if (!matches || matches.length === 0) return null;
    const last = matches[matches.length - 1].slice(1).toLowerCase();
    return last === 'atlas' || last === 'solon' ? (last as AssistantPersona) : null;
}

export default function GoalChatScreen() {
    const params = useLocalSearchParams<{ id: string }>();
    const goalId = (params?.id as string) || '';
    const router = useRouter();
    const { user, nickname: authNickname, username: authUsername } = useAuth();
    const { openPaywall } = useProStatus();

    const {
        messages,
        loading,
        loadingOlder,
        sending,
        hasMore,
        capped,
        send,
        sendAiReply,
        loadOlder,
    } = useGoalChat(goalId);

    const [input, setInput] = useState('');
    const [selection, setSelection] = useState<{ start: number; end: number }>({ start: 0, end: 0 });
    const [goalName, setGoalName] = useState<string>('');
    const [canScrollFull, setCanScrollFull] = useState<boolean>(true);
    const [profiles, setProfiles] = useState<Record<string, ProfileLite>>({});
    const [aiThinking, setAiThinking] = useState<null | AssistantPersona>(null);
    // When set, the next outgoing message is a reply to a specific bubble — we
    // render a chip above the composer. If the bubble was an AI (persona set)
    // we auto-invoke that persona on send even without an @mention; if it was
    // another group member, sending is a normal message (no AI invocation).
    type ReplyState = {
        messageId: string;
        senderLabel: string;            // "Atlas" / "Solon" / member display name
        preview: string;
        persona: MentionPersona | null; // null = replying to a human member
    };
    const [replyTo, setReplyTo] = useState<ReplyState | null>(null);
    const inputRef = useRef<TextInput | null>(null);
    const listRef = useRef<FlatList<ChatMessage> | null>(null);

    // Briefly flash the bubble the user jumped to so they don't lose it after
    // the scroll lands. Set the message id when scrolling, cleared by a timer.
    const [flashMessageId, setFlashMessageId] = useState<string | null>(null);

    // Compute the calling user's display name for the typing broadcast so
    // peers see "Ammad is typing…" instead of "Someone is typing…".
    // Prefer the auth-context values (available immediately on mount) over the
    // profiles map (only populated after the RPC fetch resolves) so the very
    // first keystroke broadcasts a real name.
    const myDisplayName = useMemo(() => {
        const me = user?.id ? profiles[user.id] : null;
        if (me) return deriveDisplayName(me);
        const fromAuth = (authNickname && authNickname.trim()) || (authUsername && authUsername.trim()) || null;
        return fromAuth ? String(fromAuth).trim() : null;
    }, [user?.id, profiles, authNickname, authUsername]);

    const { typers, ping } = useGroupTyping(goalId, user?.id ?? null, profiles, myDisplayName);

    // Track the latest message timestamp so we know when realtime delivered a
    // new message while the user is in the chat → we then re-bump last_viewed_at
    // so the chat list won't show those as unread on next focus.
    const latestSeenRef = useRef<string | null>(null);

    useEffect(() => {
        if (!goalId) return;
        supabase
            .from('goals')
            .select('name')
            .eq('id', goalId)
            .maybeSingle()
            .then(({ data }: { data: { name?: string } | null }) =>
                setGoalName((data?.name as string) || 'Goal'),
            );
    }, [goalId]);

    // Bump goal_chat_views.last_viewed_at on mount AND whenever a brand-new
    // message arrives via realtime while we're on this screen. Keeps the
    // chat-list "Received / N new chats" counter accurate.
    useEffect(() => {
        if (!goalId || !user) return;
        const nowIso = new Date().toISOString();
        supabase
            .from('goal_chat_views')
            .upsert(
                { user_id: user.id, goal_id: goalId, last_viewed_at: nowIso },
                { onConflict: 'user_id,goal_id' },
            )
            .then(({ error }: { error: { message: string } | null }) => {
                if (error && __DEV__) {
                    // eslint-disable-next-line no-console
                    console.warn('[goal-chat-views] mount upsert failed:', error.message);
                }
            });
    }, [goalId, user]);

    // When messages change (e.g. realtime INSERT), refresh last_viewed_at if
    // the newest message is fresher than what we already acked.
    useEffect(() => {
        if (!goalId || !user || messages.length === 0) return;
        const latest = messages[0]; // sorted DESC
        if (!latest?.created_at) return;
        if (latestSeenRef.current === latest.created_at) return;
        latestSeenRef.current = latest.created_at;
        void supabase
            .from('goal_chat_views')
            .upsert(
                { user_id: user.id, goal_id: goalId, last_viewed_at: new Date().toISOString() },
                { onConflict: 'user_id,goal_id' },
            );
    }, [messages, goalId, user]);

    useEffect(() => {
        let alive = true;
        canScrollFullChatHistory().then((ok) => {
            if (alive) setCanScrollFull(ok);
        });
        return () => {
            alive = false;
        };
    }, []);

    const senderIds = useMemo(() => {
        const set = new Set<string>();
        messages.forEach((m) => set.add(m.sender_id));
        if (user?.id) set.add(user.id);
        return Array.from(set);
    }, [messages, user?.id]);

    useEffect(() => {
        const missing = senderIds.filter((id) => !profiles[id]);
        if (missing.length === 0) return;
        // Uses get_member_profiles RPC — extended to return nickname/username
        // (cast to text — profiles.username is citext), full_name, email_prefix,
        // and avatar_url so the bubble label never falls back to 'Member' when
        // the user has any identifier set.
        supabase
            .rpc('get_member_profiles', { p_user_ids: missing })
            .then(({ data, error }: { data: ProfileLite[] | null; error: { message: string } | null }) => {
                if (error) {
                    if (__DEV__) {
                        // eslint-disable-next-line no-console
                        console.warn('[goal-chat] profiles fetch failed:', error.message);
                    }
                    return;
                }
                if (!data) return;
                setProfiles((prev) => {
                    const next = { ...prev };
                    (data as ProfileLite[]).forEach((p) => {
                        next[p.id] = p;
                    });
                    return next;
                });
            });
    }, [senderIds, profiles]);

    // Build a compact group-context blob for AI mentions. The group brings its
    // own scoped fields (goal name, target, deadline, members, contributions).
    // We also load the calling user's profile so the AI can use proper currency
    // labels and the user's display name.
    const fetchGroupContext = useCallback(async () => {
        const [goalRes, contribsRes, subGoalsRes, profileRes] = await Promise.all([
            supabase
                .from('goals')
                .select('id, name, target_amount, current_amount, target_date, emoji, is_shared, currency_code')
                .eq('id', goalId)
                .maybeSingle(),
            supabase
                .from('goal_contributions')
                .select('amount, created_at, contributor_id')
                .eq('goal_id', goalId)
                .order('created_at', { ascending: false })
                .limit(20),
            supabase
                .from('sub_goals')
                .select('name, target_amount, current_amount')
                .eq('parent_goal_id', goalId),
            user
                ? supabase
                    .from('profiles')
                    .select('full_name, nickname, currency_symbol, currency_code, region, monthly_income, wallet_balance')
                    .eq('id', user.id)
                    .maybeSingle()
                : Promise.resolve({ data: null }),
        ]);
        return {
            goal: (goalRes.data ?? null) as
                | { id: string; name: string; target_amount: number | null; current_amount: number | null; target_date: string | null; emoji: string | null; is_shared: boolean | null; currency_code: string | null }
                | null,
            contributions: (contribsRes.data ?? []) as Array<{ amount: number; created_at: string; contributor_id: string }>,
            subGoals: (subGoalsRes.data ?? []) as Array<{ name: string; target_amount: number | null; current_amount: number | null }>,
            profile: (profileRes?.data ?? null) as
                | { full_name: string | null; nickname: string | null; currency_symbol: string | null; currency_code: string | null; region: string | null; monthly_income: number | null; wallet_balance: number | null }
                | null,
        };
    }, [goalId, user]);

    const handleAiMention = useCallback(
        async (
            persona: AssistantPersona,
            userMessage: string,
            replyTarget?: SendReplyContext | null,
        ) => {
            // Quota check (mirror of /assistant/[id].tsx)
            const quota = await canUseAtlas();
            if (!quota.allowed) {
                await sendAiReply(
                    `(${persona === 'atlas' ? 'Atlas' : 'Solon'} can't reply right now — daily message limit reached. Upgrade to Pro for unlimited replies.)`,
                    persona,
                    replyTarget,
                );
                return;
            }

            setAiThinking(persona);
            try {
                const groupCtx = await fetchGroupContext();
                const memberNames = senderIds
                    .map((id) => deriveDisplayName(profiles[id]))
                    .filter((n) => n && n !== 'Member');

                const personaIdentity = persona === 'solon'
                    ? `You are Solon — a sharp, no-nonsense anti-regret coach. You speak directly and protect the group from impulse moves that would derail the goal. Keep replies short, punchy, opinionated.`
                    : `You are Atlas — a smart, encouraging financial copilot helping this group reach their shared goal. You give clear, practical advice grounded in the group's actual progress.`;

                const contextLines = await buildGroupChatAiContextLines({
                    goal: groupCtx.goal,
                    goalNameFallback: goalName,
                    profile: groupCtx.profile,
                    contributions: groupCtx.contributions,
                    subGoals: groupCtx.subGoals,
                    memberNames,
                });

                const userContext = [
                    personaIdentity,
                    '',
                    'You have been summoned by a member into a GROUP CHAT. Reply for the whole group, not one person. Keep it under 80 words. Be specific.',
                    '',
                    ...contextLines,
                ].join('\n');

                const transcript = buildGroupChatTranscript(
                    messages.slice(0, 12),
                    (senderId) => deriveDisplayName(profiles[senderId]),
                );

                const stripped = userMessage.replace(/@(atlas|solon)/gi, '').trim() || userMessage;
                const callerName = (() => {
                    const me = profiles[user?.id ?? ''];
                    return deriveDisplayName(me);
                })();
                const promptForAi = `${callerName || 'A group member'} asked: ${stripped}`;

                const replyText = (await getGroupChatAdvice(
                    persona,
                    userContext,
                    promptForAi,
                    transcript,
                ))?.trim() ?? '';

                if (!replyText) {
                    await sendAiReply(
                        `(${persona === 'atlas' ? 'Atlas' : 'Solon'} didn't have a reply. Try rephrasing.)`,
                        persona,
                        replyTarget,
                    );
                    return;
                }

                // Strip fenced code markers if the model wrapped anything.
                const cleaned = replyText
                    .replace(/^```[a-z]*\s*/i, '')
                    .replace(/```\s*$/, '')
                    .trim();

                await sendAiReply(cleaned, persona, replyTarget);
                // Count this against the free user's daily Atlas quota.
                await incrementAtlasCount();
            } catch (err) {
                if (__DEV__) {
                    // eslint-disable-next-line no-console
                    console.warn('[group-ai] mention failed:', err);
                }
                const detail = err instanceof Error ? err.message : 'unknown error';
                await sendAiReply(
                    `(${persona === 'atlas' ? 'Atlas' : 'Solon'} ran into an error: ${detail}. Try again in a moment.)`,
                    persona,
                    replyTarget,
                );
            } finally {
                setAiThinking(null);
            }
        },
        [fetchGroupContext, goalName, messages, profiles, sendAiReply, senderIds, user?.id],
    );

    // Active @mention token under the caret — drives the autocomplete popup.
    const mentionMatch = useMemo(() => {
        // Use caret-end when the user has a selection; that's where they're typing.
        return detectMentionQuery(input, selection.end);
    }, [input, selection.end]);

    const mentionSuggestions = useMemo(() => {
        if (!mentionMatch) return [];
        return filterMentionOptions(mentionMatch.query);
    }, [mentionMatch]);

    const handleSelectMention = useCallback(
        (persona: MentionPersona) => {
            if (!mentionMatch) return;
            const { text, caret } = applyMention(input, mentionMatch, persona);
            setInput(text);
            // Schedule selection update for next frame so RN picks it up after the
            // controlled text re-renders.
            requestAnimationFrame(() => {
                setSelection({ start: caret, end: caret });
                inputRef.current?.setNativeProps?.({ selection: { start: caret, end: caret } });
            });
        },
        [input, mentionMatch],
    );

    const handleStartReply = useCallback(
        (message: ChatMessage) => {
            // Don't allow replying to your own pending optimistic message.
            if (message.pending) return;
            const preview = message.body.length > 80 ? `${message.body.slice(0, 80)}…` : message.body;
            const persona = (message.ai_persona as MentionPersona | null | undefined) ?? null;
            const senderLabel = persona
                ? persona === 'atlas'
                    ? 'Atlas'
                    : 'Solon'
                : message.sender_id === user?.id
                  ? 'yourself'
                  : deriveDisplayName(profiles[message.sender_id]);
            setReplyTo({
                messageId: message.id,
                senderLabel,
                preview,
                persona,
            });
            // Focus the composer so the user can start typing immediately.
            requestAnimationFrame(() => inputRef.current?.focus?.());
        },
        [profiles, user?.id],
    );

    const handleCancelReply = useCallback(() => setReplyTo(null), []);

    const handleSend = useCallback(async () => {
        const v = input.trim();
        if (!v || sending) return;
        const replyContext = replyTo;
        setInput('');
        setReplyTo(null);

        const myLabel = (() => {
            const me = profiles[user?.id ?? ''];
            return deriveDisplayName(me);
        })();

        // Build the reply-target snapshot we'll persist on the outgoing message.
        const outgoingReply: SendReplyContext | null = replyContext
            ? {
                  messageId: replyContext.messageId,
                  snapshot: {
                      body:
                          replyContext.preview.length > 300
                              ? `${replyContext.preview.slice(0, 297)}…`
                              : replyContext.preview,
                      sender_label: replyContext.senderLabel,
                      persona: replyContext.persona,
                  },
              }
            : null;

        try {
            await send(v, outgoingReply);
            // Explicit @mention always wins. Otherwise, if the user is replying
            // to an AI bubble, auto-invoke that persona so the conversation
            // continues without forcing them to re-type @atlas / @solon. Replies
            // to human members never auto-invoke AI.
            const mention = detectMention(v) ?? replyContext?.persona ?? null;
            if (mention) {
                // AI's reply quotes the user's just-sent message — we don't yet
                // know the row id (it's assigned by the DB), so reply against
                // the original target the user explicitly chose. Otherwise build
                // a snapshot of the user's prompt so the AI bubble can quote it.
                const aiReplyTarget: SendReplyContext | null =
                    outgoingReply ??
                    {
                        // No real message id yet; use a sentinel. Tap-to-jump
                        // gracefully no-ops on unknown ids.
                        messageId: `prompt-${Date.now()}`,
                        snapshot: {
                            body: v.length > 300 ? `${v.slice(0, 297)}…` : v,
                            sender_label: myLabel,
                            persona: null,
                        },
                    };
                // Fire async — don't block UI; AI reply lands when ready.
                void handleAiMention(mention, v, aiReplyTarget);
            }
        } catch (e) {
            Alert.alert('Could not send', e instanceof Error ? e.message : 'try again');
            setInput(v);
            if (replyContext) setReplyTo(replyContext);
        }
    }, [input, send, sending, handleAiMention, replyTo, profiles, user?.id]);

    // Tap on a reply quote → scroll the FlatList to the original bubble. If
    // the original isn't in the currently-loaded page we trigger a load-older
    // and bail (user can tap again once it arrives). The list is inverted, so
    // a lower index is more recent.
    const handleJumpToReply = useCallback(
        (messageId: string) => {
            const idx = messages.findIndex((m) => m.id === messageId);
            if (idx === -1) {
                // Original not in page. If there's more history available,
                // fetch the next page so the user can find it.
                if (hasMore) void loadOlder();
                return;
            }
            listRef.current?.scrollToIndex({
                index: idx,
                viewPosition: 0.5,
                animated: true,
            });
            setFlashMessageId(messageId);
            setTimeout(() => setFlashMessageId((cur) => (cur === messageId ? null : cur)), 1400);
        },
        [messages, hasMore, loadOlder],
    );

    const handleSelectionChange = useCallback(
        (e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
            setSelection(e.nativeEvent.selection);
        },
        [],
    );

    // Latest non-pending, non-AI message I sent — drives the iMessage-style receipt.
    const latestOwnMessage = useMemo(() => {
        const m = messages.find(
            (x) => x.sender_id === user?.id && !x.pending && !x.ai_persona,
        );
        return m ? { id: m.id, created_at: m.created_at, sender_id: m.sender_id } : null;
    }, [messages, user?.id]);

    const chatParticipantIds = useMemo(() => {
        const ids = new Set<string>();
        messages.forEach((m) => {
            if (!m.ai_persona && m.sender_id) ids.add(m.sender_id);
        });
        if (user?.id) ids.add(user.id);
        return Array.from(ids);
    }, [messages, user?.id]);

    const { receipt } = useGoalChatReceipts(goalId, latestOwnMessage, chatParticipantIds);
    const receiptLabel = formatReceipt(receipt);

    const renderItem = useCallback(
        ({ item }: { item: ChatMessage }) => {
            const isAi = !!item.ai_persona;
            const isOwn = !isAi && item.sender_id === user?.id;
            const senderProfile = profiles[item.sender_id];
            const personaLabel = item.ai_persona === 'atlas' ? 'Atlas' : item.ai_persona === 'solon' ? 'Solon' : null;
            const displayName = isAi
                ? personaLabel ?? 'Assistant'
                : isOwn
                  ? 'You'
                  : deriveDisplayName(senderProfile);
            const initials = isAi
                ? (personaLabel?.[0] ?? 'A')
                : isOwn
                  ? 'Y'
                  : deriveInitials(displayName);
            const showReceipt =
                isOwn && !item.pending && latestOwnMessage?.id === item.id && !!receiptLabel;
            const avatarEmoji = item.ai_persona === 'atlas' ? '🤖' : item.ai_persona === 'solon' ? '🦉' : null;
            return (
                <SwipeToReply
                    onReply={() => handleStartReply(item)}
                    direction={isOwn ? 'left' : 'right'}
                    enabled={!item.pending}
                >
                    <View
                        style={[styles.bubbleRow, isOwn ? styles.bubbleRowRight : styles.bubbleRowLeft]}
                        testID={isAi ? 'bubble-row-ai' : isOwn ? 'bubble-row-own' : 'bubble-row-other'}
                    >
                    {!isOwn ? (
                        isAi ? (
                            <View
                                style={[
                                    styles.avatar,
                                    { backgroundColor: item.ai_persona === 'atlas' ? '#10B98155' : '#7C3AED55' },
                                ]}
                            >
                                <Text style={styles.avatarEmoji}>{avatarEmoji}</Text>
                            </View>
                        ) : senderProfile?.avatar_url ? (
                            <Image
                                source={{ uri: senderProfile.avatar_url }}
                                style={styles.avatar}
                                accessibilityIgnoresInvertColors
                            />
                        ) : (
                            <View style={styles.avatar}>
                                <Text style={styles.avatarTxt}>{initials}</Text>
                            </View>
                        )
                    ) : null}
                    <View style={isOwn ? styles.ownColumn : styles.otherColumn}>
                        <Pressable
                            onLongPress={() => handleStartReply(item)}
                            accessibilityLabel={`Reply to ${displayName}`}
                            accessibilityHint="Long-press or swipe right to reply"
                            style={[
                                styles.bubble,
                                isOwn ? styles.bubbleOwn : isAi ? styles.bubbleAi : styles.bubbleOther,
                                isAi && item.ai_persona === 'solon' && styles.bubbleAiSolon,
                                flashMessageId === item.id && styles.bubbleFlash,
                            ]}
                            testID={isAi ? 'bubble-ai' : isOwn ? 'bubble-own' : 'bubble-other'}
                        >
                            {!isOwn ? (
                                <View style={styles.nameRow}>
                                    {isAi ? <Bot size={11} color="#A78BFA" /> : null}
                                    <Text style={[styles.bubbleName, { flexShrink: 1 }]} numberOfLines={1}>
                                        {displayName}
                                        {isAi ? ' • AI' : ''}
                                    </Text>
                                    {!isAi ? (
                                        <ProBadge isPro={senderProfile?.is_pro} size="sm" />
                                    ) : null}
                                </View>
                            ) : null}
                            {item.reply_to_snapshot ? (
                                <Pressable
                                    onPress={() =>
                                        item.reply_to_message_id
                                            ? handleJumpToReply(item.reply_to_message_id)
                                            : undefined
                                    }
                                    accessibilityRole="button"
                                    accessibilityLabel={`Jump to message from ${item.reply_to_snapshot.sender_label}`}
                                    style={({ pressed }) => [
                                        styles.inlineQuote,
                                        isAi && styles.inlineQuoteAi,
                                        isOwn && styles.inlineQuoteOwn,
                                        item.reply_to_snapshot?.persona === 'atlas' &&
                                            styles.inlineQuoteAtlas,
                                        item.reply_to_snapshot?.persona === 'solon' &&
                                            styles.inlineQuoteSolon,
                                        pressed && { opacity: 0.7 },
                                    ]}
                                    testID="inline-reply-quote"
                                >
                                    <Text
                                        style={[
                                            styles.inlineQuoteAuthor,
                                            isOwn && styles.inlineQuoteAuthorOwn,
                                            item.reply_to_snapshot.persona === 'atlas' &&
                                                styles.inlineQuoteAuthorAtlas,
                                            item.reply_to_snapshot.persona === 'solon' &&
                                                styles.inlineQuoteAuthorSolon,
                                        ]}
                                        numberOfLines={1}
                                    >
                                        {item.reply_to_snapshot.sender_label}
                                    </Text>
                                    <Text
                                        style={[
                                            styles.inlineQuoteBody,
                                            isOwn && styles.inlineQuoteBodyOwn,
                                        ]}
                                        numberOfLines={2}
                                    >
                                        {item.reply_to_snapshot.body}
                                    </Text>
                                </Pressable>
                            ) : null}
                            <Text style={[styles.bubbleBody, isOwn && { color: '#fff' }]}>{item.body}</Text>
                            {item.pending ? <Text style={styles.pending}>sending…</Text> : null}
                        </Pressable>
                        {showReceipt ? (
                            <Text style={styles.receipt} testID="message-receipt">
                                {receiptLabel}
                            </Text>
                        ) : null}
                    </View>
                    </View>
                </SwipeToReply>
            );
        },
        [
            profiles,
            user?.id,
            latestOwnMessage,
            receiptLabel,
            handleStartReply,
            handleJumpToReply,
            flashMessageId,
        ],
    );

    const upsellFooter =
        !canScrollFull && capped ? (
            <Pressable
                onPress={() => openPaywall('chatHistory')}
                accessibilityRole="button"
                accessibilityLabel="Load older messages — unlock with Stash Pro"
                accessibilityHint="Read your group goal chat beyond the last 50 messages"
                style={({ pressed }) => [styles.upsell, pressed && { opacity: 0.85 }]}
                testID="pro-upsell"
            >
                <Crown size={18} color="#FBBF24" />
                <Text style={styles.upsellTitle}>📜 Load older messages — Pro</Text>
                <Text style={styles.upsellBody}>Read the full chat history for this goal.</Text>
            </Pressable>
        ) : null;

    const empty =
        !loading && messages.length === 0 ? (
            <View style={styles.empty} testID="empty-state">
                <Text style={styles.emptyText}>
                    Be the first to say something about {goalName}.
                </Text>
                <Text style={styles.emptyHint}>
                    Tip: type <Text style={styles.emptyHintMono}>@atlas</Text> or{' '}
                    <Text style={styles.emptyHintMono}>@solon</Text> to ask the AI a question
                    with your group's context.
                </Text>
            </View>
        ) : null;

    const typingLine = useMemo(() => {
        if (aiThinking) {
            return aiThinking === 'atlas' ? 'Atlas is thinking…' : 'Solon is thinking…';
        }
        if (typers.length === 0) return null;
        if (typers.length === 1) return `${typers[0].name} is typing…`;
        if (typers.length === 2) return `${typers[0].name} and ${typers[1].name} are typing…`;
        return `${typers[0].name} and ${typers.length - 1} others are typing…`;
    }, [aiThinking, typers]);

    return (
        <SafeAreaView style={styles.safe} edges={['top']}>
            <View style={styles.header}>
                <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.headerBtn}>
                    <ChevronLeft size={22} color="#F9FAFB" />
                </Pressable>
                <Text style={styles.headerTitle} numberOfLines={1}>
                    {goalName}
                </Text>
                <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Open journal"
                    onPress={() => router.push(`/goal-journal/${goalId}` as never)}
                    style={styles.headerBtn}
                    testID="open-journal-btn"
                >
                    <BookOpen size={22} color="#10B981" />
                </Pressable>
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
                style={{ flex: 1 }}
            >
                {loading && messages.length === 0 ? (
                    <View style={styles.loading}>
                        <ActivityIndicator color="#9CA3AF" />
                    </View>
                ) : (
                    <FlatList
                        ref={listRef}
                        data={messages}
                        keyExtractor={(m) => m.id}
                        renderItem={renderItem}
                        inverted
                        removeClippedSubviews
                        initialNumToRender={15}
                        maxToRenderPerBatch={10}
                        windowSize={11}
                        contentContainerStyle={
                            messages.length === 0
                                ? { flex: 1 }
                                : { paddingHorizontal: 12, paddingVertical: 12 }
                        }
                        onEndReached={hasMore ? loadOlder : undefined}
                        onEndReachedThreshold={0.4}
                        // scrollToIndex on inverted lists can throw if the target
                        // row hasn't been measured yet — swallow + fall back to
                        // an offset-based scroll so the user still moves toward
                        // the target. Safe because we have a fixed-enough item
                        // height that the estimate is "close enough".
                        onScrollToIndexFailed={(info) => {
                            const offset = info.averageItemLength * info.index;
                            listRef.current?.scrollToOffset({ offset, animated: true });
                            setTimeout(() => {
                                listRef.current?.scrollToIndex({
                                    index: info.index,
                                    viewPosition: 0.5,
                                    animated: true,
                                });
                            }, 200);
                        }}
                        ListEmptyComponent={empty}
                        ListFooterComponent={
                            <View>
                                {loadingOlder ? (
                                    <ActivityIndicator color="#9CA3AF" style={{ marginVertical: 12 }} />
                                ) : null}
                                {upsellFooter}
                            </View>
                        }
                    />
                )}

                {typingLine ? (
                    <GroupTypingIndicator typers={typers} label={typingLine} />
                ) : null}

                {mentionSuggestions.length > 0 ? (
                    <View style={styles.mentionPopup} testID="mention-popup">
                        {mentionSuggestions.map((opt) => (
                            <Pressable
                                key={opt.persona}
                                onPress={() => handleSelectMention(opt.persona)}
                                style={({ pressed }) => [
                                    styles.mentionRow,
                                    pressed && { backgroundColor: '#1F2937' },
                                ]}
                                accessibilityRole="button"
                                accessibilityLabel={`Insert ${opt.label} mention`}
                                testID={`mention-option-${opt.persona}`}
                            >
                                <View
                                    style={[
                                        styles.mentionAvatar,
                                        {
                                            backgroundColor:
                                                opt.persona === 'atlas' ? '#10B98155' : '#7C3AED55',
                                        },
                                    ]}
                                >
                                    <Text style={styles.mentionAvatarEmoji}>{opt.avatar}</Text>
                                </View>
                                <View style={{ flex: 1 }}>
                                    <View style={styles.mentionNameRow}>
                                        <Text style={styles.mentionName}>{opt.label}</Text>
                                        <Text style={styles.mentionHandle}>@{opt.persona}</Text>
                                    </View>
                                    <Text style={styles.mentionHint} numberOfLines={1}>
                                        {opt.hint}
                                    </Text>
                                </View>
                            </Pressable>
                        ))}
                    </View>
                ) : null}

                {replyTo ? (
                    <View
                        style={[
                            styles.replyChip,
                            !replyTo.persona && styles.replyChipUser,
                        ]}
                        testID="reply-chip"
                    >
                        <CornerUpLeft
                            size={14}
                            color={replyTo.persona ? '#A78BFA' : '#10B981'}
                        />
                        <View style={{ flex: 1 }}>
                            <Text
                                style={[
                                    styles.replyChipLabel,
                                    !replyTo.persona && styles.replyChipLabelUser,
                                ]}
                            >
                                Replying to {replyTo.senderLabel}
                            </Text>
                            <Text style={styles.replyChipPreview} numberOfLines={1}>
                                {replyTo.preview}
                            </Text>
                        </View>
                        <Pressable
                            onPress={handleCancelReply}
                            accessibilityRole="button"
                            accessibilityLabel="Cancel reply"
                            hitSlop={8}
                            testID="reply-chip-cancel"
                        >
                            <X size={16} color="#9CA3AF" />
                        </Pressable>
                    </View>
                ) : null}

                <View style={styles.composer}>
                    <TextInput
                        ref={inputRef}
                        value={input}
                        selection={selection}
                        onSelectionChange={handleSelectionChange}
                        onChangeText={(t) => {
                            setInput(t);
                            if (t.length > 0) ping();
                        }}
                        placeholder={
                            replyTo
                                ? `Reply to ${replyTo.senderLabel}…`
                                : `Message ${goalName || 'group'} — try @atlas`
                        }
                        placeholderTextColor="#6B7280"
                        style={styles.composerInput}
                        multiline
                        maxLength={2000}
                        testID="chat-composer-input"
                    />
                    <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Send message"
                        onPress={handleSend}
                        disabled={sending || input.trim().length === 0}
                        style={[
                            styles.sendBtn,
                            (sending || input.trim().length === 0) && { opacity: 0.4 },
                        ]}
                        testID="chat-send-button"
                    >
                        <Send size={18} color="#fff" />
                    </Pressable>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: '#0B0F19' },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: '#1F2937',
    },
    headerBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: {
        color: '#F9FAFB',
        fontSize: 17,
        fontWeight: '600',
        flex: 1,
        textAlign: 'center',
    },

    loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },

    bubbleRow: { flexDirection: 'row', marginVertical: 4, alignItems: 'flex-end' },
    bubbleRowLeft: { justifyContent: 'flex-start' },
    bubbleRowRight: { justifyContent: 'flex-end' },
    avatar: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#374151',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 6,
    },
    avatarEmoji: { fontSize: 16, lineHeight: 18 },
    avatarTxt: { color: '#F9FAFB', fontSize: 11, fontWeight: '700' },
    bubble: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, alignSelf: 'flex-start' },
    bubbleOwn: { backgroundColor: '#10B981', borderBottomRightRadius: 4 },
    bubbleOther: { backgroundColor: '#1F2937', borderBottomLeftRadius: 4 },
    bubbleAi: {
        backgroundColor: '#1E1B3A',
        borderBottomLeftRadius: 4,
        borderWidth: 1,
        borderColor: '#7C3AED55',
    },
    bubbleAiSolon: {
        borderColor: '#F59E0B55',
    },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 2 },
    bubbleName: { color: '#9CA3AF', fontSize: 11 },
    bubbleBody: { color: '#F9FAFB', fontSize: 15, lineHeight: 20 },
    pending: { color: '#D1FAE5', fontSize: 10, marginTop: 4, opacity: 0.7 },
    ownColumn: { flexShrink: 1, maxWidth: '78%', alignItems: 'flex-end' },
    otherColumn: { flexShrink: 1, maxWidth: '78%', alignItems: 'flex-start' },
    receipt: {
        color: '#9CA3AF',
        fontSize: 11,
        marginTop: 4,
        marginRight: 4,
        fontFamily: 'Inter_500Medium',
    },

    upsell: {
        margin: 16,
        padding: 14,
        backgroundColor: '#1F2937',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#FBBF24',
        alignItems: 'center',
        gap: 4,
    },
    upsellTitle: { color: '#FBBF24', fontSize: 14, fontWeight: '700' },
    upsellBody: { color: '#9CA3AF', fontSize: 13, textAlign: 'center' },

    empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
    emptyText: { color: '#9CA3AF', fontSize: 14, textAlign: 'center' },
    emptyHint: { color: '#6B7280', fontSize: 12, textAlign: 'center', lineHeight: 18 },
    emptyHintMono: { color: '#10B981', fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace' },

    typingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 4,
        gap: 8,
    },
    typingText: { color: '#9CA3AF', fontSize: 12 },

    composer: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        padding: 8,
        paddingBottom: Platform.OS === 'ios' ? 12 : 8,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: '#1F2937',
        backgroundColor: '#0B0F19',
        gap: 8,
    },
    composerInput: {
        flex: 1,
        backgroundColor: '#1F2937',
        color: '#F9FAFB',
        borderRadius: 18,
        paddingHorizontal: 14,
        paddingVertical: Platform.OS === 'ios' ? 10 : 8,
        maxHeight: 120,
        fontSize: 15,
    },
    sendBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
    },

    mentionPopup: {
        marginHorizontal: 8,
        marginBottom: 6,
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: '#374151',
        overflow: 'hidden',
    },
    mentionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    mentionAvatar: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    mentionAvatarEmoji: { fontSize: 16, lineHeight: 18 },
    mentionNameRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
    mentionName: { color: '#F9FAFB', fontSize: 15, fontWeight: '700' },
    mentionHandle: { color: '#9CA3AF', fontSize: 12, fontWeight: '500' },
    mentionHint: { color: '#9CA3AF', fontSize: 12, marginTop: 2 },

    replyChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginHorizontal: 8,
        marginBottom: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: '#1E1B3A',
        borderRadius: 10,
        borderLeftWidth: 3,
        borderLeftColor: '#A78BFA',
    },
    replyChipUser: {
        backgroundColor: '#0F1F1A',
        borderLeftColor: '#10B981',
    },
    replyChipLabel: { color: '#A78BFA', fontSize: 12, fontWeight: '600' },
    replyChipLabelUser: { color: '#10B981' },
    replyChipPreview: { color: '#9CA3AF', fontSize: 12, marginTop: 1 },

    // Inline reply quote rendered above the body inside a chat bubble.
    //
    // WhatsApp-style: an opaque inset card with a thick left accent bar, the
    // author name in a saturated color, and a single muted preview line below.
    // We use opaque hex backgrounds (NOT rgba) because iOS blends rgba over the
    // bubble fill in a way that washes the quote out at the alpha levels web
    // tolerates — the result was invisible-looking on the simulator.
    //
    // The quote is slightly inset from the bubble edges (negative horizontal
    // margin) so it visually "fills" the top of the bubble like WhatsApp.
    // Variants tint the bar + author label to match each persona / surface.
    inlineQuote: {
        marginTop: 2,
        marginBottom: 8,
        marginHorizontal: -4,
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderLeftWidth: 4,
        borderLeftColor: '#10B981',
        // Default: dark/grey "other" bubble (#1F2937). Go LIGHTER for lift —
        // WhatsApp-style. The previous #111827 (darker) was nearly invisible
        // against the bubble on iOS retina.
        backgroundColor: '#374151',
        borderTopRightRadius: 6,
        borderBottomRightRadius: 6,
    },
    inlineQuoteOwn: {
        // Own bubble is the bright green #10B981 — go DARKER for depth.
        backgroundColor: '#059669',
        borderLeftColor: '#ECFDF5',
    },
    inlineQuoteAi: {
        // AI bubble is #1E1B3A — go LIGHTER for the same lift effect.
        backgroundColor: '#2D2855',
    },
    inlineQuoteAtlas: { borderLeftColor: '#34D399' },
    inlineQuoteSolon: { borderLeftColor: '#FBBF24' },
    inlineQuoteAuthor: {
        color: '#34D399',
        fontSize: 12,
        fontWeight: '700',
        lineHeight: 14,
        marginBottom: 2,
    },
    inlineQuoteAuthorOwn: { color: '#ECFDF5' },
    inlineQuoteAuthorAtlas: { color: '#34D399' },
    inlineQuoteAuthorSolon: { color: '#FBBF24' },
    inlineQuoteBody: {
        color: '#D1D5DB',
        fontSize: 13,
        lineHeight: 16,
    },
    inlineQuoteBodyOwn: { color: '#ECFDF5' },

    // Brief amber outline when the user jumps to a message via tap-on-quote.
    bubbleFlash: {
        borderWidth: 1.5,
        borderColor: '#FBBF24',
    },
});

import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, ExternalLink, MessageCircle, Send } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Linking, Platform, StyleSheet, View } from 'react-native';
import { Pressable } from '../components/Pressable';
import { RevealText } from '../components/chat/RevealText';
import { C, RADIUS } from '../components/chat/chatTokens';
import { TextInput } from '../components/TextInput';
import { Text } from '../components/Text';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProGate } from '../components/ProGate';
import { useProStatus } from '../context/ProStatusContext';
import { UK_TAX_DISCLAIMERS } from '../lib/tax/compliance';
import { readUkTaxChatContext } from '../lib/tax/ukTaxChatContext';
import { getUkTaxChatResponse, type UkTaxChatCitation, type UkTaxChatTurn } from '../lib/tax/ukTaxChat';

type ChatMessage = {
    id: string;
    role: 'user' | 'assistant';
    text: string;
    citations?: UkTaxChatCitation[];
    refused?: boolean;
};

function openGovUk(url: string) {
    Linking.openURL(url).catch(() => undefined);
}

export default function UkTaxChatScreen() {
    const router = useRouter();
    const { viewerIsPro } = useProStatus();

    // The AI tax assistant is a Stash Pro feature. This screen is reachable via
    // deep link, so gate it here too (server enforces as well). Rendering the
    // lock instead of <UkTaxChat /> means the fetching effect/handler never
    // mounts and no message is ever sent for a free user.
    if (!viewerIsPro) {
        return <LockedState onBack={() => router.back()} />;
    }

    return <UkTaxChat />;
}

function LockedState({ onBack }: { onBack: () => void }) {
    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <Pressable
                    onPress={onBack}
                    style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <ArrowLeft size={20} color="#E5E7EB" />
                </Pressable>
                <View style={styles.headerCopy}>
                    <Text style={styles.eyebrow}>HMRC guidance</Text>
                    <Text style={styles.title}>Tax AI Assistant</Text>
                </View>
            </View>
            <ProGate featureKey="tax" />
        </SafeAreaView>
    );
}

function UkTaxChat() {
    const router = useRouter();
    const insets = useSafeAreaInsets();
    const params = useLocalSearchParams<{ context?: string }>();
    const [calculatorContext, setCalculatorContext] = useState<string | undefined>(
        typeof params.context === 'string' ? params.context : undefined,
    );

    useEffect(() => {
        let active = true;
        readUkTaxChatContext().then((stored) => {
            if (active && stored) setCalculatorContext(stored);
        });
        return () => {
            active = false;
        };
    }, []);

    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    /** Assistant turns that arrived this session — see RevealText. */
    const revealIdsRef = useRef<Set<string>>(new Set());
    const [messages, setMessages] = useState<ChatMessage[]>(() => [
        {
            id: 'intro',
            role: 'assistant',
            text:
                'Ask me anything about UK tax — Income Tax, NI, Self Assessment, student loans, PAYE codes, Marriage Allowance, and more. ' +
                'I answer using official HMRC / gov.uk guidance and will cite the relevant page when I can.',
        },
    ]);
    const listRef = useRef<FlatList<ChatMessage>>(null);

    const history = useMemo(
        (): UkTaxChatTurn[] =>
            messages
                .filter((m) => m.id !== 'intro')
                .map((m) => ({
                    role: m.role === 'user' ? 'user' : 'model',
                    text: m.text,
                })),
        [messages],
    );

    const sendMessage = useCallback(async () => {
        const trimmed = input.trim();
        if (!trimmed || sending) return;

        const userMessage: ChatMessage = {
            id: `user-${Date.now()}`,
            role: 'user',
            text: trimmed,
        };

        setInput('');
        setSending(true);
        setMessages((prev) => [...prev, userMessage]);

        const result = await getUkTaxChatResponse(history, trimmed, calculatorContext);

        // Only a reply that just landed reveals word by word; the intro and
        // anything already on screen render instantly.
        const assistantId = `assistant-${Date.now()}`;
        revealIdsRef.current.add(assistantId);
        setMessages((prev) => [
            ...prev,
            {
                id: assistantId,
                role: 'assistant',
                text: result.reply,
                citations: result.citations,
                refused: result.refused,
            },
        ]);
        setSending(false);
        requestAnimationFrame(() => listRef.current?.scrollToEnd({ animated: true }));
    }, [calculatorContext, history, input, sending]);

    const renderMessage = ({ item }: { item: ChatMessage }) => {
        const isUser = item.role === 'user';
        return (
            <View style={[styles.messageRow, isUser ? styles.messageRowUser : styles.messageRowAssistant]}>
                {!isUser ? (
                    <View style={styles.avatar}>
                        <MessageCircle size={14} color="#10B981" strokeWidth={2.4} />
                    </View>
                ) : null}
                <View style={[styles.bubble, isUser ? styles.userBubble : styles.assistantBubble]}>
                    {isUser ? (
                        <Text style={[styles.messageText, styles.userMessageText]}>{item.text}</Text>
                    ) : (
                        <RevealText
                            text={item.text}
                            style={styles.messageText}
                            lineHeight={TAX_LINE_HEIGHT}
                            animate={revealIdsRef.current.has(item.id)}
                        />
                    )}
                    {!isUser && item.citations && item.citations.length > 0 ? (
                        <View style={styles.citationBlock}>
                            <Text style={styles.citationHeading}>HMRC references</Text>
                            {item.citations.map((cite) => (
                                <Pressable
                                    key={cite.id}
                                    onPress={() => openGovUk(cite.url)}
                                    style={({ pressed }) => [styles.citationRow, pressed && styles.pressed]}
                                    accessibilityRole="link"
                                    accessibilityLabel={`Open ${cite.title} on gov.uk`}
                                >
                                    <View style={styles.citationCopy}>
                                        <Text style={styles.citationSection}>{cite.section}</Text>
                                        <Text style={styles.citationTitle}>{cite.title}</Text>
                                    </View>
                                    <ExternalLink size={14} color="#10B981" />
                                </Pressable>
                            ))}
                        </View>
                    ) : null}
                    {!isUser && item.refused ? (
                        <Text style={styles.refusalHint}>For non-tax questions, use Atlas in the Chat tab.</Text>
                    ) : null}
                </View>
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />
            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
            >
                <View style={styles.header}>
                    <Pressable
                        onPress={() => router.back()}
                        style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
                        accessibilityRole="button"
                        accessibilityLabel="Go back"
                    >
                        <ArrowLeft size={20} color="#E5E7EB" />
                    </Pressable>
                    <View style={styles.headerCopy}>
                        <Text style={styles.eyebrow}>HMRC guidance</Text>
                        <Text style={styles.title}>Tax AI Assistant</Text>
                    </View>
                </View>

                <View style={styles.disclaimerBanner}>
                    <Text style={styles.disclaimerText}>{UK_TAX_DISCLAIMERS.not_advice.text}</Text>
                </View>

                <FlatList
                    ref={listRef}
                    data={messages}
                    keyExtractor={(item) => item.id}
                    renderItem={renderMessage}
                    contentContainerStyle={styles.listContent}
                    onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
                />

                <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
                    <TextInput
                        value={input}
                        onChangeText={setInput}
                        placeholder="Ask any UK tax question…"
                        placeholderTextColor="#64748B"
                        style={styles.input}
                        multiline
                        maxLength={500}
                        editable={!sending}
                    />
                    <View
                        style={[
                            styles.sendShell,
                            (!input.trim() || sending) && styles.sendButtonDisabled,
                        ]}
                        collapsable={false}
                    >
                        <Pressable
                            onPress={sendMessage}
                            disabled={!input.trim() || sending}
                            style={({ pressed }) => [styles.sendHit, pressed && styles.pressed]}
                            accessibilityRole="button"
                            accessibilityLabel="Send tax question"
                        >
                            <View style={styles.sendFace}>
                                {sending ? (
                                    <ActivityIndicator size="small" color="#0B1220" />
                                ) : (
                                    <Send size={22} color="#0B1220" strokeWidth={2.4} />
                                )}
                            </View>
                        </Pressable>
                    </View>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

/** Shared with RevealText — see the note in the Atlas screen. */
const TAX_LINE_HEIGHT = 22;

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: C.bg,
    },
    flex: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 20,
        paddingBottom: 12,
    },
    backButton: {
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#263445',
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerCopy: {
        flex: 1,
    },
    eyebrow: {
        color: '#10B981',
        fontSize: 12,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        textTransform: 'uppercase',
    },
    title: {
        color: '#FFFFFF',
        fontSize: 22,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        marginTop: 2,
    },
    disclaimerBanner: {
        marginHorizontal: 20,
        marginBottom: 8,
        backgroundColor: 'rgba(16, 185, 129, 0.08)',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: 'rgba(16, 185, 129, 0.25)',
        padding: 10,
    },
    disclaimerText: {
        color: '#A7F3D0',
        fontSize: 11,
        lineHeight: 16,
        fontFamily: 'Inter_400Regular',
    },
    listContent: {
        paddingHorizontal: 16,
        paddingBottom: 12,
        gap: 12,
    },
    messageRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 8,
    },
    messageRowUser: {
        justifyContent: 'flex-end',
    },
    messageRowAssistant: {
        justifyContent: 'flex-start',
    },
    avatar: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 2,
    },
    bubble: {
        maxWidth: '82%',
        borderRadius: RADIUS.bubble,
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    userBubble: {
        backgroundColor: '#10B981',
        borderBottomRightRadius: RADIUS.tail,
    },
    assistantBubble: {
        // Was #1F2937 — a third chat palette. Now the same surface as Atlas.
        backgroundColor: C.aiBubble,
        borderWidth: 1,
        borderColor: C.hairline,
        borderBottomLeftRadius: RADIUS.tail,
    },
    messageText: {
        color: C.onOther,
        fontSize: 15,
        lineHeight: TAX_LINE_HEIGHT,
        fontFamily: 'Inter_400Regular',
    },
    userMessageText: {
        color: '#0B1220',
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    citationBlock: {
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#263445',
        gap: 8,
    },
    citationHeading: {
        color: '#10B981',
        fontSize: 11,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    citationRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: C.bg,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#334155',
        paddingHorizontal: 10,
        paddingVertical: 8,
    },
    citationCopy: {
        flex: 1,
        gap: 2,
    },
    citationSection: {
        color: '#64748B',
        fontSize: 10,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
        textTransform: 'uppercase',
    },
    citationTitle: {
        color: '#FFFFFF',
        fontSize: 12,
        fontFamily: 'Inter_600SemiBold',
        fontWeight: '600',
    },
    refusalHint: {
        marginTop: 8,
        color: '#94A3B8',
        fontSize: 11,
        fontFamily: 'Inter_400Regular',
    },
    composer: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        gap: 10,
        paddingHorizontal: 16,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#1F2937',
        backgroundColor: C.bg,
    },
    input: {
        flex: 1,
        minHeight: 56,
        maxHeight: 120,
        borderRadius: 14,
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#334155',
        color: '#FFFFFF',
        fontSize: 15,
        fontFamily: 'Inter_400Regular',
        paddingHorizontal: 14,
        paddingTop: 12,
        paddingBottom: 12,
        textAlignVertical: 'center',
    },
    sendShell: {
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#10B981',
        borderWidth: 1,
        borderColor: '#34D399',
        flexShrink: 0,
        overflow: 'hidden',
    },
    sendHit: {
        width: 56,
        height: 56,
    },
    sendFace: {
        width: 56,
        height: 56,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sendButtonDisabled: {
        opacity: 0.45,
    },
    pressed: {
        opacity: 0.85,
    },
});

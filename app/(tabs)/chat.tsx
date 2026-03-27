import BottomSheet from '@gorhom/bottom-sheet';
import { useFocusEffect } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { Menu, Plus, Send } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ConversationDrawer, { Conversation } from '../../components/ConversationDrawer';
import { KeyboardDoneBar } from '../../components/KeyboardDoneBar';
import { GoalBottomSheet } from '../../components/GoalBottomSheet';
import { SimulationCard } from '../../components/SimulationCard';
import { useAuth } from '../../context/AuthContext';
import { safeParseGeminiResponse } from '../../lib/api/geminiWrapper';
import { AtlasResponse, getAtlasResponse } from '../../lib/gemini_v2';
import { supabase } from '../../lib/supabase';

const INPUT_ACCESSORY_ID = 'chatInput';

interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    created_at: string;
    conversation_id?: string;
}

interface FinancialContext {
    walletBalance: number;
    safeToSpend: number;
    trueSafeToSpend: number;
    monthlyIncome: number;
    totalSpentThisMonth: number;
    totalLocked: number;
    totalGoalContributions: number;
    upcomingObligationsTotal: number;
    pots: { name: string; amount_locked: number }[];
    goals: { name: string; target_amount: number; current_amount: number }[];
    obligations: { name: string; total_amount: number; next_due_date: string; frequency: string }[];
    upcomingObligations: { name: string; total_amount: number; next_due_date: string }[];
    currencySymbol: string;
    currencyCode: string;
    region: string;
}

export default function Chat() {
    const { user } = useAuth();
    const insets = useSafeAreaInsets();
    const [messages, setMessages] = useState<Message[]>([]);
    const [inputText, setInputText] = useState('');
    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [context, setContext] = useState<FinancialContext | null>(null);

    // Conversation management
    const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);
    const [conversations, setConversations] = useState<Conversation[]>([]);
    const [drawerVisible, setDrawerVisible] = useState(false);

    // Modal state
    const bottomSheetRef = useRef<BottomSheet>(null);
    const [goalData, setGoalData] = useState({ name: '', targetAmount: '' });

    const handleCreateSinkingFund = (simData: NonNullable<AtlasResponse['simulation_data']>) => {
        setGoalData({
            name: simData.fund_name || 'AI Suggested Goal',
            targetAmount: String(simData.impact_amount || simData.monthly_requirement || 0),
        });
        bottomSheetRef.current?.expand();
    };

    // Fetch financial context whenever screen is focused (to get fresh data)
    useFocusEffect(
        useCallback(() => {
            async function fetchContext() {
                if (!user) return;

                try {
                    // Fetch all data in parallel
                    const [profileRes, potsRes, goalsRes, obligationsRes] = await Promise.all([
                        supabase
                            .from('profiles')
                            .select('monthly_income, manual_wallet_balance, wallet_balance, currency_symbol, currency_code, region')
                            .eq('id', user.id)
                            .single(),
                        supabase
                            .from('pots')
                            .select('name, amount_locked')
                            .eq('user_id', user.id),
                        supabase
                            .from('goals')
                            .select('name, target_amount, current_amount')
                            .eq('user_id', user.id),
                        supabase
                            .from('obligations')
                            .select('name, total_amount, next_due_date, frequency')
                            .eq('user_id', user.id)
                            .eq('is_active', true)
                            .order('next_due_date', { ascending: true }),
                    ]);

                    const profile = profileRes.data;
                    const pots = potsRes.data;
                    const goals = goalsRes.data;
                    const obligations = obligationsRes.data;

                    // Fetch this month's spending
                    const now = new Date();
                    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

                    const { data: transactions } = await supabase
                        .from('transactions')
                        .select('amount')
                        .eq('user_id', user.id)
                        .gte('created_at', startOfMonth.toISOString())
                        .lt('amount', 0);

                    const spent = transactions?.reduce((sum, t) => sum + Math.abs(t.amount), 0) ?? 0;
                    const totalLocked = pots?.reduce((sum, p) => sum + p.amount_locked, 0) ?? 0;
                    const goalContributions = goals?.reduce((sum, g) => sum + g.current_amount, 0) ?? 0;

                    // Wallet balance (manual_wallet_balance with legacy fallback)
                    const rawManual = Number(profile?.manual_wallet_balance);
                    const walletBalance = (!isNaN(rawManual) && rawManual !== 0)
                        ? rawManual
                        : (Number(profile?.wallet_balance) ?? 0);

                    // Income-based daily safe-to-spend
                    const income = profile?.monthly_income ?? 0;
                    const daysRemaining = Math.max(1, new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1);
                    const safeToSpend = Math.max(0, (income - totalLocked - goalContributions - spent) / daysRemaining);

                    // Upcoming obligations (due within 30 days)
                    const todayMidnight = new Date(); todayMidnight.setHours(0, 0, 0, 0);
                    const horizon = new Date(todayMidnight); horizon.setDate(horizon.getDate() + 30);

                    const obligationsList = (obligations ?? []).map(o => ({
                        name: o.name,
                        total_amount: Number(o.total_amount),
                        next_due_date: o.next_due_date,
                        frequency: o.frequency,
                    }));

                    const upcomingObs = obligationsList.filter(o => {
                        const due = new Date(o.next_due_date);
                        return due >= todayMidnight && due <= horizon;
                    });
                    const upcomingObsTotal = upcomingObs.reduce((sum, o) => sum + o.total_amount, 0);

                    // True safe-to-spend: what's left in the wallet after covering imminent bills
                    const trueSafeToSpend = Math.max(0, walletBalance - upcomingObsTotal);

                    setContext({
                        walletBalance,
                        safeToSpend,
                        trueSafeToSpend,
                        monthlyIncome: income,
                        totalSpentThisMonth: spent,
                        totalLocked,
                        totalGoalContributions: goalContributions,
                        upcomingObligationsTotal: upcomingObsTotal,
                        pots: pots ?? [],
                        goals: goals ?? [],
                        obligations: obligationsList,
                        upcomingObligations: upcomingObs,
                        currencySymbol: profile?.currency_symbol ?? '$',
                        currencyCode: profile?.currency_code ?? 'USD',
                        region: profile?.region ?? 'Unknown',
                    });
                } catch (error) {
                    if (__DEV__) console.error('Error fetching context:', error);
                }
            }

            fetchContext();
        }, [user])
    );

    // Load conversations list
    const loadConversations = useCallback(async () => {
        if (!user) return;

        const { data, error } = await supabase
            .from('conversations')
            .select('*')
            .eq('user_id', user.id)
            .order('updated_at', { ascending: false })
            .limit(5);

        if (!error && data) {
            setConversations(data);
            // If no current conversation and we have conversations, load the latest
            if (!currentConversationId && data.length > 0) {
                setCurrentConversationId(data[0].id);
            }
        }
    }, [user, currentConversationId]);

    // Load chat history for current conversation
    const loadMessages = useCallback(async () => {
        if (!user) return;

        setLoading(true);

        if (currentConversationId) {
            // Load messages for specific conversation
            const { data, error } = await supabase
                .from('chat_history')
                .select('*')
                .eq('user_id', user.id)
                .eq('conversation_id', currentConversationId)
                .order('created_at', { ascending: false });

            if (!error && data) {
                setMessages(data);
            }
        } else {
            // No conversation selected - show empty state
            setMessages([]);
        }

        setLoading(false);
    }, [user, currentConversationId]);

    // Initial load
    useEffect(() => {
        loadConversations();
    }, [loadConversations]);

    // Load messages when conversation changes
    useEffect(() => {
        loadMessages();
    }, [loadMessages]);

    // Create new conversation
    const createNewConversation = useCallback(async (firstMessage?: string) => {
        if (!user) return null;

        const title = firstMessage
            ? firstMessage.slice(0, 50) + (firstMessage.length > 50 ? '...' : '')
            : 'New Chat';

        const { data, error } = await supabase
            .from('conversations')
            .insert({
                user_id: user.id,
                title,
            })
            .select()
            .single();

        if (error) {
            if (__DEV__) console.error('Error creating conversation:', error);
            return null;
        }

        // Add to conversations list
        setConversations(prev => [data, ...prev.slice(0, 4)]);
        return data;
    }, [user]);

    // Start a new chat
    const startNewChat = useCallback(async () => {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        const newConv = await createNewConversation();
        if (newConv) {
            setCurrentConversationId(newConv.id);
            setMessages([]);
        }
    }, [createNewConversation]);

    // Select a conversation
    const selectConversation = useCallback((conversationId: string) => {
        setCurrentConversationId(conversationId);
    }, []);

    const saveMessage = async (role: 'user' | 'assistant', content: string, conversationId: string) => {
        if (!user) return null;

        const { data, error } = await supabase
            .from('chat_history')
            .insert({
                user_id: user.id,
                role,
                content,
                conversation_id: conversationId,
            })
            .select()
            .single();

        if (error) {
            if (__DEV__) console.error('Error saving message:', error);
            return null;
        }

        // Update conversation's updated_at
        await supabase
            .from('conversations')
            .update({ updated_at: new Date().toISOString() })
            .eq('id', conversationId);

        return data;
    };

    const sendMessage = useCallback(async () => {
        if (!inputText.trim() || sending || !context) return;

        const userMessage = inputText.trim();
        setInputText('');
        setSending(true);

        // Haptic feedback
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

        let convId = currentConversationId;

        // Create new conversation if none exists
        if (!convId) {
            const newConv = await createNewConversation(userMessage);
            if (!newConv) {
                setSending(false);
                return;
            }
            convId = newConv.id;
            setCurrentConversationId(convId);
        } else {
            // Update conversation title if this is the first message
            if (messages.length === 0) {
                const title = userMessage.slice(0, 50) + (userMessage.length > 50 ? '...' : '');
                await supabase
                    .from('conversations')
                    .update({ title })
                    .eq('id', convId);

                // Update local state
                setConversations(prev =>
                    prev.map(c => c.id === convId ? { ...c, title } : c)
                );
            }
        }

        // Save user message to Supabase
        const savedUserMsg = await saveMessage('user', userMessage, convId!);
        if (savedUserMsg) {
            setMessages(prev => [savedUserMsg, ...prev]);
        }

        try {
            // Build chat history in Gemini's required format (chronological order)
            // History entries with JSON content get their text_reply extracted so
            // Atlas sees coherent dialogue, not raw JSON blobs.
            const history = [...messages].reverse().map(msg => {
                let text = msg.content;
                if (msg.role === 'assistant') {
                    try {
                        const parsed = safeParseGeminiResponse(msg.content);
                        if (parsed.text_reply) text = parsed.text_reply;
                    } catch { /* plain-text message from before the upgrade */ }
                }
                return { role: msg.role === 'user' ? 'user' : 'model', parts: [{ text }] };
            });

            // Call Atlas with full structured context
            const atlasResponse = await getAtlasResponse(
                history,
                {
                    wallet_balance: context.walletBalance,
                    monthly_income: context.monthlyIncome,
                    currency_symbol: context.currencySymbol,
                    currency_code: context.currencyCode,
                    region: context.region,
                    safe_to_spend_today: context.safeToSpend,
                    true_safe_to_spend: context.trueSafeToSpend,
                    spent_this_month: context.totalSpentThisMonth,
                    total_locked_in_pots: context.totalLocked,
                    upcoming_obligations_total: context.upcomingObligationsTotal,
                    pots: context.pots,
                    goals: context.goals,
                    upcoming_obligations: context.upcomingObligations,
                    all_obligations: context.obligations,
                },
                userMessage,
            );

            // Persist the full structured response as JSON so renderMessage can
            // display a simulation card when type === 'simulation'
            const savedAssistantMsg = await saveMessage('assistant', JSON.stringify(atlasResponse), convId!);
            if (savedAssistantMsg) {
                setMessages(prev => [savedAssistantMsg, ...prev]);
            }

            // Success haptic
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

        } catch (error) {
            if (__DEV__) console.error('Error:', error);
            const errorMsg = await saveMessage('assistant', 'Sorry, I had trouble processing that. Try again?', convId!);
            if (errorMsg) {
                setMessages(prev => [errorMsg, ...prev]);
            }
        } finally {
            setSending(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inputText, sending, context, user, messages, currentConversationId, createNewConversation, saveMessage]);

    const renderMessage = ({ item }: { item: Message }) => {
        const isUser = item.role === 'user';

        if (isUser) {
            return (
                <View style={[styles.bubbleWrapper, styles.userWrapper]}>
                    <View style={[styles.bubble, styles.userBubble]}>
                        <Text style={styles.userText}>{item.content}</Text>
                    </View>
                </View>
            );
        }

        let parsed: any = null;
        try {
            parsed = safeParseGeminiResponse(item.content);
        } catch (e) {
            if (__DEV__) console.warn("Failed to parse atlas response:", e);
        }

        return (
            <View style={[styles.bubbleWrapper, styles.atlasWrapper]}>
                {parsed?.type === 'simulation' && parsed.simulation_data ? (
                    <SimulationCard
                        is_affordable={parsed.simulation_data.is_affordable}
                        impact_summary={parsed.simulation_data.impact_summary}
                        suggested_action={parsed.simulation_data.suggested_action}
                        onActionPress={() => {
                            if (parsed!.simulation_data!.suggested_action === 'Create Sinking Fund') {
                                handleCreateSinkingFund(parsed!.simulation_data!);
                            } else {
                                Alert.alert('Action Triggered', parsed!.simulation_data!.suggested_action);
                            }
                        }}
                    />
                ) : (
                    <View style={[styles.bubble, styles.atlasBubble]}>
                        <Text style={styles.atlasText}>
                            {parsed?.text_reply || item.content}
                        </Text>
                    </View>
                )}
            </View>
        );
    };

    if (loading && !currentConversationId) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color="#10B981" />
            </View>
        );
    }

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
        >
            {/* Fixed Header */}
            <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
                <Pressable
                    onPress={() => setDrawerVisible(true)}
                    hitSlop={10}
                    style={styles.headerButton}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Open conversations menu"
                >
                    <Menu size={24} color="#10B981" />
                </Pressable>
                <Text style={styles.headerTitle}>ATLAS</Text>
                <Pressable
                    onPress={startNewChat}
                    hitSlop={10}
                    style={styles.headerButton}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Start new chat"
                >
                    <Plus size={24} color="#10B981" />
                </Pressable>
            </View>

            {/* Messages with inverted FlatList */}
            <FlatList
                data={messages}
                keyExtractor={(item, index) => `${item.id}-${index}`}
                renderItem={renderMessage}
                contentContainerStyle={styles.messageList}
                showsVerticalScrollIndicator={false}
                inverted
                ListEmptyComponent={
                    !sending ? (
                        <View style={styles.emptyState}>
                            <Text style={styles.emptyEmoji}>👋</Text>
                            <Text style={styles.emptyTitle}>Hi, I&apos;m Atlas</Text>
                            <Text style={styles.emptySubtitle}>
                                Your virtual finance coach. Ask me anything.
                            </Text>
                        </View>
                    ) : null
                }
                ListHeaderComponent={
                    sending ? (
                        <View style={styles.typingIndicator}>
                            <Text style={styles.typingText}>Atlas is thinking...</Text>
                        </View>
                    ) : null
                }
            />

            {/* Input */}
            <View style={styles.inputContainer}>
                <TextInput
                    style={styles.input}
                    placeholder="Ask Stash AI..."
                    placeholderTextColor="#666666"
                    value={inputText}
                    onChangeText={setInputText}
                    multiline
                    maxLength={500}
                    editable={!sending}
                    inputAccessoryViewID={INPUT_ACCESSORY_ID}
                    accessible={true}
                    accessibilityLabel="Type a message to Atlas"
                />
                <Pressable
                    style={[styles.sendButton, (!inputText.trim() || sending) && styles.sendButtonDisabled]}
                    onPress={sendMessage}
                    disabled={!inputText.trim() || sending}
                    accessible={true}
                    accessibilityRole="button"
                    accessibilityLabel="Send message"
                >
                    {sending ? (
                        <ActivityIndicator size="small" color="#000000" />
                    ) : (
                        <Send size={20} color="#000000" strokeWidth={2.5} />
                    )}
                </Pressable>
            </View>

            <KeyboardDoneBar nativeID={INPUT_ACCESSORY_ID} />

            {/* Conversation Drawer */}
            <ConversationDrawer
                visible={drawerVisible}
                onClose={() => setDrawerVisible(false)}
                conversations={conversations}
                currentConversationId={currentConversationId}
                onSelectConversation={selectConversation}
                onNewChat={startNewChat}
            />

            <GoalBottomSheet
                ref={bottomSheetRef}
                onGoalAdded={() => {
                    // Goals tab will refresh on focus automatically
                }}
                currencySymbol={context?.currencySymbol}
                initialName={goalData.name}
                initialTargetAmount={goalData.targetAmount}
            />
        </KeyboardAvoidingView>
    );
}



const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    loadingContainer: {
        flex: 1,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingBottom: 16,
        backgroundColor: '#1F2937',
        borderBottomWidth: 1,
        borderBottomColor: '#222222',
        zIndex: 10,
    },
    headerButton: {
        padding: 8,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 1,
    },
    messageList: {
        paddingHorizontal: 16,
        paddingBottom: 20,
        flexGrow: 1,
        justifyContent: 'flex-end',
    },
    bubbleWrapper: {
        width: '100%',
        marginVertical: 4
    },
    userWrapper: {
        alignItems: 'flex-end'
    },
    atlasWrapper: {
        alignItems: 'flex-start'
    },
    bubble: {
        padding: 12,
        borderRadius: 16,
        maxWidth: '80%'
    },
    userBubble: {
        backgroundColor: '#10B981',
        borderBottomRightRadius: 4
    },
    atlasBubble: {
        backgroundColor: '#222222',
        borderBottomLeftRadius: 4
    },
    userText: {
        color: '#000000',
        fontSize: 16,
        lineHeight: 24,
        fontFamily: 'Inter_400Regular',
    },
    atlasText: {
        color: '#FFFFFF',
        fontSize: 16,
        lineHeight: 24,
        fontFamily: 'Inter_400Regular',
    },
    emptyState: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
        transform: [{ scaleY: -1 }], // Counteract inverted FlatList
    },
    emptyEmoji: {
        fontSize: 48,
        marginBottom: 16,
    },
    emptyTitle: {
        fontSize: 24,
        fontWeight: '700',
        color: '#FFFFFF',
        marginBottom: 8,
        fontFamily: 'Inter_700Bold',
    },
    emptySubtitle: {
        fontSize: 16,
        color: '#666666',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
    },
    typingIndicator: {
        padding: 16,
        alignItems: 'flex-start',
    },
    typingText: {
        fontSize: 14,
        color: '#666666',
        fontStyle: 'italic',
        fontFamily: 'Inter_400Regular',
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        padding: 12,
        backgroundColor: '#1F2937',
        borderTopWidth: 1,
        borderTopColor: '#222222',
    },
    input: {
        flex: 1,
        backgroundColor: '#111827',
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 10,
        maxHeight: 100,
        color: '#FFFFFF',
        fontSize: 16,
        fontFamily: 'Inter_400Regular',
        borderWidth: 1,
        borderColor: '#333333',
        marginRight: 8,
    },
    sendButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
    },
    sendButtonDisabled: {
        backgroundColor: '#222222',
        opacity: 0.5,
    },
});

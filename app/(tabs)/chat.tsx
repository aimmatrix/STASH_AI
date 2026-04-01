import AsyncStorage from '@react-native-async-storage/async-storage';
import BottomSheet from '@gorhom/bottom-sheet';
import { useFocusEffect } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { Lightbulb, Menu, Plus, Send, Target, X } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ConversationDrawer, { Conversation } from '../../components/ConversationDrawer';
import { KeyboardDoneBar } from '../../components/KeyboardDoneBar';
import { GoalBottomSheet } from '../../components/GoalBottomSheet';
import { SimulationCard } from '../../components/SimulationCard';
import { useAuth } from '../../context/AuthContext';
import { safeParseGeminiResponse } from '../../lib/api/geminiWrapper';
import { AtlasResponse, getAtlasResponse, getFinancialAdvice } from '../../lib/gemini_v2';
import { canCreateGoal, canCreatePot, canUseAtlas, incrementAtlasCount, getSubscriptionStatus } from '../../lib/subscription';
import { PotBottomSheet } from '../../components/PotBottomSheet';
import { supabase } from '../../lib/supabase';
import { ProPaywallModal } from '../../components/ProPaywallModal';

const INPUT_ACCESSORY_ID = 'chatInput';
const ATLAS_INTRO_KEY = 'atlas_intro_shown';
const FREE_ATLAS_LIMIT = 5;

interface Message {
    id: string;
    role: 'user' | 'assistant';
    content: string;
    created_at: string;
    conversation_id?: string;
    plannerIntent?: 'pot' | 'goal' | null;
    plannerDismissed?: boolean;
}

function detectPlannerIntent(text: string): 'pot' | 'goal' | null {
    const lower = text.toLowerCase();
    if (/\b(create a pot|sinking fund|set aside|pot for|lock away|save up|savings pot)\b/.test(lower)) return 'pot';
    if (/\b(savings goal|set a goal|save towards|target of|work towards|saving for|create a goal)\b/.test(lower)) return 'goal';
    return null;
}

function getNextResetLabel(): string {
    const now = new Date();
    const reset = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return reset.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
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
    const [paywallVisible, setPaywallVisible] = useState(false);
    const [atlasUsageWarning, setAtlasUsageWarning] = useState<string | null>(null);

    // Atlas free-tier UI state
    const [atlasIntroVisible, setAtlasIntroVisible] = useState(false);
    const [atlasRemaining, setAtlasRemaining] = useState(FREE_ATLAS_LIMIT);
    const [isPro, setIsPro] = useState(false);
    const [lastMessageConfirmVisible, setLastMessageConfirmVisible] = useState(false);
    const pendingLastMessage = useRef('');
    const bypassLastMsgCheck = useRef(false);

    // Planner state
    const potSheetRef = useRef<BottomSheet>(null);
    const [plannerPaywallVisible, setPlannerPaywallVisible] = useState(false);
    const hasFetchedOpener = useRef(false);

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

                // Refresh Pro status and Atlas limit every time screen is focused
                try {
                    const { isPro: proStatus } = await getSubscriptionStatus();
                    setIsPro(proStatus);
                    const atlasStatus = await canUseAtlas();
                    if (proStatus) {
                        // Pro user — unlimited, clear any banners
                        setAtlasRemaining(Infinity);
                        setAtlasUsageWarning(null);
                    } else if (atlasStatus.limit !== Infinity) {
                        const remaining = Math.max(0, atlasStatus.limit - atlasStatus.used);
                        setAtlasRemaining(remaining);
                        const introSeen = await AsyncStorage.getItem(`${ATLAS_INTRO_KEY}_${user.id}`);
                        if (!introSeen) {
                            setAtlasIntroVisible(true);
                        }
                    }
                } catch { /* non-fatal */ }
            }

            fetchContext();
        }, [user])
    );

    const dismissIntro = useCallback(async () => {
        setAtlasIntroVisible(false);
        await AsyncStorage.setItem(`${ATLAS_INTRO_KEY}_${user?.id}`, 'true');
    }, [user?.id]);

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
                // Use DB as authoritative source; dedup by ID in case local state
                // already has some of these messages from optimistic updates.
                setMessages(prev => {
                    const dbIds = new Set(data.map((m: Message) => m.id));
                    // Keep any locally-added messages not yet in DB (shouldn't happen but safe)
                    const localOnly = prev.filter(m => !dbIds.has(m.id));
                    return [...data, ...localOnly].sort(
                        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                    );
                });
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

    // Show Atlas opening suggestion when a new empty chat is opened
    useEffect(() => {
        if (!currentConversationId || !context || hasFetchedOpener.current) return;

        // Only fire when messages list is empty after loading
        if (loading || messages.length > 0) return;

        hasFetchedOpener.current = true;

        const fetchOpener = async () => {
            try {
                const sym = context.currencySymbol;
                const income = context.monthlyIncome;
                const safe = context.safeToSpend;
                // Build a plain-text opener from context — no AI call to avoid simulation format errors
                let opener = `👋 Hi! I'm Atlas, your AI financial coach.`;
                if (income > 0) {
                    opener += ` You're working with ${sym}${income.toFixed(0)}/month.`;
                }
                if (safe > 0) {
                    opener += ` Your safe-to-spend today is ${sym}${safe.toFixed(2)}.`;
                }
                opener += ` Ask me anything — budgeting, saving goals, subscriptions, or just "how am I doing?"`;

                const openerMsg: Message = {
                    id: `opener-${currentConversationId}`,
                    role: 'assistant',
                    content: opener,
                    created_at: new Date().toISOString(),
                    conversation_id: currentConversationId,
                };
                setMessages(prev => prev.length === 0 ? [openerMsg] : prev);
            } catch {
                // Silently fail — empty state is fine
            }
        };

        fetchOpener();
    }, [currentConversationId, loading, messages.length, context]);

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
        const atlasCheck = await canUseAtlas();
        if (!atlasCheck.allowed) {
            setPaywallVisible(true);
            return;
        }
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        const newConv = await createNewConversation();
        if (newConv) {
            setCurrentConversationId(newConv.id);
            setMessages([]);
            hasFetchedOpener.current = false;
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

    // Core send logic — called both by sendMessage and the last-message confirm modal
    const executeSend = async (userMessage: string) => {
        setSending(true);
        setInputText('');

        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

        let convId = currentConversationId;
        let newlyCreatedConvId: string | null = null;

        if (!convId) {
            const newConv = await createNewConversation(userMessage);
            if (!newConv) { setSending(false); return; }
            convId = newConv.id;
            newlyCreatedConvId = convId;
        } else {
            if (messages.length === 0) {
                const title = userMessage.slice(0, 50) + (userMessage.length > 50 ? '...' : '');
                await supabase.from('conversations').update({ title }).eq('id', convId);
                setConversations(prev => prev.map(c => c.id === convId ? { ...c, title } : c));
            }
        }

        const savedUserMsg = await saveMessage('user', userMessage, convId!);
        if (savedUserMsg) {
            setMessages(prev => {
                if (prev.some(m => m.id === savedUserMsg.id)) return prev;
                return [savedUserMsg, ...prev];
            });
        }

        try {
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

            const atlasTimeoutPromise = new Promise<never>((_, reject) =>
                setTimeout(() => reject(new Error('ATLAS_TIMEOUT')), 20000)
            );
            const atlasResponse = await Promise.race([
                getAtlasResponse(
                    history,
                    {
                        wallet_balance: context!.walletBalance,
                        monthly_income: context!.monthlyIncome,
                        currency_symbol: context!.currencySymbol,
                        currency_code: context!.currencyCode,
                        region: context!.region,
                        safe_to_spend_today: context!.safeToSpend,
                        true_safe_to_spend: context!.trueSafeToSpend,
                        spent_this_month: context!.totalSpentThisMonth,
                        total_locked_in_pots: context!.totalLocked,
                        upcoming_obligations_total: context!.upcomingObligationsTotal,
                        pots: context!.pots,
                        goals: context!.goals,
                        upcoming_obligations: context!.upcomingObligations,
                        all_obligations: context!.obligations,
                    },
                    userMessage,
                ),
                atlasTimeoutPromise,
            ]);

            const savedAssistantMsg = await saveMessage('assistant', JSON.stringify(atlasResponse), convId!);
            if (savedAssistantMsg) {
                const responseText = atlasResponse?.text_reply ?? '';
                const intent = detectPlannerIntent(responseText);
                setMessages(prev => {
                    if (prev.some(m => m.id === savedAssistantMsg.id)) return prev;
                    return [{ ...savedAssistantMsg, plannerIntent: intent }, ...prev];
                });
            }

            await incrementAtlasCount();
            setAtlasRemaining(prev => Math.max(0, prev - 1));

            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

        } catch (error: any) {
            if (__DEV__) console.error('Error:', error);
            const isTimeout = error?.message === 'ATLAS_TIMEOUT';
            const errContent = isTimeout
                ? 'Atlas is taking too long to respond. Please try again.'
                : 'Sorry, I had trouble processing that. Try again?';
            const errorMsg = await saveMessage('assistant', errContent, convId!);
            if (errorMsg) {
                setMessages(prev => {
                    if (prev.some(m => m.id === errorMsg.id)) return prev;
                    return [errorMsg, ...prev];
                });
            }
        } finally {
            setSending(false);
            if (newlyCreatedConvId) setCurrentConversationId(newlyCreatedConvId);
        }
    };

    const sendMessage = useCallback(async () => {
        if (!inputText.trim() || sending || !context) return;

        const userMessage = inputText.trim();

        // Check Atlas message limit for free users
        const atlasCheck = await canUseAtlas();
        if (!atlasCheck.allowed) {
            setPaywallVisible(true);
            return;
        }

        if (atlasCheck.limit !== Infinity) {
            const remaining = atlasCheck.limit - atlasCheck.used;

            // Last message — show confirmation modal before sending
            if (remaining === 1 && !bypassLastMsgCheck.current) {
                pendingLastMessage.current = userMessage;
                setLastMessageConfirmVisible(true);
                return;
            }
            bypassLastMsgCheck.current = false;

            // Near-limit warning banner
            if (remaining === 2) {
                setAtlasUsageWarning(
                    `⚠️ After this message you have 1 Atlas message left this month. Resets ${getNextResetLabel()}.`
                );
            } else if (remaining > 2) {
                setAtlasUsageWarning(null);
            }
        }

        await executeSend(userMessage);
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

                {/* Inline planner action card */}
                {item.plannerIntent && !item.plannerDismissed && (
                    <View style={styles.plannerCard}>
                        <Pressable
                            style={styles.plannerDismiss}
                            onPress={() => setMessages(prev =>
                                prev.map(m => m.id === item.id ? { ...m, plannerDismissed: true } : m)
                            )}
                            hitSlop={8}
                        >
                            <X size={14} color="#6B7280" />
                        </Pressable>
                        <View style={styles.plannerCardInner}>
                            {item.plannerIntent === 'pot'
                                ? <Text style={{ fontSize: 22 }}>🏦</Text>
                                : <Target size={22} color="#3B82F6" />
                            }
                            <View style={{ flex: 1, marginLeft: 10 }}>
                                <Text style={styles.plannerCardTitle}>
                                    {item.plannerIntent === 'pot' ? 'Create a Pot' : 'Set a Goal'}
                                </Text>
                                <Text style={styles.plannerCardSub}>Tap to set it up in seconds</Text>
                            </View>
                        </View>
                        <Pressable
                            style={styles.plannerCardBtn}
                            onPress={async () => {
                                if (!user) return;
                                if (item.plannerIntent === 'pot') {
                                    const allowed = await canCreatePot(user.id);
                                    if (!allowed) { setPlannerPaywallVisible(true); return; }
                                    potSheetRef.current?.expand();
                                } else {
                                    const allowed = await canCreateGoal(user.id);
                                    if (!allowed) { setPlannerPaywallVisible(true); return; }
                                    bottomSheetRef.current?.expand();
                                }
                            }}
                        >
                            <Text style={styles.plannerCardBtnText}>
                                {item.plannerIntent === 'pot' ? 'Create Pot' : 'Set Goal'}
                            </Text>
                        </Pressable>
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
                <View style={styles.headerTitlePill}>
                    <Text style={styles.headerTitle}>ATLAS</Text>
                </View>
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

            {/* Hard-block banner when limit is reached (only for free users) */}
            {atlasRemaining === 0 && !isPro && (
                <Pressable style={styles.usageBlockedBanner} onPress={() => setPaywallVisible(true)}>
                    <Text style={styles.usageBlockedText}>
                        You've used all 5 free messages this month. Resets {getNextResetLabel()}.{' '}
                        <Text style={{ color: '#10B981', fontFamily: 'Inter_600SemiBold' }}>Upgrade to Pro →</Text>
                    </Text>
                </Pressable>
            )}

            {/* Near-limit warning banner */}
            {atlasUsageWarning && atlasRemaining > 0 && (
                <Pressable style={styles.usageWarningBanner} onPress={() => setPaywallVisible(true)}>
                    <Text style={styles.usageWarningText}>{atlasUsageWarning}</Text>
                </Pressable>
            )}

            {/* Input */}
            <View style={styles.inputContainer}>
                <TextInput
                    style={[styles.input, (atlasRemaining === 0 && !isPro) && styles.inputLocked]}
                    placeholder={atlasRemaining === 0 && !isPro ? "Upgrade to Pro to keep chatting →" : "Ask Stash AI..."}
                    placeholderTextColor={atlasRemaining === 0 && !isPro ? "#EF4444" : "#666666"}
                    value={inputText}
                    onChangeText={setInputText}
                    multiline
                    maxLength={500}
                    editable={!sending && (isPro || atlasRemaining > 0)}
                    inputAccessoryViewID={INPUT_ACCESSORY_ID}
                    accessible={true}
                    accessibilityLabel="Type a message to Atlas"
                    onFocus={async () => {
                        const check = await canUseAtlas();
                        if (!check.allowed) {
                            Keyboard.dismiss();
                            setPaywallVisible(true);
                        }
                    }}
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

            <PotBottomSheet
                ref={potSheetRef}
                onPotAdded={() => {}}
                currencySymbol={context?.currencySymbol}
            />

            {/* Pro Paywall */}
            <ProPaywallModal
                visible={paywallVisible}
                onClose={() => setPaywallVisible(false)}
                onSubscribe={() => {
                    // User just subscribed — immediately unlock Atlas
                    setIsPro(true);
                    setAtlasRemaining(Infinity);
                    setAtlasUsageWarning(null);
                }}
            />

            {/* Planner feature paywall */}
            <ProPaywallModal
                visible={plannerPaywallVisible}
                onClose={() => setPlannerPaywallVisible(false)}
            />

            {/* Atlas Intro — shown once on first visit for free users */}
            <Modal visible={atlasIntroVisible} transparent animationType="fade">
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalEmoji}>🤖</Text>
                        <Text style={styles.modalTitle}>Meet Atlas</Text>
                        <Text style={styles.modalBody}>
                            As a free user you're only entitled to <Text style={styles.modalHighlight}>{FREE_ATLAS_LIMIT} Atlas messages per month</Text>.
                            {'\n\n'}These reset on the 1st of each month. Make them count — Atlas can help you budget, plan, and understand your finances.
                        </Text>
                        <Text style={styles.modalSubtext}>
                            {atlasRemaining < FREE_ATLAS_LIMIT
                                ? `You have ${atlasRemaining} message${atlasRemaining === 1 ? '' : 's'} remaining. Resets ${getNextResetLabel()}.`
                                : `You have all ${FREE_ATLAS_LIMIT} messages ready to use. Resets ${getNextResetLabel()}.`}
                        </Text>
                        <TouchableOpacity style={styles.modalPrimaryBtn} onPress={dismissIntro}>
                            <Text style={styles.modalPrimaryBtnText}>Got it</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.modalSecondaryBtn} onPress={() => {
                            dismissIntro();
                            setPaywallVisible(true);
                        }}>
                            <Text style={styles.modalSecondaryBtnText}>Upgrade to Pro for unlimited</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Last message confirmation */}
            <Modal visible={lastMessageConfirmVisible} transparent animationType="fade">
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalEmoji}>⚠️</Text>
                        <Text style={styles.modalTitle}>Last Free Message</Text>
                        <Text style={styles.modalBody}>
                            This is your <Text style={styles.modalHighlight}>last free Atlas message</Text> for this month.{'\n\n'}After this, you'll need Pro for unlimited access.
                        </Text>
                        <TouchableOpacity
                            style={styles.modalPrimaryBtn}
                            onPress={() => {
                                setLastMessageConfirmVisible(false);
                                setPaywallVisible(true);
                            }}
                        >
                            <Text style={styles.modalPrimaryBtnText}>Upgrade to Pro</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.modalSecondaryBtn}
                            onPress={() => {
                                setLastMessageConfirmVisible(false);
                                bypassLastMsgCheck.current = true;
                                executeSend(pendingLastMessage.current);
                            }}
                        >
                            <Text style={styles.modalSecondaryBtnText}>Send anyway</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </KeyboardAvoidingView>
    );
}



const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    usageWarningBanner: {
        backgroundColor: 'rgba(251, 191, 36, 0.12)',
        borderTopWidth: 1,
        borderTopColor: 'rgba(251, 191, 36, 0.25)',
        paddingHorizontal: 16,
        paddingVertical: 10,
    },
    usageWarningText: {
        fontSize: 13,
        color: '#FBBF24',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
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
    headerTitlePill: {
        backgroundColor: 'rgba(16,185,129,0.12)',
        borderRadius: 20,
        paddingHorizontal: 16,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.25)',
    },
    headerTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: '#10B981',
        fontFamily: 'Inter_700Bold',
        letterSpacing: 1.5,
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

    usageBlockedBanner: {
        backgroundColor: 'rgba(239, 68, 68, 0.10)',
        borderTopWidth: 1,
        borderTopColor: 'rgba(239, 68, 68, 0.25)',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    usageBlockedText: {
        fontSize: 13,
        color: '#F87171',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 18,
    },
    inputLocked: {
        backgroundColor: 'rgba(239, 68, 68, 0.05)',
        borderWidth: 1,
        borderColor: 'rgba(239, 68, 68, 0.20)',
        color: '#EF4444',
    },
    plannerCard: {
        backgroundColor: '#1F2937',
        borderRadius: 12,
        padding: 12,
        marginTop: 6,
        marginLeft: 0,
        borderWidth: 1,
        borderColor: '#374151',
        maxWidth: '85%',
        position: 'relative',
    },
    plannerDismiss: {
        position: 'absolute',
        top: 8,
        right: 8,
        padding: 4,
        zIndex: 1,
    },
    plannerCardInner: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 10,
        marginRight: 20,
    },
    plannerCardTitle: {
        fontSize: 14,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    plannerCardSub: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    plannerCardBtn: {
        backgroundColor: 'rgba(16,185,129,0.15)',
        borderRadius: 8,
        paddingVertical: 8,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.3)',
    },
    plannerCardBtnText: {
        color: '#10B981',
        fontSize: 13,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },

    // Atlas intro / last-message modals
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.75)',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    modalCard: {
        backgroundColor: '#1F2937',
        borderRadius: 20,
        padding: 28,
        width: '100%',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#374151',
    },
    modalEmoji: {
        fontSize: 44,
        marginBottom: 12,
    },
    modalTitle: {
        fontSize: 20,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        marginBottom: 12,
        textAlign: 'center',
    },
    modalBody: {
        fontSize: 15,
        color: '#D1D5DB',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 8,
    },
    modalHighlight: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    modalSubtext: {
        fontSize: 13,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        marginBottom: 24,
    },
    modalPrimaryBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        width: '100%',
        alignItems: 'center',
        marginBottom: 10,
    },
    modalPrimaryBtnText: {
        color: '#000000',
        fontSize: 15,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    modalSecondaryBtn: {
        paddingVertical: 10,
        width: '100%',
        alignItems: 'center',
    },
    modalSecondaryBtnText: {
        color: '#6B7280',
        fontSize: 14,
        fontFamily: 'Inter_400Regular',
    },
});

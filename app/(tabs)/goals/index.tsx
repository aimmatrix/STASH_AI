import AsyncStorage from '@react-native-async-storage/async-storage';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useFocusEffect } from '@react-navigation/native';
import { PENDING_INVITE_KEY } from '../../join-goal/[code]';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Minus, Plus, Share2, Star, Trash2, Zap } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SUPPORTED_CURRENCIES, type CurrencyCode } from '../../../constants/Currencies';
import { supabase } from '../../../lib/supabase';
import {
    ActivityIndicator,
    Alert,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
// NOTE (bug-244): no nested GestureHandlerRootView — see app/(tabs)/index.tsx.
import { AddSavingsBottomSheet, AddSavingsBottomSheetRef } from '../../../components/AddSavingsBottomSheet';
import { GoalProgressCard } from '../../../components/GoalProgressCard';
import { JoinGoalSheet, JoinGoalSheetRef } from '../../../components/JoinGoalSheet';
import { ProPaywallModal } from '../../../components/ProPaywallModal';
import GoalsListSkeleton from '../../../components/skeletons/GoalsListSkeleton';
import { Goal, useGoals } from '../../../hooks/useGoals';
import { getManualWalletBalance } from '../../../lib/wallet';
import { confirmAction } from '../../../lib/webConfirm';
import { canCreateGoal, FREE_LIMITS, getSubscriptionStatus } from '../../../lib/subscription';
import { useAuth } from '../../../context/AuthContext';
import { FeatureNudgeCard } from '../../../components/FeatureNudgeCard';
import { useFeatureNudge } from '../../../hooks/useFeatureNudge';
import { NUDGE_KEYS } from '../../../lib/featureNudges';

export default function GoalsScreen() {
    const { goals, loading, refreshing, currencySymbol, currencyCode, refetch, addSavings, deleteGoal, setTopGoal, subGoalCounts } = useGoals();
    const { user } = useAuth();
    const addSavingsRef = useRef<AddSavingsBottomSheetRef>(null);
    const joinGoalSheetRef = useRef<JoinGoalSheetRef>(null);
    const router = useRouter();
    const { openInvites: openInvitesParam } = useLocalSearchParams<{ openInvites?: string }>();
    const [walletBalance, setWalletBalance] = useState<number | undefined>(undefined);
    const [paywallVisible, setPaywallVisible] = useState(false);
    const [firstName, setFirstName] = useState<string>('');

    useEffect(() => {
        if (!user?.id) return;
        supabase
            .from('profiles')
            .select('full_name')
            .eq('id', user.id)
            .single()
            .then(({ data }) => {
                const name = (data?.full_name ?? '').trim().split(/\s+/)[0];
                setFirstName(name);
            });
    }, [user?.id]);

    // Refresh data and handle pending invite codes when screen comes into focus
    useFocusEffect(
        useCallback(() => {
            refetch();
            if (user?.id) {
                getManualWalletBalance(user.id).then(setWalletBalance);
            }

            // Pick up any pending invite code stored by the deep link handler
            // (set when a stashai://join-goal/CODE link was opened before login)
            AsyncStorage.getItem(PENDING_INVITE_KEY).then((pendingCode) => {
                if (pendingCode) {
                    AsyncStorage.removeItem(PENDING_INVITE_KEY);
                    // Pre-fill and open the JoinGoalSheet with the code
                    joinGoalSheetRef.current?.open(pendingCode);
                }
            });

            // Open the Join Goal sheet automatically when navigated here from the
            // InvitesBanner (route param `openInvites=1`). The sheet has a
            // "Your invites" section at the top so the user can accept right
            // away without typing a code. Small delay so the bottom-sheet
            // ref's expand() method is attached by the time we call it
            // (focus fires slightly before the BottomSheet's internal animated
            // values finish initializing on mount).
            if (openInvitesParam) {
                // Poll for the JoinGoalSheet's imperative-handle ref. On RN-Web
                // the useFocusEffect callback fires before child component refs
                // attach, so a single fixed setTimeout misses the window.
                // Retry every 100 ms (up to 3 s) until ref.current.open exists.
                let attempts = 0;
                const interval = setInterval(() => {
                    attempts += 1;
                    const ref = joinGoalSheetRef.current;
                    if (ref && typeof ref.open === 'function') {
                        clearInterval(interval);
                        ref.open();
                        router.setParams({ openInvites: undefined } as never);
                    } else if (attempts >= 30) {
                        clearInterval(interval);
                        // Give up — leave the param so a manual tab-switch can retry.
                    }
                }, 100);
                return () => clearInterval(interval);
            }
        }, [refetch, user?.id, openInvitesParam, router])
    );

    const handleGoalPress = (goal: Goal) => {
        if (goal.is_shared) {
            router.push({ pathname: '/(tabs)/goals/[id]', params: { id: goal.id } });
        } else {
            addSavingsRef.current?.open(goal);
        }
    };

    const handleSavingsAdded = async (goalId: string, amount: number): Promise<boolean> => {
        return await addSavings(goalId, amount);
    };

    const handleCreateGoal = async () => {
        if (!user?.id) return;
        const allowed = await canCreateGoal(user.id);
        if (!allowed) {
            Alert.alert(
                'Goal Limit Reached',
                `Free users can create up to ${FREE_LIMITS.goals} goals. Upgrade to Pro for unlimited goals.`,
                [
                    { text: 'Not Now', style: 'cancel' },
                    { text: 'Upgrade to Pro', onPress: () => setPaywallVisible(true) },
                ]
            );
            return;
        }
        router.push('/goals/new');
    };

    const handleFabPress = () => {
        handleCreateGoal();
    };

    const handleDeleteGoal = (goal: Goal) => {
        confirmAction(
            'Delete Goal',
            `Are you sure you want to delete "${goal.name}"? This cannot be undone.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        await deleteGoal(goal.id);
                    },
                },
            ]
        );
    };

    const handleSetTopGoal = async (goal: Goal) => {
        await setTopGoal(goal.id);
    };

    const handleConvertToShared = (goal: Goal) => {
        Alert.alert(
            'Turn this into a shared goal?',
            `"${goal.name}" will become a group goal. You'll get an invite code to share with friends or family so they can contribute too. Your current balance carries over, but the contribution history starts fresh.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Make It Shared',
                    onPress: async () => {
                        const { isPro } = await getSubscriptionStatus().catch(() => ({ isPro: false }));
                        if (!isPro) {
                            setPaywallVisible(true);
                            return;
                        }

                        const { error } = await supabase
                            .from('goals')
                            .update({ is_shared: true })
                            .eq('id', goal.id)
                            .eq('user_id', user!.id);

                        if (error) {
                            Alert.alert('Could not convert', error.message || 'Please try again.');
                            return;
                        }

                        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                        await refetch();
                        router.push({ pathname: '/(tabs)/goals/[id]', params: { id: goal.id } });
                    },
                },
            ]
        );
    };

    const soloGoals = goals.filter((g) => !g.is_shared);
    const sharedGoals = goals.filter((g) => g.is_shared);
    const shareNudge = useFeatureNudge(NUDGE_KEYS.shareGoalsWithFriends, {
        enabled: !loading && soloGoals.length > 0 && sharedGoals.length === 0,
        surface: 'goals_tab',
    });

    const [quickAddLoading, setQuickAddLoading] = useState<string | null>(null); // `${goalId}-${amount}`

    const handleQuickAdd = async (goal: Goal, amount: number) => {
        const key = `${goal.id}-${amount}`;
        setQuickAddLoading(key);
        const success = await addSavings(goal.id, amount);
        if (success) {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }
        setQuickAddLoading(null);
    };

    if (loading) {
        return <GoalsListSkeleton />;
    }

    return (
        <BottomSheetModalProvider>
            <View style={styles.container}>
                    <ScrollView
                        style={styles.scrollView}
                        contentContainerStyle={styles.content}
                        refreshControl={
                            <RefreshControl
                                refreshing={refreshing}
                                onRefresh={refetch}
                                tintColor="#10B981"
                                colors={['#10B981']}
                            />
                        }
                    >
                        {/* Header */}
                        <View style={styles.header}>
                            <View style={styles.headerTop}>
                                <Text
                                    style={styles.title}
                                    numberOfLines={1}
                                    adjustsFontSizeToFit
                                    minimumFontScale={0.75}
                                >
                                    {firstName ? `${firstName}'s Goals` : 'Your Goals'}
                                </Text>
                                <Pressable
                                    onPress={() => joinGoalSheetRef.current?.open()}
                                    style={styles.joinLink}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel="Join a shared goal"
                                >
                                    <Text style={styles.joinLinkText}>Join a Goal</Text>
                                </Pressable>
                            </View>
                            <Text style={styles.subtitle}>Tap a goal to add savings</Text>
                        </View>

                        {/* Save-with-friends nudge — shown once per user when they have a
                            solo goal but no shared goals yet. */}
                        {shareNudge.visible && (
                            <FeatureNudgeCard
                                emoji="👯"
                                title="Saving with friends?"
                                body="Turn any goal into a shared goal — they get an invite code and can chip in too."
                                ctaLabel="Try it"
                                onPressCta={() => {
                                    shareNudge.markActed();
                                    const target = soloGoals.find((g) => g.is_top_goal) ?? soloGoals[0];
                                    if (target) handleConvertToShared(target);
                                }}
                                onDismiss={shareNudge.dismiss}
                                variant="card"
                            />
                        )}

                        {/* Goals List */}
                        {goals.length === 0 ? (
                            <View style={styles.emptyState}>
                                <Text style={styles.emptyEmoji}>🎯</Text>
                                <Text style={styles.emptyTitle}>No Goals Yet</Text>
                                <Text style={styles.emptySubtitle}>
                                    Create your first savings goal to get started
                                </Text>
                                <Pressable
                                    style={styles.createButton}
                                    onPress={handleCreateGoal}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel="Create a goal"
                                >
                                    <Text style={styles.createButtonText}>Create a Goal</Text>
                                </Pressable>
                            </View>
                        ) : (
                            <View style={styles.goalsList}>
                                {goals.map((goal) => (
                                    <View key={goal.id} style={styles.goalItem}>
                                        {goal.is_shared && (
                                            <View style={styles.sharedBadge}>
                                                <Text style={styles.sharedBadgeText}>👥 Shared Goal</Text>
                                            </View>
                                        )}
                                        <GoalProgressCard
                                            goal={goal}
                                            currencySymbol={currencySymbol}
                                            currencyCode={currencyCode}
                                            onPress={() => handleGoalPress(goal)}
                                            accessibilityLabel={`${goal.name}. ${goal.is_shared ? 'Tap to view group' : 'Tap to add a custom amount'}`}
                                        />

                                        {/* Sub-goal count indicator (phase 02-14) — small pill shown
                                            beneath the goal card when this top-level goal has any
                                            sub-goals nested under it. Sub-goals themselves are filtered
                                            out of the top-level list inside useGoals. */}
                                        {(subGoalCounts?.[goal.id] ?? 0) > 0 ? (
                                            <View style={styles.subGoalBadge}>
                                                <Text style={styles.subGoalBadgeText}>
                                                    {subGoalCounts[goal.id]} sub-goal{subGoalCounts[goal.id] === 1 ? '' : 's'}
                                                </Text>
                                            </View>
                                        ) : null}

                                        {/* FIX (BUG-26-10): Quick Add row is shown for BOTH shared and
                                            personal goals. addSavings resolves to the correct RPC under
                                            the hood. The "Custom" button routes shared-goal users to the
                                            detail screen where they can leave a note alongside the amount. */}
                                        <View style={styles.quickAddRow}>
                                            <Zap color="#10B981" size={14} />
                                            <Text style={styles.quickAddLabel}>Quick Add:</Text>
                                            {[10, 25, 50].map((amount) => {
                                                const key = `${goal.id}-${amount}`;
                                                // Display the GOAL's currency symbol — for owned goals this is the user's
                                                // currency, for shared goals others created it may differ. The amount is
                                                // applied as-is to the goal total (in goal currency).
                                                const goalSymbol = SUPPORTED_CURRENCIES[(goal.currency_code as CurrencyCode)]?.symbol ?? currencySymbol;
                                                return (
                                                    <Pressable
                                                        key={amount}
                                                        style={[styles.quickAddBtn, quickAddLoading === key && styles.quickAddBtnLoading]}
                                                        onPress={() => handleQuickAdd(goal, amount)}
                                                        disabled={quickAddLoading !== null}
                                                        accessible={true}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={`Quick add ${goalSymbol}${amount} to ${goal.name}`}
                                                    >
                                                        {quickAddLoading === key ? (
                                                            <ActivityIndicator size="small" color="#000" />
                                                        ) : (
                                                            <Text style={styles.quickAddBtnText}>+{goalSymbol}{amount}</Text>
                                                        )}
                                                    </Pressable>
                                                );
                                            })}
                                            <Pressable
                                                style={styles.customAddBtn}
                                                onPress={() => {
                                                    if (goal.is_shared) {
                                                        router.push({ pathname: '/(tabs)/goals/[id]', params: { id: goal.id } });
                                                    } else {
                                                        addSavingsRef.current?.open(goal);
                                                    }
                                                }}
                                                accessible={true}
                                                accessibilityRole="button"
                                                accessibilityLabel={`Add custom amount to ${goal.name}`}
                                            >
                                                <Text style={styles.customAddBtnText}>Custom</Text>
                                            </Pressable>
                                        </View>

                                        {/* Goal actions — only for goal owner */}
                                        {goal.user_id === user?.id && <View style={styles.goalActions}>
                                            <Pressable
                                                style={[styles.actionBtn, goal.is_top_goal && styles.actionBtnActive]}
                                                onPress={() => handleSetTopGoal(goal)}
                                                accessible={true}
                                                accessibilityRole="button"
                                                accessibilityLabel={goal.is_top_goal ? `${goal.name} is your top goal` : `Set ${goal.name} as top goal`}
                                            >
                                                <Star
                                                    color={goal.is_top_goal ? '#000' : '#10B981'}
                                                    size={16}
                                                    fill={goal.is_top_goal ? '#000' : 'transparent'}
                                                />
                                                <Text style={[styles.actionBtnText, goal.is_top_goal && styles.actionBtnTextActive]}>
                                                    {goal.is_top_goal ? 'Top Goal' : 'Set as Top'}
                                                </Text>
                                            </Pressable>
                                            {!goal.is_shared && (
                                                <Pressable
                                                    style={styles.actionBtn}
                                                    onPress={() => handleConvertToShared(goal)}
                                                    accessible={true}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`Convert ${goal.name} to a shared goal`}
                                                >
                                                    <Share2 color="#10B981" size={16} />
                                                    <Text style={styles.actionBtnText}>Make Shared</Text>
                                                </Pressable>
                                            )}
                                            {(goal.current_amount ?? 0) > 0 && (
                                                <Pressable
                                                    style={styles.actionBtn}
                                                    onPress={() => router.push({ pathname: '/(tabs)/goals/[id]', params: { id: goal.id, withdraw: '1' } })}
                                                    accessible={true}
                                                    accessibilityRole="button"
                                                    accessibilityLabel={`Withdraw from ${goal.name}`}
                                                >
                                                    <Minus color="#10B981" size={16} />
                                                    <Text style={styles.actionBtnText}>Withdraw</Text>
                                                </Pressable>
                                            )}
                                            <Pressable
                                                style={styles.deleteBtn}
                                                onPress={() => handleDeleteGoal(goal)}
                                                accessible={true}
                                                accessibilityRole="button"
                                                accessibilityLabel={`Delete ${goal.name}`}
                                            >
                                                <Trash2 color="#EF4444" size={16} />
                                                <Text style={styles.deleteBtnText}>Delete</Text>
                                            </Pressable>
                                        </View>}
                                    </View>
                                ))}
                            </View>
                        )}
                    </ScrollView>

                    {/* FAB to add/join goal */}
                    <Pressable
                        style={styles.fab}
                        onPress={handleFabPress}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Create or join a goal"
                    >
                        <Plus color="#000000" size={28} strokeWidth={2.5} />
                    </Pressable>

                    {/* Add Savings Bottom Sheet */}
                    <AddSavingsBottomSheet
                        ref={addSavingsRef}
                        currencySymbol={currencySymbol}
                        currencyCode={currencyCode}
                        onSavingsAdded={handleSavingsAdded}
                        walletBalance={walletBalance}
                    />

                    {/* Join Shared Goal Sheet */}
                    <JoinGoalSheet
                        ref={joinGoalSheetRef}
                        onJoined={refetch}
                        onUpgradeNeeded={() => setPaywallVisible(true)}
                    />
            </View>
            <ProPaywallModal visible={paywallVisible} onClose={() => setPaywallVisible(false)} />
        </BottomSheetModalProvider>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    scrollView: {
        flex: 1,
    },
    loadingContainer: {
        flex: 1,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
    },
    content: {
        padding: 20,
        paddingBottom: 100,
    },
    header: {
        marginBottom: 24,
    },
    headerTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    joinLink: {
        paddingVertical: 6,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#10B981',
    },
    joinLinkText: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    title: {
        fontSize: 28,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        fontSize: 16,
        color: '#666666',
        marginTop: 4,
        fontFamily: 'Inter_400Regular',
    },
    goalsList: {
        gap: 16,
    },
    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
    },
    emptyEmoji: {
        fontSize: 64,
        marginBottom: 16,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: '#FFFFFF',
        marginBottom: 8,
        fontFamily: 'Inter_600SemiBold',
    },
    emptySubtitle: {
        fontSize: 16,
        color: '#666666',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        marginBottom: 24,
    },
    createButton: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 14,
        paddingHorizontal: 32,
    },
    createButtonText: {
        color: '#000000',
        fontSize: 16,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
    fab: {
        position: 'absolute',
        bottom: 30,
        right: 20,
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 8,
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
    },
    goalItem: {
        gap: 8,
    },
    quickAddRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
        paddingHorizontal: 4,
        paddingVertical: 4,
    },
    quickAddLabel: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
        marginRight: 2,
    },
    quickAddBtn: {
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        backgroundColor: '#10B981',
        minWidth: 44,
        alignItems: 'center',
    },
    quickAddBtnLoading: {
        opacity: 0.6,
    },
    quickAddBtnText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#000',
        fontFamily: 'Inter_700Bold',
    },
    customAddBtn: {
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: 'transparent',
        alignItems: 'center',
    },
    customAddBtnText: {
        fontSize: 12,
        fontWeight: '500',
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    goalActions: {
        flexDirection: 'row',
        gap: 8,
    },
    actionBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#10B981',
        backgroundColor: 'transparent',
    },
    actionBtnActive: {
        backgroundColor: '#10B981',
        borderColor: '#10B981',
    },
    actionBtnText: {
        fontSize: 13,
        fontWeight: '500',
        color: '#10B981',
        fontFamily: 'Inter_500Medium',
    },
    actionBtnTextActive: {
        color: '#000000',
    },
    deleteBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingVertical: 10,
        paddingHorizontal: 16,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#EF4444',
        backgroundColor: 'transparent',
    },
    deleteBtnText: {
        fontSize: 13,
        fontWeight: '500',
        color: '#EF4444',
        fontFamily: 'Inter_500Medium',
    },
    sharedBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#10B98115',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 5,
        alignSelf: 'flex-start',
        borderWidth: 1,
        borderColor: '#10B98130',
    },
    sharedBadgeText: {
        fontSize: 12,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    subGoalBadge: {
        alignSelf: 'flex-start',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
        backgroundColor: 'rgba(16, 185, 129, 0.15)',
        marginTop: 4,
    },
    subGoalBadgeText: {
        color: '#10B981',
        fontSize: 11,
        fontWeight: '600',
        fontFamily: 'Inter_600SemiBold',
    },
});

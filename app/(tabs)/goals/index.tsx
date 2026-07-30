import AsyncStorage from '@react-native-async-storage/async-storage';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useFocusEffect } from '@react-navigation/native';
import { PENDING_INVITE_KEY } from '../../join-goal/[code]';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../../lib/supabase';
import { Alert, FlatList, InteractionManager, RefreshControl, StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/Text';
// NOTE (bug-244): no nested GestureHandlerRootView — see app/(tabs)/index.tsx.
import { AddSavingsBottomSheet, AddSavingsBottomSheetRef } from '../../../components/AddSavingsBottomSheet';
import { GoalReachedCelebration } from '../../../components/animations/GoalReachedCelebration';
import { GoalProgressCard } from '../../../components/GoalProgressCard';
import { JoinGoalSheet, JoinGoalSheetRef } from '../../../components/JoinGoalSheet';
import { ProPaywallModal } from '../../../components/ProPaywallModal';
import GoalsListSkeleton from '../../../components/skeletons/GoalsListSkeleton';
import { Goal, useGoals } from '../../../hooks/useGoals';
import { GoalPaceRiskCard } from '../../../components/GoalPaceRiskCard';
import { EventRecapCard } from '../../../components/EventRecapCard';
import { compareGoalsByPriority } from '../../../lib/goalPriority';
import { getManualWalletBalance } from '../../../lib/wallet';
import { canCreateGoal, FREE_LIMITS, getSubscriptionStatus } from '../../../lib/subscription';
import { useAuth } from '../../../context/AuthContext';
import { useTranslation } from '../../../context/LanguageContext';
import { translateUiString } from '../../../lib/i18n/translationStore';
import { FeatureNudgeCard } from '../../../components/FeatureNudgeCard';
import { useFeatureNudge } from '../../../hooks/useFeatureNudge';
import { NUDGE_KEYS } from '../../../lib/featureNudges';

type GoalRowProps = {
    goal: Goal;
    currencySymbol: string;
    currencyCode: string;
    subGoalCount: number;
    isOwner: boolean;
    /** Which quick-add amount is currently loading for THIS goal (null if none). */
    loadingAmount: number | null;
    /** True while any quick-add (on any goal) is in flight — disables the buttons. */
    anyLoading: boolean;
    onPress: (goal: Goal) => void;
    onQuickAdd: (goal: Goal, amount: number) => void;
    onCustomAdd: (goal: Goal) => void;
    onSetTopGoal: (goal: Goal) => void;
    onConvertToShared: (goal: Goal) => void;
    onWithdraw: (goal: Goal) => void;
    onStartNewGoal: () => void;
};

// Memoized goal card. Extracted so the goals FlatList virtualizes off-screen
// cards and only re-renders the row whose data changed — previously this was a
// .map() inside a ScrollView, so every card mounted up-front and all of them
// re-rendered on each quickAddLoading / refetch tick.
//
// Everything the card shows now lives inside GoalProgressCard (design doc
// "Goals Screen"); this row only binds handlers to the goal it owns.
const GoalRow = memo(function GoalRow({
    goal,
    currencySymbol,
    currencyCode,
    subGoalCount,
    isOwner,
    loadingAmount,
    anyLoading,
    onPress,
    onQuickAdd,
    onCustomAdd,
    onSetTopGoal,
    onConvertToShared,
    onWithdraw,
    onStartNewGoal,
}: GoalRowProps) {
    return (
        <GoalProgressCard
            goal={goal}
            currencySymbol={currencySymbol}
            currencyCode={currencyCode}
            subGoalCount={subGoalCount}
            isOwner={isOwner}
            loadingAmount={loadingAmount}
            anyLoading={anyLoading}
            onPress={() => onPress(goal)}
            onQuickAdd={(amount) => onQuickAdd(goal, amount)}
            onCustomAdd={() => onCustomAdd(goal)}
            onSetTopGoal={() => onSetTopGoal(goal)}
            onConvertToShared={() => onConvertToShared(goal)}
            onWithdraw={() => onWithdraw(goal)}
            onStartNewGoal={onStartNewGoal}
            accessibilityLabel={`${goal.name}. ${goal.is_shared ? translateUiString('Tap to view group') : translateUiString('Tap to view goal details')}`}
        />
    );
});

const GoalSeparator = () => <View style={{ height: 14 }} />;

/**
 * How long the goals list stays "fresh enough" to skip the on-focus refetch.
 * Realtime subscriptions and GOALS_CHANGED_EVENT still push updates inside this
 * window; pull-to-refresh always forces a fetch.
 */
const GOALS_FRESHNESS_MS = 60_000;

export default function GoalsScreen() {
    const { goals, loading, refreshing, currencySymbol, currencyCode, refetch, addSavings, setTopGoal, subGoalCounts } = useGoals();
    const { user } = useAuth();
    const { t } = useTranslation();
    const addSavingsRef = useRef<AddSavingsBottomSheetRef>(null);
    const joinGoalSheetRef = useRef<JoinGoalSheetRef>(null);
    /** When the goals list was last refreshed from focus — see the gate below. */
    const lastGoalsRefreshRef = useRef(0);
    const router = useRouter();
    const { openInvites: openInvitesParam } = useLocalSearchParams<{ openInvites?: string }>();
    const [walletBalance, setWalletBalance] = useState<number | undefined>(undefined);
    const [paywallVisible, setPaywallVisible] = useState(false);
    // Name of the goal that JUST hit its target via a quick-add chip → drives the
    // B6 celebration overlay (the bottom-sheet path shows its own; the detail
    // screen shows its own — this covers the one-tap chip on the goal card).
    const [goalReachedName, setGoalReachedName] = useState<string | null>(null);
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
            // Refetching on EVERY focus meant three serialized Supabase round
            // trips plus a wallet-balance query each time the user tapped this
            // tab. useGoals already has a realtime backstop (postgres_changes on
            // `goals` / `goal_contributors`) and a GOALS_CHANGED_EVENT listener,
            // and every mutation refetches explicitly — so a short freshness
            // window here costs no correctness and makes repeat taps instant.
            if (Date.now() - lastGoalsRefreshRef.current > GOALS_FRESHNESS_MS) {
                lastGoalsRefreshRef.current = Date.now();
                // Run after the tab transition so the fetch never competes with
                // the animation on the JS thread.
                InteractionManager.runAfterInteractions(() => {
                    refetch();
                    if (user?.id) {
                        getManualWalletBalance(user.id).then(setWalletBalance).catch((e) => {
                            console.error('[goals] Failed to load wallet balance:', e);
                        });
                    }
                });
            }

            // Pick up any pending invite code stored by the deep link handler
            // (set when a stashai://join-goal/CODE link was opened before login)
            AsyncStorage.getItem(PENDING_INVITE_KEY).then((pendingCode) => {
                if (pendingCode) {
                    AsyncStorage.removeItem(PENDING_INVITE_KEY).catch(() => {});
                    // Pre-fill and open the JoinGoalSheet with the code
                    joinGoalSheetRef.current?.open(pendingCode);
                }
            }).catch((e) => {
                console.error('[goals] Failed to read pending invite code:', e);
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

    // Tapping a goal card always opens the detail screen — solo goals get the
    // same hub as shared ones (sub-goals, journal, withdraw, history).
    const handleGoalPress = useCallback((goal: Goal) => {
        router.push({ pathname: '/(tabs)/goals/[id]', params: { id: goal.id } });
    }, [router]);

    // The "Custom" quick-add chip keeps the fast path: a bottom sheet right on
    // the list, no navigation.
    const handleCustomAdd = useCallback((goal: Goal) => {
        addSavingsRef.current?.open(goal);
    }, []);

    const handleSavingsAdded = async (goalId: string, amount: number): Promise<boolean> => {
        return await addSavings(goalId, amount);
    };

    const handleCreateGoal = useCallback(async () => {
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
    }, [user?.id, router]);

    /**
     * Add a want. Routes into the SAME create screen in wishlist mode rather
     * than a third form — see the note at the top of goals/new.tsx.
     *
     * A wishlist item occupies a goal row, so it hits the identical free-tier
     * limit. The check is repeated rather than shared because the copy differs:
     * "goal limit" is what the user recognises, whichever door they came in by.
     */
    const handleCreateWant = useCallback(async () => {
        if (!user?.id) return;
        const allowed = await canCreateGoal(user.id);
        if (!allowed) {
            setPaywallVisible(true);
            return;
        }
        router.push('/goals/new?kind=wishlist');
    }, [user?.id, router]);

    const handleSetTopGoal = useCallback(async (goal: Goal) => {
        await setTopGoal(goal.id);
    }, [setTopGoal]);

    // Withdrawing needs the goal's full contribution ledger, which only the
    // detail screen loads — so the completed card's Withdraw button routes
    // there with `withdraw=1` (the detail screen auto-opens its withdraw sheet
    // on that param) rather than duplicating the fetch and money RPCs here.
    const handleWithdraw = useCallback((goal: Goal) => {
        router.push({ pathname: '/(tabs)/goals/[id]', params: { id: goal.id, withdraw: '1' } });
    }, [router]);

    const handleConvertToShared = useCallback((goal: Goal) => {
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
    }, [refetch, router, user]);

    const soloGoals = goals.filter((g) => !g.is_shared);
    const sharedGoals = goals.filter((g) => g.is_shared);

    // ONE list, both kinds — dated goals and open-ended ones interleave by the
    // only thing that can order them against each other.
    //
    // A date is a harder constraint than a priority: a festival on the 8th does
    // not move, whereas a HIGH-priority open-ended goal is a preference the user
    // can act on any week. So dated goals sort FIRST, soonest day leading —
    // that is what "urgent" means once a deadline exists — and everything
    // undated follows on priority (High → Medium → Low), which is the only
    // signal those rows carry.
    //
    // Deliberately NOT a segmented control: splitting the list back into
    // "goals" and "events" would restore exactly the two-things-to-choose-between
    // model this change removes.
    const orderedGoals = useMemo(
        () => [...goals].sort((a, b) => {
            const aDate = a.target_date ? new Date(a.target_date).getTime() : null;
            const bDate = b.target_date ? new Date(b.target_date).getTime() : null;
            const aDated = aDate !== null && Number.isFinite(aDate);
            const bDated = bDate !== null && Number.isFinite(bDate);

            if (aDated !== bDated) return aDated ? -1 : 1;
            // Both dated: soonest first. A day already passed sorts to the very
            // top — it is waiting on the recap card, so it is the most overdue
            // thing on the screen, not the least.
            if (aDated && bDated && aDate !== bDate) return aDate! - bDate!;

            // Same day, or both undated: fall back to priority, then the star.
            // The star deliberately does NOT jump priority bands — priority is
            // the stronger, more recent statement about what matters, and the
            // dashboard's top-goal tile resolves it the same way.
            return compareGoalsByPriority(a.priority, b.priority)
                || Number(!!b.is_top_goal) - Number(!!a.is_top_goal);
        }),
        [goals]
    );

    // Drives the celebratory banner above the list. Uses the same
    // saved >= target rule the completed card variant uses.
    const fundedGoal = useMemo(
        () => orderedGoals.find((g) => g.target_amount > 0 && g.current_amount >= g.target_amount) ?? null,
        [orderedGoals]
    );
    const shareNudge = useFeatureNudge(NUDGE_KEYS.shareGoalsWithFriends, {
        enabled: !loading && soloGoals.length > 0 && sharedGoals.length === 0,
        surface: 'goals_tab',
    });

    const [quickAddLoading, setQuickAddLoading] = useState<string | null>(null); // `${goalId}-${amount}`

    const handleQuickAdd = useCallback(async (goal: Goal, amount: number) => {
        const key = `${goal.id}-${amount}`;
        setQuickAddLoading(key);
        // Capture pre-save state so we can tell if THIS add crosses the target.
        const wasBelowTarget = goal.target_amount > 0 && goal.current_amount < goal.target_amount;
        const success = await addSavings(goal.id, amount);
        if (success) {
            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            if (wasBelowTarget && goal.current_amount + amount >= goal.target_amount) {
                await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                setGoalReachedName(goal.name);
            }
        }
        setQuickAddLoading(null);
    }, [addSavings]);

    const renderGoal = useCallback(({ item: goal }: { item: Goal }) => {
        const loadingAmount = quickAddLoading && quickAddLoading.startsWith(`${goal.id}-`)
            ? Number(quickAddLoading.slice(goal.id.length + 1))
            : null;
        return (
            <GoalRow
                goal={goal}
                currencySymbol={currencySymbol}
                currencyCode={currencyCode}
                subGoalCount={subGoalCounts?.[goal.id] ?? 0}
                isOwner={goal.user_id === user?.id}
                loadingAmount={loadingAmount}
                anyLoading={quickAddLoading !== null}
                onPress={handleGoalPress}
                onQuickAdd={handleQuickAdd}
                onCustomAdd={handleCustomAdd}
                onSetTopGoal={handleSetTopGoal}
                onConvertToShared={handleConvertToShared}
                onWithdraw={handleWithdraw}
                onStartNewGoal={handleCreateGoal}
            />
        );
    }, [currencySymbol, currencyCode, subGoalCounts, user?.id, quickAddLoading, handleGoalPress, handleCustomAdd, handleQuickAdd, handleSetTopGoal, handleConvertToShared, handleWithdraw, handleCreateGoal]);

    if (loading) {
        return <GoalsListSkeleton />;
    }

    return (
        <BottomSheetModalProvider>
            <View style={styles.container}>
                    <FlatList
                        data={orderedGoals}
                        keyExtractor={(g) => g.id}
                        renderItem={renderGoal}
                        style={styles.scrollView}
                        contentContainerStyle={styles.content}
                        ItemSeparatorComponent={GoalSeparator}
                        removeClippedSubviews
                        initialNumToRender={6}
                        maxToRenderPerBatch={6}
                        windowSize={11}
                        refreshControl={
                            <RefreshControl
                                refreshing={refreshing}
                                onRefresh={refetch}
                                tintColor="#10B981"
                                colors={['#10B981']}
                            />
                        }
                        ListHeaderComponent={
                            <>
                                {/* Header */}
                                <View style={styles.header}>
                                    <View style={styles.headerTop}>
                                        <View style={styles.headerTitleBlock}>
                                            <Text
                                                style={styles.title}
                                                numberOfLines={1}
                                                adjustsFontSizeToFit
                                                minimumFontScale={0.75}
                                                translate={false}
                                            >
                                                {firstName ? `${firstName}'s goals` : translateUiString('Your goals')}
                                            </Text>
                                            <Text style={styles.subtitle}>Tap a goal to track or top up</Text>
                                        </View>
                                        <View style={styles.headerActions}>
                                            {/* One create door only. "Event" used
                                                to sit here as a second entry
                                                point; a goal that happens on a
                                                day is now the date toggle inside
                                                the one new-goal form. */}
                                            <Pressable
                                                onPress={() => joinGoalSheetRef.current?.open()}
                                                style={({ pressed }) => [styles.joinLink, pressed && styles.joinLinkPressed]}
                                                accessible={true}
                                                accessibilityRole="button"
                                                accessibilityLabel="Join a shared goal"
                                            >
                                                <Plus color="#34D399" size={15} strokeWidth={2.2} />
                                                <Text style={styles.joinLinkText}>Join</Text>
                                            </Pressable>
                                        </View>
                                    </View>
                                </View>

                                {/* Celebratory banner — a goal has hit its target. */}
                                {fundedGoal && (
                                    <View style={styles.fundedBanner}>
                                        <Text style={styles.fundedEmoji} translate={false}>🎉</Text>
                                        <Text style={styles.fundedText} translate={false}>
                                            {fundedGoal.name} {translateUiString('is fully funded!')}
                                        </Text>
                                    </View>
                                )}

                                {/* An event whose day has passed — recap,
                                    archive, and route whatever is left to the
                                    top-priority goal. Renders nothing when no
                                    event is waiting. */}
                                <EventRecapCard
                                    goals={goals}
                                    currencyCode={currencyCode}
                                    viewerUserId={user?.id}
                                    onArchived={refetch}
                                />

                                {/* "I want a thing" — the wishlist door. Sits
                                    with the goal surfaces because a want IS a
                                    target; it just gets asked a harder question. */}
                                <Pressable
                                    style={styles.wantRow}
                                    onPress={handleCreateWant}
                                    accessibilityRole="button"
                                    accessibilityLabel={t('wishlist_list_entry')}
                                >
                                    <Text style={styles.wantEmoji} translate={false}>🛍️</Text>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.wantTitle}>{t('wishlist_list_entry')}</Text>
                                        <Text style={styles.wantHint}>{t('wishlist_list_entry_desc')}</Text>
                                    </View>
                                    <Plus color="#10B981" size={18} strokeWidth={2.4} />
                                </Pressable>

                                {/* Deadline risk — a HIGH-priority goal that won't
                                    land on time at its current pace. Renders
                                    nothing unless one qualifies AND its priority
                                    nudge cadence allows it. */}
                                <GoalPaceRiskCard goals={goals} currencyCode={currencyCode} />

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
                            </>
                        }
                        ListEmptyComponent={
                            <View style={styles.emptyState}>
                                <View style={styles.emptyOrb}>
                                    <Text style={styles.emptyEmoji} translate={false}>🎯</Text>
                                </View>
                                <Text style={styles.emptyTitle}>No goals yet</Text>
                                <Text style={styles.emptySubtitle}>
                                    Set your first savings goal and watch every top-up move the needle.
                                </Text>
                                <Pressable
                                    style={({ pressed }) => [styles.createButton, pressed && styles.createButtonPressed]}
                                    onPress={handleCreateGoal}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel="Create a goal"
                                >
                                    <Plus color="#04140D" size={18} strokeWidth={2.4} />
                                    <Text style={styles.createButtonText}>Create a goal</Text>
                                </Pressable>
                                <Pressable
                                    style={({ pressed }) => [styles.emptyJoinButton, pressed && styles.emptyJoinButtonPressed]}
                                    onPress={() => joinGoalSheetRef.current?.open()}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel="Join a shared goal"
                                >
                                    <Text style={styles.emptyJoinButtonText}>Join a shared goal</Text>
                                </Pressable>
                            </View>
                        }
                    />

                    {/* FAB to add/join goal */}
                    <Pressable
                        style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
                        onPress={handleCreateGoal}
                        accessible={true}
                        accessibilityRole="button"
                        accessibilityLabel="Create a goal"
                    >
                        <Plus color="#04140D" size={26} strokeWidth={2.6} />
                    </Pressable>

                    {/* Add Savings Bottom Sheet */}
                    <AddSavingsBottomSheet
                        ref={addSavingsRef}
                        currencySymbol={currencySymbol}
                        currencyCode={currencyCode}
                        onSavingsAdded={handleSavingsAdded}
                        walletBalance={walletBalance}
                    />

                    {/* B6 — celebration for a goal completed via a one-tap quick-add chip */}
                    <GoalReachedCelebration
                        visible={!!goalReachedName}
                        goalName={goalReachedName}
                        onDone={() => setGoalReachedName(null)}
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
    // "Want something?" entry row (the wishlist door).
    wantRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#1F2937',
        borderRadius: 14,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: '#10B98130',
        marginBottom: 12,
    },
    wantEmoji: { fontSize: 24 },
    wantTitle: { fontSize: 15, fontFamily: 'Inter-SemiBold', color: '#FFFFFF' },
    wantHint: { fontSize: 12, color: '#9CA3AF', fontFamily: 'Inter_400Regular', marginTop: 2 },
    container: {
        flex: 1,
        backgroundColor: '#0B1219',
    },
    scrollView: {
        flex: 1,
    },
    content: {
        paddingHorizontal: 18,
        paddingTop: 20,
        paddingBottom: 132,
    },
    header: {
        marginBottom: 20,
    },
    headerTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 12,
    },
    headerTitleBlock: {
        flex: 1,
        minWidth: 0,
    },
    title: {
        fontSize: 27,
        letterSpacing: -0.4,
        color: '#F3F8FB',
        fontFamily: 'Inter_800ExtraBold',
    },
    subtitle: {
        fontSize: 13.5,
        color: '#7C8D9A',
        marginTop: 5,
        fontFamily: 'Inter_400Regular',
    },
    headerActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    joinLink: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.4)',
        backgroundColor: 'rgba(16,185,129,0.06)',
    },
    joinLinkPressed: {
        backgroundColor: 'rgba(16,185,129,0.16)',
    },
    joinLinkText: {
        fontSize: 13,
        color: '#34D399',
        fontFamily: 'Inter_600SemiBold',
    },

    fundedBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 14,
        backgroundColor: 'rgba(16,185,129,0.1)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.3)',
        marginBottom: 14,
    },
    fundedEmoji: {
        fontSize: 20,
        lineHeight: 24,
    },
    fundedText: {
        flex: 1,
        fontSize: 13.5,
        color: '#6EE7B7',
        fontFamily: 'Inter_700Bold',
    },

    emptyState: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 22,
        paddingVertical: 60,
    },
    emptyOrb: {
        width: 96,
        height: 96,
        borderRadius: 48,
        backgroundColor: 'rgba(16,185,129,0.08)',
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.25)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyEmoji: {
        fontSize: 42,
        lineHeight: 50,
    },
    emptyTitle: {
        fontSize: 21,
        color: '#F3F8FB',
        marginTop: 22,
        fontFamily: 'Inter_800ExtraBold',
    },
    emptySubtitle: {
        fontSize: 14,
        lineHeight: 21,
        color: '#7C8D9A',
        textAlign: 'center',
        maxWidth: 250,
        marginTop: 8,
        fontFamily: 'Inter_400Regular',
    },
    createButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        width: '100%',
        maxWidth: 240,
        height: 50,
        borderRadius: 14,
        backgroundColor: '#10B981',
        marginTop: 24,
    },
    createButtonPressed: {
        backgroundColor: '#0E9E70',
    },
    createButtonText: {
        color: '#04140D',
        fontSize: 15,
        fontFamily: 'Inter_700Bold',
    },
    emptyJoinButton: {
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        maxWidth: 240,
        height: 46,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.14)',
        backgroundColor: 'transparent',
        marginTop: 10,
    },
    emptyJoinButtonPressed: {
        backgroundColor: 'rgba(255,255,255,0.06)',
    },
    emptyJoinButtonText: {
        color: '#C6D2DC',
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
    },

    fab: {
        position: 'absolute',
        bottom: 30,
        right: 18,
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: '#10B981',
        alignItems: 'center',
        justifyContent: 'center',
        elevation: 8,
        shadowColor: '#10B981',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.5,
        shadowRadius: 14,
    },
    fabPressed: {
        backgroundColor: '#0E9E70',
        transform: [{ scale: 0.93 }],
    },
});

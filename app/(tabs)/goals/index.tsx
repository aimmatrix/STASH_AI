import { goalListTab, reachedGoalsTotal, type GoalListTab } from '../../../lib/goalDeadlines';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useFocusEffect } from '@react-navigation/native';
import { PENDING_INVITE_KEY } from '../../join-goal/[code]';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../../lib/supabase';
import { Alert, DeviceEventEmitter, FlatList, InteractionManager, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/Text';
import { GoalListTabs } from '../../../components/GoalListTabs';
import { GoalNewDateSheet } from '../../../components/GoalNewDateSheet';
import { ReachedGoalRow } from '../../../components/ReachedGoalRow';
// NOTE (bug-244): no nested GestureHandlerRootView — see app/(tabs)/index.tsx.
import { AddSavingsBottomSheet, AddSavingsBottomSheetRef } from '../../../components/AddSavingsBottomSheet';
import { C } from '../../../components/chat/chatTokens';
import { GoalProgressCard } from '../../../components/GoalProgressCard';
import { GoalHeroPane } from '../../../components/GoalHeroPane';
import { JoinGoalSheet, JoinGoalSheetRef } from '../../../components/JoinGoalSheet';
import { ProPaywallModal } from '../../../components/ProPaywallModal';
import GoalsListSkeleton from '../../../components/skeletons/GoalsListSkeleton';
import { Goal, useGoals } from '../../../hooks/useGoals';
import { GoalPaceRiskCard } from '../../../components/GoalPaceRiskCard';
import { EventRecapCard } from '../../../components/EventRecapCard';
import { compareGoalsForDisplay } from '../../../lib/goalPriority';
import { promptConvertToShared } from '../../../lib/goalSharing';
import { getManualWalletBalance } from '../../../lib/wallet';
import { canCreateGoal, FREE_LIMITS } from '../../../lib/subscription';
import { formatMoney, type CurrencyCode } from '../../../constants/Currencies';
import { useAuth } from '../../../context/AuthContext';
import { translateUiString } from '../../../lib/i18n/translationStore';
import { FeatureNudgeCard } from '../../../components/FeatureNudgeCard';
import { useFeatureNudge } from '../../../hooks/useFeatureNudge';
import { HOME_WIDE_MIN_WIDTH, useWideLayout } from '../../../hooks/useWideLayout';
import { NUDGE_KEYS } from '../../../lib/featureNudges';
import { fetchGoalPlans, fetchGoalsRecordedToday } from '../../../lib/goalPlans';
import { GOALS_CHANGED_EVENT } from '../../../lib/goals';
import { resolvePreferredName } from '../../../lib/preferredName';
import type { GoalPlan } from '../../../lib/goalCoach/types';

type GoalRowProps = {
    goal: Goal;
    currencyCode: string;
    isOwner: boolean;
    onPress: (goal: Goal) => void;
    onAdd: (goal: Goal) => void;
    onSetTopGoal: (goal: Goal) => void;
    onNewDate: (goal: Goal) => void;
    plan: GoalPlan | null;
    recordedToday: boolean;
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
    currencyCode,
    isOwner,
    onPress,
    onAdd,
    onSetTopGoal,
    onNewDate,
    plan,
    recordedToday,
}: GoalRowProps) {
    return (
        <GoalProgressCard
            goal={goal}
            plan={plan}
            recordedToday={recordedToday}
            currencyCode={currencyCode}
            isOwner={isOwner}
            onPress={() => onPress(goal)}
            onAdd={() => onAdd(goal)}
            onSetTopGoal={() => onSetTopGoal(goal)}
            onNewDate={() => onNewDate(goal)}
            accessibilityLabel={`${goal.name}. ${goal.is_shared ? translateUiString('Tap to view group') : translateUiString('Tap to view goal details')}`}
        />
    );
});

const GoalSeparator = () => <View style={{ height: 14 }} />;
// Reached rows join into one grouped card: their own hairlines do the separating.
const NoSeparator = () => null;

/**
 * How long the goals list stays "fresh enough" to skip the on-focus refetch.
 * Realtime subscriptions and GOALS_CHANGED_EVENT still push updates inside this
 * window; pull-to-refresh always forces a fetch.
 */
const GOALS_FRESHNESS_MS = 60_000;

export default function GoalsScreen() {
    const { goals, loading, refreshing, loadFailed, currencySymbol, currencyCode, refetch, addSavings, setTopGoal } = useGoals();
    const { user } = useAuth();

    // The viewer's accepted plans, for each card's one-line summary. Keyed on
    // the user id + goal ids so an account switch never shows another user's
    // plans and a refetch with the same goals does not re-read.
    const [goalPlans, setGoalPlans] = useState<Map<string, GoalPlan>>(() => new Map());
    const goalIdsKey = goals.map((g) => g.id).join(',');
    useEffect(() => {
        let cancelled = false;
        setGoalPlans(new Map());
        if (!user?.id || !goalIdsKey) return;
        fetchGoalPlans(user.id, goalIdsKey.split(',')).then((plans) => {
            if (!cancelled && plans) setGoalPlans(plans);
        });
        return () => { cancelled = true; };
    }, [user?.id, goalIdsKey]);
    // Re-read after any goal change (a plan saved on the detail screen emits one).
    useEffect(() => {
        const sub = DeviceEventEmitter.addListener(GOALS_CHANGED_EVENT, () => {
            if (!user?.id || !goalIdsKey) return;
            void fetchGoalPlans(user.id, goalIdsKey.split(',')).then((plans) => { if (plans) setGoalPlans(plans); });
        });
        return () => sub.remove();
    }, [user?.id, goalIdsKey]);
    const plannedGoalIds = useMemo(() => new Set(goalPlans.keys()), [goalPlans]);
    // Goals with a saving recorded today: their plan line moves on to the next date.
    const [recordedToday, setRecordedToday] = useState<ReadonlySet<string>>(() => new Set());
    const plannedIdsKey = Array.from(goalPlans.keys()).sort().join(',');
    useEffect(() => {
        let cancelled = false;
        const read = () => {
            if (!user?.id || !plannedIdsKey) { setRecordedToday(new Set()); return; }
            void fetchGoalsRecordedToday(user.id, plannedIdsKey.split(',')).then((ids) => { if (!cancelled) setRecordedToday(ids); });
        };
        read();
        const sub = DeviceEventEmitter.addListener(GOALS_CHANGED_EVENT, read);
        return () => { cancelled = true; sub.remove(); };
    }, [user?.id, plannedIdsKey]);
    const addSavingsRef = useRef<AddSavingsBottomSheetRef>(null);
    const joinGoalSheetRef = useRef<JoinGoalSheetRef>(null);
    /** When the goals list was last refreshed from focus — see the gate below. */
    const lastGoalsRefreshRef = useRef(0);
    const router = useRouter();
    const { openInvites: openInvitesParam } = useLocalSearchParams<{ openInvites?: string }>();
    const [walletBalance, setWalletBalance] = useState<number | undefined>(undefined);
    const [paywallVisible, setPaywallVisible] = useState(false);
    // What opened the paywall (goal limit vs. converting / joining a shared goal), for the paywall funnel.
    const [paywallTrigger, setPaywallTrigger] = useState('goal_limit');
    const openPaywallFor = (trigger: string) => { setPaywallTrigger(trigger); setPaywallVisible(true); };
    const [firstName, setFirstName] = useState<string>('');

    useEffect(() => {
        // Reset on every account change (including sign-out) so the previous
        // account's name never heads this one, and ignore a response that
        // arrives after the account changed.
        setFirstName('');
        if (!user?.id) return;
        let alive = true;
        supabase
            .from('profiles')
            .select('full_name, nickname')
            .eq('id', user.id)
            .single()
            .then(({ data }) => {
                if (alive) setFirstName(resolvePreferredName(data) ?? '');
            });
        return () => { alive = false; };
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

    // The card's `+` — a bottom sheet right on the list, no navigation. The
    // sheet owns the amounts now (its own £10/£25/£50 row), which is what let
    // the card drop its four-button quick-add rail.
    const handleAdd = useCallback((goal: Goal) => {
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
                `Free users can have up to ${FREE_LIMITS.goals} goals in progress. Reached goals don't count. Upgrade to Pro for unlimited goals.`,
                [
                    { text: 'Not Now', style: 'cancel' },
                    { text: 'Upgrade to Pro', onPress: () => openPaywallFor('goal_limit') },
                ]
            );
            return;
        }
        router.push('/goals/new');
    }, [user?.id, router]);

    const handleSetTopGoal = useCallback(async (goal: Goal) => {
        await setTopGoal(goal.id);
    }, [setTopGoal]);

    // Only the save-with-friends nudge converts from this screen now — the
    // card's permanent "Make shared" footer is gone, and the goal's own screen
    // carries the action. Same confirm + Pro gate either way (lib/goalSharing).
    const handleConvertToShared = useCallback((goal: Goal) => {
        if (!user?.id) return;
        promptConvertToShared({
            goal,
            userId: user.id,
            onUpgradeNeeded: () => openPaywallFor('shared_goal'),
            onConverted: async () => {
                await refetch();
                router.push({ pathname: '/(tabs)/goals/[id]', params: { id: goal.id } });
            },
        });
    }, [refetch, router, user?.id]);

    // Three tabs, one list each (components/GoalListTabs): Active, Date passed
    // (goals whose day went by unfunded: each offers "New date") and Reached.
    // A tab only shows while it has goals, so a list of current goals never
    // sees the switcher.
    const [tab, setTab] = useState<GoalListTab>('active');
    const [newDateGoal, setNewDateGoal] = useState<Goal | null>(null);
    const goalsByTab = useMemo(() => {
        const out: Record<GoalListTab, Goal[]> = { active: [], passed: [], reached: [] };
        for (const g of goals) out[goalListTab(g)].push(g);
        return out;
    }, [goals]);
    const passedCount = goalsByTab.passed.length;
    const completedGoalCount = goalsByTab.reached.length;
    const allGoalsReached = goals.length > 0 && completedGoalCount === goals.length;
    // Rescheduling the last passed goal (or a reached goal being archived)
    // empties a tab: fall back to Active rather than show an empty one.
    const currentTab: GoalListTab = goalsByTab[tab].length > 0 ? tab : 'active';
    useEffect(() => {
        if (currentTab !== tab) setTab(currentTab);
    }, [currentTab, tab]);
    const reachedTotal = useMemo(
        () => reachedGoalsTotal(goalsByTab.reached, currencyCode),
        [goalsByTab.reached, currencyCode],
    );
    const soloGoals = goals.filter((g) => !g.is_shared);
    const sharedGoals = goals.filter((g) => g.is_shared);

    // Inside each tab, ONE list of both kinds — dated goals and open-ended ones
    // share one order, compareGoalsForDisplay: priority band (High → Medium →
    // Low), then the nearest date, then the star. Band first is the only rule
    // under which "High" is visible on a list of dated goals; goals dated within
    // 8 weeks default to High, so near-dated goals still land on top. The
    // dashboard's top-goal tile and Atlas use the same comparator, so they
    // always agree. (The tabs split by state, never into "goals" and "events":
    // that two-things-to-choose-between model stays gone.) Reached goals read
    // newest first.
    const orderedGoals = useMemo(() => {
        const list = [...goalsByTab[currentTab]];
        if (currentTab === 'reached') {
            return list.sort((a, b) => (b.completed_at ?? '').localeCompare(a.completed_at ?? ''));
        }
        return list.sort(compareGoalsForDisplay);
    }, [goalsByTab, currentTab]);

    // Wide screens (an unfolded foldable, an iPad; hooks/useWideLayout, the
    // width Home splits at) hold the goal at the top of the Active list still in
    // a left column, the same goal Home's top-goal tile shows, and list the rest
    // on the right beside the tab rail. Phones keep the one list.
    const wide = useWideLayout(HOME_WIDE_MIN_WIDTH);
    const heroGoal = useMemo(
        () => (wide ? [...goalsByTab.active].sort(compareGoalsForDisplay)[0] ?? null : null),
        [wide, goalsByTab.active],
    );
    const listGoals = useMemo(
        () => (heroGoal && currentTab === 'active' ? orderedGoals.filter((g) => g.id !== heroGoal.id) : orderedGoals),
        [heroGoal, currentTab, orderedGoals],
    );

    const handleNewDate = useCallback((goal: Goal) => setNewDateGoal(goal), []);
    const closeNewDate = useCallback(() => {
        setNewDateGoal(null);
        refetch();
    }, [refetch]);

    const shareNudge = useFeatureNudge(NUDGE_KEYS.shareGoalsWithFriends, {
        enabled: !loading && soloGoals.length > 0 && sharedGoals.length === 0,
        surface: 'goals_tab',
    });

    const reachedLastIndex = orderedGoals.length - 1;
    const renderGoal = useCallback(({ item: goal, index }: { item: Goal; index: number }) => (
        currentTab === 'reached' ? (
            <ReachedGoalRow
                goal={goal}
                currencyCode={currencyCode}
                first={index === 0}
                last={index === reachedLastIndex}
                onPress={handleGoalPress}
            />
        ) : (
            <GoalRow
                goal={goal}
                currencyCode={currencyCode}
                isOwner={goal.user_id === user?.id}
                onPress={handleGoalPress}
                onAdd={handleAdd}
                onSetTopGoal={handleSetTopGoal}
                onNewDate={handleNewDate}
                plan={goalPlans.get(goal.id) ?? null}
                recordedToday={recordedToday.has(goal.id)}
            />
        )
    ), [currentTab, reachedLastIndex, currencyCode, user?.id, handleGoalPress, handleAdd, handleSetTopGoal, handleNewDate, goalPlans, recordedToday]);

    if (loading) {
        return <GoalsListSkeleton />;
    }

    // A failed read must not look like an empty account: someone with goals
    // would otherwise be told "No goals yet" and offered Create.
    if (loadFailed && goals.length === 0) {
        return (
            <View style={[styles.container, styles.emptyState]} testID="goals-load-failed">
                <Text style={styles.emptySubtitle}>
                    Couldn't load your goals. Check your connection and try again.
                </Text>
                <Pressable
                    ph-label="goals.retry"
                    style={({ pressed }) => [styles.createButton, pressed && styles.createButtonPressed]}
                    onPress={refetch}
                    accessibilityRole="button"
                    accessibilityLabel="Try again"
                >
                    <Text style={styles.createButtonText}>Try again</Text>
                </Pressable>
            </View>
        );
    }

    const goalsRefreshControl = (
        <RefreshControl
            refreshing={refreshing}
            onRefresh={refetch}
            tintColor="#10B981"
            colors={['#10B981']}
        />
    );

    const emptyCopy = allGoalsReached ? (
        <>
            <Text style={styles.emptyTitle}>Every goal reached</Text>
            <Text style={styles.emptySubtitle}>Set your next one.</Text>
        </>
    ) : goals.length > 0 ? (
        <>
            <Text style={styles.emptyTitle}>Nothing in progress</Text>
            <Text style={styles.emptySubtitle}>Set your next one.</Text>
        </>
    ) : (
        <>
            <Text style={styles.emptyTitle}>No goals yet</Text>
            <Text style={styles.emptySubtitle}>
                Set your first savings goal and watch every top-up move the needle.
            </Text>
        </>
    );

    return (
        <BottomSheetModalProvider>
            <View style={[styles.container, wide && styles.wideContainer]}>
                    {wide ? (
                        // The goal stays put on the left, with its one action at the
                        // foot of the column; it only scrolls on a short window, and
                        // shares the list's pull-to-refresh as Home's column does.
                        <ScrollView style={styles.wideLeft} contentContainerStyle={styles.wideLeftContent} showsVerticalScrollIndicator={false} refreshControl={goalsRefreshControl} testID="goals-wide-left">
                            {heroGoal ? (
                                <GoalHeroPane
                                    goal={heroGoal}
                                    plan={goalPlans.get(heroGoal.id) ?? null}
                                    recordedToday={recordedToday.has(heroGoal.id)}
                                    currencyCode={currencyCode}
                                    isOwner={heroGoal.user_id === user?.id}
                                    onPress={() => handleGoalPress(heroGoal)}
                                    onAdd={() => handleAdd(heroGoal)}
                                    onSetTopGoal={() => handleSetTopGoal(heroGoal)}
                                />
                            ) : (
                                <>
                                    <View style={styles.wideEmpty}>
                                        <View style={styles.emptyOrb}>
                                            <Text style={styles.emptyEmoji} translate={false}>🎯</Text>
                                        </View>
                                        {emptyCopy}
                                    </View>
                                    <Pressable
                                        ph-label="goals.create"
                                        style={({ pressed }) => [styles.createButton, styles.wideCreateButton, pressed && styles.createButtonPressed]}
                                        onPress={handleCreateGoal}
                                        accessible={true}
                                        accessibilityRole="button"
                                        accessibilityLabel="Create a goal"
                                    >
                                        <Plus color="#04140D" size={20} strokeWidth={2.4} />
                                        <Text style={styles.createButtonText}>Create a goal</Text>
                                    </Pressable>
                                </>
                            )}
                        </ScrollView>
                    ) : null}
                    <FlatList
                        data={listGoals}
                        keyExtractor={(g) => g.id}
                        renderItem={renderGoal}
                        style={styles.scrollView}
                        contentContainerStyle={[styles.content, wide && styles.wideContent]}
                        ItemSeparatorComponent={currentTab === 'reached' ? NoSeparator : GoalSeparator}
                        removeClippedSubviews
                        initialNumToRender={6}
                        maxToRenderPerBatch={6}
                        windowSize={11}
                        refreshControl={goalsRefreshControl}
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
                                        </View>
                                        <View style={styles.headerActions}>
                                            {/* One create door only. "Event" used
                                                to sit here as a second entry
                                                point; a goal that happens on a
                                                day is now the date toggle inside
                                                the one new-goal form. */}
                                            <Pressable
                                                ph-label="goals.join"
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

                                {/* An event whose day has passed — recap,
                                    (not on Date passed, whose one ask is a new date)
                                    archive, and route whatever is left to the
                                    top-priority goal. Renders nothing when no
                                    event is waiting. */}
                                {currentTab !== 'passed' && (
                                    <EventRecapCard
                                        goals={goals}
                                        currencyCode={currencyCode}
                                        viewerUserId={user?.id}
                                        onArchived={refetch}
                                    />
                                )}

                                <GoalListTabs
                                    selected={currentTab}
                                    passedCount={passedCount}
                                    reachedCount={completedGoalCount}
                                    onSelect={setTab}
                                />

                                {currentTab === 'passed' && (
                                    <Text style={styles.tabIntro}>Pick a new date to keep saving.</Text>
                                )}

                                {currentTab === 'reached' && reachedTotal && (
                                    <View style={styles.reachedHero}>
                                        <Text style={styles.reachedTotal} translate={false}>
                                            {formatMoney(reachedTotal.amount, reachedTotal.currency as CurrencyCode)}
                                        </Text>
                                        <Text style={styles.reachedCaption}>saved in goals you reached</Text>
                                    </View>
                                )}

                                {currentTab === 'active' && (<>
                                {/* Deadline risk — a HIGH-priority goal that won't
                                    land on time at its current pace. Renders
                                    nothing unless one qualifies AND its priority
                                    nudge cadence allows it. */}
                                <GoalPaceRiskCard goals={goals} currencyCode={currencyCode} excludeGoalIds={plannedGoalIds} />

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
                                </>)}
                            </>
                        }
                        ListEmptyComponent={wide ? (
                            // The left column carries the empty state and Create a goal.
                            heroGoal ? (
                                <Text style={styles.wideEmptyLine}>No other goals yet. Tap New goal to start one.</Text>
                            ) : goals.length === 0 ? (
                                <Text style={styles.wideEmptyLine}>Saving with friends? Tap Join to add a shared goal.</Text>
                            ) : null
                        ) : (
                            <View style={styles.emptyState}>
                                <View style={styles.emptyOrb}>
                                    <Text style={styles.emptyEmoji} translate={false}>🎯</Text>
                                </View>
                                {emptyCopy}
                                <Pressable
                                    ph-label="goals.create"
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
                                    ph-label="goals.join"
                                    style={({ pressed }) => [styles.emptyJoinButton, pressed && styles.emptyJoinButtonPressed]}
                                    onPress={() => joinGoalSheetRef.current?.open()}
                                    accessible={true}
                                    accessibilityRole="button"
                                    accessibilityLabel="Join a shared goal"
                                >
                                    <Text style={styles.emptyJoinButtonText}>Join a shared goal</Text>
                                </Pressable>
                            </View>
                        )}
                        ListFooterComponent={wide && heroGoal && currentTab === 'active' ? (
                            // Wide: the create door is a quiet row under the list, so
                            // Add money stays the screen's one green button.
                            <Pressable
                                ph-label="goals.create"
                                style={({ pressed }) => [styles.newGoalRow, pressed && styles.newGoalRowPressed]}
                                onPress={handleCreateGoal}
                                accessible={true}
                                accessibilityRole="button"
                                accessibilityLabel="Create a goal"
                            >
                                <Plus color="#34D399" size={18} strokeWidth={2.2} />
                                <Text style={styles.newGoalText}>New goal</Text>
                            </Pressable>
                        ) : null}
                    />

                    {/* FAB to add/join goal (phones; wide screens use the New goal row) */}
                    {!wide && (
                        <Pressable
                            ph-label="goals.create"
                            style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
                            onPress={handleCreateGoal}
                            accessible={true}
                            accessibilityRole="button"
                            accessibilityLabel="Create a goal"
                        >
                            <Plus color="#04140D" size={26} strokeWidth={2.6} />
                        </Pressable>
                    )}

                    {/* Add Savings Bottom Sheet */}
                    <AddSavingsBottomSheet
                        ref={addSavingsRef}
                        currencySymbol={currencySymbol}
                        currencyCode={currencyCode}
                        onSavingsAdded={handleSavingsAdded}
                        walletBalance={walletBalance}
                    />

                    {/* "New date" for a goal whose date has passed */}
                    <GoalNewDateSheet goal={newDateGoal} onClose={closeNewDate} />

                    {/* Join Shared Goal Sheet */}
                    <JoinGoalSheet
                        ref={joinGoalSheetRef}
                        onJoined={refetch}
                        onUpgradeNeeded={() => openPaywallFor('shared_goal_join')}
                    />
            </View>
            <ProPaywallModal visible={paywallVisible} onClose={() => setPaywallVisible(false)} trigger={paywallTrigger} />
        </BottomSheetModalProvider>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: C.bg,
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
        color: C.onSurface,
        fontFamily: 'Inter_800ExtraBold',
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
        color: C.mintDim,
        fontFamily: 'Inter_600SemiBold',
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
    tabIntro: {
        fontSize: 14,
        lineHeight: 20,
        color: C.muted,
        fontFamily: 'Inter_500Medium',
        marginHorizontal: 4,
        marginBottom: 14,
    },
    reachedHero: {
        alignItems: 'center',
        gap: 4,
        paddingTop: 6,
        paddingBottom: 22,
    },
    reachedTotal: {
        fontSize: 34,
        letterSpacing: -0.5,
        color: C.mintDim,
        fontFamily: 'JetBrainsMono_700Bold',
        fontVariant: ['tabular-nums'],
    },
    reachedCaption: {
        fontSize: 14,
        color: C.muted,
        fontFamily: 'Inter_500Medium',
    },
    emptyTitle: {
        fontSize: 21,
        color: C.onSurface,
        marginTop: 22,
        fontFamily: 'Inter_800ExtraBold',
    },
    emptySubtitle: {
        fontSize: 14,
        lineHeight: 21,
        color: C.muted,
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
        minHeight: 50,
        borderRadius: 14,
        backgroundColor: C.userBubble,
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
        minHeight: 46,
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
        color: C.muted,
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
        backgroundColor: C.userBubble,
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

    // Wide screens (unfolded foldable, iPad): the same 380pt fixed column Home uses.
    wideContainer: {
        flexDirection: 'row',
    },
    wideLeft: {
        width: 380,
        flexGrow: 0,
        borderRightWidth: StyleSheet.hairlineWidth,
        borderRightColor: 'rgba(148,163,184,0.18)',
    },
    wideLeftContent: {
        flexGrow: 1,
        padding: 20,
        gap: 12,
    },
    // No floating button to clear on the right.
    wideContent: {
        paddingHorizontal: 20,
        paddingBottom: 32,
    },
    wideEmpty: {
        flexGrow: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
    },
    wideCreateButton: {
        maxWidth: '100%',
        alignSelf: 'stretch',
        height: 56,
        borderRadius: 16,
        marginTop: 0,
    },
    wideEmptyLine: {
        fontSize: 15,
        lineHeight: 21,
        color: C.muted,
        fontFamily: 'Inter_500Medium',
        marginHorizontal: 4,
    },
    newGoalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        minHeight: 52,
        marginTop: 14,
        borderRadius: 20,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: 'rgba(148,163,184,0.28)',
    },
    newGoalRowPressed: {
        backgroundColor: 'rgba(16,185,129,0.06)',
    },
    newGoalText: {
        fontSize: 15,
        color: C.mintDim,
        fontFamily: 'Inter_600SemiBold',
    },
});

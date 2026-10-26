import { useUiLanguage } from '../../../lib/i18n/useUiLanguage';
import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import { BottomSheetTextInput } from '../../../components/BottomSheetTextInput';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { ArrowDownToLine, ChevronLeft, ChevronRight, Coins, Crown, History, LogOut, MessageSquare, NotebookPen, Pencil, UserMinus, Users } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, DeviceEventEmitter, Image, Keyboard, Platform, RefreshControl, ScrollView, Share, StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/Text';
import { CopyButton, DeleteButton, ShareButton } from '../../../components/ui/ActionButtons';
import { GoalReachedCelebration } from '../../../components/animations/GoalReachedCelebration';
// NOTE (bug-244): no nested GestureHandlerRootView — see app/(tabs)/index.tsx.
import { SafeAreaView } from 'react-native-safe-area-context';
import { GoalWithdrawModal, type GoalWithdrawModalRef } from '../../../components/GoalWithdrawModal';
import { InviteFriendsToGoalSheet, type InviteFriendsToGoalSheetRef } from '../../../components/InviteFriendsToGoalSheet';
import GoalDetailSkeleton from '../../../components/skeletons/GoalDetailSkeleton';
import { ProBadge } from '../../../components/ProBadge';
import { VerifiedBadge } from '../../../components/VerifiedBadge';
import { SubGoalList } from '../../../components/SubGoalList';
import { SubGoalBottomSheet, SubGoalBottomSheetRef } from '../../../components/SubGoalBottomSheet';
import { SubGoalPicker } from '../../../components/SubGoalPicker';
import { useSubGoals } from '../../../hooks/useSubGoals';
import { CurrencyCode, SUPPORTED_CURRENCIES, formatMoney, roundMoney } from '../../../constants/Currencies';
import { useAuth } from '../../../context/AuthContext';
import { useCurrency } from '../../../context/CurrencyContext';
import { useGoalWithdrawals } from '../../../hooks/useGoalWithdrawals';
import { accessBlocks, openAccessFor } from '../../../lib/access/accessGateRegistry';
import { convertAmount, getExchangeRate } from '../../../lib/exchangeRates';
import { invokeAuthedFunction } from '../../../lib/functionAuth';
import {
    daysUntilArchive,
    emitGoalsChanged,
    fetchGoalPriorityPrefs,
    GOALS_CHANGED_EVENT,
    isMissingPriorityColumn,
    setGoalPriority,
    setGoalRetention,
    withPriorityColumn,
    type RetentionDays,
} from '../../../lib/goals';
import { RetentionInlineRow, RetentionPickerModal } from '../../../components/RetentionPicker';
import { GoalPrioritySelector } from '../../../components/GoalPrioritySelector';
import { coerceGoalPriority, resolveGoalPriority, type GoalPriority } from '../../../lib/goalPriority';
import { useTranslation } from '../../../context/LanguageContext';
import { buildInviteUrl } from '../../../lib/inviteLinks';
import { maybeRequestReview } from '../../../lib/reviewPrompt';
import { shareInvite } from '../../../lib/referral';
import { fillTokens, translateUiString } from '../../../lib/i18n/translationStore';
import { promptConvertToShared } from '../../../lib/goalSharing';
import { ProPaywallModal } from '../../../components/ProPaywallModal';
import { parseMoneyInput } from '../../../lib/parseMoneyInput';
import { contributionAmountLabel, sharedWithdrawAvailable } from '../../../lib/sharedGoalWithdraw';
import { Analytics } from '../../../lib/analytics';
import { supabase } from '../../../lib/supabase';
import { emitDashboardInvalidate } from '../../../lib/offlineEvents';
import { currencyCodeField } from '../../../lib/walletCurrency';
import { useGoalCoach } from '../../../hooks/useGoalCoach';
import { useGoalCoachNote } from '../../../hooks/useGoalCoachNote';
import { GoalCoachSection } from '../../../components/goalCoach/GoalCoachSection';
import { GoalPlanSheet, type GoalPlanSheetRef, type PlanSheetMode } from '../../../components/goalCoach/GoalPlanSheet';
import { coachActivityFrom, type CoachActionId, type CoachGoal } from '../../../lib/goalCoach/coach';
import { claimCoachExposure } from '../../../lib/goalCoach/store';
import { localDayKey, toMajor } from '../../../lib/goalCoach/schedule';
import { getPayCycle } from '../../../utils/payCycle';
import { useSharedGoalPlan } from '../../../hooks/useSharedGoalPlan';
import { SharedPlanSummary } from '../../../components/sharedGoalPlan/SharedPlanSummary';
import { SharedPlanSheet, type SharedPlanSheetRef } from '../../../components/sharedGoalPlan/SharedPlanSheet';
import { GoalNewDateSheet } from '../../../components/GoalNewDateSheet';
import { GoalTargetSheet } from '../../../components/GoalTargetSheet';
import type { Goal } from '../../../hooks/useGoals';
import { deriveSharedPlanView, type SharedPlanActionId } from '../../../lib/sharedGoalPlan/view';
import { recordSharedContribution } from '../../../lib/sharedGoalPlan/client';
import { contributionFingerprint, requestFor } from '../../../lib/sharedGoalPlan/contributionRequest';
import { newRequestId } from '../../../lib/goalPlans';
import { privateSharedContributionAsk, sharedGoalChatDraftRoute, sharedGoalPlanReviewAsk } from '../../../lib/goalPlanRoute';


// ── Types ────────────────────────────────────────────────────────────────────

interface GoalDetail {
    id: string;
    user_id: string;
    name: string;
    emoji: string;
    target_amount: number;
    current_amount: number;
    /** ISO 4217 code the goal is denominated in. All target/current amounts are in this. */
    currency_code: CurrencyCode;
    invite_code: string;
    target_date: string | null;
    created_at: string;
    share_history_start_at: string;
    /** Days the goal lingers after completion. NULL = forever. */
    retention_after_completion_days?: RetentionDays;
    /** ISO timestamp the goal was first marked complete; null until target hit. */
    completed_at?: string | null;
}

interface Contributor {
    user_id: string;
    display_name: string;
    is_creator: boolean;
    is_pro?: boolean | null;
    is_verified?: boolean | null;
    joined_at: string;
}

interface Contribution {
    id: string;
    contributor_id: string;
    display_name: string;
    is_creator: boolean;
    is_pro?: boolean | null;
    is_verified?: boolean | null;
    /** Amount applied to the goal total, in the goal's currency. */
    amount: number;
    /** What the contributor actually typed, in their own currency at submit time. */
    source_amount: number;
    source_currency: CurrencyCode;
    exchange_rate: number;
    withdrawn_amount?: number | null;
    note: string | null;
    created_at: string;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

const AVATAR_COLORS = [
    '#10B981', '#3B82F6', '#8B5CF6', '#F59E0B',
    '#EF4444', '#EC4899', '#06B6D4', '#84CC16',
];

function avatarColor(userId: string): string {
    let hash = 0;
    for (let i = 0; i < userId.length; i++) {
        hash = userId.charCodeAt(i) + ((hash << 5) - hash);
    }
    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function initials(displayName: string): string {
    const parts = displayName.trim().split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return displayName.slice(0, 2).toUpperCase();
}

function amountBucket(amount: number): string {
    if (amount < 10) return 'under_10';
    if (amount < 50) return '10_49';
    if (amount < 100) return '50_99';
    if (amount < 500) return '100_499';
    return '500_plus';
}

function timeAgo(dateStr: string): string {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return `${mins}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days} days ago`;
    return new Date(dateStr).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

// ── Retention reminder banner ────────────────────────────────────────────────
//
// Renders ABOVE the progress card after a goal is completed. Reminds the
// viewer how long until the daily sweep removes the goal (or that it's kept
// forever) with a Change link that opens the picker. Non-owners do NOT see
// the Change link — the server-side RPC enforces ownership too.

interface RetentionReminderBannerProps {
    completedAt: string;
    retentionDays: RetentionDays;
    canChange: boolean;
    onChangePress: () => void;
}

function RetentionReminderBanner({
    completedAt,
    retentionDays,
    canChange,
    onChangePress,
}: RetentionReminderBannerProps) {
    const isForever = retentionDays === null;
    const remaining = isForever ? null : daysUntilArchive(completedAt, retentionDays);

    let message: string;
    if (isForever) {
        message = '🎉 Goal reached! Kept forever.';
    } else if (remaining === null) {
        // Defensive: daysUntilArchive returned null despite non-forever — fall back to a generic line.
        message = '🎉 Goal reached!';
    } else if (remaining === 0) {
        message = '🎉 Goal reached! Auto-archive runs tonight.';
    } else if (remaining === 1) {
        message = '🎉 Goal reached! This will be archived in 1 day.';
    } else {
        message = `🎉 Goal reached! This will be archived in ${remaining} days.`;
    }

    return (
        <View style={retentionStyles.banner} accessibilityRole="summary">
            <Text style={retentionStyles.bannerText}>{message}</Text>
            {canChange && (
                <Pressable
                    onPress={onChangePress}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel="Change auto-archive setting"
                >
                    {({ pressed }) => (
                        <Text style={[retentionStyles.changeLink, pressed && retentionStyles.changeLinkPressed]}>
                            Change
                        </Text>
                    )}
                </Pressable>
            )}
        </View>
    );
}

/**
 * "Edit target" on a goal's progress card. Outlined and labelled (never an
 * unexplained icon) so it is found without a tutorial, while the coach keeps
 * the screen's one filled action. Opens components/GoalTargetSheet.
 */
function EditTargetButton({ goalName, onPress }: { goalName: string; onPress: () => void }) {
    return (
        <Pressable
            ph-label="goal.edit-target"
            style={editTargetStyles.btn}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={fillTokens(translateUiString('Edit target for {name}'), { '{name}': goalName })}
            testID="goal-edit-target"
        >
            <Pencil color="#10B981" size={16} />
            <Text style={editTargetStyles.text}>Edit target</Text>
        </Pressable>
    );
}

const editTargetStyles = StyleSheet.create({
    btn: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minHeight: 44,
        paddingHorizontal: 16,
        paddingVertical: 8,
        marginTop: 14,
        borderRadius: 22,
        borderWidth: 1,
        borderColor: 'rgba(16,185,129,0.55)',
    },
    text: { fontSize: 15, color: '#10B981', fontFamily: 'Inter_600SemiBold' },
});

const retentionStyles = StyleSheet.create({
    banner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        backgroundColor: '#10B98115',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#10B98140',
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    bannerText: {
        flex: 1,
        fontSize: 13,
        color: '#6EE7B7',
        fontFamily: 'Inter_500Medium',
    },
    changeLink: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    changeLinkPressed: {
        opacity: 0.7,
    },
});

// ── Screen ───────────────────────────────────────────────────────────────────

/**
 * Default export dispatcher. The detail screen has two shapes:
 *   • Personal goals — owner + is_shared=false. Uses the new
 *     `useGoalWithdrawals` hook for reversible saves + withdrawals.
 *   • Shared goals — the original flow, backed by `get_shared_goal_detail`.
 *
 * We probe the `goals` row up front (cheap, RLS-gated SELECT) and pick the
 * component. Falling back to the shared-goal flow is the safest default if
 * the probe fails or the caller doesn't own the goal — RLS will keep them
 * from seeing anything they shouldn't.
 */
export default function GoalDetailDispatcher() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const router = useRouter();
    const { user } = useAuth();
    const [variant, setVariant] = useState<'loading' | 'personal' | 'shared'>('loading');

    useEffect(() => {
        let cancelled = false;
        if (!id) return;

        (async () => {
            const { data, error } = await supabase
                .from('goals')
                .select('id, user_id, is_shared')
                .eq('id', id)
                .maybeSingle();

            if (cancelled) return;

            if (error || !data) {
                // RLS may hide the row. Fall through to the shared flow,
                // which has its own "not a member" alert + back-nav path.
                setVariant('shared');
                return;
            }

            const isPersonal = !data.is_shared && data.user_id === user?.id;
            setVariant(isPersonal ? 'personal' : 'shared');
        })();

        return () => { cancelled = true; };
    }, [id, user?.id]);

    if (variant === 'loading') {
        return <GoalDetailSkeleton />;
    }

    if (variant === 'personal') {
        return <PersonalGoalDetailScreen goalId={id!} onBack={() => router.replace('/(tabs)/goals')} />;
    }

    return <SharedGoalDetailScreen />;
}


function SharedGoalDetailScreen() {
    const memoLanguage = useUiLanguage();
    const { id, withdraw: withdrawParam, plan: planParam } = useLocalSearchParams<{ id: string; withdraw?: string; plan?: string }>();
    const router = useRouter();
    const { user, username: myUsername, nickname: myNickname } = useAuth();
    const { currencyCode: viewerCurrency } = useCurrency();

    // The persisted group plan (lib/sharedGoalPlan): members' explicitly
    // shared commitments and the deterministic projection built from them.
    const sharedPlan = useSharedGoalPlan(id ?? null, user?.id ?? null);
    const planSheetRef = useRef<SharedPlanSheetRef>(null);
    const [newDateOpen, setNewDateOpen] = useState(false);
    // Edit target sheet — owner only, like the new-date sheet.
    const [targetSheetOpen, setTargetSheetOpen] = useState(false);
    // One request id per contribution attempt. Kept after an UNCERTAIN result
    // (no answer) so a retry, even after closing and reopening the sheet, can
    // never record the same contribution twice; cleared after a confirmed one.
    const contributionRequestIdRef = useRef<string | null>(null);
    // What the kept request id was minted for: a retry of a different contribution needs a new id.
    const contributionFingerprintRef = useRef<string | null>(null);
    const contributionUncertainRef = useRef(false);
    // True when the add sheet was opened from a planned date ("Review contribution").

    const [goal, setGoal] = useState<GoalDetail | null>(null);
    const [contributors, setContributors] = useState<Contributor[]>([]);
    // user_id → avatar_url. get_shared_goal_detail predates avatar support and
    // only carries display names, so the Members roster and history rows
    // rendered initials-only while every chat surface showed real photos.
    // Filled by the same get_member_profiles RPC the chat screens use.
    const [memberAvatars, setMemberAvatars] = useState<Record<string, string | null>>({});
    const [contributions, setContributions] = useState<Contribution[]>([]);
    const [callerIsCreator, setCallerIsCreator] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Add contribution sheet
    const addSheetRef = useRef<BottomSheet>(null);
    const subGoalSheetRef = useRef<SubGoalBottomSheetRef>(null);
    const withdrawModalRef = useRef<GoalWithdrawModalRef>(null);
    const inviteFriendsSheetRef = useRef<InviteFriendsToGoalSheetRef>(null);
    const [amount, setAmount] = useState('');
    const [note, setNote] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Currency-aware contribution state.
    // `entryCurrency` is what the contributor is TYPING in. Default to their
    // own profile currency so cross-region contributions feel natural.
    // The toggle below the amount input lets them flip to the goal's currency
    // if they want to type the exact number that lands on the goal.
    const [entryCurrency, setEntryCurrency] = useState<CurrencyCode>(viewerCurrency);
    const [liveRate, setLiveRate] = useState<number | null>(null);
    const [rateLoading, setRateLoading] = useState(false);
    const [rateError, setRateError] = useState(false);

    const {
        contributions: myContributions,
        withdrawShared,
        undoSharedContribution,
    } = useGoalWithdrawals(id);

    // Sub-goal earmark (Phase 02 D-18) — non-Pro-gated picker for all members.
    const { subGoals } = useSubGoals(id ?? null);
    const [selectedSubGoalId, setSelectedSubGoalId] = useState<string | null>(null);

    // Retention (auto-archive when complete). The `get_shared_goal_detail` RPC
    // does not currently surface these columns, so we fetch them directly off
    // the `goals` row. RLS lets any member read these scalar fields.
    const [retentionDays, setRetentionDays] = useState<RetentionDays>(30);
    const [completedAt, setCompletedAt] = useState<string | null>(null);
    const [retentionPickerOpen, setRetentionPickerOpen] = useState(false);
    // Name of the goal that JUST hit its target → drives the B6 celebration overlay (shared screen).
    const [goalReachedName, setGoalReachedName] = useState<string | null>(null);

    // Priority on a SHARED goal is the VIEWER's own read of it — stored in
    // goal_member_prefs, never on the shared row, so one member can't silently
    // re-rank the goal for everyone else.
    const [priority, setPriority] = useState<GoalPriority>('medium');
    // Set the moment the user picks a priority: a slow initial fetch must not
    // overwrite what they just chose.
    const priorityTouchedRef = useRef(false);
    const { t } = useTranslation();

    // Goal's denominated currency, with a safe fallback for stale rows.
    const goalCurrency: CurrencyCode = (goal?.currency_code as CurrencyCode) || viewerCurrency;
    const isCrossCurrency = entryCurrency !== goalCurrency;
    const viewerVsGoalDiffers = viewerCurrency !== goalCurrency;

    // Pull a fresh rate whenever the entry/goal currency pair changes.
    // Cached in lib/exchangeRates so a fast toggle doesn't hit the network.
    useEffect(() => {
        let cancelled = false;
        if (!isCrossCurrency) {
            setLiveRate(1);
            setRateError(false);
            setRateLoading(false);
            return;
        }
        setRateLoading(true);
        setRateError(false);
        getExchangeRate(entryCurrency, goalCurrency)
            .then((rate: number | null) => {
                if (cancelled) return;
                if (rate === null) {
                    setLiveRate(null);
                    setRateError(true);
                } else {
                    setLiveRate(rate);
                    setRateError(false);
                }
            })
            .finally(() => {
                if (!cancelled) setRateLoading(false);
            });
        return () => { cancelled = true; };
    }, [entryCurrency, goalCurrency, isCrossCurrency]);

    // Reset entry currency to the viewer's preference whenever the sheet
    // opens for a new goal, so the default stays predictable.
    useEffect(() => {
        setEntryCurrency(viewerCurrency);
    }, [viewerCurrency, goal?.id]);

    // Auto-open the withdraw modal when the goals list deep-links with ?withdraw=1
    const autoOpenedRef = useRef(false);
    useEffect(() => {
        if (autoOpenedRef.current) return;
        if (withdrawParam !== '1') return;
        if (!goal?.id) return;
        autoOpenedRef.current = true;
        const t = setTimeout(() => withdrawModalRef.current?.open(), 250);
        return () => clearTimeout(t);
    }, [withdrawParam, goal?.id]);

    // A list card's "Group plan" row deep-links with ?plan=1: open the plan
    // sheet once the goal and the plan have loaded. Navigation only — nothing
    // is posted anywhere.
    const planOpenedRef = useRef(false);
    useEffect(() => {
        if (planOpenedRef.current || planParam !== '1' || !goal?.id) return;
        if (sharedPlan.availability === 'loading') return;
        planOpenedRef.current = true;
        try { router.setParams({ plan: '' } as never); } catch { /* non-fatal */ }
        // Unreadable plan: the summary card already explains it and keeps the
        // manual path; an empty sheet on top would add nothing.
        if (sharedPlan.availability !== 'ready') return;
        const t = setTimeout(() => planSheetRef.current?.open('view'), 250);
        return () => clearTimeout(t);
    }, [planParam, goal?.id, sharedPlan.availability, router]);

    // ── Data fetching ──────────────────────────────────────────────────────

    // `silent` = background refresh (focus regain, realtime event, cross-screen
    // change notification) — never flashes the loading skeleton or the
    // pull-to-refresh spinner.
    const loadDetail = useCallback(async (isRefreshing = false, silent = false) => {
        if (!id) return;
        if (!silent) {
            if (isRefreshing) setRefreshing(true);
            else setLoading(true);
        }

        try {
            const { data, error } = await supabase.rpc('get_shared_goal_detail', {
                p_goal_id: id,
            });

            if (error || !data || data.error) {
                if (silent) return;
                if (data?.error === 'not_a_member') {
                    Alert.alert('Access Denied', 'You are not a member of this goal.');
                    router.replace('/(tabs)/goals');
                    return;
                }
                Alert.alert('Error', 'Could not load goal details.');
                router.replace('/(tabs)/goals');
                return;
            }

            setGoal(data.goal);
            setContributors(data.contributors || []);
            setContributions(data.contributions || []);
            setCallerIsCreator(data.caller_is_creator);
        } catch {
            if (silent) return;
            Alert.alert('Error', 'Could not load goal details.');
            router.replace('/(tabs)/goals');
        } finally {
            if (!silent) {
                setLoading(false);
                setRefreshing(false);
            }
        }
    }, [id, router]);

    useEffect(() => { loadDetail(); }, [loadDetail]);

    // Fetch avatar URLs whenever the roster changes — one id-keyed RPC (the
    // same get_member_profiles the chat screens use). Merge-only, so a
    // transient failure just leaves initials in place.
    useEffect(() => {
        const ids = contributors.map((c) => c.user_id);
        if (ids.length === 0) return;
        let cancelled = false;
        (async () => {
            const { data } = await supabase.rpc('get_member_profiles', { p_user_ids: ids });
            if (cancelled || !Array.isArray(data)) return;
            const next: Record<string, string | null> = {};
            for (const row of data as { id: string; avatar_url: string | null }[]) {
                next[row.id] = row.avatar_url ?? null;
            }
            setMemberAvatars((prev) => ({ ...prev, ...next }));
        })();
        return () => { cancelled = true; };
    }, [contributors]);

    // U1(a): cross-screen change notifications (chat/journal contribution,
    // membership change elsewhere) — silent refresh, no spinner flash.
    useEffect(() => {
        const sub = DeviceEventEmitter.addListener(GOALS_CHANGED_EVENT, () => {
            loadDetail(false, true);
        });
        return () => sub.remove();
    }, [loadDetail]);

    // U1(b): silent refetch on focus regain (e.g. returning from chat/journal).
    useFocusEffect(
        useCallback(() => {
            loadDetail(false, true);
        }, [loadDetail])
    );

    // U1(c): realtime backstop for contributions/goal-row updates made by
    // OTHER members, debounced so a burst of writes coalesces into one refetch.
    const detailRefetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const scheduleSilentDetailRefetch = useCallback(() => {
        if (detailRefetchTimerRef.current) clearTimeout(detailRefetchTimerRef.current);
        detailRefetchTimerRef.current = setTimeout(() => {
            detailRefetchTimerRef.current = null;
            loadDetail(false, true);
        }, 500);
    }, [loadDetail]);

    useEffect(() => {
        if (!id) return;
        const channel = supabase
            .channel(`goal-detail-${id}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'goal_contributions', filter: `goal_id=eq.${id}` },
                scheduleSilentDetailRefetch,
            )
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'goals', filter: `id=eq.${id}` },
                scheduleSilentDetailRefetch,
            )
            .subscribe();

        return () => {
            if (detailRefetchTimerRef.current) {
                clearTimeout(detailRefetchTimerRef.current);
                detailRefetchTimerRef.current = null;
            }
            supabase.removeChannel(channel);
        };
    }, [id, scheduleSilentDetailRefetch]);

    // Retention metadata sidecar fetch — kept separate from the RPC so the
    // banner updates without server changes. Refetched whenever the goal id
    // changes or after a successful picker selection.
    const loadRetention = useCallback(async () => {
        if (!id) return;
        const { data, error } = await supabase
            .from('goals')
            .select('retention_after_completion_days, completed_at')
            .eq('id', id)
            .maybeSingle();
        if (error || !data) return;
        const days = (data as { retention_after_completion_days?: number | null })
            .retention_after_completion_days;
        setRetentionDays(days === null ? null : ((days ?? 30) as RetentionDays));
        setCompletedAt((data as { completed_at?: string | null }).completed_at ?? null);
    }, [id]);
    useEffect(() => { loadRetention(); }, [loadRetention]);

    const handleRetentionSelect = useCallback(async (value: RetentionDays) => {
        if (!goal?.id) return;
        setRetentionPickerOpen(false);
        const ok = await setGoalRetention(goal.id, value);
        if (!ok) {
            Alert.alert('Could not update', 'Failed to change auto-archive setting. Please try again.');
            return;
        }
        // Optimistic update for snappy UI, then reconcile from the server.
        setRetentionDays(value);
        await loadRetention();
    }, [goal?.id, loadRetention]);

    // Load the viewer's priority for this shared goal the same way the list,
    // the reserve and Atlas read it: their own pref row first, falling back to
    // the goal row's value (a goal the viewer created, then shared, keeps the
    // priority they picked). The RPC behind this screen doesn't return
    // `priority`, so the row value is a small sidecar read.
    useEffect(() => {
        let cancelled = false;
        if (!id || !user?.id) return;
        (async () => {
            const readRow = () => supabase
                .from('goals')
                .select(withPriorityColumn('id'))
                .eq('id', id)
                .maybeSingle();
            const [rowRes, prefs] = await Promise.all([readRow(), fetchGoalPriorityPrefs(user.id)]);
            // Pre-migration DB: no column to read; the isMissing check latches it.
            const rowPriority = isMissingPriorityColumn(rowRes.error)
                ? null
                : (rowRes.data as { priority?: string | null } | null)?.priority ?? null;
            // A choice made while this was loading wins; a late fetch must not
            // snap the control back.
            if (cancelled || priorityTouchedRef.current) return;
            setPriority(resolveGoalPriority({ id, is_shared: true, priority: rowPriority }, prefs));
        })();
        return () => { cancelled = true; };
    }, [id, user?.id]);

    const handlePriorityChange = useCallback(async (next: GoalPriority) => {
        if (!id || !user?.id || next === priority) return;
        const previous = priority;
        priorityTouchedRef.current = true;
        setPriority(next);

        const ok = await setGoalPriority({ id, is_shared: true }, next, user.id);
        if (!ok) {
            setPriority(previous);
            Alert.alert(t('goal_priority_update_failed'));
            return;
        }

        Analytics.goalPrioritySet({ priority: next, surface: 'goal_detail', at_creation: false });
        Analytics.goalPriorityChanged({ from: previous, to: next, surface: 'goal_detail' });
        emitGoalsChanged({ reason: 'updated', goalId: id });
    }, [id, user?.id, priority, t]);

    // ── Actions ────────────────────────────────────────────────────────────

    const handleShareInvite = () => {
        if (!goal) return;
        const shareUrl = buildInviteUrl('goal', goal.invite_code);
        Share.share({
            // message shown on all platforms; url is iOS-only tappable link.
            // Universal Link: installed app opens directly; non-installed
            // recipients land on the stashai.co.uk/join landing page.
            message: `Join my "${goal.name}" savings goal on Stash! 🎯\n\nUse invite code: ${goal.invite_code}\n\nOr tap to join directly: ${shareUrl}`,
            ...(Platform.OS !== 'web' && { url: shareUrl }),
        }).catch(() => {}); // non-fatal: web may reject if share is already in progress
    };

    const handleRemoveContributor = (contributor: Contributor) => {
        Alert.alert(
            'Remove Member',
            `Remove ${contributor.display_name} from this goal? Their past contributions will remain in the history.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: async () => {
                        const { error } = await supabase
                            .from('goal_contributors')
                            .delete()
                            .eq('goal_id', goal!.id)
                            .eq('user_id', contributor.user_id);

                        if (error) {
                            Alert.alert('Error', 'Could not remove member.');
                        } else {
                            emitGoalsChanged({ reason: 'membership_changed', goalId: goal!.id });
                            await loadDetail(true);
                        }
                    },
                },
            ]
        );
    };

    // Creator-only: delete the whole shared goal. The DB cascade removes the
    // group chat, contributors, invites and journals for every member.
    const handleDeleteGoal = () => {
        if (!goal || !user) return;
        Alert.alert(
            'Delete goal?',
            `Delete "${goal.name}" for everyone? This removes the goal, its group chat, all contributions and invites for every member. This cannot be undone.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        // user_id match keeps this owner-only (mirrors RLS + useGoals.deleteGoal).
                        const { error } = await supabase
                            .from('goals')
                            .delete()
                            .eq('id', goal.id)
                            .eq('user_id', user.id);
                        if (error) {
                            Alert.alert('Could not delete', error.message || 'Please try again.');
                            return;
                        }
                        emitGoalsChanged({ reason: 'deleted', goalId: goal.id });
                        emitDashboardInvalidate('goal-deleted');
                        router.replace('/(tabs)/goals');
                    },
                },
            ],
        );
    };

    // Member-only: leave a shared goal you didn't create. Removes just your own
    // goal_contributors row (allowed by the goal_contributors DELETE policy:
    // user_id = auth.uid()). The goal and your past contributions remain.
    const handleLeaveGoal = () => {
        if (!goal || !user) return;
        Alert.alert(
            'Leave goal?',
            `Leave "${goal.name}"? You'll stop seeing this goal and its group chat. Your past contributions stay in the history, and the goal isn't deleted.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Leave',
                    style: 'destructive',
                    onPress: async () => {
                        const { error } = await supabase
                            .from('goal_contributors')
                            .delete()
                            .eq('goal_id', goal.id)
                            .eq('user_id', user.id);
                        if (error) {
                            Alert.alert('Could not leave', error.message || 'Please try again.');
                            return;
                        }
                        emitGoalsChanged({ reason: 'membership_changed', goalId: goal.id });
                        router.replace('/(tabs)/goals');
                    },
                },
            ],
        );
    };

    const handleAddContribution = async () => {
        const sourceAmt = parseMoneyInput(amount, entryCurrency);
        if (isNaN(sourceAmt) || sourceAmt <= 0) {
            Alert.alert('Invalid Amount', 'Please enter an amount greater than zero.');
            return;
        }
        if (!goal || !user) return;

        // Resolve the conversion rate one more time at submit time. We've been
        // displaying a live preview but the user might have toggled and we
        // want the rate that actually matches what we charge.
        let rateAtSubmit: number;
        let goalAmt: number;
        if (entryCurrency === goalCurrency) {
            rateAtSubmit = 1;
            goalAmt = roundMoney(sourceAmt, goalCurrency);
        } else {
            const conv = await convertAmount(sourceAmt, entryCurrency, goalCurrency);
            if (!conv) {
                Alert.alert(
                    'Conversion unavailable',
                    `We couldn't fetch the ${entryCurrency} → ${goalCurrency} exchange rate. Check your connection or switch the input to ${goalCurrency}.`,
                );
                return;
            }
            rateAtSubmit = conv.rate;
            goalAmt = conv.converted;
        }

        if (goalAmt <= 0) {
            Alert.alert('Invalid Amount', 'After conversion the contribution rounded to zero. Try a larger amount.');
            return;
        }

        // The wallet debit on the contributor's profile is in THEIR currency
        // (what they actually parted with). Goal-currency math stays separate.
        let walletDebitAmount = sourceAmt;
        if (entryCurrency !== viewerCurrency) {
            const walletConversion = await convertAmount(sourceAmt, entryCurrency, viewerCurrency);
            if (!walletConversion) {
                Alert.alert(
                    'Conversion unavailable',
                    `We couldn't fetch the ${entryCurrency} → ${viewerCurrency} exchange rate. Check your connection or switch the input to ${viewerCurrency}.`,
                );
                return;
            }
            walletDebitAmount = walletConversion.converted;
        }

        Keyboard.dismiss();
        setSubmitting(true);

        try {
            // Preferred path: ONE atomic, idempotent RPC records the contribution,
            // moves the goal total, debits the wallet and writes the audit row
            // (migration 20261009233341). The request id is reused for every
            // retry of this attempt, so a lost response or double tap can never
            // record it twice.
            const request = requestFor(
                { id: contributionRequestIdRef.current, fingerprint: contributionFingerprintRef.current },
                contributionFingerprint({
                    goalId: goal.id, goalAmount: goalAmt, sourceAmount: sourceAmt,
                    sourceCurrency: entryCurrency, note: note.trim() || null, subGoalId: selectedSubGoalId,
                }),
                newRequestId,
            );
            contributionRequestIdRef.current = request.id;
            contributionFingerprintRef.current = request.fingerprint;
            const requestId = request.id as string;
            const atomic = await recordSharedContribution({
                goalId: goal.id,
                goalAmount: goalAmt,
                sourceAmount: sourceAmt,
                sourceCurrency: entryCurrency,
                exchangeRate: rateAtSubmit,
                walletAmount: Math.abs(walletDebitAmount),
                note: note.trim() || null,
                subGoalId: selectedSubGoalId,
                requestId,
            });

            let data: { success?: boolean; contribution_id?: string | null; message?: string } | null = null;
            let duplicate = false;
            if (atomic.status === 'recorded') {
                data = { success: true, contribution_id: atomic.contributionId };
                duplicate = atomic.duplicate;
                contributionUncertainRef.current = false;
                contributionRequestIdRef.current = null;
            } else if (atomic.status === 'uncertain') {
                // It may have landed. Keep the request id and the sheet: tapping
                // again replays the SAME request, which the server dedupes.
                contributionUncertainRef.current = true;
                Alert.alert(
                    translateUiString('Couldn’t confirm your contribution'),
                    translateUiString('Check your connection and tap Confirm again. It won’t be recorded twice.'),
                );
                return;
            } else if (atomic.status === 'rejected') {
                contributionUncertainRef.current = false;
                contributionRequestIdRef.current = null;
                Alert.alert('Error', atomic.message || 'Could not add contribution.');
                return;
            } else {
                // Backend not migrated yet: the legacy three-step path, unchanged.
                // 1. Update goal total + log group contribution via RPC, with
                //    full currency provenance so the history can show who put in what.
                const legacy = await supabase.rpc(
                    'add_shared_goal_contribution',
                    {
                        p_goal_id: goal.id,
                        p_amount: goalAmt,
                        p_note: note.trim() || null,
                        p_source_amount: sourceAmt,
                        p_source_currency: entryCurrency,
                        p_exchange_rate: rateAtSubmit,
                    }
                );
                data = legacy.data;
                if (legacy.error || !data?.success) {
                    Alert.alert('Error', data?.message || 'Could not add contribution.');
                    return;
                }

                // 1b. Earmark follow-up (Phase 02 D-18). The RPC returns `contribution_id`;
                //     we set sub_goal_id with a tiny UPDATE so we don't have to redefine
                //     the RPC. The BEFORE UPDATE trigger added in
                //     20260516000008_contribution_sub_goal_followup.sql ensures only the
                //     contributor can do this and only within 60s of created_at.
                const newContributionIdShared = typeof data?.contribution_id === 'string'
                    ? data.contribution_id
                    : null;
                if (selectedSubGoalId && newContributionIdShared) {
                    const { error: followupErr } = await supabase
                        .from('goal_contributions')
                        .update({ sub_goal_id: selectedSubGoalId })
                        .eq('id', newContributionIdShared);
                    if (followupErr) {
                        // Non-fatal: contribution succeeded; the earmark just didn't stick.
                        console.warn('Earmark follow-up failed:', followupErr.message);
                    }
                }

                // 2a. M1: debit the REAL spendable wallet (manual_wallet_balance) by
                //     the contributor's WALLET-currency amount, via the atomic delta
                //     RPC. NON-FATAL: log on failure, never retry (double-count risk).
                const { error: walletError } = await supabase.rpc('adjust_wallet_balance', {
                    p_user_id: user.id,
                    p_delta: -Math.abs(walletDebitAmount),
                });
                if (walletError) {
                    console.error('[goal] wallet debit after shared contribution failed (contribution already saved):', walletError);
                }

                // 2b. Insert personal transaction in the contributor's WALLET currency
                //     as an audit row for the wallet history.
                await supabase.from('transactions').insert({
                    user_id: user.id,
                    amount: -Math.abs(walletDebitAmount),
                    // type kept for history semantics / symmetry with other spend rows.
                    type: 'expense',
                    merchant: `Contributed to ${goal.name}`,
                    category: 'Goal',
                    created_at: new Date().toISOString(),
                    // walletDebitAmount was converted into viewerCurrency above.
                    ...currencyCodeField(viewerCurrency),
                });
                contributionRequestIdRef.current = null;
            }

            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            Analytics.goalSavingsAdded({
                is_shared: true,
                source: 'detail',
                amount_bucket: amountBucket(sourceAmt),
            });

            // 3. Notify other group members (fire-and-forget). A replayed
            //    request already notified them the first time.
            const contributionId = typeof data?.contribution_id === 'string'
                ? data.contribution_id
                : null;
            if (contributionId && !duplicate) {
                invokeAuthedFunction('notify-goal-contribution', {
                    body: {
                        contribution_id: contributionId,
                    },
                }).catch(() => {}); // non-blocking — notification failure shouldn't block UX
            }

            // Check if goal is now reached (using the goal-currency amount).
            // M2: guard target_amount > 0 (mirrors the personal branch) so a
            // zero/unset target never spuriously "completes" the goal.
            const newTotal = (goal.current_amount ?? 0) + goalAmt;
            const goalJustReached = !duplicate && goal.target_amount > 0 && newTotal >= goal.target_amount && goal.current_amount < goal.target_amount;

            setAmount('');
            setNote('');
            setSelectedSubGoalId(null);
            addSheetRef.current?.close();

            if (goalJustReached) {
                await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                setGoalReachedName(goal.name);
                // Wait for the celebration alert to settle before asking for a
                // review — gated internally to first-completion + 90-day cap.
                setTimeout(() => {
                    maybeRequestReview('goal_completed').catch(() => {});
                }, 2000);
                // Peak-emotion referral ask (growth plan #6) — lead with the
                // shared-goal value prop. Offset past the review prompt so they
                // queue cleanly; only when the user has a shareable username.
                if (myUsername) {
                    setTimeout(() => {
                        Alert.alert(
                            translateUiString('Goal smashed! 🎉'),
                            translateUiString("Save towards a goal together."),
                            [
                                { text: translateUiString('Not now'), style: 'cancel' },
                                { text: translateUiString('Invite a friend'), onPress: () => { void shareInvite(myUsername, myNickname, 'goal_completed'); } },
                            ],
                        );
                    }, 2800);
                }
            }

            emitGoalsChanged({ reason: 'updated', goalId: goal.id });
            // The contribution left the wallet, so the home ring moves too.
            emitDashboardInvalidate('goal-contribution');
            await loadDetail(true);
        } catch {
            Alert.alert('Error', 'Something went wrong. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleSharedWithdrawFree = async (withdrawAmount: number): Promise<boolean> => {
        if (!goal) return false;
        const res = await withdrawShared(goal.id, withdrawAmount, { name: goal.name });
        if (!res.success) {
            Alert.alert(
                'Withdraw Failed',
                res.message || (res.error === 'insufficient_available'
                    ? 'You can only withdraw your own net contributions.'
                    : 'Please try again.'),
            );
            return false;
        }

        emitGoalsChanged({ reason: 'contribution_changed', goalId: goal.id });
        await loadDetail(true);
        return true;
    };

    const handleSharedUndoRow = async (contributionId: string): Promise<boolean> => {
        if (!goal) return false;
        const res = await undoSharedContribution(goal.id, contributionId, { name: goal.name });
        if (!res.success) {
            Alert.alert('Undo Failed', res.message || 'Please try again.');
            return false;
        }

        emitGoalsChanged({ reason: 'contribution_changed', goalId: goal.id });
        await loadDetail(true);
        return true;
    };

    // ── Progress helpers ───────────────────────────────────────────────────

    // M2: guard the divisor (mirrors the personal branch) — an unset/zero
    // target_amount previously produced NaN% here.
    const percentage = goal
        ? Math.min(100, Math.round((goal.current_amount / Math.max(goal.target_amount, 1)) * 100))
        : 0;

    // Goal-currency formatter — used everywhere in the goal detail UI.
    // Falls back to the viewer's currency for legacy goals without a code.
    const fmtGoal = useCallback(
        (n: number) => formatMoney(n, goalCurrency),
        [goalCurrency],
    );

    // Viewer-currency formatter — used for the "≈ in your currency" hint.
    const fmtViewer = useCallback(
        (n: number) => formatMoney(n, viewerCurrency),
        [viewerCurrency],
    );

    // "≈ €1,180 in your currency" hint shown under the goal progress when the
    // viewer's profile currency differs from the goal's. Recomputes when
    // current_amount or target_amount changes (or rate cache refreshes).
    const [viewerHint, setViewerHint] = useState<string | null>(null);
    useEffect(() => {
        let cancelled = false;
        if (!goal || !viewerVsGoalDiffers) {
            setViewerHint(null);
            return;
        }
        Promise.all([
            convertAmount(goal.current_amount, goalCurrency, viewerCurrency),
            convertAmount(goal.target_amount, goalCurrency, viewerCurrency),
        ]).then(([curr, tgt]) => {
            if (cancelled) return;
            if (!curr || !tgt) {
                setViewerHint(null);
                return;
            }
            setViewerHint(
                `≈ ${fmtViewer(curr.converted)} of ${fmtViewer(tgt.converted)} in your currency`,
            );
        });
        return () => { cancelled = true; };
    }, [goal, goalCurrency, viewerCurrency, viewerVsGoalDiffers, fmtViewer]);

    // Live converted-preview line shown beneath the amount input in the sheet.
    // E.g. typing "100" with USD entry on a GBP goal shows "≈ £73.20 added to goal".
    const sourceAmtNumeric = parseMoneyInput(amount, entryCurrency);
    const previewGoalAmount = useMemo(() => {
        if (!isCrossCurrency || liveRate === null) return null;
        if (isNaN(sourceAmtNumeric) || sourceAmtNumeric <= 0) return null;
        return roundMoney(sourceAmtNumeric * liveRate, goalCurrency);
    }, [isCrossCurrency, liveRate, sourceAmtNumeric, goalCurrency]);

    const entryCurrencyMeta = SUPPORTED_CURRENCIES[entryCurrency];
    const goalCurrencyMeta = SUPPORTED_CURRENCIES[goalCurrency];
    const mySharedWithdrawable = user?.id
        ? Math.min(goal?.current_amount ?? 0, sharedWithdrawAvailable(myContributions, user.id))
        : 0;

    // ── Group plan ─────────────────────────────────────────────────────────

    const planView = useMemo(() => deriveSharedPlanView({
        plan: sharedPlan.plan,
        viewerId: user?.id ?? null,
        availability: sharedPlan.availability,
        archived: sharedPlan.data?.goal.archived ?? false,
        stale: sharedPlan.stale,
        todayKey: sharedPlan.todayKey,
    }), [sharedPlan.plan, sharedPlan.availability, sharedPlan.data?.goal.archived, sharedPlan.stale, sharedPlan.todayKey, user?.id]);

    const memberNames = useMemo(() => {
        const out: Record<string, string> = {};
        for (const c of contributors) out[c.user_id] = (c.display_name || '').split(' ')[0] || translateUiString('Member', memoLanguage);
        return out;
    }, [contributors, memoLanguage]);

    // Open the existing add-contribution sheet. A planned date prefills its
    // amount in the GOAL currency; the member still reviews and confirms it.
    const openAddSheet = useCallback((prefill: number | null) => {
        if (!contributionUncertainRef.current) {
            // A fresh attempt. (After an uncertain one, keep its amount AND its
            // request id so confirming again can never record it twice.)
            contributionRequestIdRef.current = null;
            setAmount(prefill && prefill > 0 ? String(prefill) : '');
            setNote('');
            setSelectedSubGoalId(null);
            if (prefill && prefill > 0) setEntryCurrency(goalCurrency);
        }
        addSheetRef.current?.expand();
    }, [goalCurrency]);

    const handlePlanAction = useCallback((actionId: SharedPlanActionId) => {
        if (actionId === 'choose_contribution') planSheetRef.current?.open('edit');
        else if (actionId === 'review_contribution') openAddSheet(planView.prefillAmount);
        else openAddSheet(null);
    }, [openAddSheet, planView.prefillAmount]);

    // ── Loading state ──────────────────────────────────────────────────────

    if (loading) {
        return <GoalDetailSkeleton />;
    }

    if (!goal) return null;

    const isCompleted = goal.target_amount > 0 && goal.current_amount >= goal.target_amount;
    const myCommitmentExists = !!user?.id && !!sharedPlan.data?.commitments.some((c) => c.userId === user.id);

    // ── Render ─────────────────────────────────────────────────────────────

    return (
        <SafeAreaView style={styles.container} edges={[]}>

                {/* ── Header ── */}
                <View style={styles.header}>
                    <Pressable style={styles.backBtn} onPress={() => router.replace('/(tabs)/goals')} accessibilityRole="button" accessibilityLabel="Go back">
                        <ChevronLeft color="#FFFFFF" size={28} />
                    </Pressable>
                    <View style={styles.headerCenter}>
                        <Text style={styles.headerEmoji}>{goal.emoji}</Text>
                        <Text style={styles.headerTitle} numberOfLines={1} translate={false}>{goal.name}</Text>
                    </View>
                    <View style={styles.headerRightRow}>
                        <Pressable
                            ph-label="goal.chat"
                            accessibilityRole="button"
                            accessibilityLabel="Open goal chat"
                            style={styles.chatBtn}
                            onPress={() => router.push(`/goal-chat/${goal.id}` as any)}
                        >
                            <MessageSquare size={20} color="#F9FAFB" />
                        </Pressable>
                        <ShareButton
                            onPress={handleShareInvite}
                            iconOnly
                            accessibilityLabel="Share goal invite"
                        />
                    </View>
                </View>

                {/* ── Scrollable content ── */}
                <ScrollView
                    style={{ flex: 1 }}
                    contentContainerStyle={styles.scrollContent}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => loadDetail(true)}
                            tintColor="#10B981"
                            colors={['#10B981']}
                        />
                    }
                >
                    {/* Completion / retention reminder banner. Only renders once
                        the goal has a completed_at and the owner can still act
                        on it. Owners see a Change link that opens the picker. */}
                    {completedAt && (
                        <RetentionReminderBanner
                            completedAt={completedAt}
                            retentionDays={retentionDays}
                            canChange={callerIsCreator}
                            onChangePress={() => setRetentionPickerOpen(true)}
                        />
                    )}

                    {/* Progress card */}
                    <View style={styles.progressCard}>
                        <View style={styles.amountRow}>
                            <Text style={styles.currentAmount}>{fmtGoal(goal.current_amount)}</Text>
                            <Text style={styles.targetAmount}>of {fmtGoal(goal.target_amount)}</Text>
                        </View>

                        {/* Viewer-currency hint — only shown when the viewer's
                            profile currency differs from the goal's. Eliminates
                            the silent "I think this is in $ but it's actually £"
                            surprise that triggered the multi-currency rebuild. */}
                        {viewerVsGoalDiffers && viewerHint && (
                            <Text style={styles.viewerCurrencyHint}>{viewerHint}</Text>
                        )}

                        <View style={styles.progressBarBg}>
                            <View style={[styles.progressBarFill, { width: `${percentage}%` as any }]} />
                        </View>

                        <View style={styles.progressMeta}>
                            <Text style={styles.percentageText}>{percentage}% complete</Text>
                            <View style={styles.progressMetaRight}>
                                <View style={styles.goalCurrencyBadge}>
                                    <Text style={styles.goalCurrencyBadgeText}>{goalCurrency}</Text>
                                </View>
                                {goal.target_date && (
                                    <Text style={styles.targetDateText}>
                                        🗓 {new Date(goal.target_date).toLocaleDateString(undefined, {
                                            day: 'numeric', month: 'short', year: 'numeric'
                                        })}
                                    </Text>
                                )}
                            </View>
                        </View>

                        {/* Owner only (goals UPDATE RLS is owner-only). Members
                            change their own contribution, never the shared target. */}
                        {callerIsCreator ? (
                            <EditTargetButton goalName={goal.name} onPress={() => setTargetSheetOpen(true)} />
                        ) : null}

                        {percentage >= 100 && (
                            <View style={styles.completedBanner}>
                                <Text style={styles.completedBannerText}>🎉 Goal Reached!</Text>
                            </View>
                        )}

                        {/* Tracking notice */}
                        <View style={styles.trackingNotice}>
                            <Text style={styles.trackingNoticeText}>
                                📊 Tracking only — no real money moves yet
                            </Text>
                        </View>
                    </View>

                    {/* The group plan: what's left, who has chosen a contribution,
                        whether the agreed amounts reach the date, and your part.
                        The ONE primary action for its state is in the footer. */}
                    <SharedPlanSummary
                        view={planView}
                        loading={sharedPlan.availability === 'loading'}
                        isOwner={callerIsCreator}
                        hasOwnCommitment={myCommitmentExists}
                        onOpenPlan={() => planSheetRef.current?.open('view')}
                        onAction={handlePlanAction}
                        onReviewDate={callerIsCreator ? () => setNewDateOpen(true) : undefined}
                    />

                    <SubGoalList parentGoalId={goal.id} currencySymbol={goalCurrency ?? '£'} onAddPress={() => subGoalSheetRef.current?.open()} />

                    {/* Priority — YOUR read of this shared goal. Every member
                        gets their own, so this row is not owner-gated. */}
                    <View style={styles.prioritySection}>
                        <GoalPrioritySelector
                            value={priority}
                            onChange={handlePriorityChange}
                            note={t('goal_priority_shared_note')}
                        />
                    </View>

                    {/* Subtle retention row — owner only. Server enforces ownership
                        on `set_goal_retention` too. */}
                    <RetentionInlineRow
                        currentValue={retentionDays}
                        onPress={() => setRetentionPickerOpen(true)}
                        ownerOnly={callerIsCreator}
                    />

                    {/* Invite Code (visible to all members for sharing) */}
                    {goal.invite_code && (
                        <View style={styles.inviteCodeCard}>
                            <View style={styles.inviteCodeHeader}>
                                <Text style={styles.inviteCodeLabel}>Invite Code</Text>
                                <ShareButton
                                    onPress={handleShareInvite}
                                    label="Share"
                                    accessibilityLabel="Share goal invite"
                                />
                            </View>
                            <View style={styles.inviteCodeBox}>
                                <Text style={styles.inviteCodeText} numberOfLines={1} adjustsFontSizeToFit>{goal.invite_code}</Text>
                            </View>
                            {/* CopyButton owns the copied state and reverts itself, so the
                                screen no longer tracks one. */}
                            <View style={styles.inviteCodeCopyRow}>
                                <CopyButton value={goal.invite_code} label="Copy code" />
                                <Text style={styles.inviteCodeHint}>
                                    Anyone with this code can join via Goals → Join a Goal
                                </Text>
                            </View>
                        </View>
                    )}

                    {/* Contributors */}
                    <View style={styles.section}>
                        <View style={styles.sectionHeader}>
                            <View style={styles.sectionTitleRow}>
                                <Users color="#10B981" size={16} />
                                <Text style={styles.sectionTitle}>
                                    Members ({contributors.length})
                                </Text>
                            </View>
                            <Pressable
                                onPress={() => inviteFriendsSheetRef.current?.open()}
                                style={styles.inviteChip}
                                accessibilityRole="button"
                                accessibilityLabel="Add friends to this goal"
                            >
                                <Text style={styles.inviteChipText}>+ Add friends</Text>
                            </Pressable>
                        </View>

                        <ScrollView
                            horizontal
                            directionalLockEnabled
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.contributorsRow}
                        >
                            {contributors.map((c) => (
                                <View key={c.user_id} style={styles.contributorItem}>
                                    <View style={[styles.avatar, { backgroundColor: avatarColor(c.user_id) }]}>
                                        {memberAvatars[c.user_id] ? (
                                            <Image source={{ uri: memberAvatars[c.user_id]! }} style={styles.avatarImage} />
                                        ) : (
                                            <Text style={styles.avatarInitials}>{initials(c.display_name)}</Text>
                                        )}
                                        {c.is_creator && (
                                            <View style={styles.crownBadge}>
                                                <Crown color="#F59E0B" size={10} fill="#F59E0B" />
                                            </View>
                                        )}
                                    </View>
                                    <Text style={styles.contributorName} numberOfLines={1}>
                                        {c.user_id === user?.id ? 'You' : c.display_name.split(' ')[0]}
                                    </Text>
                                    <VerifiedBadge isVerified={c.is_verified} size="sm" style={{ marginTop: 3, alignSelf: 'center' }} />
                                    <ProBadge isPro={c.is_pro} size="sm" style={{ marginTop: 3, alignSelf: 'center' }} />
                                    {callerIsCreator && !c.is_creator && (
                                        <Pressable
                                            onPress={() => handleRemoveContributor(c)}
                                            style={styles.removeBtn}
                                            hitSlop={8}
                                         accessibilityRole="button" accessibilityLabel="Remove contributor">
                                            <UserMinus color="#EF4444" size={14} />
                                        </Pressable>
                                    )}
                                </View>
                            ))}
                        </ScrollView>
                    </View>

                    {/* Contribution history */}
                    <View style={styles.section}>
                        <View style={styles.sectionHeader}>
                            <Text style={styles.sectionTitle}>Contributions</Text>
                        </View>

                        {contributions.length === 0 ? (
                            <View style={styles.emptyHistory}>
                                <Text style={styles.emptyHistoryText}>
                                    No contributions yet.{'\n'}Be the first to add to this goal!
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.historyList}>
                                {contributions.map((c) => {
                                    // Show "(typed $100)" sub-line whenever the contributor
                                    // entered the value in a different currency than the goal.
                                    const isWithdrawal = c.amount < 0;
                                    const absAmount = Math.abs(c.amount);
                                    const showSource = c.source_currency
                                        && c.source_currency !== goalCurrency
                                        && c.source_amount > 0;
                                    return (
                                        <View key={c.id} style={styles.historyRow}>
                                            <View style={[styles.historyAvatar, { backgroundColor: avatarColor(c.contributor_id) }]}>
                                                {memberAvatars[c.contributor_id] ? (
                                                    <Image source={{ uri: memberAvatars[c.contributor_id]! }} style={styles.historyAvatarImage} />
                                                ) : (
                                                    <Text style={styles.historyAvatarInitials}>{initials(c.display_name)}</Text>
                                                )}
                                            </View>
                                            <View style={styles.historyDetails}>
                                                <View style={styles.historyTopRow}>
                                                    <View style={styles.historyNameWrap}>
                                                        <Text style={styles.historyName} numberOfLines={1}>
                                                            {c.contributor_id === user?.id ? 'You' : c.display_name.split(' ')[0]}
                                                            {c.is_creator ? ' 👑' : ''}
                                                        </Text>
                                                        <VerifiedBadge isVerified={c.is_verified} size="sm" style={{ marginLeft: 6 }} />
                                                        <ProBadge isPro={c.is_pro} size="sm" style={{ marginLeft: 6 }} />
                                                    </View>
                                                    <Text style={[styles.historyAmount, isWithdrawal && styles.historyAmountNegative]}>
                                                        {contributionAmountLabel(c.amount, fmtGoal(absAmount))}
                                                    </Text>
                                                </View>
                                                {showSource && (
                                                    <Text style={styles.historySource}>
                                                        {isWithdrawal ? 'Refunded' : 'Typed'} {formatMoney(Math.abs(c.source_amount), c.source_currency)}
                                                    </Text>
                                                )}
                                                {c.note && (
                                                    <Text style={styles.historyNote}>{c.note}</Text>
                                                )}
                                                <Text style={styles.historyTime}>{timeAgo(c.created_at)}</Text>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </View>

                    {/* Danger zone — creator can delete the whole goal; a member
                        who didn't create it can leave instead. */}
                    <View style={styles.dangerZone}>
                        {callerIsCreator ? (
                            <DeleteButton
                                onPress={handleDeleteGoal}
                                label="Delete goal"
                                accessibilityLabel={`${translateUiString('Delete')} ${goal.name}`}
                            />
                        ) : (
                            <Pressable
                                style={styles.dangerBtn}
                                onPress={handleLeaveGoal}
                                accessibilityRole="button"
                                accessibilityLabel={`${translateUiString('Leave')} ${goal.name}`}
                            >
                                <LogOut color="#EF4444" size={18} />
                                <Text style={styles.dangerBtnText}>Leave goal</Text>
                            </Pressable>
                        )}
                    </View>

                    {/* Bottom padding so content clears the footer */}
                    <View style={{ height: 100 }} />
                </ScrollView>

                {/* ── Fixed footer: Add / Withdraw ── */}
                <View style={styles.footer}>
                    {/* The screen's ONE primary action, from the viewer's own state:
                        Choose my contribution / Review contribution / Add contribution.
                        A reached goal asks for nothing more. */}
                    {planView.primary && !isCompleted ? (
                        <Pressable
                            ph-label={`goal.shared_plan.footer.${planView.primary.id}`}
                            style={[styles.addContributionBtn, styles.footerHalfBtn]}
                            onPress={() => handlePlanAction(planView.primary!.id)}
                            accessibilityRole="button"
                        >
                            <Text style={styles.addContributionBtnText}>{planView.primary.label}</Text>
                        </Pressable>
                    ) : null}
                    <Pressable
                        style={[
                            styles.withdrawContributionBtn,
                            styles.footerHalfBtn,
                            mySharedWithdrawable <= 0 && styles.footerBtnDisabled,
                        ]}
                        onPress={() => withdrawModalRef.current?.open()}
                        disabled={mySharedWithdrawable <= 0}
                        accessibilityRole="button"
                        accessibilityLabel="Withdraw your own shared goal contributions"
                    >
                        <ArrowDownToLine color="#10B981" size={16} />
                        <Text style={styles.withdrawContributionBtnText}>Withdraw</Text>
                    </Pressable>
                </View>

                <GoalWithdrawModal
                    ref={withdrawModalRef}
                    mode="shared"
                    goalName={goal.name}
                    goalEmoji={goal.emoji}
                    goalCurrentAmount={goal.current_amount}
                    currencyCode={goalCurrency}
                    currencySymbol={goalCurrencyMeta.symbol}
                    contributions={myContributions}
                    onWithdrawFree={handleSharedWithdrawFree}
                    onUndoContribution={handleSharedUndoRow}
                />

                {user?.id ? (
                    <SharedPlanSheet
                        ref={planSheetRef}
                        goal={{ id: goal.id, name: goal.name, emoji: goal.emoji, currency: goalCurrency }}
                        viewerId={user.id}
                        plan={sharedPlan.plan}
                        planInput={sharedPlan.planInput}
                        names={memberNames}
                        todayKey={sharedPlan.todayKey}
                        share={sharedPlan.share}
                        end={sharedPlan.end}
                        snooze={sharedPlan.snooze}
                        newRequestId={sharedPlan.newRequestId}
                        onPrivateHelp={() => {
                            // Private 1:1 Atlas. Only shared goal facts go in; the
                            // sheet keeps the member's draft for when they return.
                            router.push({
                                pathname: '/assistant/atlas',
                                params: {
                                    ask: privateSharedContributionAsk({
                                        goalName: goal.name,
                                        currency: goalCurrency,
                                        remaining: Math.max(0, goal.target_amount - goal.current_amount),
                                        targetDate: goal.target_date,
                                    }),
                                    sharedGoalId: goal.id,
                                },
                            } as never);
                        }}
                        onAskGroup={() => {
                            planSheetRef.current?.close();
                            router.navigate(sharedGoalChatDraftRoute(goal.id, sharedGoalPlanReviewAsk(goal.name)) as never);
                        }}
                    />
                ) : null}

                {/* Owner only (goals UPDATE RLS is owner-only): move the date.
                    Members change their own contribution, never the target. */}
                {callerIsCreator ? (
                    <GoalNewDateSheet
                        goal={newDateOpen ? ({ id: goal.id, name: goal.name, emoji: goal.emoji } as unknown as Goal) : null}
                        onClose={() => { setNewDateOpen(false); void loadDetail(true); }}
                    />
                ) : null}

                {callerIsCreator ? (
                    <GoalTargetSheet
                        goal={targetSheetOpen ? {
                            id: goal.id,
                            name: goal.name,
                            emoji: goal.emoji,
                            target_amount: goal.target_amount,
                            current_amount: goal.current_amount,
                            currency: goalCurrency,
                            retentionDays,
                        } : null}
                        onClose={() => setTargetSheetOpen(false)}
                        onSaved={(res) => {
                            setGoal((prev) => prev ? {
                                ...prev,
                                target_amount: res.targetAmount,
                                current_amount: res.currentAmount,
                            } : prev);
                            // The retention banner reads its own completedAt (loadRetention),
                            // which loadDetail never refreshes: take the trigger's answer
                            // so reaching/reopening shows or clears the countdown at once.
                            setCompletedAt(res.completedAt);
                            // Members, plan and contributors re-read in the background.
                            void loadDetail(true, true);
                        }}
                    />
                ) : null}

                <InviteFriendsToGoalSheet
                    ref={inviteFriendsSheetRef}
                    goalId={goal.id}
                    goalName={goal.name}
                    existingMemberIds={contributors.map((c) => c.user_id)}
                />

                {/* Retention picker — owner only. Mounted unconditionally so
                    visibility is toggled in-place, but the inline row hides
                    itself for non-owners so they can never reach this UI. */}
                <RetentionPickerModal
                    visible={retentionPickerOpen}
                    currentValue={retentionDays}
                    onSelect={handleRetentionSelect}
                    onClose={() => setRetentionPickerOpen(false)}
                />

                {/* ── Add Contribution Bottom Sheet ── */}
                <BottomSheet
                    ref={addSheetRef}
                    index={-1}
                    snapPoints={['52%']}
                    enablePanDownToClose
                    backgroundStyle={styles.sheetBg}
                    handleIndicatorStyle={styles.sheetHandle}
                    keyboardBehavior="interactive"
                    keyboardBlurBehavior="restore"
                    android_keyboardInputMode="adjustResize"
                >
                    <BottomSheetScrollView
                        contentContainerStyle={styles.sheetContent}
                        keyboardShouldPersistTaps="handled"
                    >
                        <View style={styles.sheetHeader}>
                            <Text style={styles.sheetTitle}>Add Contribution</Text>
                            <Pressable
                                onPress={() => { Keyboard.dismiss(); addSheetRef.current?.close(); }}
                                style={styles.sheetCancelBtn}
                            >
                                <Text style={styles.sheetCancelText}>Cancel</Text>
                            </Pressable>
                        </View>

                        <Text style={styles.sheetGoalName} translate={false}>{goal.emoji} {goal.name}</Text>

                        {/* Amount */}
                        <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>Amount</Text>
                            <View style={styles.inputWithPrefix}>
                                <Text style={styles.inputPrefix}>{entryCurrencyMeta?.symbol ?? entryCurrency}</Text>
                                <BottomSheetTextInput
                                    style={[styles.input, styles.inputPrefixed]}
                                    placeholder={translateUiString("0.00")}
                                    placeholderTextColor="#666666"
                                    value={amount}
                                    onChangeText={setAmount}
                                    keyboardType="decimal-pad"
                                    returnKeyType="next"
                                />
                            </View>

                            {/* Currency toggle — only shown when the viewer's
                                profile currency differs from the goal's, so
                                same-region users don't see needless UI. */}
                            {viewerVsGoalDiffers && (
                                <View style={styles.currencyToggleRow}>
                                    <Pressable
                                        style={[
                                            styles.currencyToggleBtn,
                                            entryCurrency === viewerCurrency && styles.currencyToggleBtnActive,
                                        ]}
                                        onPress={() => setEntryCurrency(viewerCurrency)}
                                        accessibilityRole="button"
                                        accessibilityLabel={`${translateUiString('Enter amount in your currency,')} ${viewerCurrency}`}
                                    >
                                        <Text
                                            style={[
                                                styles.currencyToggleText,
                                                entryCurrency === viewerCurrency && styles.currencyToggleTextActive,
                                            ]}
                                        >
                                            In {viewerCurrency} (yours)
                                        </Text>
                                    </Pressable>
                                    <Pressable
                                        style={[
                                            styles.currencyToggleBtn,
                                            entryCurrency === goalCurrency && styles.currencyToggleBtnActive,
                                        ]}
                                        onPress={() => setEntryCurrency(goalCurrency)}
                                        accessibilityRole="button"
                                        accessibilityLabel={`${translateUiString('Enter amount in goal currency,')} ${goalCurrency}`}
                                    >
                                        <Text
                                            style={[
                                                styles.currencyToggleText,
                                                entryCurrency === goalCurrency && styles.currencyToggleTextActive,
                                            ]}
                                        >
                                            In {goalCurrency} (goal)
                                        </Text>
                                    </Pressable>
                                </View>
                            )}

                            {/* Live converted preview — runs when the entered
                                currency != goal currency, so the contributor
                                always knows what their typed amount becomes
                                on the goal total before they confirm. */}
                            {isCrossCurrency && (
                                <View style={styles.conversionPreview}>
                                    {rateLoading ? (
                                        <Text style={styles.conversionPreviewText}>
                                            Looking up {entryCurrency} → {goalCurrency} rate…
                                        </Text>
                                    ) : rateError ? (
                                        <Text style={[styles.conversionPreviewText, styles.conversionPreviewError]}>
                                            ⚠️ Couldn't fetch the {entryCurrency} → {goalCurrency} rate. Check your connection or switch the input above to {goalCurrency}.
                                        </Text>
                                    ) : previewGoalAmount !== null && liveRate !== null ? (
                                        <Text style={styles.conversionPreviewText}>
                                            ≈ {fmtGoal(previewGoalAmount)} added to goal{'\n'}
                                            <Text style={styles.conversionRateText}>
                                                Rate: 1 {entryCurrency} = {liveRate.toFixed(4)} {goalCurrency}
                                            </Text>
                                        </Text>
                                    ) : (
                                        <Text style={styles.conversionPreviewText}>
                                            Enter an amount to see the {goalCurrency} equivalent.
                                        </Text>
                                    )}
                                </View>
                            )}
                        </View>

                        {/* Note (optional) */}
                        <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>Note (optional)</Text>
                            <BottomSheetTextInput
                                style={styles.input}
                                placeholder={translateUiString("e.g. Monthly savings")}
                                placeholderTextColor="#666666"
                                value={note}
                                onChangeText={setNote}
                                returnKeyType="done"
                                onSubmitEditing={() => Keyboard.dismiss()}
                                maxLength={80}
                            />
                        </View>

                        {/* Tracking notice */}
                        <View style={styles.sheetTrackingNotice}>
                            <Text style={styles.sheetTrackingText}>
                                {isCrossCurrency
                                    ? `📊 We'll convert ${entryCurrencyMeta?.code ?? entryCurrency} → ${goalCurrencyMeta?.code ?? goalCurrency} at today's rate, log the contribution against the goal, and record the spend in your wallet.`
                                    : '📊 This records a contribution for tracking. It will also log as an expense in your own transactions.'}
                            </Text>
                        </View>

                        {/* Sub-goal earmark picker (Phase 02 D-18) — shown when sub-goals exist. */}
                        <SubGoalPicker
                            subGoals={subGoals}
                            value={selectedSubGoalId}
                            onChange={setSelectedSubGoalId}
                        />

                        <Pressable
                            style={[styles.submitBtn, (submitting || (isCrossCurrency && rateError)) && styles.submitBtnDisabled]}
                            onPress={handleAddContribution}
                            disabled={submitting || (isCrossCurrency && rateError)}
                        >
                            {submitting ? (
                                <ActivityIndicator color="#000000" />
                            ) : (
                                <Text style={styles.submitBtnText}>Confirm Contribution</Text>
                            )}
                        </Pressable>
                    </BottomSheetScrollView>
                </BottomSheet>

                {/* Sub-goal create sheet — lifted to root so its absolute */}
                {/* positioning overlays the screen, not the SubGoalList container. */}
                <SubGoalBottomSheet ref={subGoalSheetRef} parentGoalId={goal.id} currencySymbol={goalCurrency ?? '£'} currencyCode={goalCurrency} />

                {/* Done bar lives outside <BottomSheet> so its absolute */}
                {/* positioning pins to the screen root, not the sheet portal. */}

                <GoalReachedCelebration
                    visible={!!goalReachedName}
                    goalName={goalReachedName}
                    onDone={() => setGoalReachedName(null)}
                />
        </SafeAreaView>
    );
}

// ── Personal goal detail ─────────────────────────────────────────────────────

/**
 * Personal goal detail screen — owner-only, non-shared goals.
 *
 * Implements spec section 2.3: reuses the goal header/progress card, adds an
 * "Add Savings" + "Withdraw" button row, and renders a "Saved entries" list
 * beneath the progress card with per-row undo.
 *
 * Saves go through `add_personal_goal_savings` RPC (reversible). Withdrawals
 * go through `withdraw_personal_goal` RPC with either free-amount or
 * single-row mode.
 */
interface PersonalGoalRow {
    id: string;
    user_id: string;
    name: string;
    emoji: string;
    target_amount: number;
    current_amount: number;
    target_date: string | null;
    created_at: string;
    is_top_goal: boolean;
    currency_code: CurrencyCode;
    /** Days lingering after completion. NULL = forever. Default 30 server-side. */
    retention_after_completion_days?: RetentionDays;
    /** ISO timestamp when target was first reached; null while still saving. */
    completed_at?: string | null;
    /** High/medium/low. Personal goals always read it straight off the row. */
    priority: GoalPriority;
}

function PersonalGoalDetailScreen({ goalId, onBack }: { goalId: string; onBack: () => void }) {
    const { user, username: myUsername, nickname: myNickname } = useAuth();
    const { t } = useTranslation();
    const router = useRouter();
    const { currencyCode: viewerCurrency } = useCurrency();
    const viewerCurrencyMeta = SUPPORTED_CURRENCIES[viewerCurrency];
    const { withdraw: withdrawParam } = useLocalSearchParams<{ withdraw?: string }>();

    const [goalRow, setGoalRow] = useState<PersonalGoalRow | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Save sheet state
    const addSheetRef = useRef<BottomSheet>(null);
    const subGoalSheetRef = useRef<SubGoalBottomSheetRef>(null);
    const [saveAmount, setSaveAmount] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Withdraw modal
    const withdrawModalRef = useRef<GoalWithdrawModalRef>(null);
    const personalAutoOpenedRef = useRef(false);

    // Shown when a free user taps "Make shared" — shared goals are Pro.
    const [paywallVisible, setPaywallVisible] = useState(false);

    const {
        contributions,
        withdrawals,
        contributionsError,
        refetch: refetchContributions,
        saveToGoal,
        withdrawFree,
        undoContribution,
    } = useGoalWithdrawals(goalId);

    // ── Goal coach (lib/goalCoach) ──────────────────────────────────────────
    const planSheetRef = useRef<GoalPlanSheetRef>(null);
    // One request id per opening of the Add Savings review: a retry of the same
    // tap (lost response, double tap) can never record the money twice.
    const saveRequestIdRef = useRef<string | null>(null);
    // Which coach state opened the review, for analytics; null = manual.
    const saveOpenedFromRef = useRef<string | null>(null);
    // The saved total the review showed, so a change before confirming is surfaced.
    const reviewedTotalRef = useRef<number | null>(null);
    const [saveNotice, setSaveNotice] = useState<string | null>(null);
    const [fxPreview, setFxPreview] = useState<{ goalAmount: number } | 'failed' | null>(null);

    // Sub-goal earmark (Phase 02 D-18) — applies to personal goals too if they
    // have sub-goals. The hook returns an empty array if there are none.
    const { subGoals: personalSubGoals } = useSubGoals(goalId ?? null);
    const [selectedSubGoalId, setSelectedSubGoalId] = useState<string | null>(null);

    // Retention picker state. Personal goals are always single-owner so the
    // current user is always allowed to change this.
    const [retentionPickerOpen, setRetentionPickerOpen] = useState(false);
    // Edit target sheet (components/GoalTargetSheet). Personal goals are owner-only.
    const [targetSheetOpen, setTargetSheetOpen] = useState(false);
    // Name of the goal that JUST hit its target → drives the B6 celebration overlay (personal screen).
    const [goalReachedName, setGoalReachedName] = useState<string | null>(null);

    // Auto-open the withdraw modal when the goals list deep-links with ?withdraw=1
    useEffect(() => {
        if (personalAutoOpenedRef.current) return;
        if (withdrawParam !== '1') return;
        if (!goalRow?.id) return;
        personalAutoOpenedRef.current = true;
        const t = setTimeout(() => withdrawModalRef.current?.open(), 250);
        return () => clearTimeout(t);
    }, [withdrawParam, goalRow?.id]);

    // `silent` = background refresh (focus regain, cross-screen change
    // notification) — never flashes the loading skeleton or refresh spinner.
    const loadGoal = useCallback(async (isRefreshing = false, silent = false) => {
        if (!goalId || !user?.id) return;
        if (!silent) {
            if (isRefreshing) setRefreshing(true);
            else setLoading(true);
        }

        try {
            const BASE_COLUMNS = 'id, user_id, name, emoji, target_amount, current_amount, currency_code, target_date, created_at, is_top_goal, retention_after_completion_days, completed_at';

            // Dynamic column list, so the row type is declared rather than
            // inferred (supabase-js can only infer from a literal select).
            type GoalDetailRow = {
                id: string;
                user_id: string;
                name: string | null;
                emoji: string | null;
                target_amount: number | string | null;
                current_amount: number | string | null;
                currency_code: string | null;
                target_date: string | null;
                created_at: string;
                is_top_goal: boolean | null;
                retention_after_completion_days?: number | null;
                completed_at?: string | null;
                priority?: string | null;
            };

            const loadRow = async (columns: string) => {
                const res = await supabase
                    .from('goals')
                    .select(columns)
                    .eq('id', goalId)
                    .eq('user_id', user.id)
                    .maybeSingle();
                return { data: res.data as GoalDetailRow | null, error: res.error };
            };

            let { data, error } = await loadRow(withPriorityColumn(BASE_COLUMNS));
            // Pre-migration DBs have no `priority` column — retry without it
            // rather than telling the user their goal can't be loaded.
            if (isMissingPriorityColumn(error)) {
                ({ data, error } = await loadRow(BASE_COLUMNS));
            }

            if (error || !data) {
                if (silent) return;
                console.error('[goal-withdraw-failed] load personal goal', error);
                Alert.alert('Error', 'Could not load this goal.');
                onBack();
                return;
            }

            setGoalRow({
                id: data.id,
                user_id: data.user_id,
                name: data.name || 'Untitled Goal',
                emoji: data.emoji || '🎯',
                target_amount: Number(data.target_amount) || 0,
                current_amount: Number(data.current_amount) || 0,
                currency_code: (data.currency_code || viewerCurrency) as CurrencyCode,
                target_date: data.target_date,
                created_at: data.created_at,
                is_top_goal: !!data.is_top_goal,
                retention_after_completion_days:
                    (data as { retention_after_completion_days?: number | null }).retention_after_completion_days as RetentionDays | undefined,
                completed_at:
                    (data as { completed_at?: string | null }).completed_at ?? null,
                priority: coerceGoalPriority((data as { priority?: string | null }).priority),
            });
        } finally {
            if (!silent) {
                setLoading(false);
                setRefreshing(false);
            }
        }
    }, [goalId, user?.id, onBack, viewerCurrency]);

    useEffect(() => { loadGoal(); }, [loadGoal]);

    /**
     * Change this goal's priority. Optimistic so the segmented control responds
     * instantly; reverts and tells the user if the write fails, because a
     * silently-wrong priority would quietly re-route their spare money.
     */
    const handlePriorityChange = useCallback(async (next: GoalPriority) => {
        if (!goalRow || !user?.id) return;
        const previous = goalRow.priority;
        if (previous === next) return;

        setGoalRow((row) => (row ? { ...row, priority: next } : row));

        const ok = await setGoalPriority({ id: goalRow.id, is_shared: false }, next, user.id);
        if (!ok) {
            setGoalRow((row) => (row ? { ...row, priority: previous } : row));
            Alert.alert(t('goal_priority_update_failed'));
            return;
        }

        Analytics.goalPrioritySet({ priority: next, surface: 'goal_detail', at_creation: false });
        Analytics.goalPriorityChanged({ from: previous, to: next, surface: 'goal_detail' });
        emitGoalsChanged({ reason: 'updated', goalId: goalRow.id });
    }, [goalRow, user?.id, t]);

    // U1(a): cross-screen change notifications — silent refresh, no spinner flash.
    useEffect(() => {
        const sub = DeviceEventEmitter.addListener(GOALS_CHANGED_EVENT, () => {
            loadGoal(false, true);
        });
        return () => sub.remove();
    }, [loadGoal]);

    // U1(b): silent refetch on focus regain (e.g. returning from chat/journal).
    useFocusEffect(
        useCallback(() => {
            loadGoal(false, true);
        }, [loadGoal])
    );

    const handlePersonalRetentionSelect = useCallback(async (value: RetentionDays) => {
        if (!goalRow?.id) return;
        setRetentionPickerOpen(false);
        const ok = await setGoalRetention(goalRow.id, value);
        if (!ok) {
            Alert.alert('Could not update', 'Failed to change auto-archive setting. Please try again.');
            return;
        }
        await loadGoal(true);
    }, [goalRow?.id, loadGoal]);

    const handleAddSavings = async () => {
        if (!goalRow || submitting) return;
        // The typed amount is in the WALLET currency (saveToGoal converts it).
        const value = parseMoneyInput(saveAmount, viewerCurrency);
        if (isNaN(value) || value <= 0) {
            Alert.alert('Invalid Amount', 'Please enter an amount greater than zero.');
            return;
        }

        Keyboard.dismiss();
        setSubmitting(true);
        try {
            // Revalidate before confirming: if the saved total changed since the
            // review opened (another device, an undo), show the new figure first.
            const fresh = await supabase
                .from('goals')
                .select('current_amount')
                .eq('id', goalRow.id)
                .eq('user_id', user?.id ?? '')
                .maybeSingle();
            const freshTotal = fresh.data ? Number(fresh.data.current_amount) || 0 : null;
            if (freshTotal != null && reviewedTotalRef.current != null
                && Math.abs(freshTotal - reviewedTotalRef.current) > 0.0005) {
                reviewedTotalRef.current = freshTotal;
                setGoalRow((row) => (row ? { ...row, current_amount: freshTotal } : row));
                setSaveNotice(fillTokens(translateUiString('This goal now has {amount} saved. Check the amount and tap again.'), {
                    '{amount}': fmt(freshTotal),
                }));
                return;
            }

            const previousTotal = freshTotal ?? goalRow.current_amount;
            const requestId = saveRequestIdRef.current ?? (saveRequestIdRef.current = coach.newRequestId());
            const res = await saveToGoal(goalRow.id, value, { name: goalRow.name, emoji: goalRow.emoji }, { requestId });
            if (!res.success) {
                // Keep the request id: retrying this same review cannot double-record.
                Alert.alert('Could not save', res.message || 'Please try again.');
                return;
            }
            saveRequestIdRef.current = null;
            // The goal-currency amount that actually landed (the legacy path
            // reports only the new total).
            const recorded = res.recorded_amount
                ?? (res.new_total != null ? roundMoney(res.new_total - previousTotal, personalGoalCurrency) : value);
            coach.markRecorded({ amount: recorded, previousTotal, contributionId: res.contribution_id });
            if (saveOpenedFromRef.current) {
                const plan = coach.plan;
                Analytics.goalCoachContributionConfirmed({
                    state: saveOpenedFromRef.current,
                    matched_plan: !!plan && Math.abs(recorded - plan.amount) < 0.005,
                    occasion: contributions.length > 0 ? 'repeat' : 'first',
                    amount_bucket: amountBucket(value),
                });
            }

            // Earmark follow-up (Phase 02 D-18). The add_personal_goal_savings
            // RPC returns contribution_id; we update sub_goal_id directly,
            // guarded by trg_goal_contributions_sub_goal_followup
            // (60s window + contributor-only + same-parent check).
            if (selectedSubGoalId && res.contribution_id) {
                const { error: followupErr } = await supabase
                    .from('goal_contributions')
                    .update({ sub_goal_id: selectedSubGoalId })
                    .eq('id', res.contribution_id);
                if (followupErr) {
                    console.warn('Earmark follow-up failed (personal):', followupErr.message);
                }
            }

            await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            const newTotal = res.new_total ?? goalRow.current_amount + value;
            const justReached =
                goalRow.target_amount > 0
                && goalRow.current_amount < goalRow.target_amount
                && newTotal >= goalRow.target_amount;

            setSaveAmount('');
            setSelectedSubGoalId(null);
            addSheetRef.current?.close();

            if (justReached) {
                await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                setGoalReachedName(goalRow.name);
                setTimeout(() => { maybeRequestReview('goal_completed').catch(() => {}); }, 2000);
                // Peak-emotion referral ask (growth plan #6) — offset past the
                // review prompt; only when the user has a shareable username.
                if (myUsername) {
                    setTimeout(() => {
                        Alert.alert(
                            translateUiString('Goal smashed! 🎉'),
                            translateUiString("Save towards a goal together."),
                            [
                                { text: translateUiString('Not now'), style: 'cancel' },
                                { text: translateUiString('Invite a friend'), onPress: () => { void shareInvite(myUsername, myNickname, 'goal_completed'); } },
                            ],
                        );
                    }, 2800);
                }
            }

            emitGoalsChanged({ reason: 'updated', goalId: goalRow.id });
            await loadGoal(true);
        } finally {
            setSubmitting(false);
        }
    };

    const handleWithdrawFree = async (amount: number): Promise<boolean> => {
        if (!goalRow) return false;
        const res = await withdrawFree(goalRow.id, amount, { name: goalRow.name });
        if (!res.success) {
            Alert.alert(
                'Withdraw Failed',
                res.message || (res.error === 'insufficient_available'
                    ? 'Older saves from before this feature shipped cannot be undone.'
                    : 'Please try again.'),
            );
            return false;
        }
        emitGoalsChanged({ reason: 'updated', goalId: goalRow.id });
        await loadGoal(true);
        return true;
    };

    const handleUndoRow = async (contributionId: string): Promise<boolean> => {
        if (!goalRow) return false;
        const res = await undoContribution(goalRow.id, contributionId, { name: goalRow.name });
        if (!res.success) {
            Alert.alert('Undo Failed', res.message || 'Please try again.');
            return false;
        }
        emitGoalsChanged({ reason: 'updated', goalId: goalRow.id });
        await loadGoal(true);
        await refetchContributions();
        return true;
    };

    const percentage = goalRow
        ? Math.min(100, Math.round((goalRow.current_amount / Math.max(goalRow.target_amount, 1)) * 100))
        : 0;

    const fmt = useCallback(
        (n: number) => formatMoney(n, (goalRow?.currency_code || viewerCurrency) as CurrencyCode),
        [goalRow?.currency_code, viewerCurrency],
    );

    // Personal goals are always single-owner, so the viewer can always delete.
    const handleDeleteGoal = () => {
        if (!goalRow || !user) return;
        Alert.alert(
            'Delete goal?',
            `Delete "${goalRow.name}"? This removes the goal and its saved-entry history. This cannot be undone.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        const { error } = await supabase
                            .from('goals')
                            .delete()
                            .eq('id', goalRow.id)
                            .eq('user_id', user.id);
                        if (error) {
                            Alert.alert('Could not delete', error.message || 'Please try again.');
                            return;
                        }
                        emitGoalsChanged({ reason: 'deleted', goalId: goalRow.id });
                        emitDashboardInvalidate('goal-deleted');
                        onBack();
                    },
                },
            ],
        );
    };

    // Active (un-withdrawn) contributions shown inline in the saved-entries list.
    const activeContributions = useMemo(
        () => contributions.filter((c) => (c.amount || 0) - (c.withdrawn_amount || 0) > 0),
        [contributions],
    );

    const coachGoal = useMemo<CoachGoal | null>(() => (goalRow ? {
        id: goalRow.id,
        target_amount: goalRow.target_amount,
        current_amount: goalRow.current_amount,
        target_date: goalRow.target_date,
        currency: goalRow.currency_code || viewerCurrency,
        completed_at: goalRow.completed_at,
        is_shared: false,
    } : null), [goalRow, viewerCurrency]);
    const coachActivity = useMemo(
        // Net of undo/withdrawals (coachActivityFrom).
        () => (contributionsError ? null : coachActivityFrom(contributions)),
        [contributions, contributionsError],
    );
    const coach = useGoalCoach(user?.id, coachGoal, coachActivity);
    const coachNote = useGoalCoachNote(user?.id, goalRow?.id, coach.view, coach.plan, false);

    // Eligible exposure, once per goal per session (no names or amounts).
    useEffect(() => {
        if (!user?.id || !goalRow?.id || !coach.view) return;
        if (!claimCoachExposure(user.id, goalRow.id)) return;
        Analytics.goalCoachShown({
            state: coach.view.state,
            has_plan: !!coach.plan,
            capacity: coach.capacity.status,
            is_shared: false,
        });
    }, [user?.id, goalRow?.id, coach.view, coach.plan, coach.capacity.status]);

    const openAddSavings = useCallback((prefill: number | null, openedFrom: string | null) => {
        if (!goalRow) return;
        // Free Pro (the 14-day pilot): a contribution is new work, so once the free days are
        // over (or before they start) the one right screen opens instead of the save panel.
        if (accessBlocks('coreWrite')) {
            openAccessFor('goal_contribution');
            return;
        }
        saveRequestIdRef.current = coach.newRequestId();
        saveOpenedFromRef.current = openedFrom;
        reviewedTotalRef.current = goalRow.current_amount;
        setSaveNotice(null);
        setFxPreview(null);
        // A plan amount is in the GOAL's currency; the field takes the wallet
        // currency. Only prefill when they are the same, never relabel.
        setSaveAmount(prefill && prefill > 0 && (goalRow.currency_code || viewerCurrency) === viewerCurrency
            ? String(prefill)
            : '');
        setSelectedSubGoalId(null);
        addSheetRef.current?.expand();
    }, [goalRow, viewerCurrency, coach]);

    const handleCoachAction = useCallback((id: CoachActionId) => {
        const state = coach.view?.state ?? 'unknown';
        const openSheet = (mode: PlanSheetMode) => planSheetRef.current?.open(mode);
        switch (id) {
            case 'review_plan': return openSheet('review');
            case 'set_amount': return openSheet('set');
            case 'review_goal': return openSheet('revise');
            case 'adjust_plan':
                return openSheet(state === 'plan_due' || state === 'plan_not_recorded' || state === 'plan_tight' ? 'tight' : 'adjust');
            case 'update_money': return router.push('/profile/income' as never);
            case 'snooze':
                void coach.snooze().then((ok) => {
                    if (ok) Analytics.goalPlanSnoozed({ state });
                    else Alert.alert(translateUiString('Couldn’t update the plan'), translateUiString('Please try again.'));
                });
                return;
            case 'review_contribution': {
                const facts = coach.view?.facts;
                const due = facts?.plan ? Math.min(facts.plan.amountMinor, facts.remainingMinor) : 0;
                return openAddSavings(due > 0 && facts ? toMajor(due, facts.currency) : null, state);
            }
            case 'add_savings':
                return openAddSavings(null, state);
        }
    }, [coach, openAddSavings, router]);

    // Converted-amount preview when the wallet and goal currencies differ.
    useEffect(() => {
        if (!goalRow) return;
        const goalCur = goalRow.currency_code || viewerCurrency;
        const typed = parseMoneyInput(saveAmount, viewerCurrency);
        if (goalCur === viewerCurrency || !(typed > 0)) {
            setFxPreview(null);
            return;
        }
        let cancelled = false;
        const timer = setTimeout(async () => {
            const conv = await convertAmount(typed, viewerCurrency, goalCur);
            if (!cancelled) setFxPreview(conv ? { goalAmount: conv.converted } : 'failed');
        }, 300);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [saveAmount, goalRow, viewerCurrency]);

    const personalActivity = useMemo(() => {
        const deposits = contributions.map(c => ({
            id: `deposit-${c.id}`,
            type: 'deposit' as const,
            amount: c.amount,
            created_at: c.created_at,
        }));
        const refunds = withdrawals.map(w => ({
            id: `withdraw-${w.id}`,
            type: 'withdrawal' as const,
            amount: w.amount,
            created_at: w.created_at,
        }));
        return [...deposits, ...refunds]
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }, [contributions, withdrawals]);

    if (loading || !goalRow) {
        return <GoalDetailSkeleton />;
    }
    const personalGoalCurrency = goalRow.currency_code || viewerCurrency;
    const sameCurrency = personalGoalCurrency === viewerCurrency;
    const personalGoalCurrencyMeta = SUPPORTED_CURRENCIES[personalGoalCurrency] || viewerCurrencyMeta;

    return (
        <SafeAreaView style={styles.container} edges={[]}>
                <View style={styles.header}>
                    <Pressable style={styles.backBtn} onPress={onBack} accessibilityRole="button" accessibilityLabel="Go back">
                        <ChevronLeft color="#FFFFFF" size={28} />
                    </Pressable>
                    <View style={styles.headerCenter}>
                        <Text style={styles.headerEmoji}>{goalRow.emoji}</Text>
                        <Text style={styles.headerTitle} numberOfLines={1}>{goalRow.name}</Text>
                    </View>
                    {/* Goal journal — notes, photos, and documents for this goal.
                        Same 44×44 footprint as the shared-goal share button so the
                        title stays centred. */}
                    <Pressable
                        style={styles.shareBtn}
                        onPress={() => router.push(`/goal-journal/${goalId}` as never)}
                        accessibilityRole="button"
                        accessibilityLabel="Open goal journal"
                    >
                        <NotebookPen color="#10B981" size={22} />
                    </Pressable>
                </View>

                <ScrollView
                    style={{ flex: 1 }}
                    contentContainerStyle={styles.scrollContent}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => { void coach.refresh(); void loadGoal(true); }}
                            tintColor="#10B981"
                            colors={['#10B981']}
                        />
                    }
                >
                    {/* Completion / retention reminder banner. Owner is always
                        the current user on personal goals. */}
                    {goalRow.completed_at && (
                        <RetentionReminderBanner
                            completedAt={goalRow.completed_at}
                            retentionDays={
                                goalRow.retention_after_completion_days === undefined
                                    ? 30
                                    : goalRow.retention_after_completion_days
                            }
                            canChange
                            onChangePress={() => setRetentionPickerOpen(true)}
                        />
                    )}

                    <View style={styles.progressCard}>
                        <View style={styles.amountRow}>
                            <Text style={styles.currentAmount}>{fmt(goalRow.current_amount)}</Text>
                            <Text style={styles.targetAmount}>of {fmt(goalRow.target_amount)}</Text>
                        </View>

                        <View style={styles.progressBarBg}>
                            <View style={[styles.progressBarFill, { width: `${percentage}%` as any }]} />
                        </View>

                        <View style={styles.progressMeta}>
                            <Text style={styles.percentageText}>{percentage}% complete</Text>
                            <View style={styles.progressMetaRight}>
                                <View style={styles.goalCurrencyBadge}>
                                    <Text style={styles.goalCurrencyBadgeText}>{personalGoalCurrency}</Text>
                                </View>
                                {goalRow.target_date && (
                                    <Text style={styles.targetDateText}>
                                        🗓 {new Date(goalRow.target_date).toLocaleDateString(undefined, {
                                            day: 'numeric', month: 'short', year: 'numeric',
                                        })}
                                    </Text>
                                )}
                            </View>
                        </View>

                        {/* Change the target in place: labelled and outlined, so the
                            coach below keeps the one filled action. */}
                        <EditTargetButton
                            goalName={goalRow.name}
                            onPress={() => setTargetSheetOpen(true)}
                        />

                        {percentage >= 100 && (
                            <View style={styles.completedBanner}>
                                <Text style={styles.completedBannerText}>🎉 Goal Reached!</Text>
                            </View>
                        )}

                        <View style={styles.trackingNotice}>
                            <Text style={styles.trackingNoticeText}>
                                📊 Tracking only — no real money moves
                            </Text>
                        </View>
                    </View>

                    <GoalCoachSection
                        view={coach.view}
                        note={coachNote}
                        capacity={coach.capacity}
                        currency={personalGoalCurrency}
                        availability={coach.availability}
                        onAction={handleCoachAction}
                    />

                    <SubGoalList parentGoalId={goalRow.id} currencySymbol={personalGoalCurrencyMeta.symbol} onAddPress={() => subGoalSheetRef.current?.open()} />

                    {/* Goal journal entry point — also reachable from the header
                        icon, but a labelled row makes the feature discoverable. */}
                    <Pressable
                        style={personalStyles.journalRow}
                        onPress={() => router.push(`/goal-journal/${goalId}` as never)}
                        accessibilityRole="button"
                        accessibilityLabel="Open goal journal"
                    >
                        <View style={personalStyles.journalIconChip}>
                            <NotebookPen color="#10B981" size={18} />
                        </View>
                        <View style={{ flex: 1 }}>
                            <Text style={personalStyles.journalTitle}>Goal journal</Text>
                            <Text style={personalStyles.journalHint}>
                                Save notes, tickets, bookings and documents for this goal.
                            </Text>
                        </View>
                        <ChevronRight color="#6B7280" size={18} />
                    </Pressable>

                    {/* Priority — editable any time, not just at creation. */}
                    <View style={personalStyles.prioritySection}>
                        <GoalPrioritySelector
                            value={goalRow.priority}
                            onChange={handlePriorityChange}
                        />
                    </View>

                    {/* Subtle retention row. Owner is implicit for personal goals. */}
                    <RetentionInlineRow
                        currentValue={
                            goalRow.retention_after_completion_days === undefined
                                ? 30
                                : goalRow.retention_after_completion_days
                        }
                        onPress={() => setRetentionPickerOpen(true)}
                        ownerOnly
                    />

                    {/* Add savings + Withdraw. The coach section above owns the one
                        filled action; these stay outlined so nothing competes with
                        it. Add savings hides when the coach's action already is it. */}
                    <View style={personalStyles.actionRow}>
                        {coach.view?.primary?.id !== 'add_savings' && coach.view?.primary?.id !== 'review_contribution' ? (
                            <Pressable
                                ph-label="goal.add-savings"
                                style={[personalStyles.primaryActionBtn, personalStyles.withdrawBtn]}
                                onPress={() => openAddSavings(null, null)}
                                accessibilityRole="button"
                                accessibilityLabel="Add savings to this goal"
                            >
                                <Text style={personalStyles.withdrawBtnText}>Add savings</Text>
                            </Pressable>
                        ) : null}
                        <Pressable
                            ph-label="goal.withdraw"
                            style={[
                                personalStyles.primaryActionBtn,
                                personalStyles.withdrawBtn,
                                goalRow.current_amount <= 0 && personalStyles.actionBtnDisabled,
                            ]}
                            onPress={() => withdrawModalRef.current?.open()}
                            disabled={goalRow.current_amount <= 0}
                            accessibilityRole="button"
                            accessibilityLabel="Withdraw from this goal"
                        >
                            <ArrowDownToLine color="#10B981" size={16} />
                            <Text style={personalStyles.withdrawBtnText}>Withdraw</Text>
                        </Pressable>
                    </View>

                    {/* Turning this into a shared goal lives here rather than on
                        every row of the goals list, which used to carry it as a
                        permanent footer. */}
                    <Pressable
                        style={personalStyles.makeSharedBtn}
                        onPress={() => {
                            if (!user?.id) return;
                            promptConvertToShared({
                                goal: { id: goalRow.id, name: goalRow.name },
                                userId: user.id,
                                onUpgradeNeeded: () => setPaywallVisible(true),
                                // The list re-reads the goal on the way back and
                                // shows it as shared; tapping in again opens the
                                // group hub with its invite code.
                                onConverted: onBack,
                            });
                        }}
                        accessibilityRole="button"
                        accessibilityLabel={`${translateUiString('Convert')} ${goalRow.name} ${translateUiString('to a shared goal')}`}
                    >
                        <Users color="#8DA0AE" size={15} strokeWidth={1.9} />
                        <Text style={personalStyles.makeSharedText}>Make shared</Text>
                    </Pressable>

                    <View style={styles.section}>
                        <View style={styles.sectionHeader}>
                            <View style={styles.sectionTitleRow}>
                                <History color="#10B981" size={16} />
                                <Text style={styles.sectionTitle}>Activity</Text>
                            </View>
                        </View>

                        {personalActivity.length === 0 ? (
                            <View style={styles.emptyHistory}>
                                <Text style={styles.emptyHistoryText}>
                                    No activity yet.{'\n'}Add savings to start tracking this goal.
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.historyList}>
                                {personalActivity.map((item) => {
                                    const isWithdrawal = item.type === 'withdrawal';
                                    return (
                                        <View key={item.id} style={styles.historyRow}>
                                            <View style={styles.historyDetails}>
                                                <View style={styles.historyTopRow}>
                                                    <Text style={styles.historyName}>
                                                        {isWithdrawal ? 'Withdrawn' : 'Deposited'}
                                                    </Text>
                                                    <Text style={[styles.historyAmount, isWithdrawal && styles.historyAmountNegative]}>
                                                        {isWithdrawal ? '−' : '+'}{fmt(item.amount)}
                                                    </Text>
                                                </View>
                                                <Text style={styles.historyTime}>{timeAgo(item.created_at)}</Text>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </View>

                    {/* Saved entries list (spec 2.3) */}
                    <View style={styles.section}>
                        <View style={styles.sectionHeader}>
                            <View style={styles.sectionTitleRow}>
                                <Coins color="#10B981" size={16} />
                                <Text style={styles.sectionTitle}>Saved entries</Text>
                            </View>
                        </View>

                        {activeContributions.length === 0 ? (
                            <View style={styles.emptyHistory}>
                                <Text style={styles.emptyHistoryText}>
                                    No reversible saves yet.{'\n'}Add savings to start.
                                </Text>
                            </View>
                        ) : (
                            <View style={styles.historyList}>
                                {activeContributions.map((c) => {
                                    const remaining = (c.amount || 0) - (c.withdrawn_amount || 0);
                                    const isPartial = (c.withdrawn_amount || 0) > 0;
                                    return (
                                        <View key={c.id} style={styles.historyRow}>
                                            <View style={styles.historyDetails}>
                                                <View style={styles.historyTopRow}>
                                                    <Text style={styles.historyName}>
                                                        {isPartial ? `${fmt(remaining)} left` : fmt(c.amount)}
                                                    </Text>
                                                    <Pressable
                                                        onPress={() => {
                                                            Alert.alert(
                                                                'Undo this save?',
                                                                `Refund ${fmt(remaining)} to your spending balance?`,
                                                                [
                                                                    { text: 'Cancel', style: 'cancel' },
                                                                    {
                                                                        text: 'Undo',
                                                                        style: 'destructive',
                                                                        onPress: () => { void handleUndoRow(c.id); },
                                                                    },
                                                                ],
                                                            );
                                                        }}
                                                        style={personalStyles.rowUndoBtn}
                                                        hitSlop={8}
                                                        accessibilityRole="button"
                                                        accessibilityLabel={`${translateUiString('Undo this save of')} ${fmt(c.amount)}`}
                                                    >
                                                        <Text style={personalStyles.rowUndoText}>Undo</Text>
                                                    </Pressable>
                                                </View>
                                                {isPartial && (
                                                    <Text style={personalStyles.partialBadge}>
                                                        Partially refunded · originally {fmt(c.amount)}
                                                    </Text>
                                                )}
                                                <Text style={styles.historyTime}>{timeAgo(c.created_at)}</Text>
                                            </View>
                                        </View>
                                    );
                                })}
                            </View>
                        )}
                    </View>

                    {/* Danger zone — owner-only delete (personal goals are single-owner). */}
                    <View style={styles.dangerZone}>
                        <DeleteButton
                            onPress={handleDeleteGoal}
                            label="Delete goal"
                            accessibilityLabel={`${translateUiString('Delete')} ${goalRow.name}`}
                        />
                    </View>

                    <View style={{ height: 40 }} />
                </ScrollView>

                {/* ── Add Savings sheet ── */}
                <BottomSheet
                    ref={addSheetRef}
                    index={-1}
                    snapPoints={['42%']}
                    enablePanDownToClose
                    backgroundStyle={styles.sheetBg}
                    handleIndicatorStyle={styles.sheetHandle}
                    keyboardBehavior="interactive"
                    keyboardBlurBehavior="restore"
                    android_keyboardInputMode="adjustResize"
                >
                    <BottomSheetScrollView
                        contentContainerStyle={styles.sheetContent}
                        keyboardShouldPersistTaps="handled"
                    >
                        <View style={styles.sheetHeader}>
                            <Text style={styles.sheetTitle}>Add Savings</Text>
                            <Pressable
                                onPress={() => { Keyboard.dismiss(); addSheetRef.current?.close(); }}
                                style={styles.sheetCancelBtn}
                            >
                                <Text style={styles.sheetCancelText}>Cancel</Text>
                            </Pressable>
                        </View>

                        <Text style={styles.sheetGoalName}>{goalRow.emoji} {goalRow.name}</Text>

                        <View style={styles.inputGroup}>
                            <Text style={styles.inputLabel}>Amount</Text>
                            <View style={styles.inputWithPrefix}>
                                {/* The amount comes out of the wallet, in the wallet's currency. */}
                                <Text style={styles.inputPrefix}>
                                    {viewerCurrencyMeta.symbol}
                                </Text>
                                <BottomSheetTextInput
                                    style={[styles.input, styles.inputPrefixed]}
                                    placeholder={translateUiString("0.00")}
                                    placeholderTextColor="#666666"
                                    value={saveAmount}
                                    onChangeText={setSaveAmount}
                                    keyboardType="decimal-pad"
                                    returnKeyType="done"
                                    onSubmitEditing={() => Keyboard.dismiss()}
                                />
                            </View>
                        </View>

                        {(() => {
                            // Consequences before confirming: what lands in the goal,
                            // the new saved total, and that no bank money moves.
                            const typed = parseMoneyInput(saveAmount, viewerCurrency);
                            if (!(typed > 0)) return null;
                            const goalAdd = sameCurrency
                                ? typed
                                : fxPreview && fxPreview !== 'failed' ? fxPreview.goalAmount : null;
                            return (
                                <View style={personalStyles.reviewBox} accessible>
                                    {!sameCurrency ? (
                                        <Text style={personalStyles.reviewLine} translate={false}>
                                            {fxPreview === 'failed'
                                                ? translateUiString('Couldn’t get today’s exchange rate. Try again in a moment.')
                                                : goalAdd != null
                                                    ? fillTokens(translateUiString('{typed} from your wallet adds about {goal} to this goal.'), {
                                                        '{typed}': formatMoney(typed, viewerCurrency),
                                                        '{goal}': fmt(goalAdd),
                                                    })
                                                    : translateUiString('Checking the exchange rate…')}
                                        </Text>
                                    ) : null}
                                    {goalAdd != null ? (
                                        <Text style={personalStyles.reviewStrong} translate={false}>
                                            {fillTokens(translateUiString('New saved total: {total} of {target}'), {
                                                '{total}': fmt(roundMoney(goalRow.current_amount + goalAdd, personalGoalCurrency)),
                                                '{target}': fmt(goalRow.target_amount),
                                            })}
                                        </Text>
                                    ) : null}
                                </View>
                            );
                        })()}

                        <View style={styles.sheetTrackingNotice}>
                            <Text style={styles.sheetTrackingText}>
                                📊 Tracking only — no bank transfer. This lowers your wallet balance in the app and shows in your spending activity. You can undo it later from the Withdraw screen.
                            </Text>
                        </View>

                        {saveNotice ? (
                            <Text style={personalStyles.reviewNotice} accessibilityLiveRegion="polite">{saveNotice}</Text>
                        ) : null}

                        {/* Sub-goal earmark picker (Phase 02 D-18) — only renders when sub-goals exist. */}
                        <SubGoalPicker
                            subGoals={personalSubGoals}
                            value={selectedSubGoalId}
                            onChange={setSelectedSubGoalId}
                        />

                        <Pressable
                            ph-label="goal.add-savings-confirm"
                            style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
                            onPress={handleAddSavings}
                            disabled={submitting}
                        >
                            {submitting ? (
                                <ActivityIndicator color="#000000" />
                            ) : (
                                <Text style={styles.submitBtnText}>Add Savings</Text>
                            )}
                        </Pressable>
                    </BottomSheetScrollView>
                </BottomSheet>

                {/* Sub-goal create sheet — lifted to root so it overlays the screen. */}
                <SubGoalBottomSheet ref={subGoalSheetRef} parentGoalId={goalRow.id} currencySymbol={personalGoalCurrencyMeta.symbol} currencyCode={personalGoalCurrency} />

                <GoalTargetSheet
                    goal={targetSheetOpen ? {
                        id: goalRow.id,
                        name: goalRow.name,
                        emoji: goalRow.emoji,
                        target_amount: goalRow.target_amount,
                        current_amount: goalRow.current_amount,
                        currency: personalGoalCurrency,
                        retentionDays: goalRow.retention_after_completion_days === undefined
                            ? 30
                            : goalRow.retention_after_completion_days,
                    } : null}
                    onClose={() => setTargetSheetOpen(false)}
                    onSaved={(res) => {
                        // Show the database's answer at once; the goals-changed
                        // event then refetches this screen, the list and the coach.
                        setGoalRow((prev) => prev ? {
                            ...prev,
                            target_amount: res.targetAmount,
                            current_amount: res.currentAmount,
                            completed_at: res.completedAt,
                        } : prev);
                    }}
                />

                {/* Goal plan review / adjust (goal coach). */}
                <GoalPlanSheet
                    ref={planSheetRef}
                    goal={{
                        id: goalRow.id,
                        name: goalRow.name,
                        emoji: goalRow.emoji,
                        target_amount: goalRow.target_amount,
                        current_amount: goalRow.current_amount,
                        target_date: goalRow.target_date,
                        currency: personalGoalCurrency,
                        is_shared: false,
                    }}
                    plan={coach.plan}
                    view={coach.view}
                    capacity={coach.capacity}
                    nextPaydayKey={coachNextPaydayKey(coach.moneyInputs)}
                    impactFor={coach.impactFor}
                    savePlan={coach.savePlan}
                    clearPlan={coach.clearPlan}
                    snooze={coach.snooze}
                    newRequestId={coach.newRequestId}
                />

                {/* Shared goals are Pro — "Make shared" above opens this. */}
                <ProPaywallModal visible={paywallVisible} onClose={() => setPaywallVisible(false)} trigger="shared_goal" />


                {/* ── Withdraw modal (free-amount + per-row undo) ── */}
                <GoalWithdrawModal
                    ref={withdrawModalRef}
                    goalName={goalRow.name}
                    goalEmoji={goalRow.emoji}
                    goalCurrentAmount={goalRow.current_amount}
                    currencyCode={personalGoalCurrency}
                    currencySymbol={personalGoalCurrencyMeta.symbol}
                    contributions={contributions}
                    onWithdrawFree={handleWithdrawFree}
                    onUndoContribution={handleUndoRow}
                />

                {/* Retention picker for personal goals. */}
                <RetentionPickerModal
                    visible={retentionPickerOpen}
                    currentValue={
                        goalRow.retention_after_completion_days === undefined
                            ? 30
                            : goalRow.retention_after_completion_days
                    }
                    onSelect={handlePersonalRetentionSelect}
                    onClose={() => setRetentionPickerOpen(false)}
                />

                <GoalReachedCelebration
                    visible={!!goalReachedName}
                    goalName={goalReachedName}
                    onDone={() => setGoalReachedName(null)}
                />
        </SafeAreaView>
    );
}

/** The next payday from the engine inputs, as a calendar key (plan start choice). */
function coachNextPaydayKey(inputs: ReturnType<typeof useGoalCoach>['moneyInputs']): string | null {
    if (!inputs?.profile) return null;
    try {
        return localDayKey(getPayCycle(inputs.profile, new Date()).nextPayday);
    } catch {
        return null;
    }
}

const personalStyles = StyleSheet.create({
    reviewBox: {
        backgroundColor: '#111827',
        borderRadius: 10,
        padding: 12,
        gap: 4,
    },
    reviewLine: { fontSize: 13, color: '#9CA3AF', fontFamily: 'Inter_400Regular', lineHeight: 18 },
    reviewStrong: { fontSize: 14, color: '#FFFFFF', fontFamily: 'Inter_600SemiBold' },
    reviewNotice: { fontSize: 14, color: '#FCD34D', fontFamily: 'Inter_500Medium', lineHeight: 20 },
    actionRow: {
        flexDirection: 'row',
        gap: 12,
    },
    makeSharedBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        height: 44,
        marginTop: 10,
    },
    makeSharedText: {
        fontSize: 13,
        color: '#94A3B8',
        fontFamily: 'Inter_600SemiBold',
    },
    prioritySection: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#374151',
        marginTop: 16,
    },
    journalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#374151',
    },
    journalIconChip: {
        backgroundColor: '#10B98115',
        padding: 8,
        borderRadius: 10,
    },
    journalTitle: {
        fontSize: 15,
        fontWeight: '600',
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
    },
    journalHint: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    primaryActionBtn: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 14,
        borderRadius: 12,
    },
    addBtn: {
        backgroundColor: '#10B981',
    },
    withdrawBtn: {
        borderWidth: 1.5,
        borderColor: '#10B981',
        backgroundColor: 'transparent',
    },
    actionBtnDisabled: {
        opacity: 0.45,
    },
    primaryActionBtnText: {
        fontSize: 15,
        color: '#000000',
        fontFamily: 'Inter_700Bold',
    },
    withdrawBtnText: {
        fontSize: 15,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    rowUndoBtn: {
        paddingVertical: 4,
        paddingHorizontal: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#10B981',
    },
    rowUndoText: {
        fontSize: 12,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    partialBadge: {
        fontSize: 11,
        color: '#F59E0B',
        fontFamily: 'Inter_500Medium',
        marginTop: 2,
    },
});

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#111827',
    },
    prioritySection: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#374151',
        marginTop: 16,
    },
    loadingContainer: {
        flex: 1,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
    },
    // Header
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#1A1A1A',
    },
    backBtn: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerRightRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    chatBtn: { padding: 8, borderRadius: 8 },
    headerCenter: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    headerEmoji: {
        fontSize: 22,
    },
    headerTitle: {
        fontSize: 18,
        fontFamily: 'Inter_600SemiBold',
        color: '#FFFFFF',
        flexShrink: 1,
    },
    shareBtn: {
        width: 44,
        height: 44,
        alignItems: 'center',
        justifyContent: 'center',
    },
    // Scroll
    scrollContent: {
        padding: 20,
        gap: 20,
    },
    // Progress card
    progressCard: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 20,
        gap: 12,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    amountRow: {
        flexDirection: 'row',
        alignItems: 'baseline',
        gap: 6,
    },
    currentAmount: {
        fontSize: 28,
        fontFamily: 'JetBrainsMono_700Bold',
        color: '#FFFFFF',
    },
    targetAmount: {
        fontSize: 16,
        fontFamily: 'JetBrainsMono_500Medium',
        color: '#666666',
    },
    progressBarBg: {
        height: 8,
        backgroundColor: '#374151',
        borderRadius: 4,
        overflow: 'hidden',
    },
    progressBarFill: {
        height: '100%',
        backgroundColor: '#10B981',
        borderRadius: 4,
    },
    progressMeta: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    percentageText: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_400Regular',
    },
    targetDateText: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    completedBanner: {
        backgroundColor: '#10B98120',
        borderRadius: 8,
        paddingVertical: 8,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#10B98140',
    },
    completedBannerText: {
        fontSize: 14,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    trackingNotice: {
        backgroundColor: '#1E3A2F',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#10B98130',
    },
    trackingNoticeText: {
        fontSize: 12,
        color: '#6EE7B7',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
    // Sections
    section: {
        gap: 12,
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    sectionTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    sectionTitle: {
        fontSize: 16,
        fontFamily: 'Inter_600SemiBold',
        color: '#FFFFFF',
    },
    inviteChip: {
        backgroundColor: '#10B98120',
        borderRadius: 20,
        paddingHorizontal: 12,
        paddingVertical: 5,
        borderWidth: 1,
        borderColor: '#10B981',
    },
    inviteChipText: {
        fontSize: 13,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    // Invite code card (visible to members)
    inviteCodeCard: {
        backgroundColor: '#1F2937',
        borderRadius: 16,
        padding: 18,
        gap: 12,
        borderWidth: 1,
        borderColor: '#10B98130',
    },
    inviteCodeHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    inviteCodeLabel: {
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
        color: '#FFFFFF',
    },
    inviteCodeBox: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 16,
        paddingHorizontal: 24,
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#10B981',
    },
    inviteCodeText: {
        fontSize: 24,
        fontFamily: 'Inter_700Bold',
        color: '#10B981',
        letterSpacing: 4,
    },
    inviteCodeHint: {
        fontSize: 12,
        color: '#9CA3AF',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        lineHeight: 17,
    },
    inviteCodeCopyRow: {
        alignItems: 'center',
        gap: 10,
        marginTop: 12,
        paddingHorizontal: 16,
    },
    // Contributors
    contributorsRow: {
        gap: 16,
        paddingVertical: 4,
    },
    contributorItem: {
        alignItems: 'center',
        gap: 6,
        width: 60,
    },
    avatar: {
        width: 52,
        height: 52,
        borderRadius: 26,
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    avatarInitials: {
        fontSize: 18,
        fontFamily: 'Inter_700Bold',
        color: '#FFFFFF',
    },
    avatarImage: {
        width: 52,
        height: 52,
        borderRadius: 26,
    },
    crownBadge: {
        position: 'absolute',
        top: -4,
        right: -4,
        backgroundColor: '#111827',
        borderRadius: 10,
        width: 20,
        height: 20,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: '#F59E0B',
    },
    contributorNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        maxWidth: '100%',
    },
    contributorName: {
        fontSize: 12,
        color: '#CCCCCC',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
        flexShrink: 1,
    },
    removeBtn: {
        marginTop: -2,
    },
    // Danger zone (delete / leave goal)
    dangerZone: {
        marginTop: 24,
        marginBottom: 4,
    },
    dangerBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingVertical: 14,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#EF444455',
        backgroundColor: '#EF44441A',
    },
    dangerBtnText: {
        fontSize: 15,
        color: '#EF4444',
        fontFamily: 'Inter_600SemiBold',
    },
    // History
    emptyHistory: {
        alignItems: 'center',
        paddingVertical: 24,
    },
    emptyHistoryText: {
        fontSize: 14,
        color: '#9CA3AF',
        textAlign: 'center',
        fontFamily: 'Inter_400Regular',
        lineHeight: 22,
    },
    historyList: {
        gap: 12,
    },
    historyRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        backgroundColor: '#1F2937',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#1A1A1A',
    },
    historyAvatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
    },
    historyAvatarImage: {
        width: 36,
        height: 36,
        borderRadius: 18,
    },
    historyAvatarInitials: {
        fontSize: 13,
        fontFamily: 'Inter_700Bold',
        color: '#FFFFFF',
    },
    historyDetails: {
        flex: 1,
        gap: 2,
    },
    historyTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    historyNameWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 1,
    },
    historyName: {
        fontSize: 14,
        fontFamily: 'Inter_600SemiBold',
        color: '#FFFFFF',
        flexShrink: 1,
    },
    historyAmount: {
        fontSize: 15,
        fontFamily: 'JetBrainsMono_700Bold',
        color: '#10B981',
    },
    historyAmountNegative: {
        color: '#F87171',
    },
    historyNote: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    historyTime: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    // Footer
    footer: {
        flexDirection: 'row',
        gap: 10,
        paddingHorizontal: 20,
        paddingBottom: Platform.OS === 'ios' ? 28 : 20,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#1A1A1A',
        backgroundColor: '#111827',
    },
    addContributionBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
    },
    footerHalfBtn: {
        flex: 1,
        justifyContent: 'center',
    },
    withdrawContributionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        borderRadius: 12,
        paddingVertical: 16,
        borderWidth: 1,
        borderColor: '#10B98166',
        backgroundColor: '#10B98114',
    },
    withdrawContributionBtnText: {
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
        color: '#10B981',
    },
    footerBtnDisabled: {
        opacity: 0.45,
    },
    addContributionBtnText: {
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
        color: '#000000',
    },
    // Add contribution bottom sheet
    sheetBg: {
        backgroundColor: '#1F2937',
    },
    sheetHandle: {
        backgroundColor: '#666666',
    },
    sheetContent: {
        padding: 24,
        gap: 18,
        paddingBottom: 40,
    },
    sheetHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    sheetTitle: {
        fontSize: 20,
        fontFamily: 'Inter_700Bold',
        color: '#FFFFFF',
    },
    sheetCancelBtn: {
        paddingVertical: 6,
        paddingHorizontal: 4,
    },
    sheetCancelText: {
        fontSize: 15,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
    },
    sheetGoalName: {
        fontSize: 15,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: -6,
    },
    inputGroup: {
        gap: 8,
    },
    inputLabel: {
        fontSize: 14,
        color: '#FFFFFF',
        fontFamily: 'Inter_600SemiBold',
        marginLeft: 4,
    },
    input: {
        backgroundColor: '#111827',
        borderRadius: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        fontSize: 16,
        color: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#222222',
    },
    inputWithPrefix: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#111827',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#222222',
    },
    inputPrefix: {
        fontSize: 16,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        paddingLeft: 16,
    },
    inputPrefixed: {
        flex: 1,
        borderWidth: 0,
        backgroundColor: 'transparent',
    },
    sheetTrackingNotice: {
        backgroundColor: '#1E3A2F',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#10B98140',
    },
    sheetTrackingText: {
        fontSize: 13,
        color: '#6EE7B7',
        fontFamily: 'Inter_400Regular',
        lineHeight: 18,
        textAlign: 'center',
    },
    submitBtn: {
        backgroundColor: '#10B981',
        borderRadius: 12,
        paddingVertical: 16,
        alignItems: 'center',
    },
    submitBtnDisabled: {
        opacity: 0.5,
    },
    submitBtnText: {
        fontSize: 16,
        fontFamily: 'Inter_700Bold',
        color: '#000000',
    },
    // ── Multi-currency additions ─────────────────────────────────────────────
    viewerCurrencyHint: {
        fontSize: 13,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: -4,
    },
    progressMetaRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    goalCurrencyBadge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
        backgroundColor: '#10B98120',
        borderWidth: 1,
        borderColor: '#10B98140',
    },
    goalCurrencyBadgeText: {
        fontSize: 11,
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
        letterSpacing: 0.5,
    },
    historySource: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        marginTop: 2,
    },
    currencyToggleRow: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 4,
    },
    currencyToggleBtn: {
        flex: 1,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#374151',
        backgroundColor: 'transparent',
        alignItems: 'center',
    },
    currencyToggleBtnActive: {
        borderColor: '#10B981',
        backgroundColor: '#10B98120',
    },
    currencyToggleText: {
        fontSize: 12,
        color: '#9CA3AF',
        fontFamily: 'Inter_500Medium',
    },
    currencyToggleTextActive: {
        color: '#10B981',
        fontFamily: 'Inter_600SemiBold',
    },
    conversionPreview: {
        marginTop: 8,
        paddingHorizontal: 14,
        paddingVertical: 10,
        backgroundColor: '#0B1220',
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#1F2937',
    },
    conversionPreviewText: {
        fontSize: 13,
        color: '#E5E7EB',
        fontFamily: 'Inter_500Medium',
        lineHeight: 18,
    },
    conversionPreviewError: {
        color: '#FCA5A5',
    },
    conversionRateText: {
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_400Regular',
    },
});

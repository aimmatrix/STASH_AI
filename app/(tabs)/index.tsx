import AsyncStorage from '@react-native-async-storage/async-storage';
import BottomSheet, { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useFocusEffect } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { useRouter, type Href } from 'expo-router';
import { AlertCircle, AlertTriangle, ChevronRight, Coins, CreditCard, FileText, Info, Lock, Pencil, Plus, ScanLine, SlidersHorizontal, Target, TrendingUp, Upload, Wallet, X, Zap } from 'lucide-react-native';
import React, { Profiler, useCallback, useEffect, useMemo, useRef, useState, type ProfilerOnRenderCallback } from 'react';
import { AccessibilityInfo, ActivityIndicator, Alert, Animated, InteractionManager, Modal, RefreshControl, ScrollView, StyleSheet, View, type GestureResponderEvent } from 'react-native';
// Aliased to avoid colliding with RN's own `Animated` (already imported above,
// used for pulseAnim) — reanimated drives the edit-mode widget layout/exit
// transitions per the idiom already used in app/solon-call.tsx.
import ReanimatedAnimated, { useSharedValue } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Text } from '../../components/Text';
import { Pressable, Pressable as StashPressable } from '../../components/Pressable';
import { DashboardCustomizeModal } from '../../components/DashboardCustomizeModal';
import { NudgeBanner } from '../../components/NudgeBanner';
import { AddCashModal } from '../../components/AddCashModal';
import { useDashboardLayout } from '../../hooks/useDashboardLayout';
import { useFeatureNudge } from '../../hooks/useFeatureNudge';
import { NUDGE_KEYS } from '../../lib/featureNudges';
import { getWidgetMeta } from '../../lib/dashboardWidgets';
import type { DashboardWidgetId } from '../../lib/dashboardWidgets';
import { DashboardEditRow } from '../../components/DashboardEditRow';
// NOTE (bug-244): a single GestureHandlerRootView already wraps the whole app
// in app/_layout.tsx. Nesting another one inside a tab screen on RN new arch
// (0.81 + gesture-handler 2.28 + reanimated 4) silently swallows ScrollView
// scrolls and Pressable taps — the inner root captures gesture state and never
// forwards it back up. Tab screens must NOT mount their own root.
import { ActivityModal } from '../../components/ActivityModal';
import { AIWhisper, AIWhisperRef } from '../../components/AIWhisper';
import { CoinFlipSpinner } from '../../components/animations/CoinFlipSpinner';
import { BalanceHeader } from '../../components/BalanceHeader';
import { BankImportScreen } from '../../components/BankImportScreen';
import { CategoryBudgetProgress } from '../../components/CategoryBudgetProgress';
import { EditBudgetModal } from '../../components/EditBudgetModal';
import { EditWalletModal } from '../../components/EditWalletModal';
import { MonthlyReviewCardNew } from '../../components/MonthlyReviewCardNew';
import { HabitChangeCard } from '../../components/HabitChangeCard';
import { MoneyProfileTile } from '../../components/MoneyProfileTile';
import { BudgetRebalanceCard } from '../../components/BudgetRebalanceCard';
import ReviewTransactionsBtn from '../../components/ReviewTransactionsBtn';
import { SolonFlagsCard } from '../../components/SolonFlagsCard';
import type { SolonTapPayload } from '../../components/SolonFlagsCard';
import { SubscriptionCarousel } from '../../components/SubscriptionCarousel';
import { UkTaxCard } from '../../components/UkTaxCard';
import { RegionTaxCard } from '../../components/RegionTaxCard';
import { SubscriptionConfirmModal } from '../../components/SubscriptionConfirmModal';
import { ProPaywallModal } from '../../components/ProPaywallModal';
import { SubscriptionBilledModal } from '../../components/SubscriptionBilledModal';
import { SubscriptionToast } from '../../components/SubscriptionToast';
import SwipeQueue from '../../components/SwipeQueue';
import { dashboardTutorialSeenKey } from '../../components/DashboardTutorial';
import { FirstRunTutorial } from '../../components/FirstRunTutorial';
import { FirstWinsCard } from '../../components/FirstWinsCard';
import { SolonCallCard } from '../../components/SolonCallCard';
import { PmfSurveyModal, type PmfSurveyResult } from '../../components/PmfSurveyModal';
import { CoachMarks, COACH_WALKTHROUGH_SEEN_KEY, type CoachStep } from '../../components/CoachMarks';
import { clearDashboardWalkthroughRequest, subscribeToDashboardWalkthroughRequests } from '../../lib/walkthroughEvents';
import { translateUiString } from '../../lib/i18n/translationStore';
import { buildWhatsNew208Slides, buildWhatsNewSlides, FeatureTourModal, type FeatureTourCloseReason, type TourSlide } from '../../components/FeatureTourModal';
import { CreditCardDashboardCard } from '../../components/CreditCardDashboardCard';
import HomeSkeleton from '../../components/skeletons/HomeSkeleton';
import { Skeleton } from '../../components/Skeleton';
import { DebtBottomSheet } from '../../components/DebtBottomSheet';
import { DebtSummaryCard } from '../../components/DebtSummaryCard';
import { DebtPaidCelebration } from '../../components/DebtPaidCelebration';
import { SplitBillCard } from '../../components/SplitBillCard';
import { SolonImpulseModal } from '../../components/SolonImpulseModal';
import { TransactionBottomSheet } from '../../components/TransactionBottomSheet';
import { WeeklyRecapModal } from '../../components/WeeklyRecapModal';
import { NotificationPrePrompt } from '../../components/NotificationPrePrompt';
import { AsyncProTileError, ProTileRefreshBanner } from '../../components/dashboard/AsyncProTileError';
import { CardAlertsErrorBanner } from '../../components/dashboard/CardAlertsErrorBanner';
import { getPendingHourlyCheckin, type HourlyCheckinPending } from '../../lib/hourlyCheckin';
import { onCheckinResolved, requestCheckinSheet } from '../../lib/checkinPrompt';
import {
  hasBlockingDashboardModal as checkBlockingDashboardModal,
  shouldDeferSecondaryPrompts,
  type DashboardModalBlockingState,
} from '../../components/dashboard/dashboardModalSequence';
import { CATEGORY_EMOJIS } from '../../constants/Categories';
import { currencyMinorUnitFactor, formatMoney, getReviewCurrencyCode, SUPPORTED_CURRENCIES } from '../../constants/Currencies';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useActivityFeed } from '../../hooks/useActivityFeed';
import { useDashboardData, DASHBOARD_FRESHNESS_MS } from '../../hooks/useDashboardData';
import type { CategoryBudgetStatus } from '../../hooks/useDashboardData';
import { useGoals } from '../../hooks/useGoals';
import { useUserRegion } from '../../hooks/useUserRegion';
import { BillingResult, processSubscriptionBilling } from '../../lib/subscriptionBilling';
import { DetectedSubscription, detectRecurringPayments } from '../../lib/subscriptionDetector';
import {
  cancelDailyCheckInReminder,
  cancelReviewQueueReminder,
  getNotificationStatus,
  registerPushToken,
  requestPermissionsInteractively,
  scheduleDailyCheckInReminder,
  scheduleReviewQueueReminder,
} from '../../lib/notificationService';
import { scheduleAllSubscriptionReminders } from '../../lib/subscriptionNotifications';
import { scheduleAllObligationReminders } from '../../lib/obligationNotifications';
import { getSubscriptionStatus, ensureStashProSync, canUseSolonCall } from '../../lib/subscription';
import { shouldShowPmfSurvey, recordPmfResponse, dismissPmfSurvey } from '../../lib/pmfSurvey';
import { clearSampleSubscriptionsIfReal } from '../../lib/onboardingSeed';
import { getShakeEnabled, setShakeEnabled, hasShownShakePrompt, markShakePromptShown } from '../../lib/shakePrefs';
import { useNetwork } from '../../context/NetworkContext';
import { useProStatus } from '../../context/ProStatusContext';
import { posthog } from '../../lib/posthog';
import { supabase } from '../../lib/supabase';
import { fetchReviewQueueCount } from '../../lib/reviewQueue';
import { getFunctionsErrorInfo } from '../../lib/functionsErrorInfo';
import { Analytics, track } from '../../lib/analytics';
import { getLoggingStreak } from '../../lib/loggingStreak';
import { markTourSeen, resolvePendingTour, type FeatureTourMode } from '../../lib/featureTour';
import { currentAppVersion, isWhatsNewDue, markWhatsNewSeen } from '../../lib/whatsNew';
import { formatBalance } from '../../lib/banking/trueLayer';
import { syncAllBankProviders } from '../../lib/banking/enableBanking';
import { clearImportHistoryOpenRequest, subscribeToImportHistoryRequests, clearBudgetModalOpenRequest, subscribeBudgetModalOpen } from '../../lib/dashboardEvents';
import { getCachedTile, setCachedTile } from '../../lib/tileCache';
import { isRenderStormTripwireEnabled } from '../../lib/featureFlags';
import { reportRenderStormCommit } from '../../lib/renderStorm';

interface CardAlert {
  id: string;
  bank_account_id: string;
  alert_type: 'utilization' | 'sub_price_increase' | 'overdue_payment';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  body: string;
  payload: Record<string, unknown> | null;
  dismissed_at: string | null;
  created_at: string;
}

interface CashflowSummary {
  cycle: 'current' | 'previous';
  cycleStart: string;
  cycleEnd: string;
  daysElapsed: number;
  daysRemaining: number;
  income: {
    expectedMinor: number;
    actualMinor: number;
    deltaMinor: number;
  };
  expenses: {
    totalMinor: number;
    byCategory: { category: string; spendMinor: number; pct: number }[];
    dailyAvgMinor: number;
    largestMerchants: { name: string; spendMinor: number; count: number }[];
  };
  subscriptions: {
    monthlyEstMinor: number;
    dueThisCycle: {
      id: string;
      name: string;
      amountMinor: number;
      nextBillingDate: string;
      billingDay: number | null;
    }[];
  };
  comparison: {
    previousIncomeMinor: number;
    previousExpensesMinor: number;
    expensesDeltaPct: number | null;
    topGrowingCategory: { category: string; deltaPct: number } | null;
  } | null;
  safeToSpendPerDayMinor: number | null;
}

type NetWorthWindow = '30d' | '90d' | '365d';

interface NetWorthChangeEntry {
  fromMinor: number;
  toMinor: number;
  deltaMinor: number;
  deltaPct: number | null;
}

interface NetWorthHistoryPoint {
  date: string;
  netWorthMinor: number;
  liquidMinor: number;
  debtMinor: number;
}

interface NetWorthBreakdownLiquid {
  institutionName: string;
  accountName: string;
  balanceMinor: number;
  currency: string;
}

interface NetWorthBreakdownDebt {
  institutionName: string;
  accountName: string;
  balanceMinor: number;
  creditLimitMinor: number | null;
  utilization: number | null;
}

interface NetWorthResponse {
  window: NetWorthWindow;
  asOfDate: string;
  netWorthMinor: number;
  liquidMinor: number;
  debtMinor: number;
  currency: string;
  history: NetWorthHistoryPoint[];
  change: {
    change7d: NetWorthChangeEntry | null;
    change30d: NetWorthChangeEntry | null;
    change90d: NetWorthChangeEntry | null;
  };
  breakdown: {
    liquid: NetWorthBreakdownLiquid[];
    debt: NetWorthBreakdownDebt[];
  };
  historyAvailable: boolean;
  /** See hooks/useNetWorth.ts — false means the totals are an unconverted
   *  cross-currency sum. Undefined on the pre-FX deployment. */
  fx_converted?: boolean;
}

interface NetWorthCacheEntry {
  data: NetWorthResponse;
  timestamp: number;
}

const NET_WORTH_CACHE_TTL_MS = 5 * 60 * 1000;
const netWorthCache = new Map<string, NetWorthCacheEntry>();
const cashflowSummaryCache = new Map<string, CashflowSummary>();

// Stable fallback references for the `d.categoryBudgets || []` / `d.categoryLimitsRaw ?? {}`
// widget props below (dashboard render-cost pass). Both fields are
// non-optional on DashboardData, so these fallbacks are defensive/theoretical
// today — but a fresh `[]`/`{}` literal on every render would silently defeat
// the memo() on CategoryBudgetProgress/BudgetRebalanceCard the moment either
// ever did read as falsy, so a hoisted, never-mutated constant closes that gap
// at zero cost.
const EMPTY_CATEGORY_BUDGETS: CategoryBudgetStatus[] = [];
const EMPTY_CATEGORY_LIMITS: Record<string, number> = {};

// Cold-start hydration only (see lib/tileCache.ts) — separate from the
// in-memory TTLs above, which govern same-session refetch suppression.
// 24h is generous on purpose: this is just "don't show a blank skeleton for
// a split second on launch," not a substitute for the real staleness gates
// below, which still refetch in the background every time.
const TILE_HYDRATE_TTL_MS = 24 * 60 * 60 * 1000;

// ─── Notification pre-prompt snooze state (push-notif-batch U3a) ───────────
// Replaces the old permanent 'notif_preprompt_seen'='1' latch, which meant
// most users who dismissed the one-time pre-prompt never saw the OS
// permission prompt again for the lifetime of the install. Up to
// PREPROMPT_MAX_COUNT shows total, each ≥PREPROMPT_SNOOZE_MS apart, as long
// as OS permission status stays 'undetermined'.
const PREPROMPT_STATE_KEY = 'notif_preprompt_state';
const PREPROMPT_LEGACY_KEY = 'notif_preprompt_seen';
const PREPROMPT_MAX_COUNT = 3;
const PREPROMPT_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

interface PrepromptState { count: number; last: number; }

/**
 * Reads the current snooze state. Migrates the legacy permanent latch: if the
 * old key is '1' and the new key has never been written, treat that as one
 * prior show at time 0 — i.e. eligible to re-show immediately (count=1 < max,
 * and `last`=0 is always further than the snooze window in the past) — so
 * users stuck behind the old permanent latch get their remaining chances
 * instead of staying silenced forever.
 */
async function getPrepromptState(): Promise<PrepromptState> {
  try {
    const raw = await AsyncStorage.getItem(PREPROMPT_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.count === 'number' && typeof parsed?.last === 'number') {
        return { count: parsed.count, last: parsed.last };
      }
    }
    const legacy = await AsyncStorage.getItem(PREPROMPT_LEGACY_KEY);
    if (legacy === '1') return { count: 1, last: 0 };
  } catch {
    // fall through to default
  }
  return { count: 0, last: 0 };
}

/**
 * Records that the pre-prompt was just shown (called from BOTH the Enable and
 * Dismiss handlers — not just Enable). If only one handler wrote the new key,
 * a user who always dismisses would never get a new-format record, so the
 * legacy-migration branch above would keep re-triggering "eligible now" every
 * session forever instead of respecting the snooze window.
 */
async function recordPrepromptShown(): Promise<void> {
  try {
    const state = await getPrepromptState();
    const next: PrepromptState = { count: state.count + 1, last: Date.now() };
    await AsyncStorage.setItem(PREPROMPT_STATE_KEY, JSON.stringify(next));
  } catch {
    // best-effort — never block dismiss/enable on storage failure
  }
}

/** Calendar-day delta from today (local midnight) to due date ISO (date portion). */
function daysUntilDue(iso: string): number {
  const part = iso.slice(0, 10);
  const [ys, ms, ds] = part.split('-');
  const y = Number(ys);
  const m = Number(ms);
  const d = Number(ds);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return NaN;
  const target = new Date(y, m - 1, d);
  target.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

// Memoized — dashboard-render-cost pass. Rendered from the widget switch
// while cashflow/net-worth are still loading; the only prop is a hardcoded
// string literal at each call site, so default shallow compare trivially
// skips re-rendering this on unrelated dashboard re-renders.
const AsyncProTileSkeleton = React.memo(function AsyncProTileSkeleton({ title }: { title: string }) {
  return (
    <View style={asyncTileSkeletonStyles.tile}>
      <View style={asyncTileSkeletonStyles.header}>
        <Skeleton width={72} height={12} />
        <Skeleton width={20} height={20} radius={10} />
      </View>
      <Skeleton width="85%" height={18} style={{ marginBottom: 12 }} />
      <Skeleton width="100%" height={10} radius={999} style={{ marginBottom: 12 }} />
      <Skeleton width="60%" height={14} dim />
    </View>
  );
});

const asyncTileSkeletonStyles = StyleSheet.create({
  tile: {
    alignSelf: 'stretch',
    width: '100%',
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#374151',
    minHeight: 132,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
});

// Phase 2 dashboard-freeze tripwire — module scope (stable reference, no
// component state involved) so it never itself causes a re-render. Forwards
// every commit to lib/renderStorm.ts's rolling-window detector.
const handleDashboardProfilerRender: ProfilerOnRenderCallback = (id, _phase, actualDuration, _baseDuration, _startTime, commitTime) => {
  reportRenderStormCommit(id, { id, actualDuration, commitTime });
};

export default function DashboardScreen() {
  const { data, loading, refreshing, error: dashboardError, refetch, refetchIfStale, updateBudget, lastFetchedAtRef, subscribeTransactionChanges } = useDashboardData();
  const { goals, refetch: refetchGoals, addSavings } = useGoals();
  const { activities, categorySpending, loading: feedLoading, error: feedError, refetch: refetchFeed } = useActivityFeed();
  const { currencyCode, currencySymbol, conversionVersion } = useCurrency();
  const { isUk, regionResolved } = useUserRegion();
  const reviewCurrencyCode = getReviewCurrencyCode(currencyCode, isUk);
  const reviewCurrencySymbol = SUPPORTED_CURRENCIES[reviewCurrencyCode]?.symbol ?? currencySymbol;
  const { isOnline } = useNetwork();
  const bottomSheetRef = useRef<BottomSheet>(null);
  const debtSheetRef = useRef<BottomSheet>(null);
  const [solonImpulseVisible, setSolonImpulseVisible] = useState(false);
  const aiWhisperRef = useRef<AIWhisperRef>(null);
  const router = useRouter();

  // Guided coach-mark walkthrough — spotlights the real Safe-to-Spend ring,
  // AI Whisper, + button, and (push-notif-batch U4c) the dashboard customize
  // button after the hero. Refs are measured live by CoachMarks.
  const heroRef = useRef<View>(null);
  const whisperRef = useRef<View>(null);
  const fabRef = useRef<View>(null);
  const customizeRef = useRef<View>(null);
  const [walkthroughActive, setWalkthroughActive] = useState(false);
  const walkthroughActiveRef = useRef(false);
  const walkthroughAttemptedUserRef = useRef<string | null>(null);
  // A user id is recorded once the account's first-run chain is known to be
  // complete — either FirstRunTutorial just finished it, or the hero reported
  // that it is replaying a greeting for an account that finished it in an
  // earlier launch. Until then the hero is conservatively treated as blocking so
  // secondary prompts cannot race it.
  //
  // FIX (2026-07-24): the replay signal used to be missing, so for every user
  // past their first run this stayed null forever — which pinned
  // firstRunHeroBlocking true and permanently deferred the coach-mark
  // walkthrough, feature tour, PMF survey and notification pre-prompt.
  const [firstRunReadyUserId, setFirstRunReadyUserId] = useState<string | null>(null);
  // Whether the greeting is literally on screen right now. Separate from the
  // chain state because the greeting replays on every cold start.
  const [firstRunHeroOnScreen, setFirstRunHeroOnScreen] = useState(false);
  const coachSteps = useMemo<CoachStep[]>(() => [
    {
      targetRef: heroRef,
      radius: 24,
      title: translateUiString('Your Safe to Spend'),
      body: translateUiString("This is what's safe to spend today — after your bills and goals are set aside. Stay under it and you're on track."),
    },
    {
      targetRef: whisperRef,
      radius: 16,
      title: translateUiString('Your AI coach'),
      body: translateUiString('Every day your coach reads your money and tells you the one thing worth knowing. Tap it any time to go deeper.'),
    },
    {
      targetRef: fabRef,
      radius: 32,
      title: translateUiString('Log what you spend'),
      body: translateUiString('Tap + whenever you spend. The more you log, the sharper your coach and your Safe to Spend get.'),
    },
    {
      // FIX (push-notif-batch U4c): spotlights the SlidersHorizontal customize
      // button. New step appended to the array only — CoachMarks' seen-state
      // (SEEN_KEY in components/CoachMarks.tsx) is a single per-user boolean
      // gating the WHOLE walkthrough, not versioned by step count/content, so
      // this cannot replay the tour for users who already completed it; it
      // only appears for users still going through a fresh run.
      targetRef: customizeRef,
      radius: 24,
      title: translateUiString('Make it yours'),
      body: translateUiString('Hide, reorder and pin dashboard cards — and find hidden widgets like Category Budgets.'),
    },
    {
      // Finale — no spotlight (centered card). Tapping a chip drops the user
      // into a live coach answer in their own numbers: the aha moment.
      title: translateUiString('Try your coach now'),
      body: translateUiString('Tap a question — your coach answers in your numbers, right now.'),
      chips: [
        'What can I safely spend before my next payday?',
        'Help me split my pay this payday.',
        'Can I afford a night out this weekend?',
      ],
      onChipPress: (chip: string, index: number) => {
        try { Analytics.coachFinaleChipTapped({ chip, position: index + 1 }); } catch { /* best-effort */ }
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        router.push(`/assistant/atlas?ask=${encodeURIComponent(translateUiString(chip))}` as Href);
      },
    },
  ], [router]);
  const [shakePromptVisible, setShakePromptVisible] = useState(false);
  const [weeklyRecapVisible, setWeeklyRecapVisible] = useState(false);
  const recapVisibleRef = useRef(false);
  const [notifPromptVisible, setNotifPromptVisible] = useState(false);
  // Feature tour (welcome / what's-new) — once per tour version (lib/featureTour.ts).
  const [tourMode, setTourMode] = useState<FeatureTourMode | null>(null);
  const [tourSlides, setTourSlides] = useState<TourSlide[] | null>(null);
  const tourVisibleRef = useRef(false);
  // "What Stash can do" — per-release carousel, re-fires on every app version bump
  // (lib/whatsNew.ts). Distinct from the one-time tour above; only one of the
  // two ever shows on a given mount.
  const [whatsNewSlides, setWhatsNewSlides] = useState<TourSlide[] | null>(null);
  const whatsNewVisibleRef = useRef(false);
  const [paywallVisible, setPaywallVisible] = useState(false);
  // Solon dashboard card — precomputed "1 free call" badge state (one-shot read).
  const [solonFreeAvailable, setSolonFreeAvailable] = useState(false);
  // Sean-Ellis PMF survey — shown once to the activated cohort. The ref mirrors
  // tourVisibleRef/whatsNewVisibleRef so the survey never stacks on another modal.
  const [pmfVisible, setPmfVisible] = useState(false);
  const pmfVisibleRef = useRef(false);
  const { user, nickname } = useAuth();
  const dashboardLayout = useDashboardLayout(user?.id ?? null);
  // Pro state for edit-mode ghost widgets: a hidden Pro-gated widget shows a
  // lock badge (→ paywall) instead of a "+" add badge for free users, mirroring
  // DashboardCustomizeModal's gating.
  const { viewerIsPro, openPaywall } = useProStatus();
  // "The first-run surface hasn't settled": no user yet, the chain's state is
  // still unknown, or the greeting is currently up.
  const firstRunHeroBlocking = !user?.id || firstRunReadyUserId !== user.id || firstRunHeroOnScreen;

  // Coach-mark steps, filtered when AI Whisper is hidden from the dashboard.
  // Memoized on the WHISPER-HIDDEN BOOLEAN rather than `dashboardLayout`
  // itself (a fresh object every render — useDashboardLayout returns a new
  // literal each call) so this can't hand CoachMarks a new `steps` array
  // identity — and therefore thrash its measure effect — on every unrelated
  // parent render (dashboard-freeze fix 1b).
  const aiWhisperHidden = dashboardLayout.isHidden('aiWhisper');
  const walkthroughSteps = useMemo(
    () => (aiWhisperHidden ? coachSteps.filter((s) => s.targetRef !== whisperRef) : coachSteps),
    [aiWhisperHidden, coachSteps],
  );

  // FirstRunTutorial's onDone fires once the account's genuine first run
  // completes. Hoisted so parent re-renders can't hand it a fresh function
  // identity — FirstRunTutorial's own `finish` callback depends on `onDone`,
  // and ITS visible-phase timer effect depends on `finish`, so a new identity
  // every render was cancelling and reissuing that timer forever during a
  // render storm, and the hero could never resolve (dashboard-freeze fix 1d;
  // analog: startSolonCall's useCallback below).
  const handleFirstRunDone = useCallback(() => {
    if (!user?.id) return;
    setFirstRunReadyUserId(user.id);
    walkthroughAttemptedUserRef.current = user.id;
    walkthroughActiveRef.current = true;
    setWalkthroughActive(true);
  }, [user?.id]);

  const [topUpLoading, setTopUpLoading] = useState<number | null>(null);
  const [activityModalVisible, setActivityModalVisible] = useState(false);
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  // Phase 3: when set, EditBudgetModal opens seeded with this proposed rebalance
  // for the user to review + approve (cleared on close → normal edit otherwise).
  const [budgetProposal, setBudgetProposal] = useState<{ limits: Record<string, number>; rationale: string } | null>(null);
  const [walletModalVisible, setWalletModalVisible] = useState(false);
  // Debt-paid celebration — hoisted to the dashboard so the modal isn't
  // unmounted when the paid-off debt is removed from DebtSummaryCard.
  const [debtPaidName, setDebtPaidName] = useState<string | null>(null);

  // Subscription refetch token — increments to refresh SubscriptionCarousel data
  const [subRefetchToken, setSubRefetchToken] = useState(0);

  // Subscription detection state
  const [subToastVisible, setSubToastVisible] = useState(false);
  const [detectedSub, setDetectedSub] = useState<DetectedSubscription | null>(null);
  const [subModalVisible, setSubModalVisible] = useState(false);
  const subChecked = useRef(false);
  const subBillingChecked = useRef(false);
  // Throttle the per-focus RevenueCat force-sync to at most once every 2 minutes.
  const lastProSyncRef = useRef(0);
  // Ref so the useFocusEffect can read the latest data without adding it to deps
  const dataRef = useRef(data);
  dataRef.current = data;
  const [billingResult, setBillingResult] = useState<BillingResult | null>(null);
  const [billedModalVisible, setBilledModalVisible] = useState(false);
  const [showSwipeQueue, setShowSwipeQueue] = useState(false);
  const [pendingReviewCount, setPendingReviewCount] = useState(0);
  const [importModalVisible, setImportModalVisible] = useState(false);
  const [cardAlerts, setCardAlerts] = useState<CardAlert[]>([]);
  const [cashflowSummary, setCashflowSummary] = useState<CashflowSummary | null>(null);
  const [netWorth, setNetWorth] = useState<NetWorthResponse | null>(null);
  const [cashflowFetchResolved, setCashflowFetchResolved] = useState(false);
  const [netWorthFetchResolved, setNetWorthFetchResolved] = useState(false);
  const [cashflowFetchFailed, setCashflowFetchFailed] = useState(false);
  const [netWorthFetchFailed, setNetWorthFetchFailed] = useState(false);
  const [cardAlertsFetchFailed, setCardAlertsFetchFailed] = useState(false);
  // Dashboard customisation modal.
  const [customizeVisible, setCustomizeVisible] = useState(false);
  // Live in-place dashboard edit mode — Customize button (or the "did you
  // know" hint CTA) enters it; per-widget remove badges + a floating Done
  // pill are the exit. DashboardCustomizeModal stays the add-back/reorder
  // surface, opened from the "Add widgets" pill while editing.
  const [editMode, setEditMode] = useState(false);
  // ── Live drag-to-reorder (edit mode) ──
  // While a drag is in flight the list renders from `dragOrder` (a local
  // permutation) so we can reorder on every finger crossing without a network
  // write per swap — the final order is committed once on drop via setOrderList.
  // `draggingIdJS` mirrors the `draggingId` shared value onto the JS thread so
  // the ScrollView can suspend scrolling and the active row can turn its
  // LinearTransition off (transform + layout animation must not both run on it).
  const [dragOrder, setDragOrder] = useState<DashboardWidgetId[] | null>(null);
  const [draggingIdJS, setDraggingIdJS] = useState<string | null>(null);
  const dragOrderRef = useRef<DashboardWidgetId[] | null>(null);
  const rowLayoutsRef = useRef<Map<string, { y: number; height: number }>>(new Map());
  const draggingId = useSharedValue<string | null>(null);
  const dragY = useSharedValue(0);
  // Mirrors the reduceMotion idiom in app/solon-call.tsx — reanimated's
  // layout/exiting transitions are skipped for users with the OS setting on.
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => { if (!cancelled) setReduceMotion(v); })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (v: boolean) => setReduceMotion(v));
    return () => { cancelled = true; sub.remove(); };
  }, []);
  // Latest full widget order for the drag callbacks (avoids stale closures
  // without re-creating the callbacks — which would re-create each row's
  // memoized gesture mid-drag).
  const orderRef = useRef<DashboardWidgetId[]>(dashboardLayout.order);
  orderRef.current = dashboardLayout.order;
  // Ref to the layout hook so the drag callbacks can stay dep-free (the hook
  // returns a fresh object each render; depending on it would rebuild each
  // row's memoized gesture every frame of a drag).
  const dashboardLayoutRef = useRef(dashboardLayout);
  dashboardLayoutRef.current = dashboardLayout;

  const handleRowMeasure = useCallback((id: string, y: number, height: number) => {
    rowLayoutsRef.current.set(id, { y, height });
  }, []);

  const handleDragBegin = useCallback((id: string) => {
    const snapshot = [...orderRef.current];
    dragOrderRef.current = snapshot;
    setDragOrder(snapshot);
    setDraggingIdJS(id);
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); } catch {}
  }, []);

  // Finger moved: recompute where the dragged row belongs among the currently
  // RENDERED rows (variable heights → compare its centre against each measured
  // midpoint), then weave that permutation back into the full order so any
  // widgets that render null (not measured) keep their absolute slots.
  const handleDragMove = useCallback((id: string, centerY: number) => {
    const cur = dragOrderRef.current;
    if (!cur) return;
    const activeId = id as DashboardWidgetId;
    const layouts = rowLayoutsRef.current;
    const rendered = cur.filter((wid) => layouts.has(wid));
    const curIdx = rendered.indexOf(activeId);
    if (curIdx === -1) return;
    let target = 0;
    for (const rid of rendered) {
      if (rid === activeId) continue;
      const l = layouts.get(rid)!;
      if (centerY > l.y + l.height / 2) target += 1;
    }
    if (target === curIdx) return;
    const withoutActive = rendered.filter((wid) => wid !== activeId);
    withoutActive.splice(target, 0, activeId);
    // Refill the rendered SLOTS (fixed positions) with the new rendered order,
    // leaving unrendered ids exactly where they were.
    const queue = [...withoutActive];
    const next = cur.map((wid) => (layouts.has(wid) ? queue.shift()! : wid));
    dragOrderRef.current = next;
    setDragOrder(next);
    try { Haptics.selectionAsync().catch(() => {}); } catch {}
  }, []);

  const handleDragEnd = useCallback(() => {
    const final = dragOrderRef.current;
    if (final) dashboardLayoutRef.current.setOrderList(final);
    dragOrderRef.current = null;
    setDragOrder(null);
    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch {}
    // draggingIdJS stays set through the drop-settle animation; cleared in
    // handleSettleDone so the row's LinearTransition doesn't re-enable mid-settle.
  }, []);

  const handleSettleDone = useCallback(() => {
    setDraggingIdJS(null);
    // NB: do NOT clear rowLayoutsRef here — nothing re-fires onLayout on a
    // settled/stable list, so wiping it would leave the NEXT drag with an empty
    // map and no reorder. Stale entries are harmless (handleDragMove filters by
    // the current order); the map self-updates as rows move during a drag.
  }, []);

  // Safety net: if edit mode exits while a drag/settle is mid-flight (e.g. the
  // GestureDetector unmounts before onFinalize fires), reset all drag state so
  // the main ScrollView's scrollEnabled can't get stuck false.
  useEffect(() => {
    if (!editMode) {
      setDraggingIdJS(null);
      setDragOrder(null);
      dragOrderRef.current = null;
      draggingId.value = null;
    }
  }, [editMode, draggingId]);
  // "Did you know you can edit your dashboard?" one-shot hint (U1). CTA
  // enters editMode directly; dismiss retires it for good.
  const dashboardEditNudge = useFeatureNudge(NUDGE_KEYS.dashboardEditHint, {
    surface: 'dashboard_edit_hint',
  });
  // "Your dashboard got a refresh" one-shot notice (2026-07-22 default reset).
  // Only ever rendered when the layout hook itself reports a reset happened
  // (dashboardLayout.wasResetToDefault) — the nudge-seen check alone can't
  // distinguish a fresh user from a reset user, so gating is done at render
  // time below, not just via shouldShow.
  const dashboardDefaultResetNudge = useFeatureNudge(NUDGE_KEYS.dashboardDefaultReset, {
    surface: 'dashboard_default_reset',
  });
  // Edit-mode drag hint — shown the first time the user enters edit mode.
  // Marked done automatically when the user presses "Done" after having
  // seen it this session (see the Done handler below).
  const dashboardDragHintNudge = useFeatureNudge(NUDGE_KEYS.dashboardDragHint, {
    surface: 'dashboard_drag_hint',
  });
  // Tracks whether the drag-hint banner was actually shown during the
  // current edit-mode session, so "Done" only auto-marks it seen if the
  // user genuinely saw it (not if it was already dismissed/seen before
  // entering edit mode this time).
  const dragHintShownRef = useRef(false);
  useEffect(() => {
    if (editMode && dashboardDragHintNudge.shouldShow) {
      dragHintShownRef.current = true;
    }
    if (!editMode) {
      dragHintShownRef.current = false;
    }
  }, [editMode, dashboardDragHintNudge.shouldShow]);
  // Add Cash modal — surfaced from the "Your money" header and transaction sheet.
  const [addCashVisible, setAddCashVisible] = useState(false);
  // Logging streak chip in BalanceHeader — read from AsyncStorage, refreshed
  // on focus AND whenever the activity feed updates (post-log refetch).
  const [loggingStreak, setLoggingStreak] = useState<number | undefined>(undefined);

  // Pulse animation for windfall
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const prevWindfall = useRef(0);

  // Re-fetch dashboard data after a currency conversion so the balance updates
  useEffect(() => {
    if (conversionVersion > 0) {
      refetch();
    }
  }, [conversionVersion, refetch]);

  useEffect(() => {
    setCashflowFetchResolved(false);
    setNetWorthFetchResolved(false);
    setCashflowFetchFailed(false);
    setNetWorthFetchFailed(false);
    setCardAlertsFetchFailed(false);
  }, [user?.id]);

  // Resolve the persisted first-run flag. A missing flag deliberately keeps the
  // blocker active until FirstRunTutorial calls onDone.
  useEffect(() => {
    if (!user?.id) return;
    const userId = user.id;
    let cancelled = false;
    AsyncStorage.getItem(dashboardTutorialSeenKey(userId))
      .then((seen) => {
        if (!cancelled && seen === '1') setFirstRunReadyUserId(userId);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [user?.id]);

  // Cold-start hydration — render last-known cashflow/net-worth from
  // AsyncStorage immediately (if within 24h) so a fresh app launch doesn't
  // sit on a skeleton while the edge functions round-trip. This does NOT
  // replace the network fetch below: fetchCashflowSummary/fetchNetWorth still
  // run right after (deferred via InteractionManager as before) and overwrite
  // both in-memory + persisted cache on success — this is purely an extra,
  // earlier paint from disk. Marking *FetchResolved here would incorrectly
  // suppress the real skeleton-vs-network-failure path for a user with no
  // in-memory cache yet, so this only ever sets the tile data itself; the
  // existing fetch effects remain the sole owner of the *Resolved flags.
  useEffect(() => {
    const userId = user?.id;
    if (!userId) return;
    let cancelled = false;
    (async () => {
      const [cashflowHit, netWorthHit] = await Promise.all([
        getCachedTile<CashflowSummary>('cashflow-summary', userId),
        getCachedTile<NetWorthResponse>('net-worth', userId),
      ]);
      if (cancelled) return;
      if (cashflowHit && cashflowHit.ageMs < TILE_HYDRATE_TTL_MS && !cashflowSummaryCache.has(userId)) {
        cashflowSummaryCache.set(userId, cashflowHit.data);
        setCashflowSummary(cashflowHit.data);
      }
      if (
        netWorthHit &&
        netWorthHit.ageMs < TILE_HYDRATE_TTL_MS &&
        !netWorthCache.has(userId)
      ) {
        // Seed the in-memory TTL cache with the persisted timestamp's age so
        // it still honors NET_WORTH_CACHE_TTL_MS on the very next read rather
        // than looking artificially fresh for a full 5 minutes.
        netWorthCache.set(userId, { data: netWorthHit.data, timestamp: Date.now() - netWorthHit.ageMs });
        setNetWorth(netWorthHit.data);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Logging streak for BalanceHeader chip — read-only (never increments here).
  // Depends on `activities` so it updates immediately after a log without an
  // app restart; also runs on initial mount via the empty fallback.
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    getLoggingStreak(user.id).then((count) => {
      if (!cancelled) setLoggingStreak(count);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [user?.id, activities]);

  useEffect(() => {
    if (!regionResolved || isUk) return;
    let cancelled = false;
    (async () => {
      try {
        const seen = await AsyncStorage.getItem('@stashai:uk_tax_card_seen');
        if (cancelled || seen !== '1') return;
        posthog.capture('uk_tax_card_hidden');
      } catch {
        /* ignore */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [regionResolved, isUk]);

  const dashboardModalState = useMemo<DashboardModalBlockingState>(() => ({
    tourVisible: tourMode !== null,
    whatsNewVisible: whatsNewSlides !== null,
    recapVisible: weeklyRecapVisible,
    pmfVisible,
    paywallVisible,
    notifPromptVisible,
    subToastVisible,
    subModalVisible,
    billedModalVisible,
    firstRunHeroVisible: firstRunHeroBlocking,
    walkthroughActive,
    shakePromptVisible,
  }), [
    paywallVisible,
    notifPromptVisible,
    subToastVisible,
    subModalVisible,
    billedModalVisible,
    firstRunHeroBlocking,
    walkthroughActive,
    shakePromptVisible,
    tourMode,
    whatsNewSlides,
    weeklyRecapVisible,
    pmfVisible,
  ]);

  const getCurrentDashboardModalState = useCallback(
    (): DashboardModalBlockingState => ({
      ...dashboardModalState,
      tourVisible: tourVisibleRef.current,
      whatsNewVisible: whatsNewVisibleRef.current,
      recapVisible: recapVisibleRef.current,
      pmfVisible: pmfVisibleRef.current,
      walkthroughActive: walkthroughActiveRef.current,
    }),
    [dashboardModalState],
  );

  const hasBlockingDashboardModal = useCallback(
    () => checkBlockingDashboardModal(getCurrentDashboardModalState()),
    [getCurrentDashboardModalState],
  );

  const deferSecondaryPrompts = useCallback(
    () => shouldDeferSecondaryPrompts(getCurrentDashboardModalState()),
    [getCurrentDashboardModalState],
  );

  // REMOVED 2026-07-25 — the returning-user walkthrough auto-start.
  //
  // This effect fired ~900ms after an existing user reached the dashboard and
  // mounted CoachMarks: a full-screen TRANSPARENT modal that dims the screen,
  // shows the user's REAL Safe-to-Spend ring through its spotlight hole, and
  // swallows every scroll drag while covering the tab bar. The dashboard looked
  // completely normal and simply would not move, and the only exit was a 14px
  // grey "Skip" link. That is the "I logged into my account and then I couldn't
  // scroll" report — measured, not theorised:
  //
  //   12:57:50  Application Opened → dashboard_viewed
  //   12:57:55  coach_walkthrough_shown
  //             ...46 seconds, ZERO touch events (autocapture was live)...
  //   12:58:41  coach_walkthrough_skipped, at_step=0  ← never advanced, just escaped
  //
  // It only started happening when the 2026-07-24 fix (see firstRunReadyUserId
  // above) stopped pinning firstRunHeroBlocking true, un-deferring this for the
  // entire existing user base at once.
  //
  // A guided tour is worth keeping — ambushing someone with an unscrollable
  // screen on login is not. New accounts still get it in context, chained off
  // the hero via handleFirstRunDone; everyone else starts it deliberately from
  // Profile → "Show me around" (startDashboardWalkthrough below). Nothing
  // interaction-blocking mounts on the dashboard unless the user asked for it.
  //
  // shouldStartDashboardWalkthrough() in components/dashboard/dashboardModalSequence.ts
  // is intentionally left in place and unused by this screen — it is still the
  // documented gate shape, and deleting it would only invite the auto-start to
  // be reintroduced from scratch.

  // Opt-in entry point for the guided tour (Profile → "Show me around"). Clears
  // the per-user seen flag first so a replay actually runs, then arms the same
  // walkthrough the first-run chain uses.
  const startDashboardWalkthrough = useCallback(async () => {
    const userId = user?.id;
    if (!userId) return;
    try {
      await AsyncStorage.removeItem(`${COACH_WALKTHROUGH_SEEN_KEY}_${userId}`);
    } catch {
      // A failed clear only means CoachMarks bows out immediately — never block
      // the user's tap on it.
    }
    walkthroughAttemptedUserRef.current = userId;
    walkthroughActiveRef.current = true;
    setWalkthroughActive(true);
  }, [user?.id]);

  // Profile → "Show me around" fires the request and then navigates here.
  useEffect(() => {
    return subscribeToDashboardWalkthroughRequests(() => {
      clearDashboardWalkthroughRequest();
      void startDashboardWalkthrough();
    });
  }, [startDashboardWalkthrough]);

  const openWeeklyRecap = useCallback(() => {
    // Ungated (growth plan #4): the weekly "money check-in" is the Day-7 habit
    // hook for the 95% on free — they get the notification AND the report, not a
    // paywall. The recap reads only the user's own transactions (no Pro data),
    // so a free user who taps the (now ungated) Sunday push actually sees it.
    recapVisibleRef.current = true;
    setWeeklyRecapVisible(true);
  }, []);

  // Open weekly recap if a notification tap set the pending flag. It uses the
  // same modal deferral gate as tours/What's New/PMF so push deep links do not
  // stack on top of first-run or monetisation surfaces.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      AsyncStorage.getItem('pending_weekly_recap_open').then((v) => {
        if (cancelled) return;
        if (v === '1') {
          if (hasBlockingDashboardModal()) return;
          AsyncStorage.removeItem('pending_weekly_recap_open').catch(() => {});
          openWeeklyRecap();
        }
      });
      return () => {
        cancelled = true;
      };
    }, [hasBlockingDashboardModal, openWeeklyRecap])
  );

  useEffect(() => {
    if (hasBlockingDashboardModal()) return;
    let cancelled = false;
    AsyncStorage.getItem('pending_weekly_recap_open').then((v) => {
      if (cancelled || v !== '1' || hasBlockingDashboardModal()) return;
      AsyncStorage.removeItem('pending_weekly_recap_open').catch(() => {});
      openWeeklyRecap();
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [
    hasBlockingDashboardModal,
    openWeeklyRecap,
    tourMode,
    whatsNewSlides,
    weeklyRecapVisible,
    pmfVisible,
    paywallVisible,
    notifPromptVisible,
    subToastVisible,
    subModalVisible,
    billedModalVisible,
  ]);

  // Feature tour — decide once per dashboard mount whether a tour is due.
  // FirstRunTutorial supersedes the old DashboardTutorial chain for new users
  // and marks the legacy tour seen itself. Existing users get the one-time tour
  // shortly after the dashboard settles. Seen-state is DB-backed; see
  // lib/featureTour.ts.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const mode = await resolvePendingTour(user.id);
        if (cancelled) return;
        if (mode) {
          // The one-time tour wins this mount; stamp What's New seen so the
          // per-version deck doesn't immediately stack on top of it (the user
          // is catching up on everything via this deck anyway).
          void markWhatsNewSeen();
          const slides = mode === 'whatsnew'
            ? buildWhatsNew208Slides()
            : null;
          setTimeout(() => {
            if (cancelled) return;
            if (deferSecondaryPrompts()) return;
            tourVisibleRef.current = true;
            setTourSlides(slides);
            setTourMode(mode);
            Analytics.featureTourShown({ mode });
          }, 900);
          return;
        }
        // No one-time tour due → show the "What Stash can do" carousel if
        // the app version has changed since the user last saw it.
        if (whatsNewVisibleRef.current) return; // already up — don't re-fire/re-track
        if (!(await isWhatsNewDue()) || cancelled) return;
        const version = currentAppVersion();
        const slides = buildWhatsNewSlides(version);
        // A deck with only the intro slide has nothing to show — stamp + skip.
        if (slides.length <= 1) {
          void markWhatsNewSeen();
          return;
        }
        setTimeout(() => {
          if (cancelled) return;
          if (deferSecondaryPrompts()) return;
          whatsNewVisibleRef.current = true;
          setWhatsNewSlides(slides);
          Analytics.whatsNewShown({ version });
        }, 900);
      } catch {
        // Never block the dashboard on tour resolution.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, deferSecondaryPrompts]);

  // One-shot read for the Solon dashboard card's "1 free call" badge. The card
  // itself is presentational; this drives only the badge. The authoritative gate
  // re-runs in startSolonCall on tap, so a stale badge never grants anything.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    canUseSolonCall()
      .then((access) => {
        if (!cancelled) setSolonFreeAvailable(!!access.isFreeCall);
      })
      .catch(() => { /* badge stays hidden on error */ });
    return () => { cancelled = true; };
  }, [user]);

  // Sean-Ellis PMF survey resolver — show ONCE to the activated cohort (activated
  // ≥3 days ago). Ordered to defer to every other dashboard modal so the survey
  // never stacks: it bails if a feature tour, what's-new deck, paywall, or the
  // subscription-detected toast/confirm is up, and re-tries on the next mount.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      (async () => {
        try {
          // Defer to any other modal or essential first-run surface.
          if (deferSecondaryPrompts()) {
            return;
          }
          const eligible = await shouldShowPmfSurvey(user.id);
          if (cancelled || !eligible) return;
          // Re-check after the async gap.
          if (deferSecondaryPrompts()) return;
          pmfVisibleRef.current = true;
          setPmfVisible(true);
          Analytics.pmfSurveyShown();
        } catch {
          // never block the dashboard on the survey
        }
      })();
    }, 3500);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // Re-evaluate when the blocking modals clear so a deferred survey can show
    // later in the same session without a remount.
  }, [
    user,
    deferSecondaryPrompts,
    tourMode,
    whatsNewSlides,
    weeklyRecapVisible,
    pmfVisible,
    paywallVisible,
    notifPromptVisible,
    subToastVisible,
    subModalVisible,
    billedModalVisible,
    firstRunHeroBlocking,
    walkthroughActive,
    shakePromptVisible,
  ]);

  const handlePmfSubmit = useCallback((result: PmfSurveyResult) => {
    pmfVisibleRef.current = false;
    setPmfVisible(false);
    (async () => {
      let wasPro = false;
      try {
        wasPro = (await getSubscriptionStatus()).isPro;
      } catch { /* default false */ }
      let daysSinceActivation: number | undefined;
      try {
        const raw = await AsyncStorage.getItem('analytics:activated_v1');
        if (raw) {
          const d = new Date(raw);
          if (!Number.isNaN(d.getTime())) {
            daysSinceActivation = Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
          }
        }
      } catch { /* optional metadata */ }
      await recordPmfResponse({
        answer: result.answer,
        reason: result.reason,
        daysSinceActivation,
        wasPro,
      });
    })();
  }, []);

  const handlePmfDismiss = useCallback(() => {
    pmfVisibleRef.current = false;
    setPmfVisible(false);
    if (user?.id) void dismissPmfSurvey(user.id);
  }, [user?.id]);

  // NOTE: the old DashboardTutorial chained the welcome feature-tour via its
  // onDone. FirstRunTutorial supersedes that for new users (it marks the tour
  // seen itself), so the chain is gone. The "what's new" deck still fires for
  // existing users via the resolvePendingTour effect above (basics already seen).

  const handleTourClose = useCallback((reason: FeatureTourCloseReason, meta?: { slideId?: string; route?: string }) => {
    tourVisibleRef.current = false;
    setTourMode(null);
    setTourSlides(null);
    void markTourSeen(user?.id, reason === 'skipped' ? 'dismissed' : 'acted');
    Analytics.featureTourClosed({
      reason,
      slide_id: meta?.slideId ?? null,
      route: meta?.route ?? null,
      mode: tourMode,
    });
  }, [user?.id, tourMode]);

  const handleWhatsNewClose = useCallback((reason: FeatureTourCloseReason, meta?: { slideId?: string; route?: string }) => {
    whatsNewVisibleRef.current = false;
    setWhatsNewSlides(null);
    // Always stamp the current version seen — this deck shouldn't reappear
    // until the next update, whether they finished it, skipped, or tapped in.
    void markWhatsNewSeen();
    Analytics.whatsNewClosed({
      reason,
      version: currentAppVersion(),
      slide_id: meta?.slideId ?? null,
      route: meta?.route ?? null,
    });
  }, []);

  // Show the notification permission pre-prompt while permissions are still
  // "undetermined" (never asked), a few seconds after the user lands on the
  // dashboard.
  //
  // FIX (push-notif-batch U3a): this used to be a PERMANENT latch —
  // 'notif_preprompt_seen'='1' set on first dismiss/enable, never re-read
  // after that — so most users who dismissed the one-time pre-prompt never
  // saw the OS permission prompt again for the lifetime of the install, even
  // though the profile toggles make them think notifications are on
  // (verified in prod: 10 of 19 recently-active users had no push token).
  // Replaced with a SNOOZE: up to 3 shows total, spaced ≥14 days apart, as
  // long as status stays 'undetermined'.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const state = await getPrepromptState();
        if (state.count >= PREPROMPT_MAX_COUNT) return;
        if (state.last !== 0 && Date.now() - state.last < PREPROMPT_SNOOZE_MS) return;
        const status = await getNotificationStatus();
        if (status !== 'undetermined') return;
        // Small delay so the prompt doesn't slam on top of the splash
        setTimeout(() => {
          // Defer until no blocking surface and first-run chain is complete.
          if (!cancelled && !deferSecondaryPrompts()) setNotifPromptVisible(true);
        }, 2500);
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, deferSecondaryPrompts, firstRunHeroBlocking, walkthroughActive, tourMode, whatsNewSlides, pmfVisible, paywallVisible, weeklyRecapVisible, shakePromptVisible]);

  // Remove the seeded first-run SAMPLE subscriptions once the user has real
  // activity (a real subscription or a logged expense). Best-effort; the util
  // self-guards against repeat work and never throws.
  useEffect(() => {
    if (user?.id) void clearSampleSubscriptionsIfReal(user.id);
  }, [user]);

  const handleNotifEnable = useCallback(async () => {
    setNotifPromptVisible(false);
    await recordPrepromptShown();
    const status = await requestPermissionsInteractively();
    // Register the Expo push token immediately on grant so the server-side
    // lifecycle drip can reach this user this session — not just after the next
    // cold start when AuthContext re-registers (growth plan §6).
    if (status === 'granted' && user?.id) {
      registerPushToken(user.id).catch(() => {});
    }
  }, [user?.id]);

  const handleNotifDismiss = useCallback(() => {
    setNotifPromptVisible(false);
    void recordPrepromptShown();
  }, []);

  // Auto-show the Weekly Recap popup once per week on Sun/Mon
  useEffect(() => {
    if (!user || !data) return;
    let cancelled = false;
    (async () => {
      try {
        const today = new Date();
        const day = today.getDay(); // 0 = Sunday
        if (day !== 0 && day !== 1) return;

        // ISO week key so we only show once per week
        const d = new Date(today);
        d.setDate(d.getDate() - d.getDay());
        const weekKey = d.toISOString().slice(0, 10);
        const last = await AsyncStorage.getItem('weekly_recap_shown_week');
        if (last === weekKey) return;

        await AsyncStorage.setItem('weekly_recap_shown_week', weekKey);
        if (!cancelled) {
          // Skip this week's auto-recap if any dashboard modal is up — the recap
          // returns next week, while first-run/update surfaces should stay focused.
          setTimeout(() => { if (!hasBlockingDashboardModal()) openWeeklyRecap(); }, 1200);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, data, hasBlockingDashboardModal, openWeeklyRecap]);

  useEffect(() => {
    if (data && data.todayWindfall > 0 && data.todayWindfall !== prevWindfall.current) {
      prevWindfall.current = data.todayWindfall;
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.15, duration: 200, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 0.95, duration: 150, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1.08, duration: 150, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 150, useNativeDriver: true }),
      ]).start();
    }
  }, [data?.todayWindfall, data, pulseAnim]);

  const isDashboardStale = useCallback(() => {
    const ts = lastFetchedAtRef.current;
    return ts == null || Date.now() - ts >= DASHBOARD_FRESHNESS_MS;
  }, [lastFetchedAtRef]);

  const fetchPendingReviewCount = useCallback(async () => {
    if (!user) return;
    const pending = await fetchReviewQueueCount(user.id);
    setPendingReviewCount(pending);
    // Schedule or cancel the review queue reminder based on count
    if (pending > 0) {
      scheduleReviewQueueReminder(pending).catch(() => {});
    } else {
      cancelReviewQueueReminder().catch(() => {});
    }
  }, [user]);

  useFocusEffect(useCallback(() => {
    if (isDashboardStale()) void fetchPendingReviewCount();
  }, [fetchPendingReviewCount, isDashboardStale]));

  // Hourly-pay check-in chip — cheap check on focus, never a poll. Re-checked
  // on focus AND whenever the check-in sheet resolves elsewhere (BiometricVault
  // owns the actual sheet) so the chip disappears the moment it's handled.
  const [hourlyCheckinPending, setHourlyCheckinPending] = useState<HourlyCheckinPending | null>(null);
  const refreshHourlyCheckin = useCallback(() => {
    void getPendingHourlyCheckin().then(setHourlyCheckinPending);
  }, []);
  useFocusEffect(refreshHourlyCheckin);
  useEffect(() => onCheckinResolved(refreshHourlyCheckin), [refreshHourlyCheckin]);

  useEffect(() => {
    return subscribeTransactionChanges(() => {
      void fetchPendingReviewCount();
    });
  }, [subscribeTransactionChanges, fetchPendingReviewCount]);
  useFocusEffect(useCallback(() => { Analytics.dashboardViewed(); }, []));
  // Trigger a TL sync on dashboard focus, throttled to once per 5 minutes.
  // The hourly cron is the safety net; this catches the "just opened the app
  // after using my bank" case so newly-cleared txns appear within seconds.
  // Fire-and-forget — the realtime listener on `transactions` refetches the
  // dashboard automatically when new rows land.
  const lastBankSyncRef = useRef<number>(0);
  useFocusEffect(useCallback(() => {
    const now = Date.now();
    if (now - lastBankSyncRef.current < 5 * 60 * 1000) return;
    lastBankSyncRef.current = now;
    void syncAllBankProviders().catch(() => {});
  }, []));

  const fetchCardAlerts = useCallback(async () => {
    if (!user?.id) {
      setCardAlerts([]);
      setCardAlertsFetchFailed(false);
      return;
    }

    const from = new Date(Date.now() - 14 * 86400_000).toISOString();
    const { data: alerts, error } = await supabase
      .from('card_alerts')
      .select('*')
      .eq('user_id', user.id)
      .is('dismissed_at', null)
      .gte('created_at', from)
      .order('created_at', { ascending: false })
      .limit(5)
      .returns<CardAlert[]>();

    if (error) {
      console.error('[dashboard] card_alerts fetch failed', error);
      setCardAlertsFetchFailed(true);
      return;
    }

    setCardAlertsFetchFailed(false);
    setCardAlerts(alerts ?? []);
  }, [user?.id]);

  useFocusEffect(
    useCallback(() => {
      if (isDashboardStale()) void fetchCardAlerts();
    }, [fetchCardAlerts, isDashboardStale])
  );

  useEffect(() => {
    if (!user?.id) return;

    const channel = supabase
      .channel(`card-alerts-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'card_alerts', filter: `user_id=eq.${user.id}` },
        () => {
          void fetchCardAlerts();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchCardAlerts, user?.id]);

  const dismissCardAlert = useCallback(async (alert: CardAlert) => {
    if (!user?.id) return;

    setCardAlerts(prev => prev.filter(item => item.id !== alert.id));

    const { error } = await supabase
      .from('card_alerts')
      .update({ dismissed_at: new Date().toISOString() })
      .eq('id', alert.id)
      .eq('user_id', user.id);

    if (error) {
      console.error('[dashboard] card_alert dismiss failed', error);
      await fetchCardAlerts();
    }
  }, [fetchCardAlerts, user?.id]);

  const fetchCashflowSummary = useCallback(async (force = false) => {
    if (!user?.id) {
      setCashflowSummary(null);
      setCashflowFetchResolved(true);
      setCashflowFetchFailed(false);
      return;
    }

    const cached = cashflowSummaryCache.get(user.id);
    if (!force && cached) {
      setCashflowSummary(cached);
      setCashflowFetchResolved(true);
      setCashflowFetchFailed(false);
      return;
    }

    const { data: summary, error } = await supabase.functions.invoke<CashflowSummary>(
      'cashflow-summary',
      { body: {} },
    );

    if (error) {
      const { status, code } = await getFunctionsErrorInfo(error);
      if (status === 402 || code === 'pro_required') {
        cashflowSummaryCache.delete(user.id);
        setCashflowSummary(null);
        setCashflowFetchResolved(true);
        setCashflowFetchFailed(false);
        return;
      }

      console.warn('[dashboard] cashflow-summary failed', (error as { message?: string }).message ?? 'Unknown error', code);
      setCashflowFetchResolved(true);
      setCashflowFetchFailed(true);
      return;
    }

    setCashflowFetchFailed(false);
    if (summary) {
      cashflowSummaryCache.set(user.id, summary);
      setCashflowSummary(summary);
      setCachedTile('cashflow-summary', user.id, summary);
    }
    setCashflowFetchResolved(true);
  }, [user?.id]);

  useEffect(() => {
    // Defer the cashflow-summary edge function (cold-start prone) until after the
    // first paint/interaction so it doesn't compete with the dashboard's initial render.
    const task = InteractionManager.runAfterInteractions(() => { void fetchCashflowSummary(false); });
    return () => task.cancel();
  }, [fetchCashflowSummary]);

  const fetchNetWorth = useCallback(async (force = false) => {
    if (!user?.id) {
      setNetWorth(null);
      setNetWorthFetchResolved(true);
      setNetWorthFetchFailed(false);
      return;
    }

    const cached = netWorthCache.get(user.id);
    if (!force && cached && Date.now() - cached.timestamp < NET_WORTH_CACHE_TTL_MS) {
      setNetWorth(cached.data);
      setNetWorthFetchResolved(true);
      setNetWorthFetchFailed(false);
      return;
    }

    const { data: response, error } = await supabase.functions.invoke<NetWorthResponse>(
      'net-worth',
      { body: { window: '30d' } },
    );

    if (error) {
      const { status, code } = await getFunctionsErrorInfo(error);
      if (status === 402 || code === 'pro_required') {
        // Net worth is Pro-gated server-side — for free accounts this is the
        // expected response, not a failure. Hide the tile quietly.
        netWorthCache.delete(user.id);
        setNetWorth(null);
        setNetWorthFetchResolved(true);
        setNetWorthFetchFailed(false);
        return;
      }

      console.warn('[dashboard] net-worth failed', (error as { message?: string }).message ?? 'Unknown error', code);
      setNetWorthFetchResolved(true);
      setNetWorthFetchFailed(true);
      return;
    }

    setNetWorthFetchFailed(false);
    if (response) {
      netWorthCache.set(user.id, { data: response, timestamp: Date.now() });
      setNetWorth(response);
      setCachedTile('net-worth', user.id, response);
    }
    setNetWorthFetchResolved(true);
  }, [user?.id]);

  useEffect(() => {
    // Defer the net-worth edge function until after first paint/interaction (see above).
    const task = InteractionManager.runAfterInteractions(() => { void fetchNetWorth(false); });
    return () => task.cancel();
  }, [fetchNetWorth]);

  const retryCashflowTile = useCallback(() => { void fetchCashflowSummary(true); }, [fetchCashflowSummary]);
  const retryNetWorthTile = useCallback(() => { void fetchNetWorth(true); }, [fetchNetWorth]);
  const retryCardAlerts = useCallback(() => { void fetchCardAlerts(); }, [fetchCardAlerts]);
  // Hoisted out of the cashflowTileEl/netWorthTileEl JSX below (dashboard
  // render-cost pass) — an inline arrow there would be a fresh function
  // identity every render, defeating the memo() on CashflowTile/NetWorthTile.
  const handleOpenCashflowHub = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    router.push('/cashflow' as Href);
  }, [router]);
  const handleOpenNetWorthHub = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    router.push('/net-worth' as Href);
  }, [router]);

  // Overspend Notification — at most once per calendar day.
  //
  // Canonical comparison (audit F11): today's COUNTABLE spending vs the day's
  // FULL allowance, both from the safe-to-spend snapshot the hero shows.
  // The previous version summed the activity feed's raw negative rows
  // (transfers/adjustments included, foreign rows included) against the
  // REMAINING safeToSpend — which floors at 0 exactly when overspent, so the
  // `> 0` guard suppressed the true-overspend case and transfers could fire
  // it spuriously. The AsyncStorage key uses the LOCAL calendar day: the old
  // UTC key rolled the "once per day" window at midnight UTC, not midnight
  // local, double-warning (or muting) users away from UTC.
  const hasWarnedOverspend = useRef(false); // in-memory guard to prevent double-alert in one session
  useEffect(() => {
    if (!data || !user || hasWarnedOverspend.current) return;

    const nowLocal = new Date();
    const localDayKey = `${nowLocal.getFullYear()}-${String(nowLocal.getMonth() + 1).padStart(2, '0')}-${String(nowLocal.getDate()).padStart(2, '0')}`;

    const allowance = data.dailyAllowance ?? 0;
    if (allowance > 0 && data.todaySpending > allowance) {
      const key = `overspend_warned_${user.id}_${localDayKey}`;
      AsyncStorage.getItem(key).then(already => {
        if (already) return; // Already warned today
        hasWarnedOverspend.current = true;
        AsyncStorage.setItem(key, '1');
        Alert.alert(
          "Overspend Warning",
          "You've gone a bit over your daily limit. Your allowance for the rest of your pay cycle has been adjusted to keep you on track."
        );
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.todaySpending, data?.dailyAllowance, user]);

  // Realtime AI Whisper Updates — piggyback on the shared transactions channel
  useEffect(() => {
    return subscribeTransactionChanges((payload) => {
      if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
        aiWhisperRef.current?.fetchAIWhisper(true);
      }
    });
  }, [subscribeTransactionChanges]);

  // Get the top goal (prioritize is_top_goal flag, then highest progress)
  const topGoal = useMemo(() => {
    const incompleteGoals = goals.filter(g => g.percentage < 100);
    if (incompleteGoals.length === 0) return null;
    // First, check if there's a goal explicitly set as top goal
    const markedTopGoal = incompleteGoals.find(g => g.is_top_goal);
    if (markedTopGoal) return markedTopGoal;
    // Fallback to highest progress
    return incompleteGoals.sort((a, b) => b.percentage - a.percentage)[0];
  }, [goals]);

  // Quick top-up handler
  const handleQuickTopUp = async (amount: number) => {
    if (!topGoal) return;
    setTopUpLoading(amount);
    const success = await addSavings(topGoal.id, amount);
    if (success) {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      refetchFeed(); // Refresh activity feed after goal top-up
    }
    setTopUpLoading(null);
  };

  // Refresh data when screen comes into focus (skip when dashboard data is fresh)
  useFocusEffect(
    useCallback(() => {
      if (isDashboardStale()) {
        refetchIfStale();
      }
      // Defer the heavy once-per-session work (billing scan, recurring-payment
      // detection, reminder scheduling, daily check-in) until AFTER the tab /
      // navigation transition finishes, so returning to Home animates at 60fps
      // first instead of competing with this work on the JS thread.
      const task = InteractionManager.runAfterInteractions(() => {
        // Feed and goals have no shared staleness clock with useDashboardData —
        // the realtime dashboard refetch bumps lastFetchedAt without touching
        // them, so gating these on isDashboardStale() leaves the recent-activity
        // list stale after off-screen transactions. Keep them per-focus, but run
        // them AFTER the transition: they are three serialized round trips plus
        // a feed query, which is far too much to race the tab animation.
        refetchGoals();
        refetchFeed();

        // Process any subscriptions due today (once per session)
        if (!subBillingChecked.current) {
          subBillingChecked.current = true;
          processSubscriptionBilling().then(result => {
            if (result && result.billed.length > 0) {
              setBillingResult(result);
              setBilledModalVisible(true);
              refetch(); // Update safe-to-spend and balance immediately
            }
          }).catch(err => { if (__DEV__) console.log('[SubBilling] Startup billing skipped:', err); });
        }

        // Run subscription scanner + schedule reminders once per session
        if (!subChecked.current) {
          subChecked.current = true;
          detectRecurringPayments(currencyCode).then(detected => {
            if (detected.length > 0) {
              setDetectedSub(detected[0]);
              setSubToastVisible(true);
            }
          }).catch(err => { if (__DEV__) console.log('[SubDetector] Scan skipped:', err); });

          // Schedule reminders for all active subscriptions
          scheduleAllSubscriptionReminders(currencySymbol || '$')
            .catch(err => { if (__DEV__) console.log('[SubNotify] Startup schedule skipped:', err); });

          scheduleAllObligationReminders()
            .catch(err => { if (__DEV__) console.log('[ObligationNotify] Startup schedule skipped:', err); });
        }

        // Daily check-in reminder: schedule for 8:30pm if no expenses logged today.
        // Read via ref so data never enters the dependency array (avoids infinite refetch loop).
        const currentData = dataRef.current;
        if (currentData) {
          const todayStr = new Date().toISOString().split('T')[0];
          const hasLoggedToday = currentData.recentTransactions.some(
            (t: any) => t.created_at?.startsWith(todayStr) && t.amount < 0
          );
          if (hasLoggedToday) {
            cancelDailyCheckInReminder().catch(() => {});
          } else {
            scheduleDailyCheckInReminder().catch(() => {});
          }
        }
      });

      return () => task.cancel();
    }, [refetchIfStale, refetchGoals, refetchFeed, currencySymbol, isDashboardStale])
  );

  // Refresh Pro status on every screen focus so import and gated features are always current
  useFocusEffect(
    useCallback(() => {
      if (!user?.id) return;
      // Throttle: only force a RevenueCat→Supabase sync at most once every 2
      // minutes on focus (was firing a forced write-through on EVERY tab focus).
      const now = Date.now();
      if (now - lastProSyncRef.current < 120000) return;
      lastProSyncRef.current = now;
      getSubscriptionStatus({ forceSync: true }).catch(() => {});
    }, [user?.id])
  );

  const handleOpenDebtSheet = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    debtSheetRef.current?.expand();
  };

  const handleDebtAdded = () => {
    // Pots feed the dashboard's "monthly minimums" calc and the Debt Planner.
    // Refetch the dashboard so the new debt appears in net-worth + planner.
    refetch();
    refetchFeed();
  };

  // Hoisted to useCallback — an inline arrow here defeated FirstWinsCard's
  // memo on every parent render (dashboard-freeze fix 1c; analog:
  // startSolonCall below). Every closed-over value is either a ref or a
  // module-level import, so the empty dep array is exhaustive as-is.
  const handleOpenBottomSheet = useCallback(async () => {
    bottomSheetRef.current?.expand();

    // Show one-time shake-gesture prompt (~30% chance per log) if the user
    // hasn't seen it yet and hasn't already enabled shake-to-log.
    try {
      const [alreadyShown, alreadyEnabled] = await Promise.all([
        hasShownShakePrompt(),
        getShakeEnabled(),
      ]);
      if (!alreadyShown && !alreadyEnabled && Math.random() < 0.3) {
        setTimeout(() => setShakePromptVisible(true), 600);
        await markShakePromptShown();
      }
    } catch {
      // ignore
    }
  }, []);

  const handleEditWallet = useCallback(() => setWalletModalVisible(true), []);
  const handleOpenBudgetModal = useCallback(() => setBudgetModalVisible(true), []);
  const handleOpenMoneyProfile = useCallback(() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/money-personality' as Href); }, [router]);
  const handleOpenHabitDetail = useCallback(() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/money-personality' as Href); }, [router]);
  const handleReviewTransactionsPress = useCallback(() => setShowSwipeQueue(true), []);
  const handleWhisperWeeklyRecap = useCallback(() => openWeeklyRecap(), [openWeeklyRecap]);
  const handleBudgetRebalanceApply = useCallback((limits: Record<string, number>, rationale: string) => {
    setBudgetProposal({ limits, rationale });
    setBudgetModalVisible(true);
  }, []);
  const handleSolonFlagPress = useCallback((payload: SolonTapPayload) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    router.push(`/assistant/atlas?solonFlag=${encodeURIComponent(JSON.stringify(payload))}` as Href);
  }, [router]);

  const safeToSpendPages = useMemo(() => data?.safeToSpendPages, [data?.safeToSpendPages]);
  const heroSafeToSpend = useMemo(
    () => (safeToSpendPages?.length ? data?.safeToSpendDisplayTotal ?? 0 : data?.safeToSpend ?? 0),
    [safeToSpendPages, data?.safeToSpendDisplayTotal, data?.safeToSpend],
  );

  const dailyBudget = useMemo(() => {
    if (!data) return 0;
    const fallbackMonthDays = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
    return data.dailyAllowance
      ?? data.monthlyBudget / Math.max(1, data.payCycleDaysRemaining ?? fallbackMonthDays);
  }, [data]);

  // Start a Solon voice call from the dashboard. Mirrors chat.tsx startCall's
  // gating EXACTLY (Pro = unlimited; a free user gets ONE call in their first 7
  // days, else the paywall). Routes to /solon-call (the VOICE call) — NOT the
  // SolonImpulseModal/Atlas-text impulse flow. Reuses the existing paywall.
  const startSolonCall = useCallback(async () => {
    Haptics.selectionAsync();
    Analytics.coachCallTapped({ source: 'dashboard' });
    const access = await canUseSolonCall();
    if (!access.allowed) {
      Analytics.solonCallBlocked({ reason: 'dashboard_gate' });
      setPaywallVisible(true);
      return;
    }
    if (access.isFreeCall) {
      try { Analytics.solonFreeCallTaken(); } catch { /* best-effort */ }
    }
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push(access.isFreeCall ? '/solon-call?freeCall=1' : '/solon-call');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleOpenImportSheet = () => {
    setImportModalVisible(true);
  };

  // Listen for cross-component requests to open the Import History modal
  // (e.g. from the empty-state nudge in SubscriptionCarousel).
  useEffect(() => {
    const unsub = subscribeToImportHistoryRequests(() => {
      setImportModalVisible(true);
      clearImportHistoryOpenRequest();
    });
    return unsub;
  }, []);

  // Atlas "Adjust Budget" CTA — open EditBudgetModal when routed from assistant.
  useEffect(() => {
    const unsub = subscribeBudgetModalOpen(() => {
      setBudgetModalVisible(true);
      clearBudgetModalOpenRequest();
    });
    return unsub;
  }, []);

  const handleTransactionAdded = () => {
    refetch();
    refetchFeed(); // Refresh activity feed after transaction added
    setSubRefetchToken(k => k + 1);
    cancelDailyCheckInReminder().catch(() => {}); // User logged something — no need for the reminder
  };

  const handleConfirmSubscription = useCallback(() => {
    setSubModalVisible(false);
    setDetectedSub(null);
    refetch(); // Re-fetch to update Safe-to-Spend
  }, [refetch]);

  // FIX (BUG-26-2): when the dashboard can't load data AND the device is
  // offline, still render the FAB so the user can queue a transaction.
  // Previously all three no-data branches rendered a full-screen spinner /
  // error that hid the FAB entirely, so offline users had no way to log.
  const renderOfflineFallback = (message: string) => (
    <BottomSheetModalProvider>
      <View style={styles.container}>
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.content}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={refetch} tintColor="#10B981" colors={['#10B981']} />
            }
          >
            <View style={{ paddingVertical: 80, alignItems: 'center', gap: 12 }}>
              <Text style={{ fontSize: 48 }}>📡</Text>
              <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700', textAlign: 'center' }}>
                You're offline
              </Text>
              <Text style={{ color: '#9CA3AF', fontSize: 14, textAlign: 'center', paddingHorizontal: 32, lineHeight: 20 }}>
                {message} Tap the + button to log an expense — it'll sync the moment you reconnect.
              </Text>
              <Pressable
                style={{ backgroundColor: '#10B981', paddingVertical: 12, paddingHorizontal: 28, borderRadius: 10, marginTop: 12 }}
                onPress={() => refetch()}
                accessible
                accessibilityRole="button"
                accessibilityLabel="Retry loading dashboard"
              >
                <Text style={{ color: '#000000', fontSize: 14, fontWeight: '700' }}>Retry</Text>
              </Pressable>
            </View>
          </ScrollView>
          <Pressable
            style={styles.fabTertiary}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              setSolonImpulseVisible(true);
            }}
            accessible
            accessibilityRole="button"
            accessibilityLabel="Ask Solon about an impulsive purchase"
          >
            <Text style={styles.fabTertiaryText}>⚖ Impulse?</Text>
          </Pressable>
          <Pressable
            style={styles.fabSecondary}
            onPress={handleOpenDebtSheet}
            accessible
            accessibilityRole="button"
            accessibilityLabel="Add a debt to track"
          >
            <Text style={styles.fabSecondaryText}>+ Debt</Text>
          </Pressable>
          <Pressable
            style={styles.fab}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              handleOpenBottomSheet();
            }}
            accessible
            accessibilityRole="button"
            accessibilityLabel="Log a transaction"
          >
            <Plus color="#000000" size={28} strokeWidth={2.5} />
          </Pressable>
          <TransactionBottomSheet ref={bottomSheetRef} onTransactionAdded={handleTransactionAdded} currencySymbol={currencySymbol} />
          <DebtBottomSheet ref={debtSheetRef} onDebtAdded={handleDebtAdded} currencySymbol={currencySymbol} />
          <SolonImpulseModal
            visible={solonImpulseVisible}
            onClose={() => setSolonImpulseVisible(false)}
            currencySymbol={currencySymbol}
          />
      </View>
    </BottomSheetModalProvider>
  );

  if (loading && !data) {
    if (!isOnline) {
      return renderOfflineFallback('Your dashboard will refresh when you\'re back online.');
    }
    return <HomeSkeleton />;
  }

  if (!loading && !data && !dashboardError) {
    if (!isOnline) {
      return renderOfflineFallback('We couldn\'t reach our servers.');
    }
    return (
      <View style={styles.loadingContainer}>
        <Text style={{ color: '#EF4444', fontSize: 16, textAlign: 'center', marginBottom: 16, paddingHorizontal: 32 }}>
          Unable to load your dashboard. Pull down to refresh.
        </Text>
        <Pressable
          style={{ backgroundColor: '#10B981', paddingVertical: 14, paddingHorizontal: 32, borderRadius: 12 }}
          onPress={() => refetch()}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel="Retry loading dashboard"
        >
          <Text style={{ color: '#000000', fontSize: 16, fontWeight: '700' }}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  if (dashboardError && !data) {
    if (!isOnline) {
      return renderOfflineFallback('We couldn\'t reach our servers.');
    }
    return (
      <View style={styles.loadingContainer}>
        <Text style={{ color: '#EF4444', fontSize: 16, textAlign: 'center', marginBottom: 16, paddingHorizontal: 32 }}>
          {dashboardError}
        </Text>
        <Pressable
          style={{ backgroundColor: '#10B981', paddingVertical: 14, paddingHorizontal: 32, borderRadius: 12 }}
          onPress={() => refetch()}
          accessible={true}
          accessibilityRole="button"
          accessibilityLabel="Retry loading dashboard"
        >
          <Text style={{ color: '#000000', fontSize: 16, fontWeight: '700' }}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  if (!data) {
    if (!isOnline) {
      return renderOfflineFallback('Your dashboard will refresh when you\'re back online.');
    }
    return <HomeSkeleton />;
  }

  const { creditSummary } = data;
  const payCurrency = currencyCode || 'GBP';

  let creditTileEl: React.ReactElement | null = null;
  if (creditSummary != null && creditSummary.totalLimit !== 0) {
    const util = Math.min(1, Math.max(0, creditSummary.utilization ?? 0));
    const barColor =
      util < 0.3 ? '#10B981' : util < 0.7 ? '#F59E0B' : util < 0.9 ? '#F97316' : '#EF4444';
    const filledSegs = Math.min(12, Math.max(0, Math.round(util * 12)));
    const payCurrencyFactor = currencyMinorUnitFactor(payCurrency);
    const usedMinor = Math.round(creditSummary.totalUsed * payCurrencyFactor);
    const limitMinor = Math.round(creditSummary.totalLimit * payCurrencyFactor);
    const nextIso = creditSummary.nextDueDate;
    const nextDays = nextIso != null ? daysUntilDue(nextIso) : NaN;
    const showNextRow = nextIso != null && Number.isFinite(nextDays);
    const duePhrase =
      nextDays === 0 ? 'today' : nextDays === 1 ? 'tomorrow' : `in ${nextDays} days`;
    const pillUrgent = showNextRow && nextDays <= 3;
    const pillWarn = showNextRow && nextDays <= 14 && !pillUrgent;
    const nextMeta =
      creditSummary.nextDueMinor != null
        ? `${formatBalance(creditSummary.nextDueMinor, payCurrency)} · ${duePhrase}`
        : duePhrase;

    // One-line "Insight" row showing the top spend category for the last 30
    // days on the user's credit cards. Hidden entirely if we don't have data
    // yet (no transactions tied to a card account_type).
    const insightCategory = creditSummary.topCategory30d;
    const showInsightRow = insightCategory != null;
    const insightEmoji = insightCategory ? (CATEGORY_EMOJIS[insightCategory] ?? '💳') : '';

    creditTileEl = (
      <Pressable
        style={styles.creditTile}
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/connected-accounts'); }}
        accessible
        accessibilityRole="button"
        accessibilityLabel="Cards, view connected accounts"
      >
        {creditSummary.overdueCount > 0 ? (
          <View style={styles.creditOverdueBanner}>
            <AlertCircle color="#FECACA" size={16} strokeWidth={2.4} />
            <Text style={styles.creditOverdueText}>
              {creditSummary.overdueCount === 1
                ? '1 payment overdue'
                : `${creditSummary.overdueCount} payments overdue`}
            </Text>
          </View>
        ) : null}
        <View style={styles.creditTileHeader}>
          <CreditCard color="#9CA3AF" size={18} strokeWidth={2} />
          <Text style={styles.creditTileTitle}>CARDS</Text>
          <ChevronRight color="#6B7280" size={20} strokeWidth={2} />
        </View>
        <Text style={styles.creditUsedLine}>
          {formatBalance(usedMinor, payCurrency)} used of {formatBalance(limitMinor, payCurrency)}
        </Text>
        <View style={styles.creditBarRow}>
          <View style={styles.creditSegBar}>
            {Array.from({ length: 12 }, (_, i) => (
              <View
                key={i}
                style={[
                  styles.creditSeg,
                  i < filledSegs ? { backgroundColor: barColor } : styles.creditSegEmpty,
                ]}
              />
            ))}
          </View>
          <Text style={styles.creditPct}>{Math.round(util * 100)}%</Text>
        </View>
        {showNextRow ? (
          <View style={styles.creditNextRow}>
            <Text style={styles.creditNextLabel}>Next payment</Text>
            <View style={styles.creditNextRight}>
              <Text style={styles.creditNextMeta}>{nextMeta}</Text>
              <View
                style={[
                  styles.creditDuePill,
                  pillUrgent && styles.creditDuePillRose,
                  pillWarn && styles.creditDuePillAmber,
                ]}
              >
                <Text
                  style={[
                    styles.creditDuePillText,
                    pillUrgent && styles.creditDuePillTextRose,
                    pillWarn && styles.creditDuePillTextAmber,
                  ]}
                >
                  {duePhrase}
                </Text>
              </View>
            </View>
          </View>
        ) : null}
        {showInsightRow ? (
          <Text style={styles.creditInsightRow} numberOfLines={1}>
            💡 Most card spend on {insightEmoji} {insightCategory} this month
          </Text>
        ) : null}
      </Pressable>
    );
  }

  const cashflowTileEl = cashflowSummary &&
    (cashflowSummary.income.actualMinor !== 0 || cashflowSummary.expenses.totalMinor !== 0) ? (
      <CashflowTile
        summary={cashflowSummary}
        currency={payCurrency}
        onPress={handleOpenCashflowHub}
      />
    ) : null;

  const netWorthTileEl = netWorth &&
    (netWorth.netWorthMinor !== 0 || netWorth.breakdown.liquid.length > 0 || netWorth.breakdown.debt.length > 0) ? (
      <NetWorthTile
        response={netWorth}
        onPress={handleOpenNetWorthHub}
      />
    ) : null;

  // Registry-driven widget renderer — one case per widget id.
  // Each case preserves the EXACT original render condition of the section it wraps.
  function renderDashboardWidget(id: DashboardWidgetId): React.ReactNode {
    // `data` is guaranteed non-null here — renderDashboardWidget is only called
    // inside the JSX return block, which is reached only after all the !data guards.
    const d = data!;
    switch (id) {
      case 'aiWhisper':
        return (
          <View ref={whisperRef} collapsable={false}>
            <AIWhisper
              ref={aiWhisperRef}
              safeToSpend={heroSafeToSpend}
              totalLocked={d.totalLocked}
              recentTransactions={d.recentTransactions}
              currencySymbol={currencySymbol}
              currencyCode={currencyCode}
              monthlyBudget={d.monthlyBudget}
              weeklySpending={d.weeklySpending}
              categoryBudgets={d.categoryBudgets}
              goals={goals}
              primaryIntent={d.primaryIntent}
              userId={user?.id}
              onPress={handleWhisperWeeklyRecap}
            />
          </View>
        );

      case 'solonCall':
        return (
          <SolonCallCard onCall={startSolonCall} freeCallAvailable={solonFreeAvailable} />
        );

      case 'firstWins':
        // Self-hides internally once all wins are complete — preserve that by
        // always mounting it when visible; the card itself decides to render null.
        return user ? (
          <FirstWinsCard
            userId={user.id}
            hasLoggedExpense={(d.recentTransactions ?? []).length > 0}
            onLogExpense={handleOpenBottomSheet}
            onCallSolon={startSolonCall}
          />
        ) : null;

      case 'creditCard':
        return creditTileEl ?? <CreditCardDashboardCard currencyCode={currencyCode} />;

      case 'reviewTransactions':
        return (
          <ReviewTransactionsBtn
            count={pendingReviewCount}
            onPress={handleReviewTransactionsPress}
          />
        );

      case 'topGoal':
        return topGoal && topGoal.percentage < 100 ? (
          <Pressable style={styles.topGoalCard} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/goals'); }} accessible={true} accessibilityRole="button" accessibilityLabel={`${translateUiString('Top goal:')} ${topGoal.name}, ${topGoal.percentage.toFixed(0)}${translateUiString('% complete. Tap to view goals')}`}>
            <View style={styles.topGoalHeader}>
              <View style={styles.topGoalInfo}>
                <Text style={styles.topGoalEmoji}>{topGoal.emoji}</Text>
                <View>
                  <Text style={styles.topGoalLabel}>Top Goal</Text>
                  <Text style={styles.topGoalName}>{topGoal.name}</Text>
                </View>
              </View>
              <Text style={styles.topGoalPercent}>{topGoal.percentage.toFixed(0)}%</Text>
            </View>

            {/* Mini Progress Bar */}
            <View style={styles.miniProgressBar}>
              <View style={[styles.miniProgressFill, { width: `${topGoal.percentage}%` }]} />
            </View>

            {/* Quick Top-Up Buttons */}
            <View style={styles.quickTopUpRow}>
              <Zap color="#10B981" size={16} />
              <Text style={styles.quickTopUpLabel}>Quick Add:</Text>
              <Pressable
                style={[styles.quickTopUpBtn, topUpLoading === 10 && styles.quickTopUpBtnLoading]}
                onPress={(e) => { e.stopPropagation(); handleQuickTopUp(10); }}
                disabled={topUpLoading !== null}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={`${translateUiString('Quick add')} ${formatMoney(10, currencyCode)} ${translateUiString('to goal')}`}
              >
                {topUpLoading === 10 ? (
                  <ActivityIndicator size="small" color="#000" />
                ) : (
                  <Text style={styles.quickTopUpBtnText}>+{formatMoney(10, currencyCode)}</Text>
                )}
              </Pressable>
              <Pressable
                style={[styles.quickTopUpBtn, topUpLoading === 50 && styles.quickTopUpBtnLoading]}
                onPress={(e) => { e.stopPropagation(); handleQuickTopUp(50); }}
                disabled={topUpLoading !== null}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={`${translateUiString('Quick add')} ${formatMoney(50, currencyCode)} ${translateUiString('to goal')}`}
              >
                {topUpLoading === 50 ? (
                  <ActivityIndicator size="small" color="#000" />
                ) : (
                  <Text style={styles.quickTopUpBtnText}>+{formatMoney(50, currencyCode)}</Text>
                )}
              </Pressable>
            </View>
          </Pressable>
        ) : null;

      case 'habitChange':
        return (
          <HabitChangeCard
            onOpenDetail={handleOpenHabitDetail}
          />
        );

      case 'budgetRebalance':
        return (
          <BudgetRebalanceCard
            currentBudgets={d.categoryLimitsRaw ?? EMPTY_CATEGORY_LIMITS}
            monthlyIncome={d.monthlyIncome}
            goals={goals}
            currencySymbol={currencySymbol}
            onApply={handleBudgetRebalanceApply}
          />
        );

      case 'solonFlags':
        return (
          <SolonFlagsCard
            currencySymbol={currencySymbol}
            onFlagPress={handleSolonFlagPress}
          />
        );

      case 'taxCard':
        if (!regionResolved) return null;
        if (isUk && d.monthlyIncome > 0) {
          return (
            <UkTaxCard
              gross={d.monthlyIncome * 12}
              employmentType="employed"
            />
          );
        }
        if (!isUk && d.monthlyIncome > 0) {
          return <RegionTaxCard gross={d.monthlyIncome * 12} />;
        }
        return null;

      case 'categoryBudgets':
        return (
          <CategoryBudgetProgress
            budgets={d.categoryBudgets || EMPTY_CATEGORY_BUDGETS}
            currencySymbol={currencySymbol}
            currencyCode={currencyCode}
            summary={d.weeklyBudget}
            onEditPress={handleOpenBudgetModal}
          />
        );

      case 'monthlyReview':
        return (
          <MonthlyReviewCardNew
            monthlyIncome={
              d.monthlyIncomeFromAccounts > 0
                ? d.monthlyIncomeFromAccounts
                : d.monthlyIncome
            }
            totalSpentThisMonth={d.totalSpentThisMonth}
            netSavings={d.netSavings}
            categorySpending={d.categorySpending}
            currencySymbol={reviewCurrencySymbol}
            currencyCode={reviewCurrencyCode}
            weeklySurplus={d.netSavings > 0 ? d.netSavings * 0.2 : 0}
            goals={goals}
            conversionVersion={conversionVersion}
          />
        );

      // Skeleton only when a prior session cached data for this user (known
      // Pro) — free users resolve these fetches to 402/null, and a skeleton
      // that vanishes reintroduces the layout shift for them.
      case 'cashflow':
        if (!cashflowFetchResolved && user?.id && cashflowSummaryCache.has(user.id)) {
          return <AsyncProTileSkeleton title="CASHFLOW" />;
        }
        if (cashflowFetchFailed && !cashflowTileEl) {
          return (
            <AsyncProTileError
              title="CASHFLOW"
              onRetry={retryCashflowTile}
            />
          );
        }
        if (!cashflowTileEl) return null;
        return (
          <View>
            {cashflowFetchFailed ? (
              <ProTileRefreshBanner onRetry={retryCashflowTile} />
            ) : null}
            {cashflowTileEl}
          </View>
        );

      case 'netWorth':
        if (!netWorthFetchResolved && user?.id && netWorthCache.has(user.id)) {
          return <AsyncProTileSkeleton title="NET WORTH" />;
        }
        if (netWorthFetchFailed && !netWorthTileEl) {
          return (
            <AsyncProTileError
              title="NET WORTH"
              onRetry={retryNetWorthTile}
            />
          );
        }
        if (!netWorthTileEl) return null;
        return (
          <View>
            {netWorthFetchFailed ? (
              <ProTileRefreshBanner onRetry={retryNetWorthTile} />
            ) : null}
            {netWorthTileEl}
          </View>
        );

      default:
        return null;
    }
  }

  const dashboardTree = (
    <BottomSheetModalProvider>
      <View style={styles.container}>
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.content}
            // Suspend scrolling while a widget is being dragged so the pan owns
            // the vertical axis (belt to activateAfterLongPress's suspenders).
            scrollEnabled={draggingIdJS === null}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  // Trigger a bank sync FIRST so newly-cleared bank transactions
                  // (e.g. a Locked→Nafil App pot move that hasn't hit the
                  // hourly cron yet) actually land before the dashboard
                  // refetches. Fire-and-forget — the realtime listener on
                  // `transactions` will refetch the dashboard automatically
                  // when new rows arrive, so we don't need to await.
                  void syncAllBankProviders().catch(() => {});
                  refetch();
                  void fetchCashflowSummary(true);
                  void fetchNetWorth(true);
                  // FIX (BUG-26-4b): pull-to-refresh also regenerates the AI
                  // Whisper for Pro users. silent:true prevents the paywall
                  // from popping on swipe for free users.
                  aiWhisperRef.current?.fetchAIWhisper(true, { silent: true });
                }}
                tintColor="#10B981"
                colors={['#10B981']}
              />
            }
          >
            {cardAlertsFetchFailed && cardAlerts.length === 0 ? (
              <CardAlertsErrorBanner onRetry={retryCardAlerts} />
            ) : null}
            {cardAlerts.length > 0 ? (
              <ActiveCardAlerts
                alerts={cardAlerts}
                onDismiss={dismissCardAlert}
                onViewCard={(bankAccountId) => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push(`/credit-card/${bankAccountId}` as Href); }}
              />
            ) : null}
            {cardAlertsFetchFailed && cardAlerts.length > 0 ? (
              <ProTileRefreshBanner onRetry={retryCardAlerts} />
            ) : null}

            {/* Hero Section — Wallet Balance + Safe-to-Spend */}
            <View ref={heroRef} collapsable={false} style={styles.hero}>
              {/* New Balance Header implementation */}
              <BalanceHeader
                safeToSpend={heroSafeToSpend}
                walletBalance={data.walletBalance}
                heroBalanceAmount={data.totalBalance}
                dailyBudget={dailyBudget}
                currencyCode={currencyCode}
                pulseAnim={pulseAnim}
                onEditWallet={handleEditWallet}
                yesterdaySafeToSpend={data.yesterdaySafeToSpend}
                isStretchMode={data.isStretchMode}
                stretchHorizonDays={data.stretchHorizonDays}
                safeToSpendPages={safeToSpendPages}
                loggingStreak={loggingStreak}
                leftAction={
                  !editMode ? (
                    <StashPressable
                      ref={customizeRef}
                      collapsable={false}
                      style={styles.heroSideButton}
                      onPress={() => {
                        try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch {}
                        setEditMode(true);
                      }}
                      accessible
                      accessibilityRole="button"
                      accessibilityLabel={translateUiString('Customize dashboard')}
                    >
                      <SlidersHorizontal size={18} color="#9CA3AF" strokeWidth={2} />
                    </StashPressable>
                  ) : undefined
                }
                rightAction={
                  <Pressable
                    style={styles.heroSideButton}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                      router.push('/audit');
                    }}
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel="View reports"
                  >
                    <FileText color="#10B981" size={18} />
                  </Pressable>
                }
              />

              {/* Pots sub-metric */}
              {data.totalLocked > 0 && (
                <Text style={styles.heroPotsText}>
                  {formatMoney(data.totalLocked, currencyCode)} locked in Pots
                </Text>
              )}

              {/* The ring's "of £X/day" caption now covers the daily-budget
                  line, so only the windfall / stretch hints remain here. */}
              {data.todayWindfall > 0 ? (
                <Text style={styles.heroSubtext}>
                  Includes <Text style={{ color: '#FBBF24', fontWeight: '700' }}>{formatMoney(data.todayWindfall, currencyCode)}</Text> windfall
                </Text>
              ) : data.isStretchMode ? (
                <Text style={styles.heroSubtext}>
                  Log income via Add Cash when received
                </Text>
              ) : null}
              {refreshing && (
                <View style={styles.updatingContainer}>
                  {/* B12 — branded coin-flip refresh spinner (all-2/Pull To Refresh) */}
                  <CoinFlipSpinner />
                  <Text style={styles.updatingText}>Updating...</Text>
                </View>
              )}
            </View>

            {/* Hourly-pay check-in chip — only visible when an hourly earner's
                payday check-in is actually pending. Light single-row card, not
                a task-y banner: tap opens the sheet BiometricVault owns. */}
            {hourlyCheckinPending && (
              <Pressable
                style={styles.hourlyCheckinChip}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  requestCheckinSheet();
                }}
                accessibilityRole="button"
                accessibilityLabel="Payday — log your hours"
              >
                <Text style={styles.hourlyCheckinChipEmoji}>💰</Text>
                <Text style={styles.hourlyCheckinChipText}>Payday — log your hours</Text>
                <ChevronRight size={16} color="#10B981" />
              </Pressable>
            )}

            {/* "Your dashboard got a refresh" one-shot notice (2026-07-22
                default-layout reset). Gated on dashboardLayout.wasResetToDefault
                itself — NOT just the nudge's shouldShow — because shouldShow
                alone can't distinguish a fresh new user (nothing to reset,
                never should see this) from an existing user whose layout was
                actually reset. Suppresses the generic "Did you know?" edit
                hint below so a reset user doesn't see two dashboard-editing
                banners stacked on first launch. */}
            {(() => {
              const showDefaultResetBanner =
                dashboardLayout.wasResetToDefault && dashboardDefaultResetNudge.shouldShow && !editMode;
              return (
                <>
                  {showDefaultResetBanner && (
                    <View style={styles.dashboardEditHintWrap}>
                      <NudgeBanner
                        title={translateUiString('Your dashboard got a refresh')}
                        body={translateUiString("We've set it to a new default layout. Tap the sliders icon any time to add, hide, or rearrange your cards.")}
                        ctaLabel={translateUiString('Customize')}
                        onPressCta={() => {
                          dashboardDefaultResetNudge.markActed();
                          try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch {}
                          setEditMode(true);
                        }}
                        onDismiss={dashboardDefaultResetNudge.dismiss}
                        testID="dashboard-default-reset-banner"
                      />
                    </View>
                  )}

                  {/* "Did you know?" one-shot hint (U1) — points at the edit-mode
                      flow below. Hidden while already editing so it never overlaps
                      the edit-mode chrome it's advertising, and hidden alongside
                      the default-reset banner above so the two never stack. */}
                  {dashboardEditNudge.shouldShow && !editMode && !showDefaultResetBanner && (
                    <View style={styles.dashboardEditHintWrap}>
                      <NudgeBanner
                        title={translateUiString('Did you know?')}
                        body={translateUiString('You can edit your dashboard — remove or rearrange widgets to make it yours.')}
                        ctaLabel={translateUiString('Try it')}
                        onPressCta={() => {
                          dashboardEditNudge.markActed();
                          try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch {}
                          setEditMode(true);
                        }}
                        onDismiss={dashboardEditNudge.dismiss}
                        testID="dashboard-edit-hint-banner"
                      />
                    </View>
                  )}
                </>
              );
            })()}

            {/* Registry-driven middle stack — widgets are shown/hidden/reordered
                by the user via DashboardCustomizeModal, or live in editMode (U2)
                via the per-widget remove badge below. The old "Show more/less"
                toggle is replaced by per-widget visibility (categoryBudgets,
                monthlyReview, cashflow, netWorth are defaultHidden=true). */}
            {/* NON-EDIT: plain stack, byte-identical to before — no wrapper
                chrome, no layout animation on data churn. */}
            {!editMode &&
              dashboardLayout.visibleOrder.map((id) => {
                const widgetEl = renderDashboardWidget(id);
                if (!widgetEl) return null;
                return (
                  <ReanimatedAnimated.View key={id}>{widgetEl}</ReanimatedAnimated.View>
                );
              })}

            {/* EDIT MODE: the map covers the FULL order — hidden widgets render
                in place as low-opacity "ghosts" with a "+" add badge, showing
                the registry placeholder (icon + title + description) so the
                user sees what they'd be adding back. Each row has a grip handle
                (long-press to drag-reorder) and its badge lives in a flex
                header — no absolute corner badge that could overlap a
                neighbour. Rendering from `dragOrder` while a drag is active
                lets siblings slide via LinearTransition. */}
            {editMode && (
              <View style={styles.editStack}>
                {/* Edit-mode drag hint (U4) — compact one-shot banner at the
                    top of the edit list, first time the user enters edit mode. */}
                {dashboardDragHintNudge.shouldShow && (
                  <View style={styles.dragHintBanner} testID="dashboard-drag-hint-banner">
                    <View style={styles.dragHintTextWrap}>
                      <Text style={styles.dragHintTitle}>{translateUiString('Rearrange your dashboard')}</Text>
                      <Text style={styles.dragHintBody}>
                        {translateUiString('Hold the grip handle and drag a card to move it. Tap the eye to hide it — hidden cards stay in Add widgets.')}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => dashboardDragHintNudge.dismiss()}
                      style={styles.dragHintClose}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={translateUiString('Dismiss tip')}
                    >
                      <X size={16} color="#9CA3AF" />
                    </Pressable>
                  </View>
                )}
                {(dragOrder ?? dashboardLayout.order).map((id) => {
                  const isGhost = dashboardLayout.isHidden(id);
                  // A ghost NEVER mounts the live widget body — it always
                  // renders the registry placeholder below. This is not just a
                  // side-effect guard (monthlyReview's mount fires a calendar
                  // prompt + Gemini audit): `renderDashboardWidget` returns a
                  // mounted ELEMENT, which is truthy even when the component's
                  // own render returns null (Pro gates, zero-count empty
                  // states). So `widgetEl ?? placeholder` could never fall
                  // through, and every self-hiding hidden widget became an
                  // empty dashed box with a "+" badge and nothing inside.
                  // Registry placeholder is now built for EVERY row, not just
                  // ghosts: a visible widget that self-hides on no data used to
                  // render as a nameless empty dashed box. DashboardEditRow
                  // measures the body and swaps this in when it paints nothing.
                  const meta = getWidgetMeta(id);
                  const widgetEl = isGhost ? null : renderDashboardWidget(id);
                  const ghostLocked = isGhost && Boolean(meta?.proFeature) && !viewerIsPro;
                  const PlaceholderIcon = meta?.icon;
                  const placeholder = meta && PlaceholderIcon ? (
                    <View style={styles.ghostPlaceholderCard}>
                      <View style={styles.ghostPlaceholderIconWrap}>
                        <PlaceholderIcon size={20} color="#9CA3AF" strokeWidth={1.8} />
                      </View>
                      <View style={styles.ghostPlaceholderText}>
                        <Text style={styles.ghostPlaceholderTitle}>{translateUiString(meta.title)}</Text>
                        <Text style={styles.ghostPlaceholderDesc} numberOfLines={2}>
                          {translateUiString(meta.description)}
                        </Text>
                      </View>
                    </View>
                  ) : null;
                  // A visible widget can also return a literal null (topGoal with
                  // no goal). Showing the placeholder keeps the row reorderable
                  // and removable instead of making it vanish from edit mode.
                  const content = widgetEl ?? placeholder;
                  // Nothing to draw and no registry entry to name it — an
                  // unnamed row would be exactly the empty box we're removing.
                  if (!content) return null;
                  return (
                    <DashboardEditRow
                      key={id}
                      id={id}
                      content={content}
                      fallback={isGhost ? null : placeholder}
                      isGhost={isGhost}
                      ghostLocked={ghostLocked}
                      widgetName={translateUiString(getWidgetMeta(id)?.title ?? id)}
                      animate={!reduceMotion}
                      isActive={draggingIdJS === id}
                      draggingId={draggingId}
                      dragY={dragY}
                      onMeasure={handleRowMeasure}
                      onDragBegin={handleDragBegin}
                      onDragMove={handleDragMove}
                      onDragEnd={handleDragEnd}
                      onSettleDone={handleSettleDone}
                      onToggleHidden={(wid, hidden) => dashboardLayout.setHidden(wid as DashboardWidgetId, hidden)}
                      onLockedPress={() => openPaywall(meta?.proFeature)}
                    />
                  );
                })}
              </View>
            )}

            {/* Section header — cashflow/debt/bills/grid follow, so the label
                is "Your money", not "Recent Activity" (transactions live in
                the Activity card inside the grid). */}
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeaderTitle}>Your money</Text>
              {/* Actions scroll horizontally so the pills never overlap / clip on
                  narrow screens — swipe to reach Scan / Import History. */}
              <ScrollView
                horizontal
                directionalLockEnabled
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                style={styles.sectionHeaderActionsScroll}
                contentContainerStyle={styles.sectionHeaderActions}
              >
                {/* Add money — first in row (most prominent) */}
                <Pressable style={styles.importPillBtn} onPress={() => setAddCashVisible(true)} accessible={true} accessibilityRole="button" accessibilityLabel="Add money to your account">
                  <Wallet size={13} color="#10B981" />
                  <Text style={[styles.importBtnText, { color: '#10B981' }]}>Add money</Text>
                </Pressable>
                <Pressable style={styles.importPillBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/scan-expenses' as Href); }} accessible={true} accessibilityRole="button" accessibilityLabel="Scan transaction screenshots">
                  <ScanLine size={13} color="#10B981" />
                  <Text style={[styles.importBtnText, { color: '#10B981' }]}>Scan</Text>
                </Pressable>
                <Pressable style={styles.importPillBtn} onPress={handleOpenImportSheet} accessible={true} accessibilityRole="button" accessibilityLabel="Import transaction history">
                  <Upload size={13} color="#9CA3AF" />
                  <Text style={styles.importBtnText}>Import History</Text>
                </Pressable>
              </ScrollView>
            </View>

            {/* Debt summary — auto-updates from useDashboardData. Only renders
                when the user is tracking at least one debt. Lets the user
                flip avalanche/snowball per debt inline. */}
            {data.debtSummary && data.debtSummary.debts.length > 0 && (
              <DebtSummaryCard
                debtSummary={data.debtSummary}
                currencyCode={currencyCode}
                onUpdate={refetch}
                onDebtPaidOff={(name) => setDebtPaidName(name)}
              />
            )}

            {/* UpcomingBillsCard removed (Feature I) — the unified
                /obligations screen is now the single surface for bills,
                subscriptions, and BNPL. Discoverable via the carousel
                "See all" link below. */}

            {/* Bottom Grid (Budget, Wallet, Locked, Goals, Activity) */}
            <View style={styles.grid}>
              {/* Monthly Budget Card — tappable to edit */}
              <Pressable style={[styles.card, styles.cardHalf]} onPress={() => setBudgetModalVisible(true)} accessible={true} accessibilityRole="button" accessibilityLabel={`${translateUiString('Monthly budget to spend:')} ${formatMoney(data.monthlyBudget, currencyCode)}${data.savingsMonthlyBudget > 0 ? `${translateUiString(', plus ')}${formatMoney(data.savingsMonthlyBudget, currencyCode)}${translateUiString(' set aside to savings')}` : ''}${translateUiString('. Tap to edit')}`}>
                <View style={styles.cardHeader}>
                  <Coins color="#10B981" size={24} strokeWidth={1.5} />
                  <Text style={styles.cardTitle}>Budget</Text>
                  <Pencil size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
                </View>
                <Text style={styles.cardAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{formatMoney(data.monthlyBudget, currencyCode)}</Text>
                {data.savingsMonthlyBudget > 0 ? (
                  <Text style={[styles.cardLabel, { color: '#A7F3D0' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                    + {formatMoney(data.savingsMonthlyBudget, currencyCode)} to Savings
                  </Text>
                ) : (
                  <Text style={styles.cardLabel}>Monthly Limit</Text>
                )}
                <Text style={styles.cardTapHint}>Tap to edit</Text>
              </Pressable>

              {/* Total Balance card — tappable to edit wallet. Labelled "Total
                  Balance" (Wallet + Pots − Debt) to stop clashing with the
                  bank-linked Net Worth tile in the Show-more group. */}
              <Pressable style={[styles.card, styles.cardHalf]} onPress={() => setWalletModalVisible(true)} accessible={true} accessibilityRole="button" accessibilityLabel={`${translateUiString('Total balance:')} ${formatMoney(data.totalBalance, currencyCode)}${translateUiString('. Tap to edit wallet')}`}>
                <View style={styles.cardHeader}>
                  <Wallet color="#10B981" size={24} strokeWidth={1.5} />
                  <Text style={styles.cardTitle}>Total Balance</Text>
                  <Pencil size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
                </View>
                <Text style={[styles.cardAmount, { color: data.totalBalance < 0 ? '#EF4444' : '#FFFFFF' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
                  {formatMoney(data.totalBalance, currencyCode)}
                </Text>
                <Text style={styles.cardLabel}>
                  {data.totalDebt > 0 ? 'Wallet + Pots − Debt' : 'Wallet + Pots'}
                </Text>
                <Text style={styles.cardTapHint}>Tap to edit</Text>
              </Pressable>

              {/* Locked in Pots Card — tappable to navigate to Pots */}
              <Pressable style={[styles.card, styles.cardHalf]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/spending'); }} accessible={true} accessibilityRole="button" accessibilityLabel={`${translateUiString('Locked in pots:')} ${formatMoney(data.totalLocked, currencyCode)}${translateUiString('. Tap to view pots')}`}>
                <View style={styles.cardHeader}>
                  <Lock color="#10B981" size={24} strokeWidth={1.5} />
                  <Text style={styles.cardTitle}>In Pots</Text>
                  <ChevronRight size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
                </View>
                <Text style={styles.cardAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{formatMoney(data.totalLocked, currencyCode)}</Text>
                <Text style={styles.cardLabel}>Locked Away</Text>
                <Text style={styles.cardTapHint}>Tap to view</Text>
              </Pressable>

              {/* Goals Card — tappable to navigate to Goals */}
              <Pressable style={[styles.card, styles.cardHalf]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/goals'); }} accessible={true} accessibilityRole="button" accessibilityLabel={goals.length > 0 ? `Goals: ${goals[0].name} at ${goals[0].percentage.toFixed(0)}%` : 'Goals: No goals yet. Tap to create one'}>
                <View style={styles.cardHeader}>
                  <Target color="#10B981" size={24} strokeWidth={1.5} />
                  <Text style={styles.cardTitle}>Goals</Text>
                  <ChevronRight size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
                </View>
                {goals.length > 0 ? (
                  <>
                    <Text style={styles.cardAmount}>{goals[0].percentage.toFixed(0)}%</Text>
                    <Text style={styles.cardLabel}>{goals[0].emoji} {goals[0].name}</Text>
                    <View style={styles.progressBar}>
                      <View style={[styles.progressFill, { width: `${goals[0].percentage}%` }]} />
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={styles.cardAmount}>--</Text>
                    <Text style={styles.cardLabel}>No goals yet</Text>
                    <Text style={styles.cardTapHint}>Tap to create</Text>
                  </>
                )}
              </Pressable>

              {/* Activity Card — tappable to view activity */}
              <Pressable
                style={[styles.card, styles.cardHalf]}
                onPress={() => setActivityModalVisible(true)}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={
                  feedLoading
                    ? 'Loading recent activity'
                    : feedError
                      ? 'Activity unavailable. Tap to retry'
                      : activities.length === 0
                        ? 'No recent activity. Tap to view'
                        : `Recent activity: ${activities.slice(0, 2).map((a) => a.description).join(', ')}. Tap to view`
                }
              >
                <View style={styles.cardHeader}>
                  <TrendingUp color="#10B981" size={24} strokeWidth={1.5} />
                  <Text style={styles.cardTitle}>Activity</Text>
                  <ChevronRight size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
                </View>
                {feedLoading ? (
                  <Text style={styles.cardLabel}>Loading activity…</Text>
                ) : feedError ? (
                  <>
                    <Text style={styles.cardLabel}>Activity unavailable</Text>
                    <Text style={styles.cardTapHint}>Tap to retry</Text>
                  </>
                ) : activities.length === 0 ? (
                  <>
                    <Text style={styles.cardLabel}>No recent activity</Text>
                    <Text style={styles.cardTapHint}>Tap to view</Text>
                  </>
                ) : (
                  <View style={styles.transactions}>
                    {activities.slice(0, 2).map((activity) => (
                      <View key={activity.id} style={styles.transaction}>
                        <Text style={styles.transactionDesc} numberOfLines={1}>
                          {activity.description}
                        </Text>
                        <Text style={[styles.transactionAmount, activity.amount < 0 && styles.transactionNegative]}>
                          {formatMoney(activity.amount, currencyCode)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </Pressable>

              {/* Subscriptions Card — interactive carousel.
                  Footer "See all" links to the unified Bills & Subscriptions
                  screen (Feature I). */}
              <View style={[styles.card, styles.cardHalf, { padding: 0, overflow: 'hidden' }]}>
                <SubscriptionCarousel
                  currencySymbol={currencySymbol || '$'}
                  currencyCode={currencyCode || 'USD'}
                  onUpdate={refetch}
                  refetchToken={subRefetchToken}
                  compact={true}
                />
                <Pressable
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/obligations' as Href); }}
                  style={styles.seeAllBillsLink}
                  accessibilityRole="button"
                  accessibilityLabel={translateUiString('See all bills & subscriptions')}
                >
                  <Text style={styles.seeAllBillsText}>{translateUiString('See all bills & subscriptions')}</Text>
                  <ChevronRight size={12} color="#4B5563" />
                </Pressable>
              </View>

              {/* Split Bills Card — taps through to /split-bill where the user
                  can create new bills or open one to mark paid. */}
              <SplitBillCard userId={user?.id} currencyCode={currencyCode} />

              {/* Money Profile — compact entry to the full archetype / baselines
                  / drift screen (replaces the old full-width card). */}
              <MoneyProfileTile onPress={handleOpenMoneyProfile} />
            </View>


          </ScrollView>

          {/* Secondary FAB — Add Debt. Sits above the primary FAB so users
              have a parallel entry point for "track a debt" alongside
              "log an expense". Hidden in edit mode — it shares the same
              bottom-center/right FAB tray as the Done/Add widgets chrome. */}
          {!editMode && (
            <Pressable
              style={styles.fabSecondary}
              onPress={handleOpenDebtSheet}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Add a debt to track"
            >
              <Text style={styles.fabSecondaryText}>+ Debt</Text>
            </Pressable>
          )}

          {/* Floating Action Button */}
          {!editMode && (
            <Pressable
              ref={fabRef}
              collapsable={false}
              style={styles.fab}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                handleOpenBottomSheet();
              }}
              onLongPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                setShowSwipeQueue(true);
              }}
              delayLongPress={400}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel="Log a transaction. Hold to open review queue."
            >
              <Plus color="#000000" size={28} strokeWidth={2.5} />
            </Pressable>
          )}

          {/* Edit-mode floating chrome — replaces the FABs above while editing.
              "Add widgets" reopens the existing DashboardCustomizeModal (the
              add-back/reorder surface); "Done" exits edit mode. */}
          {editMode && (
            <View style={styles.editModeChrome} pointerEvents="box-none">
              <StashPressable
                style={styles.editModeAddWidgetsBtn}
                onPress={() => {
                  try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch {}
                  setCustomizeVisible(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Add widgets')}
              >
                <Text style={styles.editModeAddWidgetsText}>{translateUiString('Add widgets')}</Text>
              </StashPressable>
              <StashPressable
                style={styles.editModeDoneBtn}
                onPress={() => {
                  try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch {}
                  // Auto-mark the drag hint seen if it was actually shown
                  // during this edit-mode session (U4) — a user who opened
                  // edit mode, saw the hint, and hit Done shouldn't see it
                  // again next time even without explicitly dismissing it.
                  if (dragHintShownRef.current) {
                    dashboardDragHintNudge.dismiss();
                  }
                  setEditMode(false);
                }}
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Done')}
              >
                <Text style={styles.editModeDoneText}>{translateUiString('Done')}</Text>
              </StashPressable>
            </View>
          )}

          {/* Transaction Bottom Sheet — the "+" can switch to Add money (income)
              instead of only logging an expense. */}
          <TransactionBottomSheet
            ref={bottomSheetRef}
            onTransactionAdded={handleTransactionAdded}
            currencySymbol={currencySymbol}
            onAddMoney={() => setAddCashVisible(true)}
          />

          {/* Debt Bottom Sheet — parallel to Add Transaction. */}
          <DebtBottomSheet ref={debtSheetRef} onDebtAdded={handleDebtAdded} currencySymbol={currencySymbol} />
          <SolonImpulseModal
            visible={solonImpulseVisible}
            onClose={() => setSolonImpulseVisible(false)}
            currencySymbol={currencySymbol}
          />

          {/* Bank Import Modal */}
          <Modal
            visible={importModalVisible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={() => setImportModalVisible(false)}
          >
            <View style={{ flex: 1, backgroundColor: '#111827' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', padding: 16, paddingTop: 20 }}>
                <Pressable onPress={() => setImportModalVisible(false)} style={{ padding: 8 }}>
                  <Text style={{ color: '#10B981', fontSize: 16, fontWeight: '600' }}>Close</Text>
                </Pressable>
              </View>
              <BankImportScreen />
            </View>
          </Modal>

          {/* Activity Modal */}
          <ActivityModal
            visible={activityModalVisible}
            onClose={() => setActivityModalVisible(false)}
            activities={activities}
            categorySpending={categorySpending}
            currencySymbol={currencySymbol}
            currencyCode={currencyCode}
            loading={feedLoading}
            error={feedError}
            onRetry={refetchFeed}
            onTransactionChanged={() => { refetch(); refetchFeed(); }}
          />

          {/* Add Cash Modal — surfaced from the "Your money" header and transaction sheet */}
          <AddCashModal
            visible={addCashVisible}
            onClose={() => setAddCashVisible(false)}
            currencySymbol={currencySymbol}
            onSuccess={handleTransactionAdded}
          />

          {/* Dashboard Customise Modal — shares the screen's single layout instance
              so reorder/hide/pin edits reflect on the dashboard immediately. */}
          <DashboardCustomizeModal
            visible={customizeVisible}
            onClose={() => setCustomizeVisible(false)}
            layout={dashboardLayout}
          />

          {/* Budget Edit Modal */}
          <EditBudgetModal
            visible={budgetModalVisible}
            onClose={() => { setBudgetModalVisible(false); setBudgetProposal(null); }}
            monthlyBudget={data.monthlyBudget}
            currencySymbol={currencySymbol}
            currencyCode={currencyCode}
            onUpdateBudget={updateBudget}
            onSaved={refetch}
            proposedCategoryLimits={budgetProposal?.limits}
            proposalRationale={budgetProposal?.rationale}
            goals={goals}
            monthlyIncome={
              data.monthlyIncomeFromAccounts > 0
                ? data.monthlyIncomeFromAccounts
                : data.monthlyIncome
            }
          />

          {/* Wallet Balance Edit Modal */}
          <EditWalletModal
            visible={walletModalVisible}
            onClose={() => setWalletModalVisible(false)}
            currentBalance={data.walletBalance}
            currencySymbol={currencySymbol}
            currencyCode={currencyCode}
            onBalanceUpdated={refetch}
          />

          {/* Subscription Toast */}
          <SubscriptionToast
            visible={subToastVisible}
            merchantName={detectedSub?.merchant || ''}
            onTap={() => {
              setSubToastVisible(false);
              setSubModalVisible(true);
            }}
            onDismiss={() => setSubToastVisible(false)}
          />

          {/* Subscription Confirm Modal */}
          <SubscriptionConfirmModal
            visible={subModalVisible}
            subscription={detectedSub}
            currencySymbol={data.currencySymbol}
            currencyCode={currencyCode}
            onConfirm={handleConfirmSubscription}
            onDismiss={() => {
              setSubModalVisible(false);
              setDetectedSub(null);
              refetch(); // Re-fetch to update Safe-to-Spend
            }}
          />

          {/* Shake-to-log promo nudge */}
          <Modal
            visible={shakePromptVisible}
            transparent
            animationType="fade"
            onRequestClose={() => setShakePromptVisible(false)}
          >
            <Pressable
              style={styles.nudgeBackdrop}
              onPress={() => setShakePromptVisible(false)}
            />
            <View style={styles.nudgeCard}>
              <Text style={styles.nudgeEmoji}>📳</Text>
              <Text style={styles.nudgeTitle}>Enable shake to add?</Text>
              <Text style={styles.nudgeBody}>
                Shake your phone 3 times to instantly log an expense. Works whenever the app is open — and sends you a notification if you shake while it's in the background. Turn this off anytime in your profile.
              </Text>
              <Pressable
                style={styles.nudgeUpgradeBtn}
                onPress={async () => {
                  await setShakeEnabled(true);
                  setShakePromptVisible(false);
                }}
              >
                <Text style={styles.nudgeUpgradeText}>Enable Shake</Text>
              </Pressable>
              <Pressable
                style={styles.nudgeManualBtn}
                onPress={() => setShakePromptVisible(false)}
              >
                <Text style={styles.nudgeManualText}>Not now</Text>
              </Pressable>
            </View>
          </Modal>

          {/* Notification permission pre-prompt */}
          <NotificationPrePrompt
            visible={notifPromptVisible}
            onEnable={handleNotifEnable}
            onDismiss={handleNotifDismiss}
          />

          {/* Feature tour — welcome (post-onboarding) or what's-new (existing users), once per tour version */}
          {tourMode && (
            <FeatureTourModal
              visible
              mode={tourMode}
              slides={tourSlides ?? undefined}
              taxRoute={regionResolved && isUk ? '/uk-tax' : '/region-tax'}
              onClose={handleTourClose}
            />
          )}

          {/* What Stash can do — per-release carousel, re-fires on every app version bump */}
          {whatsNewSlides && (
            <FeatureTourModal
              visible
              slides={whatsNewSlides}
              onClose={handleWhatsNewClose}
            />
          )}

          {/* Weekly Recap Modal */}
          <WeeklyRecapModal
            visible={weeklyRecapVisible}
            onClose={() => {
              recapVisibleRef.current = false;
              setWeeklyRecapVisible(false);
            }}
            userId={user?.id}
            currencyCode={currencyCode}
          />

          {/* Pro Paywall */}
          <ProPaywallModal
            visible={paywallVisible}
            trigger="solon_gate"
            onClose={() => setPaywallVisible(false)}
            onSubscribe={async () => {
              // FIX (BUG-26-6): await the RC→Supabase sync BEFORE re-reading
              // state. Previously this was fire-and-forget, so the carousel
              // refetched before the new 'Stash AI Pro' row existed and the
              // yearly subscription never showed up in the tracked-subs list.
              try {
                await ensureStashProSync();
              } catch {
                // swallowed — carousel still refreshes, row may appear on next focus
              }
              // Bump the carousel's remount key so the freshly-written
              // subscriptions row is reflected immediately.
              setSubRefetchToken(k => k + 1);
              refetch();
            }}
          />

          {/* Sean-Ellis PMF survey — once, to the activated cohort */}
          <PmfSurveyModal
            visible={pmfVisible}
            onSubmit={handlePmfSubmit}
            onDismiss={handlePmfDismiss}
          />

          {/* Subscription Auto-Billed Modal */}
          {billingResult && (
            <SubscriptionBilledModal
              visible={billedModalVisible}
              billed={billingResult.billed}
              totalDeducted={billingResult.totalDeducted}
              newBalance={billingResult.newBalance}
              currencySymbol={billingResult.currencySymbol}
              onDismiss={() => setBilledModalVisible(false)}
            />
          )}

          {/* Swipe Queue Modal — nest SafeAreaProvider so insets resolve inside
              RN Modal (parent provider doesn't propagate across the modal root). */}
          <Modal
            visible={showSwipeQueue}
            animationType="slide"
            presentationStyle="fullScreen"
            onRequestClose={() => setShowSwipeQueue(false)}
          >
            <SafeAreaProvider>
              <View style={styles.swipeQueueModal}>
                <SwipeQueue
                  onClose={() => { setShowSwipeQueue(false); fetchPendingReviewCount(); }}
                  onAddTransaction={() => {
                    setShowSwipeQueue(false);
                    setTimeout(() => handleOpenBottomSheet(), 300);
                  }}
                  currencySymbol={currencySymbol}
                />
              </View>
            </SafeAreaProvider>
          </Modal>

          {/* First-run hero — brief coach welcome, then the persistent First
              Wins checklist (above) carries guidance. Supersedes the old
              5-slide tutorial; the hero itself suppresses the legacy 9-slide
              feature tour for new users, so onDone no longer chains it. */}
          {user && (
            <FirstRunTutorial
              userId={user.id}
              name={nickname ?? undefined}
              onVisibilityChange={(visible, isFirstRun) => {
                setFirstRunHeroOnScreen(visible);
                // A replay proves the chain already completed in an earlier
                // launch. Recording it here is what lets returning users reach
                // the walkthrough and the other secondary prompts at all.
                if (!isFirstRun) setFirstRunReadyUserId(user.id);
              }}
              onDone={handleFirstRunDone}
            />
          )}

          {/* Guided coach-mark walkthrough — the "show me how" tour. Runs after
              the hero (new users) or once on mount (existing users). Spotlights
              the real Safe-to-Spend ring, AI Whisper, and + button. */}
          {user && (
            <CoachMarks
              userId={user.id}
              steps={walkthroughSteps}
              active={walkthroughActive}
              onClose={() => {
                walkthroughActiveRef.current = false;
                setWalkthroughActive(false);
              }}
            />
          )}

          {/* Debt payoff celebration — hoisted here so it survives the
              DebtSummaryCard unmounting once the paid-off debt is removed. */}
          <DebtPaidCelebration
            visible={debtPaidName != null}
            debtName={debtPaidName ?? ''}
            onClose={() => setDebtPaidName(null)}
          />
      </View>
    </BottomSheetModalProvider>
  );

  // Phase 2 dashboard-freeze tripwire. Zero overhead when off: no <Profiler>
  // instrumentation is mounted at all, dashboardTree is returned as-is.
  return isRenderStormTripwireEnabled() ? (
    <Profiler id="dashboard" onRender={handleDashboardProfilerRender}>
      {dashboardTree}
    </Profiler>
  ) : dashboardTree;
}

// Memoized — dashboard-render-cost pass. Rendered from the widget switch,
// which redraws every widget's JSX on any unrelated re-render. `response` is
// dashboard state (only replaced on refetch) and `onPress` is the hoisted
// handleOpenNetWorthHub useCallback above, so default shallow compare is
// enough to skip re-rendering when neither has changed.
const NetWorthTile = React.memo(function NetWorthTile(props: {
  response: NetWorthResponse;
  onPress: () => void;
}) {
  const { response, onPress } = props;
  const change30d = response.change.change30d;
  // Explicit `false` only — `undefined` means the deployed function predates
  // the FX build and makes no claim either way.
  const fxUnconverted = response.fx_converted === false;
  const isPositiveNetWorth = response.netWorthMinor >= 0;
  const isPositiveChange = (change30d?.deltaMinor ?? 0) >= 0;
  const netWorthColor = isPositiveNetWorth ? '#10B981' : '#EF4444';
  const changeColor = isPositiveChange ? '#10B981' : '#EF4444';
  const changePrefix = isPositiveChange ? '↑' : '↓';
  const changePct = change30d?.deltaPct != null
    ? ` (${Math.abs(change30d.deltaPct).toFixed(1)}%)`
    : '';

  return (
    <Pressable
      style={styles.netWorthTile}
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel="Net worth, view full hub"
    >
      <View style={styles.netWorthHeader}>
        <Text style={styles.netWorthTitle}>NET WORTH</Text>
        <ChevronRight color="#6B7280" size={20} strokeWidth={2} />
      </View>

      <Text style={[styles.netWorthAmount, { color: netWorthColor }]}>
        {fxUnconverted ? '≈ ' : ''}
        {formatBalance(response.netWorthMinor, response.currency)}
      </Text>
      <Text style={styles.netWorthSubtitle}>
        {formatBalance(response.liquidMinor, response.currency)} cash  -  {formatBalance(response.debtMinor, response.currency)} debt
      </Text>

      {fxUnconverted ? (
        <Text style={styles.netWorthFxWarn}>Approximate — rates unavailable</Text>
      ) : null}

      {change30d ? (
        <Text style={[styles.netWorthChange, { color: changeColor }]}>
          {changePrefix} {formatBalance(Math.abs(change30d.deltaMinor), response.currency)} this month{changePct}
        </Text>
      ) : (
        <Text style={styles.netWorthHistoryText}>History begins today</Text>
      )}
    </Pressable>
  );
});

// Memoized for the same reason as NetWorthTile above — `summary` is dashboard
// state (only replaced on refetch), `currency` is a primitive string, and
// `onPress` is the hoisted handleOpenCashflowHub useCallback.
const CashflowTile = React.memo(function CashflowTile(props: {
  summary: CashflowSummary;
  currency: string;
  onPress: () => void;
}) {
  const { summary, currency, onPress } = props;
  const incomeMinor = summary.income.actualMinor;
  const expensesMinor = summary.expenses.totalMinor;
  const progressRatio = incomeMinor > 0 ? expensesMinor / incomeMinor : 1;
  const clampedProgress = Math.min(1, Math.max(0, progressRatio));
  const progressPct = Math.round(progressRatio * 100);
  const progressColor = progressRatio < 0.5
    ? '#10B981'
    : progressRatio < 0.8
      ? '#F59E0B'
      : '#EF4444';
  const savedMinor = incomeMinor - expensesMinor;
  const savingsDeltaPct = cashflowSavingsDeltaPct(summary);
  const deltaIsPositive = savingsDeltaPct == null || savingsDeltaPct >= 0;

  return (
    <Pressable
      style={styles.cashflowTile}
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel="Cashflow, view full hub"
    >
      <View style={styles.cashflowHeader}>
        <Text style={styles.cashflowTitle}>CASHFLOW</Text>
        <ChevronRight color="#6B7280" size={20} strokeWidth={2} />
      </View>

      <Text style={styles.cashflowSpendLine}>
        {formatBalance(expensesMinor, currency)} spent of {formatBalance(incomeMinor, currency)} income
      </Text>

      <View style={styles.cashflowProgressRow}>
        <View style={styles.cashflowProgressTrack}>
          <View
            style={[
              styles.cashflowProgressFill,
              { width: `${clampedProgress * 100}%`, backgroundColor: progressColor },
            ]}
          />
        </View>
        <Text style={styles.cashflowProgressPct}>{progressPct}%</Text>
      </View>

      {summary.comparison ? (
        <View style={styles.cashflowSavedRow}>
          <Text style={styles.cashflowSavedText}>
            {formatBalance(savedMinor, currency)} saved this cycle
          </Text>
          {savingsDeltaPct != null ? (
            <Text style={[styles.cashflowDeltaText, deltaIsPositive ? styles.cashflowDeltaUp : styles.cashflowDeltaDown]}>
              {deltaIsPositive ? '↑' : '↓'} {Math.abs(Math.round(savingsDeltaPct))}%
            </Text>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
});

function cashflowSavingsDeltaPct(summary: CashflowSummary): number | null {
  if (!summary.comparison) return null;
  const currentSaved = summary.income.actualMinor - summary.expenses.totalMinor;
  const previousSaved = summary.comparison.previousIncomeMinor - summary.comparison.previousExpensesMinor;
  if (previousSaved === 0) {
    if (currentSaved === 0) return 0;
    return currentSaved > 0 ? 100 : -100;
  }
  return ((currentSaved - previousSaved) / Math.abs(previousSaved)) * 100;
}

function ActiveCardAlerts(props: {
  alerts: CardAlert[];
  onDismiss: (alert: CardAlert) => void;
  onViewCard: (bankAccountId: string) => void;
}) {
  const { alerts, onDismiss, onViewCard } = props;

  if (alerts.length === 1) {
    const [alert] = alerts;
    return (
      <CardAlertBanner
        alert={alert}
        compact={false}
        onDismiss={onDismiss}
        onViewCard={onViewCard}
      />
    );
  }

  return (
    <ScrollView
      horizontal
      directionalLockEnabled
      showsHorizontalScrollIndicator={false}
      style={styles.alertCarousel}
      contentContainerStyle={styles.alertCarouselContent}
    >
      {alerts.map(alert => (
        <CardAlertBanner
          key={alert.id}
          alert={alert}
          compact
          onDismiss={onDismiss}
          onViewCard={onViewCard}
        />
      ))}
    </ScrollView>
  );
}

function CardAlertBanner(props: {
  alert: CardAlert;
  compact: boolean;
  onDismiss: (alert: CardAlert) => void;
  onViewCard: (bankAccountId: string) => void;
}) {
  const { alert, compact, onDismiss, onViewCard } = props;
  const severity = cardAlertSeverity(alert.severity);

  const handleDismiss = (event: GestureResponderEvent) => {
    event.stopPropagation();
    onDismiss(alert);
  };

  return (
    <Pressable
      onPress={() => onViewCard(alert.bank_account_id)}
      style={[
        styles.alertCard,
        compact && styles.alertCardCompact,
        { backgroundColor: severity.backgroundColor, borderColor: severity.borderColor },
      ]}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${alert.title}. ${alert.body}${translateUiString('. View card.')}`}
    >
      <View style={styles.alertHeader}>
        <View style={styles.alertTitleRow}>
          {severity.icon}
          <Text style={styles.alertTitle} numberOfLines={1}>
            {alert.title}
          </Text>
        </View>
        <Pressable
          onPress={handleDismiss}
          hitSlop={10}
          style={styles.alertDismissBtn}
          accessible
          accessibilityRole="button"
          accessibilityLabel={`${translateUiString('Dismiss')} ${alert.title}`}
        >
          <X color="#9CA3AF" size={16} strokeWidth={2.4} />
        </Pressable>
      </View>

      <Text style={styles.alertBody} numberOfLines={3}>
        {alert.body}
      </Text>

      <Text style={[styles.alertCta, { color: severity.accentColor }]}>
        View card →
      </Text>
    </Pressable>
  );
}

function cardAlertSeverity(severity: CardAlert['severity']): {
  accentColor: string;
  backgroundColor: string;
  borderColor: string;
  icon: React.ReactElement;
} {
  if (severity === 'critical') {
    return {
      accentColor: '#EF4444',
      backgroundColor: '#EF44441A',
      borderColor: '#EF444455',
      icon: <AlertCircle color="#EF4444" size={18} strokeWidth={2.4} />,
    };
  }

  if (severity === 'warning') {
    return {
      accentColor: '#F59E0B',
      backgroundColor: '#F59E0B1A',
      borderColor: '#F59E0B55',
      icon: <AlertTriangle color="#F59E0B" size={18} strokeWidth={2.4} />,
    };
  }

  return {
    accentColor: '#10B981',
    backgroundColor: '#10B9811A',
    borderColor: '#10B98155',
    icon: <Info color="#10B981" size={18} strokeWidth={2.4} />,
  };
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
    paddingBottom: 100, // Extra padding for FAB
  },
  alertCarousel: {
    marginHorizontal: -20,
    marginBottom: 18,
  },
  alertCarouselContent: {
    paddingHorizontal: 20,
    gap: 12,
  },
  alertCard: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 18,
    borderWidth: 1,
  },
  alertCardCompact: {
    width: 312,
    marginBottom: 0,
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 10,
  },
  alertTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  alertTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  alertDismissBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#11182799',
  },
  alertBody: {
    color: '#E5E7EB',
    fontSize: 14,
    lineHeight: 20,
    fontFamily: 'Inter_400Regular',
    marginBottom: 14,
  },
  alertCta: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  netWorthTile: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 16,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: '#374151',
  },
  netWorthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  netWorthTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.6,
    fontFamily: 'Inter_700Bold',
  },
  netWorthAmount: {
    fontSize: 32,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
    marginBottom: 8,
  },
  netWorthSubtitle: {
    color: '#9CA3AF',
    fontSize: 14,
    lineHeight: 20,
    fontFamily: 'Inter_400Regular',
    marginBottom: 18,
  },
  netWorthFxWarn: {
    color: '#F59E0B',
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    // Pulls up under netWorthSubtitle's 18px gap so the caption reads as part
    // of the amount block rather than floating above the 30d change line.
    marginTop: -8,
    marginBottom: 10,
  },
  netWorthChange: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  netWorthHistoryText: {
    color: '#9CA3AF',
    fontSize: 14,
    fontFamily: 'Inter_400Regular',
  },
  hero: {
    alignItems: 'center',
    alignSelf: 'stretch',
    paddingVertical: 28,
    marginBottom: 20,
  },
  heroSideButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1F2937',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#374151',
  },
  dashboardEditHintWrap: {
    marginBottom: 16,
  },
  // Compact edit-mode drag hint (U4) — lighter-weight than NudgeBanner since
  // it lives inline at the top of the edit stack, not above it.
  dragHintBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#1F2937',
    borderColor: '#374151',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  dragHintTextWrap: {
    flex: 1,
    paddingRight: 20,
  },
  dragHintTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    marginBottom: 4,
  },
  dragHintBody: {
    fontSize: 12.5,
    color: '#9CA3AF',
    lineHeight: 17,
    fontFamily: 'Inter_400Regular',
  },
  dragHintClose: {
    padding: 4,
  },
  hourlyCheckinChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#10B98115',
    borderWidth: 1,
    borderColor: '#10B98140',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 16,
  },
  hourlyCheckinChipEmoji: {
    fontSize: 16,
  },
  hourlyCheckinChipText: {
    flex: 1,
    color: '#10B981',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  // Relative container for the edit-mode draggable widget stack — anchors the
  // onLayout coordinate space the drag hit-testing measures against.
  editStack: {
    position: 'relative',
  },
  // Fallback ghost card for hidden widgets whose real body renders null
  // (no data yet, or a Pro tile a free user can't fetch).
  ghostPlaceholderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  ghostPlaceholderIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  ghostPlaceholderText: {
    flex: 1,
  },
  ghostPlaceholderTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    marginBottom: 2,
  },
  ghostPlaceholderDesc: {
    fontSize: 12,
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
    lineHeight: 16,
  },
  heroSubtext: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
  },
  heroPotsText: {
    fontSize: 13,
    color: '#9CA3AF',
    marginBottom: 16,
    fontFamily: 'Inter_400Regular',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  card: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 20,
  },
  cardHalf: {
    width: '47%',
    minHeight: 150,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  cardAmount: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 4,
    fontFamily: 'Inter_700Bold',
  },
  cardLabel: {
    fontSize: 12,
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
  },
  cardTapHint: {
    fontSize: 10,
    color: '#6B7280',
    fontFamily: 'Inter_400Regular',
    marginTop: 4,
  },
  // Feature I — "See all bills & subscriptions" footer under SubscriptionCarousel
  seeAllBillsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#1F2937',
  },
  seeAllBillsText: {
    fontSize: 11,
    color: '#4B5563',
    fontFamily: 'Inter_400Regular',
  },
  progressBar: {
    height: 6,
    backgroundColor: '#374151',
    borderRadius: 3,
    marginTop: 12,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#10B981',
    borderRadius: 3,
  },
  transactions: {
    gap: 12,
  },
  transaction: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  transactionDesc: {
    fontSize: 13,
    color: '#FFFFFF',
    flex: 1,
    fontFamily: 'Inter_400Regular',
  },
  transactionAmount: {
    fontSize: 13,
    color: '#10B981',
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  transactionNegative: {
    color: '#EF4444',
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
  fabSecondary: {
    position: 'absolute',
    bottom: 102,
    right: 20,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: '#1F2937',
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    elevation: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  fabSecondaryText: {
    color: '#10B981',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  fabTertiary: {
    position: 'absolute',
    bottom: 152,
    right: 20,
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: '#1F2937',
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    elevation: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  fabTertiaryText: {
    color: '#F59E0B',
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  // Edit-mode floating chrome — replaces the FAB tray while editing (U2).
  editModeChrome: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 30,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  editModeAddWidgetsBtn: {
    backgroundColor: '#1F2937',
    borderWidth: 1,
    borderColor: '#374151',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  editModeAddWidgetsText: {
    color: '#10B981',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  editModeDoneBtn: {
    backgroundColor: '#10B981',
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: '#10B981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  editModeDoneText: {
    color: '#000000',
    fontSize: 15,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  updatingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    gap: 8,
  },
  updatingText: {
    fontSize: 14,
    color: '#10B981',
    fontFamily: 'Inter_400Regular',
  },
  // Top Goal Styles
  topGoalCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#374151',
  },
  topGoalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  topGoalInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  topGoalEmoji: {
    fontSize: 28,
  },
  topGoalLabel: {
    fontSize: 11,
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  topGoalName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
  },
  topGoalPercent: {
    fontSize: 20,
    fontWeight: '700',
    color: '#10B981',
    fontFamily: 'Inter_700Bold',
  },
  miniProgressBar: {
    height: 4,
    backgroundColor: '#374151',
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 12,
  },
  miniProgressFill: {
    height: '100%',
    backgroundColor: '#10B981',
    borderRadius: 2,
  },
  quickTopUpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickTopUpLabel: {
    fontSize: 12,
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
    marginRight: 4,
  },
  quickTopUpBtn: {
    backgroundColor: '#10B981',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  quickTopUpBtnLoading: {
    opacity: 0.7,
  },
  quickTopUpBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#000000',
    fontFamily: 'Inter_600SemiBold',
  },
  // Metrics Row Styles
  // Import button + section header
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionHeaderTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFFFFF',
    fontFamily: 'Inter_600SemiBold',
    flexShrink: 0,
  },
  // The horizontal ScrollView fills the row to the right of the title; its content
  // (the action pills) scrolls instead of overflowing / clipping.
  sectionHeaderActionsScroll: {
    flex: 1,
  },
  sectionHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingLeft: 12,
    paddingRight: 4,
  },
  importPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#1F2937',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#374151',
  },
  importBtnText: {
    fontSize: 12,
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
  },
  // Review Queue Trigger Button
  swipeQueueModal: {
    flex: 1,
    backgroundColor: '#111827',
  },
  creditTile: {
    alignSelf: 'stretch',
    width: '100%',
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 16,
    marginTop: 20,
    borderWidth: 1,
    borderColor: '#374151',
    overflow: 'hidden',
  },
  creditOverdueBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginHorizontal: -16,
    marginTop: -16,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(239, 68, 68, 0.35)',
  },
  creditOverdueText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#FECACA',
    fontFamily: 'Inter_600SemiBold',
  },
  creditTileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  creditTileTitle: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.6,
    fontFamily: 'Inter_700Bold',
  },
  creditUsedLine: {
    fontSize: 15,
    color: '#E5E7EB',
    marginBottom: 10,
    fontFamily: 'Inter_400Regular',
  },
  creditBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  creditSegBar: {
    flex: 1,
    flexDirection: 'row',
    gap: 3,
    height: 10,
  },
  creditSeg: {
    flex: 1,
    borderRadius: 2,
    minWidth: 0,
  },
  creditSegEmpty: {
    backgroundColor: '#374151',
  },
  creditPct: {
    fontSize: 13,
    fontWeight: '600',
    color: '#9CA3AF',
    minWidth: 36,
    textAlign: 'right',
    fontFamily: 'Inter_600SemiBold',
  },
  creditNextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    gap: 10,
  },
  creditNextLabel: {
    fontSize: 13,
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
    flexShrink: 0,
  },
  creditNextRight: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: 8,
  },
  creditNextMeta: {
    fontSize: 13,
    fontWeight: '500',
    color: '#F3F4F6',
    fontFamily: 'Inter_600SemiBold',
    textAlign: 'right',
  },
  creditDuePill: {
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: '#374151',
  },
  creditDuePillRose: {
    backgroundColor: 'rgba(244, 63, 94, 0.28)',
  },
  creditDuePillAmber: {
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
  },
  creditDuePillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D1D5DB',
    fontFamily: 'Inter_600SemiBold',
  },
  creditDuePillTextRose: {
    color: '#FECDD3',
  },
  creditDuePillTextAmber: {
    color: '#FDE68A',
  },
  creditInsightRow: {
    marginTop: 12,
    fontSize: 12.5,
    color: '#D1D5DB',
    fontFamily: 'Inter_500Medium',
  },
  cashflowTile: {
    alignSelf: 'stretch',
    width: '100%',
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#374151',
  },
  cashflowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  cashflowTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.6,
    fontFamily: 'Inter_700Bold',
  },
  cashflowSpendLine: {
    fontSize: 15,
    color: '#E5E7EB',
    marginBottom: 12,
    fontFamily: 'Inter_400Regular',
  },
  cashflowProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cashflowProgressTrack: {
    flex: 1,
    height: 10,
    borderRadius: 999,
    backgroundColor: '#374151',
    overflow: 'hidden',
  },
  cashflowProgressFill: {
    height: '100%',
    borderRadius: 999,
  },
  cashflowProgressPct: {
    minWidth: 40,
    textAlign: 'right',
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  cashflowSavedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 18,
  },
  cashflowSavedText: {
    flex: 1,
    color: '#F3F4F6',
    fontSize: 14,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
  },
  cashflowDeltaText: {
    fontSize: 14,
    fontWeight: '700',
    fontFamily: 'Inter_700Bold',
  },
  cashflowDeltaUp: {
    color: '#10B981',
  },
  cashflowDeltaDown: {
    color: '#EF4444',
  },
  // Pro upsell nudge
  nudgeBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  nudgeCard: {
    backgroundColor: '#1F2937',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 40,
    alignItems: 'center',
    borderTopWidth: 1,
    borderColor: '#FBBF2430',
    gap: 12,
  },
  nudgeEmoji: {
    fontSize: 40,
    marginBottom: 4,
  },
  nudgeTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
    textAlign: 'center',
  },
  nudgeBody: {
    fontSize: 14,
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 4,
  },
  nudgeUpgradeBtn: {
    backgroundColor: '#FBBF24',
    borderRadius: 14,
    paddingVertical: 14,
    width: '100%',
    alignItems: 'center',
  },
  nudgeUpgradeText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#000000',
    fontFamily: 'Inter_700Bold',
  },
  nudgeManualBtn: {
    paddingVertical: 12,
    width: '100%',
    alignItems: 'center',
  },
  nudgeManualText: {
    fontSize: 14,
    color: '#6B7280',
    fontFamily: 'Inter_400Regular',
  },
});

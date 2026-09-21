import { ShoppingListsCard } from '../../components/ShoppingListsCard';
import { restoreLoggingReminder } from '../../lib/loggingReminder';
import { isGoalPastDue } from '../../lib/goalDeadlines';
import type { RunwayState } from '../../lib/runway';
import { withDeadline } from '../../lib/withDeadline';
import AsyncStorage from '@react-native-async-storage/async-storage';
import BottomSheet, { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { useRouter, type Href } from 'expo-router';
import { AlertCircle, AlertTriangle, ChevronRight, Coins, CreditCard, FileText, Info, Lock, Minus, Pencil, Plus, ScanLine, SlidersHorizontal, Star, Target, Timer, TrendingUp, Upload, Wallet, WifiOff, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, AppState, Dimensions, InteractionManager, Modal, RefreshControl, ScrollView, StyleSheet, type GestureResponderEvent, View } from 'react-native';
// Reanimated drives the edit-mode widget layout/exit transitions per the idiom
// already used in app/solon-call.tsx. (The alias predates the removal of the
// RN Animated windfall pulse, kept for diff hygiene.)
import ReanimatedAnimated, { useSharedValue } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Text } from '../../components/Text';
import { Pressable, Pressable as StashPressable } from '../../components/Pressable';
import { ScreenOverlay } from '../../components/ScreenOverlay';
import { DashboardCustomizeModal } from '../../components/DashboardCustomizeModal';
import { HeroColorRow } from '../../components/HeroColorRow';
import { useSafeToSpendColor } from '../../lib/safeToSpendColor';
import { NudgeBanner } from '../../components/NudgeBanner';
import { StudentDiscountBanner } from '../../components/StudentDiscountBanner';
import { PromoBanner } from '../../components/PromoBanner';
import { UpdateAvailableBanner } from '../../components/UpdateAvailableBanner';
import { GiveawayEntryCard } from '../../components/giveaway/GiveawayEntryCard';
import { GiveawayHomeCard } from '../../components/giveaway/GiveawayHomeCard';
import { FamilyHubCard } from '../../components/FamilyHubCard';
import { AddCashModal } from '../../components/AddCashModal';
import { useDashboardLayout } from '../../hooks/useDashboardLayout';
import { useFeatureNudge } from '../../hooks/useFeatureNudge';
import { NUDGE_KEYS } from '../../lib/featureNudges';
import { AUTOMATIC_WIDGET_IDS, getWidgetMeta } from '../../lib/dashboardWidgets';
import type { DashboardWidgetId } from '../../lib/dashboardWidgets';
import { hasStringKey, type StringKey } from '../../constants/i18n/strings';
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
import { RecalibrateCard } from '../../components/RecalibrateCard';
import { MoneyProfileTile } from '../../components/MoneyProfileTile';
import { BudgetRebalanceCard } from '../../components/BudgetRebalanceCard';
import ReviewTransactionsBtn from '../../components/ReviewTransactionsBtn';
import { SolonFlagsCard } from '../../components/SolonFlagsCard';
import type { SolonTapPayload } from '../../components/SolonFlagsCard';
import { SolonMethodSheet } from '../../components/SolonMethodSheet';
import {
  getSolonContactPreference,
  setSolonContactPreference,
  type SolonContactMethod,
} from '../../lib/solonContactPreference';
import { canonicalizeBudgetCategory } from '../../lib/budgetCategories';
import { WEEKS_PER_MONTH } from '../../lib/budgetPeriod';
import { AtlasCheckinCard } from '../../components/AtlasCheckinCard';
import { SubscriptionCarousel } from '../../components/SubscriptionCarousel';
import { UkTaxCard } from '../../components/UkTaxCard';
import { RegionTaxCard } from '../../components/RegionTaxCard';
import { SubscriptionConfirmModal } from '../../components/SubscriptionConfirmModal';
import { ProPaywallModal } from '../../components/ProPaywallModal';
import { SubscriptionBilledModal } from '../../components/SubscriptionBilledModal';
import { SubscriptionToast } from '../../components/SubscriptionToast';
import SwipeQueue from '../../components/SwipeQueue';
import { dashboardTutorialSeenKey } from '../../components/DashboardTutorial';
import { PENDING_CHALLENGE_INVITE_KEY } from '../join-challenge/[code]';
import { FirstRunTutorial } from '../../components/FirstRunTutorial';
import GetMoneyCard from '../../components/GetMoneyCard';
import IncomeModeCatchUpCard from '../../components/IncomeModeCatchUpCard';
import RunwayWidget from '../../components/RunwayWidget';
import HomeWidgetNudge, { HomeWidgetHowToSheet } from '../../components/HomeWidgetNudge';
import { isFeatureInNav } from '../../lib/featureGates';
import { FirstWinsCard } from '../../components/FirstWinsCard';
import { SolonCallCard } from '../../components/SolonCallCard';
import { PmfSurveyModal, type PmfSurveyResult } from '../../components/PmfSurveyModal';
import { CoachMarks, type CoachStep, type EnsureVisibleHints } from '../../components/CoachMarks';
import { isUsableSpotlightRect, isWellFramedRect, scrollYToRevealRect } from '../../lib/coachMarkGeometry';
import { translateUiString } from '../../lib/i18n/translationStore';
import { useTranslation } from '../../context/LanguageContext';
import { useIncomeMode } from '../../hooks/useIncomeMode';
import { effectiveIncomeMode, hasPaydayFraming } from '../../lib/incomeMode';
import { FeatureTourModal, type FeatureTourCloseReason, type TourSlide } from '../../components/FeatureTourModal';
import { BankNameSheet } from '../../components/BankNameSheet';
import { buildWhatsStashDoesDeck, buildWhatsStashDoesSlides } from '../../lib/whatsStashDoesSlides';
import { CreditCardDashboardCard } from '../../components/CreditCardDashboardCard';
import HomeSkeleton from '../../components/skeletons/HomeSkeleton';
import { Skeleton } from '../../components/Skeleton';
import { DebtBottomSheet } from '../../components/DebtBottomSheet';
import { DebtSummaryCard } from '../../components/DebtSummaryCard';
import { subscribeToDebtChanges } from '../../lib/debtEvents';
import { DebtPaidCelebration } from '../../components/DebtPaidCelebration';
import { SplitBillCard } from '../../components/SplitBillCard';
import { SolonImpulseModal } from '../../components/SolonImpulseModal';
import { TransactionBottomSheet } from '../../components/TransactionBottomSheet';
import { RoastMeModal } from '../../components/RoastMeModal';
import { CoachStylePrompt } from '../../components/CoachStylePrompt';
import { PlanHomeSection } from '../../components/plan/PlanHomeSection';
import { readPlanHome } from '../../lib/plan/planHome';
import { coachStylePromptSeenKey, type CoachIntensity } from '../../lib/coachIntensity';
import { WeeklyRecapModal } from '../../components/WeeklyRecapModal';
import { NotificationPrePrompt } from '../../components/NotificationPrePrompt';
import { AsyncProTileError, ProTileRefreshBanner } from '../../components/dashboard/AsyncProTileError';
import { CardAlertsErrorBanner } from '../../components/dashboard/CardAlertsErrorBanner';
import {
  hasBlockingDashboardModal as checkBlockingDashboardModal,
  shouldDeferCoachPrompt,
  shouldDeferNotifPrePrompt,
  shouldDeferSecondaryPrompts,
  type DashboardModalBlockingState,
} from '../../components/dashboard/dashboardModalSequence';
import { CATEGORY_EMOJIS } from '../../constants/Categories';
import { currencyMinorUnitFactor, formatMoney, getReviewCurrencyCode, SUPPORTED_CURRENCIES, type CurrencyCode } from '../../constants/Currencies';
import { useAuth } from '../../context/AuthContext';
import { useCurrency } from '../../context/CurrencyContext';
import { useActivityFeed } from '../../hooks/useActivityFeed';
import { useDashboardData, DASHBOARD_FRESHNESS_MS } from '../../hooks/useDashboardData';
import { useGoals } from '../../hooks/useGoals';
import { AddSavingsBottomSheet, AddSavingsBottomSheetRef } from '../../components/AddSavingsBottomSheet';
import { compareGoalsByPriority, pickSpareMoneyGoal, type GoalPriority } from '../../lib/goalPriority';
import { useUserRegion } from '../../hooks/useUserRegion';
import { BillingResult, processSubscriptionBilling } from '../../lib/subscriptionBilling';
import { DetectedSubscription, detectRecurringPayments } from '../../lib/subscriptionDetector';
import {
  cancelDailyCheckInReminder,
  cancelReviewQueueReminder,
  getNotificationStatus,
  registerPushToken,
  requestPermissionsInteractively,
  rescheduleSavedIncomeNotification,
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
import { supabase } from '../../lib/supabase';
import { fetchReviewQueueCount } from '../../lib/reviewQueue';
import { getFunctionsErrorInfo } from '../../lib/functionsErrorInfo';
import { Analytics, track } from '../../lib/analytics';
import { getLoggingStreak } from '../../lib/loggingStreak';
import {
  RECALIBRATE_THRESHOLD,
  avgRecentOverSpend,
  isRecalibrationSnoozed,
  recordOverDayObservation,
  resetOverDays,
  snoozeRecalibration,
  type OverDaysState,
} from '../../lib/overDays';
import { markTourSeen, resolvePendingTour, type FeatureTourMode } from '../../lib/featureTour';
import { getWalletDisplayName, useWalletDisplayName, markWalletNamePromptSeen, shouldPromptForWalletName } from '../../lib/walletName';
import { isGiveawayEnabled } from '../../lib/featureFlags';
import { fetchGiveawayStatus, type GiveawayStatus } from '../../lib/giveaway';
import { shareGiveawayInvite } from '../../lib/referral';
import { isSolonFreeCallEligible } from '../../lib/solonFreeCall';
import { currentAppVersion, isWhatsNewDue, markWhatsNewSeen } from '../../lib/whatsNew';
import { formatBalance } from '../../lib/banking/trueLayer';
import { syncAllBankProviders } from '../../lib/banking/enableBanking';
import { clearImportHistoryOpenRequest, subscribeToImportHistoryRequests, consumeBudgetModalOpenRequest, subscribeBudgetModalOpen } from '../../lib/dashboardEvents';
import { getCachedTile, setCachedTile } from '../../lib/tileCache';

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

// Back-to-school giveaway entry card: 24h snooze, keyed per user.
const GIVEAWAY_SNOOZE_PREFIX = 'giveaway.entry_snooze_until.';
const GIVEAWAY_SNOOZE_MS = 24 * 60 * 60 * 1000;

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

function AsyncProTileSkeleton({ title }: { title: string }) {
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
}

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

export default function DashboardScreen() {
  const { data, loading, refreshing, error: dashboardError, refetch, refetchIfStale, updateBudget, lastFetchedAtRef, subscribeTransactionChanges } = useDashboardData();
  const { goals, refetch: refetchGoals, addSavings } = useGoals();
  const { activities, categorySpending, loading: feedLoading, error: feedError, refetch: refetchFeed } = useActivityFeed();
  const { currencyCode, currencySymbol, conversionVersion } = useCurrency();
  // tm() = mode-aware translate: swaps payday-shaped copy for non-salary users.
  const { t, tm } = useTranslation();
  const { incomeMode, isNonSalary } = useIncomeMode();
  const { isUk, regionResolved } = useUserRegion();
  const reviewCurrencyCode = getReviewCurrencyCode(currencyCode, isUk);
  const reviewCurrencySymbol = SUPPORTED_CURRENCIES[reviewCurrencyCode]?.symbol ?? currencySymbol;
  const { isOnline } = useNetwork();
  const bottomSheetRef = useRef<BottomSheet>(null);
  const debtSheetRef = useRef<BottomSheet>(null);
  const [runwaySnapshot, setRunwaySnapshot] = useState<{ userId: string; state: RunwayState | null; error: string | null } | null>(null);
  // True once PlanHomeSection is drawing its own headline number, so the
  // runway hero can stand down instead of showing a second one.
  const [planHomeReady, setPlanHomeReady] = useState(false);
  const [solonImpulseVisible, setSolonImpulseVisible] = useState(false);
  const aiWhisperRef = useRef<AIWhisperRef>(null);
  const router = useRouter();

  // Guided coach-mark walkthrough — spotlights the real Safe-to-Spend ring,
  // AI Whisper, + button, and (push-notif-batch U4c) the dashboard customize
  // button after the hero. Refs are measured live by CoachMarks.
  const heroRef = useRef<View>(null);
  // Step 1 spotlights the RING, not the whole hero block. The hero rect swallows
  // the balance pill, both side buttons and the pots line — four things lit at
  // once, against the tutorial's "exactly one hero moment" rule — and its
  // rounded-rect hole never sits concentric with the circle inside it.
  const ringRef = useRef<View>(null);
  const whisperRef = useRef<View>(null);
  const fabRef = useRef<View>(null);
  const customizeRef = useRef<View>(null);
  const dashboardScrollRef = useRef<ScrollView>(null);
  const dashboardScrollYRef = useRef(0);
  const [walkthroughActive, setWalkthroughActive] = useState(false);
  const walkthroughActiveRef = useRef(false);
  // A user id is recorded only after persisted storage confirms the hero was
  // already seen, or after FirstRunTutorial completes. Until then the hero is
  // conservatively treated as blocking so secondary prompts cannot race it.
  const [firstRunReadyUserId, setFirstRunReadyUserId] = useState<string | null>(null);
  // Tutorial redesign (2026-08-13, "Stash Tutorial Artboards"). Kinetic copy:
  // titles ≤ 5 words, bodies ≤ 2 lines. Step ORDER matters — the + FAB is step 2
  // because it is absolutely positioned and therefore always framable, while the
  // Daily insight card (step 3) is the one that has to be scrolled up first.
  // That is the step that used to freeze.
  //
  // Radii are the TARGET's own radius; the overlay adds SPOT_PAD to keep the
  // cutout concentric (ring 999 → circle, FAB 30 on a 60px button → circle,
  // insight card 16 → 26, customise button 12 → 22).
  const isStretch = !!data?.isStretchMode;
  const stretchDays = data?.stretchHorizonDays ?? 30;
  const stretchBalance = formatMoney(data?.totalBalance ?? 0, currencyCode);
  // ── Which "no payday" signal drives tutorial copy? ────────────────────────
  // Two INDEPENDENT facts, and payday-shaped wording is wrong if either holds:
  //   · data.isStretchMode — the MATH has no payday. shouldUseStretchMode() is
  //     "irregular pay_frequency AND no income estimate", so the ring divides a
  //     pot by a horizon instead of counting down to a date.
  //   · useIncomeMode().isNonSalary — the user TOLD us money doesn't arrive as
  //     a paycheck (pocket money, student loan, gigs, benefits, nothing regular).
  // They disagree legitimately in BOTH directions: a student on a known monthly
  // loan is non-salary with payday-shaped math; a freelancer who answered "job"
  // but has an irregular frequency is salary-declared with stretch math.
  //
  // The bug this replaces: one chip list mixed them. Chip 1 came from tm()
  // (persona) while chip 2 branched on stretch (math), so a stretch-mode user
  // could be handed "What can I safely spend before my next payday?" about a
  // number the app computed precisely BECAUSE it has no payday to count to.
  const hasPayday = hasPaydayFraming({ isStretchMode: isStretch, isNonSalary });
  // Like tm(), but treats stretch math as "no payday" too. Same __nosalary
  // naming convention, same fall-through when a key has no variant.
  const tp = useCallback(
    (key: StringKey): string => {
      if (hasPayday) return t(key);
      const variant = `${key}__nosalary`;
      return hasStringKey(variant) ? t(variant) : t(key);
    },
    [hasPayday, t],
  );
  const coachSteps = useMemo<CoachStep[]>(() => [
    {
      targetRef: ringRef,
      radius: 999,
      title: t('coach_step_ring_title'),
      // Step 1 explains the number INSIDE the ring, so its top-level split is
      // the ring's own split (stretch math vs payday math), not the persona.
      // Within the payday branch, tm() then softens "payday" → "your next money
      // lands" for someone who told us they don't get a paycheck.
      body: isStretch
        // Placeholder, not concatenation, so the lookup key stays stable
        // regardless of the user's balance.
        ? t('coach_step_ring_body_stretch').replace('{amount}', stretchBalance)
        : tm('coach_step_ring_body'),
    },
    {
      targetRef: fabRef,
      radius: 30,
      title: t('coach_step_log_title'),
      body: t('coach_step_log_body'),
    },
    {
      targetRef: whisperRef,
      radius: 16,
      title: t('coach_step_insight_title'),
      body: t('coach_step_insight_body'),
      // Never-freeze state: if the card is hidden or cannot be framed, the step
      // degrades to a centered card that still teaches, plus this one quiet
      // line. No error icon, no apology.
      fallbackCaption: t('coach_step_insight_caption'),
    },
    {
      // FIX (push-notif-batch U4c): spotlights the SlidersHorizontal customize
      // button. New step appended to the array only — CoachMarks' seen-state
      // (SEEN_KEY in components/CoachMarks.tsx) is a single per-user boolean
      // gating the WHOLE walkthrough, not versioned by step count/content, so
      // this cannot replay the tour for users who already completed it; it
      // only appears for users still going through a fresh run.
      targetRef: customizeRef,
      radius: 12,
      title: t('coach_step_customise_title'),
      body: t('coach_step_customise_body'),
    },
    {
      // Finale — no spotlight (centered card). Tapping a chip drops the user
      // into a live coach answer in their own numbers: the aha moment.
      title: t('coach_finale_title'),
      body: t('coach_finale_body'),
      chips: [
        // tp(), not tm(): a stretch-mode user has no payday to spend "before",
        // whatever they answered about how money reaches them.
        tp('coach_chip_safe_spend'),
        // The one chip written in the user's ACTUAL numbers — the artboard's
        // hero beat. Only stretch mode HAS a horizon to divide by, so the
        // "make it last" question is gated on the math; everyone else gets the
        // split question, payday-shaped only when they really have a payday.
        isStretch
          ? t('coach_chip_stretch_last')
              .replace('{amount}', stretchBalance)
              .replace('{days}', String(stretchDays))
          : tp('coach_chip_split_pay'),
        translateUiString('Can I afford a night out this weekend?'),
      ],
      onChipPress: (chip: string, index: number) => {
        try { Analytics.coachFinaleChipTapped({ chip, position: index + 1 }); } catch { /* best-effort */ }
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        router.push(`/assistant/atlas?ask=${encodeURIComponent(translateUiString(chip))}` as Href);
      },
    },
  ], [router, tm, t, tp, isStretch, stretchBalance, stretchDays]);
  // Frame the next spotlight target before the overlay measures it.
  //
  // The old version bailed as soon as the rect was "usable" — 32px of a card
  // peeking over the tab bar counted, so the tour lit a sliver and clamped the
  // tooltip on top of it. It now asks whether the hole AND its card both fit in
  // the safe band (isWellFramedRect) and, when they don't, centres the pair as
  // one group. The scroll always completes BEFORE the measure; the old bug
  // measured mid-flight.
  const ensureCoachTargetVisible = useCallback(async (
    targetRef: React.RefObject<View | null>,
    hints?: EnsureVisibleHints,
  ) => {
    const node = targetRef.current;
    if (!node || typeof node.measureInWindow !== 'function') return;
    const { width: screenW, height: screenH } = Dimensions.get('window');
    const safe = hints?.safe ?? { top: 0, bottom: 0 };
    const tooltipH = hints?.tooltipH ?? 200;
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const watchdog = setTimeout(done, 700);
      try {
        node.measureInWindow((x, y, w, h) => {
          const rect = { x, y, w, h };
          const alreadyFramed = isUsableSpotlightRect(rect, screenW, screenH)
            && isWellFramedRect(rect, screenH, safe, tooltipH);
          if (alreadyFramed || !dashboardScrollRef.current) {
            clearTimeout(watchdog);
            done();
            return;
          }
          const nextY = scrollYToRevealRect(rect, dashboardScrollYRef.current, screenW, screenH, {
            safe,
            tooltipH,
          });
          if (nextY == null) {
            clearTimeout(watchdog);
            done();
            return;
          }
          dashboardScrollRef.current.scrollTo({ y: nextY, animated: true });
          setTimeout(() => {
            clearTimeout(watchdog);
            done();
          }, 380);
        });
      } catch {
        clearTimeout(watchdog);
        done();
      }
    });
  }, []);
  const [shakePromptVisible, setShakePromptVisible] = useState(false);
  // The widget nudge CARD renders inside the ScrollView, where it belongs in
  // the feed; its how-to sheet is an overlay and must sit at the screen root,
  // so the open state lives here rather than inside the card.
  const [widgetHowToOpen, setWidgetHowToOpen] = useState(false);
  const [weeklyRecapVisible, setWeeklyRecapVisible] = useState(false);
  const recapVisibleRef = useRef(false);
  // "Roast Me" — one-time invite to the roast (components/RoastMeModal). The ref
  // mirrors the state so getCurrentDashboardModalState() reads the live value
  // inside setTimeout callbacks, same as the recap/tour flags above.
  const [roastPromptVisible, setRoastPromptVisible] = useState(false);
  const roastPromptVisibleRef = useRef(false);
  // One-time "Set your accountability" card (components/CoachStylePrompt) for
  // accounts that onboarded before the coaching-style step (2026-09-04). Ref
  // mirrors state for the same setTimeout reason as the roast flag.
  const [coachPromptVisible, setCoachPromptVisible] = useState(false);
  const coachPromptVisibleRef = useRef(false);
  const [coachPromptSaving, setCoachPromptSaving] = useState<CoachIntensity | null>(null);
  // One-time "name your bank" sheet (components/BankNameSheet.tsx). The ref
  // mirrors the state so getCurrentDashboardModalState() reads the live value
  // inside setTimeout callbacks, same as the recap/tour/roast flags.
  const [bankNameSheetVisible, setBankNameSheetVisible] = useState(false);
  const bankNamePromptVisibleRef = useRef(false);
  const [notifPromptVisible, setNotifPromptVisible] = useState(false);
  // Eligible-and-waiting: see `notifPromptPending` in dashboardModalSequence.ts.
  const [notifPromptPending, setNotifPromptPending] = useState(false);
  // Back-to-school MacBook Neo giveaway (docs/GIVEAWAY_BTS_2026.md). Deliberately
  // NOT wired into `refreshing`: a background fetch sharing that flag wedges the
  // pull-to-refresh spinner. Failures are silent — the giveaway is never the
  // reason the dashboard shows an error.
  const [giveawayStatus, setGiveawayStatus] = useState<GiveawayStatus | null>(null);
  const [giveawayCardVisible, setGiveawayCardVisible] = useState(false);
  // Mirrors the state so getCurrentDashboardModalState() reads the live value
  // inside setTimeout callbacks, same as the recap/tour/roast/bank flags above.
  const giveawayCardVisibleRef = useRef(false);
  const giveawayEntryShownRef = useRef(false);
  // Feature tour (welcome / what's-new) — once per tour version (lib/featureTour.ts).
  const [tourMode, setTourMode] = useState<FeatureTourMode | null>(null);
  const [tourSlides, setTourSlides] = useState<TourSlide[] | null>(null);
  const tourVisibleRef = useRef(false);
  // "What's New" — per-release carousel, re-fires on every app version bump
  // (lib/whatsNew.ts). Distinct from the one-time tour above; only one of the
  // two ever shows on a given mount.
  const [whatsNewSlides, setWhatsNewSlides] = useState<TourSlide[] | null>(null);
  const whatsNewVisibleRef = useRef(false);
  const [paywallVisible, setPaywallVisible] = useState(false);
  // Solon dashboard card — precomputed "1 free call" badge state (one-shot read).
  const [solonFreeAvailable, setSolonFreeAvailable] = useState(false);
  // Solon flag tap → "Call or text?" chooser. Non-null = sheet open for that
  // flagged item; only set when no contact preference is stored
  // (lib/solonContactPreference.ts). Mounted conditionally so each open gets a
  // fresh "Always use my choice" toggle.
  const [solonMethodPayload, setSolonMethodPayload] = useState<SolonTapPayload | null>(null);
  // Sean-Ellis PMF survey — shown once to the activated cohort. The ref mirrors
  // tourVisibleRef/whatsNewVisibleRef so the survey never stacks on another modal.
  const [pmfVisible, setPmfVisible] = useState(false);
  const pmfVisibleRef = useRef(false);
  const { user, nickname } = useAuth();
  // incomeMode only changes the DEFAULT layout — non-salary users lead with the
  // runway + top-goal widgets, and mode `none` also hides income-centric ones.
  // A customised layout is untouched; it gets the one-time offer below instead.
  const dashboardLayout = useDashboardLayout(user?.id ?? null, incomeMode);
  const whisperHidden = dashboardLayout.isHidden('aiWhisper');
  const walkthroughSteps = useMemo(
    () => (whisperHidden ? coachSteps.filter((s) => s.targetRef !== whisperRef) : coachSteps),
    [coachSteps, whisperHidden],
  );

  // Automatic prompts have their own contextual slot; Edit only orders widgets.
  const displayOrder = dashboardLayout.visibleOrder;
  // Pro state for edit-mode ghost widgets: a hidden Pro-gated widget shows a
  // lock badge (→ paywall) instead of a "+" add badge for free users, mirroring
  // DashboardCustomizeModal's gating.
  const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
  const firstRunHeroBlocking = !user?.id || firstRunReadyUserId !== user.id;

  /** The top-goal card's `+` — same sheet the goals list opens. */
  const addSavingsRef = useRef<AddSavingsBottomSheetRef>(null);
  const [activityModalVisible, setActivityModalVisible] = useState(false);
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  // Phase 3: when set, EditBudgetModal opens seeded with this proposed rebalance
  // for the user to review + approve (cleared on close → normal edit otherwise).
  const [budgetProposal, setBudgetProposal] = useState<{ limits: Record<string, number>; rationale: string } | null>(null);
  // Non-null only when the recalibration offer should show: >= RECALIBRATE_THRESHOLD
  // consecutive over-days and not snoozed (set by the over-day observation effect).
  const [overDaysState, setOverDaysState] = useState<OverDaysState | null>(null);
  // True while EditBudgetModal was opened FROM the RecalibrateCard — a save in
  // that flow resets the over-day chain (the plan changed; the slate is clean).
  const recalibrateOpenedBudget = useRef(false);
  const [walletModalVisible, setWalletModalVisible] = useState(false);
  const walletDisplayName = getWalletDisplayName(useWalletDisplayName(user?.id));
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

  // A tab blur or OS interruption can end a gesture without delivering its
  // settle callback. Always release the scroll lock at those boundaries.
  const resetDashboardDrag = useCallback(() => {
    draggingId.value = null;
    dragY.value = 0;
    dragOrderRef.current = null;
    setDraggingIdJS(null);
    setDragOrder(null);
  }, [draggingId, dragY]);

  useEffect(() => {
    if (!editMode) resetDashboardDrag();
  }, [editMode, resetDashboardDrag]);

  // The pushed /debts screen writes debt pots through its own hook and cache.
  // Without this the dashboard's debt tile keeps the pre-write figure until the
  // 90s freshness window lapses, so a debt the user just paid still shows.
  useEffect(() => subscribeToDebtChanges(() => { refetch(); }), [refetch]);

  useFocusEffect(useCallback(() => {
    return resetDashboardDrag;
  }, [resetDashboardDrag]));

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state !== 'active') resetDashboardDrag();
    });
    return () => subscription.remove();
  }, [resetDashboardDrag]);
  // "Did you know you can edit your dashboard?" one-shot hint (U1). CTA
  // enters editMode directly; dismiss retires it for good.
  const dashboardEditNudge = useFeatureNudge(NUDGE_KEYS.dashboardEditHint, {
    surface: 'dashboard_edit_hint',
  });
  // "Make it yours" — the sliders button is the door to the colour swatches
  // and widget editing; nobody finds a door with no sign. Off once a colour
  // is picked (they found it) and never shown over the older edit hint.
  const heroColor = useSafeToSpendColor();
  const heroColourNudge = useFeatureNudge(NUDGE_KEYS.heroColourHintV1, {
    surface: 'hero_colour_hint',
    // A plan student has no hero (planHomeReady) — no ring, no sliders.
    enabled: heroColor === null && !planHomeReady,
  });
  // Picking a colour by any route counts as "found it": retire the hint so
  // it can't come back when they later reset to the default.
  useEffect(() => {
    if (heroColor !== null && heroColourNudge.shouldShow) heroColourNudge.markActed();
  }, [heroColor, heroColourNudge]);
  // "New layout tuned for you — try it?" — the ONLY way a non-salary user with a
  // saved layout ever gets the mode-aware order. Enabled only when the hook says
  // the offer would actually change something, so it can't show a no-op card.
  const modeLayoutNudge = useFeatureNudge(NUDGE_KEYS.modeLayoutSuggestV1, {
    surface: 'dashboard_mode_layout',
    enabled: dashboardLayout.suggestModeLayout,
  });
  // Add Cash modal — surfaced from the "Your money" header and transaction sheet.
  const [addCashVisible, setAddCashVisible] = useState(false);
  // Logging streak chip in BalanceHeader — read from AsyncStorage, refreshed
  // on focus AND whenever the activity feed updates (post-log refetch).
  const [loggingStreak, setLoggingStreak] = useState<number | undefined>(undefined);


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

  // Redeem a challenge invite that arrived by deep link before the user was
  // signed in (app/_layout.tsx stashes it). A cold install → signup → land in
  // the challenge is the invited-friend growth path, and the auth redirect in
  // the middle of it is what loses the code without this. Fire-and-forget: the
  // key is cleared before navigating, so a failed route never traps the user in
  // a redirect loop on every dashboard mount.
  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    (async () => {
      try {
        const code = await AsyncStorage.getItem(PENDING_CHALLENGE_INVITE_KEY);
        if (!code) return;
        await AsyncStorage.removeItem(PENDING_CHALLENGE_INVITE_KEY);
        if (cancelled) return;
        router.push(`/join-challenge/${code}` as Href);
      } catch {
        /* a lost invite code is a missed join, not a crash */
      }
    })();
    return () => { cancelled = true; };
  }, [user?.id, router]);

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
        Analytics.ukTaxCardHidden();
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
    roastPromptVisible,
    giveawayCardVisible,
    coachPromptVisible,
    notifPromptPending,
  }), [
    paywallVisible,
    notifPromptVisible,
    notifPromptPending,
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
    roastPromptVisible,
    giveawayCardVisible,
    coachPromptVisible,
  ]);

  const getCurrentDashboardModalState = useCallback(
    (): DashboardModalBlockingState => ({
      ...dashboardModalState,
      tourVisible: tourVisibleRef.current,
      whatsNewVisible: whatsNewVisibleRef.current,
      recapVisible: recapVisibleRef.current,
      pmfVisible: pmfVisibleRef.current,
      walkthroughActive: walkthroughActiveRef.current,
      roastPromptVisible: roastPromptVisibleRef.current,
      bankNamePromptVisible: bankNamePromptVisibleRef.current,
      giveawayCardVisible: giveawayCardVisibleRef.current,
      coachPromptVisible: coachPromptVisibleRef.current,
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

  const deferNotifPrePrompt = useCallback(
    () => shouldDeferNotifPrePrompt(getCurrentDashboardModalState()),
    [getCurrentDashboardModalState],
  );

  // ── Re-enabling the tour (2026-08-13) ────────────────────────────────────
  // This overlay was switched off after it froze the dashboard: it auto-opened
  // on hero-onDone while the onboarding → Atlas redirect was still in flight,
  // leaving a transparent Modal orphaned over a screen that had navigated away,
  // eating every tap. The redesign fixes the *rendering* half of that bug (the
  // card is always clamped into the safe area and Skip is pinned in its own
  // scrim), but the orphaning half is a TIMING bug, so it gets its own guards:
  //
  //   1. NEW USERS ONLY — armed by FirstRunTutorial's onDone, which fires only
  //      when the hero actually plays. Existing users are never retro-toured.
  //   2. FOCUSED ONLY — if we've already navigated to Atlas, isFocused is false
  //      and the tour never opens; losing focus later tears it down.
  //   3. NO STACKING — the same hasBlockingDashboardModal() gate every other
  //      secondary prompt uses, re-checked after the delay, not just before it.
  //
  // CoachMarks stamps its seen-state the moment it opens, so even a wedged
  // overlay can never replay on the next launch.
  const isFocused = useIsFocused();
  const isFocusedRef = useRef(isFocused);
  isFocusedRef.current = isFocused;
  const [heroJustCompleted, setHeroJustCompleted] = useState(false);
  useEffect(() => {
    if (!heroJustCompleted || !user?.id) return;
    if (walkthroughActiveRef.current) return;
    if (!isFocused || hasBlockingDashboardModal()) return;
    const timer = setTimeout(() => {
      // Re-check: the redirect may have fired during the delay.
      if (!isFocusedRef.current || hasBlockingDashboardModal()) return;
      walkthroughActiveRef.current = true;
      setWalkthroughActive(true);
    }, 600);
    return () => clearTimeout(timer);
  }, [heroJustCompleted, user?.id, isFocused, hasBlockingDashboardModal]);

  // Navigating away mid-tour must unmount the Modal, not leave it over another
  // screen. CoachMarks already handles backgrounding; this covers navigation.
  useEffect(() => {
    if (isFocused || !walkthroughActiveRef.current) return;
    walkthroughActiveRef.current = false;
    setWalkthroughActive(false);
  }, [isFocused]);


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
    if (!user || !isFocused) return;
    let cancelled = false;
    let openTimer: ReturnType<typeof setTimeout> | null = null;
    (async () => {
      try {
        const mode = await resolvePendingTour(user.id);
        if (cancelled) return;
        if (mode) {
          // The one-time tour wins this mount; stamp What's New seen so the
          // per-version deck doesn't immediately stack on top of it (the user
          // is catching up on everything via this deck anyway).
          void markWhatsNewSeen();
          const includeFreeCall = await isSolonFreeCallEligible().catch(() => false);
          if (cancelled) return;
          const slides = mode === 'whatsnew'
            ? buildWhatsStashDoesSlides({ includeFreeCall })
            : null;
          openTimer = setTimeout(() => {
            if (cancelled || !isFocusedRef.current || AppState.currentState !== 'active') return;
            if (deferSecondaryPrompts()) return;
            tourVisibleRef.current = true;
            setTourSlides(slides);
            setTourMode(mode);
            Analytics.featureTourShown({ mode });
          }, 900);
          return;
        }
        // No one-time tour due → show the per-release "What's New" carousel if
        // the app version has changed since the user last saw it.
        if (whatsNewVisibleRef.current) return; // already up — don't re-fire/re-track
        if (!(await isWhatsNewDue()) || cancelled) return;
        const version = currentAppVersion();
        const includeFreeCall = await isSolonFreeCallEligible().catch(() => false);
        if (cancelled) return;
        const slides = buildWhatsStashDoesDeck({ includeFreeCall });
        // A deck with only the intro slide has nothing to show — stamp + skip.
        if (slides.length <= 1) {
          void markWhatsNewSeen();
          return;
        }
        openTimer = setTimeout(() => {
          if (cancelled || !isFocusedRef.current || AppState.currentState !== 'active') return;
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
      if (openTimer) clearTimeout(openTimer);
    };
  }, [user, deferSecondaryPrompts, isFocused]);

  // One-time "name your bank" sheet — existing users with a nonzero manual
  // wallet who never named it (lib/walletName.ts). Fires AFTER the tour's
  // 900ms slot and re-checks deferSecondaryPrompts() at open time, so it can
  // never stack over the feature tour / what's-new / first-run chain — if
  // anything else is up it simply skips and retries on the next mount (the
  // seen-flag is only stamped once the sheet actually shows).
  useEffect(() => {
    if (!user?.id || !isFocused) return;
    if (loading || !data) return;
    if (!data.walletBalance || data.walletBalance === 0) return;
    let cancelled = false;
    let openTimer: ReturnType<typeof setTimeout> | null = null;
    const userId = user.id;
    (async () => {
      const due = await shouldPromptForWalletName(userId).catch(() => false);
      if (cancelled || !due) return;
      openTimer = setTimeout(() => {
        if (cancelled || !isFocusedRef.current || AppState.currentState !== 'active') return;
        if (deferSecondaryPrompts()) return;
        bankNamePromptVisibleRef.current = true;
        setBankNameSheetVisible(true);
        // Stamp on show — one-time and dismissible, never a nag.
        void markWalletNamePromptSeen(userId);
      }, 1600);
    })();
    return () => {
      cancelled = true;
      if (openTimer) clearTimeout(openTimer);
    };
  }, [user?.id, isFocused, loading, data, deferSecondaryPrompts]);

  // ── Back-to-school giveaway ──────────────────────────────────────────────
  // Status is read on mount and on every focus, outside the pull-to-refresh
  // path. The server's giveaway_config.active is the real gate; the client flag
  // only decides whether we ask at all.
  const loadGiveaway = useCallback(async () => {
    if (!isGiveawayEnabled()) return;
    try {
      const next = await fetchGiveawayStatus();
      setGiveawayStatus(next);
    } catch {
      // Silent: a giveaway that can't be read simply isn't shown.
    }
  }, []);

  useFocusEffect(useCallback(() => { void loadGiveaway(); }, [loadGiveaway]));

  const handleGiveawayDismiss = useCallback(() => {
    giveawayCardVisibleRef.current = false;
    setGiveawayCardVisible(false);
    Analytics.giveawayEntryDismissed();
    if (user?.id) {
      void AsyncStorage.setItem(
        `${GIVEAWAY_SNOOZE_PREFIX}${user.id}`,
        String(Date.now() + GIVEAWAY_SNOOZE_MS),
      ).catch(() => {});
    }
  }, [user?.id]);

  const handleGiveawayEntered = useCallback((next: GiveawayStatus) => {
    setGiveawayStatus(next);
    giveawayCardVisibleRef.current = false;
    setGiveawayCardVisible(false);
  }, []);

  const handleGiveawayInvite = useCallback(() => {
    Analytics.giveawayInviteTapped({ source: 'home_card' });
    void shareGiveawayInvite();
  }, []);

  const handleGiveawayOpenHub = useCallback(() => {
    Analytics.giveawayHubOpened({ source: 'home_card' });
    router.push('/giveaway' as Href);
  }, [router]);

  // Auto-present the entry card — same shape as every other secondary prompt:
  // a delay, then a re-check of deferSecondaryPrompts() + focus + AppState at
  // open time, so it can never stack over the tour / what's-new / paywall. A
  // 24h snooze is written on dismiss so it is a nudge, not a nag.
  useEffect(() => {
    if (!user?.id || !isFocused) return;
    if (!isGiveawayEnabled()) return;
    if (giveawayEntryShownRef.current) return;
    const status = giveawayStatus;
    if (!status?.active || status.entered || !status.age_eligible) return;
    let cancelled = false;
    let openTimer: ReturnType<typeof setTimeout> | null = null;
    const userId = user.id;
    (async () => {
      const snoozedUntil = await AsyncStorage.getItem(`${GIVEAWAY_SNOOZE_PREFIX}${userId}`).catch(() => null);
      if (cancelled) return;
      if (snoozedUntil && Date.now() < Number(snoozedUntil)) return;
      if (deferSecondaryPrompts()) return;
      openTimer = setTimeout(() => {
        if (cancelled || !isFocusedRef.current || AppState.currentState !== 'active') return;
        if (deferSecondaryPrompts()) return;
        giveawayEntryShownRef.current = true;
        giveawayCardVisibleRef.current = true;
        setGiveawayCardVisible(true);
        Analytics.giveawayEntryShown();
      }, 2800);
    })();
    return () => {
      cancelled = true;
      if (openTimer) clearTimeout(openTimer);
    };
  }, [user?.id, isFocused, giveawayStatus, deferSecondaryPrompts]);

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
    // Focus can move while the splash / Face ID overlay still covers this
    // screen (cold-start deep links are one example). Clear the overlay but do
    // not consume a one-time tour the user never had a chance to see.
    if (reason !== 'interrupted') {
      void markTourSeen(user?.id, reason === 'skipped' ? 'dismissed' : 'acted');
    }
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
    // A focus interruption is different: the deck may still be underneath the
    // launch/vault overlay, so preserve it for the next dashboard focus.
    if (reason !== 'interrupted') void markWhatsNewSeen();
    Analytics.whatsNewClosed({
      reason,
      version: currentAppVersion(),
      slide_id: meta?.slideId ?? null,
      route: meta?.route ?? null,
    });
  }, []);

  // Notification permission pre-prompt — a first-class step of the first-run
  // chain: hero → walkthrough → THIS → everything else.
  //
  // History. (1) It was a permanent 'seen' latch; replaced with a snooze (up to
  // 3 shows, ≥14 days apart, while OS status stays 'undetermined'). (2) It was
  // then a single 2.5s timer that checked the modal gate once and gave up,
  // racing the roast invite (1.8s), the coach card (2.2s) and the Pro welcome —
  // and with 86% of new users never returning for a second session, losing
  // that race meant no push token ever (2026-09-12: 1 of 22 active users who
  // signed up after 25 Aug had a token; the day-0/day-1 lifecycle drip had
  // been sending 0 since early July).
  //
  // Now: eligibility is decided once per user (effect 1) and parked in
  // `notifPromptPending`, which every OTHER secondary prompt yields to. Effect
  // 2 shows it at the first free moment and re-evaluates on every modal-state
  // change instead of a one-shot timer.
  useEffect(() => {
    if (!user?.id) { setNotifPromptPending(false); return; }
    let cancelled = false;
    (async () => {
      try {
        const state = await getPrepromptState();
        if (state.count >= PREPROMPT_MAX_COUNT) return;
        if (state.last !== 0 && Date.now() - state.last < PREPROMPT_SNOOZE_MS) return;
        const status = await getNotificationStatus();
        if (status !== 'undetermined') return;
        if (!cancelled) setNotifPromptPending(true);
      } catch {
        // ignore — no ask this session
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    if (!notifPromptPending) return;
    if (deferNotifPrePrompt()) return; // re-runs when any overlay opens/closes
    // Short breath after the previous overlay closes so it never slams in.
    const timer = setTimeout(() => {
      if (deferNotifPrePrompt()) return;
      setNotifPromptPending(false);
      setNotifPromptVisible(true);
      try { track('notif_preprompt_shown'); } catch { /* best-effort */ }
    }, 800);
    return () => clearTimeout(timer);
  }, [notifPromptPending, deferNotifPrePrompt]);

  // Remove the seeded first-run SAMPLE subscriptions once the user has real
  // activity (a real subscription or a logged expense). Best-effort; the util
  // self-guards against repeat work and never throws.
  useEffect(() => {
    if (user?.id) void clearSampleSubscriptionsIfReal(user.id);
  }, [user]);

  const handleNotifEnable = useCallback(async () => {
    setNotifPromptVisible(false);
    try { track('notif_preprompt_action', { action: 'enable' }); } catch { /* best-effort */ }
    await recordPrepromptShown();
    const status = await requestPermissionsInteractively();
    try { track('notif_permission_result', { status }); } catch { /* best-effort */ }
    // Register the Expo push token immediately on grant so the server-side
    // lifecycle drip can reach this user this session — not just after the next
    // cold start when AuthContext re-registers (growth plan §6).
    if (status === 'granted' && user?.id) {
      registerPushToken(user.id).catch(() => {});
      rescheduleSavedIncomeNotification(user.id).catch(() => {});
    }
  }, [user?.id]);

  const handleNotifDismiss = useCallback(() => {
    setNotifPromptVisible(false);
    try { track('notif_preprompt_action', { action: 'dismiss' }); } catch { /* best-effort */ }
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

  // ── "Roast Me" one-time invite ─────────────────────────────────────────────
  //
  // The roast is the most shareable thing Atlas does and nobody finds it by
  // browsing the chat screen, so it gets exactly ONE dashboard invite per user
  // (AsyncStorage key, per user id). Same discipline as every other secondary
  // prompt: deferred behind the blocking-modal rules + the first-run chain, and
  // staggered so it never lands on top of a freshly-painted dashboard.
  //
  // The seen-key is written when the popup is SHOWN, not when it's actioned —
  // an invite the user ignored has already made its offer, and re-nagging is
  // how a fun moment turns into an annoyance. The roast stays reachable from
  // Atlas afterwards.
  const roastPromptAttemptedUserRef = useRef<string | null>(null);
  useEffect(() => {
    const userId = user?.id;
    if (!userId || !data) return;
    if (roastPromptAttemptedUserRef.current === userId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    (async () => {
      try {
        const key = `roastMeIntroSeen:${userId}`;
        const seen = await AsyncStorage.getItem(key);
        if (cancelled || seen === '1') return;
        if (deferSecondaryPrompts()) return; // retry on a later render
        timer = setTimeout(() => {
          if (cancelled || deferSecondaryPrompts()) return;
          // Latch only when the invite is actually SHOWN. Setting it before the
          // timer meant the first-mount deps churn cancelled the pending timer
          // while the latch stayed set, so the invite never appeared at all.
          roastPromptAttemptedUserRef.current = userId;
          AsyncStorage.setItem(key, '1').catch(() => {});
          roastPromptVisibleRef.current = true;
          setRoastPromptVisible(true);
          try { Analytics.roastPromptShown(); } catch { /* best-effort */ }
        }, 1800);
      } catch {
        // ignore — a storage failure just means no invite this session
      }
    })();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
    // deferSecondaryPrompts is re-created whenever any blocking surface changes,
    // which is exactly when this should re-evaluate.
  }, [user?.id, data, deferSecondaryPrompts]);

  // "Set your accountability" — asks accounts that onboarded before the
  // coaching-style step which tone they want, once, so they never have to
  // find the dial in Profile → App settings. Same deferral + stagger + shown-
  // key rules as the roast invite above. Skipped (and latched) when the
  // profile already carries a non-default choice — they found the setting.
  const coachPromptAttemptedUserRef = useRef<string | null>(null);
  useEffect(() => {
    const userId = user?.id;
    if (!userId || !data) return;
    if (coachPromptAttemptedUserRef.current === userId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    (async () => {
      try {
        const key = coachStylePromptSeenKey(userId);
        const seen = await AsyncStorage.getItem(key);
        if (cancelled || seen === '1') return;
        const { data: row } = await supabase
          .from('profiles')
          .select('coach_intensity')
          .eq('id', userId)
          .maybeSingle();
        if (cancelled) return;
        if (row?.coach_intensity && row.coach_intensity !== 'balanced') {
          coachPromptAttemptedUserRef.current = userId;
          AsyncStorage.setItem(key, '1').catch(() => {});
          return;
        }
        // A student who just finished the weekly-plan onboarding is not asked for a
        // coaching style on Home; Solon asks on first use.
        if (deferSecondaryPrompts() || shouldDeferCoachPrompt(await readPlanHome())) return; // retry on a later render
        timer = setTimeout(() => {
          if (cancelled || deferSecondaryPrompts()) return;
          coachPromptAttemptedUserRef.current = userId;
          AsyncStorage.setItem(key, '1').catch(() => {});
          coachPromptVisibleRef.current = true;
          setCoachPromptVisible(true);
          try { track('coach_style_prompt_shown'); } catch { /* best-effort */ }
        }, 2200);
      } catch {
        // ignore — a storage/network failure just means no card this session
      }
    })();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [user?.id, data, deferSecondaryPrompts]);

  const closeCoachPrompt = useCallback(() => {
    coachPromptVisibleRef.current = false;
    setCoachPromptVisible(false);
    setCoachPromptSaving(null);
  }, []);

  const handleCoachPromptDismiss = useCallback(() => {
    closeCoachPrompt();
    try { track('coach_style_prompt_dismissed'); } catch { /* best-effort */ }
  }, [closeCoachPrompt]);

  const handleCoachPromptChoose = useCallback(async (level: CoachIntensity) => {
    if (!user?.id) return;
    setCoachPromptSaving(level);
    Haptics.selectionAsync().catch(() => {});
    const { error } = await supabase
      .from('profiles')
      .update({ coach_intensity: level })
      .eq('id', user.id);
    if (error) {
      // Leave the card up so they can retry; the seen-key is already written,
      // so a second failure just means the settings row is the fallback.
      setCoachPromptSaving(null);
      Alert.alert(translateUiString("Couldn't save your coaching style. Try again."));
      return;
    }
    try { track('coach_style_set', { level, source: 'prompt' }); } catch { /* best-effort */ }
    closeCoachPrompt();
  }, [user?.id, closeCoachPrompt]);

  const closeRoastPrompt = useCallback(() => {
    roastPromptVisibleRef.current = false;
    setRoastPromptVisible(false);
  }, []);

  const handleRoastDismiss = useCallback(() => {
    closeRoastPrompt();
    try { Analytics.roastPromptDismissed(); } catch { /* best-effort */ }
  }, [closeRoastPrompt]);

  // Hand off to Atlas with ?roast=1 — the chat screen owns the rest (new
  // conversation, thin-data check, seeded first message).
  const handleRoastAccept = useCallback(() => {
    closeRoastPrompt();
    try { Analytics.roastOpened({ source: 'dashboard_popup' }); } catch { /* best-effort */ }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    router.push('/assistant/atlas?roast=1' as Href);
  }, [closeRoastPrompt, router]);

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

  useEffect(() => {
    return subscribeTransactionChanges(() => {
      void fetchPendingReviewCount();
    });
  }, [subscribeTransactionChanges, fetchPendingReviewCount]);
  useFocusEffect(useCallback(() => {
    if (user?.id) void restoreLoggingReminder(user.id).catch(() => {});
  }, [user?.id]));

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

  // Single-flight (see useDashboardData): pull-to-refresh forces these edge
  // functions, so rapid pulls used to stack duplicate cold-start invocations.
  const cashflowInFlightRef = useRef<Promise<void> | null>(null);
  const netWorthInFlightRef = useRef<Promise<void> | null>(null);

  const runCashflowSummary = useCallback(async (force = false) => {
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

    const { data: summary, error } = await withDeadline(supabase.functions.invoke<CashflowSummary>(
      'cashflow-summary',
      { body: {}, timeout: 20_000 },
    ));

    if (error) {
      const { status, code } = await withDeadline(getFunctionsErrorInfo(error), 2_000);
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

  const fetchCashflowSummary = useCallback((force = false): Promise<void> => {
    if (cashflowInFlightRef.current) return cashflowInFlightRef.current;
    const p = runCashflowSummary(force).catch(() => {
      setCashflowFetchResolved(true);
      setCashflowFetchFailed(true);
    }).finally(() => { cashflowInFlightRef.current = null; });
    cashflowInFlightRef.current = p;
    return p;
  }, [runCashflowSummary]);

  useEffect(() => {
    // Defer the cashflow-summary edge function (cold-start prone) until after the
    // first paint/interaction so it doesn't compete with the dashboard's initial render.
    const task = InteractionManager.runAfterInteractions(() => { void fetchCashflowSummary(false); });
    return () => task.cancel();
  }, [fetchCashflowSummary]);

  const runNetWorth = useCallback(async (force = false) => {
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

    const { data: response, error } = await withDeadline(supabase.functions.invoke<NetWorthResponse>(
      'net-worth',
      { body: { window: '30d' }, timeout: 20_000 },
    ));

    if (error) {
      const { status, code } = await withDeadline(getFunctionsErrorInfo(error), 2_000);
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

  const fetchNetWorth = useCallback((force = false): Promise<void> => {
    if (netWorthInFlightRef.current) return netWorthInFlightRef.current;
    const p = runNetWorth(force).catch(() => {
      setNetWorthFetchResolved(true);
      setNetWorthFetchFailed(true);
    }).finally(() => { netWorthInFlightRef.current = null; });
    netWorthInFlightRef.current = p;
    return p;
  }, [runNetWorth]);

  useEffect(() => {
    // Defer the net-worth edge function until after first paint/interaction (see above).
    const task = InteractionManager.runAfterInteractions(() => { void fetchNetWorth(false); });
    return () => task.cancel();
  }, [fetchNetWorth]);

  const retryCashflowTile = useCallback(() => { void fetchCashflowSummary(true); }, [fetchCashflowSummary]);
  const retryNetWorthTile = useCallback(() => { void fetchNetWorth(true); }, [fetchNetWorth]);
  const retryCardAlerts = useCallback(() => { void fetchCardAlerts(); }, [fetchCardAlerts]);

  // Re-fetch dashboard data after a currency conversion so the balance updates.
  // force=true on the cashflow/net-worth fetchers: their TTL caches still hold
  // old-currency magnitudes, so without the force the "X spent of Y income"
  // tile keeps the old numbers under the new symbol until pull-to-refresh.
  // (This effect lives below the fetcher definitions on purpose — referencing
  // them from the earlier effect block would hit their const TDZ at render.)
  useEffect(() => {
    if (conversionVersion > 0) {
      refetch();
      void fetchCashflowSummary(true);
      void fetchNetWorth(true);
    }
  }, [conversionVersion, refetch, fetchCashflowSummary, fetchNetWorth]);

  // Overspend Notification — at most once per calendar day.
  //
  // Over-day observation — the blocking "you went over" Alert used to live
  // here. Deleted deliberately: the allowance auto-rebases every derivation
  // (deriveSafeToSpend), so the hero's quiet "From tomorrow: £X/day" note IS
  // the day's message, with no verdict attached. This effect now only feeds
  // lib/overDays: same canonical comparison as before (audit F11 — countable
  // todaySpending vs the day's FULL allowance, both from the safe-to-spend
  // snapshot the hero shows). After RECALIBRATE_THRESHOLD consecutive over-
  // days the RecalibrateCard offers to fix the PLAN — three straight misses
  // means the target is wrong, not the user.
  useEffect(() => {
    if (!data || !user) return;
    const allowance = data.dailyAllowance ?? 0;
    if (allowance <= 0) {
      // No meaningful envelope today (broke states belong to runway) — and a
      // mounted card must not survive into this state, or it would read a live
      // £0 allowance and turn back into the guilt copy this feature deleted.
      setOverDaysState(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const state = await recordOverDayObservation(user.id, {
        wasOver: data.todaySpending > allowance,
        spent: data.todaySpending,
        allowance,
      });
      if (cancelled) return;
      if (state.count >= RECALIBRATE_THRESHOLD && !(await isRecalibrationSnoozed(user.id))) {
        if (!cancelled) setOverDaysState(state);
      } else if (!cancelled) {
        setOverDaysState(null);
      }
    })();
    return () => { cancelled = true; };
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

  // The goal this dashboard surfaces.
  //
  // Priority decides the BAND first: a HIGH goal outranks a medium/low one even
  // when the latter is starred, because priority is the user's statement about
  // what matters and the star predates it. Inside the winning band the explicit
  // "Top goal" star still wins, then the nearest deadline (pickSpareMoneyGoal),
  // then highest progress as the final tiebreak.
  const topGoal = useMemo(() => {
    const incompleteGoals = goals.filter(g => g.percentage < 100 && !isGoalPastDue(g));
    if (incompleteGoals.length === 0) return null;

    const bestBand = incompleteGoals.reduce<GoalPriority>(
      (best, g) => (compareGoalsByPriority(g.priority, best) < 0 ? g.priority : best),
      'low',
    );
    const band = incompleteGoals.filter(g => g.priority === bestBand);

    const markedTopGoal = band.find(g => g.is_top_goal);
    if (markedTopGoal) return markedTopGoal;

    return pickSpareMoneyGoal(band)
      ?? [...band].sort((a, b) => b.percentage - a.percentage)[0];
  }, [goals]);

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
    }, [refetchIfStale, refetchGoals, refetchFeed, currencySymbol, currencyCode, refetch, isDashboardStale])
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

  const handleOpenBottomSheet = async () => {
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
  };

  const handleEditWallet = useCallback(() => setWalletModalVisible(true), []);
  const handleOpenBudgetModal = useCallback(() => setBudgetModalVisible(true), []);
  // Money personality is an UNPROVEN feature (lib/featureGates): its route
  // still works for anyone who has one, but nothing on the dashboard pushes to
  // it while it is out of nav. Guarding the callbacks (not just the tiles)
  // covers every caller, including the habit-change widget's detail tap.
  const handleOpenMoneyProfile = useCallback(() => {
    if (!isFeatureInNav('moneyPersonality')) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    router.push('/money-personality' as Href);
  }, [router]);
  const handleOpenHabitDetail = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setBudgetModalVisible(true);
  }, []);
  const handleReviewTransactionsPress = useCallback(() => setShowSwipeQueue(true), []);
  const handleWhisperWeeklyRecap = useCallback(() => openWeeklyRecap(), [openWeeklyRecap]);
  const handleRecalibrateEditBudget = useCallback(() => {
    recalibrateOpenedBudget.current = true;
    setBudgetModalVisible(true);
  }, []);

  const handleRecalibrateSnooze = useCallback(() => {
    if (user) void snoozeRecalibration(user.id);
    setOverDaysState(null);
  }, [user]);

  const handleBudgetRebalanceApply = useCallback((limits: Record<string, number>, rationale: string) => {
    setBudgetProposal({ limits, rationale });
    setBudgetModalVisible(true);
  }, []);

  // ── The weekly report's one button ────────────────────────────────────────
  //
  // The report knows what to do; it does not know how budgets or pots work, so
  // the dashboard owns the wiring. Each of these runs after the sheet closes
  // itself, so the editor or the next screen is never stacked behind it.

  /**
   * Cap one category. The report proposes a WEEKLY figure (it reports a week);
   * category_budgets stores monthly limits, so it is multiplied back up by the
   * same WEEKS_PER_MONTH the whole app divides by — the editor then shows the
   * monthly field with "≈ {weekly}/wk" under it, matching the button's promise.
   */
  const handleRecapSetCap = useCallback((category: string, weeklyCap: number) => {
    const canon = canonicalizeBudgetCategory(category);
    const limits = { ...(data?.categoryLimitsRaw ?? {}), [canon]: weeklyCap * WEEKS_PER_MONTH };
    handleBudgetRebalanceApply(
      limits,
      `A ${canon.toLowerCase()} cap, from your weekly report.`,
    );
  }, [data?.categoryLimitsRaw, handleBudgetRebalanceApply]);

  /** Bank what a good week left over: pots, with the amount already typed in. */
  const handleRecapStash = useCallback((amount: number) => {
    router.push(`/spending?stash=${encodeURIComponent(String(amount))}` as Href);
  }, [router]);

  /** An empty week's only useful action. */
  const handleRecapAddSpend = useCallback(() => {
    bottomSheetRef.current?.expand();
  }, []);
  // Text half of a Solon-flag tap — the pre-existing Atlas route, unchanged.
  const routeSolonFlagToAtlas = useCallback((payload: SolonTapPayload) => {
    router.push(`/assistant/atlas?solonFlag=${encodeURIComponent(JSON.stringify(payload))}` as Href);
  }, [router]);

  const activeRunwayState = runwaySnapshot?.userId === user?.id ? runwaySnapshot?.state : null;
  const runwayUnavailable = runwaySnapshot?.userId === user?.id && !!runwaySnapshot?.error;
  const safeToSpendPages = useMemo(() => activeRunwayState || runwayUnavailable ? undefined : data?.safeToSpendPages, [activeRunwayState, runwayUnavailable, data?.safeToSpendPages]);
  const heroSafeToSpend = useMemo(
    () => (activeRunwayState ? activeRunwayState.todaySafeToSpend : runwayUnavailable ? 0 : safeToSpendPages?.length ? data?.safeToSpendDisplayTotal ?? 0 : data?.safeToSpend ?? 0),
    [activeRunwayState, runwayUnavailable, safeToSpendPages, data?.safeToSpendDisplayTotal, data?.safeToSpend],
  );

  const dailyBudget = useMemo(() => {
    if (activeRunwayState) return activeRunwayState.dailyAllowance;
    if (runwayUnavailable) return 0;
    if (!data) return 0;
    const fallbackMonthDays = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
    return data.dailyAllowance
      ?? data.monthlyBudget / Math.max(1, data.payCycleDaysRemaining ?? fallbackMonthDays);
  }, [data, activeRunwayState, runwayUnavailable]);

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

  // Tap on a Solon-flagged spending item. Checks the remembered contact
  // preference first (lib/solonContactPreference.ts): 'text' routes straight
  // to Atlas as before; 'call' reuses startSolonCall, which re-runs
  // canUseSolonCall() on every tap — so a stale stored 'call' preference can
  // never skip the gate (a blocked free user still gets the paywall, exactly
  // the existing gate behaviour); no stored preference opens SolonMethodSheet.
  // Declared AFTER startSolonCall — a const referenced from a useCallback deps
  // array before its declaration is a render-time TDZ crash.
  const handleSolonFlagPress = useCallback((payload: SolonTapPayload) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    void (async () => {
      const pref = await getSolonContactPreference();
      if (pref === 'text') routeSolonFlagToAtlas(payload);
      else if (pref === 'call') void startSolonCall();
      else setSolonMethodPayload(payload);
    })();
  }, [routeSolonFlagToAtlas, startSolonCall]);

  const handleSolonMethodChoose = useCallback((method: SolonContactMethod, remember: boolean) => {
    const payload = solonMethodPayload;
    setSolonMethodPayload(null);
    // Persist BEFORE branching so "Always use my choice" sticks even if the
    // call path bounces off the paywall.
    if (remember) void setSolonContactPreference(method);
    if (method === 'call') void startSolonCall();
    else if (payload) routeSolonFlagToAtlas(payload);
  }, [solonMethodPayload, startSolonCall, routeSolonFlagToAtlas]);

  const handleSolonMethodDismiss = useCallback(() => setSolonMethodPayload(null), []);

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

  // Atlas "Adjust Budget" / roast "Build me a budget" CTA — open
  // EditBudgetModal when routed from assistant. Three ordering hazards, all
  // real on iOS:
  //  1. EditBudgetModal is a NATIVE pageSheet — presenting while the assistant
  //     screen is still dismissing gets silently dropped, so the request is
  //     consumed here (focus-scoped) rather than the moment it's fired.
  //  2. `focus` fires at the START of the pop transition, so the present is
  //     deferred via InteractionManager (same reason as the walkthrough above).
  //  3. The modal only MOUNTS once `data` is loaded — consuming before that
  //     would drop the request into a skeleton screen. The pending flag is left
  //     alone until data exists; the data effect below retries it.
  const budgetFocusedRef = useRef(false);
  const maybeOpenBudgetModal = useCallback(() => {
    if (!budgetFocusedRef.current || !dataRef.current) return;
    const task = InteractionManager.runAfterInteractions(() => {
      if (budgetFocusedRef.current && dataRef.current && consumeBudgetModalOpenRequest()) {
        setBudgetModalVisible(true);
      }
    });
    return task;
  }, []);
  useFocusEffect(
    useCallback(() => {
      budgetFocusedRef.current = true;
      const task = maybeOpenBudgetModal();
      const unsub = subscribeBudgetModalOpen(() => { maybeOpenBudgetModal(); });
      return () => {
        budgetFocusedRef.current = false;
        task?.cancel();
        unsub();
      };
    }, [maybeOpenBudgetModal])
  );
  // Retry when data arrives after focus (cold mount: CTA fires while the
  // skeleton is up; the request must survive until the modal can mount).
  useEffect(() => {
    if (data != null) maybeOpenBudgetModal();
  }, [data != null, maybeOpenBudgetModal]); // eslint-disable-line react-hooks/exhaustive-deps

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
              <WifiOff size={44} color="#6B7280" strokeWidth={1.75} accessible={false} />
              <Text style={{ color: '#FFFFFF', fontSize: 18, fontWeight: '700', textAlign: 'center' }}>
                You're offline
              </Text>
              {/* Two separate Text nodes so each stays an EXACT catalogue match
                  for the auto-translator — the old single interpolated string
                  never matched and rendered English in every locale. */}
              <Text style={{ color: '#9CA3AF', fontSize: 14, textAlign: 'center', paddingHorizontal: 32, lineHeight: 20 }}>
                {message}
              </Text>
              <Text style={{ color: '#9CA3AF', fontSize: 14, textAlign: 'center', paddingHorizontal: 32, lineHeight: 20 }}>
                Tap the + button to log an expense — it'll sync the moment you reconnect.
              </Text>
              <Pressable
                style={{ backgroundColor: '#10B981', paddingVertical: 12, paddingHorizontal: 28, borderRadius: 10, marginTop: 12 }}
                onPress={() => refetch()}
                accessible
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Retry loading dashboard')}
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
        accessibilityLabel="Credit cards, view connected accounts"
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
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/cashflow' as Href); }}
      />
    ) : null;

  const netWorthTileEl = netWorth &&
    (netWorth.netWorthMinor !== 0 || netWorth.breakdown.liquid.length > 0 || netWorth.breakdown.debt.length > 0) ? (
      <NetWorthTile
        response={netWorth}
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/net-worth' as Href); }}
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
            // Only read by the non-salary checklist, where "set a goal and pick
            // its priority" is one of the wins.
            hasGoal={goals.length > 0}
            onLogExpense={handleOpenBottomSheet}
            onCallSolon={startSolonCall}
          />
        ) : null;

      case 'incomeModeCatchUp':
        // Self-hides once the user has an income_mode or retires the nudge —
        // always mount it and let the card decide.
        return user ? <IncomeModeCatchUpCard userId={user.id} /> : null;

      case 'runway':
        // Renders its own empty state (the setup entry point), so it always
        // mounts — the widget itself decides between "start one" and the live
        // daily number.
        return user ? <RunwayWidget userId={user.id} onStateChange={setRunwaySnapshot} refreshToken={data} refreshing={refreshing} compact /> : null;

      case 'getMoney':
        // Self-hides for salaried/'unset' users and once dismissed — always
        // mount it and let the card decide.
        return user ? <GetMoneyCard userId={user.id} /> : null;

      case 'creditCard':
        return creditTileEl ?? <CreditCardDashboardCard currencyCode={currencyCode} />;

      case 'reviewTransactions':
        return (
          <ReviewTransactionsBtn
            count={pendingReviewCount}
            onPress={handleReviewTransactionsPress}
          />
        );

      case 'shoppingLists':
        return user ? <ShoppingListsCard /> : null;

      case 'topGoal':
        return topGoal && topGoal.percentage < 100 ? (
          <Pressable style={styles.topGoalCard} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/goals'); }} accessible={true} accessibilityRole="button" accessibilityLabel={`${translateUiString('Top goal:')} ${topGoal.name}, ${topGoal.percentage.toFixed(0)}${translateUiString('% complete. Tap to view goals')}`}>
            {/* Identity: emoji · name · 🔥 · star · % — the goals-tab card's
                anatomy, on the dashboard's own surface. */}
            <View style={styles.topGoalHeader}>
              <View style={styles.topGoalEmojiTile}>
                <Text style={styles.topGoalEmoji} translate={false}>{topGoal.emoji}</Text>
              </View>
              <View style={styles.topGoalNameRow}>
                <Text style={styles.topGoalName} numberOfLines={1} translate={false}>{topGoal.name}</Text>
                {topGoal.priority === 'high' && (
                  <Text
                    style={styles.topGoalFlame}
                    translate={false}
                    accessible={true}
                    accessibilityLabel={translateUiString('High priority')}
                  >
                    🔥
                  </Text>
                )}
                {/* Filled star = top goal, the same mark the goals list uses.
                    Static here: the list is where you change which one it is. */}
                <View style={styles.topGoalStar} accessible={true} accessibilityLabel={translateUiString('Top goal')}>
                  <Star color="#34D399" size={17} fill="#34D399" strokeWidth={1.8} />
                </View>
              </View>
              <Text style={styles.topGoalPercent} translate={false}>{topGoal.percentage.toFixed(0)}%</Text>
            </View>

            <View style={styles.topGoalBarTrack}>
              <View style={[styles.topGoalBarFill, { width: `${topGoal.percentage}%` }]} />
            </View>

            {/* Money the card never used to show, and one `+` that opens the
                same add-savings sheet the goals list uses. */}
            <View style={styles.topGoalAmountsRow}>
              <Text style={styles.topGoalAmounts} numberOfLines={1} translate={false}>
                <Text style={styles.topGoalSaved} translate={false}>
                  {formatMoney(topGoal.current_amount, (topGoal.currency_code ?? currencyCode) as CurrencyCode)}
                </Text>
                <Text style={styles.topGoalTarget} translate={false}>
                  {' '}{translateUiString('of')} {formatMoney(topGoal.target_amount, (topGoal.currency_code ?? currencyCode) as CurrencyCode)}
                </Text>
              </Text>
              <Pressable
                style={styles.topGoalAddBtn}
                onPress={(e) => { e.stopPropagation(); addSavingsRef.current?.open(topGoal); }}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={`${translateUiString('Add money to')} ${topGoal.name}`}
              >
                <Plus color="#04140D" size={18} strokeWidth={2.4} />
              </Pressable>
            </View>
          </Pressable>
        ) : null;

      case 'habitChange':
        return (
          <HabitChangeCard
            onOpenDetail={handleOpenHabitDetail}
            availablePerDay={runwayUnavailable ? undefined : heroSafeToSpend}
            daysRemaining={activeRunwayState?.daysLeft ?? d.payCycleDaysRemaining ?? 30}
            currencyCode={currencyCode}
          />
        );

      case 'recalibrate':
        // Card does not self-gate — the observation effect only sets
        // overDaysState when the chain is >= threshold and not snoozed.
        return overDaysState ? (
          <RecalibrateCard
            overDayCount={overDaysState.count}
            avgDailySpent={avgRecentOverSpend(overDaysState)}
            // The allowance the chain was JUDGED against (last recorded), not
            // the live figure — today's envelope can move after the state was
            // set, and "plan says £0/day" is exactly the tone this card exists
            // to avoid.
            dailyAllowance={
              overDaysState.recentAllowance[overDaysState.recentAllowance.length - 1]
                ?? d.dailyAllowance ?? 0
            }
            currencyCode={currencyCode}
            onEditBudget={handleRecalibrateEditBudget}
            onSnooze={handleRecalibrateSnooze}
          />
        ) : null;

      case 'budgetRebalance':
        return (
          <BudgetRebalanceCard
            currentBudgets={d.categoryLimitsRaw ?? {}}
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

      case 'atlasCheckins':
        return <AtlasCheckinCard />;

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
            budgets={d.categoryBudgets || []}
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
            hideIncomeFraming={effectiveIncomeMode(incomeMode) === 'none'}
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
          return <AsyncProTileSkeleton title="What you have" />;
        }
        if (netWorthFetchFailed && !netWorthTileEl) {
          return (
            <AsyncProTileError
              title={translateUiString('What you have')}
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
          ref={dashboardScrollRef}
          style={styles.scrollView}
          contentContainerStyle={styles.content}
            // Suspend scrolling while a widget is being dragged so the pan owns
            // the vertical axis (belt to activateAfterLongPress's suspenders).
            scrollEnabled={draggingIdJS === null}
            onScroll={(e) => { dashboardScrollYRef.current = e.nativeEvent.contentOffset.y; }}
            scrollEventThrottle={16}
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
                  // These two are single-flighted (see their definitions), so a
                  // burst of pulls can't stack duplicate edge-function calls.
                  void fetchCashflowSummary(true).catch(() => {});
                  void fetchNetWorth(true).catch(() => {});
                  // FIX (BUG-26-4b): pull-to-refresh also regenerates the AI
                  // Whisper for Pro users. silent:true prevents the paywall
                  // from popping on swipe for free users.
                  void Promise.resolve(
                    aiWhisperRef.current?.fetchAIWhisper(true, { silent: true }),
                  ).catch(() => {});
                }}
                tintColor="#10B981"
                colors={['#10B981']}
              />
            }
          >
            {user ? <PlanHomeSection userId={user.id} onAddSpend={handleOpenBottomSheet} refreshToken={data} onReadyChange={setPlanHomeReady} /> : null}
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

            {isGiveawayEnabled() && giveawayStatus?.active ? (
              <GiveawayHomeCard
                status={giveawayStatus}
                onPress={handleGiveawayOpenHub}
                onPickColour={() => {
                  giveawayCardVisibleRef.current = true;
                  setGiveawayCardVisible(true);
                }}
                onInvite={handleGiveawayInvite}
              />
            ) : null}

            <PromoBanner />
            <StudentDiscountBanner />
            {/* Stranded-on-old-version nag: OTA can't reach a device that's already
                behind (runtimeVersion policy = appVersion), so this in-app check
                against the App Store is the only path back for those users. */}
            <UpdateAvailableBanner />

            {/* "Make it yours" — sits directly above the sliders button it
                points at, so the sign is next to the door. */}
            {heroColourNudge.shouldShow && !dashboardEditNudge.shouldShow && !editMode && !planHomeReady && (
              <View style={styles.dashboardEditHintWrap}>
                <NudgeBanner
                  emoji="🎨"
                  title={translateUiString('Make it yours')}
                  body={translateUiString('Tap the sliders above your ring to pick its colour and arrange your widgets.')}
                  ctaLabel={translateUiString('Pick a colour')}
                  onPressCta={() => {
                    heroColourNudge.markActed();
                    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch {}
                    setEditMode(true);
                  }}
                  onDismiss={heroColourNudge.dismiss}
                  testID="hero-colour-hint-banner"
                />
              </View>
            )}

            {/* Hero Section — Wallet Balance + Safe-to-Spend */}
            {/* A plan student sees their week card instead of a second money headline. */}
            {planHomeReady ? null : (
            <View ref={heroRef} collapsable={false} style={styles.hero}>
              {/* New Balance Header implementation */}
              <BalanceHeader
                allowanceUnavailable={runwayUnavailable}
                ringRef={ringRef}
                /* Edit mode: colour swatches right under the ring they recolour. */
                belowRing={editMode ? <HeroColorRow /> : null}
                safeToSpend={heroSafeToSpend}
                walletBalance={data.walletBalance}
                walletName={walletDisplayName}
                dailyBudget={dailyBudget}
                currencyCode={currencyCode}
                onEditWallet={handleEditWallet}
                totalDebt={data.totalDebt}
                lockedInPots={data.totalLocked}
                yesterdaySafeToSpend={data.yesterdaySafeToSpend}
                isStretchMode={data.isStretchMode}
                stretchHorizonDays={data.stretchHorizonDays}
                safeToSpendPages={safeToSpendPages}
                loggingStreak={loggingStreak}
                projectedTomorrowAllowance={activeRunwayState?.tomorrowAllowance ?? (runwayUnavailable ? null : data.projectedTomorrowAllowance ?? null)}
                payCycleDaysRemaining={data.payCycleDaysRemaining}
                goalReserveLines={data.goalReserve?.lines}
                goalReservePerDay={data.goalReserve?.appliedPerDay}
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

              {/* The ring's "of £X/day" caption now covers the daily-budget
                  line, so only the windfall / stretch hints remain here. */}
              {data.todayWindfall > 0 ? (
                <Text style={styles.heroSubtext}>
                  Includes <Text style={{ color: '#FBBF24', fontWeight: '700' }}>{formatMoney(data.todayWindfall, currencyCode)}</Text> windfall
                </Text>
              ) : data.incomeCadenceLabel ? (
                <Text style={styles.heroSubtext}>{data.incomeCadenceLabel}</Text>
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
            )}

            {/* FLAGSHIP: runway — "days of money left". Fixed directly under the
                balance hero for EVERY income mode, above the customisable
                stack, and deliberately unconditional: it is the one number the
                dashboard is built around, so it is not orderable, not hideable,
                and not mode-gated. (It is `fixedHero` in lib/dashboardWidgets,
                which is what keeps it out of the order/hidden sets and drops it
                from already-saved layouts.) The widget self-gates its own body:
                no runway yet => the empty-state card that starts one. */}
            {user ? <RunwayWidget userId={user.id} onStateChange={setRunwaySnapshot} refreshToken={data} refreshing={refreshing} compact /> : null}

            {/* Retention: the same number, on the Home Screen. Dismissable,
                iOS 17+ only (the widget extension's floor), self-gating. */}
            <HomeWidgetNudge onOpenHowTo={() => setWidgetHowToOpen(true)} />

            {/* Quick links under the runway — the three student-spine
                destinations. One horizontal strip of chips so they never
                wrap into a ragged second line on narrow phones. */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              directionalLockEnabled
              style={styles.heroLinkStrip}
              contentContainerStyle={styles.heroLinkRow}
            >
              {([
                ['/(tabs)/audit', 'Spending review & swaps'],
                ['/money-plan', 'Money dates'],
                ['/split-bill', 'Split with housemates'],
                ['/student-support', 'Student support'],
              ] as const).map(([href, label]) => (
                <Pressable
                  key={href}
                  accessibilityRole="button"
                  accessibilityLabel={translateUiString(label)}
                  onPress={() => {
                    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch {}
                    router.push(href as Href);
                  }}
                  style={({ pressed }) => [styles.heroLinkChip, pressed && styles.heroLinkChipPressed]}
                >
                  <Text style={styles.heroLinkChipText}>{translateUiString(label)}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {!editMode && AUTOMATIC_WIDGET_IDS.map(id => <View key={id}>{renderDashboardWidget(id)}</View>)}

            {/* "Did you know?" one-shot hint (U1) — points at the edit-mode
                flow below. Hidden while already editing so it never overlaps
                the edit-mode chrome it's advertising. */}
            {dashboardEditNudge.shouldShow && !editMode && (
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

            {/* One-time mode-aware layout offer. Only reachable by a non-salary
                user who already has a SAVED layout — we never reorder it for
                them, we ask. Hidden in edit mode so it can't overlap the
                edit chrome, exactly like the hint above. */}
            {modeLayoutNudge.shouldShow && !editMode && (
              <View style={styles.dashboardEditHintWrap}>
                <NudgeBanner
                  title={t('dashboard_mode_layout_title')}
                  body={t('dashboard_mode_layout_body')}
                  ctaLabel={t('dashboard_mode_layout_cta')}
                  onPressCta={() => {
                    modeLayoutNudge.markActed();
                    try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch {}
                    dashboardLayout.applyModeLayout();
                  }}
                  onDismiss={modeLayoutNudge.dismiss}
                  testID="dashboard-mode-layout-banner"
                />
              </View>
            )}

            {/* Registry-driven middle stack — widgets are shown/hidden/reordered
                by the user via DashboardCustomizeModal, or live in editMode (U2)
                via the per-widget remove badge below. The old "Show more/less"
                toggle is replaced by per-widget visibility (categoryBudgets,
                monthlyReview, cashflow, netWorth are defaultHidden=true). */}
            {/* NON-EDIT: plain stack, byte-identical to before — no wrapper
                chrome, no layout animation on data churn. */}
            {!editMode &&
              displayOrder.map((id) => {
                const widgetEl = renderDashboardWidget(id);
                if (!widgetEl) return null;
                return (
                  <ReanimatedAnimated.View key={id}>{widgetEl}</ReanimatedAnimated.View>
                );
              })}

            {/* EDIT MODE: the map covers the FULL order — hidden widgets render
                in place as low-opacity "ghosts" with a "+" add badge, visible
                ones full-opacity with a "−". EVERY row renders the registry
                placeholder card (icon + title + description), never the live
                widget body:
                  - most widget bodies self-gate to null (Pro locks, zero-count
                    empty states), and `renderDashboardWidget` returns a mounted
                    ELEMENT — truthy even when the component renders null — so
                    "live body with placeholder fallback" produced empty dashed
                    boxes for every self-hiding VISIBLE widget (the dead-space
                    bug, 2026-08-17; ghosts hit the same trap earlier);
                  - a second mount of a live body can run side effects
                    (monthlyReview fires a calendar prompt + a Gemini audit);
                  - uniform compact rows keep drag targets close together.
                Each row has a grip handle (long-press to drag-reorder) and its
                badge lives in a flex header — no absolute corner badge that
                could overlap a neighbour. Rendering from `dragOrder` while a
                drag is active lets siblings slide via LinearTransition. */}
            {editMode && (
              <View style={styles.editStack}>
                {(dragOrder ?? dashboardLayout.order).map((id) => {
                  const isGhost = dashboardLayout.isHidden(id);
                  const meta = getWidgetMeta(id);
                  if (!meta) return null;
                  // Only a RESOLVED non-Pro gets the lock — viewerIsPro reads
                  // `false` while entitlement is still loading, and the lock
                  // routes taps to the paywall.
                  const ghostLocked = isGhost && Boolean(meta.proFeature) && !viewerIsPro && !proStatusLoading;
                  const GhostIcon = meta.icon;
                  const content = (
                      <View style={styles.ghostPlaceholderCard}>
                        <View style={styles.ghostPlaceholderIconWrap}>
                          <GhostIcon size={20} color="#9CA3AF" strokeWidth={1.8} />
                        </View>
                        <View style={styles.ghostPlaceholderText}>
                          <Text style={styles.ghostPlaceholderTitle}>{translateUiString(meta.title)}</Text>
                          <Text style={styles.ghostPlaceholderDesc} numberOfLines={2}>
                            {translateUiString(meta.description)}
                          </Text>
                        </View>
                      </View>
                    );
                  return (
                    <DashboardEditRow
                      key={id}
                      id={id}
                      content={content}
                      isGhost={isGhost}
                      ghostLocked={ghostLocked}
                      widgetName={translateUiString(meta.title)}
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
                      onLockedPress={() => openPaywall(meta.proFeature)}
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
                {/* Make it last — always reachable from here regardless of
                    widget layout, income mode, or pot count (the Pots-tab row
                    only renders when the user has at least one pot). */}
                <Pressable style={styles.importPillBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/runway' as Href); }} accessible={true} accessibilityRole="button" accessibilityLabel={t('runway_spending_row_title')} testID="dashboard-runway-pill">
                  <Timer size={13} color="#10B981" />
                  <Text style={[styles.importBtnText, { color: '#10B981' }]}>{t('runway_widget_title')}</Text>
                </Pressable>
                <Pressable style={styles.importPillBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/scan-expenses' as Href); }} accessible={true} accessibilityRole="button" accessibilityLabel="Scan today's transaction screenshots">
                  <ScanLine size={13} color="#10B981" />
                  <Text style={[styles.importBtnText, { color: '#10B981' }]}>Daily Scan</Text>
                </Pressable>
                <Pressable style={styles.importPillBtn} onPress={handleOpenImportSheet} accessible={true} accessibilityRole="button" accessibilityLabel="Scan bank statement screenshots for a budget and subscriptions">
                  <Upload size={13} color="#9CA3AF" />
                  <Text style={styles.importBtnText}>Scan Statement</Text>
                </Pressable>
              </ScrollView>
            </View>

            {/* Family — the single family entry (chores/requests + parent-side
                monitoring), pinned directly under the section header. Family is
                optional, so it is a real dashboard widget ('family', pinned in
                lib/dashboardWidgets.ts): hidden from the Customize dashboard
                screen or from its own X, never reordered. It also self-gates —
                users with no family links, and any client that can't reach the
                family tables, get nothing.

                In EDIT MODE the slot renders an edit card instead — the same
                placeholder-card + add/remove-badge language as the widget
                stack above, minus the grip (pinned means nothing to drag) —
                so a hidden Family card is added back from the same surface as
                every other widget, at the spot where it actually lives. */}
            {/* Family is UNPROVEN (nav-hidden, routes live — lib/featureGates) and retired from the
                widget registry, so neither the live card nor its edit-mode
                pinned slot renders while the flag is off. Nothing is deleted:
                flip areOffThesisFeaturesEnabled() and both come back. */}
            {!isFeatureInNav('family') ? null : editMode ? (() => {
              const familyMeta = getWidgetMeta('family')!;
              const familyHidden = dashboardLayout.isHidden('family');
              const FamilyIcon = familyMeta.icon;
              return (
                <View style={styles.pinnedEditWrap}>
                  <View style={styles.pinnedEditHeader}>
                    <Text style={styles.pinnedEditLabel}>{translateUiString('Fixed here')}</Text>
                    <Pressable
                      onPress={() => {
                        try { Haptics.selectionAsync().catch(() => {}); } catch {}
                        dashboardLayout.setHidden('family', !familyHidden);
                      }}
                      style={styles.pinnedEditBadge}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={familyHidden ? translateUiString('Add widget') : translateUiString('Remove widget')}
                      testID="family-pinned-edit-toggle"
                    >
                      {familyHidden ? (
                        <Plus size={16} color="#10B981" strokeWidth={2.5} />
                      ) : (
                        <Minus size={16} color="#EF4444" strokeWidth={2.5} />
                      )}
                    </Pressable>
                  </View>
                  <View pointerEvents="none" style={familyHidden ? styles.pinnedEditGhostBody : undefined}>
                    <View style={styles.ghostPlaceholderCard}>
                      <View style={styles.ghostPlaceholderIconWrap}>
                        <FamilyIcon size={20} color="#9CA3AF" strokeWidth={1.8} />
                      </View>
                      <View style={styles.ghostPlaceholderText}>
                        <Text style={styles.ghostPlaceholderTitle}>{translateUiString(familyMeta.title)}</Text>
                        <Text style={styles.ghostPlaceholderDesc} numberOfLines={2}>
                          {translateUiString(familyMeta.description)}
                        </Text>
                      </View>
                    </View>
                  </View>
                </View>
              );
            })() : (
              !dashboardLayout.isHidden('family') && (
                <FamilyHubCard onHide={() => dashboardLayout.setHidden('family', true)} />
              )
            )}

            {/* Debt summary — auto-updates from useDashboardData. Renders
                when the user tracks at least one debt OR is overdrawn (an
                overdraft is money owed too — the card shows its compact
                overdraft-only variant then). Lets the user flip
                avalanche/snowball per debt inline. */}
            {data.debtSummary && (data.debtSummary.debts.length > 0 || (data.debtSummary.overdraftCost?.totalOverdrawnMinor ?? 0) > 0) && (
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

              {/* The total opens all accounts; each balance is edited separately. */}
              <Pressable style={[styles.card, styles.cardHalf]} onPress={() => router.push('/connected-accounts')} accessible={true} accessibilityRole="button" accessibilityLabel={`${translateUiString('Total balance:')} ${formatMoney(data.totalBalance, currencyCode)}${translateUiString('. View accounts')}`}>
                <View style={styles.cardHeader}>
                  <Wallet color="#10B981" size={24} strokeWidth={1.5} />
                  <Text style={styles.cardTitle}>Total Balance</Text>
                  <ChevronRight size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
                </View>
                <Text style={[styles.cardAmount, { color: data.totalBalance < 0 ? '#EF4444' : '#FFFFFF' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
                  {formatMoney(data.totalBalance, currencyCode)}
                </Text>
                <Text style={styles.cardLabel}>
                  {data.totalDebt > 0 ? 'Accounts + savings − debt' : 'Accounts + savings'}
                </Text>
                <Text style={styles.cardTapHint}>View accounts</Text>
              </Pressable>

              {/* Locked in Pots Card — tappable to navigate to Pots. Pots is
                  UNPROVEN (lib/featureGates), so the tile only appears when
                  pots are back in nav OR the user already has money locked in
                  one — never hide money a user can see nowhere else. */}
              {(isFeatureInNav('pots') || data.totalLocked > 0) ? (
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
              ) : null}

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
                  can create new bills or open one to mark paid. Hidden while
                  splitBill is out of nav (lib/featureGates); existing bills
                  stay reachable at the route. */}
              <SplitBillCard userId={user?.id} currencyCode={currencyCode} />

              {/* Money Profile — compact entry to the full archetype / baselines
                  / drift screen (replaces the old full-width card). Hidden
                  while moneyPersonality is out of nav (lib/featureGates); the
                  screen itself still works for anyone who reaches it. */}
              {isFeatureInNav('moneyPersonality') ? (
                <MoneyProfileTile onPress={handleOpenMoneyProfile} />
              ) : null}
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

          {/* Add savings sheet — opened by the top-goal card's `+`. Same
              component (and same £10/£25/£50 chips) as the goals list. */}
          <AddSavingsBottomSheet
            ref={addSavingsRef}
            currencySymbol={currencySymbol}
            currencyCode={currencyCode}
            onSavingsAdded={async (goalId, amount) => {
              const ok = await addSavings(goalId, amount);
              if (ok) refetchFeed();
              return ok;
            }}
            walletBalance={data.walletBalance ?? undefined}
          />

          {/* Add Cash Modal — surfaced from the "Your money" header and transaction sheet */}
          <AddCashModal
            visible={addCashVisible}
            onClose={() => setAddCashVisible(false)}
            currencySymbol={currencySymbol}
            onSuccess={handleTransactionAdded}
            walletBalance={data.walletBalance ?? null}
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
            onClose={() => {
              setBudgetModalVisible(false);
              setBudgetProposal(null);
              recalibrateOpenedBudget.current = false;
            }}
            monthlyBudget={data.monthlyBudget}
            currencySymbol={currencySymbol}
            currencyCode={currencyCode}
            onUpdateBudget={updateBudget}
            onSaved={() => {
              // A save from the RecalibrateCard flow wipes the over-day chain:
              // the plan changed, so yesterday's misses no longer count against
              // it. The reset must COMPLETE before refetch — refetch retriggers
              // the observation effect, whose read-modify-write would otherwise
              // race the removal and resurrect the count-3 blob.
              if (recalibrateOpenedBudget.current && user) {
                recalibrateOpenedBudget.current = false;
                setOverDaysState(null);
                resetOverDays(user.id).finally(refetch);
              } else {
                refetch();
              }
            }}
            proposedCategoryLimits={budgetProposal?.limits}
            proposalRationale={budgetProposal?.rationale}
            goals={goals}
          />

          {/* Wallet Balance Edit Modal */}
          <EditWalletModal
            visible={walletModalVisible}
            onClose={() => setWalletModalVisible(false)}
            currentBalance={data.walletBalance}
            currencySymbol={currencySymbol}
            currencyCode={currencyCode}
            onBalanceUpdated={() => { refetch(); refetchFeed(); }}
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

          {/* How-to for the Home Screen widget. Mounted here, not beside the
              nudge card: the card is inside the ScrollView above, and an
              in-tree overlay is sized to its parent. */}
          <HomeWidgetHowToSheet
            visible={widgetHowToOpen}
            onClose={() => setWidgetHowToOpen(false)}
          />

          {/* Shake-to-log promo nudge */}
          {/* In-tree overlay, not a native Modal — see components/ScreenOverlay.tsx (dashboard freeze class). */}
          <ScreenOverlay
            visible={shakePromptVisible}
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
                Shake your phone 3 times while the app is open to log an expense in seconds. Turn this off anytime in your profile.
              </Text>
              <Pressable
                style={styles.nudgeUpgradeBtn}
                onPress={async () => {
                  await setShakeEnabled(true);
                  Analytics.shakeToLogToggled({ enabled: true, source: 'nudge' });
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
          </ScreenOverlay>

          {/* Back-to-school giveaway entry card */}
          {/* In-tree overlay, not a native Modal — see components/ScreenOverlay.tsx (dashboard freeze class). */}
          <ScreenOverlay
            visible={giveawayCardVisible}
            animationType="fade"
            onRequestClose={handleGiveawayDismiss}
          >
            <GiveawayEntryCard
              visible={giveawayCardVisible}
              status={giveawayStatus}
              onEntered={handleGiveawayEntered}
              onDismiss={handleGiveawayDismiss}
              // In-tree overlay, so a push mounts ABOVE it and the card is
              // still there when the reader comes back.
              onTerms={() => router.push('/giveaway/terms' as Href)}
            />
          </ScreenOverlay>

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

          {/* What's New — per-release carousel, re-fires on every app version bump */}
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
            onSetCap={handleRecapSetCap}
            onStash={handleRecapStash}
            onAddSpend={handleRecapAddSpend}
          />

          {/* "Roast Me" — one-time invite into the Atlas roast */}
          <RoastMeModal
            visible={roastPromptVisible}
            onRoast={handleRoastAccept}
            onDismiss={handleRoastDismiss}
          />

          {/* One-time "Set your accountability" card for pre-existing accounts */}
          <CoachStylePrompt
            visible={coachPromptVisible}
            saving={coachPromptSaving}
            onChoose={handleCoachPromptChoose}
            onDismiss={handleCoachPromptDismiss}
          />

          {/* One-time "name your bank" sheet — the chosen name replaces "Wallet" */}
          <BankNameSheet
            visible={bankNameSheetVisible}
            onClose={() => {
              bankNamePromptVisibleRef.current = false;
              setBankNameSheetVisible(false);
            }}
          />

          {/* Solon flag tap — "Call or text?" chooser (no stored preference) */}
          {solonMethodPayload && (
            <SolonMethodSheet
              visible
              amount={solonMethodPayload.amount}
              merchant={solonMethodPayload.merchant || solonMethodPayload.category || ''}
              currencySymbol={currencySymbol}
              onChoose={handleSolonMethodChoose}
              onDismiss={handleSolonMethodDismiss}
            />
          )}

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
              onDone={() => {
                setFirstRunReadyUserId(user.id);
                // Arms the coach-mark tour. FirstRunTutorial fires onDone ONLY
                // when the hero actually plays, so this is a genuinely new user
                // — the already-seen path sets firstRunReadyUserId directly and
                // leaves this false.
                setHeroJustCompleted(true);
              }}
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
              onEnsureVisible={ensureCoachTargetVisible}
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

  return dashboardTree;
}

function NetWorthTile(props: {
  response: NetWorthResponse;
  onPress: () => void;
}) {
  const { response, onPress } = props;
  const change30d = response.change.change30d;
  // Explicit `false` only — `undefined` means the deployed function predates
  // the FX build and makes no claim either way.
  const fxUnconverted = response.fx_converted === false;
  const amountColor = '#F9FAFB';
  const changePositive = (change30d?.deltaMinor ?? 0) >= 0;
  const changeColor = changePositive ? '#6EE7B7' : '#FCA5A5';
  const changeAbs = change30d
    ? formatBalance(Math.abs(change30d.deltaMinor), response.currency)
    : '';

  return (
    <Pressable
      style={styles.netWorthTile}
      onPress={onPress}
      accessible
      accessibilityRole="button"
      accessibilityLabel={translateUiString('What you have, view full picture')}
    >
      <View style={styles.netWorthHeader}>
        <Text style={styles.netWorthTitle}>{translateUiString('What you have')}</Text>
        <ChevronRight color="#6B7280" size={18} strokeWidth={2} />
      </View>

      <Text style={[styles.netWorthAmount, { color: amountColor }]}>
        {fxUnconverted ? '≈ ' : ''}
        {formatBalance(response.netWorthMinor, response.currency)}
      </Text>
      <Text style={styles.netWorthSubtitle}>
        {formatBalance(response.liquidMinor, response.currency)} {translateUiString('in accounts')}
        {'  ·  '}
        {formatBalance(response.debtMinor, response.currency)} {translateUiString('on cards')}
      </Text>

      {fxUnconverted ? (
        <Text style={styles.netWorthFxWarn}>{translateUiString('Approximate — rates unavailable')}</Text>
      ) : null}

      {change30d ? (
        <Text style={[styles.netWorthChange, { color: changeColor }]}>
          {changeAbs} {changePositive
            ? translateUiString('more than last month')
            : translateUiString('less than last month')}
        </Text>
      ) : (
        <Text style={styles.netWorthHistoryText}>{translateUiString('History starts today')}</Text>
      )}
    </Pressable>
  );
}

function CashflowTile(props: {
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
}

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
    borderRadius: 14,
    padding: 18,
    marginBottom: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#374151',
  },
  netWorthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  netWorthTitle: {
    fontSize: 13,
    fontWeight: '500',
    color: '#9CA3AF',
    letterSpacing: 0.1,
    fontFamily: 'Inter_500Medium',
  },
  netWorthAmount: {
    fontSize: 34,
    fontWeight: '600',
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: -0.8,
    marginBottom: 6,
  },
  netWorthSubtitle: {
    color: '#9CA3AF',
    fontSize: 13,
    lineHeight: 18,
    fontFamily: 'Inter_400Regular',
    marginBottom: 12,
  },
  netWorthFxWarn: {
    color: '#F59E0B',
    fontSize: 12,
    fontFamily: 'Inter_400Regular',
    marginTop: -6,
    marginBottom: 10,
  },
  netWorthChange: {
    fontSize: 13,
    fontWeight: '500',
    fontFamily: 'Inter_500Medium',
  },
  netWorthHistoryText: {
    color: '#6B7280',
    fontSize: 13,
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
  // Edit-mode card for the PINNED Family slot — mirrors DashboardEditRow's
  // dashed wrap + header-bar badge, minus the grip (nothing to drag).
  pinnedEditWrap: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#374151',
    borderRadius: 16,
    paddingHorizontal: 6,
    paddingBottom: 6,
    marginHorizontal: 16,
    marginBottom: 12,
    backgroundColor: '#111827',
  },
  pinnedEditHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 34,
    marginBottom: 4,
    paddingStart: 8,
  },
  pinnedEditLabel: {
    fontSize: 11,
    color: '#6B7280',
    fontFamily: 'Inter_600SemiBold',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  pinnedEditBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#1F2937',
    borderWidth: 1,
    borderColor: '#374151',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinnedEditGhostBody: {
    opacity: 0.35,
  },
  heroSubtext: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
  },
  heroLinkStrip: {
    marginTop: -4,
    marginBottom: 20,
  },
  heroLinkRow: {
    paddingHorizontal: 20,
    gap: 8,
  },
  heroLinkChip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.22)',
  },
  heroLinkChipPressed: {
    backgroundColor: '#1F2937',
  },
  heroLinkChipText: {
    color: '#E5E7EB',
    fontSize: 13,
    fontFamily: 'Inter_600SemiBold',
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
  // ── Top goal card ──
  // Same anatomy and metrics as components/GoalProgressCard (emoji tile, 8px
  // bar, mono amounts, 44pt `+`); only the shell above keeps the dashboard's
  // own surface so the card still matches its neighbours here.
  topGoalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  topGoalEmojiTile: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topGoalEmoji: {
    fontSize: 21,
    lineHeight: 26,
  },
  topGoalNameRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topGoalName: {
    flexShrink: 1,
    fontSize: 16.5,
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
  },
  topGoalFlame: {
    fontSize: 12,
    lineHeight: 16,
  },
  topGoalStar: {
    width: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topGoalPercent: {
    fontSize: 20,
    lineHeight: 22,
    color: '#34D399',
    fontFamily: 'Inter_800ExtraBold',
    fontVariant: ['tabular-nums'],
  },
  topGoalBarTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(148,163,184,0.12)',
    overflow: 'hidden',
    marginTop: 14,
    marginBottom: 12,
  },
  topGoalBarFill: {
    height: '100%',
    backgroundColor: '#10B981',
    borderRadius: 999,
  },
  topGoalAmountsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  topGoalAmounts: {
    flexShrink: 1,
  },
  topGoalSaved: {
    fontSize: 15,
    color: '#D9E3F6',
    fontFamily: 'JetBrainsMono_700Bold',
  },
  topGoalTarget: {
    fontSize: 13,
    color: '#64748B',
    fontFamily: 'JetBrainsMono_500Medium',
  },
  topGoalAddBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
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

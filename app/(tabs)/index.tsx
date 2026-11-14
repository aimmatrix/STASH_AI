import { useUiLanguage } from '../../lib/i18n/useUiLanguage';
import { ShoppingListsCard } from '../../components/ShoppingListsCard';
import { requestBalanceCheckInOpen } from '../../lib/balanceCheckInEvents';
import { enableReminderFromPrompt, syncLoggingReminderOnHome } from '../../lib/loggingReminder';
import { isGoalPastDue } from '../../lib/goalDeadlines';
import type { RunwayState } from '../../lib/runway';
import { withDeadline } from '../../lib/withDeadline';
import AsyncStorage from '@react-native-async-storage/async-storage';
import BottomSheet, { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { useRouter, type Href } from 'expo-router';
import { pushSolonCall } from '@/lib/solonCallRoute';
import { AlertCircle, AlertTriangle, ChevronRight, Coins, CreditCard, FileText, Info, Lock, Pencil, Plus, ScanLine, SlidersHorizontal, Target, Timer, TrendingUp, Upload, Wallet, WifiOff, X } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Alert, AppState, DeviceEventEmitter, Dimensions, InteractionManager, Linking, Modal, Platform, RefreshControl, ScrollView, StyleSheet, type GestureResponderEvent, useWindowDimensions, View } from 'react-native';
// Reanimated drives the edit-mode widget layout/exit transitions per the idiom
// already used in app/solon-call.tsx.
import { useSharedValue } from 'react-native-reanimated';
import { Text } from '../../components/Text';
import { Pressable, Pressable as StashPressable } from '../../components/Pressable';
import { DashboardCustomizeModal } from '../../components/DashboardCustomizeModal';
import { HeroColorRow } from '../../components/HeroColorRow';
import { NudgeBanner } from '../../components/NudgeBanner';
import { StudentDiscountBanner } from '../../components/StudentDiscountBanner';
import { PromoBanner } from '../../components/PromoBanner';
import { AccessStatusBanner } from '../../components/access/AccessStatusBanner';
import { AccessFindingCard } from '../../components/access/AccessFindingCard';
import { useAccess } from '../../context/accessValue';
import { isAccessRecapOpen, isPilotPhase } from '../../lib/access/accessPolicy';
import { UpdateAvailableBanner } from '../../components/UpdateAvailableBanner';
import { AddCashModal } from '../../components/AddCashModal';
import { useDashboardLayout } from '../../hooks/useDashboardLayout';
import { useFeatureNudge } from '../../hooks/useFeatureNudge';
import { NUDGE_KEYS } from '../../lib/featureNudges';
import { arrangeHomeStack, AUTOMATIC_WIDGET_IDS, getWidgetMeta, HOME_STACK_LEAD } from '../../lib/dashboardWidgets';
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
import { BalanceHeader, type SafeToSpendPage } from '../../components/BalanceHeader';
import { accountPageHref } from '../../lib/accountPagerPages';
import { BankImportScreen } from '../../components/BankImportScreen';
import { CategoryBudgetProgress } from '../../components/CategoryBudgetProgress';
import { EditBudgetModal } from '../../components/EditBudgetModal';
import { MonthlyReviewCardNew } from '../../components/MonthlyReviewCardNew';
import { HabitChangeCard } from '../../components/HabitChangeCard';
import { RecalibrateCard } from '../../components/RecalibrateCard';
import { MoneyProfileTile } from '../../components/MoneyProfileTile';
import { BudgetRebalanceCard } from '../../components/BudgetRebalanceCard';
import type { RebalanceCheckState } from '../../lib/rebalanceProposal';
import { SolonFlagsCard } from '../../components/SolonFlagsCard';
import type { SolonTapPayload } from '../../components/SolonFlagsCard';
import { SolonMethodSheet } from '../../components/SolonMethodSheet';
import {
  getSolonContactPreference,
  setSolonContactPreference,
  type SolonContactMethod,
} from '../../lib/solonContactPreference';
import { canonicalizeBudgetCategory } from '../../lib/budgetCategories';
import { monthlyFromWeekly } from '../../lib/budgetPeriod';
import { AtlasCheckinCard } from '../../components/AtlasCheckinCard';
import { FriendsHomeCard, FriendsHomeSection } from '../../components/dashboard/FriendsHomeSection';
import { SubscriptionCarousel } from '../../components/SubscriptionCarousel';
import { SubscriptionConfirmModal } from '../../components/SubscriptionConfirmModal';
import { ProPaywallModal } from '../../components/ProPaywallModal';
import { SubscriptionBilledModal } from '../../components/SubscriptionBilledModal';
import { SubscriptionToast } from '../../components/SubscriptionToast';
import { dashboardTutorialSeenKey } from '../../lib/dashboardFirstVisit';
import { guardWebAuditOpen, runDashboardHandoff } from '../../lib/dashboardHandoff';
import { consumePendingWebAudit } from '../../lib/webAudit';
import { openWebAuditInMoneyScan } from '../../lib/webAuditNavigation';
import { PENDING_SPLIT_INVITE_KEY } from '../join-split/[code]';
import GetMoneyCard from '../../components/GetMoneyCard';
import IncomeModeCatchUpCard from '../../components/IncomeModeCatchUpCard';
import RunwayWidget from '../../components/RunwayWidget';
import HomeWidgetNudge, { HomeWidgetHowToSheet } from '../../components/HomeWidgetNudge';
import { isFeatureInNav } from '../../lib/featureGates';
import { FirstWinsCard } from '../../components/FirstWinsCard';
import { PmfSurveyModal, type PmfSurveyResult } from '../../components/PmfSurveyModal';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from '../../lib/i18n/translationStore';
import { useTranslation } from '../../context/LanguageContext';
import { useIncomeMode } from '../../hooks/useIncomeMode';
import { effectiveIncomeMode } from '../../lib/incomeMode';
import { FeatureTourModal, type FeatureTourCloseReason, type TourSlide } from '../../components/FeatureTourModal';
import { BankNameSheet } from '../../components/BankNameSheet';
import { SafeToSpendWhySheet } from '../../components/SafeToSpendWhySheet';
import { BillsSheet } from '../../components/BillsSheet';
import { KeptAsideSheet } from '../../components/KeptAsideSheet';
import { MoneyDateSheet } from '../../components/moneyStretch/MoneyDateSheet';
import { MakeItLastSheet } from '../../components/moneyStretch/MakeItLastSheet';
import { MoneyStretchRow } from '../../components/moneyStretch/MoneyStretchRow';
import { useMoneyStretchOffer } from '../../hooks/useMoneyStretchOffer';
import { offerStillLoading } from '../../lib/moneyStretch/evaluate';
import { saveKeptAside } from '../../lib/keptAsideSave';
import { planPagerPages, resolveHeroFigure, runwayZeroState } from '../../lib/heroFigure';
import { resolveGoalHoldTotal } from '../../lib/heroGoalHold';
import { planWeekFigure, weeklyAiFigures } from '../../lib/weeklySafeToSpend';
import { setWidgetHeroOverride, widgetHeroOverrideFor } from '../../lib/widgetSnapshot';
import { buildWhatsStashDoesDeck, buildWhatsStashDoesSlides } from '../../lib/whatsStashDoesSlides';
import { CreditCardDashboardCard } from '../../components/CreditCardDashboardCard';
import HomeSkeleton from '../../components/skeletons/HomeSkeleton';
import { Skeleton } from '../../components/Skeleton';
import { SettleCover } from '../../components/SettleCover';
import { DebtBottomSheet } from '../../components/DebtBottomSheet';
import { DebtSummaryCard } from '../../components/DebtSummaryCard';
import { subscribeToDebtChanges } from '../../lib/debtEvents';
import { DebtPaidCelebration } from '../../components/DebtPaidCelebration';
import { SplitBillCard } from '../../components/SplitBillCard';
import { SolonImpulseModal } from '../../components/SolonImpulseModal';
import { requestQuickExpenseOpen } from '../../lib/quickExpenseEvents';
import { setQuickExpensePrefill } from '../../lib/quickExpensePrefill';
import { heroPlanLine, type HeroPlanLine } from '../../lib/heroPlanLine';
import { requestPlanDaySheet } from '../../lib/planDaySheetEvents';
import { requestComebackSheet } from '../../lib/comebackSheetEvents';
import { markDone as markSpendPlanDone } from '../../lib/spendPlanStore';
import { DASHBOARD_INVALIDATE_EVENT } from '../../lib/offlineEvents';
import type { LogSheetEntry } from '../../lib/analytics';
import { safeEmit } from '../../lib/analyticsPolicy';
import type { EntryPoint } from '../../lib/analyticsCatalogue';
import { noteExpenseEntryPoint } from '../../lib/expenseJourney';
import { RoastMeModal } from '../../components/RoastMeModal';
import { CoachStylePrompt } from '../../components/CoachStylePrompt';
import { ScanGiftPopup } from '../../components/ScanGiftPopup';
import { SoftUpdatePrompt } from '../../components/SoftUpdatePrompt';
import { TermsUpdatedNotice } from '../../components/TermsUpdatedNotice';
import { useScanAccess } from '../../hooks/useScanAccess';
import {
  ackScanAnnouncement,
  loadScanAnnouncementAck,
  recordScanAnnouncementShown,
  scanAnnouncementFor,
  syncPendingScanAnnouncement,
  type ScanAnnouncement,
} from '../../lib/scanGiftPopup';
import { getSoftUpdatePrompt, markSoftUpdatePrompted, type SoftUpdatePrompt as SoftUpdateTarget } from '../../lib/softUpdatePrompt';
import { getTermsNoticeDue, markTermsNoticeSeen } from '../../lib/termsNotice';
import { LEGAL_URLS } from '../../constants/Legal';
import { PlanHomeSection } from '../../components/plan/PlanHomeSection';
import { PlanHomeRow, PlanHomeDateSheet } from '../../components/plan/PlanHomeRow';
import { usePlanWeek } from '../../hooks/usePlanWeek';
import { useAcquisitionSource } from '../../hooks/useAcquisitionSource';
import { firstUseHeldForPilot, useFirstUse } from '../../hooks/useFirstUse';
import { ARRIVAL_DELAY_MS, SAVED_NOTICE_ARRIVAL_DELAY_MS, useHomeAccessArrival } from '../../hooks/useHomeAccessArrival';
import { notifPrePromptMayQueue, notifPrePromptMayShow, scanGiftMayEvaluate } from '../../lib/access/homePromptHolds';
import { FirstMoneyActionCard } from '../../components/plan/FirstMoneyActionCard';
import { ScanFirstCard } from '../../components/plan/ScanFirstCard';
import { useScanFirstDismissed } from '../../hooks/useScanFirstDismissed';
import { hasSpending, inScanFirstCohort, scanFirstEligibility } from '../../lib/scanFirstHome';
import { HomeAddExpenseFab } from '../../components/plan/HomeAddExpenseFab';
import { ExistingAccountLine } from '../../components/plan/ExistingAccountLine';
import { useHeroPulse } from '../../components/plan/HeroPulse';
import { ReminderChoiceSheet } from '../../components/plan/ReminderChoiceSheet';
import { countLoggedSince, MORNING_REMINDER } from '../../lib/plan/firstUse';
import { doneCardEligibility, firstUseCardRenders } from '../../lib/plan/firstUseCard';
import { declineFirstUseReminder, reminderAnswerForOutcome, setFirstUseReminder } from '../../lib/plan/firstUseReminder';
import { readPlanHome } from '../../lib/plan/planHome';
import { coachStylePromptSeenKey, type CoachIntensityChoice } from '../../lib/coachIntensity';
import { loadCoachIntensity, useCoachIntensity } from '../../hooks/useCoachIntensity';
import { WeeklyRecapModal } from '../../components/WeeklyRecapModal';
import { NotificationPrePrompt, formatReminderTime } from '../../components/NotificationPrePrompt';
import { readNotificationAsk, RemindersOffBanner } from '../../components/dashboard/RemindersOffBanner';
import { getPrepromptState, isPrepromptDue, recordPrepromptShown } from '../../lib/notificationPrePromptState';
import { canDeliver, getNotificationPermissionState, syncNotificationStateToProfile } from '../../lib/notificationPermission';
import { useInFirstDays } from '../../hooks/useInFirstDays';
import { useInQuietDays } from '../../hooks/useInQuietDays';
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
import { useDashboardData, isDashboardFresh } from '../../hooks/useDashboardData';
import { useGoals } from '../../hooks/useGoals';
import { useStashBotHomeWidget } from '../../hooks/useStashBotHomeWidget';
import { AddSavingsBottomSheet, AddSavingsBottomSheetRef } from '../../components/AddSavingsBottomSheet';
import { compareGoalsForDisplay } from '../../lib/goalPriority';
import { useUserRegion } from '../../hooks/useUserRegion';
import { BillingResult, processSubscriptionBilling } from '../../lib/subscriptionBilling';
import { DetectedSubscription, detectRecurringPayments } from '../../lib/subscriptionDetector';
import {
  cancelDailyCheckInReminder,
  cancelReviewQueueReminder,
  registerPushToken,
  requestPermissionsInteractively,
  rescheduleSavedIncomeNotification,
  scheduleDailyCheckInReminder,
} from '../../lib/notificationService';
import { scheduleAllSubscriptionReminders } from '../../lib/subscriptionNotifications';
import { scheduleAllObligationReminders } from '../../lib/obligationNotifications';
import { getSubscriptionStatus, ensureStashProSync, canUseSolonCall, readLastKnownPro } from '../../lib/subscription';
import { shouldShowPmfSurvey, recordPmfResponse, dismissPmfSurvey } from '../../lib/pmfSurvey';
import { clearSampleSubscriptionsIfReal } from '../../lib/onboardingSeed';
import { useNetwork } from '../../context/NetworkContext';
import { useProStatus } from '../../context/ProStatusContext';
import { supabase } from '../../lib/supabase';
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
import { isBillsLineShownFor, isCatchUpPilotEnabled } from '../../lib/featureFlags';
import { isSolonFreeCallEligible } from '../../lib/solonFreeCall';
import { currentAppVersion, isWhatsNewDue, markWhatsNewSeen } from '../../lib/whatsNew';
import { buildWeeklyStsIntroSlides, hasSeenWeeklyStsIntro, isWeeklyStsIntroAudience, markWeeklyStsIntroSeen } from '../../lib/weeklyStsIntro';
import { formatBalance } from '../../lib/banking/trueLayer';
import { syncAllBankProviders } from '../../lib/banking/enableBanking';
import { clearImportHistoryOpenRequest, requestImportHistoryOpen, subscribeToImportHistoryRequests, consumeBudgetModalOpenRequest, subscribeBudgetModalOpen } from '../../lib/dashboardEvents';
import { getCachedTile, setCachedTile } from '../../lib/tileCache';
import { peekRunwaySetupSeed, readRunwaySetupSeed, runwaySetupSeedToStore, showSeededRunwaySetup, writeRunwaySetupSeed } from '../../lib/homeSlotSeed';
import { isFocusedHomeEnabled } from '../../lib/homeFocused';
import { HOME_WIDE_MIN_WIDTH, useWideLayout } from '../../hooks/useWideLayout';
import { NEXT_STEP_PRIORITY, catchUpNoticeAllowed, catchUpRowAllowed, isQuietDayCandidate, pickNextStep, type NextStepId } from '../../lib/homeNextStep';
import { CatchUpHomeRow } from '../../components/catchUp/CatchUpHomeRow';
import { CatchUpReminderChangeNotice } from '../../components/reminders/CatchUpReminderChangeNotice';
import { CatchUpFreshnessLine } from '../../components/catchUp/CatchUpFreshnessLine';
import { CatchUpSheet } from '../../components/catchUp/CatchUpSheet';
import { openCatchUpSession } from '../../lib/catchUpSession';
import { setKnownSpendDates } from '../../lib/catchUpKnownSpend';
import { spendDayKeys } from '../../lib/catchUpFreshness';
import { useCatchUpDeepLink } from '../../hooks/useCatchUpDeepLink';
import { useStoredReminderSchedule } from '../../hooks/useStoredReminderSchedule';
import { calendarDaysBetween } from '../../utils/calendarDays';
import { formatDayMonth } from '../../lib/plan/planMath';
import { WidgetBotArtist } from '../../components/stashBot/WidgetBotArtist';
import { StashBotAsleepCard } from '../../components/stashBot/StashBotAsleepCard';
import { useScrollViewport } from '../../hooks/useInViewport';
import { CHROME_FONT_SCALE, FontScaleCap } from '../../components/fontScaleCap';

/** System text scale above which Home's Activity card stacks each name over its amount. */
const ACTIVITY_STACK_ABOVE = 1.15;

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

/** Automatic cards that Focused Home draws through the next-step slot instead. */
const FOCUSED_SLOT_WIDGET_IDS: DashboardWidgetId[] = ['incomeModeCatchUp', 'recalibrate', 'habitChange'];

/** Focused Home next-step slot: where the runway setup card's "No thanks" is remembered. */
const RUNWAY_SETUP_DISMISSED_PREFIX = '@stashai:home_runway_setup_dismissed:v1:';

/**
 * One next-step candidate. Every candidate stays mounted so it can run its own
 * eligibility (several cards decide that from async data and render nothing
 * when they have nothing to say). `onContent` reports whether it drew anything;
 * only the slot's winner is visible, the others are collapsed to zero height
 * and hidden from VoiceOver and touch.
 */
function SlotItem({ id, winner, onContent, children }: {
  id: NextStepId;
  winner: NextStepId | null;
  onContent: (id: NextStepId, hasContent: boolean) => void;
  children: React.ReactNode;
}) {
  const active = winner === id;
  const hadContent = useRef(false);
  const emptyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (emptyTimer.current) clearTimeout(emptyTimer.current); }, []);
  // Content shows at once. "Nothing to show" waits a moment, because several
  // cards render null until an async read lands; and a card that had content and
  // loses it (X, answered) reports straight away.
  const handleLayout = (height: number) => {
    if (emptyTimer.current) { clearTimeout(emptyTimer.current); emptyTimer.current = null; }
    if (height > 0) {
      hadContent.current = true;
      onContent(id, true);
    } else if (hadContent.current) {
      onContent(id, false);
    } else {
      emptyTimer.current = setTimeout(() => { emptyTimer.current = null; onContent(id, false); }, 700);
    }
  };
  return (
    <View
      style={active ? undefined : styles.slotCollapsed}
      pointerEvents={active ? 'auto' : 'none'}
      accessibilityElementsHidden={!active}
      importantForAccessibility={active ? 'auto' : 'no-hide-descendants'}
    >
      <View collapsable={false} onLayout={(e) => handleLayout(e.nativeEvent.layout.height)}>
        {children}
      </View>
    </View>
  );
}

export default function DashboardScreen() {
    const memoLanguage = useUiLanguage();
  // Large text: the half-width Activity card stacks each name over its amount, so the name
  // gets the card's full width and wraps between words instead of "Balan / ce c…".
  const stackActivityRows = useWindowDimensions().fontScale > ACTIVITY_STACK_ABOVE;
  const { data, loading, refreshing, error: dashboardError, refetch, refetchIfStale, updateBudget, lastFetchedAtRef, subscribeTransactionChanges, previewKeptAside } = useDashboardData();
  const { goals, refetch: refetchGoals, addSavings } = useGoals();
  // The Stash Bot Home Screen widget (iOS, Pro only, like the bot): written on each return here.
  useStashBotHomeWidget({ budgets: data?.categoryBudgets, goals });
  const { activities, categorySpending, loading: feedLoading, error: feedError, refetch: refetchFeed } = useActivityFeed();
  const { currencyCode, currencySymbol, conversionVersion } = useCurrency();
  const { t } = useTranslation();
  const { incomeMode } = useIncomeMode();
  const { isUk } = useUserRegion();
  const reviewCurrencyCode = getReviewCurrencyCode(currencyCode, isUk);
  const reviewCurrencySymbol = SUPPORTED_CURRENCIES[reviewCurrencyCode]?.symbol ?? currencySymbol;
  const { isOnline } = useNetwork();
  const debtSheetRef = useRef<BottomSheet>(null);
  const [runwaySnapshot, setRunwaySnapshot] = useState<{ userId: string; state: RunwayState | null; error: string | null; loading: boolean } | null>(null);
  const [solonImpulseVisible, setSolonImpulseVisible] = useState(false);
  const aiWhisperRef = useRef<AIWhisperRef>(null);
  const router = useRouter();

  // A user id is recorded only after persisted storage confirms this account's
  // first dashboard visit has been stamped (see the effect below). Until then
  // secondary prompts treat the first run as blocking so they cannot race it.
  const [firstRunReadyUserId, setFirstRunReadyUserId] = useState<string | null>(null);
  // The widget nudge CARD renders inside the ScrollView, where it belongs in
  // the feed; its how-to sheet is an overlay and must sit at the screen root,
  // so the open state lives here rather than inside the card.
  const [widgetHowToOpen, setWidgetHowToOpen] = useState(false);
  // Where the hero ends: the cover over what's still settling below it starts here.
  const [heroBottom, setHeroBottom] = useState<number | null>(null);
  const [weeklyRecapVisible, setWeeklyRecapVisible] = useState(false);
  const recapVisibleRef = useRef(false);
  // "Roast Me" — one-time invite to the roast (components/RoastMeModal). The ref
  // mirrors the state so getCurrentDashboardModalState() reads the live value
  // inside setTimeout callbacks, same as the recap/tour flags above.
  const [roastPromptVisible, setRoastPromptVisible] = useState(false);
  const roastPromptVisibleRef = useRef(false);
  // One-time "How should Solon talk to you?" card (components/CoachStylePrompt),
  // asked once of everyone (seen-key v2, 2026-09-29). Ref mirrors state for the
  // same setTimeout reason as the roast flag. The style itself and its
  // "saving" flag live in the shared store (hooks/useCoachIntensity).
  const [coachPromptVisible, setCoachPromptVisible] = useState(false);
  const coachPromptVisibleRef = useRef(false);
  // One-time "name your bank" sheet (components/BankNameSheet.tsx). The ref
  // mirrors the state so getCurrentDashboardModalState() reads the live value
  // inside setTimeout callbacks, same as the recap/tour/roast flags.
  const [bankNameSheetVisible, setBankNameSheetVisible] = useState(false);
  const bankNamePromptVisibleRef = useRef(false);
  // One-time "3 free scans" announcement (components/ScanGiftPopup). The ref
  // mirrors the state for the same setTimeout reason as the flags above.
  const [scanGiftVisible, setScanGiftVisible] = useState(false);
  const scanGiftVisibleRef = useRef(false);
  const [scanGiftContent, setScanGiftContent] = useState<ScanAnnouncement>({ variant: 'unlocked', remaining: 3, cap: 3 });
  const scanGiftContentRef = useRef<ScanAnnouncement | null>(null);
  const scanGiftActedRef = useRef(false);
  // Once-per-release "a new version is ready" prompt (components/SoftUpdatePrompt).
  // The ref mirrors the state for the same setTimeout reason as the flags above.
  const [softUpdateVisible, setSoftUpdateVisible] = useState(false);
  const softUpdateVisibleRef = useRef(false);
  // One-time "We've updated our Terms" notice (components/TermsUpdatedNotice).
  // The ref mirrors the state for the same setTimeout reason as the flags above.
  const [termsNoticeVisible, setTermsNoticeVisible] = useState(false);
  const termsNoticeVisibleRef = useRef(false);
  const scanAccess = useScanAccess();
  const [notifPromptVisible, setNotifPromptVisible] = useState(false);
  // Mirrors "the Make it last sheet is open" (set after useMoneyStretchOffer below) so the sequencing helpers see it.
  const [moneyStretchSheetVisible, setMoneyStretchSheetVisible] = useState(false);
  const moneyStretchSheetVisibleRef = useRef(false);
  // Eligible-and-waiting: see `notifPromptPending` in dashboardModalSequence.ts.
  const [notifPromptPending, setNotifPromptPending] = useState(false);
  // The account whose notification ask was queued this mount (see the
  // eligibility effect), so a re-run can never queue it a second time.
  const notifAskQueuedForRef = useRef<string | null>(null);
  // Feature tour (welcome / what's-new) — once per tour version (lib/featureTour.ts).
  const [tourMode, setTourMode] = useState<FeatureTourMode | null>(null);
  const [tourSlides, setTourSlides] = useState<TourSlide[] | null>(null);
  const tourVisibleRef = useRef(false);
  // "What's New" — per-release carousel, re-fires on every app version bump
  // (lib/whatsNew.ts). Distinct from the one-time tour above; only one of the
  // two ever shows on a given mount.
  const [whatsNewSlides, setWhatsNewSlides] = useState<TourSlide[] | null>(null);
  const whatsNewVisibleRef = useRef(false);
  // Which deck that slot is showing: the per-release one, or the one-time
  // "Goodbye daily, hello weekly" deck (lib/weeklyStsIntro.ts). They share the
  // slot so every other prompt waits for either in the same way.
  const whatsNewKindRef = useRef<'release' | 'weekly_intro'>('release');
  const [paywallVisible, setPaywallVisible] = useState(false);
  // Solon flag tap → "Call or text?" chooser. Non-null = sheet open for that
  // flagged item; only set when no contact preference is stored
  // (lib/solonContactPreference.ts). Mounted conditionally so each open gets a
  // fresh "Always use my choice" toggle.
  const [solonMethodPayload, setSolonMethodPayload] = useState<SolonTapPayload | null>(null);
  // Sean-Ellis PMF survey — shown once to the activated cohort. The ref mirrors
  // tourVisibleRef/whatsNewVisibleRef so the survey never stacks on another modal.
  const [pmfVisible, setPmfVisible] = useState(false);
  const pmfVisibleRef = useRef(false);
  const { user, hasCompletedOnboarding } = useAuth();
  // The plan reloads when the dashboard data OR the income mode changes: a student
  // who later adds a salary flips income_mode off 'irregular' without `data` moving.
  // Memoised, because the hook treats the token as an effect dependency.
  const planRefreshToken = useMemo(() => ({ data, incomeMode }), [data, incomeMode]);
  const plan = usePlanWeek(user?.id, planRefreshToken);
  const [planDateOpen, setPlanDateOpen] = useState(false);
  const planDateOpenRef = useRef(false);
  useEffect(() => { planDateOpenRef.current = false; setPlanDateOpen(false); }, [user?.id]);
  const { level: coachLevel, saving: coachSaving, setLevel: setCoachLevel } = useCoachIntensity(user?.id);
  // Quiet first days (D5): accounts under 72h get no tours, roast, coach-style,
  // auto weekly recap, bank-name sheet, shake prompt or dashboard
  // hints, and the notification ask waits for their first logged spend. Each
  // guard below sits BEFORE its latch or seen-stamp, so the prompt is deferred
  // to day 3, not burned. The one thing a new account is asked to do is log
  // today's spending. __tests__/homeFirstDaysGuards.test.ts pins every guard.
  const inFirstDays = useInFirstDays();
  // Every auto-presented prompt waits longer than the 72h: until the account
  // has opened the app on 5 days (retention plan D3, hooks/useInQuietDays).
  // inFirstDays stays for what only a brand-new account gets (the silent
  // first-visit stamps, the default reminder, the reminders-off banner).
  const inQuietDays = useInQuietDays();
  // Expenses are stored negative (the same test the daily check-in uses below).
  // A first-days account has only a handful of rows, so the latest three are
  // enough to tell whether it has logged any spending yet.
  const hasLoggedSpending = (data?.recentTransactions ?? []).some((tx) => tx.amount < 0);
  const notifAskWaitsForFirstLog = inFirstDays && !hasLoggedSpending;
  // vNext first-use task (hooks/useFirstUse.ts): eligible only for a plan the vNext
  // onboarding saved; every other account sees Home exactly as before.
  const planSavedAt = plan.savedAt ?? '';
  const loggedSincePlan = useMemo(
    () => (planSavedAt ? countLoggedSince(data?.recentTransactions ?? [], planSavedAt) : 0),
    [data?.recentTransactions, planSavedAt],
  );
  // Seven-day access pilot (context/AccessContext.tsx). Read through a ref in
  // the prompt effects below so they do not re-run on every clock tick.
  const access = useAccess();
  // The free-Pro start comes first: while the account is eligible or has not started
  // (armed, pending or failed) the first-use card is held, so the start banner is the
  // one primary action and the card never tells a pilot member they are out of scans.
  const firstUsePilotHold = firstUseHeldForPilot(access);
  const firstUse = useFirstUse({
    userId: user?.id,
    plan,
    isOnline,
    scan: { loading: scanAccess.loading, canScan: scanAccess.canScan, pilotMember: scanAccess.pilotMember },
    pilotHold: firstUsePilotHold,
    loggedSince: loggedSincePlan,
  });
  // "How did you hear about Stash?": one skippable row on the done card, once per account (lib/plan/firstUseSource.ts).
  const acquisition = useAcquisitionSource(user?.id, firstUse.mode === 'done');
  // The done card only asks: with nothing left to ask it is not drawn, and it does not hold the next-step slot.
  const firstUseEligible = doneCardEligibility(firstUse.eligible, firstUse, acquisition.pending);
  const firstUseActive = firstUseEligible === true;
  // Scan-first card (lib/scanFirstHome.ts): a new account with no spending that the first-use card no longer reaches.
  const scanFirstDismissal = useScanFirstDismissed(user?.id);
  /** Auto-presented asks also wait while it is still 'unknown' (the plan loading): they must not slip in first. */
  const firstUseMayShow = firstUseEligible !== false;
  const [firstUseReminderOpen, setFirstUseReminderOpen] = useState(false);
  const [firstUseReminderBusy, setFirstUseReminderBusy] = useState(false);
  const [firstUseReminderTime, setFirstUseReminderTime] = useState<string | null>(null);
  // Catch-up pilot: the sheet opens on the stored cadence/day/time, so changing a weekly reminder's time keeps it weekly.
  const storedReminder = useStoredReminderSchedule(user?.id, firstUseReminderOpen);
  /** Schedule the daily reminder at `time` (the sheet's pick, or the morning card's visible time). Permission is asked only now, after the tap. */
  const commitFirstUseReminder = useCallback((time: { hour: number; minute: number }) => {
    if (!user?.id || firstUseReminderBusy) return;
    const userId = user.id;
    setFirstUseReminderBusy(true);
    void setFirstUseReminder(userId, time)
      .then(({ outcome }) => {
        if (outcome === 'set') setFirstUseReminderTime(formatReminderTime(time.hour, time.minute));
        // A scheduling failure with permission granted keeps the question open. An Off pick (catch-up pilot) is stored as
        // Off; only a refused permission is a denial.
        const answer = reminderAnswerForOutcome(outcome);
        if (answer) firstUse.answerReminder(answer);
      })
      .catch(() => { /* the question stays open */ })
      .finally(() => { setFirstUseReminderBusy(false); setFirstUseReminderOpen(false); });
  }, [user?.id, firstUseReminderBusy, firstUse]);
  // incomeMode only changes the DEFAULT layout — non-salary users lead with the
  // runway + top-goal widgets, and mode `none` also hides income-centric ones.
  // A customised layout is untouched; it gets the one-time offer below instead.
  const dashboardLayout = useDashboardLayout(user?.id ?? null, incomeMode);

  // Automatic prompts have their own contextual slot; Edit only orders widgets.
  const displayOrder = dashboardLayout.visibleOrder;
  // Pro state for edit-mode ghost widgets: a hidden Pro-gated widget shows a
  // lock badge (→ paywall) instead of a "+" add badge for free users, mirroring
  // DashboardCustomizeModal's gating.
  const { viewerIsPro, proStatusLoading, openPaywall } = useProStatus();
  const accessRef = useRef(access);
  accessRef.current = access;
  const firstRunHeroBlocking = !user?.id || firstRunReadyUserId !== user.id;

  /** The top-goal card's `+` — same sheet the goals list opens. */
  const addSavingsRef = useRef<AddSavingsBottomSheetRef>(null);
  const [activityModalVisible, setActivityModalVisible] = useState(false);
  const [budgetModalVisible, setBudgetModalVisible] = useState(false);
  // The Weekly Budgets chip the editor was opened from (null = whole budget).
  const [budgetFocusCategory, setBudgetFocusCategory] = useState<string | null>(null);
  // Phase 3: when set, EditBudgetModal opens seeded with this proposed rebalance
  // for the user to review + approve (cleared on close → normal edit otherwise).
  const [budgetProposal, setBudgetProposal] = useState<{ limits: Record<string, number>; rationale: string; check?: RebalanceCheckState } | null>(null);
  // Non-null only when the recalibration offer should show: >= RECALIBRATE_THRESHOLD
  // consecutive over-days and not snoozed (set by the over-day observation effect).
  const [overDaysState, setOverDaysState] = useState<OverDaysState | null>(null);
  // True while EditBudgetModal was opened FROM the RecalibrateCard — a save in
  // that flow resets the over-day chain (the plan changed; the slate is clean).
  const recalibrateOpenedBudget = useRef(false);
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
    const snapshot = arrangeHomeStack(orderRef.current);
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

  // Resolve the persisted first-run flag. There is no welcome screen any more
  // (the one thing a new account is asked to do is log today's spending), so a
  // first visit is stamped straight away. A NEW account also gets the legacy
  // welcome tour marked seen, so it doesn't land on day 3 either; an older
  // account on a new device keeps whatever tour state it had. The tour write
  // is fire-and-forget: it is a network upsert with no timeout, and the
  // blocker (every secondary prompt waits on it) must only wait for storage.
  useEffect(() => {
    if (!user?.id) return;
    const userId = user.id;
    let cancelled = false;
    (async () => {
      const key = dashboardTutorialSeenKey(userId);
      const seen = await AsyncStorage.getItem(key).catch(() => null);
      if (seen !== '1') {
        await AsyncStorage.setItem(key, '1').catch(() => {});
        try { Analytics.firstHomeVisit({ new_account: inFirstDays }); } catch { /* best-effort */ }
        if (inFirstDays) void markTourSeen(userId, 'acted').catch(() => {});
      }
      if (!cancelled) setFirstRunReadyUserId(userId);
    })();
    return () => { cancelled = true; };
    // inFirstDays is answered in the same render as the user (useInFirstDays),
    // so keying on the id alone never reads a stale value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  // Open what was handed to this account while it was signed out, ONE thing at a
  // time (lib/dashboardHandoff.ts): a split invite (stashed by
  // app/_layout.tsx), then a website money check (stashai.co.uk: the
  // link was tapped signed out, the code was typed at sign-up, or a login/
  // onboarding has just finished). Three effects racing used to push Money Scan
  // over a join screen after the invite key was already erased. Now an invite
  // key is never removed here: it stays until its own join screen has handled
  // it, and each invite is offered once per session, so backing out of one (or
  // declining it) lets the next destination open the next time Home is focused.
  // Gated on an ONBOARDED real account, because this screen can mount for a
  // moment before the auth guard sends a half-onboarded user back to onboarding,
  // and nothing may open over onboarding. After onboarding completes, its
  // replace('/(tabs)') mounts this screen, so this is also "the moment
  // onboarding is done". With nothing pending it reads three storage keys and
  // stops; a claim already running (the /web-audit/<code> route) wins, and a
  // code already handed to Money Scan this session is not handed over again (the
  // pending code stays until Money Scan has loaded it), so nothing opens twice
  // or loops when this runs again. Losing focus cancels the run: nothing starts
  // after it. A claim is judged where it LANDS, not where it started: it opens
  // Money Scan only if Home is focused right now for that same account
  // (handoffLiveAccountRef), so a claim begun before a quick blur and refocus
  // still opens, and one that lands while Home is blurred throws instead, which
  // keeps the pending code for the next focus. Keyed on the id and the flag,
  // never the user object.
  const realUserId = user && user.is_anonymous !== true ? user.id : null;
  const handoffLiveAccountRef = useRef<string | null>(null);
  useFocusEffect(useCallback(() => {
    if (!realUserId || hasCompletedOnboarding !== true) return;
    let cancelled = false;
    handoffLiveAccountRef.current = realUserId;
    void runDashboardHandoff({
      userId: realUserId,
      keys: { split: PENDING_SPLIT_INVITE_KEY },
      open: {
        split: (code) => router.push(`/join-split/${code}` as Href),
        webAudit: () => consumePendingWebAudit({
          open: guardWebAuditOpen(
            () => handoffLiveAccountRef.current === realUserId,
            (audit) => openWebAuditInMoneyScan(audit, 'push'),
          ),
        }).then((outcome) => {
          // A mistyped or expired code was the student's own input: say so once.
          if (outcome.kind === 'not_found') {
            Alert.alert(
              translateUiString("We couldn't find that money check"),
              translateUiString('It may have expired (they last 7 days), or the link was cut short. Run it again at stashai.co.uk.'),
            );
          }
          // The outcome goes back to the handoff, which backs off a failed claim.
          return outcome;
        }),
      },
      isCancelled: () => cancelled,
    }).catch(() => { /* a missed handoff is retried the next time Home is focused */ });
    return () => {
      cancelled = true;
      handoffLiveAccountRef.current = null;
    };
  }, [realUserId, hasCompletedOnboarding, router]));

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
    roastPromptVisible,
    coachPromptVisible,
    notifPromptPending,
    planDateSheetVisible: planDateOpen,
    scanGiftVisible,
    softUpdateVisible,
    termsNoticeVisible,
    moneyStretchSheetVisible,
  }), [
    planDateOpen,
    paywallVisible,
    notifPromptVisible,
    notifPromptPending,
    subToastVisible,
    subModalVisible,
    billedModalVisible,
    firstRunHeroBlocking,
    tourMode,
    whatsNewSlides,
    weeklyRecapVisible,
    pmfVisible,
    roastPromptVisible,
    coachPromptVisible,
    scanGiftVisible,
    softUpdateVisible,
    termsNoticeVisible,
    moneyStretchSheetVisible,
  ]);

  const getCurrentDashboardModalState = useCallback(
    (): DashboardModalBlockingState => ({
      ...dashboardModalState,
      planDateSheetVisible: planDateOpenRef.current,
      tourVisible: tourVisibleRef.current,
      whatsNewVisible: whatsNewVisibleRef.current,
      recapVisible: recapVisibleRef.current,
      pmfVisible: pmfVisibleRef.current,
      roastPromptVisible: roastPromptVisibleRef.current,
      bankNamePromptVisible: bankNamePromptVisibleRef.current,
      coachPromptVisible: coachPromptVisibleRef.current,
      scanGiftVisible: scanGiftVisibleRef.current,
      softUpdateVisible: softUpdateVisibleRef.current,
      termsNoticeVisible: termsNoticeVisibleRef.current,
      moneyStretchSheetVisible: moneyStretchSheetVisibleRef.current,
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

  const isFocused = useIsFocused();
  const isFocusedRef = useRef(isFocused);
  isFocusedRef.current = isFocused;

  // Free Pro starts on the first Home visit (hooks/useHomeAccessArrival.ts): the
  // start notice opens once per session, only while Home is focused and the app is
  // active, and `holdUpsells` keeps every other Pro message away until the start
  // question is settled (plan Pro card, scan-gift popup, notification pre-prompt).
  const { holdUpsells } = useHomeAccessArrival({
    userId: user?.id,
    access,
    isFocused,
    hasBlockingModal: hasBlockingDashboardModal,
    delayMs: firstUse.savedNotice ? SAVED_NOTICE_ARRIVAL_DELAY_MS : ARRIVAL_DELAY_MS,
  });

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
  // New accounts never get it: their first visit marks the legacy tour seen
  // (the first-run stamp above). Existing users get the one-time tour
  // shortly after the dashboard settles. Seen-state is DB-backed; see
  // lib/featureTour.ts.
  const tourUserId = user?.id;
  useEffect(() => {
    if (!tourUserId || !isFocused || inQuietDays) return;
    let cancelled = false;
    let openTimer: ReturnType<typeof setTimeout> | null = null;
    (async () => {
      try {
        const mode = await resolvePendingTour(tourUserId);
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
          whatsNewKindRef.current = 'release';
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
  }, [tourUserId, deferSecondaryPrompts, isFocused, inQuietDays]);

  // One-time "name your bank" sheet — existing users with a nonzero manual
  // wallet who never named it (lib/walletName.ts). Fires AFTER the tour's
  // 900ms slot and re-checks deferSecondaryPrompts() at open time, so it can
  // never stack over the feature tour / what's-new / first-run chain — if
  // anything else is up it simply skips and retries on the next mount (the
  // seen-flag is only stamped once the sheet actually shows).
  useEffect(() => {
    if (!user?.id || !isFocused || inQuietDays) return;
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
  }, [user?.id, isFocused, loading, data, deferSecondaryPrompts, inQuietDays]);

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
  // onDone. The first-run stamp now marks that tour seen for new users, so the
  // chain is gone. The "what's new" deck still fires for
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
    // The tour pushes its slide's route right after this close: say where a scan journey came from.
    if (meta?.route === '/scan-expenses') safeEmit(() => noteExpenseEntryPoint('feature_tour_scan'));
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
    if (whatsNewKindRef.current === 'weekly_intro') {
      whatsNewKindRef.current = 'release';
      // Once per user. An interruption (focus moved under the launch overlay)
      // keeps it due, so it comes back on the next dashboard focus.
      if (reason !== 'interrupted') {
        void markWeeklyStsIntroSeen(user?.id, reason === 'skipped' ? 'dismissed' : 'acted');
      }
      Analytics.weeklyStsIntroClosed({
        reason,
        slide_id: meta?.slideId ?? null,
        route: meta?.route ?? null,
      });
      return;
    }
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
  }, [user?.id]);

  // Notification permission pre-prompt — the first prompt after the first-run
  // stamp, ahead of everything else. In the quiet first days it also waits
  // for the account's first logged spend (notifAskWaitsForFirstLog).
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
  // change instead of a one-shot timer. The snooze state lives in
  // lib/notificationPrePromptState (shared with the sign-up reminder step), and
  // it asks while the OS can still show its dialog (readNotificationAsk: 'ask').
  useEffect(() => {
    if (!user?.id) { setNotifPromptPending(false); return; }
    // The rules live in lib/access/homePromptHolds.ts (pure, unit-tested):
    //  · one evaluation per account per mount: the ask is only recorded when it
    //    is answered, so re-running while it is on screen would queue it twice;
    //  · quiet first days: a new account is asked for one thing, today's
    //    spending. The dashboard's notification ask waits until they have logged
    //    some (sign-up's reminder step, right after the spend step, asks the rest);
    //  · the vNext first-use card asks about a reminder itself, after the first
    //    money action and inline; never a second, modal ask over it;
    //  · nor while the free-Pro start is on its way: the start notice asks for
    //    notifications itself, once, and a second ask would land on top of it.
    if (!notifPrePromptMayQueue({
      alreadyQueued: notifAskQueuedForRef.current === user.id,
      waitsForFirstLog: notifAskWaitsForFirstLog,
      firstUseMayShow,
      holdUpsells,
    })) return;
    const userId = user.id;
    let cancelled = false;
    (async () => {
      try {
        const state = await getPrepromptState();
        if (!isPrepromptDue(state)) return;
        // 'ask' = permission 'none' or 'quiet' (iOS provisional, from the
        // sign-up step: the reminder lands in Notification Centre only until
        // they allow), or Android 13+'s 'denied' with canAskAgain (never asked,
        // or denied once). The reminders-off banner leaves exactly those
        // Android users to this ask.
        if ((await readNotificationAsk()) !== 'ask') return;
        if (!cancelled) {
          notifAskQueuedForRef.current = userId;
          setNotifPromptPending(true);
        }
      } catch {
        // ignore — no ask this session
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, notifAskWaitsForFirstLog, firstUseMayShow, holdUpsells]);

  useEffect(() => {
    // Queued before the card was known or the start question settled: it stays queued, never over either.
    if (!notifPrePromptMayShow({ pending: notifPromptPending, firstUseMayShow, holdUpsells })) return;
    if (deferNotifPrePrompt()) return; // re-runs when any overlay opens/closes
    // Short breath after the previous overlay closes so it never slams in.
    const timer = setTimeout(() => {
      if (deferNotifPrePrompt()) return;
      setNotifPromptPending(false);
      setNotifPromptVisible(true);
      try { track('notif_preprompt_shown'); } catch { /* best-effort */ }
    }, 800);
    return () => clearTimeout(timer);
  }, [notifPromptPending, deferNotifPrePrompt, firstUseMayShow, holdUpsells]);

  // Remove the seeded first-run SAMPLE subscriptions once the user has real
  // activity (a real subscription or a logged expense). Best-effort; the util
  // self-guards against repeat work and never throws.
  useEffect(() => {
    if (user?.id) void clearSampleSubscriptionsIfReal(user.id);
  }, [user]);

  const handleNotifEnable = useCallback(async (time?: { hour: number; minute: number }) => {
    setNotifPromptVisible(false);
    try { track('notif_preprompt_action', { action: 'enable' }); } catch { /* best-effort */ }
    await recordPrepromptShown();
    const status = await requestPermissionsInteractively();
    const state = await getNotificationPermissionState();
    // `status` stays for the existing insights; `state` is the shared vocabulary.
    try { track('notif_permission_result', { status, state }); } catch { /* best-effort */ }
    if (!user?.id) return;
    // Register the Expo push token immediately on grant so the server-side
    // lifecycle drip can reach this user this session — not just after the next
    // cold start when AuthContext re-registers (growth plan §6).
    if (canDeliver(state)) {
      registerPushToken(user.id).catch(() => {});
      rescheduleSavedIncomeNotification(user.id).catch(() => {});
      // The prompt's button said "Remind me at …": make that true, even for an
      // account past its first days (the daily reminder is otherwise never created there).
      // Not awaited: the helper stores the preference first and never throws, and
      // its scheduling must not delay the profile sync below.
      void enableReminderFromPrompt(user.id, time);
    }
    void syncNotificationStateToProfile(user.id);
  }, [user?.id]);

  const handleNotifDismiss = useCallback(() => {
    setNotifPromptVisible(false);
    try { track('notif_preprompt_action', { action: 'dismiss' }); } catch { /* best-effort */ }
    void recordPrepromptShown();
  }, []);

  // Auto-show the Weekly Recap popup once per week on Sun/Mon. Not in the
  // first days (D5): the guard runs before the week stamp, so the first days
  // never burn a week. (As before, a week whose recap finds another prompt up
  // is skipped, not retried.)
  const recapUserId = user?.id;
  useEffect(() => {
    if (!recapUserId || !data || inQuietDays) return;
    let cancelled = false;
    (async () => {
      try {
        const today = new Date();
        const day = today.getDay(); // 0 = Sunday
        if (day !== 0 && day !== 1) return;
        // The free week's own recap covers these days (N02): one recap, not two.
        const a = accessRef.current;
        if (a.grant && (a.phase === 'active' || a.phase === 'ending_soon' || a.phase === 'expired')
            && isAccessRecapOpen(a.grant, a.serverNow())) return;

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
  }, [recapUserId, data, hasBlockingDashboardModal, openWeeklyRecap, inQuietDays]);

  // ── Free Pro starts on the first Home visit (S01, D15) ─────────────────────
  // An eligible account arriving Home has its free Pro started and is told so,
  // once per account. The whole sequence (focus and app-active gating, the
  // terminal-state stamp, the once-per-session retry for eligible AND
  // not-started accounts, the arrival re-read) lives in useHomeAccessArrival,
  // called above next to the focus ref; nothing else here opens the notice.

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
    if (!userId || !data || inQuietDays) return;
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
  }, [user?.id, data, deferSecondaryPrompts, inQuietDays]);

  // "How should Solon talk to you?" — asks everyone which style they want
  // (Gentle / Balanced / Roast me), once, so nobody has to find it in Profile.
  // Same deferral + stagger + shown-key rules as the roast invite above. There
  // is no "already chose one, skip" branch: the key is v2, so people who
  // answered the old card see this one too, with their current style ticked.
  const coachPromptAttemptedUserRef = useRef<string | null>(null);
  useEffect(() => {
    const userId = user?.id;
    if (!userId || !data || inQuietDays) return;
    if (coachPromptAttemptedUserRef.current === userId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    (async () => {
      try {
        const key = coachStylePromptSeenKey(userId);
        const seen = await AsyncStorage.getItem(key);
        if (cancelled || seen === '1') return;
        // Have their stored style in the shared store before the card opens, so
        // the right row is ticked. Never throws; on a failed read the card
        // still opens on the default and a tap then writes for real.
        await loadCoachIntensity(userId);
        if (cancelled) return;
        // The card is held back for the first 24 h after the weekly-plan
        // onboarding, so it does not land on the week card and the Pro ask
        // (shouldDeferCoachPrompt). It is only deferred, not skipped: the seen-key is
        // not written yet, so it can open on a later Home visit once the window has
        // passed. Solon does not ask on first use.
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
  }, [user?.id, data, deferSecondaryPrompts, inQuietDays]);

  // ── "3 free scans" announcement ───────────────────────────────────────────
  //
  // Free accounts get a lifetime allowance of screenshot scans from the server
  // (useScanAccess) and nobody knew, so Home says so ONCE. Eligibility is the
  // pure scanAnnouncementFor(): live server read only, never Pro, cap >= 3, a
  // scan left, not yet acknowledged (lib/scanGiftPopup.ts). Same discipline as
  // the invites above: deferred behind the blocking-modal rules. The ack is
  // written on Not now / X / backdrop / Try a scan, local first then the server
  // row; a failed server write is retried on later visits.
  //
  // Deliberately NOT behind inQuietDays, unlike the invites above: it is the
  // one popup that helps a new account do the thing we ask of it (log spending),
  // and the first-run chain + deferSecondaryPrompts() still keep it off every
  // other surface.
  const scanGiftAttemptedUserRef = useRef<string | null>(null);
  const scanGiftPreview = scanAnnouncementFor(scanAccess, 'not_acked');
  const scanGiftVariant = scanGiftPreview?.variant ?? null;
  const scanGiftRemaining = scanGiftPreview?.remaining ?? null;
  const scanGiftCap = scanGiftPreview?.cap ?? null;
  const scanGiftAccessRef = useRef(scanAccess);
  scanGiftAccessRef.current = scanAccess;

  // Retry an unsynced acknowledgement on a Home visit (bounded, silent).
  useEffect(() => {
    const userId = user?.id;
    if (!userId || !isFocused) return;
    void syncPendingScanAnnouncement(userId);
  }, [user?.id, isFocused]);

  useEffect(() => {
    const userId = user?.id;
    // The vNext first-use card already leads with the scan and states the allowance, and the
    // popup never lands on top of the free-Pro start ("3 free scans" right after "Every Pro
    // feature is yours" contradicts it): lib/access/homePromptHolds.ts decides.
    if (!userId || !scanGiftMayEvaluate({
      hasUser: true,
      dataLoaded: !!data,
      focused: isFocused,
      hasVariant: !!scanGiftVariant,
      alreadyAttempted: scanGiftAttemptedUserRef.current === userId,
      firstUseMayShow,
      holdUpsells,
    })) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    (async () => {
      try {
        if (deferSecondaryPrompts()) return; // retry on a later render
        const ack = await loadScanAnnouncementAck(userId);
        if (cancelled) return;
        if (ack === 'acked') { scanGiftAttemptedUserRef.current = userId; return; } // told already: stop re-reading
        // A failed entitlement refresh reads as "not Pro": never announce free
        // scans to an account this device last knew as Pro (paid, promo, trial).
        if (await readLastKnownPro(userId)) return;
        if (cancelled) return;
        // Re-derive from the LIVE access: it may have changed while the ack loaded.
        if (!scanAnnouncementFor(scanGiftAccessRef.current, ack)) return;
        timer = setTimeout(() => {
          if (cancelled || !isFocusedRef.current || AppState.currentState !== 'active') return;
          if (deferSecondaryPrompts()) return;
          const announcement = scanAnnouncementFor(scanGiftAccessRef.current, ack);
          if (!announcement) return;
          scanGiftAttemptedUserRef.current = userId;
          scanGiftContentRef.current = announcement;
          scanGiftActedRef.current = false;
          setScanGiftContent(announcement);
          scanGiftVisibleRef.current = true;
          setScanGiftVisible(true);
          void recordScanAnnouncementShown(userId);
          try { Analytics.scanGiftShown({ variant: announcement.variant, remaining: announcement.remaining }); } catch { /* best-effort */ }
        }, 2000);
      } catch {
        // ignore: a storage failure just means no popup this session
      }
    })();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
    // deferSecondaryPrompts is re-created whenever any blocking surface changes,
    // which is exactly when this should re-evaluate.
  }, [user?.id, data, isFocused, scanGiftVariant, scanGiftRemaining, scanGiftCap, deferSecondaryPrompts, firstUseMayShow, holdUpsells]);

  const closeScanGift = useCallback(() => {
    scanGiftVisibleRef.current = false;
    setScanGiftVisible(false);
  }, []);

  const handleScanGiftDismiss = useCallback(() => {
    if (scanGiftActedRef.current) return;
    closeScanGift();
    const c = scanGiftContentRef.current;
    if (user?.id) void ackScanAnnouncement(user.id, 'dismissed');
    try { Analytics.scanGiftDismissed(c ? { variant: c.variant, remaining: c.remaining } : undefined); } catch { /* best-effort */ }
  }, [closeScanGift, user?.id]);

  const handleScanGiftUse = useCallback(() => {
    if (scanGiftActedRef.current) return; // double tap: open the scanner once
    scanGiftActedRef.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    closeScanGift();
    const c = scanGiftContentRef.current;
    if (user?.id) void ackScanAnnouncement(user.id, 'acted');
    try { Analytics.scanGiftUsed(c ? { variant: c.variant, remaining: c.remaining } : undefined); } catch { /* best-effort */ }
    safeEmit(() => noteExpenseEntryPoint('scan_gift'));
    router.push('/scan-expenses' as Href);
  }, [closeScanGift, router, user?.id]);

  // Once-per-release "a new version is ready" prompt. Last in line: it waits behind every
  // other prompt (deferSecondaryPrompts) and behind the quiet first days, and its stamp is
  // the LATEST store version, written when it SHOWS, so an ignored prompt is not repeated
  // and the next store release earns exactly one more. lib/softUpdatePrompt.ts decides who
  // (a release build behind the store; iOS via the store lookup, Android via app_config).
  const softUpdateAttemptedRef = useRef(false);
  const softUpdateTargetRef = useRef<SoftUpdateTarget | null>(null);
  useEffect(() => {
    if (!user?.id || !data || !isFocused || softUpdateAttemptedRef.current) return;
    if (inQuietDays) return; // deferred, not burned: the stamp is written below
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    (async () => {
      try {
        if (deferSecondaryPrompts()) return; // retry on a later render
        const prompt = await getSoftUpdatePrompt();
        if (!prompt || cancelled) return;
        timer = setTimeout(() => {
          if (cancelled || !isFocusedRef.current || AppState.currentState !== 'active') return;
          if (deferSecondaryPrompts()) return;
          softUpdateAttemptedRef.current = true;
          softUpdateTargetRef.current = prompt;
          void markSoftUpdatePrompted(prompt.latestVersion);
          softUpdateVisibleRef.current = true;
          setSoftUpdateVisible(true);
        }, 3000);
      } catch {
        // ignore: a failure just means no prompt this session
      }
    })();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
    // deferSecondaryPrompts is re-created whenever any blocking surface changes,
    // which is exactly when this should re-evaluate.
  }, [user?.id, data, isFocused, inQuietDays, deferSecondaryPrompts]);

  const closeSoftUpdate = useCallback(() => {
    softUpdateVisibleRef.current = false;
    setSoftUpdateVisible(false);
  }, []);

  const handleSoftUpdateGo = useCallback(() => {
    const url = softUpdateTargetRef.current?.url;
    closeSoftUpdate();
    if (url) Linking.openURL(url).catch(() => {});
  }, [closeSoftUpdate]);

  // One-time "We've updated our Terms" notice. Waits behind every blocking surface and
  // behind the free-Pro start notice (holdUpsells), which is what the change is about.
  // Stamped per account when it SHOWS; lib/termsNotice.ts decides who.
  const termsNoticeAttemptedRef = useRef(false);
  useEffect(() => {
    if (!user?.id || !data || !isFocused || termsNoticeAttemptedRef.current) return;
    if (holdUpsells) return;
    const userId = user.id;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    (async () => {
      try {
        if (deferSecondaryPrompts()) return; // retry on a later render
        const due = await getTermsNoticeDue(userId, user?.created_at);
        if (!due || cancelled) return;
        timer = setTimeout(() => {
          if (cancelled || !isFocusedRef.current || AppState.currentState !== 'active') return;
          if (deferSecondaryPrompts()) return;
          termsNoticeAttemptedRef.current = true;
          void markTermsNoticeSeen(userId);
          termsNoticeVisibleRef.current = true;
          setTermsNoticeVisible(true);
        }, 1500);
      } catch {
        // ignore: a failure just means no notice this session
      }
    })();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [user?.id, user?.created_at, data, isFocused, holdUpsells, deferSecondaryPrompts]);

  const closeTermsNotice = useCallback(() => {
    termsNoticeVisibleRef.current = false;
    setTermsNoticeVisible(false);
  }, []);

  const handleReadTerms = useCallback(() => {
    closeTermsNotice();
    Linking.openURL(LEGAL_URLS.terms).catch(() => {});
  }, [closeTermsNotice]);

  const closeCoachPrompt = useCallback(() => {
    coachPromptVisibleRef.current = false;
    setCoachPromptVisible(false);
  }, []);

  const handleCoachPromptDismiss = useCallback(() => {
    closeCoachPrompt();
    try { track('coach_style_prompt_dismissed'); } catch { /* best-effort */ }
  }, [closeCoachPrompt]);

  const handleCoachPromptChoose = useCallback(async (level: CoachIntensityChoice) => {
    Haptics.selectionAsync().catch(() => {});
    // The hook writes, tracks `coach_style_set`, and alerts on failure. On
    // failure the card stays up (rolled back) so they can retry; the seen-key
    // is already written, so a second failure just leaves Profile as the way in.
    // The card locks its rows while `saving`, so no later pick can replace this
    // one: `ok` means this level is stored (last pick wins in the hook).
    const ok = await setCoachLevel(level, 'prompt');
    if (ok) closeCoachPrompt();
  }, [setCoachLevel, closeCoachPrompt]);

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
    // Same rule the hook's fetch gate uses: inside the window AND the same
    // local day, so a focus after midnight also refetches (audit B8).
    return !isDashboardFresh(lastFetchedAtRef.current);
  }, [lastFetchedAtRef]);

  // Older builds booked a 9pm "N transactions waiting for your review" local
  // notification. The queue it points at is gone, so clear any already booked.
  useEffect(() => {
    cancelReviewQueueReminder().catch(() => {});
  }, []);
  useFocusEffect(useCallback(() => {
    if (!user?.id) return;
    const userId = user.id;
    // In the first days this also sets up the sign-up default reminder, for an
    // account whose app was killed on the sign-up reminder step. That step's
    // completion also stamps What's New seen, so stamp it here too.
    // A vNext plan never had that step: its reminder is the person's own choice
    // after the first money action, so no quiet default is created for it.
    void readPlanHome().catch(() => null).then((marker) => {
      const vnextPlan = marker?.userId === userId && marker.flow === 'vnext';
      void syncLoggingReminderOnHome(userId, { inFirstDays: inFirstDays && !vnextPlan });
    });
    if (inFirstDays) void markWhatsNewSeen();
  }, [user?.id, inFirstDays]));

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

  // Realtime AI Whisper Updates — piggyback on the shared transactions channel.
  // Pro only: for a free user fetchAIWhisper returns quietly, so logging a
  // spend never opens a paywall.
  useEffect(() => {
    return subscribeTransactionChanges((payload) => {
      if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
        void aiWhisperRef.current?.fetchAIWhisper(true);
      }
    });
  }, [subscribeTransactionChanges]);

  // The goal this dashboard surfaces: the first incomplete, not-yet-past goal in
  // the app's one display order (compareGoalsForDisplay — priority band, nearest
  // date, then the "Top goal" star), so it is always the goal at the top of the
  // Goals list.
  const topGoal = useMemo(() => {
    const incompleteGoals = goals.filter(g => g.percentage < 100 && !isGoalPastDue(g));
    if (incompleteGoals.length === 0) return null;
    return [...incompleteGoals].sort((a, b) => compareGoalsForDisplay(a, b))[0];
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

  // Every "log a spend" on Home opens the one expense form, Quick Expense
  // (launch review 2026-09-27, 5.2): amount-only, closes on Save, works
  // offline. The dashboard's old sheet and its 30% shake-to-add overlay are
  // gone. From Home the form carries the Add money switch.
  const openLogSheet = useCallback((entry: LogSheetEntry, entryPoint?: EntryPoint) => {
    requestQuickExpenseOpen({
      entry,
      // Analytics only: the feature tour and What's New open it as `home` too.
      ...(entryPoint ? { entryPoint } : {}),
      // The offline fallback screen doesn't mount AddCashModal, so there is
      // no Add money to switch to there.
      onAddMoney: entry === 'offline' ? undefined : () => setAddCashVisible(true),
    });
  }, []);
  const handleOpenBottomSheet = useCallback(() => openLogSheet('home'), [openLogSheet]);
  /** The first-use card's scan: the real scanner, in first-use mode (history is never taken off twice). */
  const handleFirstUseScan = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    safeEmit(() => noteExpenseEntryPoint('first_use'));
    router.push('/scan-expenses?from=first_use' as Href);
  }, [router]);
  const handleTourLogSpend = useCallback(() => openLogSheet('home', 'feature_tour'), [openLogSheet]);
  const handleWhatsNewLogSpend = useCallback(() => openLogSheet('home', 'whats_new'), [openLogSheet]);

  // Quick Expense commits after it closes and tells the dashboard (its data
  // hook listens for the same event). The feed and the subscription card
  // refresh here too, so a save or an Undo shows without waiting for realtime.
  const refetchFeedRef = useRef(refetchFeed);
  refetchFeedRef.current = refetchFeed;
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, (event?: { reason?: string }) => {
      if (event?.reason !== 'quick-expense' && event?.reason !== 'quick-expense-undo') return;
      refetchFeedRef.current();
      setSubRefetchToken((k) => k + 1);
    });
    return () => sub.remove();
  }, []);

  // The balance row on the hero opens the daily balance check-in: the same
  // "what's in your account now?" as the plan card and the reminder, so a
  // correction counts as today's check-in (streak, reminder stood down) and
  // accounts that onboarded before the plan flow get the check-in on Home.
  // It replaced a separate "Update balance" sheet (EditWalletModal, since
  // deleted: Accounts opens this sheet too). Retention plan S4, 2026-09-28.
  const handleEditWallet = useCallback(() => requestBalanceCheckInOpen('home_balance'), []);
  // Catch-up check-ins (catchUpPilot): the row, the freshness line and the sheet all open the same visit.
  const openCatchUp = useCallback(() => {
    if (!user?.id) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    openCatchUpSession(user.id, Date.now(), 'home');
  }, [user?.id]);
  const handleCatchUpImport = useCallback(() => requestImportHistoryOpen(), []);
  // A reminder tap arrives as ?catchUp=1: open the sheet once (flag off: ignored).
  useCatchUpDeepLink(user?.id);
  // Catch-up pilot: the days Home knows spending for (typed, Siri, another device, the bank), so a "Nothing spent today"
  // claim stops showing once real spending lands. Day keys only; nothing is published with the flag off.
  const knownSpendRows = data?.recentTransactions;
  const catchUpSpendUserId = user?.id ?? null;
  useEffect(() => {
    if (!isCatchUpPilotEnabled()) return;
    setKnownSpendDates(catchUpSpendUserId, catchUpSpendUserId ? spendDayKeys(knownSpendRows ?? []) : []);
  }, [catchUpSpendUserId, knownSpendRows]);
  useEffect(() => () => { setKnownSpendDates(null, []); }, []);
  // Another account's balance lives on its own screen; the pencil only ever
  // updates the main account (user report 2026-09-28: a manual account's
  // balance "could not be changed", the edit landed on the main account).
  const handleOpenAccount = useCallback((page: SafeToSpendPage) => {
    const href = accountPageHref(page);
    if (href) router.push(href as Href);
  }, [router]);
  const handleOpenBudgetModal = useCallback(() => setBudgetModalVisible(true), []);
  const handleEditBudgetCategory = useCallback((category: string) => {
    setBudgetFocusCategory(category);
    setBudgetModalVisible(true);
  }, []);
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
  const handleWhisperWeeklyRecap = useCallback(() => openWeeklyRecap(), [openWeeklyRecap]);
  const handleRecalibrateEditBudget = useCallback(() => {
    recalibrateOpenedBudget.current = true;
    setBudgetModalVisible(true);
  }, []);

  const handleRecalibrateSnooze = useCallback(() => {
    if (user) void snoozeRecalibration(user.id);
    setOverDaysState(null);
  }, [user]);

  // `check` comes with a Rebalance proposal (the editor rebuilds it at save);
  // the weekly report's one-category cap is the user's own figure and has none.
  const handleBudgetRebalanceApply = useCallback((limits: Record<string, number>, rationale: string, check?: RebalanceCheckState) => {
    setBudgetProposal({ limits, rationale, check });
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
   * same WEEKS_PER_MONTH the whole app divides by (rounded to pennies) — the
   * editor then shows the monthly field with "≈ {weekly}/wk" under it,
   * matching the button's promise.
   */
  const handleRecapSetCap = useCallback((category: string, weeklyCap: number) => {
    const canon = canonicalizeBudgetCategory(category);
    const limits = { ...(data?.categoryLimitsRaw ?? {}), [canon]: monthlyFromWeekly(weeklyCap) };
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
  const handleRecapAddSpend = useCallback(() => openLogSheet('weekly_recap'), [openLogSheet]);
  // Text half of a Solon-flag tap — the pre-existing Atlas route, unchanged.
  const routeSolonFlagToAtlas = useCallback((payload: SolonTapPayload) => {
    router.push(`/assistant/atlas?solonFlag=${encodeURIComponent(JSON.stringify(payload))}` as Href);
  }, [router]);

  const activeRunwayState = runwaySnapshot?.userId === user?.id ? runwaySnapshot?.state : null;
  // "Unavailable" = the runway read failed OR the offline cache handed back a
  // snapshot from a previous local day (its "left today" is yesterday's — audit
  // B8c). The hero says "Allowance unavailable / Pull down to retry" rather than
  // show a stale figure as today's.
  const runwayReadFailed = runwaySnapshot?.userId === user?.id && !!runwaySnapshot?.error;
  // (An active runway has its own read and is never served from the dashboard cache.)
  const runwayUnavailable = runwayReadFailed || (!!data?.heroStale && !activeRunwayState);
  // The runway card draws nothing until its first read settles; the widget tip
  // stacked under it waits for that too (see HomeWidgetNudge `ready`).
  const runwaySettled = runwaySnapshot?.userId === user?.id && runwaySnapshot?.loading === false;
  // THE hero figure — one resolver shared with the home-screen widget so the two
  // can never disagree (audit B5, lib/heroFigure.ts).
  const heroFigure = useMemo(
    () => resolveHeroFigure({
      runway: activeRunwayState,
      runwayUnavailable,
      data,
      pagerShowsTotal: !!data?.safeToSpendPages?.length,
      plan,
    }),
    [activeRunwayState, runwayUnavailable, data, plan],
  );
  const planFigure = heroFigure.source === 'plan';
  const allowanceUnavailable = heroFigure.source === 'unavailable';
  const safeToSpendPages = useMemo(() => activeRunwayState || allowanceUnavailable
    ? undefined
    : planPagerPages(data?.safeToSpendPages, { source: heroFigure.source, safeToSpend: heroFigure.safeToSpend }),
    [activeRunwayState, allowanceUnavailable, data?.safeToSpendPages, heroFigure.source, heroFigure.safeToSpend]);
  const heroSafeToSpend = heroFigure.safeToSpend;
  const dailyBudget = heroFigure.dailyAllowance;
  // The hero headlines the WEEK (lib/weeklySafeToSpend.ts) for the ordinary budget figure
  // and for a plan account (the onboarding plan: its own money and payday, on the same
  // maths). A runway has its own numbers, and a snapshot cached before the weekly figure
  // (or the wallet's week spend) existed has none: those keep the daily hero.
  const planWeekly = useMemo(() => (heroFigure.source === 'plan' && plan.status === 'ready'
    ? planWeekFigure({ left: plan.left, days: plan.days, savedAt: plan.savedAt, now: new Date(), weekSpend: data?.mainWeekSpend })
    : null), [heroFigure.source, plan.status, plan.left, plan.days, plan.savedAt, data?.mainWeekSpend]);
  const heroWeekly = heroFigure.source === 'budget' ? data?.weekly ?? null : planWeekly;
  // The same week as plain numbers for the AI surfaces (memoised: the Whisper card is memo'd).
  const heroWeeklyAi = useMemo(() => weeklyAiFigures(heroWeekly), [heroWeekly]);

  // The tour's opening scene shows the viewer's own number once it has loaded,
  // including a real zero or a negative, once the runway read has settled (that
  // read can change the amount). Until then, or if it failed, it draws a labelled example.
  // The hero's own resolver decides what "unavailable" is (a failed runway read, a plan
  // still loading or in error): its 0 there is a placeholder, never the viewer's number.
  const tourHero = useMemo(
    () => (runwaySettled && (activeRunwayState || data) && !runwayUnavailable && !allowanceUnavailable
      && Number.isFinite(heroSafeToSpend)
      ? { amount: heroWeekly ? heroWeekly.left : heroSafeToSpend, symbol: currencySymbol, weekly: !!heroWeekly }
      : undefined),
    [runwaySettled, activeRunwayState, data, runwayUnavailable, allowanceUnavailable, heroSafeToSpend, heroWeekly, currencySymbol],
  );

  // "Goodbye daily, hello weekly" (lib/weeklyStsIntro.ts): once, for an account
  // that had the daily headline, as soon as its hero has loaded as the weekly
  // figure. It opens after the tour's 900ms slot and never stacks on another
  // prompt: if anything is up it skips and tries again on the next focus.
  const weeklyIntroReady = !!heroWeekly && isWeeklyStsIntroAudience(user?.created_at, inFirstDays);
  useEffect(() => {
    if (!tourUserId || !isFocused || !weeklyIntroReady) return;
    let cancelled = false;
    let openTimer: ReturnType<typeof setTimeout> | null = null;
    (async () => {
      if ((await hasSeenWeeklyStsIntro(tourUserId)) || cancelled) return;
      openTimer = setTimeout(() => {
        if (cancelled || !isFocusedRef.current || AppState.currentState !== 'active') return;
        if (tourVisibleRef.current || whatsNewVisibleRef.current || deferSecondaryPrompts()) return;
        whatsNewKindRef.current = 'weekly_intro';
        whatsNewVisibleRef.current = true;
        setWhatsNewSlides(buildWeeklyStsIntroSlides());
        Analytics.weeklyStsIntroShown();
      }, 1500);
    })().catch(() => {
      // Never block the dashboard on this.
    });
    return () => {
      cancelled = true;
      if (openTimer) clearTimeout(openTimer);
    };
  }, [tourUserId, isFocused, weeklyIntroReady, deferSecondaryPrompts]);

  // Mirror the resolved runway / weekly-plan figure onto the widget. Budget
  // figures keep the dashboard engine's existing write path.
  useEffect(() => {
    if (!user?.id) return;
    setWidgetHeroOverride(user.id, widgetHeroOverrideFor(heroFigure));
  }, [user?.id, heroFigure]);

  // Plans (2026-10-01): the ONE plan / comeback line under the hero number, built by
  // the pure lib/heroPlanLine.ts from what useDashboardData derived (planDetail). Not
  // under a runway hero (plans are not part of it). The language is a dep because the
  // line is finished, translated copy.
  const planLineLang = getActiveTranslationLanguage();
  const planLine = useMemo(
    () => (!data || activeRunwayState || runwayUnavailable
      ? null
      : heroPlanLine({
          planDetail: data.planDetail,
          activeComeback: data.activeComeback,
          yesterdayBigDay: data.yesterdayBigDay,
          currencyCode,
          now: new Date(),
        })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, activeRunwayState, runwayUnavailable, currencyCode, planLineLang],
  );
  const handlePlanLinePress = useCallback((line: HeroPlanLine) => {
    Haptics.selectionAsync().catch(() => {});
    if (line.target === 'comeback') {
      requestComebackSheet({ source: 'hero', view: line.view });
    } else if (line.target === 'plan') {
      requestPlanDaySheet({ source: 'hero', planId: line.planId });
    } else if (line.target === 'checkin') {
      // "How much did the night out cost?": Quick Expense for YESTERDAY, the plan's
      // own words as the note, no amount guessed.
      try { Analytics.planDayCheckinOpened(); } catch { /* best-effort */ }
      setQuickExpensePrefill({ yesterday: true, ...(line.label ? { description: line.label } : {}) });
      requestQuickExpenseOpen({ entry: 'plan_checkin' });
    }
  }, []);

  // Close a finished comeback — but only AFTER its "Comeback done: 11 of 13 days kept."
  // morning has been shown: the loader reads ACTIVE rows only, so closing it earlier
  // would take that line away. Once per comeback per session; a failed close is simply
  // tried again on the next launch. Never from a snapshot cached on a previous day.
  const closedComebacksRef = useRef<Set<string>>(new Set());
  const finishedComeback = data?.activeComeback ?? null;
  const finishedProgress = data?.planDetail?.comebackProgress ?? null;
  const comebackReadyToClose = !!finishedComeback && !!finishedProgress && finishedProgress.finished
    && !finishedProgress.finishedYesterday && !data?.heroStale;
  useEffect(() => {
    if (!comebackReadyToClose || !finishedComeback || !finishedProgress) return;
    if (closedComebacksRef.current.has(finishedComeback.id)) return;
    closedComebacksRef.current.add(finishedComeback.id);
    // The tally only rides along when it was really counted: a replay that lacked the comeback's
    // earlier days withholds it (tallyKnown false), and a made-up "0 of 13" must not reach analytics.
    void markSpendPlanDone(
      finishedComeback.id,
      finishedProgress.tallyKnown === false ? undefined : { kept: finishedProgress.kept, total: finishedProgress.totalDays },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [comebackReadyToClose, finishedComeback?.id]);

  // "Why this number" sheet — its lines come from the same engine result as the
  // ring; never opened over a runway hero (the runway figure is not sts).
  const [whySheetOpen, setWhySheetOpen] = useState(false);
  // The sheet renders nothing without a breakdown. If it disappears while the
  // sheet is open (a stale/logged-out snapshot replaces the data, a runway takes
  // over), a plain `visible` flag would stay true and re-open the sheet the moment
  // a breakdown returns — so close it with the data.
  const whyBreakdownPresent = !!data?.allowanceDetail?.breakdown;
  useEffect(() => {
    if (!whyBreakdownPresent) setWhySheetOpen(false);
  }, [whyBreakdownPresent]);
  // The bills sheet ("£700 for bills ›", new accounts only) reads the same breakdown,
  // so it closes with it for the same reason.
  const [billsSheetOpen, setBillsSheetOpen] = useState(false);
  useEffect(() => {
    if (!whyBreakdownPresent) setBillsSheetOpen(false);
  }, [whyBreakdownPresent]);
  const handleOpenBills = useCallback(() => {
    Haptics.selectionAsync().catch(() => {});
    setBillsSheetOpen(true);
  }, []);
  // The kept-aside editor (lib/keptAsideSave.ts). The regular figure opens it from the
  // bills sheet's "Kept aside ›" row; a weekly-plan account (no bills sheet) from
  // "£80 kept aside ›" under the ring and its £0 reason, and saves to its plan.
  const [keptAsideOpen, setKeptAsideOpen] = useState(false);
  const planKeptAside = planFigure && plan.status === 'ready' && !!plan.setKeptAside;
  // It reads the snapshot it opened from, so it closes when that goes away.
  const keptAsideSource = planKeptAside || whyBreakdownPresent;
  useEffect(() => {
    if (!keptAsideSource) setKeptAsideOpen(false);
  }, [keptAsideSource]);
  const handleOpenKeptAside = useCallback(() => {
    Haptics.selectionAsync().catch(() => {});
    setKeptAsideOpen(true);
  }, []);
  const handleSaveKeptAside = useCallback(async (amount: number) => {
    if (!user?.id) throw new Error('Not signed in');
    if (planKeptAside && plan.setKeptAside) {
      await plan.setKeptAside(amount);
      return;
    }
    await saveKeptAside({ userId: user.id, amount });
    refetch();
  }, [user?.id, refetch, planKeptAside, plan]);
  // The plan's week with another amount: the hero's own maths (planWeekFigure) on the
  // plan's own preview, so before and after match what the ring shows.
  const planPreviewKeptAside = useCallback((amount: number) => {
    const p = plan.previewKeptAside?.(amount);
    if (!p) return null;
    const week = planWeekFigure({ left: p.left ?? 0, days: p.days, savedAt: plan.savedAt, now: new Date(), weekSpend: data?.mainWeekSpend });
    return week ? { weekLeft: week.left, covered: p.covered } : null;
  }, [plan, data?.mainWeekSpend]);
  const handleExplainAllowance = useCallback(() => {
    Haptics.selectionAsync().catch(() => {});
    setWhySheetOpen(true);
  }, []);

  // "When does your next money come in?": the stretch hero's date line opens it (not behind the offer
  // flag: it fixes the fixed-date figure), and the offer opens it when a date has lapsed.
  const [moneyDateOpen, setMoneyDateOpen] = useState(false);
  const handleChooseStretchDate = useCallback(() => {
    Haptics.selectionAsync().catch(() => {});
    setMoneyDateOpen(true);
  }, []);

  // Money Stretch "Make it last" (behind isMoneyStretchOfferEnabled). The sheet is automatic and rare;
  // the quiet row sits under the hero. Neither opens over another surface of Home's, and every
  // ScreenOverlay (the root-mounted comeback and plan sheets too) registers on the analytics bus,
  // which the hook also checks. There is no central overlay queue in the app.
  const moneyStretchLocalSheetOpen = billsSheetOpen || keptAsideOpen || whySheetOpen || budgetModalVisible
    || planDateOpen || moneyDateOpen || paywallVisible || bankNameSheetVisible || firstUseReminderOpen
    || !!solonMethodPayload || weeklyRecapVisible || roastPromptVisible || coachPromptVisible
    || scanGiftVisible || softUpdateVisible || termsNoticeVisible || notifPromptVisible || notifPromptPending || pmfVisible
    || addCashVisible || customizeVisible || activityModalVisible || subModalVisible || billedModalVisible
    || importModalVisible || solonImpulseVisible || widgetHowToOpen || editMode;
  // The offer must not be decided before the active Runway and the weekly plan are known: until they settle an
  // account that already has one could be offered a second. The Runway read latches once settled (it flickers
  // back to loading on a refresh), like runwaySettledOnceRef further down.
  const moneyStretchRunwayKnownFor = useRef<string | null>(null);
  if (runwaySettled && user?.id) moneyStretchRunwayKnownFor.current = user.id;
  const moneyStretchLoading = offerStillLoading({
    dashboardLoading: loading,
    runwayKnown: !!user?.id && moneyStretchRunwayKnownFor.current === user.id,
    planStatus: plan.status,
  });
  const moneyStretchOffer = useMoneyStretchOffer({
    userId: user?.id,
    data: data ?? null,
    currencyCode,
    isOnline,
    dashboardLoading: moneyStretchLoading,
    allowanceUnavailable,
    activeStretch: !!activeRunwayState || planFigure,
    localSheetOpen: moneyStretchLocalSheetOpen,
    screenFocused: isFocused,
    refetch,
    onOpenBills: handleOpenBills,
    onOpenKeptAside: handleOpenKeptAside,
    onOpenBudget: handleEditBudgetCategory,
    onChooseDate: handleChooseStretchDate,
  });
  // Tell the sequencing helpers (notification pre-prompt, secondary prompts) the offer sheet is up. The ref is
  // written during render so a timer firing before the effect below still sees it.
  const moneyStretchSheetOpen = !!moneyStretchOffer.sheet;
  moneyStretchSheetVisibleRef.current = moneyStretchSheetOpen;
  useEffect(() => { setMoneyStretchSheetVisible(moneyStretchSheetOpen); }, [moneyStretchSheetOpen]);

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
    pushSolonCall((path) => router.push(path), access.isFreeCall);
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

  // "Just adding transactions? Scan transactions" inside the statement sheet:
  // close the sheet, THEN open the scanner, so iOS never stacks a screen
  // under a pageSheet that is still on its way down. onDismiss runs it on
  // iOS; the timer covers Android (no onDismiss) and a dismiss that never reports.
  const afterImportCloseRef = useRef<(() => void) | null>(null);
  const runAfterImportClose = useCallback(() => {
    const next = afterImportCloseRef.current;
    afterImportCloseRef.current = null;
    next?.();
  }, []);
  const handleImportScanTransactions = useCallback(() => {
    afterImportCloseRef.current = () => router.push('/scan-expenses' as Href);
    setImportModalVisible(false);
    setTimeout(runAfterImportClose, Platform.OS === 'ios' ? 700 : 0);
  }, [router, runAfterImportClose]);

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
  //     deferred via InteractionManager so it presents after the transition.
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

  // ── Focused Home (lib/homeFocused.ts; spec docs/design/home-focused-build-spec-2026-10-08.md) ──
  // Computed once per mount. False = Home renders exactly as it always has.
  const focusedHome = useMemo(() => isFocusedHomeEnabled(), []);
  const wideScreen = useWideLayout(HOME_WIDE_MIN_WIDTH);
  const wideHome = focusedHome && wideScreen;
  // Where the ScrollView is, for cards that only wake while seen (Stash Bot). Never re-renders.
  const scrollViewport = useScrollViewport();
  // The unavailable state: the number could not be worked out (offline / failed).
  // Everything else on Home is hidden; Add expense stays.
  // A weekly plan still loading also reads as "unavailable" in the hero figure. That is a
  // normal load, not a failure: keep the full layout and let the hero show its loading look.
  const planStillLoading = allowanceUnavailable && !activeRunwayState && !runwayUnavailable && plan.status === 'loading';
  const unavailableOnly = focusedHome && allowanceUnavailable && !planStillLoading;

  // Layer A: the Pro banner is the only optional status item. It decides for
  // itself whether to draw, so we measure it; Plan Pro card and the tip's
  // "Upgrade to Pro" line wait for it.
  const [proBannerShown, setProBannerShown] = useState(false);
  const [proBannerMeasured, setProBannerMeasured] = useState(false);
  const handleProBannerLayout = useCallback((height: number) => {
    setProBannerShown(height > 0);
    setProBannerMeasured(true);
  }, []);

  // Layer C: the next-step slot. At most one card, picked by pickNextStep.
  const [slotContent, setSlotContent] = useState<Partial<Record<NextStepId, boolean>>>({});
  const reportSlotContent = useCallback((id: NextStepId, hasContent: boolean) => {
    setSlotContent((prev) => (prev[id] === hasContent ? prev : { ...prev, [id]: hasContent }));
  }, []);
  // A dismissal (or an answered card) empties the slot for the rest of this mount.
  const [slotLatched, setSlotLatched] = useState(false);
  const slotShownRef = useRef<NextStepId | null>(null);
  const slotFiredRef = useRef<Set<NextStepId>>(new Set());
  const [runwaySetupDismissed, setRunwaySetupDismissed] = useState<boolean | null>(null);
  useEffect(() => {
    if (!focusedHome || !user?.id) return;
    let cancelled = false;
    setRunwaySetupDismissed(null);
    AsyncStorage.getItem(`${RUNWAY_SETUP_DISMISSED_PREFIX}${user.id}`)
      .then((v) => { if (!cancelled) setRunwaySetupDismissed(v === '1'); })
      .catch(() => { if (!cancelled) setRunwaySetupDismissed(false); });
    return () => { cancelled = true; };
  }, [focusedHome, user?.id]);
  // The runway read can flicker back to "loading" on a refresh; once it has
  // settled the setup card must not count as lost.
  const runwaySettledOnceRef = useRef(false);
  if (runwaySettled) runwaySettledOnceRef.current = true;
  const runwaySetupEligible = focusedHome
    && runwaySettledOnceRef.current
    && !activeRunwayState
    && !runwayReadFailed
    && runwaySetupDismissed === false
    && (incomeMode === 'student' || effectiveIncomeMode(incomeMode) === 'none');
  const slotEnabled = focusedHome && !editMode && !!user && !unavailableOnly;
  // true / false once known; 'unknown' until a measured card has reported (or the
  // runway read has settled). Nothing below an unknown candidate may win or mount.
  const measuredState = (id: NextStepId): boolean | 'unknown' => (slotContent[id] === undefined ? 'unknown' : slotContent[id] === true);
  const runwayPending = !runwaySettledOnceRef.current || runwaySetupDismissed === null;
  const scanFirstEligible = scanFirstEligibility({
    focusedHome,
    inCohort: inScanFirstCohort(user?.created_at),
    dataLoaded: !!data,
    hasSpending: hasSpending(data?.recentTransactions ?? [], data?.totalSpentThisMonth),
    firstUseEligible,
    dismissed: scanFirstDismissal.dismissed,
    pilotHold: firstUsePilotHold,
    isOnline,
    scanLoading: scanAccess.loading,
    canScan: scanAccess.canScan,
  });
  const slotEligibility: Record<NextStepId, boolean | 'unknown'> = {
    first_money_action: firstUseEligible,
    scan_first: scanFirstEligible,
    income_question: measuredState('income_question'),
    plan_check: !!overDaysState,
    runway_setup: focusedHome && runwayPending ? 'unknown' : runwaySetupEligible,
    friend_request: measuredState('friend_request'),
    reminders_off: measuredState('reminders_off'),
    widget_tip: measuredState('widget_tip'),
    student_verification: measuredState('student_verification'),
    habit_change: measuredState('habit_change'),
    budget_rebalance: measuredState('budget_rebalance'),
    layout_offer: modeLayoutNudge.shouldShow,
  };
  // The card that was showing has gone (X, answered, or fixed): the slot stays
  // empty this visit rather than promoting the next one.
  const slotLostShown = slotShownRef.current !== null && slotEligibility[slotShownRef.current] === false;
  // Progressive mounting: a candidate mounts only once every higher-priority one is
  // known to have nothing to show (computed false, or measured as drawing nothing).
  // Nothing below the winner mounts, so a card that cannot win never runs its own
  // impression analytics, seen-caps, fetches or alerts.
  const slotMount: Record<NextStepId, boolean> = {
    first_money_action: false, scan_first: false,
    income_question: false, plan_check: false, runway_setup: false, friend_request: false,
    reminders_off: false, widget_tip: false, student_verification: false,
    habit_change: false, budget_rebalance: false, layout_offer: false,
  };
  {
    let blocked = !slotEnabled || slotLatched || slotLostShown;
    for (const id of NEXT_STEP_PRIORITY) {
      if (inQuietDays && !isQuietDayCandidate(id)) continue;
      slotMount[id] = !blocked;
      if (slotEligibility[id] !== false) blocked = true;
    }
  }
  // Nothing is still on its way to the space under the hero (components/SettleCover).
  const homeBelowHeroSettled = !!data
    && runwaySettledOnceRef.current
    && !moneyStretchLoading
    && moneyStretchOffer.rowSettled
    && !(slotEnabled && NEXT_STEP_PRIORITY.some((id) => slotMount[id] && slotEligibility[id] === 'unknown'));
  // Once a card has been shown this mount it holds the slot: a higher card that
  // reports late (after the grace delay) does not displace it.
  const slotHeld = slotShownRef.current !== null && slotEligibility[slotShownRef.current] === true ? slotShownRef.current : null;
  const slotWinner: NextStepId | null = slotEnabled && !slotLatched && !slotLostShown
    ? (slotHeld ?? pickNextStep(
        NEXT_STEP_PRIORITY.map((id) => ({ id, eligible: slotEligibility[id] })),
        { quietDays: inQuietDays },
      ))
    : null;
  // The "Loan just landed?" card is fourth in the slot, so it waited for three candidates above
  // it to resolve one after another (5-10 s on a cold start) and then pushed the cards below it
  // down. When it held the slot last visit, draw it as soon as its own rule holds; the slot's
  // decision is unchanged (lib/homeSlotSeed.ts).
  const [runwaySetupSeed, setRunwaySetupSeed] = useState<boolean>(() => peekRunwaySetupSeed(user?.id) === true);
  useEffect(() => {
    if (!focusedHome || !user?.id) return;
    let cancelled = false;
    setRunwaySetupSeed(peekRunwaySetupSeed(user.id) === true);
    void readRunwaySetupSeed(user.id).then((seeded) => { if (!cancelled) setRunwaySetupSeed(seeded); });
    return () => { cancelled = true; };
  }, [focusedHome, user?.id]);
  const slotDecided = slotWinner !== null || NEXT_STEP_PRIORITY.every((id) => slotEligibility[id] === false || (inQuietDays && !isQuietDayCandidate(id)));
  const runwaySetupSeedNext = runwaySetupSeedToStore({ slotEnabled, slotBlocked: slotLatched || slotLostShown, slotDecided, slotWinner });
  useEffect(() => {
    if (runwaySetupSeedNext === null || !user?.id) return;
    writeRunwaySetupSeed(user.id, runwaySetupSeedNext);
  }, [runwaySetupSeedNext, user?.id]);
  const runwaySetupSeeded = showSeededRunwaySetup({
    seeded: runwaySetupSeed,
    slotEnabled,
    slotBlocked: slotLatched || slotLostShown,
    slotWinner,
    runwaySetupEligible,
    quietDayAllowed: !inQuietDays || isQuietDayCandidate('runway_setup'),
  });
  /** The setup card is drawn: it won the slot, or it is seeded while the slot is still deciding. */
  const runwaySetupInSlot = (slotWinner === 'runway_setup' && slotMount.runway_setup) || runwaySetupSeeded;
  // The first-use card is drawn inside the hero (firstUseCardElement below); while it shows, in any mode, the floating Add
  // expense button is not. The button sat on top of the card's buttons, links and source chips, so every mode carries its
  // own way to add spending (a button, or the quiet "Add an expense" link in the morning and done modes).
  const firstUseCardShown = firstUseCardRenders({
    editMode, unavailableOnly, firstUseEligible, focusedHome, slotWinner,
  });
  /** The card's mode while it is on screen, else null: the floating button hides while the card shows (lib/plan/firstUseCard.ts). */
  const firstUseCardMode = firstUseCardShown ? firstUse.mode : null;
  /** The scan-first card is on screen (same place as the first-use card; the two share the slot, so never together). */
  const scanFirstShown = !editMode && !unavailableOnly && slotWinner === 'scan_first';
  // The first saved expense moved the number: the NUMBER (the ring) pulses once. The card is in the same hero but outside the
  // pulsing view, so it, its buttons and the rows below stay still (components/plan/HeroPulse.tsx, BalanceHeader's numberPulseStyle).
  const heroPulseStyle = useHeroPulse(firstUse.justCompleted && !!firstUse.aha);
  useEffect(() => {
    if (!slotEnabled) return;
    if (slotLostShown && !slotLatched) {
      track('home_slot_dismissed', { candidate: slotShownRef.current });
      slotShownRef.current = null;
      setSlotLatched(true);
      return;
    }
    if (slotWinner && !slotFiredRef.current.has(slotWinner)) {
      slotFiredRef.current.add(slotWinner);
      slotShownRef.current = slotWinner;
      track('home_slot_shown', { candidate: slotWinner });
    }
  }, [slotEnabled, slotLostShown, slotLatched, slotWinner]);
  /** The X on a slot card. */
  const dismissSlot = useCallback((id: NextStepId) => {
    track('home_slot_dismissed', { candidate: id });
    slotShownRef.current = null;
    setSlotLatched(true);
  }, []);
  const dismissRunwaySetup = useCallback(() => {
    if (user?.id) {
      AsyncStorage.setItem(`${RUNWAY_SETUP_DISMISSED_PREFIX}${user.id}`, '1').catch(() => {});
      writeRunwaySetupSeed(user.id, false);
    }
    setRunwaySetupDismissed(true);
    dismissSlot('runway_setup');
  }, [user?.id, dismissSlot]);
  const handleExplainRunway = useCallback(() => {
    Haptics.selectionAsync().catch(() => {});
    router.push('/runway' as Href);
  }, [router]);

  // What left the hero moves into the Why sheet (hero: HERO's job to show it there).
  const focusedWhyHint = useMemo(() => {
    if (!focusedHome || !data || planFigure || allowanceUnavailable) return null;
    if (data.todayWindfall > 0) {
      return translateUiString('Includes {amount} windfall', memoLanguage).replace('{amount}', formatMoney(data.todayWindfall, currencyCode));
    }
    if (data.incomeCadenceLabel) return translateUiString(data.incomeCadenceLabel, memoLanguage);
    return null;
  }, [focusedHome, data, planFigure, allowanceUnavailable, currencyCode, memoLanguage]);
  const focusedUpcomingBill = useMemo(() => {
    if (!focusedHome || !cashflowSummary) return null;
    const today = new Date();
    let best: { name: string; date: Date; iso: string; amountMinor: number } | null = null;
    for (const due of cashflowSummary.subscriptions.dueThisCycle) {
      const iso = due.nextBillingDate?.slice(0, 10);
      const date = iso ? new Date(`${iso}T12:00:00`) : null;
      if (!iso || !date || Number.isNaN(date.getTime()) || due.amountMinor <= 0) continue;
      if (calendarDaysBetween(today, date) < 0) continue;
      if (!best || date < best.date) best = { name: due.name, date, iso, amountMinor: due.amountMinor };
    }
    if (!best) return null;
    const diff = calendarDaysBetween(today, best.date);
    const lang = getActiveTranslationLanguage();
    let dayLabel: string;
    try {
      dayLabel = diff === 0
        ? translateUiString('Today', memoLanguage)
        : diff === 1
          ? translateUiString('Tomorrow', memoLanguage)
          : diff < 7
            ? best.date.toLocaleDateString(lang, { weekday: 'long' })
            : formatDayMonth(best.iso, lang);
    } catch {
      dayLabel = formatDayMonth(best.iso, lang);
    }
    return { name: best.name, dayLabel, amount: best.amountMinor / currencyMinorUnitFactor(currencyCode) };
  }, [focusedHome, cashflowSummary, currencyCode, memoLanguage]);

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
            {focusedHome ? (
              // Focused Home: the hero's own unavailable card (grey ring, plain
              // words, Try again, and the "you can still add an expense" line).
              React.createElement(BalanceHeader, {
                focused: true,
                allowanceUnavailable: true,
                safeToSpend: 0,
                walletBalance: 0,
                currencyCode: currencyCode || 'GBP',
                onEditWallet: () => {},
                onRetry: () => { refetch(); },
                offline: !isOnline,
              })
            ) : (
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
                Tap Add expense to log a purchase. It will sync when you reconnect.
              </Text>
              <Pressable
                ph-label="home.retry"
                style={{ paddingVertical: 12, paddingHorizontal: 28, marginTop: 12 }}
                onPress={() => refetch()}
                accessible
                accessibilityRole="button"
                accessibilityLabel={translateUiString('Retry loading dashboard')}
              >
                <Text style={{ color: '#9CA3AF', fontSize: 14, fontWeight: '600' }}>Retry</Text>
              </Pressable>
            </View>
            )}
          </ScrollView>
          <HomeAddExpenseFab phLabel="home.add-expense-offline" onPress={() => openLogSheet('offline')} />
          <DebtBottomSheet ref={debtSheetRef} onDebtAdded={handleDebtAdded} currencySymbol={currencySymbol} currencyCode={currencyCode} />
          <SolonImpulseModal
            visible={solonImpulseVisible}
            onClose={() => setSolonImpulseVisible(false)}
            currencySymbol={currencySymbol}
            currencyCode={currencyCode}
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
    if (focusedHome) return renderOfflineFallback('');
    return (
      <View style={styles.loadingContainer}>
        <Text style={{ color: '#EF4444', fontSize: 16, textAlign: 'center', marginBottom: 16, paddingHorizontal: 32 }}>
          Unable to load your dashboard. Pull down to refresh.
        </Text>
        <Pressable
          ph-label="home.retry"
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
    if (focusedHome) return renderOfflineFallback('');
    return (
      <View style={styles.loadingContainer}>
        <Text style={{ color: '#EF4444', fontSize: 16, textAlign: 'center', marginBottom: 16, paddingHorizontal: 32 }}>
          {dashboardError}
        </Text>
        <Pressable
          ph-label="home.retry"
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
        ph-label="home.credit-cards"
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
        ph-label="home.cashflow"
        summary={cashflowSummary}
        currency={payCurrency}
        onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/cashflow' as Href); }}
      />
    ) : null;

  const netWorthTileEl = netWorth &&
    (netWorth.netWorthMinor !== 0 || netWorth.breakdown.liquid.length > 0 || netWorth.breakdown.debt.length > 0) ? (
      <NetWorthTile
        ph-label="home.net-worth"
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
          <View>
            <AIWhisper
              ph-label="home.whisper"
              ref={aiWhisperRef}
              safeToSpend={heroSafeToSpend}
              weekly={heroWeeklyAi}
              totalLocked={d.totalLocked}
              recentTransactions={d.recentTransactions}
              currencySymbol={currencySymbol}
              currencyCode={currencyCode}
              monthlyBudget={d.monthlyBudget}
              weeklySpending={d.weeklySpending}
              categoryBudgets={d.categoryBudgets}
              goals={goals}
              userId={user?.id}
              onPress={handleWhisperWeeklyRecap}
              onOpenBudgets={handleOpenBudgetModal}
              focused={focusedHome}
              hideUpgrade={focusedHome && proBannerShown}
            />
          </View>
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
            onLogExpense={() => openLogSheet('first_wins')}
          />
        ) : null;

      case 'incomeModeCatchUp':
        // Self-hides once the user has an income_mode or retires the nudge —
        // always mount it and let the card decide.
        return user ? <IncomeModeCatchUpCard userId={user.id} focused={focusedHome} /> : null;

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

      case 'shoppingLists':
        return user ? <ShoppingListsCard style={styles.homeClusterMember} /> : null;

      case 'topGoal':
        return topGoal && topGoal.percentage < 100 ? (
          <Pressable ph-label="home.top-goal" style={styles.topGoalCard} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/goals'); }} accessible={true} accessibilityRole="button" accessibilityLabel={`${translateUiString('Top goal:')} ${topGoal.name}, ${topGoal.percentage.toFixed(0)}${translateUiString('% complete. Tap to view goals')}`}>
            {/* Emoji · name · % — nothing else in the header. The card IS the
                top goal, so the star and flame said what the position already
                does. */}
            <View style={styles.topGoalHeader}>
              <View style={styles.topGoalEmojiTile}>
                <Text style={styles.topGoalEmoji} translate={false}>{topGoal.emoji}</Text>
              </View>
              <Text style={styles.topGoalName} numberOfLines={1} translate={false}>{topGoal.name}</Text>
              <Text style={styles.topGoalPercent} translate={false}>{topGoal.percentage.toFixed(0)}%</Text>
            </View>

            <View style={styles.topGoalBarTrack}>
              <View style={[styles.topGoalBarFill, { width: `${topGoal.percentage}%` }]} />
            </View>

            <Text style={styles.topGoalAmounts} numberOfLines={1} translate={false}>
              <Text style={styles.topGoalSaved} translate={false}>
                {formatMoney(topGoal.current_amount, (topGoal.currency_code ?? currencyCode) as CurrencyCode)}
              </Text>
              <Text style={styles.topGoalTarget} translate={false}>
                {' '}{translateUiString('of')} {formatMoney(topGoal.target_amount, (topGoal.currency_code ?? currencyCode) as CurrencyCode)}
              </Text>
            </Text>

            {/* The card's one action, labelled: opens the same add-savings
                sheet the goals list uses. */}
            <Pressable
              ph-label="home.top-goal-add"
              style={focusedHome ? [styles.topGoalAddBtn, styles.topGoalAddBtnOutlined] : styles.topGoalAddBtn}
              onPress={(e) => { e.stopPropagation(); addSavingsRef.current?.open(topGoal); }}
              accessible={true}
              accessibilityRole="button"
              accessibilityLabel={focusedHome ? `${translateUiString('Add to goal')}: ${topGoal.name}` : `${translateUiString('Add money to')} ${topGoal.name}`}
            >
              <Plus color={focusedHome ? '#34D399' : '#04140D'} size={18} strokeWidth={2.4} />
              {focusedHome
                ? <Text style={[styles.topGoalAddBtnText, styles.topGoalAddBtnTextOutlined]}>Add to goal</Text>
                : <Text style={styles.topGoalAddBtnText}>Add money</Text>}
            </Pressable>
          </Pressable>
        ) : null;

      case 'habitChange':
        return (
          <HabitChangeCard
            onOpenDetail={handleOpenHabitDetail}
            availablePerDay={allowanceUnavailable ? undefined : heroSafeToSpend}
            daysRemaining={activeRunwayState?.daysLeft ?? d.payCycleDaysRemaining ?? 30}
            currencyCode={currencyCode}
            focused={focusedHome}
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
            focused={focusedHome}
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
            style={focusedHome ? undefined : styles.homeClusterMember}
            focused={focusedHome}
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

      case 'categoryBudgets':
        return (
          <CategoryBudgetProgress
            budgets={d.categoryBudgets || []}
            currencySymbol={currencySymbol}
            currencyCode={currencyCode}
            summary={d.weeklyBudget}
            onEditPress={handleOpenBudgetModal}
            onEditCategory={handleEditBudgetCategory}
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

  // vNext first-use task. It wins the next-step slot (so nothing else competes) and is drawn inside the hero, directly
  // under the number (PlanHomeRow's beforeRow slot), above "Improve your plan" and the Wallet row, so a small screen
  // shows its title and button on arrival. Nothing else draws it.
  const firstUseCardElement = firstUseCardShown ? (
    <FirstMoneyActionCard
      mode={firstUse.mode}
      savedNotice={firstUse.savedNotice}
      action={firstUse.action}
      // Free Pro includes scanning: no allowance is counted while the pilot has this account, or is about to
      // (armed / still being read / eligible or not started whatever the start's outcome) - the label would
      // contradict "Every Pro feature is yours" a moment later.
      freeScansLabel={!scanAccess.isPro && !scanAccess.pilotMember && !holdUpsells && !firstUsePilotHold && (scanAccess.freeLeft ?? 0) > 0
        ? (scanAccess.freeLeft === 1 ? translateUiString('1 free scan left')
          : fillTokens(translateUiString('{count} free scans left'), { '{count}': String(scanAccess.freeLeft) }))
        : null}
      morningTimeLabel={formatReminderTime(MORNING_REMINDER.hour, MORNING_REMINDER.minute)}
      reminderBusy={firstUseReminderBusy}
      reminderAsk={firstUse.reminderAsk}
      reminderAnswered={firstUse.reminderAnswered}
      reminderTimeLabel={firstUseReminderTime}
      sourceAsk={acquisition.ask}
      onSource={acquisition.answer}
      onSourceSkip={acquisition.skip}
      onDoneShown={firstUse.markDoneShown}
      onScan={handleFirstUseScan}
      onManual={() => openLogSheet('first_use', 'first_use')}
      onSeeScanAccess={() => openPaywall('scanReceipts')}
      // The morning card sets its visible time in one tap; the done card lets the person pick one first.
      onSetReminder={() => { if (firstUse.mode === 'morning') commitFirstUseReminder(MORNING_REMINDER); else setFirstUseReminderOpen(true); }}
      onReminderNotNow={() => { void declineFirstUseReminder(); firstUse.answerReminder('not_now'); dismissSlot('first_money_action'); }}
      onOpenSettings={() => { void Linking.openSettings().catch(() => {}); }}
      // Hiding the morning card is an answer (it is the ask), so it is not shown again; hiding the task card is not.
      onDismiss={() => {
        if (firstUse.mode === 'morning') { void declineFirstUseReminder(); firstUse.answerReminder('not_now'); } else firstUse.dismiss();
        dismissSlot('first_money_action');
      }}
    />
  ) : null;
  // Scan-first card: an empty new account's one action, "Scan a bank screenshot", with typing as the quiet link.
  // The allowance is said before any screenshot is chosen (same rule as the first-use card's label).
  const scanFirstElement = scanFirstShown ? (
    <ScanFirstCard
      freeScansLabel={!scanAccess.isPro && !scanAccess.pilotMember && !holdUpsells && !firstUsePilotHold && (scanAccess.freeLeft ?? 0) > 0
        ? (scanAccess.freeLeft === 1 ? translateUiString('1 free scan left')
          : fillTokens(translateUiString('{count} free scans left'), { '{count}': String(scanAccess.freeLeft) }))
        : null}
      onScan={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        safeEmit(() => noteExpenseEntryPoint('home_daily_scan'));
        router.push('/scan-expenses' as Href);
      }}
      onManual={() => openLogSheet('home')}
      onDismiss={() => { scanFirstDismissal.dismiss(); dismissSlot('scan_first'); }}
    />
  ) : null;
  // Under the number, in this order: the existing-account line (one line, once, for an account that signed in on the Save
  // screen: it says why its own plan was kept), then the first-use card or the scan-first card. All are PlanHomeRow's beforeRow.
  const heroBeforeRow = (!editMode && !unavailableOnly && user?.id) || firstUseCardElement || scanFirstElement ? (
    <>
      {!editMode && !unavailableOnly && user?.id ? <ExistingAccountLine key={user.id} userId={user.id} focused={isFocused} /> : null}
      {firstUseCardElement}
      {scanFirstElement}
    </>
  ) : null;

  // The ring, its weekly line, Improve your plan and the wallet row. Inline at the top of the scroll on a phone;
  // the fixed left column on a wide screen (wideHome).
  // Hero Section — Wallet Balance + Safe-to-Spend. The ring pulses once when the first saved
  // expense or scan has just moved the number ("£33.28 → £30.10 a day" on the card under it);
  // the card is not part of the pulse.
  const heroBlock = (
    <View
      style={[styles.hero, (plan.status === 'ready' || plan.status === 'expired') && styles.planHero]}
      onLayout={(e) => setHeroBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
    >
      {/* New Balance Header implementation */}
      <BalanceHeader
        allowanceUnavailable={allowanceUnavailable}
        /* Edit mode: colour swatches right under the ring they recolour. */
        belowRing={editMode ? <HeroColorRow /> : <PlanHomeRow key={user?.id} plan={plan} onSetDate={() => { planDateOpenRef.current = true; setPlanDateOpen(true); }} beforeRow={heroBeforeRow} />}
        numberPulseStyle={heroPulseStyle}
        safeToSpend={heroSafeToSpend}
        weekly={heroWeekly}
        /* Monday only: how last week ended. The budget's week only (a plan or runway has its own). */
        lastWeek={heroFigure.source === 'budget' ? data.lastWeek ?? null : null}
        walletBalance={data.walletBalance}
        walletName={walletDisplayName}
        dailyBudget={dailyBudget}
        currencyCode={currencyCode}
        onEditWallet={handleEditWallet}
        onOpenAccount={handleOpenAccount}
        totalDebt={data.totalDebt}
        lockedInPots={data.totalLocked}
        yesterdayAllowance={activeRunwayState || planFigure ? undefined : data.yesterdayAllowance}
        /* Both sides of the trend arrow are plan-neutral (a plan never fakes a trend). */
        trendAllowance={activeRunwayState || planFigure ? undefined : data.trendAllowance}
        planLine={planFigure || allowanceUnavailable ? null : planLine}
        onPlanLinePress={handlePlanLinePress}
        isStretchMode={!planFigure && data.isStretchMode}
        stretchHorizonDays={data.stretchHorizonDays}
        stretchEndDate={data.stretchEndDate}
        stretchNeedsDate={data.stretchNeedsDate}
        onChooseStretchDate={handleChooseStretchDate}
        safeToSpendPages={safeToSpendPages}
        loggingStreak={loggingStreak}
        projectedTomorrowAllowance={heroFigure.projectedTomorrowAllowance}
        payCycleDaysRemaining={data.payCycleDaysRemaining}
        goalReserveLines={planFigure ? undefined : data.goalReserve?.lines}
        goalHoldTotal={planFigure ? null : resolveGoalHoldTotal({
          breakdown: data.allowanceDetail?.breakdown,
          goalReserve: data.goalReserve,
          isStretchMode: data.isStretchMode,
        })}
        zeroState={allowanceUnavailable ? null : planFigure ? heroFigure.zeroState : activeRunwayState ? runwayZeroState(activeRunwayState) : data.allowanceDetail?.zero ?? null}
        beforeBills={!!planFigure && plan.status === 'ready' && plan.beforeBills}
        onExplainAllowance={activeRunwayState || planFigure || allowanceUnavailable || !data.allowanceDetail ? undefined : handleExplainAllowance}
        /* The bills-line cohort (lib/featureFlags.ts, every account since 3 Nov 2026), and
           never over a runway or plan figure. */
        billsLine={isBillsLineShownFor(user?.created_at)
          ? Math.abs(data.allowanceDetail?.breakdown.rows.find(r => r.key === 'bills')?.amount ?? 0)
          : null}
        keptAsideLine={planFigure
          ? (isBillsLineShownFor(user?.created_at) && plan.status === 'ready' ? plan.keptAside ?? null : null)
          : data.allowanceDetail?.keptAside ?? null}
        /* Everyone can keep money aside: a plan saves to its plan, the regular figure to
           the profile. With no bills line, "£80 kept aside ›" carries the amount alone. */
        onOpenKeptAside={allowanceUnavailable ? undefined
          : planKeptAside ? handleOpenKeptAside
          : !activeRunwayState && !planFigure && data.allowanceDetail ? handleOpenKeptAside
          : undefined}
        onOpenBills={activeRunwayState || planFigure || allowanceUnavailable || !data.allowanceDetail ? undefined : handleOpenBills}
        onSetBudget={handleOpenBudgetModal}
        focused={focusedHome}
        focusedUntil={activeRunwayState ? activeRunwayState.runway.end_date : planFigure ? (plan.endDate || null) : null}
        runwayActive={!!activeRunwayState}
        onExplainRunway={activeRunwayState ? handleExplainRunway : undefined}
        onRetry={() => { refetch(); }}
        offline={!isOnline}
        loading={planStillLoading}
        leftAction={
          !editMode ? (
            <StashPressable
              style={styles.heroSideButton}
              onPress={() => {
                try { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); } catch {}
                setEditMode(true);
              }}
              accessible
              accessibilityRole="button"
              accessibilityLabel={translateUiString('Customize dashboard')}
              testID="dashboard-customize"
            >
              <SlidersHorizontal size={18} color="#9CA3AF" strokeWidth={2} />
            </StashPressable>
          ) : undefined
        }
        rightAction={focusedHome ? undefined : (
          <Pressable
            ph-label="home.reports"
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
        )}
      />

      {/* Catch-up check-ins (catchUpPilot): balance date and spending date, separately, under the summary. */}
      <CatchUpFreshnessLine rows={data.recentTransactions} refreshToken={data} onPress={openCatchUp} />

      {/* The ring's "of £X/day" caption now covers the daily-budget
          line, so only the windfall / stretch hints remain here. */}
      {focusedHome || planFigure || allowanceUnavailable ? null : data.todayWindfall > 0 ? (
        <Text style={styles.heroSubtext}>
          Includes <Text style={{ color: '#FBBF24', fontWeight: '700' }}>{formatMoney(data.todayWindfall, currencyCode)}</Text> windfall
        </Text>
      ) : data.incomeCadenceLabel ? (
        <Text style={styles.heroSubtext}>{data.incomeCadenceLabel}</Text>
      ) : null}
      {/* Money Stretch: one quiet, neutral line (never a filled button) directly under the hero and its hints. */}
      {moneyStretchOffer.row && !editMode && !allowanceUnavailable ? (
        <MoneyStretchRow row={moneyStretchOffer.row} currencyCode={currencyCode} onPress={moneyStretchOffer.pressRow} />
      ) : null}
      {refreshing && (
        <View style={styles.updatingContainer}>
          {/* B12 — branded coin-flip refresh spinner (all-2/Pull To Refresh) */}
          <CoinFlipSpinner />
          <Text style={styles.updatingText}>Updating...</Text>
        </View>
      )}
    </View>
  );

  // Pull to refresh. On a wide screen both columns have it, so the fixed number can be pulled too.
  const homeRefreshControl = (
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
        void plan.refresh();
        // These two are single-flighted (see their definitions), so a
        // burst of pulls can't stack duplicate edge-function calls.
        void fetchCashflowSummary(true).catch(() => {});
        void fetchNetWorth(true).catch(() => {});
        // Pull-to-refresh also regenerates the AI Whisper for Pro
        // users; a free user keeps today's insight, never a paywall.
        void aiWhisperRef.current?.fetchAIWhisper(true);
      }}
      tintColor="#10B981"
      colors={['#10B981']}
    />
  );

  const dashboardTree = (
    <BottomSheetModalProvider>
      <View style={[styles.container, wideHome && styles.wideContainer]}>
        {/* Photographs the user's own Stash Bot for the Home Screen widget when its look or stage changed; invisible. */}
        <WidgetBotArtist />
        {wideHome ? (
          // Unfolded foldable or iPad: the number, the wallet and Add expense stay put on the left while
          // everything else scrolls on the right. It only scrolls itself when the first-use card makes it taller.
          <ScrollView style={styles.wideLeft} contentContainerStyle={styles.wideLeftContent} refreshControl={homeRefreshControl} showsVerticalScrollIndicator={false} testID="home-wide-left">
            {heroBlock}
            <View style={styles.wideLeftSpacer} />
            <HomeAddExpenseFab docked editMode={editMode} firstUseCardMode={firstUseCardMode} scanFirstShown={scanFirstShown} onPress={handleOpenBottomSheet} />
          </ScrollView>
        ) : null}
        <ScrollView
          {...scrollViewport.scrollProps}
          style={styles.scrollView}
          contentContainerStyle={focusedHome ? [styles.content, styles.contentFocused] : styles.content}
            // Suspend scrolling while a widget is being dragged so the pan owns
            // the vertical axis (belt to activateAfterLongPress's suspenders).
            scrollEnabled={draggingIdJS === null}
            refreshControl={homeRefreshControl}
          >
            {/* First on the dashboard: we want everyone on the latest build. OTA
                can't reach a device already behind the store (runtimeVersion
                policy = appVersion), so this App Store check is the only path
                forward for those users. Renders nothing when up to date. */}
            <UpdateAvailableBanner />
            {/* Unavailable number: errors and money risks stay; the optional Pro asks go. */}
            {unavailableOnly ? null : (
              <>
            {focusedHome ? (
              // Focused Home: the Pro banner is the one optional status item.
              // Measured so the Plan Pro card and the tip's upgrade line yield.
              <View collapsable={false} onLayout={(e) => handleProBannerLayout(e.nativeEvent.layout.height)}>
                <AccessStatusBanner />
                <AccessFindingCard currency={currencyCode} />
                {/* One Pro message at a time: the free-Pro banner replaces the promo one. */}
                {isPilotPhase(access.phase) ? null : <PromoBanner />}
              </View>
            ) : (
              <>
                <AccessStatusBanner />
                <AccessFindingCard currency={currencyCode} />
                {/* One Pro message at a time: the free-Pro banner replaces the promo one. */}
                {isPilotPhase(access.phase) ? null : <PromoBanner />}
                {user ? <RemindersOffBanner userId={user.id} hidden={notifPromptVisible || inFirstDays} /> : null}
              </>
            )}
            {/* botOnboarding: the bot named at sign-up, asleep once Pro has ended. Renders nothing otherwise. */}
            <StashBotAsleepCard />
            {/* No plan Pro ask while the free-Pro answer is loading, being asked again, or about to open: a card that appears then vanishes is a second Pro message (P-G14). */}
            {user && !holdUpsells && (!focusedHome || (proBannerMeasured && !proBannerShown)) ? <PlanHomeSection key={user.id} planStatus={plan.status} /> : null}
              </>
            )}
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

            {/* Wide Home: the hero lives in the fixed left column instead (heroBlock). */}
            {wideHome ? null : heroBlock}

            {/* The AI insight is the second thing on the screen: right under what
                you can spend and what you have (the ring and the accounts above),
                before anything else. Pinned in the registry, so it has no place
                in the reorderable stack; hiding it is still the user's call. */}
            {/* Focused Home: ONE RunwayWidget instance, always mounted (it feeds the
                hero's runway figure). Active: the "Make your money last" card
                directly under the hero. No runway: collapsed, unless the setup card
                has won the next-step slot (then it shows here, with its X). */}
            {/* Placement note: the one instance must stay mounted in a single place (moving it would
                remount it and refetch), so the setup card shows here, above the tip, not after it. */}
            {focusedHome && user ? (
              <View
                style={activeRunwayState || (runwayReadFailed && !unavailableOnly) || runwaySetupInSlot ? undefined : styles.slotCollapsed}
                pointerEvents={unavailableOnly ? 'none' : 'auto'}
              >
                <RunwayWidget
                  userId={user.id}
                  onStateChange={setRunwaySnapshot}
                  refreshToken={data}
                  refreshing={refreshing}
                  compact
                  focused
                  onDismiss={runwaySetupInSlot ? dismissRunwaySetup : undefined}
                />
              </View>
            ) : null}

            {unavailableOnly ? null : (
              <>
            {!dashboardLayout.isHidden('aiWhisper') ? <View>{renderDashboardWidget('aiWhisper')}</View> : null}

            {/* FLAGSHIP: runway — "days of money left". Fixed directly under the
                balance hero for EVERY income mode, above the customisable
                stack, and deliberately unconditional: it is the one number the
                dashboard is built around, so it is not orderable, not hideable,
                and not mode-gated. (It is `fixedHero` in lib/dashboardWidgets,
                which is what keeps it out of the order/hidden sets and drops it
                from already-saved layouts.) The widget self-gates its own body:
                no runway yet => the empty-state card that starts one. */}
            {!focusedHome && user ? <RunwayWidget userId={user.id} onStateChange={setRunwaySnapshot} refreshToken={data} refreshing={refreshing} compact /> : null}

            {/* Retention: the same number, on the Home Screen. Dismissable,
                iOS 17+ only (the widget extension's floor), self-gating. */}
            {!focusedHome ? <HomeWidgetNudge ready={runwaySettled} onOpenHowTo={() => setWidgetHowToOpen(true)} /> : null}

            {/* Focused Home, Layer C: the single next-step card, right after the tip.
                Priority and rules live in lib/homeNextStep.ts. */}
            {slotEnabled ? (
              <View testID="home-next-step-slot">
                {slotMount.income_question ? (
                  <SlotItem id="income_question" winner={slotWinner} onContent={reportSlotContent}>
                    {renderDashboardWidget('incomeModeCatchUp')}
                  </SlotItem>
                ) : null}
                {slotWinner === 'plan_check' && slotMount.plan_check ? renderDashboardWidget('recalibrate') : null}
                {slotMount.friend_request ? (
                  <SlotItem id="friend_request" winner={slotWinner} onContent={reportSlotContent}>
                    <FriendsHomeSection
                      visible={isFocused && !checkBlockingDashboardModal(dashboardModalState) && slotWinner === 'friend_request'}
                      focused
                      onDismiss={() => dismissSlot('friend_request')}
                    />
                  </SlotItem>
                ) : null}
                {slotMount.reminders_off ? (
                  <SlotItem id="reminders_off" winner={slotWinner} onContent={reportSlotContent}>
                    <RemindersOffBanner
                      userId={user!.id}
                      hidden={notifPromptVisible || inFirstDays}
                      focused
                      active={slotWinner === 'reminders_off'}
                      onDismiss={() => dismissSlot('reminders_off')}
                    />
                  </SlotItem>
                ) : null}
                {slotMount.widget_tip ? (
                  <SlotItem id="widget_tip" winner={slotWinner} onContent={reportSlotContent}>
                    <HomeWidgetNudge
                      ready={runwaySettled && (data.recentTransactions ?? []).length > 0}
                      onOpenHowTo={() => setWidgetHowToOpen(true)}
                      focused
                    />
                  </SlotItem>
                ) : null}
                {slotMount.student_verification ? (
                  <SlotItem id="student_verification" winner={slotWinner} onContent={reportSlotContent}>
                    <StudentDiscountBanner focused />
                  </SlotItem>
                ) : null}
                {slotMount.habit_change ? (
                  <SlotItem id="habit_change" winner={slotWinner} onContent={reportSlotContent}>
                    {renderDashboardWidget('habitChange')}
                  </SlotItem>
                ) : null}
                {slotMount.budget_rebalance ? (
                  <SlotItem id="budget_rebalance" winner={slotWinner} onContent={reportSlotContent}>
                    {renderDashboardWidget('budgetRebalance')}
                  </SlotItem>
                ) : null}
                <>
                    {slotWinner === 'layout_offer' && slotMount.layout_offer ? (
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
                          onDismiss={() => {
                            modeLayoutNudge.dismiss();
                            dismissSlot('layout_offer');
                          }}
                          testID="dashboard-mode-layout-banner"
                          focused
                        />
                      </View>
                    ) : null}
                </>
              </View>
            ) : null}

            {/* Catch-up check-ins (catchUpPilot): one neutral row, never a card. It stands aside while the first-use
                or scan-first card owns a new account's attention. Renders nothing with the flag off. */}
            {catchUpNoticeAllowed({
              enabled: isCatchUpPilotEnabled(),
              focusedHome,
              editMode,
              unavailableOnly,
              slotWinner,
              firstUseOwners: [firstUseEligible, scanFirstEligible],
              holdUpsells,
              promptOpen: firstUseReminderOpen || notifPromptPending,
            }) ? <CatchUpReminderChangeNotice /> : null}
            <CatchUpHomeRow
              visible={catchUpRowAllowed({
                enabled: isCatchUpPilotEnabled(),
                focusedHome,
                editMode,
                unavailableOnly,
                slotWinner,
                firstUseOwners: [firstUseEligible, scanFirstEligible],
              })}
              onPress={openCatchUp}
            />

            {/* Compact shortcuts keep the dashboard's money overview in view. */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              directionalLockEnabled
              style={styles.heroLinkStrip}
              contentContainerStyle={styles.heroLinkRow}
            >
              {(focusedHome ? [
                ['/(tabs)/audit', 'Spending review & swaps', 'home.chip-spending-review'],
                ['/runway', 'Make money last', 'home.chip-make-money-last'],
                ['/money-plan', 'Money dates', 'home.chip-money-dates'],
                ['/split-bill', 'Split with housemates', 'home.chip-split-housemates'],
                ['/simulator', 'Try a what-if', 'home.chip-what-if'],
                ...(incomeMode === 'student' ? [['/student-support', 'Student support', 'home.chip-student-support']] as const : []),
              ] as const : [
                ['/(tabs)/audit', 'Spending review & swaps', undefined],
                ['/money-plan', 'Money dates', undefined],
                ['/split-bill', 'Split with housemates', undefined],
                ['/simulator', 'Try a what-if', 'home.chip-what-if'],
                ...(incomeMode === 'student' ? [['/student-support', 'Student support', undefined]] as const : []),
              ] as const).map(([href, label, chipPh]) => (
                <Pressable
                  key={href}
                  {...(chipPh ? { 'ph-label': chipPh } : {})}
                  accessibilityRole="button"
                  accessibilityLabel={translateUiString(label)}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                    router.push(href as Href);
                  }}
                  style={({ pressed }) => [styles.heroLinkChip, focusedHome && styles.heroLinkChipFocused, pressed && styles.heroLinkChipPressed]}
                >
                  <Text style={styles.heroLinkChipText}>{translateUiString(label)}</Text>
                </Pressable>
              ))}
            </ScrollView>

            {/* Budget rebalance is drawn inside the goal group below, not here. */}
            {!editMode && AUTOMATIC_WIDGET_IDS.filter(id => id !== 'budgetRebalance').map(id => <View key={id}>{focusedHome && FOCUSED_SLOT_WIDGET_IDS.includes(id) ? null : renderDashboardWidget(id)}</View>)}

            {/* The friend-request card, only while one waits. The Friends tile
                itself sits in the grid next to Split Bills; see the file. */}
            {!focusedHome && (<>{!editMode && (
              <FriendsHomeSection visible={isFocused && !checkBlockingDashboardModal(dashboardModalState)} />
            )}</>)}

            {/* One-time mode-aware layout offer. Only reachable by a non-salary
                user who already has a SAVED layout — we never reorder it for
                them, we ask. Hidden in edit mode so it can't overlap the
                edit chrome. */}
            {!focusedHome && modeLayoutNudge.shouldShow && !editMode && (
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
            {!editMode && (
              <>
                {/* Goal, budget rebalance and Shopping lists are one group: same
                    surface, 8pt apart, in that order. Rebalance and a hidden
                    card draw nothing and leave no gap. */}
                <View style={styles.homeCluster}>
                  {displayOrder.includes('topGoal') ? renderDashboardWidget('topGoal') : null}
                  {focusedHome ? null : renderDashboardWidget('budgetRebalance')}
                  {displayOrder.includes('shoppingLists') ? renderDashboardWidget('shoppingLists') : null}
                </View>

                {displayOrder
                  .filter((id) => !HOME_STACK_LEAD.includes(id))
                  .map((id) => {
                    const widgetEl = renderDashboardWidget(id);
                    if (!widgetEl) return null;
                    return (
                      <View key={id}>{widgetEl}</View>
                    );
                  })}
              </>
            )}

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
                {(dragOrder ?? arrangeHomeStack(dashboardLayout.order)).map((id) => {
                  const isGhost = dashboardLayout.isHidden(id);
                  const meta = getWidgetMeta(id);
                  // A retired widget (solonCall, family, ...) can never be listed or added.
                  if (!meta || meta.retired) return null;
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
                      onLockedPress={() => openPaywall(meta.proFeature ?? 'dashboard_widget')}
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
              <ScrollView
                horizontal
                directionalLockEnabled
                showsHorizontalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                style={styles.sectionHeaderActionsScroll}
                contentContainerStyle={styles.sectionHeaderActions}
              >
                <Pressable ph-label="home.add-money" style={[styles.importPillBtn, focusedHome && styles.importPillBtnFocused]} onPress={() => setAddCashVisible(true)} accessibilityRole="button" accessibilityLabel={focusedHome ? translateUiString('Add income') : 'Add money to your account'}>
                  <Wallet size={13} color="#10B981" />
                  <Text style={[styles.importBtnText, { color: '#10B981' }]}>{focusedHome ? 'Add income' : 'Add money'}</Text>
                </Pressable>
                {focusedHome ? null : (
                <>
                <Pressable ph-label="home.runway" style={styles.importPillBtn} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/runway' as Href); }} accessibilityRole="button" accessibilityLabel={t('runway_spending_row_title')} testID="dashboard-runway-pill">
                  <Timer size={13} color="#10B981" />
                  <Text style={[styles.importBtnText, { color: '#10B981' }]}>{t('runway_widget_title')}</Text>
                </Pressable>
                </>
                )}
                {/* Logging scanned transactions and analysing a statement both
                    take screenshots, so each pill names its outcome. Both Home
                    variants show both (ph-labels kept for continuity; the
                    entry-point enum is still 'home_daily_scan'). */}
                <Pressable ph-label="home.scan-today" style={[styles.importPillBtn, focusedHome && styles.importPillBtnFocused]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); safeEmit(() => noteExpenseEntryPoint(firstUseActive ? 'first_use' : 'home_daily_scan')); router.push((firstUseActive ? '/scan-expenses?from=first_use' : '/scan-expenses') as Href); }} accessibilityRole="button" accessibilityLabel={translateUiString('Scan transactions')} accessibilityHint={translateUiString('Scan screenshots of your bank app’s transactions')} testID="home-scan-transactions-pill">
                  <ScanLine size={13} color="#10B981" />
                  <Text style={[styles.importBtnText, { color: '#10B981' }]}>Scan transactions</Text>
                </Pressable>
                <Pressable ph-label="home.scan-statement" style={[styles.importPillBtn, focusedHome && styles.importPillBtnFocused]} onPress={handleOpenImportSheet} accessibilityRole="button" accessibilityLabel={translateUiString('Analyse statement')} accessibilityHint={translateUiString('Analyse a statement for your spending, budget and bills')} testID="home-analyse-statement-pill">
                  <Upload size={13} color="#9CA3AF" />
                  <Text style={styles.importBtnText}>Analyse statement</Text>
                </Pressable>
                <Pressable ph-label="home.add-debt" style={[styles.importPillBtn, focusedHome && styles.importPillBtnFocused]} onPress={handleOpenDebtSheet} accessibilityRole="button" accessibilityLabel="Add a debt to track">
                  <Plus size={13} color="#9CA3AF" />
                  <Text style={styles.importBtnText}>Debt</Text>
                </Pressable>
              </ScrollView>
            </View>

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
            {/* Half-width cards cannot grow with their text: hold them at the chrome cap so titles
                ("Subscriptions"), names and the bills link fit instead of clipping or breaking mid-word. */}
            <FontScaleCap max={CHROME_FONT_SCALE}>
            <View style={styles.grid}>
              {/* Monthly Budget Card — tappable to edit */}
              <Pressable ph-label="home.budget-card" style={[styles.card, styles.cardHalf]} onPress={() => setBudgetModalVisible(true)} accessible={true} accessibilityRole="button" accessibilityLabel={`${translateUiString('Monthly budget to spend:')} ${formatMoney(data.monthlyBudget, currencyCode)}${data.savingsMonthlyBudget > 0 ? `${translateUiString(', plus ')}${formatMoney(data.savingsMonthlyBudget, currencyCode)}${translateUiString(' set aside to savings')}` : ''}${focusedHome ? '' : `. ${translateUiString('Edit budget')}`}`}>
                <View style={styles.cardHeader}>
                  <Coins color="#10B981" size={24} strokeWidth={1.5} />
                  <Text style={styles.cardTitle}>Budget</Text>
                  <Pencil size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
                </View>
                {focusedHome && data.monthlyBudget <= 0 && data.savingsMonthlyBudget <= 0 ? (
                  <Text style={styles.cardEmptyStrong}>Not set</Text>
                ) : (
                  <>
                <Text style={styles.cardAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{formatMoney(data.monthlyBudget, currencyCode)}</Text>
                {data.savingsMonthlyBudget > 0 ? (
                  <Text style={[styles.cardLabel, { color: '#A7F3D0' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                    + {formatMoney(data.savingsMonthlyBudget, currencyCode)} to Savings
                  </Text>
                ) : (
                  <Text style={styles.cardLabel}>Monthly Limit</Text>
                )}
                  </>
                )}
                {focusedHome ? null : <Text style={styles.cardTapHint}>Edit budget</Text>}
              </Pressable>

              {/* The total opens all accounts; each balance is edited separately. */}
              <Pressable ph-label="home.balance-card" style={[styles.card, styles.cardHalf]} onPress={() => router.push('/connected-accounts')} accessible={true} accessibilityRole="button" accessibilityLabel={`${translateUiString('Total balance:')} ${formatMoney(data.totalBalance, currencyCode)}${focusedHome ? '' : translateUiString('. View accounts')}`}>
                <View style={styles.cardHeader}>
                  <Wallet color="#10B981" size={24} strokeWidth={1.5} />
                  <Text style={styles.cardTitle}>Total Balance</Text>
                  <ChevronRight size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
                </View>
                <Text style={[styles.cardAmount, { color: data.totalBalance < 0 ? '#EF4444' : '#FFFFFF' }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>
                  {formatMoney(data.totalBalance, currencyCode)}
                </Text>
                {focusedHome && data.totalLocked > 0 ? (
                  <Text style={styles.cardLabel} translate={false} numberOfLines={2}>
                    {`${walletDisplayName} ${formatMoney(data.walletBalance, currencyCode)} + ${translateUiString('pots')} ${formatMoney(data.totalLocked, currencyCode)}`}
                  </Text>
                ) : (
                  <Text style={styles.cardLabel}>
                    {data.totalDebt > 0 ? 'Accounts + savings − debt' : 'Accounts + savings'}
                  </Text>
                )}
                {focusedHome ? null : <Text style={styles.cardTapHint}>View accounts</Text>}
              </Pressable>

              {/* Locked in Pots Card — tappable to navigate to Pots. Pots is
                  UNPROVEN (lib/featureGates), so the tile only appears when
                  pots are back in nav OR the user already has money locked in
                  one — never hide money a user can see nowhere else. */}
              {(isFeatureInNav('pots') || data.totalLocked > 0) ? (
                <Pressable ph-label="home.pots-card" style={[styles.card, styles.cardHalf]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/spending'); }} accessible={true} accessibilityRole="button" accessibilityLabel={`${translateUiString('Locked in pots:')} ${formatMoney(data.totalLocked, currencyCode)}${focusedHome ? '' : translateUiString('. Tap to view pots')}`}>
                  <View style={styles.cardHeader}>
                    <Lock color="#10B981" size={24} strokeWidth={1.5} />
                    <Text style={styles.cardTitle}>In Pots</Text>
                    <ChevronRight size={12} color="#4B5563" style={{ marginLeft: 'auto' }} />
                  </View>
                  <Text style={styles.cardAmount} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5}>{formatMoney(data.totalLocked, currencyCode)}</Text>
                  <Text style={styles.cardLabel}>Locked Away</Text>
                  {focusedHome ? null : <Text style={styles.cardTapHint}>Tap to view</Text>}
                </Pressable>
              ) : null}

              {/* Goals Card — tappable to navigate to Goals. Focused Home hides it
                  while the Top goal card shows the same goal. */}
              {focusedHome && topGoal && displayOrder.includes('topGoal') ? null : (
              <Pressable ph-label="home.goals-card" style={[styles.card, styles.cardHalf]} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/goals'); }} accessible={true} accessibilityRole="button" accessibilityLabel={goals.length > 0 ? translateUiString('Goals: {name} at {percent}%').replace('{name}', goals[0].name).replace('{percent}', goals[0].percentage.toFixed(0)) : focusedHome ? translateUiString('Goals: No goals yet') : 'Goals: No goals yet. Tap to create one'}>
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
                ) : focusedHome ? (
                  <Text style={styles.cardEmptyMuted}>No goals yet</Text>
                ) : (
                  <>
                    <Text style={styles.cardAmount}>--</Text>
                    <Text style={styles.cardLabel}>No goals yet</Text>
                    <Text style={styles.cardTapHint}>Tap to create</Text>
                  </>
                )}
              </Pressable>
              )}

              {/* Activity Card — tappable to view activity */}
              <Pressable
                ph-label="home.activity-card"
                style={[styles.card, styles.cardHalf]}
                onPress={() => setActivityModalVisible(true)}
                accessible={true}
                accessibilityRole="button"
                accessibilityLabel={
                  feedLoading
                    ? 'Loading recent activity'
                    : feedError
                      ? (focusedHome ? translateUiString('Activity unavailable') : 'Activity unavailable. Tap to retry')
                      : activities.length === 0
                        ? (focusedHome ? translateUiString('Nothing logged yet') : 'No recent activity. Tap to view')
                        : translateUiString(focusedHome ? 'Recent activity: {descriptions}' : 'Recent activity: {descriptions}. Tap to view').replace('{descriptions}', activities.slice(0, 2).map((a) => a.description).join(', '))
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
                    {focusedHome ? null : <Text style={styles.cardTapHint}>Tap to retry</Text>}
                  </>
                ) : activities.length === 0 ? (
                  focusedHome ? (
                    <Text style={styles.cardEmptyMuted}>Nothing logged yet</Text>
                  ) : (
                  <>
                    <Text style={styles.cardLabel}>No recent activity</Text>
                    <Text style={styles.cardTapHint}>Tap to view</Text>
                  </>
                  )
                ) : (
                  <View style={styles.transactions}>
                    {activities.slice(0, 2).map((activity) => (
                      <View key={activity.id} style={[styles.transaction, stackActivityRows && styles.transactionStacked]}>
                        <Text style={[styles.transactionDesc, stackActivityRows && styles.transactionDescStacked]} numberOfLines={2}>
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
                  focused={focusedHome}
                />
                <Pressable
                  ph-label="home.bills"
                  onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); router.push('/obligations' as Href); }}
                  style={styles.seeAllBillsLink}
                  accessibilityRole="button"
                  accessibilityLabel={translateUiString('See all bills & subscriptions')}
                >
                  <Text style={[styles.seeAllBillsText, { flexShrink: 1, textAlign: 'center' }]}>{translateUiString('See all bills & subscriptions')}</Text>
                  <ChevronRight size={12} color="#4B5563" />
                </Pressable>
              </View>

              {/* Split Bills Card — taps through to /split-bill where the user
                  can create new bills or open one to mark paid. Hidden while
                  splitBill is out of nav (lib/featureGates); existing bills
                  stay reachable at the route. */}
              <SplitBillCard userId={user?.id} currencyCode={currencyCode} focused={focusedHome} />

              {/* Friends beside Split Bills: they're who you split with. */}
              <FriendsHomeCard focused={focusedHome} />

              {/* Money Profile — compact entry to the full archetype / baselines
                  / drift screen (replaces the old full-width card). Hidden
                  while moneyPersonality is out of nav (lib/featureGates); the
                  screen itself still works for anyone who reaches it. */}
              {isFeatureInNav('moneyPersonality') ? (
                <MoneyProfileTile ph-label="home.money-profile" onPress={handleOpenMoneyProfile} />
              ) : null}
            </View>
            </FontScaleCap>

            {focusedHome ? null : <StudentDiscountBanner />}
              </>
            )}

            {/* Cold start: the cards under the hero appear together, once they have stopped moving. */}
            {wideHome || editMode ? null : (
              <SettleCover
                ready={homeBelowHeroSettled}
                top={heroBottom ?? Dimensions.get('window').height * 0.55}
                color={styles.container.backgroundColor}
              />
            )}
          </ScrollView>

          <PlanHomeDateSheet
            key={user?.id}
            plan={plan}
            visible={planDateOpen}
            onClose={() => { planDateOpenRef.current = false; setPlanDateOpen(false); }}
            onDateSaved={refetch}
          />

          {/* vNext first-use reminder: time visible, one action, permission only after the tap. */}
          <ReminderChoiceSheet
            visible={firstUseReminderOpen}
            busy={firstUseReminderBusy}
            onClose={() => setFirstUseReminderOpen(false)}
            onSet={commitFirstUseReminder}
            initialTime={firstUse.existingReminder ?? storedReminder?.time ?? null}
            initialSchedule={storedReminder?.schedule ?? null}
          />

          {/* Catch-up check-ins (catchUpPilot): the sheet. A direct child of the screen root, outside the scroll view. */}
          <CatchUpSheet
            rows={data?.recentTransactions ?? []}
            scanAccess={{
              loading: scanAccess.loading,
              canScan: scanAccess.canScan,
              freeLeft: scanAccess.freeLeft,
              isPro: scanAccess.isPro,
              pilotMember: scanAccess.pilotMember,
            }}
            reminderAllowed={!inQuietDays && firstUseEligible === false && !firstUseReminderOpen && !firstUse.existingReminder && firstUse.reminderAnswered === null && !firstUse.reminderOff}
            summary={tourHero
              ? { label: tourHero.weekly ? 'Weekly Safe to Spend' : 'Daily Safe to Spend', amount: formatMoney(tourHero.amount, currencyCode) }
              : 'updating'}
            onTypeSpend={handleOpenBottomSheet}
            onUpdateBalance={handleEditWallet}
            onImportStatement={handleCatchUpImport}
            onSetReminder={() => setFirstUseReminderOpen(true)}
          />

          {/* One persistent, labelled action for daily logging. Not while the first-use card shows, in any mode: this button
              sat on top of its buttons, links and source chips, and every mode of the card has its own way to add spending. */}
          {wideHome ? null : <HomeAddExpenseFab editMode={editMode} firstUseCardMode={firstUseCardMode} scanFirstShown={scanFirstShown} onPress={handleOpenBottomSheet} />}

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
          {/* Debt Bottom Sheet — parallel to Add Transaction. */}
          <DebtBottomSheet ref={debtSheetRef} onDebtAdded={handleDebtAdded} currencySymbol={currencySymbol} currencyCode={currencyCode} />
          <SolonImpulseModal
            visible={solonImpulseVisible}
            onClose={() => setSolonImpulseVisible(false)}
            currencySymbol={currencySymbol}
            currencyCode={currencyCode}
          />

          {/* Bank Import Modal */}
          <Modal
            visible={importModalVisible}
            animationType="slide"
            presentationStyle="pageSheet"
            onRequestClose={() => setImportModalVisible(false)}
            onDismiss={runAfterImportClose}
          >
            <View style={{ flex: 1, backgroundColor: '#111827' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'flex-end', padding: 16, paddingTop: 20 }}>
                <Pressable onPress={() => setImportModalVisible(false)} style={{ padding: 8 }}>
                  <Text style={{ color: '#10B981', fontSize: 16, fontWeight: '600' }}>Close</Text>
                </Pressable>
              </View>
              <BankImportScreen onScanTransactions={handleImportScanTransactions} />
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
            onRecorded={() => refetchFeed()}
          />

          {/* Add Cash Modal — surfaced from the "Your money" header and transaction sheet */}
          <AddCashModal
            visible={addCashVisible}
            onClose={() => setAddCashVisible(false)}
            currencySymbol={currencySymbol}
            currencyCode={currencyCode}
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
              setBudgetFocusCategory(null);
              recalibrateOpenedBudget.current = false;
            }}
            initialCategory={budgetFocusCategory}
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
            proposalCheck={budgetProposal?.check}
            goals={goals}
          />

          {/* Subscription Toast */}
          <SubscriptionToast
            visible={subToastVisible}
            merchantName={detectedSub?.merchant || ''}
            amount={detectedSub?.amount ?? 0}
            cycle={detectedSub?.suggestedCycle ?? 'monthly'}
            currencyCode={currencyCode}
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
              currencySymbol={currencySymbol}
              hero={tourHero}
              onLogSpend={handleTourLogSpend}
              onClose={handleTourClose}
            />
          )}

          {/* What's New — per-release carousel, re-fires on every app version bump */}
          {whatsNewSlides && (
            <FeatureTourModal
              visible
              slides={whatsNewSlides}
              currencySymbol={currencySymbol}
              hero={tourHero}
              onLogSpend={handleWhatsNewLogSpend}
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

          {/* One-time "How should Solon talk to you?" card */}
          <CoachStylePrompt
            mode="prompt"
            visible={coachPromptVisible}
            value={coachLevel}
            saving={coachSaving}
            onChoose={handleCoachPromptChoose}
            onDismiss={handleCoachPromptDismiss}
          />

          {/* One-time "3 free scans" announcement for free accounts */}
          <ScanGiftPopup
            visible={scanGiftVisible}
            variant={scanGiftContent.variant}
            remaining={scanGiftContent.remaining}
            cap={scanGiftContent.cap}
            onUse={handleScanGiftUse}
            onDismiss={handleScanGiftDismiss}
          />

          {/* Once per store release: "A new version of Stash is ready" (behind every other prompt) */}
          <SoftUpdatePrompt
            visible={softUpdateVisible}
            onUpdate={handleSoftUpdateGo}
            onDismiss={closeSoftUpdate}
          />

          {/* Once per Terms change: "We've updated our Terms" */}
          <TermsUpdatedNotice
            visible={termsNoticeVisible}
            onReadTerms={handleReadTerms}
            onDismiss={closeTermsNotice}
          />

          {/* "Why this number" — in-tree overlay at the screen root (see
              components/SafeToSpendWhySheet.tsx). */}
          <SafeToSpendWhySheet
            visible={whySheetOpen}
            onClose={() => setWhySheetOpen(false)}
            breakdown={data?.allowanceDetail?.breakdown ?? null}
            currencyCode={currencyCode}
            weekly={heroWeekly}
            plansSupported={!!data?.planDetail?.supported && !activeRunwayState && !runwayUnavailable
              && (data.planDetail.allowanceWithoutPlans > 0)}
            focused={focusedHome}
            heldForGoals={focusedHome && data && !planFigure
              ? resolveGoalHoldTotal({
                  breakdown: data.allowanceDetail?.breakdown,
                  goalReserve: data.goalReserve,
                  isStretchMode: data.isStretchMode,
                })
              : null}
            upcomingBill={focusedUpcomingBill}
            hint={focusedWhyHint}
            keptAside={data?.allowanceDetail?.keptAside ?? 0}
            keptAsideCovered={data?.allowanceDetail?.keptAsideCovered ?? null}
            onChangeKeptAside={() => setKeptAsideOpen(true)}
          />

          {/* "£700 for bills ›" opens this: the bills the figure counts, nothing else. */}
          <BillsSheet
            visible={billsSheetOpen}
            onClose={() => setBillsSheetOpen(false)}
            breakdown={data?.allowanceDetail?.breakdown ?? null}
            currencyCode={currencyCode}
            onExplainAllowance={handleExplainAllowance}
            keptAside={data?.allowanceDetail?.keptAside ?? 0}
            keptAsideCovered={data?.allowanceDetail?.keptAsideCovered ?? null}
            onChangeKeptAside={() => setKeptAsideOpen(true)}
          />

          {/* Mounted only while open, so each open starts from the saved amount. */}
          {keptAsideOpen ? <KeptAsideSheet
            visible
            onClose={() => setKeptAsideOpen(false)}
            current={planKeptAside ? plan.keptAside ?? 0 : data?.allowanceDetail?.keptAside ?? 0}
            currencyCode={currencyCode}
            preview={planKeptAside ? planPreviewKeptAside : previewKeptAside}
            onSave={handleSaveKeptAside}
          /> : null}

          {/* Mounted only while open, so each open starts with nothing chosen. */}
          {moneyDateOpen ? <MoneyDateSheet
            visible
            onClose={() => setMoneyDateOpen(false)}
            userId={user?.id}
            onSaved={() => { refetch(); }}
          /> : null}

          {/* Money Stretch "Make it last": automatic and rare; mounted only while an offer is held. */}
          {moneyStretchOffer.sheet ? <MakeItLastSheet
            model={moneyStretchOffer.sheet.model}
            currencyCode={currencyCode}
            isOnline={isOnline}
            accepting={moneyStretchOffer.sheet.accepting}
            notice={moneyStretchOffer.sheet.notice}
            outcome={moneyStretchOffer.sheet.outcome}
            planDate={moneyStretchOffer.sheet.planDate}
            onAccept={moneyStretchOffer.accept}
            onNotNow={moneyStretchOffer.notNow}
            onReviewBills={moneyStretchOffer.reviewBills}
            onReviewKeptAside={moneyStretchOffer.reviewKeptAside}
          /> : null}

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
      ph-label="home.card-alert"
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
          ph-label="home.card-alert-dismiss"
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
  // Wide Home: a fixed column for the number beside the scrolling one.
  wideContainer: { flexDirection: 'row' },
  wideLeft: { width: 380, flexGrow: 0, borderRightWidth: StyleSheet.hairlineWidth, borderRightColor: '#1F2937' },
  wideLeftContent: { flexGrow: 1, padding: 20, gap: 12 },
  // Add expense sits at the foot of the column, under the thumb, wherever the hero ends.
  wideLeftSpacer: { flexGrow: 1 },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Bottom room (worked out from the button and dock styles, E1 25 Oct): the floating Add expense button (components/plan/HomeAddExpenseFab.tsx)
  // is 56pt tall at bottom: 30, so the last card must clear 86pt; the tab bar is a sibling BELOW the scene, and
  // only the Stash Bot's head overhangs it (18pt). 100pt clears both with room to spare. A first-use card hides the button
  // in every mode (each has its own expense entry); with the card gone the button is back, and the last widget scrolls
  // clear of its corner; __tests__/homeFirstUseFab.test.tsx pins the numbers.
  content: {
    padding: 20,
    paddingBottom: 100,
  },
  // Focused Home: the same 86pt, with a full row of air under the last card.
  contentFocused: {
    paddingBottom: 124,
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
  planHero: { paddingVertical: 0, marginBottom: 0 },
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
  heroSubtext: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
  },
  // Bleeds to the screen edges (like alertCarousel) so the chips scroll edge to
  // edge while heroLinkRow's padding lines the first one up with the cards.
  heroLinkStrip: {
    marginTop: -4,
    marginBottom: 20,
    marginHorizontal: -20,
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
  heroLinkChipFocused: {
    minHeight: 44,
    justifyContent: 'center',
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
    paddingHorizontal: 12,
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
    gap: 8,
  },
  // Large text (see ACTIVITY_STACK_ABOVE): name over amount.
  transactionStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 2,
  },
  transactionDescStacked: {
    flex: 0,
    alignSelf: 'stretch',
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
    flexShrink: 0,
    fontFamily: 'Inter_600SemiBold',
  },
  transactionNegative: {
    color: '#EF4444',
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
  // Spacing between the goal, Rebalance and Shopping lists is the group's job
  // (homeCluster), so the cards carry no margin of their own.
  topGoalCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 16,
  },
  homeCluster: {
    gap: 8,
    marginBottom: 20,
  },
  homeClusterMember: {
    marginBottom: 0,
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  topGoalEmoji: {
    fontSize: 21,
    lineHeight: 26,
  },
  topGoalName: {
    flex: 1,
    minWidth: 0,
    fontSize: 16.5,
    color: '#FFFFFF',
    fontFamily: 'Inter_700Bold',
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
  topGoalAmounts: {
    marginBottom: 16,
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
    minHeight: 48,
    borderRadius: 12,
    backgroundColor: '#10B981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  topGoalAddBtnOutlined: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#10B981',
  },
  topGoalAddBtnTextOutlined: {
    color: '#34D399',
  },
  topGoalAddBtnText: {
    fontSize: 15,
    color: '#04140D',
    fontFamily: 'Inter_700Bold',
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
  importPillBtnFocused: {
    minHeight: 44,
    paddingHorizontal: 14,
  },
  // Focused Home: a next-step candidate that is not the winner. Mounted so it
  // can check its own eligibility, but takes no room and is not reachable.
  slotCollapsed: {
    height: 0,
    overflow: 'hidden',
  },
  cardEmptyStrong: {
    marginTop: 4,
    fontSize: 22,
    lineHeight: 32,
    fontWeight: '600',
    color: '#E5E7EB',
    fontFamily: 'Inter_600SemiBold',
  },
  cardEmptyMuted: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 20,
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
  },
  importBtnText: {
    fontSize: 12,
    color: '#9CA3AF',
    fontFamily: 'Inter_400Regular',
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
});

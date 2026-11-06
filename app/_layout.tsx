// Sentry is initialized eagerly by index.js before Expo Router loads routes.
import { SENTRY_DSN, captureFatal } from '../lib/sentry';
import '../lib/web/bottomSheetShim';
import '../lib/i18n/alertTranslator';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, Inter_900Black, useFonts } from '@expo-google-fonts/inter';
import { JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { DarkTheme, DefaultTheme, ThemeProvider } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { Stack, router, useGlobalSearchParams, usePathname, type Href } from 'expo-router';
import { isSolonCallMounted } from '@/lib/solonCallRoute';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Linking, Platform, View } from 'react-native';
import { UsernamePromptHost } from '../components/UsernamePromptHost';
import { InvitesBanner } from '../components/InvitesBanner';
import { GoalInviteCard } from '../components/GoalInviteCard';
import { presentGoalInviteCard } from '../lib/goalInviteStore';
import { GOAL_SAVING_REMINDER_TYPE, goalSavingReminderPath, goalSavingReminderRoute } from '../lib/goalPlanReminders';
import { PENDING_INVITE_KEY } from './join-goal/[code]';
import { PENDING_SPLIT_INVITE_KEY } from './join-split/[code]';
import { parseInviteUrl } from '../lib/inviteLinks';
import { getPendingWebAuditCode, parseWebAuditUrl, setPendingWebAuditCode } from '../lib/webAudit';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PostHogProvider } from 'posthog-react-native';
import { posthog } from '../lib/posthog';
import {
  clearQuickExpenseOpenRequest,
  noteQuickExpenseOpen,
  requestQuickExpenseOpen,
  subscribeToQuickExpenseRequests,
} from '../lib/quickExpenseEvents';
import {
  clearQuickSubscriptionOpenRequest,
  requestQuickSubscriptionOpen,
  subscribeToQuickSubscriptionRequests,
} from '../lib/quickSubscriptionEvents';

import { NewBadgeModal } from '../components/achievements/NewBadgeModal';
import { LaunchTakeovers } from '../components/UsernameGateHost';
import { PendingReferralRedemptionHost } from '../components/referral/PendingReferralRedemptionHost';
import { useAppTheme, useAppThemeReady } from '../lib/theme/appTheme';
import { AnimatedSplashScreen, SPLASH_QUICK_MS, SPLASH_TOTAL_MS } from '../components/AnimatedSplashScreen';
import { markFullSplashSeen, readSplashMode } from '../lib/splashPrefs';
import { ExpenseLoggedToast } from '../components/ExpenseLoggedToast';
import { FeedbackPromptHost } from '../components/FeedbackPromptCard';
import { BiometricVault, useVaultUnlocked } from '../components/BiometricVault';
import { QuickExpenseModal } from '../components/QuickExpenseModal';
import { CatchUpHomeController } from '../components/catchUp/CatchUpHomeController';
import { PlanDaySheet } from '../components/PlanDaySheet';
import { ComebackSheet } from '../components/ComebackSheet';
import { BalanceCheckInModal } from '../components/BalanceCheckInModal';
import { QuickSubscriptionModal } from '../components/QuickSubscriptionModal';
import { scheduleAppRatingNotification, scheduleWeeklySummaryNotification } from '../lib/notificationService';
import { runEnvCheck } from '../lib/envCheck';
import {
  initInstallAttribution,
  recordCodeTouch,
  recordDeepLinkTouch,
  syncAttributionToProfile,
} from '../lib/installAttributionCapture';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { OfflineBanner } from '../components/OfflineBanner';
import { UpdateAvailableBanner } from '../components/UpdateAvailableBanner';
import { openStoreListing } from '../lib/appUpdate';
import { AuthTimeoutBanner } from '../components/AuthTimeoutBanner';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { BiometricUnlockProvider, useBiometricUnlock } from '../context/BiometricUnlockContext';
import { useInAppChatNotifier } from '../hooks/useInAppChatNotifier';
import { useInFirstDays } from '../hooks/useInFirstDays';
import { isVaultQuietStart } from '../lib/vaultLockPolicy';
import { CurrencyProvider } from '../context/CurrencyContext';
import { IncomeModeProvider } from '../hooks/useIncomeMode';
import { LanguageProvider } from '../context/LanguageContext';
import { NetworkProvider } from '../context/NetworkContext';
import { openGlobalPaywall, ProStatusProvider } from '../context/ProStatusContext';
import { AccessProvider } from '../context/AccessContext';
import { AccessLandingArrivalHost } from '../components/access/AccessLandingArrivalHost';
import { RegionProvider } from '../context/RegionProvider';
import { GoalsProvider } from '../hooks/useGoals';
import { startShakeDetector, stopShakeDetector, onShake } from '../lib/shakeDetector';
import { getShakeEnabled, onShakeEnabledChange } from '../lib/shakePrefs';
import { restoreDeadLetterOnNewBuild, startAutoSync } from '../lib/offlineQueue';
import { recoverInterruptedExpenseJourneys } from '../lib/expenseJourney';
import { currentAppVersion } from '../lib/whatsNew';
import { maybeRequestReview, openReviewFlow } from '../lib/reviewPrompt';
import { redeemPendingReferral, captureReferralFromDeepLink } from '../lib/referral';
import { syncProfileTimezone } from '../lib/timezoneSync';
import { supabase } from '../lib/supabase';
import { canUseSolonCall } from '../lib/subscription';
import { Analytics, screen as trackScreen } from '../lib/analytics';
import { createScreenTimer } from '../lib/screenTimer';
import { setCurrentRoute } from '../lib/currentRoute';
import { createDeepLinkDeduper, parseDeepLinkAttribution } from '../lib/deepLinkAttribution';
import { emitHourlyHoursPrompt } from '../lib/hourlyPayPromptEvents';
import {
  clearBalanceCheckInOpenRequest,
  requestBalanceCheckInOpen,
  subscribeToBalanceCheckInRequests,
} from '../lib/balanceCheckInEvents';
import type { CheckInSource } from '../lib/balanceCheckIn';
import {
  createResponseHandler,
  forwardTapDeps,
  type ResponseHandler,
  type TapDeps,
} from '../lib/notificationTap';
import { isCatchUpPilotEnabled } from '../lib/featureFlags';
import { useCatchUpReminderSync } from '../hooks/useCatchUpReminderSync';
import { CATCHUP_FALLBACK_URL, catchUpRouteTarget } from '../lib/catchUpDeepLink';
import { trackCatchUpReminderTap } from '../lib/catchUpTelemetry';
import { refreshScanAllowance } from '../lib/scanAllowance';
import { registerDeviceMarket, syncAnalyticsTraits } from '../lib/analyticsTraits';
import { friendsRoute } from '../lib/friendsTracking';
import { POSTHOG_AUTOCAPTURE_OPTIONS } from '../lib/posthogAutocapture';
import "../global.css";
// Full deep-link URL (incl. the recovery token fragment) for the password-reset
// flow. Stashed here because the `url` event can fire before the reset-password
// screen mounts; the screen reads + clears this key. See (auth)/reset-password.
export const PENDING_RECOVERY_KEY = 'pending_recovery_url';
// Same contract for the signup-confirmation link ((auth)/confirm-email): the
// `url` event can fire before that screen mounts, so the raw URL (tokens in
// its hash/query) is stashed here and read + cleared by the screen.
export const PENDING_CONFIRM_KEY = 'pending_confirm_email_url';

// Show incoming push notifications as foreground banners (in-app toast)
// so users see goal-chat messages, card alerts, etc. without having to
// background the app. Without this handler, Expo silently drops the alert
// when the app is in the foreground.
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowAlert: true, // legacy SDK compatibility — superseded by Banner/List on SDK 51+
    }),
  });
}

// Backstop so the splash overlay never traps the UI if `runOnJS(onFinish)` is
// dropped on a native cold-start (bug-244). Derived from the splash's own
// runtime (+650ms headroom) so retuning SPEED in AnimatedSplashScreen keeps
// this correct automatically.
const SPLASH_FALLBACK_MS = SPLASH_TOTAL_MS + 650;

/**
 * Discriminated union of `data.type` payloads sent by our push notifications.
 * Edge functions that schedule pushes must emit `data.type` matching one of
 * these variants so the client can route the tap deterministically.
 *
 * - `card_due` — sent by `notify-card-payments` for upcoming credit-card
 *   payment dates. Deep-links to `/credit-card/<accountId>`.
 * - `card_alert` — sent by `notify-card-alerts` for proactive smart alerts
 *   (utilization threshold crossed, subscription price increase, overdue
 *   payment). Regardless of `alertType`, taps deep-link to
 *   `/credit-card/<accountId>` (same pattern as `card_due`) so the user
 *   lands on the relevant card detail screen.
 * - `large_transaction` — sent by `notify-large-transaction`. Carries a
 *   `transaction_id`; no deep-link target today, surfaced opportunistically.
 * - `goal_payout` / `goal_payout_cancelled` — sent by `notify-goal-payout`.
 *   Carries `request_id` + `goal_id`.
 * - `obligation_due` — local notification for upcoming bill payments.
 *   Deep-links to `/obligations`.
 * - `lifecycle` — sent by the `lifecycle-push` edge function (growth plan §6
 *   D0–D14 drip). Carries a `touch` id (for analytics) and a `target` that
 *   maps to a route (solon/audit/atlas/weekly/dashboard).
 */
type CardAlertType = 'utilization' | 'sub_price_increase' | 'overdue_payment';

type NotificationData =
  | { type: 'access_period'; kind?: string; grant_id?: string }
  | { type: 'card_due'; accountId: string; leadDays: number }
  | { type: 'card_alert'; alertType: CardAlertType; accountId: string }
  | { type: 'large_transaction'; transaction_id: string }
  | { type: 'goal_payout'; request_id: string; goal_id: string }
  | { type: 'goal_payout_cancelled'; request_id: string; goal_id: string }
  | { type: 'goal_invite'; invite_id: string; goal_id: string }
  // Sent by notify-split-bill-invite. `invite_code` is the bill's join code —
  // optional because pushes queued by older function versions omitted it.
  | { type: 'split_bill_invite'; bill_id: string; invite_code?: string }
  // Payment proofs, sent by splitbill-submit-proof (a debtor says they paid)
  // and splitbill-mark-paid (the creditor confirmed or rejected that proof).
  | { type: 'split_bill_proof'; bill_id: string; participant_id: string }
  | { type: 'split_bill_settled'; bill_id: string }
  | { type: 'split_bill_proof_rejected'; bill_id: string }
  // Daily settle-up nudges from notify-split-reminder. Debtor lands on the
  // bill (settle sheet). Creator lands on the person screen, where Send
  // reminder already lives.
  | { type: 'split_bill_owed'; bill_id: string; participant_id?: string }
  | { type: 'split_bill_chase'; bill_id: string; participant_id?: string }
  // Once-per-store-version nudge from notify-app-update. Opens the App Store.
  | { type: 'app_update'; store_version?: string }
  | { type: 'friend_request'; request_id: string }
  | { type: 'friend_accepted'; request_id: string }
  | { type: 'goal_chat_message'; goal_id: string }
  | { type: 'obligation_due'; obligationId: string; leadDays: number }
  | { type: 'solon_flag'; transactionId: string }
  | { type: 'lifecycle'; touch: string; target: string }
  | { type: 'promo_expiry'; phase: 't3' | 't1' }
  | { type: 'personality_drift'; drift_id: string; aspect: string }
  | { type: 'atlas_checkin'; checkin_id: string; target?: string }
  // Bundled "time to record your savings" push from goal-saving-reminders. goalIds is a
  // hint only (lib/goalPlanReminders decides: one id opens that goal, several open the list).
  | { type: 'goal_saving_reminder'; goalIds?: string[]; periodKey?: string }
  // Family was retired on 28 Oct 2026. Pushes still queued by the server
  // functions (until they are deleted) open Home instead of a dead route.
  | { type: 'family_monitor' | 'family_link' | 'family_chore'; link_id?: string; chore_id?: string; event?: string };

function isNotificationData(value: unknown): value is NotificationData {
  if (!value || typeof value !== 'object') return false;
  const v = value as { type?: unknown };
  return typeof v.type === 'string';
}

function isCardDueData(value: NotificationData): value is Extract<NotificationData, { type: 'card_due' }> {
  return value.type === 'card_due'
    && typeof (value as { accountId?: unknown }).accountId === 'string'
    && (value as { accountId: string }).accountId.length > 0;
}

function isCardAlertData(value: NotificationData): value is Extract<NotificationData, { type: 'card_alert' }> {
  if (value.type !== 'card_alert') return false;
  const v = value as { accountId?: unknown; alertType?: unknown };
  const validAlertTypes: readonly CardAlertType[] = [
    'utilization',
    'sub_price_increase',
    'overdue_payment',
  ];
  return typeof v.accountId === 'string'
    && (v.accountId as string).length > 0
    && typeof v.alertType === 'string'
    && validAlertTypes.includes(v.alertType as CardAlertType);
}

function navigateToCreditCard(accountId: string): void {
  try {
    router.push(`/credit-card/${accountId}` as Href);
  } catch {
    // Router not ready (cold start before mount). Fall back to deep link.
    try {
      Linking.openURL(`stashai:///credit-card/${accountId}`).catch(() => {});
    } catch {
      // No-op: tap cannot be routed; user can still navigate manually.
    }
  }
}

function pushRoute(path: Href, deepLink: string): void {
  try {
    router.push(path);
  } catch {
    try { Linking.openURL(deepLink).catch(() => {}); } catch { /* noop */ }
  }
}

/**
 * Route a tapped lifecycle-drip push (growth plan §6) by its `target`.
 * Solon runs the same entitlement/free-call gate as the dashboard before
 * routing; audit and Atlas land on their actual surfaces; 'log' lands on the
 * log-entry target (scanner or quick add, never a paywall). Resolves to where
 * the tap went, for `notification_opened`.
 */
async function routeLifecycleTarget(target: string): Promise<string> {
  if (target === 'solon') {
    // A push tapped mid-call must not stack a second call screen on the first.
    if (isSolonCallMounted()) return 'solon_call';
    try {
      const access = await canUseSolonCall();
      if (access.allowed) {
        const path = access.isFreeCall ? '/solon-call?freeCall=1' : '/solon-call';
        const deepLink = access.isFreeCall ? 'stashai:///solon-call?freeCall=1' : 'stashai:///solon-call';
        pushRoute(path as Href, deepLink);
        return 'solon_call';
      }
      Analytics.solonCallBlocked({ reason: 'not_eligible' });
      openGlobalPaywall('solon_push');
      return 'paywall';
    } catch {
      // Gate CHECK failed (offline, auth hiccup) — that is not a verdict on
      // eligibility. Route to the call screen and let the server gate decide;
      // paywalling a Pro user over a transient read error is worse than an
      // ineligible free user hitting the in-call gate.
      Analytics.solonCallBlocked({ reason: 'gate_error' });
      pushRoute('/solon-call' as Href, 'stashai:///solon-call');
      return 'solon_call';
    }
  }
  if (target === 'audit') {
    pushRoute('/(tabs)/audit' as Href, 'stashai:///(tabs)/audit');
    return 'audit';
  }
  if (target === 'atlas') {
    pushRoute('/assistant/atlas' as Href, 'stashai:///assistant/atlas');
    return 'atlas';
  }
  if (target === 'log') {
    return openLogEntry();
  }
  if (target === 'weekly') {
    // Signal the dashboard to open the weekly recap modal (same flag the local
    // weekly-summary tap uses), then land on home.
    AsyncStorage.setItem('pending_weekly_recap_open', '1').catch(() => {});
  }
  try {
    router.push('/(tabs)' as Href);
  } catch {
    try { Linking.openURL('stashai:///(tabs)').catch(() => {}); } catch { /* noop */ }
  }
  return target === 'weekly' ? 'weekly_recap' : 'dashboard';
}

/**
 * Route a `data.type`-tagged notification tap. Mirrors the pattern existing
 * action-tagged taps use (router.push, falling back to Linking). A lifecycle
 * push returns a promise of where it went; everything else returns nothing.
 */
function handleTypedNotificationTap(data: unknown): Promise<string> | void {
  if (!isNotificationData(data)) return;
  if (isCardDueData(data)) {
    navigateToCreditCard(data.accountId);
    return;
  }
  if (isCardAlertData(data)) {
    // All three card_alert variants deep-link to the same target — the
    // card detail screen is the single place the user can action any of
    // utilization / sub_price_increase / overdue_payment.
    navigateToCreditCard(data.accountId);
    return;
  }
  if (data.type === 'access_period') {
    // Seven-day access pilot reminder. The screen reads live state, so a tap
    // after a purchase or an account switch lands on what is true now (N12).
    const kind = (data as { kind?: unknown }).kind === 'recap' ? 'recap' : 'ended';
    pushRoute((kind === 'recap' ? '/access/recap' : '/access?source=notification') as Href,
      kind === 'recap' ? 'stashai:///access/recap' : 'stashai:///access?source=notification');
    return;
  }
  if (data.type === 'friend_request' || data.type === 'friend_accepted') {
    try {
      router.push(friendsRoute('push') as Href);
    } catch {
      try { Linking.openURL(`stashai://${friendsRoute('push')}`).catch(() => {}); } catch {}
    }
    return;
  }
  if (data.type === 'goal_invite' && typeof (data as { invite_id?: unknown }).invite_id === 'string') {
    // Present the root-mounted GoalInviteCard rather than routing directly —
    // by the time the user taps this push the invite may have already been
    // accepted/declined elsewhere (JoinGoalSheet, another device), and the
    // card's own fetch-then-filter logic silently no-ops when the invite is
    // no longer pending instead of navigating to a broken state.
    presentGoalInviteCard((data as { invite_id: string }).invite_id);
    return;
  }
  if (data.type === 'split_bill_invite') {
    // Prefer the join route: a freshly invited participant still has to
    // accept or decline, and /split-bill/<id> has no accept affordance —
    // /join-split/<code> is the screen that owns that decision. Fall back to
    // the bill detail screen for pushes sent before invite_code was included.
    const d = data as { bill_id?: unknown; invite_code?: unknown };
    const code = typeof d.invite_code === 'string' ? d.invite_code.trim() : '';
    const billId = typeof d.bill_id === 'string' ? d.bill_id.trim() : '';
    if (code) {
      const safe = encodeURIComponent(code);
      pushRoute(`/join-split/${safe}` as Href, `stashai:///join-split/${safe}`);
    } else if (billId) {
      const safe = encodeURIComponent(billId);
      pushRoute(`/split-bill/${safe}` as Href, `stashai:///split-bill/${safe}`);
    }
    return;
  }
  if (data.type === 'split_bill_proof') {
    // The creditor taps this to confirm or reject — the per-person screen is
    // where those two buttons live. Fall back to the bill when the push came
    // without a participant (older function versions).
    const d = data as { bill_id?: unknown; participant_id?: unknown };
    const billId = typeof d.bill_id === 'string' ? d.bill_id.trim() : '';
    const personId = typeof d.participant_id === 'string' ? d.participant_id.trim() : '';
    if (personId && billId) {
      // The person screen resolves its bill from ?bill= — without it the
      // route is a guaranteed "no longer on this bill" dead end.
      const safePerson = encodeURIComponent(personId);
      const query = `?bill=${encodeURIComponent(billId)}`;
      pushRoute(
        `/split-bill/person/${safePerson}${query}` as Href,
        `stashai:///split-bill/person/${safePerson}${query}`,
      );
    } else if (billId) {
      const safe = encodeURIComponent(billId);
      pushRoute(`/split-bill/${safe}` as Href, `stashai:///split-bill/${safe}`);
    }
    return;
  }
  if (data.type === 'split_bill_settled' || data.type === 'split_bill_proof_rejected' || data.type === 'split_bill_owed') {
    // Debtor-facing: the bill shows the running balance and, with ?settle=1,
    // opens the pay sheet. Proof-rejected / settled land on the same screen
    // without auto-opening it.
    const billId = typeof (data as { bill_id?: unknown }).bill_id === 'string'
      ? (data as { bill_id: string }).bill_id.trim()
      : '';
    if (billId) {
      const safe = encodeURIComponent(billId);
      const path = data.type === 'split_bill_owed'
        ? `/split-bill/${safe}?settle=1`
        : `/split-bill/${safe}`;
      pushRoute(path as Href, `stashai://${path}`);
    }
    return;
  }
  if (data.type === 'split_bill_chase') {
    // Creator-facing chase: the person screen is where "Send reminder" lives.
    const d = data as { bill_id?: unknown; participant_id?: unknown };
    const billId = typeof d.bill_id === 'string' ? d.bill_id.trim() : '';
    const personId = typeof d.participant_id === 'string' ? d.participant_id.trim() : '';
    if (personId && billId) {
      const safePerson = encodeURIComponent(personId);
      const query = `?bill=${encodeURIComponent(billId)}`;
      pushRoute(
        `/split-bill/person/${safePerson}${query}` as Href,
        `stashai:///split-bill/person/${safePerson}${query}`,
      );
    } else if (billId) {
      const safe = encodeURIComponent(billId);
      pushRoute(`/split-bill/${safe}` as Href, `stashai:///split-bill/${safe}`);
    }
    return;
  }
  if (data.type === 'app_update') {
    // App Store on iOS, Play Store on Android (the push was iOS-only until the Android wall).
    void openStoreListing();
    return;
  }
  if (data.type === GOAL_SAVING_REMINDER_TYPE) {
    // One goal due: open it with record=1 (its review sheet). Several, or a stale
    // payload: the goals list. A tap only opens a screen and never records money.
    const route = goalSavingReminderRoute(data);
    try {
      router.push(route as Href);
    } catch {
      try { Linking.openURL(`stashai://${goalSavingReminderPath(route)}`).catch(() => {}); } catch {}
    }
    return;
  }
  if (data.type === 'goal_chat_message' && typeof (data as { goal_id?: unknown }).goal_id === 'string') {
    const goalId = (data as { goal_id: string }).goal_id;
    try {
      router.push(`/goal-chat/${goalId}` as Href);
    } catch {
      try { Linking.openURL(`stashai:///goal-chat/${goalId}`).catch(() => {}); } catch {}
    }
    return;
  }
  if (data.type === 'solon_flag') {
    // Solon impulse flag → dashboard, where SolonFlagsCard surfaces the flag
    // (tapping the card row deep-links into Atlas chat with the txn payload).
    try {
      router.push('/(tabs)' as Href);
    } catch {
      try { Linking.openURL('stashai:///(tabs)').catch(() => {}); } catch {}
    }
    return;
  }
  if (data.type === 'obligation_due') {
    try {
      router.push('/obligations' as Href);
    } catch {
      try { Linking.openURL('stashai:///obligations').catch(() => {}); } catch {}
    }
    return;
  }
  if (data.type === 'lifecycle') {
    const d = data as { touch?: unknown; target?: unknown };
    const touch = typeof d.touch === 'string' ? d.touch : 'unknown';
    const target = typeof d.target === 'string' ? d.target : 'dashboard';
    try { Analytics.lifecyclePushTapped({ touch }); } catch { /* analytics never throws */ }
    return routeLifecycleTarget(target);
  }
  if (data.type === 'promo_expiry') {
    // Free-Pro promo ending (supabase/functions/promo-expiry, T-3 / T-1).
    // Land on the dashboard, where the countdown banner lives, then open the
    // paywall directly — the push promised "keep Pro in one tap".
    // On a cold start the ProStatusProvider may not have registered yet, so
    // retry once, then fall back to the standalone upgrade route — the same
    // fallback app/plaid-connect.tsx uses. Never leave the tap doing nothing.
    void routeLifecycleTarget('dashboard');
    setTimeout(() => {
      if (openGlobalPaywall('promo_expiry')) return;
      setTimeout(() => {
        if (openGlobalPaywall('promo_expiry')) return;
        try { router.push('/upgrade' as Href); } catch { /* route unavailable — dashboard already shown */ }
      }, 1500);
    }, 600);
    return;
  }
  if (data.type === 'personality_drift') {
    // "Your spending habits changed" → the Money Personality profile, which
    // shows the "what's changed this month" section.
    try {
      router.push('/money-personality' as Href);
    } catch {
      try { Linking.openURL('stashai:///money-personality').catch(() => {}); } catch {}
    }
    return;
  }
  if (data.type === 'family_monitor' || data.type === 'family_link' || data.type === 'family_chore') {
    try {
      router.push('/(tabs)' as Href);
    } catch {}
    return;
  }
  if (data.type === 'atlas_checkin' && typeof (data as { checkin_id?: unknown }).checkin_id === 'string') {
    // Server cron nudge for a pending Atlas check-in → the Atlas chat screen,
    // which reads `checkin` off the query string to open that check-in.
    const checkinId = (data as { checkin_id: string }).checkin_id;
    try {
      // navigate, not push: if the Atlas chat is already mounted this re-uses
      // it (the screen re-arms per checkin id) instead of stacking a duplicate
      // chat behind the new one.
      router.navigate(`/assistant/atlas?checkin=${encodeURIComponent(checkinId)}` as Href);
    } catch {
      try { Linking.openURL(`stashai:///assistant/atlas?checkin=${encodeURIComponent(checkinId)}`).catch(() => {}); } catch {}
    }
    return;
  }
}

/**
 * "Log today" (the daily reminder's `action: 'scan_expenses'`, lifecycle target
 * 'log', streak reminders): the balance check-in, "What's in your account
 * now?" (docs/audits/logging-deep-dive-2026-09-27). Never a paywall, and the
 * check-in's own link hands over to quick add for anyone who'd rather log one
 * spend. Resolves to where the tap went, for `notification_opened`.
 */
async function openLogEntry(): Promise<'check_in'> {
  requestBalanceCheckInOpen('reminder');
  return 'check_in';
}

/**
 * The catch-up pilot reminder (`action: 'catch_up'`, lib/catchUpReminder.ts):
 * Home with `?catchUp=1`, which the Home journey reads to open the catch-up sheet
 * (docs/implementation/catch-up/REMINDERS.md). With the pilot flag off at tap time
 * (a pilot payload delivered, then the flag withdrawn) it falls back to the
 * balance check-in, so the tap always lands somewhere safe. Never a paywall.
 */
async function openCatchUpEntry(info?: { cadence?: unknown }): Promise<string> {
  if (!isCatchUpPilotEnabled()) return openLogEntry();
  // `catchup_reminder_response` (tapped). The tap handler runs this once per tap, cold start included.
  trackCatchUpReminderTap(info?.cadence);
  try {
    router.navigate(catchUpRouteTarget() as unknown as Href);
  } catch {
    try { Linking.openURL(CATCHUP_FALLBACK_URL).catch(() => {}); } catch { /* noop */ }
  }
  return 'catch_up';
}

// Prevent the splash screen from auto-hiding before asset loading is complete.
// Wrapped: native bridge can throw during new-arch cold-start on iOS 26 before
// the JS runtime is fully ready, which crashed build 1.0.0(1) on iPad.
try {
  SplashScreen.preventAutoHideAsync();
} catch {
  // no-op — splash will auto-hide; app still mounts.
}

// Check for missing env vars on boot. We previously re-threw here so the app
// would "fail fast" — but that meant a misconfigured build crashed before any
// React tree could render, leaving users with a blank screen and no way to
// recover. Now we log the error (to Sentry in prod) and let the app mount;
// downstream code (e.g. Supabase client, AuthContext) will surface a visible
// error the user can act on instead of a hard crash.
try {
  runEnvCheck();
} catch (err) {
  if (!__DEV__ && SENTRY_DSN) {
    void captureFatal(err);
  }
  console.error('[envCheck] Missing required env vars — app may not function correctly:', err);
}

/**
 * Analytics: end the expense journeys an earlier launch left open
 * (lib/expenseJourney.ts), once per real (non-anonymous) account per launch.
 * Never awaited, and never throws into the offline-sync effect that calls it.
 */
export function recoverExpenseJourneysOnce(
  user: { id: string; is_anonymous?: boolean } | null | undefined,
  recoveredFor: { current: string | null },
): void {
  try {
    if (!user || user.is_anonymous === true || recoveredFor.current === user.id) return;
    recoveredFor.current = user.id;
    void recoverInterruptedExpenseJourneys(user.id);
  } catch {
    // analytics never reaches the offline sync
  }
}

/**
 * Quick add and quick subscription, drawn only while the biometric vault is
 * unlocked. Both present through ScreenOverlay (zIndex 10000), which sits ABOVE
 * the vault's lock card, and the vault re-locks every time the app is
 * backgrounded. So a request made while locked (a reminder tap, a widget or
 * Siri link) would put a working expense form over "Vault Locked". The request
 * stays in RootLayoutNav's state, so the sheet opens as soon as the vault
 * unlocks. The lock only SUSPENDS a sheet (hidden, `visible` untouched): the
 * sheets reset their form when `visible` turns true, so a draft typed before
 * a trip to the banking app is still there after Face ID. Must render inside
 * <BiometricVault>, which provides the flag.
 */
export function VaultGatedEntryModals({
  quickExpenseVisible,
  quickSubscriptionVisible,
  balanceCheckInSource,
  onCloseQuickExpense,
  onCloseQuickSubscription,
  onCloseBalanceCheckIn,
}: {
  quickExpenseVisible: boolean;
  quickSubscriptionVisible: boolean;
  /** Where the open check-in came from; null while it is closed. */
  balanceCheckInSource?: CheckInSource | null;
  onCloseQuickExpense: () => void;
  onCloseQuickSubscription: () => void;
  onCloseBalanceCheckIn?: () => void;
}) {
  const unlocked = useVaultUnlocked();
  return (
    <>
      <QuickExpenseModal visible={quickExpenseVisible} suspended={!unlocked} onClose={onCloseQuickExpense} />
      <BalanceCheckInModal
        visible={balanceCheckInSource != null}
        source={balanceCheckInSource ?? 'link'}
        suspended={!unlocked}
        onClose={onCloseBalanceCheckIn ?? (() => {})}
      />
      <QuickSubscriptionModal visible={quickSubscriptionVisible} suspended={!unlocked} onClose={onCloseQuickSubscription} />
      {/* "Plan a bigger day" and the comeback (2026-10-01): each subscribes to its own
          open request (lib/planDaySheetEvents.ts, lib/comebackSheetEvents.ts), so they
          open from the Why-this-number sheet, the hero, Atlas and the toast alike. */}
      <PlanDaySheet suspended={!unlocked} />
      <ComebackSheet suspended={!unlocked} />
      {/* Catch-up check-ins (catchUpPilot): one reader for Home's row/sheet/freshness line, and the recorder of
          saves from any entry point. Renders nothing with the flag off. */}
      <CatchUpHomeController />
    </>
  );
}

function RootLayoutNav({ splashFinished }: { splashFinished: boolean }) {
  const { isLoading, user, hasCompletedOnboarding } = useAuth();
  const appTheme = useAppTheme();
  const appThemeReady = useAppThemeReady();
  // Catch-up pilot reminder: re-evaluates the slots when the check-in facts change. Inert with the flag off.
  useCatchUpReminderSync();
  // The Face ID vault's default lock waits out onboarding and the first 72h
  // (lib/vaultLockPolicy): no prompt on the save or reminder step. Unknown
  // onboarding state (null while the profile loads) is not quiet, so an
  // established account never shows its content before the lock. The hook
  // answers a just-signed-up account in the render that mounts the vault.
  const inFirstDays = useInFirstDays();
  const vaultQuietStart = isVaultQuietStart(hasCompletedOnboarding, inFirstDays);
  const { notifyUnlock } = useBiometricUnlock();
  useInAppChatNotifier();
  // Effects key on these, never on the `user` object (re-issued on every token
  // refresh). An anonymous session is the plan flow's scan session, not a login.
  const userId = user?.id ?? null;
  const userIsAnonymous = user?.is_anonymous === true;
  const realUserId = userId && !userIsAnonymous ? userId : null;
  // Notification taps wait for this: a real user AND a mounted navigator. While
  // auth loads, this component renders a loading view instead of the Stack, and
  // router.push before the Stack mounts throws.
  const tapReadyUserId = isLoading ? null : realUserId;
  // A server push held with no user waits only while this launch restores the
  // session. Once auth settles with no real account (including a timed-out
  // restore), it is dropped, so a push carrying another account's ids never
  // opens in the next login. Reminders and action taps keep waiting.
  const tapAuthPending = isLoading;
  const [quickExpenseVisible, setQuickExpenseVisible] = useState(false);
  const quickExpenseVisibleRef = useRef(false);
  const [quickSubscriptionVisible, setQuickSubscriptionVisible] = useState(false);
  const quickSubscriptionVisibleRef = useRef(false);
  // The balance check-in: non-null while open, holding where it came from.
  const [balanceCheckInSource, setBalanceCheckInSource] = useState<CheckInSource | null>(null);

  // Keep a ref in sync so the shake callback (closure) always sees current value
  useEffect(() => {
    quickExpenseVisibleRef.current = quickExpenseVisible;
  }, [quickExpenseVisible]);

  useEffect(() => {
    quickSubscriptionVisibleRef.current = quickSubscriptionVisible;
  }, [quickSubscriptionVisible]);

  const openQuickExpense = useCallback(() => {
    clearQuickExpenseOpenRequest();
    AsyncStorage.removeItem('pending_quick_expense_open').catch(() => {});
    if (!quickExpenseVisibleRef.current) {
      setQuickExpenseVisible(true);
    }
  }, []);

  const openQuickSubscription = useCallback(() => {
    clearQuickSubscriptionOpenRequest();
    AsyncStorage.removeItem('pending_quick_subscription_open').catch(() => {});
    if (!quickSubscriptionVisibleRef.current) {
      setQuickSubscriptionVisible(true);
    }
  }, []);

  useEffect(() => {
    return subscribeToQuickExpenseRequests(openQuickExpense);
  }, [openQuickExpense]);

  useEffect(() => {
    return subscribeToQuickSubscriptionRequests(openQuickSubscription);
  }, [openQuickSubscription]);

  // A second request while it is open keeps the first source (and the draft).
  const openBalanceCheckIn = useCallback((source: CheckInSource) => {
    clearBalanceCheckInOpenRequest();
    setBalanceCheckInSource((current) => current ?? source);
  }, []);

  useEffect(() => {
    return subscribeToBalanceCheckInRequests(openBalanceCheckIn);
  }, [openBalanceCheckIn]);

  // An open check-in belongs to the account it was opened for: a sign-out
  // (or a switch) closes it, so it never pops up over the next sign-in.
  useEffect(() => {
    setBalanceCheckInSource(null);
  }, [realUserId]);

  // Install attribution (lib/installAttribution.ts): once the app is actually interactive, not
  // at module load, so nothing it does lands on the splash screen. The Play Install Referrer is
  // read (Android) and the baseline source record is written. Nothing here may throw; the record
  // stays 'unknown' if a source is missing.
  useEffect(() => {
    const timer = setTimeout(() => {
      void initInstallAttribution();
    }, SPLASH_TOTAL_MS);
    return () => clearTimeout(timer);
  }, []);

  // Start auto-sync of offline queue when user is authenticated.
  // Banner + dashboard listen to offline events emitted by flushQueue;
  // keep this callback for dev visibility (synced/failed).
  // Analytics: expense journeys a previous launch left open end here, once per
  // real account per launch (lib/expenseJourney.ts; never awaited).
  const journeysRecoveredForRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user) return;
    recoverExpenseJourneysOnce(user, journeysRecoveredForRef);
    let stopSync: (() => void) | null = null;
    let cancelled = false;
    // Rows the server rejected on an older build get one clean retry on a new
    // one — the fix for a rejected payload is always a migration + a build.
    // Awaited BEFORE auto-sync subscribes: NetInfo fires its listener with the
    // current state immediately, and the restore must not overlap that flush.
    restoreDeadLetterOnNewBuild(currentAppVersion())
      .catch(() => 0)
      .then(() => {
        if (cancelled) return;
        stopSync = startAutoSync(supabase, (synced, failed) => {
          if (__DEV__) {
            console.log(`[OfflineSync] synced=${synced} failed=${failed ?? 0}`);
          }
        });
      });
    return () => {
      cancelled = true;
      stopSync?.();
    };
  }, [user]);

  // Keep profiles.timezone in step with the device, once per signed-in launch.
  // Silent, no UI: this is what lets the server compute "today" the same way the
  // app does (runway pushes, challenge day verdicts). Failures are swallowed —
  // the server falls back to UTC, which is what it did before the column existed.
  // Keyed by user id, not a boolean: signing out and back in as someone else
  // must re-sync, or the second account keeps the first one's day boundaries.
  // A real (non-anonymous) account also refreshes its free-scan allowance (so a
  // cold, offline "log today" tap can still pick scanner vs quick add) and its
  // analytics traits, once per launch per user. Its own ref: the anonymous plan
  // session keeps its id when it becomes a real account.
  const timezoneSyncedForRef = useRef<string | null>(null);
  const realUserSyncedForRef = useRef<string | null>(null);
  useEffect(() => {
    // An anonymous (onboarding scan) session writes nothing to its profile:
    // the throwaway id is left behind at sign-up.
    if (!userId || userIsAnonymous) return;
    if (timezoneSyncedForRef.current !== userId) {
      timezoneSyncedForRef.current = userId;
      syncProfileTimezone(userId).catch(() => {});
    }
    if (realUserSyncedForRef.current === userId) return;
    realUserSyncedForRef.current = userId;
    refreshScanAllowance(userId).catch(() => {});
    syncAnalyticsTraits(userId).catch(() => {});
    // The install's source record (lib/installAttributionCapture.ts) goes onto
    // this real account's profile once per account.
    syncAttributionToProfile().catch(() => {});
  }, [userId, userIsAnonymous]);

  // streak_7d App Store review trigger — fires once per launch IF the user
  // has been on the app ≥ 7 days AND has logged ≥ 5 transactions. The
  // maybeRequestReview helper gates internally for the 90-day cap and the
  // "skip if any positive-moment trigger already used" rule.
  const streakCheckedRef = useRef(false);
  useEffect(() => {
    if (!user || streakCheckedRef.current) return;
    streakCheckedRef.current = true;

    const installedAt = user.created_at ? new Date(user.created_at).getTime() : 0;
    const ageDays = installedAt ? (Date.now() - installedAt) / (24 * 60 * 60 * 1000) : 0;
    if (ageDays < 7) return;

    (async () => {
      try {
        const { count } = await supabase
          .from('transactions')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id);
        if ((count ?? 0) >= 5) {
          maybeRequestReview('streak_7d').catch(() => {});
        }
      } catch {
        // best effort — never crash the launch path
      }
    })();
  }, [user]);

  // One-time App Store rating PUSH (growth): schedules a single "leave us a
  // rating ⭐" notification ~3 days after signup, but only for ENGAGED users
  // (≥3 logged transactions). scheduleAppRatingNotification dedupes per-install
  // and defers to reviewPrompt's shared gating, so it never double-asks anyone
  // who already saw the in-app review dialog or rated. Mirrors the streak_7d
  // guard above; the tap routes to openReviewFlow via `action: 'rate_app'`.
  const ratingPushCheckedRef = useRef(false);
  useEffect(() => {
    if (!user || ratingPushCheckedRef.current) return;
    ratingPushCheckedRef.current = true;

    const installedAt = user.created_at ? new Date(user.created_at).getTime() : 0;
    if (!installedAt) return;
    const ageDays = (Date.now() - installedAt) / (24 * 60 * 60 * 1000);
    if (ageDays < 3) return; // wait until ~day 3 — fire on the first engaged session after

    (async () => {
      try {
        const { count } = await supabase
          .from('transactions')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id);
        if ((count ?? 0) >= 3) {
          await scheduleAppRatingNotification(installedAt);
        }
      } catch {
        // best effort — never crash the launch path
      }
    })();
  }, [user]);

  // Local weekly-summary notification now covers STEADY-STATE only (account
  // older than 15 days). The server lifecycle drip (lifecycle-push d6_checkin)
  // owns the week-1 "weekly money check-in", so gating here prevents a
  // double-send during the onboarding window (growth plan §6). Idempotent:
  // scheduleWeeklySummaryNotification() guards to once-per-week internally and
  // no-ops without notification permission.
  useEffect(() => {
    if (!user) return;
    const createdMs = user.created_at ? new Date(user.created_at).getTime() : 0;
    const ageDays = createdMs ? (Date.now() - createdMs) / (24 * 60 * 60 * 1000) : Infinity;
    if (ageDays <= 15) return;
    scheduleWeeklySummaryNotification().catch(() => {});
  }, [user]);

  // Start shake detector once user is authenticated AND has opted-in; tear
  // down on sign-out or if the user disables the preference.
  useEffect(() => {
    if (!user) {
      stopShakeDetector();
      return;
    }

    let active = true;
    let unsubShake: (() => void) | null = null;

    const applyPref = async (enabled: boolean) => {
      if (!active) return;
      if (enabled) {
        startShakeDetector();
        if (!unsubShake) {
          unsubShake = onShake(() => {
            // Not Pro-gated: Quick Expense isn't in the Pro catalog and the
            // Siri/widget entry points never were. The old isPro check here
            // made the gesture silently dead for free users.
            if (quickExpenseVisibleRef.current) return;
            Analytics.shakeToLogTriggered();
            noteQuickExpenseOpen({ entry: 'shake' });
            setQuickExpenseVisible(true);
          });
        }
      } else {
        if (unsubShake) {
          unsubShake();
          unsubShake = null;
        }
        stopShakeDetector();
      }
    };

    getShakeEnabled().then(applyPref);
    const unsubPref = onShakeEnabledChange(applyPref);

    return () => {
      active = false;
      unsubPref();
      if (unsubShake) unsubShake();
      stopShakeDetector();
    };
  }, [user]);

  // Notification taps. One handler per RootLayoutNav (lib/notificationTap.ts):
  // it handles each tap once (a launch tap arrives through both the cold-start
  // pickup and the listener), clears the handled response so it can't be
  // routed again, and holds taps that land with no real user (a cold-start
  // tap lands while auth is still loading) until one is signed in. A held
  // server push is dropped if auth settles signed out; a logging reminder
  // only opens for its own account. Its deps are read from a ref updated every
  // render, so the listener is registered once and a token refresh never
  // re-registers it. All TurboModule
  // and AsyncStorage calls are wrapped: on iOS 26 + new architecture these can
  // throw ObjC exceptions from the native queue at cold start (see crash
  // 72D1C937 on build 1.0.0(1)).
  const tapDeps: TapDeps = {
    getUserId: () => tapReadyUserId,
    isAuthPending: () => tapAuthPending,
    openLog: openLogEntry,
    openCatchUp: openCatchUpEntry,
    openQuickAdd: () => {
      if (quickExpenseVisibleRef.current) return;
      noteQuickExpenseOpen({ entry: 'push' });
      openQuickExpense();
    },
    markWeeklyRecap: () => {
      // Signal the dashboard to open the weekly recap modal.
      AsyncStorage.setItem('pending_weekly_recap_open', '1').catch(() => {});
    },
    // Native rating sheet, falling back to the store page.
    openReview: () => { void openReviewFlow(); },
    hourlyPrompt: emitHourlyHoursPrompt,
    // Typed `data.type` pushes from edge functions (see `NotificationData`).
    typed: handleTypedNotificationTap,
    clearLast: () => {
      try {
        if (typeof Notifications.clearLastNotificationResponse === 'function') {
          Notifications.clearLastNotificationResponse();
        }
      } catch { /* older native module: the once-gate still holds */ }
    },
    track: (p) => Analytics.notificationOpened(p),
  };
  const tapDepsRef = useRef<TapDeps>(tapDeps);
  useEffect(() => {
    tapDepsRef.current = tapDeps;
  });
  const tapHandlerRef = useRef<ResponseHandler | null>(null);

  useEffect(() => {
    if (!tapHandlerRef.current) tapHandlerRef.current = createResponseHandler(forwardTapDeps(tapDepsRef));
    const handler = tapHandlerRef.current;
    let sub: { remove: () => void } | null = null;

    try {
      // Cold start: the app was killed when the user tapped the notification.
      Notifications.getLastNotificationResponseAsync().then((response) => {
        if (response) handler.handle(response, true);
      }).catch(() => {});
    } catch {
      // TurboModule bridge not ready yet — the listener below covers warm taps.
    }

    try {
      sub = Notifications.addNotificationResponseReceivedListener((response) => {
        handler.handle(response, false);
      });
    } catch {
      // Listener registration failed — app continues without tap routing.
    }

    return () => {
      try { sub?.remove(); } catch { /* noop */ }
    };
  }, []);

  // Route held taps once a real user is up; when auth settles signed out,
  // drop held server pushes (the rest keep waiting).
  useEffect(() => {
    if (!tapHandlerRef.current) tapHandlerRef.current = createResponseHandler(forwardTapDeps(tapDepsRef));
    tapHandlerRef.current.flush();
  }, [tapReadyUserId, tapAuthPending]);

  // FIX (BUG-26-9): pick up the Siri-Shortcut deep-link flags set by the
  // stashai://quick-expense and stashai://quick-subscription handlers in the
  // root deep-link effect. Works from both warm-open and cold-start paths.
  useEffect(() => {
    try {
      AsyncStorage.getItem('pending_quick_expense_open').then((v) => {
        if (v === '1') {
          noteQuickExpenseOpen({ entry: 'siri_widget' });
          openQuickExpense();
        }
      }).catch(() => {});
    } catch {
      // AsyncStorage not ready — flag will be picked up on next focus.
    }

    try {
      AsyncStorage.getItem('pending_quick_subscription_open').then((v) => {
        if (v === '1') {
          openQuickSubscription();
        }
      }).catch(() => {});
    } catch {
      // AsyncStorage not ready — flag will be picked up on next focus.
    }
  }, [openQuickExpense, openQuickSubscription]);

  // Redeem a pending referral as soon as the user is signed in — the referee is
  // linked to the referrer at sign-up and invited to the 7-day store free trial
  // (since 2026-09-28; no Pro is granted here); the referrer's reward is
  // claimed separately on the referee's first activation. Cheap no-op without
  // a pending code; also retries a redemption that failed offline.
  // Never on the anonymous onboarding-scan session: it would link the referral
  // to that throwaway id and clear the code before the real account exists.
  const referralUserId = user && user.is_anonymous !== true ? user.id : null;
  useEffect(() => {
    if (referralUserId) void redeemPendingReferral();
  }, [referralUserId]);

  if (isLoading || !appThemeReady) {
    // Branded loading state. Continues the splash's final frame (the Stash mark
    // on navy) instead of cutting to a bare spinner, so the handoff reads as
    // intentional when auth restore runs long on a cold/slow start.
    return (
      <View style={{ flex: 1, backgroundColor: '#111827', alignItems: 'center', justifyContent: 'center' }}>
        <Image
          source={require('../assets/images/icon.png')}
          style={{ width: 88, height: 88, borderRadius: 20, marginBottom: 28 }}
          resizeMode="contain"
        />
        <ActivityIndicator size="small" color="#10B981" />
      </View>
    );
  }

  const stack = (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#111827' } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="join-goal/[code]" />
      <Stack.Screen name="credit-card/[id]" />
      <Stack.Screen name="cashflow" />
      <Stack.Screen name="net-worth" />
      <Stack.Screen name="money-personality" />
      <Stack.Screen name="runway" />
      <Stack.Screen name="debts" />
      <Stack.Screen name="quick-expense" />
      <Stack.Screen name="log-today" options={{ headerShown: false }} />
      <Stack.Screen name="quick-subscription" />
      <Stack.Screen name="widget-reveal" />
      <Stack.Screen name="siri-action" options={{ headerShown: false }} />
      <Stack.Screen name="voice-expense" options={{ headerShown: false }} />
      <Stack.Screen name="scan-expenses" />
      <Stack.Screen name="simulator" />
      <Stack.Screen name="goal-chat/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="goal-journal/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="assistant/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="solon-call" options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="promo-offer" options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="access/start" options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="access/index" options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="access/recap" options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="access/dev" options={{ headerShown: false }} />
      <Stack.Screen name="add-friend/[username]" options={{ headerShown: false }} />
      {/* A payment screenshot is a photo: black, edge to edge, fading in over
          whatever opened it rather than sliding in like another page. */}
      <Stack.Screen
        name="split-bill/proof/[participantId]"
        options={{
          headerShown: false,
          presentation: 'fullScreenModal',
          animation: 'fade',
          contentStyle: { backgroundColor: '#000000' },
        }}
      />
      <Stack.Screen name="+not-found" />
    </Stack>
  );

  // The blocking update wall lives here, beside the Stack, so it can appear
  // BEFORE sign-in too (a stranded build may never reach the dashboard). In
  // wall mode the component renders nothing unless the native build is below
  // the server minimum; the dismissable card stays on the dashboard.
  const content = (
    <>
      {/* Colours are applied as elements are created, so a theme change has to
          rebuild the tree. Remounting the navigator keeps the current route. */}
      <Fragment key={appTheme}>{stack}</Fragment>
      <UpdateAvailableBanner mode="wall" />
    </>
  );

  const modal = (
    <>
      <VaultGatedEntryModals
        quickExpenseVisible={quickExpenseVisible}
        quickSubscriptionVisible={quickSubscriptionVisible}
        onCloseQuickExpense={() => setQuickExpenseVisible(false)}
        onCloseQuickSubscription={() => setQuickSubscriptionVisible(false)}
        balanceCheckInSource={balanceCheckInSource}
        onCloseBalanceCheckIn={() => setBalanceCheckInSource(null)}
      />
      <ExpenseLoggedToast />
      <FeedbackPromptHost />
      {/* The 14-day start notice for a launch that lands off Home (stream I). */}
      {realUserId ? (
        <AccessLandingArrivalHost
          busy={!splashFinished || quickExpenseVisible || quickSubscriptionVisible || balanceCheckInSource != null}
        />
      ) : null}
      {/* An invite share with no username asks for one here (D17 moved the
          ask from sign-up to the first share; lib/usernamePrompt.ts). Real
          accounts only: the anonymous scan session never shares. */}
      {realUserId ? <UsernamePromptHost /> : null}
    </>
  );

  // Only a real account is vaulted. An anonymous session (the plan flow's
  // scan) must not flip the root element: that remounts the navigator mid-scan
  // and the onboarding flow loses its state.
  const vaulted = !!user && user.is_anonymous !== true;
  if (vaulted) {
    return (
      <BiometricVault splashFinished={splashFinished} onUnlock={notifyUnlock} quietStart={vaultQuietStart}>
        {content}
        {modal}
      </BiometricVault>
    );
  }

  return (
    <>
      {content}
      {/* No {modal} when signed out or anonymous (widget-audit B1): the
          Quick Expense modal is not gated on auth internally — a
          stashai://quick-expense deep link (widget tap, App Intent) while
          logged out rendered a full expense form OVER the login screen whose
          Save silently no-ops and loses the typed input. The open request is
          kept in quickExpenseVisible, so the modal opens after sign-in. */}
    </>
  );
}

/** The longest the native splash waits for fonts on a cold start. */
const FONT_WAIT_MS = 1200;

// Before any screen mounts, so the first onboarding event already carries
// market_device (lib/analyticsTraits). Never throws.
registerDeviceMarket();

export default function RootLayout() {
  const appTheme = useAppTheme();
  // Fonts load in parallel behind the native splash, which waits for them (see
  // the hideAsync effect below): text that paints in the system font and then
  // swaps to Inter moves every line on the screen.
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
    Inter_900Black,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
  });
  const [showSplash, setShowSplash] = useState(true);
  // The full 3.8 s animation plays once per install; every later cold start
  // (including a reminder tap) gets the 450 ms static lockup (launch review
  // 2026-09-27). 'pending' holds the plate for the few ms the read takes.
  const [splashMode, setSplashMode] = useState<'pending' | 'full' | 'quick'>('pending');
  useEffect(() => {
    let live = true;
    void readSplashMode().then((mode) => { if (live) setSplashMode(mode); });
    return () => { live = false; };
  }, []);
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const previousPathname = useRef<string | undefined>(undefined);
  // Time on each screen, sent as `screen_time` when the screen is left.
  const screenTimer = useRef(
    createScreenTimer({ now: Date.now, emit: (e) => Analytics.screenTime(e) }),
  ).current;

  // The route the user is on, for code outside React (a delayed review ask is shown only on
  // the route its win happened on: lib/reviewMoments reads this via lib/currentRoute).
  useEffect(() => {
    setCurrentRoute(pathname);
  }, [pathname]);

  // Manual screen tracking for Expo Router
  // @see https://posthog.com/docs/libraries/react-native#screen-tracking
  useEffect(() => {
    if (previousPathname.current !== pathname) {
      try {
        trackScreen(pathname, {
          previous_screen: previousPathname.current ?? null,
          params,
        });
      } catch {
        // Analytics must never crash the app.
      }
      previousPathname.current = pathname;
      screenTimer.enter(pathname);
    }
  }, [pathname, params, screenTimer]);

  // A daily open is usually a return from the background to the screen that
  // was already showing: no route change, so the effect above sends nothing
  // and the open is invisible (8 of 34 active people showed a Home screen in
  // 14 days; retention plan M5). Send the current screen again each time the
  // app goes background -> active. An inactive -> active change does not
  // count: the notification shade and Control Center pass through inactive
  // without leaving the app.
  const lastAppState = useRef(AppState.currentState);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      const cameBack = lastAppState.current === 'background' && next === 'active';
      lastAppState.current = next;
      if (next === 'background') screenTimer.background();
      if (cameBack) screenTimer.foreground();
      if (!cameBack || !previousPathname.current) return;
      try {
        trackScreen(previousPathname.current, { previous_screen: null, resumed: true });
      } catch {
        // Analytics must never crash the app.
      }
    });
    return () => sub.remove();
  }, [screenTimer]);

  // ── Deep link handler ─────────────────────────────────────────────────
  useEffect(() => {
    // Cold start hands the same URL to getInitialURL and the listener within
    // moments of each other: count it once. The same link later still counts.
    const shouldAttribute = createDeepLinkDeduper(() => Date.now());
    const handleDeepLink = (event: { url: string }) => {
      const { url } = event;

      // Email / ad / share attribution: only utm_source, utm_campaign and
      // touch_key leave the device (see lib/deepLinkAttribution.ts).
      if (shouldAttribute(url)) {
        try {
          const attribution = parseDeepLinkAttribution(url);
          if (attribution) {
            Analytics.deepLinkOpened(attribution);
            // A campaign utm may claim acquisition (never email / push /
            // lifecycle, which are re-engagement): installAttribution.ts.
            recordDeepLinkTouch(attribution);
          }
        } catch {
          // Analytics must never crash the app.
        }
      }

      // Password recovery: stash the full URL (carries the recovery token in its
      // hash/query) so (auth)/reset-password can establish the session. Expo
      // Router navigates to the route on its own via its Linking listener.
      if (/reset-password(?:[#?/]|$)/i.test(url)) {
        AsyncStorage.setItem(PENDING_RECOVERY_KEY, url).catch(() => {});
        return;
      }

      // Signup confirmation: same stash-the-raw-URL contract so
      // (auth)/confirm-email can establish the session from the link token.
      if (/confirm-email(?:[#?/]|$)/i.test(url)) {
        AsyncStorage.setItem(PENDING_CONFIRM_KEY, url).catch(() => {});
        return;
      }

      // Universal invite links — both the new https://stashai.co.uk/join/<CODE>
      // form and the legacy stashai://join-{split,goal}/<CODE> schemes. The
      // parser tells us which kind it is so we stash the right pending key
      // and let Expo Router's own Linking listener navigate the user to the
      // matching route after auth.
      const invite = parseInviteUrl(url);
      if (invite) {
        const key = invite.kind === 'split' ? PENDING_SPLIT_INVITE_KEY : PENDING_INVITE_KEY;
        AsyncStorage.setItem(key, invite.code).catch(() => {});
        return;
      }

      // Website money check: stashai://web-audit/<CODE> (the button on the
      // page) and https://stashai.co.uk/audit/<CODE> (QR, email). Signed-out
      // links are dropped by routing, so the code is stashed where it survives
      // sign-up (like the invite keys above); a signed-in, onboarded account is
      // taken to Money Scan by app/web-audit/[code].tsx, which expo-router
      // navigates to on its own. A newer code replaces an older pending one.
      const webAuditCode = parseWebAuditUrl(url);
      if (webAuditCode) {
        void (async () => {
          try {
            const alreadyPending = await getPendingWebAuditCode() === webAuditCode;
            if (!(await setPendingWebAuditCode(webAuditCode)) || alreadyPending) return;
            Analytics.webAudit({ stage: 'captured', via: 'link' });
            // Opening a web money-check hand-off is the visitor's own action:
            // the strongest evidence of where this account came from. The code
            // itself is never recorded.
            recordCodeTouch('web_handoff');
          } catch {
            // A lost link is a missed handoff, never a crash.
          }
        })();
        return;
      }

      // Referral capture (growth plan #6): stash the ?ref code from an add-friend
      // link (scheme stashai://add-friend/... or universal stashai.co.uk/
      // add-friend/...) so it survives even if route mounting is delayed by an
      // auth redirect. The add-friend screen also captures on mount; first valid
      // code wins, so this is safe. Do NOT return — expo-router still routes the
      // user to the add-friend screen.
      if (/add-friend/i.test(url)) {
        const refMatch = url.match(/[?&]ref=([^&#]+)/i);
        if (refMatch?.[1]) {
          try { void captureReferralFromDeepLink(decodeURIComponent(refMatch[1])); } catch { /* noop */ }
        }
      }

      // FIX (BUG-26-9): stashai://quick-expense — Siri Shortcut entry point.
      // When the user triggers this deep link (e.g. via a Siri Shortcut
      // built on the iOS Shortcuts app), set a pending flag that the
      // RootLayoutNav effect picks up on next mount/focus and opens the
      // Quick Expense modal. Works even when the app is cold-started.
      if (/^stashai:\/\/quick-expense(?:\/?$|\?)/i.test(url)) {
        AsyncStorage.setItem('pending_quick_expense_open', '1').catch(() => {});
        requestQuickExpenseOpen({ entry: 'siri_widget' });
        return;
      }

      // stashai://quick-subscription — sibling Siri Shortcut for tracking a new
      // subscription / free trial. Same flag-then-pickup pattern as Quick
      // Expense so cold-start, warm-open, and focus paths all work.
      if (/^stashai:\/\/quick-subscription(?:\/?$|\?)/i.test(url)) {
        AsyncStorage.setItem('pending_quick_subscription_open', '1').catch(() => {});
        requestQuickSubscriptionOpen();
        return;
      }
    };

    const subscription = Linking.addEventListener('url', handleDeepLink);

    // Cold start: app opened via deep link
    Linking.getInitialURL().then((url) => {
      if (url) handleDeepLink({ url });
    });

    return () => subscription.remove();
  }, []);

  // Hide the native splash once the fonts are in, or after FONT_WAIT_MS at the
  // latest: the quick splash is only 450 ms, so without this a slower font load
  // ran past it and the whole first screen reflowed as Inter swapped in.
  const fontsSettled = fontsLoaded || !!fontError;
  useEffect(() => {
    const hide = () => {
      try {
        SplashScreen.hideAsync().catch(() => {});
      } catch { /* noop */ }
    };
    if (fontsSettled) {
      hide();
      return undefined;
    }
    const timer = setTimeout(hide, FONT_WAIT_MS);
    return () => clearTimeout(timer);
  }, [fontsSettled]);

  // We deliberately do NOT request notification permissions on startup. iOS
  // denies are permanent; cold-start prompts get denied by ~60% of users.
  // Instead, the dashboard shows a contextual pre-prompt (NotificationPrePrompt)
  // after the user has seen what the app does, and only fires the OS prompt if
  // they tap "Turn on".
  //
  // The weekly-summary LOCAL notification used to be scheduled here on `loaded`.
  // It now lives in a user-gated effect in RootLayoutNav (account > 15 days
  // only) so the server lifecycle drip owns the week-1 "money check-in" and the
  // two never double-send (growth plan §6).

  const handleSplashFinish = useCallback(() => {
    setShowSplash(false);
    void markFullSplashSeen();
  }, []);

  useEffect(() => {
    if (!showSplash) return;

    // Reanimated should call onFinish after ~3.35s, but native cold starts can
    // occasionally miss that callback. Never let the splash overlay trap the UI.
    // Re-armed when the mode read lands: the full animation only starts then,
    // so its backstop counts from then (a slow first-launch read must not
    // hard-cut it), and the quick one gets a quick backstop.
    const fallbackMs = splashMode === 'pending'
      ? SPLASH_FALLBACK_MS
      : (splashMode === 'full' ? SPLASH_TOTAL_MS : SPLASH_QUICK_MS) + 650;
    const fallbackId = setTimeout(() => {
      setShowSplash(false);
      void markFullSplashSeen();
    }, fallbackMs);

    return () => clearTimeout(fallbackId);
  }, [showSplash, splashMode]);

  // FIX (BUG-26-1): the animated splash only waits for its own animation. The
  // native splash in front of it waits for the fonts, capped at FONT_WAIT_MS, so
  // a slow first install can't hold the launch for seconds.
  // Auth, dashboard fetch, and biometric hardware detection now warm up
  // behind the splash, so the first paint is already usable when it fades.
  const splashVisible = showSplash;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ErrorBoundary>
        <SafeAreaProvider>
          <ThemeProvider value={appTheme === 'white' ? DefaultTheme : DarkTheme}>
            <PostHogProvider
              client={posthog}
              autocapture={POSTHOG_AUTOCAPTURE_OPTIONS}
            >
              <NetworkProvider>
                <AuthProvider>
                  <RegionProvider>
                  <BiometricUnlockProvider>
                  <CurrencyProvider>
                  <LanguageProvider>
                  <IncomeModeProvider>
                  <ProStatusProvider>
                    <AccessProvider>
                    <GoalsProvider>
                    <RootLayoutNav splashFinished={!showSplash} />
                    <NewBadgeModal />
                    <PendingReferralRedemptionHost />
                    <OfflineBanner />
                    <AuthTimeoutBanner />
                    {/* Launch takeovers, one component so the two can never be
                        presented together (2026-09-30: a native modal window for
                        each, presented ~1s apart, left an empty window eating
                        every tap). The full-screen Pro welcome is mounted at the
                        root (not on the dashboard) because purchases complete on
                        /solon-call, /assistant/[id] and /cashflow too; it waits
                        for the username gate to be answered and gone. The gate
                        is in-tree (ScreenOverlay, zIndex 10000), so it paints
                        over the root siblings before it. Re-mounted 2026-05-19:
                        ~102 of 107 onboarded users had username IS NULL (legacy
                        cohort from before the username step was added to
                        onboarding); it strictly guards on hasCompletedOnboarding
                        === true so fresh signups are unaffected. Both wait on
                        the splash. */}
                    <LaunchTakeovers splashDone={!showSplash} />
                    <InvitesBanner />
                    <GoalInviteCard />
                    <StatusBar style={appTheme === 'white' ? 'dark' : 'light'} />
                    {splashVisible && <AnimatedSplashScreen mode={splashMode} onFinish={handleSplashFinish} />}
                    </GoalsProvider>
                    </AccessProvider>
                  </ProStatusProvider>
                  </IncomeModeProvider>
                  </LanguageProvider>
                  </CurrencyProvider>
                  </BiometricUnlockProvider>
                  </RegionProvider>
                </AuthProvider>
              </NetworkProvider>
            </PostHogProvider>
          </ThemeProvider>
        </SafeAreaProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

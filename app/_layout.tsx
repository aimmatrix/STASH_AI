import '../lib/web/bottomSheetShim';
import '../lib/i18n/alertTranslator';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold, Inter_900Black, useFonts } from '@expo-google-fonts/inter';
import { JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import * as Sentry from '@sentry/react-native';
import * as Notifications from 'expo-notifications';
import { Stack, router, useGlobalSearchParams, usePathname, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Platform, View } from 'react-native';
import { UsernameForm } from '../components/UsernameGate';
import { InvitesBanner } from '../components/InvitesBanner';
import { GoalInviteCard } from '../components/GoalInviteCard';
import { presentGoalInviteCard } from '../lib/goalInviteStore';
import { PENDING_INVITE_KEY } from './join-goal/[code]';
import { PENDING_CHALLENGE_INVITE_KEY } from './join-challenge/[code]';
import { parseInviteUrl } from '../lib/inviteLinks';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PostHogProvider } from 'posthog-react-native';
import { posthog } from '../lib/posthog';
import {
  clearQuickExpenseOpenRequest,
  requestQuickExpenseOpen,
  subscribeToQuickExpenseRequests,
} from '../lib/quickExpenseEvents';
import {
  clearQuickSubscriptionOpenRequest,
  requestQuickSubscriptionOpen,
  subscribeToQuickSubscriptionRequests,
} from '../lib/quickSubscriptionEvents';

import { NewBadgeModal } from '../components/achievements/NewBadgeModal';
import { ProPaywallHost } from '../components/ProPaywallHost';
import { ProWelcomeHost } from '../components/pro/ProWelcomeHost';
import { AnimatedSplashScreen, SPLASH_TOTAL_MS } from '../components/AnimatedSplashScreen';
import { BiometricVault } from '../components/BiometricVault';
import { QuickExpenseModal } from '../components/QuickExpenseModal';
import { QuickSubscriptionModal } from '../components/QuickSubscriptionModal';
import { RoundupToast } from '../components/RoundupToast';
import { scheduleAppRatingNotification, scheduleWeeklySummaryNotification } from '../lib/notificationService';
import { runEnvCheck } from '../lib/envCheck';
import { initAppsFlyer } from '../lib/appsflyer';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { OfflineBanner } from '../components/OfflineBanner';
import { AuthTimeoutBanner } from '../components/AuthTimeoutBanner';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { BiometricUnlockProvider, useBiometricUnlock } from '../context/BiometricUnlockContext';
import { useInAppChatNotifier } from '../hooks/useInAppChatNotifier';
import { CurrencyProvider } from '../context/CurrencyContext';
import { IncomeModeProvider } from '../hooks/useIncomeMode';
import { LanguageProvider } from '../context/LanguageContext';
import { NetworkProvider } from '../context/NetworkContext';
import { openGlobalPaywall, ProStatusProvider } from '../context/ProStatusContext';
import { RegionProvider } from '../context/RegionProvider';
import { GoalsProvider } from '../hooks/useGoals';
import { startShakeDetector, stopShakeDetector, onShake } from '../lib/shakeDetector';
import { getShakeEnabled, onShakeEnabledChange } from '../lib/shakePrefs';
import { restoreDeadLetterOnNewBuild, startAutoSync } from '../lib/offlineQueue';
import { currentAppVersion } from '../lib/whatsNew';
import { maybeRequestReview, openReviewFlow } from '../lib/reviewPrompt';
import { redeemPendingReferral, captureReferralFromDeepLink } from '../lib/referral';
import { syncProfileTimezone } from '../lib/timezoneSync';
import { supabase } from '../lib/supabase';
import { canUseSolonCall } from '../lib/subscription';
import { Analytics, screen as trackScreen } from '../lib/analytics';
import { emitHourlyHoursPrompt } from '../lib/hourlyPayPromptEvents';
import "../global.css";
// Storage key for a pending split-bill invite. Read by app/join-split/[code]
// or the split-bill list screen after auth completes.
export const PENDING_SPLIT_INVITE_KEY = 'pending_split_invite_code';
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
  // Family Monitoring: consent events from notify-chore (which also carry
  // `event`) and spending-limit alerts from notify-family-limits.
  | { type: 'family_monitor'; link_id?: string; event?: string }
  // Family links from notify-chore: 'link_requested' (a friend asked to add
  // you as family) and 'joined'. Both open the hub, which owns accept/decline.
  | { type: 'family_link'; link_id?: string; event?: string }
  // Family chores from notify-chore: assigned/submitted/approved/declined/
  // requested/gift/cancelled, carrying the chore id.
  | { type: 'family_chore'; chore_id?: string; event?: string };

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
 * routing; audit and Atlas land on their actual surfaces.
 */
async function routeLifecycleTarget(target: string): Promise<void> {
  if (target === 'solon') {
    try {
      const access = await canUseSolonCall();
      if (access.allowed) {
        const path = access.isFreeCall ? '/solon-call?freeCall=1' : '/solon-call';
        const deepLink = access.isFreeCall ? 'stashai:///solon-call?freeCall=1' : 'stashai:///solon-call';
        pushRoute(path as Href, deepLink);
        return;
      }
      Analytics.solonCallBlocked({ reason: 'not_eligible' });
      openGlobalPaywall('solon_push');
    } catch {
      // Gate CHECK failed (offline, auth hiccup) — that is not a verdict on
      // eligibility. Route to the call screen and let the server gate decide;
      // paywalling a Pro user over a transient read error is worse than an
      // ineligible free user hitting the in-call gate.
      Analytics.solonCallBlocked({ reason: 'gate_error' });
      pushRoute('/solon-call' as Href, 'stashai:///solon-call');
    }
    return;
  }
  if (target === 'audit') {
    pushRoute('/(tabs)/audit' as Href, 'stashai:///(tabs)/audit');
    return;
  }
  if (target === 'atlas') {
    pushRoute('/assistant/atlas' as Href, 'stashai:///assistant/atlas');
    return;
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
}

/**
 * Route a `data.type`-tagged notification tap. Mirrors the pattern existing
 * action-tagged taps use (router.push, falling back to Linking).
 */
function handleTypedNotificationTap(data: unknown): void {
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
  if (data.type === 'friend_request' || data.type === 'friend_accepted') {
    try {
      router.push('/(tabs)/friends' as Href);
    } catch {
      try { Linking.openURL('stashai:///(tabs)/friends').catch(() => {}); } catch {}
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
    Linking.openURL('https://apps.apple.com/app/id6760971684').catch(() => {});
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
    void routeLifecycleTarget(target);
    return;
  }
  if (data.type === 'promo_expiry') {
    // Free-Pro promo ending (supabase/functions/promo-expiry, T-3 / T-1).
    // Land on the dashboard, where the countdown banner lives, then open the
    // paywall directly — the push promised "keep Pro in one tap". The 600ms is
    // only so the paywall lands AFTER the dashboard route, not before it.
    //
    // The old retry-then-/upgrade ladder here existed because openGlobalPaywall
    // could fail on a cold start before ProStatusProvider registered itself.
    // The request now goes into lib/paywallStore.ts — module state, no
    // registration — so it cannot be dropped.
    void routeLifecycleTarget('dashboard');
    setTimeout(() => { openGlobalPaywall('promo_expiry'); }, 600);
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
  if (data.type === 'family_monitor') {
    // Monitoring ask / accept / decline / stop, and the spending-limit alerts
    // → the link's monitoring screen, which renders each side its own half.
    // Without a link_id there is nothing to open, so fall back to the hub.
    const linkId = typeof (data as { link_id?: unknown }).link_id === 'string'
      ? (data as { link_id: string }).link_id
      : '';
    const target = linkId ? `/family/monitor/${linkId}` : '/family';
    try {
      router.push(target as Href);
    } catch {
      try { Linking.openURL(`stashai://${target}`).catch(() => {}); } catch {}
    }
    return;
  }
  if (data.type === 'family_link') {
    // The request itself lives on the hub (both the accept/decline card and
    // the "waiting for X" one), so there is nothing per-link to deep-link to.
    try {
      router.push('/family' as Href);
    } catch {
      try { Linking.openURL('stashai:///family').catch(() => {}); } catch {}
    }
    return;
  }
  if (data.type === 'family_chore') {
    const choreId = typeof (data as { chore_id?: unknown }).chore_id === 'string'
      ? (data as { chore_id: string }).chore_id
      : '';
    const target = choreId ? `/family/chore/${choreId}` : '/family';
    try {
      router.push(target as Href);
    } catch {
      try { Linking.openURL(`stashai://${target}`).catch(() => {}); } catch {}
    }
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

/** Deep-link target for the daily check-in reminder (`action: 'scan_expenses'`). */
function navigateToScanExpenses(): void {
  try {
    router.push('/scan-expenses' as Href);
  } catch {
    try { Linking.openURL('stashai:///scan-expenses').catch(() => {}); } catch {}
  }
}

// Initialize Sentry for crash reporting (no-op if DSN is empty)
const SENTRY_DSN = process.env.EXPO_PUBLIC_SENTRY_DSN ?? '';

// Redact token/PII-shaped substrings before anything reaches Sentry. Covers
// JWTs, Bearer tokens, OAuth token/code query params, provider API keys, and
// email addresses — this is a finance app, so auth and bank-flow strings must
// never leave the device in a crash report.
const SENTRY_REDACTORS: { re: RegExp; sub: string }[] = [
  { re: /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, sub: '[redacted-jwt]' },
  { re: /Bearer\s+[A-Za-z0-9._-]+/gi, sub: 'Bearer [redacted]' },
  // Token-shaped keys in EITHER `key=value` (query) OR `"key":"value"` (JSON)
  // form, quoted or not — catches opaque (non-JWT) refresh tokens too. Bare
  // `code`/`token` are deliberately excluded: they over-match benign diagnostics
  // like `status code=500` / `retry token=3`. Specific token keys are covered.
  { re: /\b(access_token|refresh_token|id_token|api[_-]?key|client_secret|password)"?\s*[=:]\s*"?[^&\s"']+/gi, sub: '$1=[redacted]' },
  { re: /AIza[0-9A-Za-z_-]{35}/g, sub: '[redacted-key]' },
  { re: /sk-[A-Za-z0-9]{20,}/g, sub: '[redacted-key]' },
  { re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, sub: '[redacted-email]' },
];

function sentryRedact(text: unknown): string | undefined {
  if (typeof text !== 'string') return undefined;
  let out = text;
  for (const { re, sub } of SENTRY_REDACTORS) out = out.replace(re, sub);
  return out;
}

// Drop everything after the path so OAuth callback URLs (?code=, #access_token=)
// never ride along in a breadcrumb, request URL, or span attribute.
function sentryStripUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const cut = url.split(/[?#]/)[0];
  return sentryRedact(cut) ?? cut;
}

// Strip URL/query fields off a request object in place (shared by error + txn).
function sentryScrubRequest(request: any): void {
  if (!request) return;
  if (request.url) request.url = sentryStripUrl(request.url) ?? request.url;
  delete request.query_string;
  delete request.headers; // Authorization / Cookie
  delete request.cookies;
  delete request.data;
}

if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    tracesSampleRate: 0.2,
    environment: __DEV__ ? 'development' : 'production',
    enabled: !__DEV__,
    sendDefaultPii: false,
    beforeBreadcrumb(breadcrumb: any) {
      try {
        // Console breadcrumbs capture app console.warn/error text (auth + bank
        // flow messages) — drop them wholesale.
        if (breadcrumb?.category === 'console') return null;
        if (breadcrumb?.message) breadcrumb.message = sentryRedact(breadcrumb.message) ?? breadcrumb.message;
        if (breadcrumb?.data?.url) breadcrumb.data.url = sentryStripUrl(breadcrumb.data.url) ?? breadcrumb.data.url;
        return breadcrumb;
      } catch {
        return null; // fail closed — drop the breadcrumb rather than send it unscrubbed
      }
    },
    beforeSend(event: any) {
      try {
        if (event?.message) event.message = sentryRedact(event.message) ?? event.message;
        sentryScrubRequest(event?.request);
        for (const ex of Array.isArray(event?.exception?.values) ? event.exception.values : []) {
          if (ex?.value) ex.value = sentryRedact(ex.value) ?? ex.value;
        }
        for (const bc of Array.isArray(event?.breadcrumbs) ? event.breadcrumbs : []) {
          if (bc?.message) bc.message = sentryRedact(bc.message) ?? bc.message;
          if (bc?.data?.url) bc.data.url = sentryStripUrl(bc.data.url) ?? bc.data.url;
        }
        return event;
      } catch {
        return null; // fail closed — a scrubbing failure must not leak an unscrubbed event
      }
    },
    // Performance/transaction envelopes flow through a SEPARATE hook — beforeSend
    // never runs on them. With tracesSampleRate > 0, sampled spans carry raw
    // http.url attributes (incl. query strings), so scrub them here too.
    beforeSendTransaction(event: any) {
      try {
        sentryScrubRequest(event?.request);
        for (const span of Array.isArray(event?.spans) ? event.spans : []) {
          if (typeof span?.description === 'string') span.description = sentryStripUrl(span.description) ?? span.description;
          const d = span?.data;
          if (d) for (const k of ['http.url', 'url', 'http.query', 'http.fragment']) {
            if (typeof d[k] === 'string') d[k] = sentryStripUrl(d[k]) ?? d[k];
          }
        }
        const traceData = event?.contexts?.trace?.data;
        if (traceData) for (const k of ['http.url', 'url']) {
          if (typeof traceData[k] === 'string') traceData[k] = sentryStripUrl(traceData[k]) ?? traceData[k];
        }
        return event;
      } catch {
        return null; // fail closed
      }
    },
  });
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
    Sentry.captureException(err);
  }
  console.error('[envCheck] Missing required env vars — app may not function correctly:', err);
}

function UsernameGateMount() {
  const { user, isLoading, username, hasCompletedOnboarding, signOut } = useAuth();
  if (isLoading || !user) return null;
  // Wait until the profile fetch completes before deciding to show the gate.
  // Without this guard, every cold start flashes the modal for a beat because
  // applySession() flips isLoading→false before fetchProfileStatus() has
  // populated `username`. `hasCompletedOnboarding` is set in the same
  // post-fetch step, so we use it as the "profile loaded" signal.
  if (hasCompletedOnboarding === null) return null;
  // Only gate the LEGACY cohort: users who completed onboarding before the
  // username step existed (2026-05-18). Fresh signups now pick a username
  // inside OnboardingFlow's identity step, so this gate must not fire for
  // mid-onboarding users — they'd hit a duplicate prompt.
  if (hasCompletedOnboarding !== true) return null;
  if (username) return null;
  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => { /* non-dismissable */ }}
    >
      <View style={{ flex: 1, backgroundColor: '#0A0A0A' }}>
        <UsernameForm mode="onboarding" onSignOut={signOut} />
      </View>
    </Modal>
  );
}

function RootLayoutNav({ splashFinished }: { splashFinished: boolean }) {
  const { isLoading, user } = useAuth();
  const { notifyUnlock } = useBiometricUnlock();
  useInAppChatNotifier();
  const [quickExpenseVisible, setQuickExpenseVisible] = useState(false);
  const quickExpenseVisibleRef = useRef(false);
  const [quickSubscriptionVisible, setQuickSubscriptionVisible] = useState(false);
  const quickSubscriptionVisibleRef = useRef(false);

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

  // AppsFlyer: start the SDK (and, first, the ATT prompt) once the app is
  // actually interactive. Deliberately NOT at module load — the ATT alert
  // stacked on the splash screen reads as spam and converts badly. No user
  // needed: the install is what's being attributed, and sign-in later attaches
  // the customer user id via identifyUser(). No-ops entirely on Android, in
  // Expo Go, and in any build without the AppsFlyer keys.
  useEffect(() => {
    const timer = setTimeout(() => {
      void initAppsFlyer();
    }, SPLASH_TOTAL_MS);
    return () => clearTimeout(timer);
  }, []);

  // Start auto-sync of offline queue when user is authenticated.
  // Banner + dashboard listen to offline events emitted by flushQueue;
  // keep this callback for dev visibility (synced/failed).
  useEffect(() => {
    if (!user) return;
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
  const timezoneSyncedForRef = useRef<string | null>(null);
  useEffect(() => {
    if (!user || timezoneSyncedForRef.current === user.id) return;
    timezoneSyncedForRef.current = user.id;
    syncProfileTimezone(user.id).catch(() => {});
  }, [user]);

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

  // Handle "Quick Expense" notification tap — opens the quick expense modal.
  // All TurboModule and AsyncStorage calls here are wrapped: on iOS 26 + new
  // architecture, these can throw ObjC exceptions from the native queue at
  // cold start (see crash 72D1C937 on build 1.0.0(1)).
  useEffect(() => {
    let sub: { remove: () => void } | null = null;

    try {
      // Cold-start: app was killed when user tapped the notification.
      // Single pickup feeds both action-based and type-based handlers below.
      Notifications.getLastNotificationResponseAsync().then((response) => {
        if (!response) return;
        const ageMs = Date.now() - response.notification.date * 1000;
        if (ageMs > 30000) return; // ignore stale responses older than 30 s
        const data = response.notification.request.content.data;
        if (data?.action === 'quick_expense' && !quickExpenseVisibleRef.current) {
          openQuickExpense();
        } else if (data?.action === 'scan_expenses') {
          navigateToScanExpenses();
        } else if (data?.action === 'rate_app') {
          void openReviewFlow();
        } else if (data?.action === 'hourly_hours_prompt') {
          emitHourlyHoursPrompt();
        } else if (!data?.action) {
          // Typed `data.type` notifications (push, sent from edge functions).
          handleTypedNotificationTap(data);
        }
      }).catch(() => {});
    } catch {
      // TurboModule bridge not ready yet — ignore; warm-start listener covers this.
    }

    try {
      sub = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data;
        if (data?.action === 'quick_expense' && !quickExpenseVisibleRef.current) {
          openQuickExpense();
        } else if (data?.action === 'scan_expenses') {
          navigateToScanExpenses();
        } else if (data?.action === 'weekly_summary') {
          // Signal the dashboard to open the weekly recap modal
          AsyncStorage.setItem('pending_weekly_recap_open', '1').catch(() => {});
        } else if (data?.action === 'rate_app') {
          // One-time App Store rating push — open the rating flow (native sheet,
          // falling back to the store page).
          void openReviewFlow();
        } else if (data?.action === 'hourly_hours_prompt') {
          emitHourlyHoursPrompt();
        } else {
          // Typed `data.type` notifications (push, sent from edge functions).
          // See `NotificationData` union: card_due, large_transaction, goal_payout, ...
          handleTypedNotificationTap(data);
        }
      });
    } catch {
      // Listener registration failed — app continues without cold-start notification handling.
    }

    // FIX (BUG-26-9): pick up Siri-Shortcut deep-link flag set by the
    // stashai://quick-expense handler in the root deep-link effect. Works
    // from both warm-open and cold-start paths.
    try {
      AsyncStorage.getItem('pending_quick_expense_open').then((v) => {
        if (v === '1') {
          openQuickExpense();
        }
      }).catch(() => {});
    } catch {
      // AsyncStorage not ready — flag will be picked up on next focus.
    }

    // Same pattern for the Quick Subscription Siri Shortcut.
    try {
      AsyncStorage.getItem('pending_quick_subscription_open').then((v) => {
        if (v === '1') {
          openQuickSubscription();
        }
      }).catch(() => {});
    } catch {
      // AsyncStorage not ready — flag will be picked up on next focus.
    }

    return () => {
      try { sub?.remove(); } catch { /* noop */ }
    };
  }, [openQuickExpense, openQuickSubscription, user]);

  // Redeem a pending referral as soon as the user is signed in — the referee's
  // 14 days land at sign-up (option A, 2026-09-17); the referrer's reward is
  // claimed separately on the referee's first activation. Cheap no-op without
  // a pending code; also retries a redemption that failed offline.
  useEffect(() => {
    if (user) void redeemPendingReferral();
  }, [user]);

  if (isLoading) {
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

  const content = (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#111827' } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="join-goal/[code]" />
      <Stack.Screen name="join-challenge/[code]" />
      <Stack.Screen name="credit-card/[id]" />
      <Stack.Screen name="cashflow" />
      <Stack.Screen name="net-worth" />
      <Stack.Screen name="money-personality" />
      <Stack.Screen name="runway" />
      <Stack.Screen name="challenges" options={{ headerShown: false }} />
      <Stack.Screen name="summer" options={{ headerShown: false }} />
      <Stack.Screen name="family" options={{ headerShown: false }} />
      <Stack.Screen name="challenge-chat/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="compare" />
      <Stack.Screen name="debt-help" />
      <Stack.Screen name="debts" />
      <Stack.Screen name="credit-health" />
      <Stack.Screen name="quick-expense" />
      <Stack.Screen name="quick-subscription" />
      <Stack.Screen name="widget-reveal" />
      <Stack.Screen name="siri-action" options={{ headerShown: false }} />
      <Stack.Screen name="scan-expenses" />
      <Stack.Screen name="simulator" />
      <Stack.Screen name="goal-chat/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="goal-journal/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="assistant/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="uk-tax" options={{ headerShown: false }} />
      <Stack.Screen name="region-tax" options={{ headerShown: false }} />
      <Stack.Screen name="region-tax-chat" options={{ headerShown: false }} />
      <Stack.Screen name="solon-bench" options={{ headerShown: false }} />
      <Stack.Screen name="solon-call" options={{ headerShown: false, presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="add-friend/[username]" options={{ headerShown: false }} />
      <Stack.Screen name="+not-found" />
    </Stack>
  );

  const modal = (
    <>
      <QuickExpenseModal
        visible={quickExpenseVisible}
        onClose={() => setQuickExpenseVisible(false)}
      />
      <QuickSubscriptionModal
        visible={quickSubscriptionVisible}
        onClose={() => setQuickSubscriptionVisible(false)}
      />
      <RoundupToast />
    </>
  );

  if (user) {
    return (
      <BiometricVault splashFinished={splashFinished} onUnlock={notifyUnlock}>
        {content}
        {modal}
      </BiometricVault>
    );
  }

  return (
    <>
      {content}
      {/* No {modal} when signed out (widget-audit B1): the Quick Expense
          modal is not gated on auth internally — a stashai://quick-expense
          deep link (widget tap, App Intent) while logged out rendered a full
          expense form OVER the login screen whose Save silently no-ops and
          loses the typed input. The pending_quick_expense_open flag survives
          in AsyncStorage, so the modal opens after sign-in instead. */}
    </>
  );
}

export default function RootLayout() {
  // Fonts load in parallel behind the animated splash; we no longer gate any
  // effect on `loaded` (the weekly-summary scheduling that used it moved to a
  // user-gated effect), so the return value is intentionally unused.
  useFonts({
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
  const pathname = usePathname();
  const params = useGlobalSearchParams();
  const previousPathname = useRef<string | undefined>(undefined);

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
    }
  }, [pathname, params]);

  // ── Deep link handler ─────────────────────────────────────────────────
  useEffect(() => {
    const handleDeepLink = (event: { url: string }) => {
      const { url } = event;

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
        const key = invite.kind === 'split'
          ? PENDING_SPLIT_INVITE_KEY
          : invite.kind === 'challenge'
            ? PENDING_CHALLENGE_INVITE_KEY
            : PENDING_INVITE_KEY;
        AsyncStorage.setItem(key, invite.code).catch(() => {});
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
        requestQuickExpenseOpen();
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

  // Hide the native splash as soon as possible — our animated splash covers
  // the UI while fonts continue loading in the background. This removes the
  // font-load delay from the cold-start critical path.
  useEffect(() => {
    try {
      SplashScreen.hideAsync().catch(() => {});
    } catch { /* noop */ }
  }, []);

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
  }, []);

  useEffect(() => {
    if (!showSplash) return;

    // Reanimated should call onFinish after ~3.35s, but native cold starts can
    // occasionally miss that callback. Never let the splash overlay trap the UI.
    const fallbackId = setTimeout(() => {
      setShowSplash(false);
    }, SPLASH_FALLBACK_MS);

    return () => clearTimeout(fallbackId);
  }, [showSplash]);

  // FIX (BUG-26-1): splash only waits for its own animation to finish — it
  // no longer holds the UI back on font loading. The Inter fonts load in
  // parallel and swap in once ready; the brief system-font flash is
  // infinitely better than an extra 1.5–3s of splash on first install.
  // Auth, dashboard fetch, and biometric hardware detection now warm up
  // behind the splash, so the first paint is already usable when it fades.
  const splashVisible = showSplash;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ErrorBoundary>
        <SafeAreaProvider>
          <ThemeProvider value={DarkTheme}>
            <PostHogProvider
              client={posthog}
              autocapture={{
                captureScreens: false,
                captureTouches: true,
                propsToCapture: ['testID'],
              }}
            >
              <NetworkProvider>
                <AuthProvider>
                  <RegionProvider>
                  <BiometricUnlockProvider>
                  <CurrencyProvider>
                  <LanguageProvider>
                  <IncomeModeProvider>
                  <ProStatusProvider>
                    <GoalsProvider>
                    <RootLayoutNav splashFinished={!showSplash} />
                    {/* The ONE paywall mount (was 15, one per presenting
                        screen). It lives HERE, not inside ProStatusProvider,
                        and that is load-bearing: a provider renders no view, so
                        `<Provider>{children}<Paywall/></Provider>` flattens into
                        this sibling list — and it landed AFTER the splash below.
                        Invisible while the paywall owned a native window;
                        sibling order is paint order the moment it is an
                        absoluteFill overlay.

                        Its layout parent is the GestureHandlerRootView at
                        flex:1 — window-sized, no navigator header, no tab bar.
                        That is the precondition for ScreenOverlay: nothing left
                        painting or tappable over a blocking paywall, and the
                        paywall's window-space `insets.top` counted once. Nothing
                        in the type system enforces this; do not re-mount it
                        inside a screen.

                        Neighbours, already checked: AnimatedSplashScreen has
                        zIndex 999 and renders after, so it covers the paywall
                        either way; NewBadgeModal / ReferralGrantedModal /
                        InvitesBanner / GoalInviteCard are ScreenOverlay siblings
                        rendered after and therefore sit above it (fine — small
                        transient cards); ProWelcomeModal is still a native
                        non-transparent Modal, so the purchase celebration always
                        wins, which is the order we want. */}
                    <ProPaywallHost />
                    <NewBadgeModal />
                    {/* Full-screen Pro welcome. Mounted at the root (not on the
                        dashboard) because purchases complete on /solon-call,
                        /assistant/[id] and /cashflow too. Gated on the splash so
                        the celebration never fires underneath it. */}
                    <ProWelcomeHost enabled={!showSplash} />
                    <OfflineBanner />
                    <AuthTimeoutBanner />
                    {/* Re-mounted 2026-05-19: ~102 of 107 onboarded users have
                        username IS NULL (legacy cohort from before the username
                        step was added to onboarding). Gate now strictly guards
                        on hasCompletedOnboarding === true so fresh signups
                        going through the new onboarding flow are unaffected. */}
                    <UsernameGateMount />
                    <InvitesBanner />
                    <GoalInviteCard />
                    <StatusBar style="light" />
                    {splashVisible && <AnimatedSplashScreen onFinish={handleSplashFinish} />}
                    </GoalsProvider>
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

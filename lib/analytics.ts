/**
 * Stash AI Analytics — thin wrapper around posthog-react-native SDK.
 *
 * All events flow through the shared PostHog client in lib/posthog.ts,
 * which is also used by PostHogProvider in app/_layout.tsx.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { posthog } from './posthog';

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
type JsonProps = { [key: string]: JsonValue };

// ─── Identify ────────────────────────────────────────────────────────────────

/**
 * Link the anonymous distinct ID to a known user ID.
 * Call this right after sign-in / sign-up.
 */
export function identifyUser(
  userId: string,
  properties?: JsonProps
): void {
  posthog.identify(userId, {
    $set: properties ?? {},
    $set_once: { first_seen_at: new Date().toISOString() },
  });
}

// ─── Track ───────────────────────────────────────────────────────────────────

/**
 * Track a custom event.
 *
 * Usage:
 *   track('transaction_logged', { category: 'Food', amount: 12.50 });
 */
export function track(
  event: string,
  properties?: JsonProps
): void {
  try {
    posthog.capture(event, properties);
  } catch {
    // Analytics must never crash the app
  }
}

// ─── Pre-defined events ───────────────────────────────────────────────────────

export const Analytics = {
  // Auth
  signUp: () => track('sign_up'),
  signIn: () => track('sign_in'),
  signOut: () => track('sign_out'),

  // Onboarding
  onboardingStarted: () => track('onboarding_started'),
  onboardingCompleted: (props?: { living_situation: string; primary_goal: string }) =>
    track('onboarding_completed', props),
  onboardingStepCompleted: (step: string) =>
    track('onboarding_step_completed', { step }),

  // Activation — the first genuine value moment. Prefer markActivatedOnce()
  // (below) at call sites so this fires exactly once per install.
  activated: (props: { first_action: string }) => track('activated', props),

  // Core actions
  transactionLogged: (props: { category: string; amount: number; currency?: string }) =>
    track('transaction_logged', props),
  potCreated: () => track('pot_created'),
  potDeposited: (props: { amount: number; pot_name: string }) =>
    track('pot_deposited', props),
  potWithdrawn: (props: { amount: number; pot_name: string; reason?: string }) =>
    track('pot_withdrawn', props),
  goalCreated: (props?: { is_shared: boolean; has_target_date: boolean; target_amount: number }) =>
    track('goal_created', props),
  goalInviteShared: (props: { invite_code: string }) =>
    track('goal_invite_shared', props),
  subscriptionDetected: () => track('subscription_detected'),

  // Atlas (AI)
  atlasChatOpened: () => track('atlas_chat_opened'),
  atlasMessageSent: (props: { isPro: boolean }) =>
    track('atlas_message_sent', props),
  atlasLimitReached: () => track('atlas_limit_reached'),

  // Solon (AI voice call) — the headline differentiator. Was completely
  // un-instrumented, so voice usage/retention was invisible. `solonCallStarted`
  // fires when the call screen opens (a call attempt); `solonCallEnded` fires
  // once from the screen's teardown — the single path every exit funnels
  // through — carrying how the call went (turns, errors, why it ended).
  solonCallStarted: () => track('solon_call_started'),
  solonCallEnded: (props: {
    duration_sec: number;
    turns: number;
    error_count: number;
    end_reason: 'user' | 'fatal' | 'unmount';
  }) => track('solon_call_ended', props),

  // Monetisation
  paywallViewed: (props?: { trigger?: string }) =>
    track('paywall_viewed', props),
  subscriptionStarted: (props: { product_id: string; price: number }) =>
    track('subscription_started', props),
  subscriptionCancelled: () => track('subscription_cancelled'),
  freeTrialStarted: () => track('free_trial_started'),
  // Exit surveys — churn reasons. `reason` is a stable id from
  // lib/exitSurveyReasons (or 'skipped'); `detail` is free-text for "Other".
  subscriptionCancelledSurvey: (props: { reason: string; detail?: string; was_pro: boolean }) =>
    track('subscription_cancelled_survey', props),
  accountDeletionSurvey: (props: { reason: string; detail?: string; was_pro: boolean }) =>
    track('account_deletion_survey', props),
  // Fired when a user explicitly chooses to cancel (taps "Cancel subscription"
  // in-app, or the cancel option inside RevenueCat's Customer Center).
  subscriptionCancelIntent: (props?: { source?: string }) =>
    track('subscription_cancel_intent', props),

  // Activation aha CTA — the dashboard "Ask Atlas about this" bridge that turns
  // the passive AI Whisper insight into a one-tap Atlas chat (growth plan #1).
  // The shown→tapped→atlas_message_sent funnel measures the activation lift.
  ahaCtaShown: () => track('aha_cta_shown'),
  ahaCtaTapped: () => track('aha_cta_tapped'),
  // Onboarding → chat bridge (growth plan #2): user tapped "Ask Atlas about my
  // plan" on the budget reveal and gets dropped into Atlas after onboarding.
  onboardingAskAtlas: () => track('onboarding_ask_atlas'),
  // Daily-insight habit streak (growth plan #5) — fired only when a streak day
  // milestone is newly reached, so it tracks habit formation, not every open.
  insightStreakMilestone: (days: number) => track('insight_streak_milestone', { days }),

  // Dashboard
  dashboardViewed: () => track('dashboard_viewed'),
  budgetViewed: () => track('budget_viewed'),
  auditViewed: () => track('audit_viewed'),

  // Smart Import
  smartImportStarted: (props?: { source?: string }) =>
    track('smart_import_started', props),
  smartImportCompleted: (props: { source: string; transaction_count?: number; subscriptions_detected?: number }) =>
    track('smart_import_completed', props),
};

// ─── Activation (fire once per install) ───────────────────────────────────────

const ACTIVATED_FLAG_KEY = 'analytics:activated_v1';

/**
 * Fire the `activated` event exactly once per install — the first time the user
 * reaches a genuine value moment (logs their first transaction, completes a
 * smart import). Also stamps an `activated_at` person property via `$set_once`
 * so PostHog retention cohorts can be split by activation. Safe to call on every
 * value moment; subsequent calls no-op. Never throws.
 */
export async function markActivatedOnce(firstAction: string): Promise<void> {
  try {
    const already = await AsyncStorage.getItem(ACTIVATED_FLAG_KEY);
    if (already) return;
    await AsyncStorage.setItem(ACTIVATED_FLAG_KEY, new Date().toISOString());
    try {
      posthog.capture('activated', {
        first_action: firstAction,
        $set_once: {
          activated_at: new Date().toISOString(),
          activation_action: firstAction,
        },
      });
    } catch {
      // analytics must never crash the app
    }
  } catch {
    // AsyncStorage unavailable — skip silently; a later value moment retries.
  }
}

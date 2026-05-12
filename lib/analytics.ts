/**
 * Stash AI Analytics — thin wrapper around posthog-react-native SDK.
 *
 * All events flow through the shared PostHog client in lib/posthog.ts,
 * which is also used by PostHogProvider in app/_layout.tsx.
 */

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

  // Core actions
  transactionLogged: (props: { category: string; amount: number; currency: string }) =>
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

  // Monetisation
  paywallViewed: (props?: { trigger?: string }) =>
    track('paywall_viewed', props),
  subscriptionStarted: (props: { product_id: string; price: number }) =>
    track('subscription_started', props),
  subscriptionCancelled: () => track('subscription_cancelled'),
  freeTrialStarted: () => track('free_trial_started'),

  // Dashboard
  dashboardViewed: () => track('dashboard_viewed'),
  budgetViewed: () => track('budget_viewed'),
  auditViewed: () => track('audit_viewed'),

  // Smart Import
  smartImportStarted: () => track('smart_import_started'),
  smartImportCompleted: (props: { transaction_count: number }) =>
    track('smart_import_completed', props),
};

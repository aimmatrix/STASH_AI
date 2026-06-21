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

  // Free Solon call (growth plan #7) — every new user gets ONE Solon voice call
  // in their first 7 days. `offered` fires once when the celebratory banner is
  // shown; `taken` fires when they actually start the free call. The
  // offered→taken→solon_call_started funnel measures pickup of the differentiator.
  // Added 2026-06-14.
  solonFreeCallOffered: () => track('solon_free_call_offered'),
  solonFreeCallTaken: () => track('solon_free_call_taken'),

  // First-run "First Wins" — the cinematic hero + persistent 3-win checklist
  // that replaced the passive 5-slide dashboard tutorial (which everyone
  // skipped). The funnel hero_shown → hero_completed → card_shown →
  // row_completed(read) → first_wins_completed measures whether the new
  // first-run actually drives session-1 activation. Added 2026-06-17.
  firstRunHeroShown: () => track('first_run_hero_shown'),
  firstRunHeroCompleted: () => track('first_run_hero_completed'),
  firstWinsCardShown: (props: { initial_progress: number }) =>
    track('first_wins_card_shown', props),
  firstWinsRowTapped: (props: { row: 'read' | 'expense' }) =>
    track('first_wins_row_tapped', props),
  firstWinsRowCompleted: (props: { row: 'read' | 'expense' | 'account' }) =>
    track('first_wins_row_completed', props),
  firstWinsCompleted: () => track('first_wins_completed'),

  // Guided coach-mark walkthrough — the "show me how" tour that spotlights real
  // dashboard elements after the hero. shown → completed measures whether new
  // users actually learn the UI vs skip. Added 2026-06-17.
  coachWalkthroughShown: () => track('coach_walkthrough_shown'),
  coachWalkthroughCompleted: () => track('coach_walkthrough_completed'),
  coachWalkthroughSkipped: (props: { at_step: number }) =>
    track('coach_walkthrough_skipped', props),
  // "Ask your coach" example prompts — the aha driver. `chip` is the stable
  // ENGLISH text (not the localized display) so events don't fragment by
  // locale. The finale lives at the end of the walkthrough; the empty-prompt
  // chips live on the coach's empty thread (the long-run habit). Added 2026-06-17.
  coachFinaleChipTapped: (props: { chip: string; position: number }) =>
    track('coach_finale_chip_tapped', props),
  coachEmptyPromptTapped: (props: { chip: string; position: number }) =>
    track('coach_empty_prompt_tapped', props),
  // The persistent "Scan instead" CTA in the log-transaction sheet — surfaces
  // the screenshot scanner at the moment a user is about to type. Added 2026-06-17.
  logSheetScanTapped: () => track('log_sheet_scan_tapped'),

  // Unified Coach front door — the Chat tab now leads with ONE coach offering
  // two actions (Message → Atlas text, Call → Solon voice) instead of three
  // co-equal "strangers" (Atlas/Solon/Simulator). This was the clearest
  // activation-path confusion: new users couldn't tell who to talk to. The
  // tapped events let us see which door new users actually pick. Added
  // 2026-06-17.
  coachMessageTapped: () => track('coach_message_tapped'),
  coachCallTapped: () => track('coach_call_tapped'),

  // Monetisation
  // `trigger` = what surfaced the paywall (e.g. 'atlas_limit', 'value_moment',
  // 'upgrade'). `arm` = the RevenueCat offering identifier served to the user
  // (e.g. 'default' vs 'default_redesign') — capturing it on every paywall view
  // AND conversion makes the RC paywall A/B (experiment prexp01673ed922)
  // evaluable in PostHog, not just inside RevenueCat (growth plan #9). Added
  // 2026-06-15.
  paywallViewed: (props?: { trigger?: string; arm?: string }) =>
    track('paywall_viewed', props),
  subscriptionStarted: (props: { product_id: string; price: number; arm?: string; trigger?: string }) =>
    track('subscription_started', props),
  subscriptionCancelled: () => track('subscription_cancelled'),
  freeTrialStarted: (props?: { arm?: string; trigger?: string }) =>
    track('free_trial_started', props),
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
  // Daily-logging habit streak — fired only when a transaction-log streak day
  // milestone is newly reached, tracking logging habit formation separately.
  loggingStreakMilestone: (days: number) => track('logging_streak_milestone', { days }),

  // Dashboard
  dashboardViewed: () => track('dashboard_viewed'),
  budgetViewed: () => track('budget_viewed'),
  auditViewed: () => track('audit_viewed'),

  // Smart Import
  smartImportStarted: (props?: { source?: string }) =>
    track('smart_import_started', props),
  smartImportCompleted: (props: { source: string; transaction_count?: number; subscriptions_detected?: number }) =>
    track('smart_import_completed', props),

  // Referral loop (growth plan #6) — added 2026-06-14. `referral_link_shared`
  // fires when the user actually completes an invite share (not on cancel);
  // `referral_redeemed` fires once on the referred user's activation when the
  // server grants both users a Pro window; `referral_redeem_failed` flags a
  // transient RPC error so the redeem→grant funnel's drop-off is visible.
  referralLinkShared: (props: { context: string; has_code: boolean }) =>
    track('referral_link_shared', props),
  referralRedeemed: (props: { reward_days: number; referrer_rewarded: boolean }) =>
    track('referral_redeemed', props),
  referralRedeemFailed: (props: { reason: string }) =>
    track('referral_redeem_failed', props),
  // `referral_code_entered` fires when a user types an invite code into the
  // onboarding field (the new-install attribution path); `valid` flags whether
  // it resolved to a real, non-self referrer.
  referralCodeEntered: (props: { valid: boolean }) =>
    track('referral_code_entered', props),

  // Lifecycle drip (growth plan §6) — added 2026-06-15. The server-driven
  // D0–D14 push/email sequence (lifecycle-push edge function) can't reach the
  // client analytics wrapper, so per-touch SENDS are logged server-side in the
  // lifecycle_messages table. This event captures the client side of the funnel:
  // a user TAPPING a lifecycle push, keyed by `touch` (e.g. 'd1_audit',
  // 'd8_winback'). lifecycle_push_tapped → activated measures the drip's lift.
  lifecyclePushTapped: (props: { touch: string }) =>
    track('lifecycle_push_tapped', props),

  // Affordability engine + product discovery (Feature A) — added 2026-06-21.
  // `affordabilityCheck` fires once per Atlas affordability response, carrying
  // the verdict and whether a price was stated. `productDiscoveryView` fires
  // when the product shelf is rendered. `productCardTap` + `affiliateLinkClick`
  // fire together when a user taps a product (both the UX and the revenue event).
  // `savePlanCreated` fires when the user taps "Start a Save Plan" on a RED verdict.
  affordabilityCheck: (p: { verdict: string; has_price: boolean; is_pro: boolean }) =>
    track('affordability_check', p),
  productDiscoveryView: (p: { query: string; count: number }) =>
    track('product_discovery_view', p),
  productCardTap: (p: { retailer: string; fit_tag: string; sponsored: boolean }) =>
    track('product_card_tap', p),
  affiliateLinkClick: (p: { retailer: string }) =>
    track('affiliate_link_click', p),
  savePlanCreated: (p: { amount: number; weeks: number }) =>
    track('save_plan_created', p),

  // Merchant savings nudge (Feature B) — added 2026-06-21.
  // `merchantNudgeShown` fires when the MerchantNudgeCard mounts (candidate
  // visible); `merchantNudgeClicked` fires if the user taps the card body;
  // `merchantNudgeDismissed` fires on either dismiss action, keyed by reason.
  merchantNudgeShown: (p: { category: string; est_saving: number }) =>
    track('merchant_nudge_shown', p),
  merchantNudgeClicked: (p: { category: string }) =>
    track('merchant_nudge_clicked', p),
  merchantNudgeDismissed: (p: { category: string; reason: 'dismiss' | 'optout' }) =>
    track('merchant_nudge_dismissed', p),

  // Receipt scan → split bill (Feature C) — added 2026-06-21.
  // `receiptScanned` fires after the AI returns parsed items (capture step).
  // `splitItemsCreated` fires when the user confirms the item list (review step).
  // `splitClaimMade` fires each time a participant claims an item (claim step).
  // `splitFinalized` fires on successful split bill creation (confirm step).
  receiptScanned: (p: { items: number }) =>
    track('receipt_scanned', p),
  splitItemsCreated: (p: { count: number }) =>
    track('split_items_created', p),
  splitClaimMade: (p: { item: string; even: boolean }) =>
    track('split_claim_made', p),
  splitFinalized: (p: { item_count: number; participant_count: number }) =>
    track('split_finalized', p),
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

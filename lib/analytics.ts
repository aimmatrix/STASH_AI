/**
 * Stash AI Analytics — thin wrapper around posthog-react-native SDK.
 *
 * All events flow through the shared PostHog client in lib/posthog.ts,
 * which is also used by PostHogProvider in app/_layout.tsx.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { CATEGORY_NAMES } from '../constants/Categories';
import { ACTIVATED_FLAG_KEY } from './activationFlag';
import type { NotificationPermissionState } from './notificationPermission';
import type { LoggingReminderSource } from './loggingReminder';
import type { CheckInSource } from './balanceCheckIn';
import type { MERCHANT_NUDGE_INTENT_ID } from './insightActions';
import { noteAnalyticsEvent } from './analyticsBus';
import { LEGACY_EVENTS, isCanonicalEvent, validateCanonical, type CanonicalEventName, type ShoppingSearchStatus } from './analyticsCatalogue';
import type { IdentityResetCause } from './analyticsContext';
import { featureForScreen, featureProps, screenFeatureProps } from './analyticsFeatures';
import {
  amountBand,
  currencyIso,
  recordPolicyViolation,
  sanitizeProps,
  type AmountBand,
  type ErrorCode,
} from './analyticsPolicy';
import { posthog } from './posthog';
import { normalizeScreenPath } from './screenTimer';
import type { FriendRequestSendSource, FriendsOpenSource, FriendsUseArea, FriendsUseScreen } from './friendsTracking';

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
type JsonProps = { [key: string]: JsonValue };

/** What `track()` accepts. The policy (lib/analyticsPolicy.ts) decides what is actually sent. */
export type AnalyticsProps = Record<string, unknown>;

/** The SDK's own property type, for the hand-off to `posthog.capture` / `posthog.screen`. */
type CaptureProps = Parameters<typeof posthog.capture>[1];

/**
 * Stamped on every funnel event of the current onboarding (onboarding_* and
 * signup_*) so PostHog can split cohorts by flow. v6 = the UK student flow with
 * the "what did you spend today?" step (2026-09-23); v5 was deferred auth.
 */
export const ONBOARDING_FLOW_VERSION = 'v6_uk_spend';
/** The dormant swipe variant of the same onboarding (lib/plan/swipeCards.ts). */
export const ONBOARDING_SWIPE_FLOW_VERSION = 'v8_swipe3';

/** The vNext onboarding candidate (docs/verification/onboarding-vnext). */
export const ONBOARDING_VNEXT_FLOW_VERSION = 'v9_vnext';

let onboardingVariant: 'swipe' | 'vnext' | null = null;
/** The flow_version every onboarding_* / signup_* event carries right now. */
function flowVersion(): string {
  return onboardingVariant === 'swipe' ? ONBOARDING_SWIPE_FLOW_VERSION
    : onboardingVariant === 'vnext' ? ONBOARDING_VNEXT_FLOW_VERSION : ONBOARDING_FLOW_VERSION;
}
/** The flow_variant every onboarding_* / signup_* event carries right now. */
function flowVariant(): 'swipe' | 'vnext' | 'questions' {
  return onboardingVariant ?? 'questions';
}

/** How an onboarding spend scan ended, for `onboarding_spend_scan_finished`. */
export type SpendScanOutcomeKind =
  'rows' | 'empty' | 'cancelled' | 'unavailable' | 'pro_required' | 'busy' | 'auth' | 'unreadable';

// ─── Privacy: coarse amount banding ─────────────────────────────────────────

/**
 * Exact monetary amounts intentionally never leave the device. Any event prop
 * that would otherwise carry a precise value (transaction amount, pot
 * deposit/withdrawal, save-plan target, merchant-nudge est. saving, etc.) is
 * replaced with a coarse band via this helper before it reaches PostHog.
 * Banding uses the absolute value, so sign/direction must be conveyed by a
 * separate prop (e.g. event name or a `direction` field) if needed.
 * The one implementation lives in lib/analyticsPolicy.ts (same values).
 */
export { amountBand } from './analyticsPolicy';

// ─── Identify ────────────────────────────────────────────────────────────────

/**
 * Link the anonymous distinct ID to a known user ID.
 * Call this right after sign-in / sign-up.
 *
 * `first_seen_at` is NOT stamped here: it has one meaning, the account's
 * `created_at`, set once by AuthContext's identify.
 */
export function identifyUser(
  userId: string,
  properties?: JsonProps
): void {
  posthog.identify(userId, {
    $set: properties ?? {},
  });
}

/**
 * Stamp `income_mode` as a person property so every funnel can be segmented by
 * how money reaches the user. Called whenever the mode is resolved or changed
 * (see hooks/useIncomeMode.ts) rather than at sign-in, because the mode lives on
 * the profile and isn't known at identify time.
 *
 * Fire-and-forget: it waits for the SDK's storage, then sets the property only
 * while PostHog's current person is still this user (the same "still the same
 * person" guard as lib/analyticsTraits.ts). It never identifies: AuthContext
 * owns identify, and an identify per mode change was a $set + flag reload each.
 */
export function setIncomeModeProperty(
  user: { id: string; is_anonymous?: boolean | null },
  incomeMode: string,
): void {
  // Never touch the throwaway anonymous session the onboarding spend scan
  // signs in: it would bind this device's PostHog person to that id, and the real
  // account's identify could not merge.
  if (user.is_anonymous === true) return;
  try {
    void Promise.resolve(typeof posthog.ready === 'function' ? posthog.ready() : undefined)
      .then(() => {
        if (posthog.getDistinctId() === user.id) setPersonProps({ income_mode: incomeMode });
      })
      .catch(() => {});
  } catch {
    // Analytics must never crash the app
  }
}

/**
 * Set person properties on the current PostHog person (posthog.setPersonProperties).
 * Values are states and counts only — never an amount, merchant, price or email.
 * Never throws.
 */
export function setPersonProps(
  set: Record<string, string | number | boolean | null>,
  setOnce?: Record<string, string | number | boolean | null>,
): void {
  try {
    posthog.setPersonProperties(set, setOnce);
  } catch {
    // Analytics must never crash the app
  }
}

// ─── Track ───────────────────────────────────────────────────────────────────

type AnalyticsTestTap = (event: string, rawProps: Record<string, unknown> | undefined) => void;
let testTap: AnalyticsTestTap | null = null;

/**
 * Tests only: see every event's props exactly as the builder produced them,
 * BEFORE the policy runs (__tests__/analyticsForbiddenKeys.test.ts asserts on
 * builder output, not only on what the sanitiser lets through). Pass null to
 * remove it.
 */
export function __setAnalyticsTestTap(fn: AnalyticsTestTap | null): void {
  testTap = fn;
}

function tapRaw(event: string, rawProps: Record<string, unknown> | undefined): void {
  if (!testTap) return;
  try {
    testTap(event, rawProps);
  } catch {
    // A test hook must never change what is sent.
  }
}

const LEGACY_EVENT_SET: ReadonlySet<string> = new Set(LEGACY_EVENTS);

/**
 * Track a custom event (analytics schema 2, final_design.md §B.5).
 *
 * 1. canonical name (lib/analyticsCatalogue.ts) → strict allowlist;
 * 2. a name that is neither canonical nor a frozen legacy name is still sent,
 *    sanitised, but counted (`policy_edits` + an 'unknown_event' violation);
 * 3. the legacy sanitiser (lib/analyticsPolicy.ts) on every event;
 * 4. `policy_edits` only when something was dropped/redacted, then the
 *    feature-registry stamp LAST (callers can never override it);
 * 5. the in-process bus (ask/error registry, subscribers), then PostHog.
 *
 * Never throws and never awaits: it is called on product paths. `timestamp`
 * backdates the event (a reconstructed journey end); its local time comes from
 * that instant in before_send.
 *
 * Usage:
 *   track('transaction_logged', { category: 'Food', amount_band: '10-50' });
 */
export function track(
  event: string,
  properties?: AnalyticsProps,
  options?: { timestamp?: Date },
): void {
  try {
    tapRaw(event, properties);
    let props: Record<string, unknown> | undefined = properties;
    let edits = 0;
    if (isCanonicalEvent(event)) {
      const checked = validateCanonical(event, props);
      props = checked.props;
      edits += checked.edits;
    } else if (!LEGACY_EVENT_SET.has(event)) {
      recordPolicyViolation({ event, key: '', rule: 'unknown_event' });
      edits += 1;
    }
    const clean = sanitizeProps(event, props);
    edits += clean.edits;
    const finalProps: Record<string, unknown> = {
      ...clean.props,
      ...(edits > 0 ? { policy_edits: edits } : {}),
      ...featureProps(event),
    };
    noteAnalyticsEvent(event, finalProps);
    if (options?.timestamp) {
      posthog.capture(event, finalProps as CaptureProps, { timestamp: options.timestamp });
    } else {
      posthog.capture(event, finalProps as CaptureProps);
    }
  } catch {
    // Analytics must never crash the app
  }
}

/**
 * A canonical event (final_design.md §A.2/§A.3). Identical to track(); the
 * type only accepts catalogued canonical names, so a typo is a compile error.
 */
export function emit<E extends CanonicalEventName>(
  event: E,
  properties: AnalyticsProps,
  options?: { timestamp?: Date },
): void {
  track(event, properties, options);
}

/**
 * Track a screen view (Expo Router pathname), stamped with the feature it
 * belongs to so screen reach and event reach roll up to the same registry.
 *
 * Route params are NEVER forwarded as values: they carry ids, emails
 * (`/verify-email?email=`), merchant names and invite codes. Only the sorted
 * list of param KEYS ships, which is enough to see which entry points are used.
 *
 * The pathname itself can carry a handle or invite code too
 * (`/add-friend/alice.smith`, `/join/AB12CD`), so both the screen name and
 * `previous_screen` go through normalizeScreenPath (`/add-friend/:code`).
 */
export function screen(
  pathname: string,
  options?: { previous_screen?: string | null; params?: Record<string, unknown>; resumed?: boolean },
): void {
  try {
    const keys = options?.params ? Object.keys(options.params).sort() : [];
    const name = normalizeScreenPath(pathname);
    // The SDK's screen() is async: a rejection must not surface as an
    // unhandled promise (only a synchronous throw reaches the catch below).
    Promise.resolve(
      posthog.screen(name, {
        previous_screen: options?.previous_screen ? normalizeScreenPath(options.previous_screen) : null,
        param_keys: keys,
        // true when the app came back from the background to this screen
        ...(options?.resumed ? { resumed: true } : {}),
        ...screenFeatureProps(name),
      }),
    ).catch(() => {});
  } catch {
    // Analytics must never crash the app
  }
}

// ─── Pre-defined events ───────────────────────────────────────────────────────

/**
 * Which Pro product the user bought. 'student_annual' is the discounted annual;
 * 'lifetime' is the one-time non-consumable, which never renews.
 */
export type ProPlan = 'monthly' | 'annual' | 'student_monthly' | 'student_annual' | 'lifetime';

/**
 * Where an expense was logged from, stamped on `transaction_logged`.
 * lib/afterExpenseLogged.ts's ExpenseLogSurface (voice and Atlas) is a subset,
 * pinned by __tests__/transactionLoggedSurface.test.ts.
 */
export type TransactionLogSurface =
  | 'quick_expense'
  | 'siri'
  | 'dictation'
  | 'atlas_proposal'
  | 'atlas_affordability';

/**
 * What opened the Quick Expense sheet, stamped on `log_sheet_opened` and on the
 * `transaction_logged` it leads to, so "never tried" and "opened and gave up"
 * can be told apart per entry point (launch review 2026-09-27, 5.4).
 */
export type LogSheetEntry =
  | 'home'
  | 'plan_card'
  | 'weekly_recap'
  | 'offline'
  | 'shake'
  | 'push'
  | 'siri_widget'
  | 'whisper'
  | 'check_in'
  | 'plan_checkin'
  | 'scanner'
  | 'first_wins'
  // The vNext first-use card's "Enter an expense" (components/plan/FirstMoneyActionCard).
  | 'first_use'
  | 'audit'
  | 'unknown';

/**
 * Schema-2 additive props on the legacy expense events (final_design.md §A.4).
 * Spread AFTER the legacy props, so their meaning is unchanged; a key whose
 * value is undefined is not sent.
 */
export interface ExpenseLegacyExtras {
  /** The expense journey this record belongs to (lib/expenseJourney.ts). */
  journey_id?: string;
  direction?: 'expense' | 'income';
  /** A stored currency code or symbol; sent as ISO 4217 via currencyIso(), omitted when unknown. */
  currency_iso?: string | null;
  persistence?: 'server_confirmed' | 'local_queued';
}

/** Where a sign-out started (`sign_out.surface`). */
export type SignOutSurface = 'profile' | 'delete_save_step' | 'username_gate';

/** Why the analytics identity was reset (`identity_reset.cause`, final_design.md §A.3). */
export type { IdentityResetCause };

/** Client purchase context from RevenueCat (`subscription_started` / `free_trial_started`). */
export interface ClientPurchaseContext {
  is_trial?: boolean;
  /** RevenueCat period type of the active entitlement. */
  period_type?: 'TRIAL' | 'INTRO' | 'NORMAL';
  /** RevenueCat `Store` (APP_STORE, PLAY_STORE, ...). */
  store?: string;
  /** Lower case, the same vocabulary as the server's eventEnvironment(). */
  environment?: 'sandbox' | 'production';
}

/**
 * Every `onboarding_offer.reason` (components/onboarding/OfferStep.tsx): why
 * the offer was skipped, or 'pending' for a purchase the store has not
 * finished. Closed, so a store's raw message can never ride along as a reason.
 */
const ONBOARDING_OFFER_REASONS = [
  'no_account',
  'already_onboarded',
  'timeout',
  'already_pro',
  'unavailable',
  'error',
  'pending',
] as const;
export type OnboardingOfferReason = (typeof ONBOARDING_OFFER_REASONS)[number];

/**
 * Every `onboarding_bank_invite.reason` (components/onboarding/BankLinkStep.tsx):
 * why the invitation was not shown, or how a link attempt failed. Closed, so a
 * bank name, an id or a provider's message can never ride along as a reason.
 */
const ONBOARDING_BANK_INVITE_REASONS = [
  'provider_off',
  'no_account',
  'not_new',
  'not_pro',
  'offline',
  'has_connection',
  'region',
  'unknown',
  'timeout',
  'error',
  'cancelled',
  'denied',
  'expired',
  'pro_required',
  'unavailable',
] as const;
export type OnboardingBankInviteReason = (typeof ONBOARDING_BANK_INVITE_REASONS)[number];

function isOnboardingBankInviteReason(reason: unknown): reason is OnboardingBankInviteReason {
  return (ONBOARDING_BANK_INVITE_REASONS as readonly unknown[]).includes(reason);
}

function isOnboardingOfferReason(reason: unknown): reason is OnboardingOfferReason {
  return (ONBOARDING_OFFER_REASONS as readonly unknown[]).includes(reason);
}

/** A category from constants/Categories.ts, else 'Other' (custom and model categories never ship). */
function knownCategory(category: unknown): string {
  return typeof category === 'string' && CATEGORY_NAMES.includes(category) ? category : 'Other';
}

/** Only the keys whose value is defined (an absent extra sends nothing). */
function definedOnly(extras: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(extras)) {
    if (extras[key] !== undefined) out[key] = extras[key];
  }
  return out;
}

function expenseExtras(extras: ExpenseLegacyExtras | undefined): Record<string, unknown> {
  if (!extras) return {};
  return definedOnly({
    journey_id: extras.journey_id,
    direction: extras.direction,
    currency_iso: currencyIso(extras.currency_iso),
    persistence: extras.persistence,
  });
}

/** Where Restore Purchases was tapped. */
export type RestoreSurface = 'paywall' | 'customer_center' | 'upgrade';

export const Analytics = {
  // Auth
  signUp: () => track('sign_up'),
  signIn: () => track('sign_in'),
  // `surface` = where the sign-out started; `clears_local_data` = the path wipes
  // AsyncStorage (Profile, the delete flow's save step), which also destroys any
  // unsynced offline expenses (offline_queue_discarded measures that).
  signOut: (props?: { surface: SignOutSurface; clears_local_data: boolean }) =>
    track('sign_out', props && { surface: props.surface, clears_local_data: props.clears_local_data }),
  // Fired immediately BEFORE every posthog.reset() (context/AuthContext.tsx).
  identityReset: (cause: IdentityResetCause) => track('identity_reset', { cause }),
  // After delete-user answered (or timed out), before local cleanup (app/(tabs)/profile.tsx).
  accountDeletionResult: (p: {
    outcome: 'deleted' | 'failed' | 'unconfirmed_timeout';
    error_code?: ErrorCode;
    error_status?: number;
  }) =>
    track('account_deletion_result', definedOnly({
      outcome: p.outcome,
      error_code: p.error_code,
      error_status: p.error_status,
    })),
  /** Sign-in email change started from Personal details (both confirmations still pending). */
  emailChangeRequested: () => track('email_change_requested'),

  // Onboarding
  // The swipe variant stamps v7_swipe instead of v6_uk_spend (flow start / draft resume).
  setOnboardingFlowVariant: (variant: 'swipe' | 'vnext' | null) => { onboardingVariant = variant; },
  // Every onboarding_* event carries flow_version: an OTA keeps $app_version
  // at 2.2.6, so it is the only way to read the v6 flow's completion alone.
  onboardingStarted: () => track('onboarding_started', { flow_variant: flowVariant(), flow_version: flowVersion() }),
  // `outcome` (vNext only): a new account's plan was written, or an already
  // onboarded account signed in and nothing was written (savePlan → false).
  onboardingCompleted: (props?: { living_situation?: string; primary_goal?: string; outcome?: 'plan_saved' | 'already_onboarded' }) =>
    track('onboarding_completed', { ...props, flow_variant: flowVariant(), flow_version: flowVersion() }),
  // `extra` (vNext 'first_money_action' only): how it was done and a count band, never amounts.
  onboardingStepCompleted: (step: string, extra?: { action?: 'scan' | 'manual'; count_band?: string }) =>
    track('onboarding_step_completed', { step, ...extra, flow_variant: flowVariant(), flow_version: flowVersion() }),
  onboardingDropOff: (props: { step: string }) => track('onboarding_drop_off', { ...props, flow_variant: flowVariant(), flow_version: flowVersion() }),
  onboardingSwipeAnswered: (props: { card: string; index: number; answer: 'yes' | 'no'; method: 'swipe' | 'button' }) => track('onboarding_swipe_answered', { ...props, flow_variant: 'swipe', flow_version: flowVersion() }),
  onboardingMoneySourcesSelected: (props: { sources: string[]; derived_mode: string }) =>
    track('onboarding_money_sources_selected', {
      sources: props.sources,
      derived_mode: props.derived_mode,
      flow_variant: flowVariant(), flow_version: flowVersion(),
    }),
  // ── v5 deferred-auth funnel (2026-08-26) ──────────────────────────────────
  // Signup moved to the END of onboarding; these fill in the pre-wall funnel.
  // flow_version distinguishes the cohorts in PostHog — read install→sign_up
  // as the primary metric and sign_up→activated as the quality guard-rail.
  // vNext adds step 'home' (the saved plan is visible on Home) with the plan's
  // closed-enum state; never an amount.
  onboardingStepViewed: (props: { step: string; index: number; pre_auth: boolean; plan_result?: string; bills_state?: string }) =>
    track('onboarding_step_viewed', { ...props, flow_variant: flowVariant(), flow_version: flowVersion() }),
  // The payoff screen: their number, computed on-device before any account.
  // `has_spends` = the spend step recorded at least one expense.
  // vNext adds `result` (missing/positive/thin/zero/shortfall), `bills_state`
  // (none_due/confirmed/estimated/partial/unknown) and `has_reserve`, and
  // `time_to_plan_seconds` (Welcome first shown → this screen first shown, whole
  // seconds, once; absent for a draft resumed past Welcome).
  onboardingRevealViewed: (props: { framing: string; has_rent: boolean; has_overdraft: boolean; has_spends?: boolean; result?: string; bills_state?: string; has_reserve?: boolean; time_to_plan_seconds?: number }) =>
    track('onboarding_reveal_viewed', { ...props, flow_variant: flowVariant(), flow_version: flowVersion() }),
  // The wall itself.
  signupPromptViewed: () => track('signup_prompt_viewed', { flow_variant: flowVariant(), flow_version: flowVersion() }),
  signupMethodSelected: (props: { method: 'email' | 'apple' | 'google' }) =>
    track('signup_method_selected', { ...props, flow_variant: flowVariant(), flow_version: flowVersion() }),
  // What the provider sheet answered. Before this, a cancel or a failure left no
  // trace: devices reached the wall repeatedly and never signed up (2 Nov 2026 audit).
  signupMethodResult: (props: { method: 'apple' | 'google'; outcome: 'ok' | 'cancel' | 'error' }) =>
    track('signup_method_result', { ...props, flow_variant: flowVariant(), flow_version: flowVersion() }),
  // Returning user bailed out of the anonymous flow via the header "Log in"
  // pill (2026-09-01) — distinct from the signup step's own login link.
  onboardingLoginExit: (props: { step_id: string }) =>
    track('onboarding_login_exit', { ...props, flow_variant: flowVariant(), flow_version: flowVersion() }),
  // ── v6 spend step (2026-09-23): "What did you spend today?" ───────────────
  // Counts and outcomes only: never an amount or a merchant.
  onboardingSpendScanStarted: (props: { screenshots: number }) =>
    track('onboarding_spend_scan_started', { ...props, flow_variant: flowVariant(), flow_version: flowVersion() }),
  onboardingSpendScanFinished: (props: { outcome: SpendScanOutcomeKind; rows: number; seconds: number }) =>
    track('onboarding_spend_scan_finished', { ...props, flow_variant: flowVariant(), flow_version: flowVersion() }),
  onboardingSpendTyped: () =>
    track('onboarding_spend_typed', { flow_variant: flowVariant(), flow_version: flowVersion() }),
  onboardingSpendSkipped: () =>
    track('onboarding_spend_skipped', { flow_variant: flowVariant(), flow_version: flowVersion() }),
  onboardingSpendsSaved: (props: { count: number; scanned: number; typed: number }) =>
    track('onboarding_spends_saved', { ...props, flow_variant: flowVariant(), flow_version: flowVersion() }),
  // The sign-up reminder step: quiet permission first, then one "Allow
  // notifications" ask. `state` = the permission state after the action.
  onboardingReminderStep: (props: { action: 'allow' | 'not_now' | 'skipped'; state: NotificationPermissionState }) =>
    track('onboarding_reminder_step', { ...props, flow_variant: flowVariant(), flow_version: flowVersion() }),

  // The one-plan Pro offer between saving the plan and the reminder step.
  // `kind` = student (£3.99) or regular monthly; `skipped` carries `reason`.
  // A store failure (`failed`) carries `error_code` (purchaseErrorCode), never
  // the store's raw message: `reason` is sent only when it is one of the closed
  // ONBOARDING_OFFER_REASONS, whatever a caller passes.
  onboardingOffer: (props: {
    action: 'viewed' | 'start_tapped' | 'not_now' | 'skipped' | 'code_sent' | 'verified' | 'switched_to_regular' | 'purchased' | 'cancelled' | 'failed';
    kind?: 'student' | 'regular';
    trial_days?: number | null;
    reason?: OnboardingOfferReason;
    error_code?: ErrorCode;
  }) => {
    const { reason, ...rest } = props;
    track('onboarding_offer', {
      ...rest,
      ...(isOnboardingOfferReason(reason) ? { reason } : {}),
      flow_variant: flowVariant(),
      flow_version: flowVersion(),
    });
  },

  // The onboarding "Link your bank?" step. Closed enums only: no bank name,
  // no ids, no error text.
  onboardingBankInvite: (props: {
    action: 'viewed' | 'link_tapped' | 'skipped' | 'linked' | 'failed' | 'not_shown';
    reason?: OnboardingBankInviteReason;
  }) => {
    const { reason, ...rest } = props;
    track('onboarding_bank_invite', {
      ...rest,
      ...(isOnboardingBankInviteReason(reason) ? { reason } : {}),
      flow_variant: flowVariant(),
      flow_version: flowVersion(),
    });
  },

  // Income mode — `surface` is where the change was made ('onboarding' | 'profile' | 'catch_up_card').
  incomeModeChanged: (props: { from: string; to: string; surface: string }) =>
    track('income_mode_changed', props),

  // Which copy register the user is actually reading, fired once per session on
  // first resolution of the mode. Lets retention be compared across copy modes
  // (salary wording vs the __nosalary variants) rather than inferred.
  copyModeActive: (props: { income_mode: string; non_salary_copy: boolean }) =>
    track('copy_mode_active', props),

  // Activation — the first genuine value moment. Prefer markActivatedOnce()
  // (below) at call sites so this fires exactly once per install.
  activated: (props: { first_action: string }) => track('activated', props),

  // Core actions
  // Exact amounts intentionally never leave the device — banded via amountBand().
  // `surface` (optional) says where the expense was logged, so logging can be
  // split by surface; call sites that pass none send no `surface` key at all.
  // `category` is one of constants/Categories.ts CATEGORY_NAMES, else 'Other':
  // a custom or model-made category can be the merchant itself.
  // `extras` (schema 2, additive): journey_id, direction, currency_iso, persistence.
  // This is record volume, never "tasks done" (expense_journey_ended is the task row).
  transactionLogged: (
    props: {
      category: string;
      amount: number;
      currency?: string | null;
      surface?: TransactionLogSurface;
      /** Quick Expense only: what opened the sheet. */
      entry?: LogSheetEntry;
      /** Quick Expense only: false when saved with the amount alone. */
      named?: boolean;
      /** Quick Expense only: logged for yesterday. */
      backdated?: boolean;
    },
    extras?: ExpenseLegacyExtras,
  ) =>
    track('transaction_logged', {
      category: knownCategory(props.category),
      amount_band: amountBand(props.amount),
      currency: props.currency ?? null,
      ...(props.surface ? { surface: props.surface } : {}),
      ...(props.entry ? { entry: props.entry } : {}),
      ...(props.named !== undefined ? { named: props.named } : {}),
      ...(props.backdated ? { backdated: true } : {}),
      ...expenseExtras(extras),
    }),
  /** The Quick Expense sheet opened (fires once per open, before anything is typed). */
  logSheetOpened: (props: { entry: LogSheetEntry }, extras?: { journey_id?: string }) =>
    track('log_sheet_opened', { entry: props.entry, ...definedOnly({ journey_id: extras?.journey_id }) }),
  /** "Undo" on the logged toast removed the expense it just saved. */
  transactionLogUndone: (props: { entry: LogSheetEntry }, extras?: { journey_id?: string }) =>
    track('transaction_log_undone', { entry: props.entry, ...definedOnly({ journey_id: extras?.journey_id }) }),
  potCreated: () => track('pot_created'),
  // Shake-to-log gesture: opt-in toggles and each recognised shake that opened
  // the Quick Expense sheet (fires before the sheet, so it counts attempts).
  shakeToLogToggled: (props: { enabled: boolean; source: 'settings' | 'nudge' }) =>
    track('shake_to_log_toggled', props),
  shakeToLogTriggered: () => track('shake_to_log_triggered'),
  // Private widgets (Profile → App & security): mask the money metrics on the
  // Home/Lock Screen widget behind a Face ID-gated reveal.
  privateWidgetsToggled: (props: { enabled: boolean }) =>
    track('private_widgets_toggled', props),
  // Quick Expense sheet: one-tap recent chips and auto-categorisation.
  quickExpenseRecentChipTapped: (props: { filled_amount: boolean }) =>
    track('quick_expense_recent_chip_tapped', props),
  quickExpenseCategorySuggested: (props: { source: 'recent' | 'learned' | 'rule' }) =>
    track('quick_expense_category_suggested', props),
  potDeposited: (props: { amount: number; pot_name: string }) =>
    track('pot_deposited', { amount_band: amountBand(props.amount) }),
  potWithdrawn: (props: { amount: number; pot_name: string; reason?: string }) =>
    track('pot_withdrawn', { amount_band: amountBand(props.amount), reason: props.reason ?? null }),
  goalCreated: (props?: { is_shared: boolean; has_target_date: boolean; target_amount: number; priority?: string }) =>
    track(
      'goal_created',
      props && {
        is_shared: props.is_shared,
        has_target_date: props.has_target_date,
        target_amount_band: amountBand(props.target_amount),
        priority: props.priority ?? 'medium',
      }
    ),

  // Goal priority (high / medium / low). `surface` is where it was set
  // ('create' | 'goal_detail'); `at_creation` distinguishes the value chosen on
  // the new-goal form from a later edit. `goalPriorityChanged` fires only when
  // an existing goal's priority actually moves.
  goalPrioritySet: (props: { priority: string; surface: string; at_creation: boolean }) =>
    track('goal_priority_set', props),
  goalPriorityChanged: (props: { from: string; to: string; surface?: string }) =>
    track('goal_priority_changed', props),
  // Fired when a newly created DATED target changes the daily safe-to-spend.
  // `outcome` is 'accepted' (we reserved what it asked for) or 'unreachable'
  // (it needed more per day than the user could spare, and we said so). The
  // ratio of the two is the read on whether people are setting targets they
  // can actually hit.
  // Money is banded here (schema 2): `*_per_day_band` + `currency_iso` from the
  // optional `currency` (code or symbol); `days_left` is unchanged.
  goalReserveNotice: (props: {
    outcome: string;
    priority: string;
    reserved_per_day: number;
    required_per_day: number;
    days_left: number;
    currency?: string | null;
  }) =>
    track('goal_reserve_notice', {
      outcome: props.outcome,
      priority: props.priority,
      reserved_per_day_band: amountBand(props.reserved_per_day),
      required_per_day_band: amountBand(props.required_per_day),
      days_left: props.days_left,
      ...definedOnly({ currency_iso: currencyIso(props.currency) }),
    }),
  goalReserveAtlasHandoff: (props: { outcome: string; priority: string }) =>
    track('goal_reserve_atlas_handoff', props),
  // Intent to share (fired before the share sheet). No props: the invite code is
  // a bearer code that lets anyone join the goal.
  goalInviteShared: () => track('goal_invite_shared'),

  // Events — a goal with a date and event framing (lib/goalEvents.ts).
  //
  // `weeks_out` is BANDED, not exact: the question worth answering is "do people
  // plan near or far?", and an exact weeks-out plus a template name is a
  // fingerprint of the user's calendar. Same reasoning as amountBand().
  //
  // `band_v: 2` versions the weeks_out band. Before it, weeksOutBand parsed the
  // date picker's full ISO value as an Invalid Date, so every picker-created
  // event reported 'none' (and defaulted to medium priority). Only rows with
  // band_v = 2 have trustworthy weeks_out bands and a date-derived priority;
  // filter on it (or on its absence for the old, unreliable rows).
  //
  // Deliberately NOT tracked: `event_pace_recomputed`. The weekly figure is
  // recomputed on every render of every event card, so an event would emit it
  // dozens of times a session — pure noise that tells us nothing a
  // contribution event doesn't already say, at real ingest cost.
  eventCreated: (props: { template: string; weeks_out: string; amount: number; priority: string }) =>
    track('event_created', {
      template: props.template,
      weeks_out: props.weeks_out,
      band_v: 2,
      amount_band: amountBand(props.amount),
      priority: props.priority,
    }),
  /** Fired when the user wraps up a passed event from the recap card. */
  eventCompleted: (props: { funded_pct: number; had_leftover: boolean }) =>
    track('event_completed', {
      // Rounded to 5% so it buckets in PostHog without pretending to precision.
      funded_pct: Math.round(Math.max(0, Math.min(100, props.funded_pct)) / 5) * 5,
      had_leftover: props.had_leftover,
    }),

  // Runways — lump-sum countdown budgeting ("£120 until the 15th").
  // The starting amount is banded like every other figure; `days` and
  // `pct_left` are shape, not money, so they ship as-is. `income_mode` rides
  // along because this feature exists for the non-salary cohort and the
  // adoption split between modes is the whole point of measuring it.
  runwayCreated: (props: { amount: number; days: number; has_reason: boolean; income_mode: string }) =>
    track('runway_created', {
      amount_band: amountBand(props.amount),
      days: props.days,
      has_reason: props.has_reason,
      income_mode: props.income_mode,
    }),
  runwayTopup: (props: { amount: number }) =>
    track('runway_topup', { amount_band: amountBand(props.amount) }),
  runwayCompleted: (props: { outcome: string; days: number; pct_left: number }) =>
    track('runway_completed', props),
  runwayAbandoned: (props: { days: number; day_index: number }) =>
    track('runway_abandoned', props),
  runwayWidgetViewed: (props: { pace: string; days_left: number }) =>
    track('runway_widget_viewed', props),
  subscriptionDetected: () => track('subscription_detected'),

  /** "Ask Atlas about this" on the Why-this-number sheet; pairs with atlas_message_sent.
   *  `weekly`: the sheet led with the week block. No amounts. */
  stsWhyAtlasOpened: (props: { weekly: boolean }) => track('sts_why_atlas_opened', props),

  // Safe-to-spend plans (lib/spendPlanStore.ts, 2026-10-01): a bigger day the
  // user plans ("going out tonight") and the comeback after an overspend. Sources
  // and counts only — no amount, banded or otherwise, and never the user's label.
  // `source` is where the plan came from: 'manual' (the Why-this-number sheet),
  // 'atlas' (the Atlas card), 'toast' (the over-today toast), 'hero' (the home line).
  // The store fires created / cancelled / comeback_started / comeback_finished on a
  // successful write; the screens fire the two "opened/offered" events themselves.
  planDayCreated: (props: { source: string }) => track('plan_day_created', props),
  planDayCancelled: () => track('plan_day_cancelled'),
  /** The morning-after prompt ("How much did the night out cost?") was opened. */
  planDayCheckinOpened: () => track('plan_day_checkin_opened'),
  /** The comeback sheet showed an offer (before the user chose anything). */
  comebackOffered: (props: { source: string }) => track('comeback_offered', props),
  comebackStarted: () => track('comeback_started'),
  comebackFinished: (props: { kept: number; total: number }) => track('comeback_finished', props),

  // Group challenges (lib/challenges.ts) — the engagement engine.
  //
  // No amount ever ships from this surface, banded or otherwise. `cap_amount`
  // is the only money in the feature and it is another member's spending rule,
  // so it goes through amountBand() like everything else — but note that the
  // cross-user unit throughout challenges is ✅/❌ and %, never £, and these
  // events keep that property.
  //
  // `via` on challenge_joined is the funnel we actually care about: a 'link'
  // join from a fresh install is the invited-friend → signup conversion this
  // feature is meant to drive, and it lines up with the referral events.
  challengeCreated: (props: {
    template: string;
    days: number;
    member_target: number;
    cap_amount?: number | null;
  }) =>
    track('challenge_created', {
      template: props.template,
      days: props.days,
      member_target: props.member_target,
      ...(props.cap_amount != null ? { cap_band: amountBand(props.cap_amount) } : {}),
    }),
  challengeJoined: (props: { via: 'link' | 'code' | 'push' | 'hub'; template: string }) =>
    track('challenge_joined', props),
  challengeDayResult: (props: { passed: boolean; self_reported: boolean; template: string }) =>
    track('challenge_day_result', props),
  challengeCompleted: (props: { members: number; completion_rate: number; template: string }) =>
    track('challenge_completed', props),
  challengeLeft: (props: { day_index: number; template: string }) =>
    track('challenge_left', props),
  challengeInviteShared: (props: { channel: 'share_sheet' | 'friends'; count: number }) =>
    track('challenge_invite_shared', props),

  // "Get money in" hub (app/get-money.tsx) — the inflow side, for users whose
  // real problem is that no money is arriving. No amounts leave the device:
  // ideas carry hand-written content bands, and only their stable ids ship.
  // `source` tells us whether the dashboard card or profile is doing the work.
  getMoneyOpened: (props: { income_mode: string; source?: string }) =>
    track('get_money_opened', {
      income_mode: props.income_mode,
      source: props.source ?? 'unknown',
    }),
  getMoneyIdeaTapped: (props: { section: string; idea_id: string }) =>
    track('get_money_idea_tapped', props),
  // Atlas "Find me money" quick action. `has_high_goal` records whether there
  // was a HIGH-priority goal to tie the answer back to.
  atlasFindMoneyUsed: (props: { income_mode: string; has_high_goal: boolean }) =>
    track('atlas_find_money_used', props),

  // Atlas (AI)
  atlasChatOpened: (props?: { persona: 'atlas' | 'solon' }) => track('atlas_chat_opened', props),
  atlasMessageSent: (props: { isPro: boolean; persona: 'atlas' | 'solon' }) =>
    track('atlas_message_sent', props),
  // Privacy-safe quality signal for the concise-response contract. Counts and
  // response type only — never the user's message or Atlas's reply text.
  atlasReplyReceived: (props: {
    persona: 'atlas' | 'solon';
    responseType: 'chat' | 'simulation' | 'cascade' | 'affordability' | 'complaint';
    wordCount: number;
    sentenceCount: number;
    /** Solon's go / wait / skip tag; null when the turn wasn't a verdict. */
    verdict?: 'go' | 'wait' | 'skip' | null;
  }) => track('atlas_reply_received', props),
  atlasLimitReached: () => track('atlas_limit_reached'),

  // ── Free scan gift popup (2026-10-07) ──────────────────────────────────────
  // The one-time Home announcement of the free-scan allowance (campaign
  // scan_allowance_3_v1). Funnel: shown → used (opened the scanner) | dismissed.
  // Optional variant ('unlocked' | 'remaining') and remaining-scan count.
  scanGiftShown: (props?: { variant?: string; remaining?: number }) => track('scan_gift_shown', props),
  scanGiftUsed: (props?: { variant?: string; remaining?: number }) => track('scan_gift_used', props),
  scanGiftDismissed: (props?: { variant?: string; remaining?: number }) => track('scan_gift_dismissed', props),

  // ── "Roast Me" (2026-08-08) ────────────────────────────────────────────────
  // The shareable Atlas moment: a brutally funny read of the user's real
  // spending, offered once from the dashboard and re-runnable from chat. The
  // funnel is prompt_shown → opened → (too_thin | completed) → CTA taps, so we
  // can see both whether the invite converts and whether thin-data users come
  // back after scanning.
  roastPromptShown: () => track('roast_prompt_shown'),
  roastPromptDismissed: () => track('roast_prompt_dismissed'),
  /** `source` = 'dashboard_popup' | 'chat_retry'. */
  roastOpened: (props: { source: string }) => track('roast_opened', props),
  /** Fired instead of a roast when the trailing window is too thin to be specific. */
  roastTooThin: (props: { transactions: number }) => track('roast_too_thin', props),
  /**
   * Heat picked on the RoastHeatSheet slider (1 Mild → 4 No Mercy). Fires once
   * per confirmed slider, so the distribution tells us whether the dial earns
   * its place or everyone just takes the default.
   */
  roastLevelChosen: (props: { source: string; level: number }) =>
    track('roast_level_chosen', props),
  roastCompleted: () => track('roast_completed'),
  roastScanCtaTapped: () => track('roast_scan_cta_tapped'),
  roastBudgetCtaTapped: () => track('roast_budget_cta_tapped'),
  roastSwapsCtaTapped: () => track('roast_swaps_cta_tapped'),

  // Solon characters (lib/solonCharacter.ts) — the comedic personality Solon
  // and Roast Me speak in. `source` says which entry point set it (roast sheet,
  // chat header, call screen, profile row); a share is the growth event.
  /**
   * The picker was opened — the denominator `solon_character_set` never had.
   * Without it a character with zero picks is indistinguishable from one
   * nobody ever saw, so `opened` vs `set` is the only honest pick rate, and
   * `current` says which character they were already on when they looked.
   *
   * Fired by SolonCharacterPickerSheet itself (call, chat, profile) so a new
   * mount point cannot forget it. The Roast Me strip needs no event: it is
   * rendered unconditionally inside the heat sheet, so `roast_opened` is
   * already that surface's exposure.
   */
  solonCharacterPickerOpened: (props: { source: string; current: string }) =>
    track('solon_character_picker_opened', props),
  solonCharacterSet: (props: { character: string; source: string }) =>
    track('solon_character_set', props),
  solonReplyShared: (props: { character: string; target: string; kind: 'roast' | 'verdict' }) =>
    track('solon_reply_shared', props),
  characterVoicePlayed: (props: { character: string; surface: string }) =>
    track('character_voice_played', props),

  // Solon (AI voice call) — the headline differentiator. Was completely
  // un-instrumented, so voice usage/retention was invisible. `solonCallStarted`
  // fires when the call screen opens (a call attempt); `solonCallEnded` fires
  // once from the screen's teardown — the single path every exit funnels
  // through — carrying how the call went (turns, errors, why it ended).
  solonCallStarted: (props?: { is_free_call?: boolean }) =>
    track('solon_call_started', props),
  solonCallEnded: (props: {
    duration_sec: number;
    turns: number;
    error_count: number;
    end_reason: 'user' | 'fatal' | 'unmount';
    is_free_call?: boolean;
  }) => track('solon_call_ended', props),
  solonCallBlocked: (props: { reason: string }) =>
    track('solon_call_blocked', props),

  // Free Solon call (growth plan #7) — every new user gets ONE Solon voice call
  // in their first 7 days. `offered` fires once when the celebratory banner is
  // shown; `taken` fires when they actually start the free call. The
  // offered→taken→solon_call_started funnel measures pickup of the differentiator.
  // Added 2026-06-14.
  solonFreeCallOffered: () => track('solon_free_call_offered'),
  solonFreeCallTaken: () => track('solon_free_call_taken'),
  solonFreeCallBadgeShown: () => track('solon_free_call_badge_shown'),
  solonFreeCallStarted: () => track('solon_free_call_started'),

  // Atlas memory opt-in popup (components/chat/AtlasMemoryPrompt). Counts only:
  // never any memory text. shown → answered(enabled | not_now | closed) is the
  // pickup funnel for the memory feature; `closed` = Back / screen-reader escape,
  // which records no answer. Added 2026-10-08.
  atlasMemoryPromptShown: () => track('atlas_memory_prompt_shown'),
  atlasMemoryPromptAnswered: (answer: 'enabled' | 'not_now' | 'closed') =>
    track('atlas_memory_prompt_answered', { answer }),

  // First-run "First Wins" — the persistent 3-win checklist. The funnel
  // first_home_visit → card_shown → row_completed(read) → first_wins_completed
  // measures whether the first run actually drives session-1 activation.
  // Added 2026-06-17. first_home_visit replaced the two welcome-hero events on
  // 2026-09-27 when the hero was cut: it fires once per account per device, on
  // its first Home visit. new_account = under 72h old (a reinstall on an older
  // account also lands here).
  firstHomeVisit: (props: { new_account: boolean }) => track('first_home_visit', props),
  firstWinsCardShown: (props: { initial_progress: number }) =>
    track('first_wins_card_shown', props),
  // 'runway' | 'goal' are the non-salary checklist's wins (see FirstWinsCard).
  firstWinsRowTapped: (props: { row: 'read' | 'expense' | 'runway' | 'goal' }) =>
    track('first_wins_row_tapped', props),
  firstWinsRowCompleted: (props: { row: 'read' | 'expense' | 'account' | 'runway' | 'goal' }) =>
    track('first_wins_row_completed', props),
  firstWinsCompleted: () => track('first_wins_completed'),

  // Feature tour + per-release What's New carousel — the full-screen swipe deck
  // on the dashboard. `mode` distinguishes welcome (post-onboarding) from
  // whatsnew (existing user catching up on a tour-version bump). Added 2026-07-03.
  featureTourShown: (props: { mode: 'welcome' | 'whatsnew' }) =>
    track('feature_tour_shown', props),
  featureTourClosed: (props: {
    reason: string;
    slide_id?: string | null;
    route?: string | null;
    mode?: 'welcome' | 'whatsnew' | null;
  }) => track('feature_tour_closed', props),
  whatsNewShown: (props: { version: string }) => track('whats_new_shown', props),
  whatsNewClosed: (props: {
    reason: string;
    version: string;
    slide_id?: string | null;
    route?: string | null;
  }) => track('whats_new_closed', props),
  // "Goodbye daily, hello weekly" deck (lib/weeklyStsIntro.ts), shown once.
  weeklyStsIntroShown: () => track('weekly_sts_intro_shown'),
  weeklyStsIntroClosed: (props: {
    reason: string;
    slide_id?: string | null;
    route?: string | null;
  }) => track('weekly_sts_intro_closed', props),

  // "Ask your coach" example prompts on the coach's empty thread — the aha
  // driver and the long-run habit. `chip` is the stable ENGLISH text (not the
  // localized display) so events don't fragment by locale. Added 2026-06-17.
  coachEmptyPromptTapped: (props: { chip: string; position: number; persona?: 'atlas' | 'solon' }) =>
    track('coach_empty_prompt_tapped', props),
  // Tap-to-retry on a failed Atlas/Solon turn (timeout, offline, 5xx). A high
  // rate here is the responsiveness alarm for the chat surface.
  chatRetryTapped: (props: { persona: 'atlas' | 'solon' }) => track('chat_retry_tapped', props),
  // The persistent "Scan instead" CTA in the log-transaction sheet — surfaces
  // the screenshot scanner at the moment a user is about to type. Added 2026-06-17.
  logSheetScanTapped: () => track('log_sheet_scan_tapped'),
  // A free user out of free scans tapped the scan upsell on a log surface
  // (quick add or the log sheet). Added 2026-09-23 with the 1-free-scan cap.
  scanUpsellTapped: (props: { surface: 'quick_add' | 'log_sheet' }) =>
    track('scan_upsell_tapped', props),

  // Unified Coach front door — the Chat tab now leads with ONE coach offering
  // two actions (Message → Atlas text, Call → Solon voice) instead of three
  // co-equal "strangers" (Atlas/Solon/Simulator). This was the clearest
  // activation-path confusion: new users couldn't tell who to talk to. The
  // tapped events let us see which door new users actually pick. Added
  // 2026-06-17.
  coachMessageTapped: () => track('coach_message_tapped'),
  // `source` segments where the Solon call was started ('chat' = Chat-tab coach
  // card, 'dashboard' = the new dashboard Call-Solon card, 'first_wins' = the
  // first-run checklist) so the ~1% voice-discovery problem can be attacked by
  // surface. Added the dashboard surface 2026-06-29.
  coachCallTapped: (props?: { source?: 'dashboard' | 'chat' | 'first_wins' }) =>
    track('coach_call_tapped', props),

  // Monetisation
  // `trigger` = what surfaced the paywall (e.g. 'atlas_limit', 'value_moment',
  // 'upgrade'). `arm` = the RevenueCat offering identifier served to the user
  // (e.g. 'default' vs 'default_redesign') — capturing it on every paywall view
  // AND conversion makes the RC paywall A/B (experiment prexp01673ed922)
  // evaluable in PostHog, not just inside RevenueCat (growth plan #9). Added
  // 2026-06-15.
  // `has_student_package` / `default_package` (2026-09-05): the student annual
  // is an optional RevenueCat product, and the paywall now defaults annual-first
  // — these say which plan the user was actually shown preselected.
  //
  // `trigger` is REQUIRED (2026-10-10): 12 of 26 views in the 30 days to 10 Oct carried none.
  // `offering` (same value as `arm`) is the RevenueCat offering id actually served: the
  // property people queried was never sent (it read null on every event), only `arm` was.
  // `offering_status` says why it is null when it is ('unavailable' = RevenueCat gave no offering,
  // 'expo_go' = no store in this build).
  // `route_pattern` (schema 2) replaced `route`, whose weaker normaliser let a
  // code through (`/join/CODE`): it is lib/screenTimer.ts normalizeScreenPath.
  paywallViewed: (props: {
    trigger: string;
    /** The route under the paywall (normalizeScreenPath), a second "where" beside the trigger. */
    route_pattern?: string;
    arm?: string;
    offering?: string | null;
    offering_status?: 'loaded' | 'unavailable' | 'expo_go';
    has_student_package?: boolean;
    default_package?: 'student' | 'annual' | 'monthly' | 'lifetime' | 'other';
  }) =>
    track('paywall_viewed', { ...props, offering: props.offering ?? props.arm ?? null }),
  // `gated_feature` (not `feature`) — every event's `feature` prop is reserved
  // for the registry stamp (lib/analyticsFeatures.json) and would clobber it.
  proGateViewed: (props: { gated_feature: string }) =>
    track('pro_gate_viewed', props),
  /** Dashboard hid the UK-tax card for a non-UK user who had already seen it. */
  ukTaxCardHidden: () => track('uk_tax_card_hidden'),
  // RevenueCat is the revenue source of truth — never send price to PostHog.
  // `trial_length` (days) is captured alongside `arm` so the 3-vs-7-day trial
  // A/B (RevenueCat-side) is sliceable directly in PostHog by realised trial
  // length, not just by offering id. Added 2026-06-29.
  // `plan` (2026-09-07) names the product family that was bought — the store
  // product id already says it, but only after a join against App Store Connect.
  // 'lifetime' is the one-time non-consumable, which is NOT a subscription.
  /** Restore Purchases finished. `result` says whether it found an active Pro entitlement. */
  purchasesRestored: (props: { surface: RestoreSurface; result: 'restored' | 'nothing_to_restore' | 'error' }) =>
    track('purchases_restored', props),
  // `price` is the FIRST CHARGE (lib/introOffer.firstChargePrice): the £3.99 intro price when
  // the store started the purchase on the paid first month, else the regular price. It is NOT
  // sent to PostHog (RevenueCat is the revenue source of truth); it stays in the signature so
  // callers need no change. `paid_intro` (2026-10-05) is the PostHog-safe marker for that case,
  // so intro and regular conversions can be told apart without a price in PostHog.
  // `source: 'client'` (schema 2) marks "the purchase UI reached success": billing
  // truth is the server's subscription_* (source revenuecat_webhook). `is_trial`,
  // `period_type`, `store` and `environment` (sandbox/production) come from
  // RevenueCat's active entitlement, the same vocabulary as the server events.
  subscriptionStarted: (props: { product_id: string; price: number; currency?: string; arm?: string; trigger?: string; trial_length?: number; plan?: ProPlan; paid_intro?: boolean } & ClientPurchaseContext) => {
    track('subscription_started', {
      product_id: props.product_id,
      arm: props.arm ?? null,
      offering: props.arm ?? null,
      trigger: props.trigger ?? null,
      trial_length: props.trial_length ?? null,
      plan: props.plan ?? null,
      paid_intro: props.paid_intro ?? null,
      source: 'client',
      ...definedOnly({
        is_trial: props.is_trial,
        period_type: props.period_type,
        store: props.store,
        environment: props.environment,
      }),
    });
  },
  subscriptionCancelled: () => track('subscription_cancelled'),
  freeTrialStarted: (props?: { arm?: string; trigger?: string; trial_length?: number } & ClientPurchaseContext) =>
    track('free_trial_started', { ...props, source: 'client', offering: props?.arm ?? null }),
  // Full-screen Pro welcome celebration. `trigger` is 'purchase' (fired from the
  // paywall success branches) or 'backfill' (the one-time catch-up for users who
  // were already Pro before it shipped) — keeping them separable stops the
  // back-fill spike from being read as a conversion spike. `arm` carries the
  // RevenueCat offering through from the conversion so the celebration slices by
  // the same paywall A/B. `action` distinguishes tapping into the features sheet
  // from dismissing straight to the dashboard. Added 2026-07-20.
  proWelcomeShown: (props: { trigger: 'purchase' | 'backfill'; arm?: string }) =>
    track('pro_welcome_shown', { trigger: props.trigger, arm: props.arm ?? null }),
  proWelcomeDismissed: (props: { trigger: 'purchase' | 'backfill'; action: 'explored' | 'continued' }) =>
    track('pro_welcome_dismissed', props),
  // Exit surveys — churn reasons. `reason` is a stable id from
  // lib/exitSurveyReasons (or 'skipped'); `has_detail` says free text was typed
  // for "Other". The text itself goes only to Supabase exit_surveys, never here.
  subscriptionCancelledSurvey: (props: { reason: string; has_detail: boolean; was_pro: boolean }) =>
    track('subscription_cancelled_survey', { reason: props.reason, has_detail: props.has_detail, was_pro: props.was_pro }),
  accountDeletionSurvey: (props: { reason: string; has_detail: boolean; was_pro: boolean }) =>
    track('account_deletion_survey', { reason: props.reason, has_detail: props.has_detail, was_pro: props.was_pro }),
  // Fired when a user explicitly chooses to cancel (taps "Cancel subscription"
  // in-app, or the cancel option inside RevenueCat's Customer Center).
  subscriptionCancelIntent: (props?: { source?: string }) =>
    track('subscription_cancel_intent', props),

  // Retention save step — the card shown after a churn reason is picked in the
  // cancel/delete exit surveys (lib/retentionOffers.ts). Funnel definitions:
  //   * `retention_save_shown` fires ONCE per step render (ref-guarded at the
  //     call site) and is the only denominator.
  //   * `retention_save_action` is exactly one per shown, mutually exclusive.
  //     'proceeded' is the ONLY churn outcome; 'dismissed' (backed out of the
  //     whole exit flow) counts as saved.
  //   * Save rate = 1 - proceeded/shown, sliceable by reason and flow.
  //   * `retention_grant_result` measures offers shown but unfulfillable —
  //     spikes if the promo-window/coverage interaction is wrong.
  // No free-text detail on any of these (it already rides the survey events).
  retentionSaveShown: (props: {
    flow: 'cancel' | 'delete';
    reason: string;
    card_id: string;
    has_fix: boolean;
    has_offer: boolean;
  }) => track('retention_save_shown', props),
  retentionSaveAction: (props: {
    flow: 'cancel' | 'delete';
    reason: string;
    card_id: string;
    action: 'fix_tapped' | 'offer_accepted' | 'proceeded' | 'dismissed';
  }) => track('retention_save_action', props),
  retentionGrantResult: (props: {
    flow: 'cancel';
    reason: string;
    status: 'granted' | 'already_granted' | 'already_covered' | 'not_eligible' | 'error';
    days: number;
  }) => track('retention_grant_result', props),

  // PMF (Sean Ellis) survey — added 2026-06-29. Shown ONCE to the activated
  // cohort (activated ≥3 days ago). `pmfSurveyAnswered` carries the Sean-Ellis
  // bucket so % "very disappointed" (the ≥40% PMF threshold) is queryable;
  // `has_reason` flags whether free-text was given. Responses also persist to
  // Supabase pmf_survey_responses for cross-tab. shown→answered/dismissed =
  // response rate.
  pmfSurveyShown: () => track('pmf_survey_shown'),
  pmfSurveyAnswered: (props: {
    answer: 'very' | 'somewhat' | 'not';
    has_reason: boolean;
    activation_action?: string;
    days_since_activation?: number;
  }) => track('pmf_survey_answered', props),
  pmfSurveyDismissed: () => track('pmf_survey_dismissed'),

  // Activation aha CTA — the dashboard "Ask Atlas about this" bridge that turns
  // the passive AI Whisper insight into a one-tap Atlas chat (growth plan #1).
  // The shown→tapped→atlas_message_sent funnel measures the activation lift.
  ahaCtaShown: () => track('aha_cta_shown'),
  ahaCtaTapped: () => track('aha_cta_tapped'),
  // Onboarding → chat bridge (growth plan #2): user tapped "Ask Atlas about my
  // plan" on the budget reveal and gets dropped into Atlas after onboarding.
  onboardingAskAtlas: () => track('onboarding_ask_atlas'),
  // Onboarding → Atlas by DEFAULT (P0 activation fix 2026-06-28): every new
  // non-invite user is auto-routed into a seeded Atlas chat at completion, not
  // just opt-in tappers. Pairs with atlas_message_sent so the
  // autostart→message funnel confirms the seeded auto-send actually lands.
  onboardingAtlasAutostart: () => track('onboarding_atlas_autostart'),
  // Onboarding → affordability AHA by default (PMF activation fix 2026-06-29):
  // new non-invite users are auto-routed into the affordability check ("can I
  // afford X?") — the anti-impulse wedge — instead of a generic budget question.
  // autostart→affordability_check measures whether the seeded aha lands in
  // session 1; distinct from onboardingAtlasAutostart so the cohorts don't blur.
  onboardingAffordabilityAutostart: () => track('onboarding_affordability_autostart'),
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
  statementExported: (props: { range: string }) =>
    track('statement_exported', props),
  dashboardLayoutChanged: (props: { action: string }) =>
    track('dashboard_layout_changed', props),
  /**
   * The mode-aware dashboard layout landed for a non-salary user.
   * was_default=true  → they had no saved layout, so they simply got it.
   * was_default=false → they had a saved layout (kept intact); this fires when
   *                     they accept the "try it?" offer, or as the negative
   *                     case that shows how many customised users we skip.
   */
  dashboardLayoutModeApplied: (props: { income_mode: string; was_default: boolean }) =>
    track('dashboard_layout_mode_applied', props),
  moneyPersonalityViewed: () => track('money_personality_viewed'),
  moneyFormScoreViewed: (props: { band: string; confidence: string }) =>
    track('money_form_score_viewed', props),
  moneyFormRecomputed: (props: { band: string; has_score: boolean }) =>
    track('money_form_recomputed', props),
  // "Ask Atlas" deep-dive pills on the Money Profile screen — each card seeds
  // a personalised Atlas question about that section. `section` is a stable
  // slug (hero, today, identity, pillars, drift, triggers, goals, baselines).
  moneyFormAtlasDeepDive: (props: { section: string }) =>
    track('money_form_atlas_deep_dive', props),
  // Hero-ring explainer sheet on the Money Profile screen. `metric` is one of
  // form | today | goals; has_score is false when the ring is still empty.
  moneyFormMetricExplained: (props: { metric: string; has_score: boolean }) =>
    track('money_form_metric_explained', props),

  // Smart Import
  smartImportStarted: (props?: { source?: string }) =>
    track('smart_import_started', props),
  smartImportCompleted: (props: { source: string; transaction_count?: number; subscriptions_detected?: number }) =>
    track('smart_import_completed', props),

  // Referral loop (growth plan #6) — added 2026-06-14, option A 2026-09-17.
  // `referral_link_shared` fires when the user actually completes an invite
  // share (not on cancel); `referral_redeemed` fires once when the referred
  // user's own 14 days land (at sign-in / onboarding completion);
  // `referral_referrer_rewarded` fires when their first activation pays the
  // REFERRER (status referrer_rewarded / referrer_capped); `referral_redeem_failed`
  // flags a failed redemption so the redeem→grant funnel's drop-off is visible.
  // `reason` is either 'rpc_error' (the redeem call itself failed; `error_code`
  // / `error_status` say how, never the error text) or the server's terminal
  // status (not_eligible / self / invalid_code) — the terminal cases also
  // surface a one-time in-app banner via ReferralGrantedHost.tsx.
  // ── Back-to-school giveaway (docs/GIVEAWAY_BTS_2026.md) ──
  giveawayEntryShown: () => track('giveaway_entry_shown'),
  giveawayEntryDismissed: () => track('giveaway_entry_dismissed'),
  giveawayEntered: (props: { colour: string; first_time: boolean }) => track('giveaway_entered', props),
  giveawayHubOpened: (props: { source: string }) => track('giveaway_hub_opened', props),
  giveawayInviteTapped: (props: { source: string }) => track('giveaway_invite_tapped', props),
  giveawayLeaderboardViewed: (props: { rank: number | null; participants: number }) =>
    track('giveaway_leaderboard_viewed', props),
  giveawayQuestTapped: (props: { code: string }) => track('giveaway_quest_tapped', props),
  referralLinkShared: (props: { context: string; has_code: boolean }) =>
    track('referral_link_shared', props),
  referralLinkOpened: (props: { via: 'deeplink' | 'add_friend_screen' }) =>
    track('referral_link_opened', props),
  referralRedeemed: (props: {
    reward_days: number;
    referrer_rewarded: boolean;
    source?: 'deeplink' | 'clipboard' | 'typed';
  }) => track('referral_redeemed', props),
  referralOfferTrialDetected: (props: { referred_by_linked: boolean | null }) =>
    track('referral_offer_trial_detected', props),
  referralRedeemFailed: (props: { reason: string; error_code?: ErrorCode; error_status?: number }) =>
    track('referral_redeem_failed', definedOnly({
      reason: props.reason,
      error_code: props.error_code,
      error_status: props.error_status,
    })),
  referrerRewardClaimed: (props: { status: string; reward_days: number; referral_count: number }) =>
    track('referral_referrer_rewarded', props),
  // `referral_code_entered` fires when a user types a code into the sign-up
  // screen's "Have a code?" field (the new-install attribution path); `valid`
  // flags whether it had the shape of a referral code and was stored pending.
  // (The caller was lost with the old onboarding on 2026-09-07 and restored
  // 2026-09-17 — the funnel is blind in between.)
  referralCodeEntered: (props: { valid: boolean; kind?: 'referral' | 'goal' | 'split' }) =>
    track('referral_code_entered', props),
  // The stashai.co.uk money check -> app handoff (lib/webAudit.ts). One event,
  // one `stage`, never the code itself (whoever holds it can read the audit):
  //   captured         a link or typed code was stored as pending (`via`)
  //   prefill_offered  onboarding showed the found payments for review
  //   prefill_added    the student added them to the plan
  //   opened           a real account claimed it and Money Scan opened with it
  //   not_found        the code was expired or mistyped
  webAudit: (props: {
    stage: 'captured' | 'prefill_offered' | 'prefill_added' | 'opened' | 'not_found';
    via?: 'link' | 'typed';
  }) => track('web_audit_handoff', props),
  // A creator promo code (e.g. JSMCC) was redeemed: 'pending' until the promo
  // period starts, 'confirmed' once it is live. Added 2026-09-23.
  creatorCodeRedeemed: (props: { code: string; status: 'pending' | 'confirmed' }) =>
    track('creator_code_redeemed', props),

  // Lifecycle drip (growth plan §6) — added 2026-06-15. The server-driven
  // D0–D14 push/email sequence (lifecycle-push edge function) can't reach the
  // client analytics wrapper, so per-touch SENDS are logged server-side in the
  // lifecycle_messages table. This event captures the client side of the funnel:
  // a user TAPPING a lifecycle push, keyed by `touch` (e.g. 'd1_audit',
  // 'd8_winback'). lifecycle_push_tapped → activated measures the drip's lift.
  lifecyclePushTapped: (props: { touch: string }) =>
    track('lifecycle_push_tapped', props),

  // Reminders and notification permission (UK activation, 2026-09-23).
  // `state` is the NotificationPermissionState after the change. `source`: 'default' is the sign-up default,
  // 'settings' a choice the person made, 'access_notice_default' the daily check-in the start notice sets on
  // "Let's go" (added 2026-10-25; keep it out of any count of reminder choices).
  loggingReminderSet: (props: { enabled: boolean; source: LoggingReminderSource; state: NotificationPermissionState }) =>
    track('logging_reminder_set', props),
  // Balance check-in (2026-09-27): the daily habit is typing the balance the
  // bank app shows. `direction` is how it moved against what we tracked.
  balanceCheckInOpened: (props: { source: CheckInSource }) =>
    track('balance_checkin_opened', props),
  // `extras` (schema 2, additive): `difference_band` = amountBand of the
  // correction, with its `currency_iso`; `queue_flushed_first` = pending offline
  // expenses were flushed before the save.
  balanceCheckInSaved: (
    props: { direction: 'down' | 'up' | 'same'; source: CheckInSource },
    extras?: { difference_band?: AmountBand; currency_iso?: string | null; queue_flushed_first?: boolean },
  ) =>
    track('balance_checkin_saved', {
      direction: props.direction,
      source: props.source,
      ...definedOnly({
        difference_band: extras?.difference_band,
        currency_iso: currencyIso(extras?.currency_iso),
        queue_flushed_first: extras?.queue_flushed_first,
      }),
    }),
  balanceCheckInLabelled: (props: { category: string }) =>
    track('balance_checkin_labelled', props),
  // Friend requests (2026-09-28). The Home card is on trial: `source` says
  // where a request was answered, so we can see whether the card earns its
  // place (scripts/metrics/friend_request_home_card.sql has the decision rule).
  friendRequestCardShown: (props: { request_id: string; request_age_hours: number | null }) =>
    track('friend_request_card_shown', props),
  friendRequestResponded: (props: { request_id: string; accepted: boolean; source: 'home_card' | 'friends_screen'; request_age_hours: number | null }) =>
    track('friend_request_responded', props),
  // Where Friends is reached, added from and used (lib/friendsTracking.ts).
  friendsOpened: (props: { source: FriendsOpenSource }) =>
    track('friends_opened', props),
  friendRequestSent: (props: { source: FriendRequestSendSource; result: 'sent' | 'accepted_reciprocal' }) =>
    track('friend_request_sent', props),
  friendsUsed: (props: { area: FriendsUseArea; screen: FriendsUseScreen; friends: number }) =>
    track('friends_used', props),
  // Any notification tap: `kind` = what sent it, `destination` = where it routed.
  // `touch_key` = which server touch it was (data.touch_key, else type/kind), sanitised.
  notificationOpened: (props: { action: string; kind: string; cold_start: boolean; destination: string; touch_key: string }) =>
    track('notification_opened', props),
  // Time on one screen, sent when it is left. `screen` is a normalised pathname
  // (ids -> ':id'); `screen_feature` is the registry feature that screen maps to.
  screenTime: (props: { screen: string; duration_ms: number; ended_by: 'navigate' | 'background' }) =>
    track('screen_time', { ...props, screen_feature: featureForScreen(props.screen) }),
  // The app was opened from a link carrying utm_* / touch_key (email, ad, share).
  // Only those three params ship, never the raw URL or any other query param.
  deepLinkOpened: (props: {
    path: string;
    utm_source: string | null;
    utm_medium: string | null;
    utm_campaign: string | null;
    touch_key: string | null;
  }) => track('deep_link_opened', props),
  // Where this install / account came from (lib/installAttribution.ts): a
  // static-list source, method and confidence, a campaign id or null, never a
  // URL, code, click id or email. Sent once per install and again only when a
  // STRONGER touch replaces the stored one, so the history is in PostHog.
  // `capture_lag_days` = days from install to this touch (null if unknown); a
  // large lag is a late capture (an update that introduced this event, or a
  // touch long after install), not a first open. `anonymous` = no account yet.
  attributionRecorded: (props: {
    source: string;
    medium: string | null;
    campaign: string | null;
    method: string;
    confidence: string;
    replaced_method: string | null;
    capture_lag_days: number | null;
    anonymous: boolean;
  }) => track('attribution_recorded', props),
  remindersOffBannerShown: () => track('reminders_off_banner_shown'),
  remindersOffBannerTapped: (props: { action: 'settings' | 'hide' }) =>
    track('reminders_off_banner_tapped', props),

  // Affordability engine + product discovery (Feature A) — added 2026-06-21.
  // `affordabilityCheck` fires once per Atlas affordability response, carrying
  // the verdict and whether a price was stated. `productDiscoveryView` fires
  // when the product shelf is rendered. `productCardTap` + `affiliateLinkClick`
  // fire together when a user taps a product (both the UX and the revenue event).
  // `savePlanCreated` fires when the user taps "Start a Save Plan" on a RED verdict.
  affordabilityCheck: (p: { verdict: string; has_price: boolean; is_pro: boolean }) =>
    track('affordability_check', p),
  // `query_source` says which fallback produced the shopping query
  // (item_query | item_label | default); the query itself is AI text taken from
  // the user's chat and never leaves the device.
  productDiscoveryView: (p: { query_source: 'item_query' | 'item_label' | 'default'; count: number }) =>
    track('product_discovery_view', { query_source: p.query_source, count: p.count }),
  productCardTap: (p: { retailer: string; fit_tag: string; sponsored: boolean }) =>
    track('product_card_tap', p),
  // A tap-started shop search from the purchase-verdict card settled. Status, duration and
  // counts only: never the product, the price cap, the balance or any chat text.
  shoppingSearchResult: (p: { status: ShoppingSearchStatus; elapsed_ms: number; offers: number; unconfirmed: number; retry?: boolean }) =>
    track('shopping_search_result', {
      status: p.status,
      elapsed_ms: Math.max(0, Math.round(p.elapsed_ms)),
      offers: p.offers,
      unconfirmed: p.unconfirmed,
      ...(p.retry ? { retry: true } : {}),
    }),
  affiliateLinkClick: (p: { retailer: string }) =>
    track('affiliate_link_click', p),
  savePlanCreated: (p: { amount: number; weeks: number }) =>
    track('save_plan_created', { amount_band: amountBand(p.amount), weeks: p.weeks }),

  // Merchant savings nudge (Feature B) — added 2026-06-21.
  // `merchantNudgeShown` fires when the MerchantNudgeCard mounts (candidate
  // visible); `merchantNudgeClicked` fires if the user taps the card body;
  // `merchantNudgeDismissed` fires on either dismiss action, keyed by reason.
  merchantNudgeShown: (p: { category: string; est_saving: number }) =>
    track('merchant_nudge_shown', { category: p.category, est_saving_band: amountBand(p.est_saving) }),
  // `intent_id` is the stable Atlas question id (MERCHANT_NUDGE_INTENT_ID).
  merchantNudgeClicked: (p: { category: string; intent_id: typeof MERCHANT_NUDGE_INTENT_ID }) =>
    track('merchant_nudge_clicked', { category: p.category, intent_id: p.intent_id }),
  merchantNudgeDismissed: (p: { category: string; reason: 'dismiss' | 'optout' }) =>
    track('merchant_nudge_dismissed', p),

  // Habit-drift alerts (Money Personality Phase 2) — added 2026-06-22.
  // `habitChangeShown` fires when the HabitChangeCard mounts; `…Explored` when
  // the user taps through to the full profile; `…Dismissed` on dismiss.
  habitChangeShown: (p: { category: string; direction: string; severity: string; pct_change: number }) =>
    track('habit_change_shown', p),
  habitChangeExplored: (p: { category: string; severity: string }) =>
    track('habit_change_explored', p),
  habitChangeDismissed: (p: { category: string; reason: 'dismiss' | 'seen' }) =>
    track('habit_change_dismissed', p),

  // Budget restructure (Money Personality Phase 3) — added 2026-06-22.
  // `shown` fires when the BudgetRebalanceCard surfaces a proposal; `reviewed`
  // when the user opens the pre-filled editor; `dismissed` on dismiss. The
  // shown→reviewed→(EditBudgetModal save) funnel measures restructure adoption.
  budgetRebalanceShown: (p: { change_count: number; bills_covered: boolean; goals_covered: boolean }) =>
    track('budget_rebalance_shown', p),
  budgetRebalanceReviewed: (p: { change_count: number }) =>
    track('budget_rebalance_reviewed', p),

  // Receipt scan → split bill (Feature C) — added 2026-06-21.
  // `splitBillCreated` fires on successful manual/even/itemised split bill creation
  // from the create screen (not the receipt-scan flow).
  // `receiptScanned` fires after the AI returns parsed items (capture step).
  // `splitItemsCreated` fires when the user confirms the item list (review step).
  // `splitClaimMade` fires each time a participant claims an item (claim step).
  // `splitFinalized` fires on successful split bill creation (confirm step).
  splitBillCreated: (p: { participant_count: number; even_split: boolean; direction: string }) =>
    track('split_bill_created', p),
  receiptScanned: (p: { items: number }) =>
    track('receipt_scanned', p),
  // "Scan receipt" card on the expense form (Quick Expense / Log expense sheet) — 2026-09-19.
  expenseReceiptScanned: (p: { surface: 'quick_expense' | 'log_sheet' }, extras?: { journey_id?: string }) =>
    track('expense_receipt_scanned', { surface: p.surface, ...definedOnly({ journey_id: extras?.journey_id }) }),
  receiptTaxHeuristic: (p: { direction: 'dropped' | 'missing'; currency: string; items: number }) =>
    track('receipt_tax_heuristic', p),
  receiptTaxCorrected: (p: { direction: 'dropped' | 'missing'; currency: string }) =>
    track('receipt_tax_corrected', p),
  splitItemsCreated: (p: { count: number }) =>
    track('split_items_created', p),
  // `item` is a user/receipt-derived free-text line-item name — never sent to
  // PostHog; only the boolean split-mode is retained.
  splitClaimMade: (p: { item: string; even: boolean }) =>
    track('split_claim_made', { even: p.even }),
  splitFinalized: (p: { item_count: number; participant_count: number }) =>
    track('split_finalized', p),

  // Roundups + Payday Auto-Save + Pot Locking (Feature E) — added 2026-06-23.
  // `roundupSwept` fires after each successful round-up stash (best-effort, per-expense).
  // `roundupRuleSaved` fires when the user saves their roundup config in auto-save settings.
  // `paydaySweepRuleSaved` fires when the user saves their payday-sweep config.
  // `potLocked` fires when a pot is locked via the settings toggle, carrying days until unlock.
  // `potUnlocked` fires when a pot lock is removed before its expiry date.
  // `potEarlyWithdraw` fires when the user confirms a forced withdrawal from a locked pot.
  // `autoSaveOpened` fires when the auto-save settings screen is viewed.
  roundupSwept: (p: { amount: number }) =>
    track('roundup_swept', { amount_band: amountBand(p.amount) }),
  roundupRuleSaved: (p: { round_to: number; enabled: boolean }) =>
    track('roundup_rule_saved', p),
  paydaySweepRuleSaved: (p: { mode: 'fixed' | 'topup_to'; enabled: boolean }) =>
    track('payday_sweep_rule_saved', p),
  potLocked: (p: { days: number }) =>
    track('pot_locked', p),
  potUnlocked: () => track('pot_unlocked'),
  potEarlyWithdraw: () => track('pot_early_withdraw'),
  autoSaveOpened: () => track('auto_save_opened'),

  // AI Complaint Assistant (Feature D) — added 2026-06-22.
  // `complaintDraftRequested` fires when the user taps "Draft my complaint" (before the
  // AI call). `complaintDrafted` fires on a successful draft, carrying whether the user
  // consumed their one free lifetime draft. `complaintCopied` / `complaintEmailed` /
  // `complaintSaved` fire on the respective review-step actions.
  // `complaintStatusChanged` fires each time the tracker status is advanced.
  // `complaintPaywallHit` fires when a 402 from the edge function surfaces the paywall.
  complaintDraftRequested: (p: { issue_type: string }) =>
    track('complaint_draft_requested', p),
  complaintDrafted: (p: { issue_type: string; is_free_draft: boolean }) =>
    track('complaint_drafted', p),
  complaintCopied: (p: { issue_type: string }) =>
    track('complaint_copied', p),
  complaintEmailed: (p: { issue_type: string }) =>
    track('complaint_emailed', p),
  complaintSaved: (p: { issue_type: string }) =>
    track('complaint_saved', p),
  complaintStatusChanged: (p: { from: string; to: string }) =>
    track('complaint_status_changed', p),
  complaintPaywallHit: () => track('complaint_paywall_hit'),

  // Insight action tapped (Feature F: Aggregation-to-Action) — added 2026-06-23.
  // Fires whenever a user taps the action row on an AIAuditCarousel InsightCard
  // or a MerchantNudgeCard. `type` is the InsightActionType resolved by
  // lib/insightActions.ts; `source` is the card surface (e.g. 'audit_insight',
  // 'merchant_nudge'). Measures how many users follow through from advice → action.
  insightActionTapped: (p: { type: string; source: string }) =>
    track('insight_action_tapped', p),

  // Compare / positioning screen (Feature G) — added 2026-06-23.
  // `compareViewed` fires on mount of app/compare.tsx.
  // `compareInviteTapped` fires when the user taps the "Invite a friend" CTA.
  compareViewed: () => track('compare_viewed'),
  compareInviteTapped: () => track('compare_invite_tapped'),

  // Subscription audit actions (Feature H-A) — added 2026-06-23.
  // Fires when a user taps the action row on a SubscriptionAuditCard item.
  // `suggestion` matches SubscriptionAuditItem.suggestion ('cancel'|'downgrade'|'keep'|null).
  subAuditActionTapped: (p: { suggestion: string | null }) =>
    track('sub_audit_action_tapped', p),

  // BNPL tracking (Feature H-B) — added 2026-06-23.
  // Fires when the user saves a subscription and toggles is_bnpl=true.
  // `has_provider` only: the provider name is typed by the user.
  bnplMarked: (p: { has_provider: boolean }) =>
    track('bnpl_marked', { has_provider: p.has_provider }),

  // Debt-advice pointer (Feature H-C) — added 2026-06-23.
  // `debtAdviceShown` fires on DebtAdviceCard mount; `context` is 'audit'|'debt_help'.
  // `debtAdviceOpened` fires when the user taps the Profile row to go to the debt-help screen.
  debtAdviceShown: (p: { context: 'audit' | 'debt_help' }) =>
    track('debt_advice_shown', p),
  debtAdviceOpened: () => track('debt_advice_opened'),

  // Debts & overdraft tracker (app/debts.tsx) — added 2026-09-08.
  // `kind` is the picker choice from lib/debtKinds.ts and is NOT persisted on
  // the pot, so this event is the only way to answer "are students using this
  // for overdrafts?". Amounts are bucketed, never sent raw.
  debtAdded: (p: { kind: string; hasRate: boolean; hasMinimum: boolean }) =>
    track('debt_added', p),
  debtPaymentLogged: (p: { source: 'wallet' | 'account'; clearedIt: boolean }) =>
    track('debt_payment_logged', p),
  debtStrategyChanged: (p: { strategy: 'avalanche' | 'snowball' }) =>
    track('debt_strategy_changed', p),

  // In-app FAQ (app/profile/faq.tsx) — added 2026-09-08. `question` is the
  // English source string, which is the stable key across all 7 languages.
  faqOpened: () => track('faq_opened'),
  colourThemeChanged: (p: { theme: string }) => track('colour_theme_changed', p),
  faqQuestionOpened: (p: { question: string }) => track('faq_question_opened', p),

  // Credit Health coach — added 2026-09-03.
  // Opened from Profile → Money Tools (and the capability tour). Action toggles
  // and self-reported score logs are local-only; the event carries no amount.
  creditHealthOpened: () => track('credit_health_opened'),
  creditHealthActionToggled: (p: { action_id: string }) =>
    track('credit_health_action_toggled', p),
  creditHealthScoreLogged: (p: { scale: 'uk' | 'us' }) =>
    track('credit_health_score_logged', p),
  creditHealthAtlasOpened: () => track('credit_health_atlas_opened'),
  creditHealthResourceTapped: (p: { name: string }) =>
    track('credit_health_resource_tapped', p),

  // Split-bill settle loop (P6) — added 2026-07-01.
  settleSheetOpened: () => track('settle_sheet_opened'),
  settleRailOpened: (p: { rail: string }) => track('settle_rail_opened', p),
  settleSubmitted: (p: { has_proof: boolean }) => track('settle_submitted', p),
  settleConfirmed: () => track('settle_confirmed'),
  settleRejected: () => track('settle_rejected'),

  // Screenshot scan → subscription reconcile sheet — added 2026-07-01.
  // No merchant fingerprint (schema 2): the old djb2 `merchant_hash` was
  // reversible for any known merchant name.
  scanSubscriptionPromptShown: (p: { cycle: string; source: 'scan' }) =>
    track('scan_subscription_prompt_shown', { cycle: p.cycle, source: p.source }),
  scanSubscriptionAdded: (p: { cycle: string; source: 'scan' }) =>
    track('scan_subscription_added', { cycle: p.cycle, source: p.source }),
  scanSubscriptionDateFixed: (p: { cycle: string; source: 'scan' }) =>
    track('scan_subscription_date_fixed', { cycle: p.cycle, source: p.source }),
  scanSubscriptionDeclined: (p: { cycle: string; source: 'scan' }) =>
    track('scan_subscription_declined', { cycle: p.cycle, source: p.source }),

  // Goals save/withdraw funnel — added 2026-07-01.
  // `priority` is the goal's high/medium/low band, so contribution volume can be
  // read per band (does marking a goal HIGH actually move money into it?).
  goalSavingsAdded: (p: { is_shared: boolean; source: 'quick_add' | 'custom' | 'detail'; amount_bucket: string; priority?: string }) =>
    track('goal_savings_added', p),
  goalWithdrawn: (p: { is_shared: boolean }) =>
    track('goal_withdrawn', p),

  // Goal coach (lib/goalCoach). Privacy: no goal names, reasons, chat text,
  // balances or precise amounts — states, cadences and coarse buckets only.
  /** The coach section rendered on a goal (eligible exposure), once per goal per session. */
  goalCoachShown: (p: { state: string; has_plan: boolean; capacity: string; is_shared: boolean }) =>
    track('goal_coach_shown', p),
  goalPlanAccepted: (p: { cadence: string; fits: string; has_reason: boolean; has_checkpoint: boolean; is_shared: boolean }) =>
    track('goal_plan_accepted', p),
  goalPlanRevised: (p: { cadence: string; fits: string; direction: 'smaller' | 'larger' | 'same'; trigger: string }) =>
    track('goal_plan_revised', p),
  goalPlanCleared: () =>
    track('goal_plan_cleared', {}),
  /** The plan offer on a goal with no plan. `later` also covers dismissing the sheet. */
  goalPlanProposal: (p: { outcome: 'shown' | 'later' }) =>
    track('goal_plan_proposal', p),
  /** The per-plan phone reminder switch, as saved. */
  goalReminderToggled: (p: { on: boolean; is_new_plan: boolean }) =>
    track('goal_reminder_toggled', p),
  /** A tapped saving reminder, once the goal was re-read. */
  goalReminderOpened: (p: { outcome: string; is_shared: boolean }) =>
    track('goal_reminder_opened', p),
  /** A saving that did not land. The cause only: no amounts, no goal details. */
  goalSavingNotRecorded: (p: { status: 'refused' | 'uncertain'; cause: string }) =>
    track('goal_saving_not_recorded', p),
  goalPlanSnoozed: (p: { state: string }) =>
    track('goal_plan_snoozed', p),
  /** A contribution confirmed from a coach state. `occasion` separates the first from a later one. */
  goalCoachContributionConfirmed: (p: { state: string; matched_plan: boolean; occasion: 'first' | 'repeat'; amount_bucket: string }) =>
    track('goal_coach_contribution_confirmed', p),
  /** Deterministic copy was used because the AI note failed, timed out, was rejected or is out of quota. */
  goalCoachFallback: (p: { cause: string }) =>
    track('goal_coach_fallback', p),
  goalCoachFeedback: (p: { helpful: boolean; state: string }) =>
    track('goal_coach_feedback', p),
};

// ─── Activation (fire once per install) ───────────────────────────────────────

// The key itself lives in dependency-free lib/activationFlag.ts so consumers
// like notificationService can gate on activation WITHOUT importing this
// module (its posthog-react-native import breaks un-mocked jest suites).
// Re-exported here for convenience.
export { ACTIVATED_FLAG_KEY } from './activationFlag';

/**
 * `activated` and `sign_up` are captured directly (track() drops every `$`
 * key, and these two need `$set_once`). Their own props still go through the
 * sanitiser and the bus like any other event. `$set_once` keeps its shape and
 * timestamps; the code it copies (`activation_action`, `signup_method`) is the
 * sanitised one, which is the caller's code itself for every real input.
 */
function setOnceCaptureProps<P extends Record<string, unknown>>(
  event: string,
  props: P,
  setOnce: (codes: Record<string, unknown>) => Record<string, unknown>,
): Record<string, unknown> {
  tapRaw(event, { ...props, $set_once: setOnce(props) });
  const clean = sanitizeProps(event, props);
  const finalProps: Record<string, unknown> = {
    ...clean.props,
    ...(clean.edits > 0 ? { policy_edits: clean.edits } : {}),
    $set_once: setOnce(clean.props),
    ...featureProps(event),
  };
  noteAnalyticsEvent(event, finalProps);
  return finalProps;
}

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
      const activatedAt = new Date().toISOString();
      posthog.capture('activated', setOnceCaptureProps('activated', { first_action: firstAction }, (codes) => ({
        activated_at: activatedAt,
        activation_action: codes.first_action,
      })) as CaptureProps);
    } catch {
      // analytics must never crash the app
    }
  } catch {
    // AsyncStorage unavailable — skip silently; a later value moment retries.
  }
}

// ─── Sign-up (fire once per install, across all auth providers) ────────────────

const SIGNUP_FLAG_KEY = 'analytics:signup_v1';

/**
 * Fire the `sign_up` event exactly once per install. The email path calls this at
 * submit time (before email verification); the Google/Apple paths reach it via
 * trackSignUpIfNew(). The install guard makes it idempotent, so two paths can
 * never double-count one signup. `method` segments the funnel by provider. Never
 * throws. Historically only the email path fired sign_up, so ~70% of signups
 * (OAuth) were missing from the activation funnel.
 */
export async function markSignUpOnce(method: string): Promise<void> {
  try {
    const already = await AsyncStorage.getItem(SIGNUP_FLAG_KEY);
    if (already) return;
    await AsyncStorage.setItem(SIGNUP_FLAG_KEY, new Date().toISOString());
    try {
      const signedUpAt = new Date().toISOString();
      posthog.capture('sign_up', setOnceCaptureProps('sign_up', { method }, (codes) => ({
        signed_up_at: signedUpAt,
        signup_method: codes.method,
      })) as CaptureProps);
    } catch {
      // analytics must never crash the app
    }
  } catch {
    // AsyncStorage unavailable — skip silently; a later sign-in retries.
  }
}

/**
 * Fire `sign_up` for a brand-new account at its first real sign-in. Google/Apple
 * are shared by new and returning users, so "new" is detected by comparing two
 * SERVER timestamps — created_at vs last_sign_in_at — which is immune to client
 * clock skew: a returning user's account was created long before this sign-in,
 * while a new user's first sign-in coincides with creation.
 *
 * Email (2 Nov 2026): the email path fires at submit time (markSignUpOnce('email')
 * in SavePlanScreen / signup.tsx), but that capture can be lost (the anonymous
 * session it ran on is signed out, the app is killed before the queue flushes, or
 * the link is opened on a reinstall). The confirmation link is the account's first
 * sign-in, so an email user whose first sign-in coincides with email_confirmed_at
 * is new too. Same install guard: a submit-time sign_up on this install wins and
 * this is a no-op. Never throws.
 */
export async function trackSignUpIfNew(
  user: {
    created_at?: string;
    last_sign_in_at?: string;
    email_confirmed_at?: string | null;
    app_metadata?: { provider?: string };
  } | null | undefined,
): Promise<void> {
  try {
    if (!user?.created_at) return;
    const created = new Date(user.created_at).getTime();
    if (!Number.isFinite(created)) return;
    const lastSignIn = user.last_sign_in_at ? new Date(user.last_sign_in_at).getTime() : created;
    const provider = user.app_metadata?.provider ?? 'oauth';
    // First sign-in within 60s of account creation ⇒ this session IS the signup.
    const freshAccount = Math.abs(lastSignIn - created) <= 60_000;
    // Email: the confirmation link's sign-in (within 60s of confirming) is the first one.
    const confirmed = provider === 'email' && user.email_confirmed_at
      ? new Date(user.email_confirmed_at).getTime() : NaN;
    const freshConfirmation = Number.isFinite(confirmed) && Math.abs(lastSignIn - confirmed) <= 60_000;
    if (!freshAccount && !freshConfirmation) return;
    await markSignUpOnce(provider);
  } catch {
    // best-effort — analytics must never affect auth
  }
}

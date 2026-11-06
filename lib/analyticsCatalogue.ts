/**
 * Versioned analytics event catalogue (analytics schema 2).
 *
 * The machine form of final_design.md §A. Every event the app sends is either:
 * - CANONICAL: a strict allowlist of properties with typed values. `track()`
 *   runs `validateCanonical()` on it (unknown keys and bad values dropped,
 *   missing required keys recorded) before the generic sanitiser; or
 * - LEGACY: a name already in source at f1dcad5b, frozen below. Its meaning never
 *   changes; it only gets the generic sanitiser (lib/analyticsPolicy.ts) plus the
 *   additive/privacy changes listed in LEGACY_CHANGED and CHANGELOG.
 * A name that is neither is still sent (sanitised) but counted as a policy edit,
 * and __tests__/analyticsCatalogue.test.ts fails the build on it.
 *
 * Adding an event: add it to CANONICAL_EVENTS here (props, question, decision)
 * AND to lib/analyticsFeatures.json, then regenerate docs/analytics/catalogue.json:
 *   UPDATE_CATALOGUE_JSON=1 npx jest __tests__/analyticsCatalogue.test.ts
 * Bump ANALYTICS_SCHEMA for any catalogue change (§A.6).
 *
 * Pure: imports only lib/analyticsPolicy.ts (no React, native module or PostHog).
 */

import {
  ERROR_CODES,
  LEGACY_EXEMPTIONS,
  RESERVED_PROP_NAMES,
  isUuid,
  recordPolicyViolation,
  type CountBand,
  type LogDelay,
  type QueueAge,
} from './analyticsPolicy';

export { ERROR_CODES, LEGACY_EXEMPTIONS };
export type { AmountBand, CountBand, ErrorCode, LogDelay, QueueAge } from './analyticsPolicy';

/** Carried on every event as the `analytics_schema` app property. Bundles without it are schema 1. */
export const ANALYTICS_SCHEMA = 2;

// ─── The founder's questions (§0) ────────────────────────────────────────────

export const QUESTIONS = {
  Q0: {
    question: 'Can the data be trusted (coverage, environment, identity)?',
    decision: 'Filters, cutover, release checks',
  },
  Q1: { question: 'What are users trying to accomplish?', decision: 'Which job to make first-class' },
  Q2: {
    question: 'What do they do, in what order, from which entry points?',
    decision: 'Keep/promote/delete entry points',
  },
  Q3: { question: 'When (user-local time) and how often?', decision: 'Reminder timing, habit design' },
  Q4: {
    question: 'Where do they succeed, struggle, recover or leave?',
    decision: 'What to fix (bug, UX, offline, server)',
  },
  Q5: { question: 'Which features give repeat value, to whom?', decision: 'Invest or cut' },
  Q6: { question: 'What to fix next (blocked people × reach)?', decision: 'Backlog order' },
  Q7: { question: 'Did an improvement help?', decision: 'Keep / iterate / roll back an OTA' },
} as const;
export type QId = keyof typeof QUESTIONS;

// ─── Shared value domains (§A.1: one name, one meaning, everywhere) ──────────

export const SURFACES = [
  'quick_expense',
  'scanner',
  'voice',
  'siri_text',
  'atlas_proposal',
  'atlas_affordability',
  'statement_backfill',
] as const;
export type ExpenseSurface = (typeof SURFACES)[number];

export const ENTRY_POINTS = [
  'home_fab',
  'feature_tour',
  'whats_new',
  'offline_fab',
  'weekly_recap',
  'first_wins',
  'plan_checkin',
  'plan_card',
  'audit',
  'whisper',
  'check_in_link',
  'check_in_redirect',
  'shake',
  'push_quick_add',
  'siri_or_widget',
  'voice_fallback',
  'home_daily_scan',
  'scan_gift',
  'atlas_roast_cta',
  'feature_tour_scan',
  'scan_again',
  'siri_dictation',
  'voice_direct',
  'shortcuts_automation',
  'atlas_proposal_card',
  'atlas_affordability_card',
  'statement_import_offer',
  // "Just adding transactions? Scan transactions" on the statement screen (recovery from the wrong route).
  'statement_switch',
  // "Log today's spending" on the Stash pet screen (app/stash.tsx).
  'stash_pet',
  // "Log a spend" on the runway screen (app/runway.tsx).
  'runway',
  // The vNext first-use card and, while it shows, Home's scan pill (from=first_use).
  'first_use',
  'unknown',
] as const;
export type EntryPoint = (typeof ENTRY_POINTS)[number];

export const START_KINDS = ['user_open', 'system_redirect', 'system_offer', 'commit_tap'] as const;
export type StartKind = (typeof START_KINDS)[number];

export const INPUT_METHODS = [
  'typed',
  'receipt_scan',
  'screenshot_scan',
  'voice_dictation',
  'siri_text',
  'atlas_proposal',
  'atlas_affordability',
  'statement_import',
] as const;
export type InputMethod = (typeof INPUT_METHODS)[number];

/** The assisted methods that produce an `expense_capture_result`. */
export const CAPTURE_INPUT_METHODS = ['receipt_scan', 'screenshot_scan', 'voice_dictation', 'siri_text'] as const;

export const STAGES = [
  'entry',
  'form',
  'method_choice',
  'picking',
  'extracting',
  'review',
  'reconcile',
  'saving_local',
  'saving_server',
  'done',
  'gate_pro',
  'gate_offline',
  'gate_permission',
  'unavailable',
] as const;
export type Stage = (typeof STAGES)[number];

export const JOURNEY_OUTCOMES = [
  'saved',
  'partially_saved',
  'duplicates_only',
  'unconfirmed',
  'failed',
  'blocked',
  'abandoned',
] as const;
export type JourneyOutcome = (typeof JOURNEY_OUTCOMES)[number];

export const SAVE_OUTCOMES = [
  'server_confirmed',
  'local_queued',
  'mixed',
  'partial',
  'duplicates_only',
  'failed',
  'blocked',
  'cancelled',
  'unconfirmed',
] as const;
export type SaveOutcome = (typeof SAVE_OUTCOMES)[number];

export const CAPTURE_OUTCOMES = ['rows', 'empty', 'unparseable', 'cancelled', 'blocked', 'error'] as const;
export type CaptureOutcome = (typeof CAPTURE_OUTCOMES)[number];

export const CANCEL_POINTS = [
  'method_choice',
  'permission',
  'picker',
  'camera',
  'recording',
  'background',
  'reconcile',
] as const;
export type CancelPoint = (typeof CANCEL_POINTS)[number];

export const BLOCK_REASONS = [
  'invalid_amount',
  'missing_name',
  'nothing_included',
  'offline_card_unavailable',
  'no_session',
  // Seven-day access pilot: a member without access (draft kept, start/subscribe shown).
  'access_required',
] as const;
export type BlockReason = (typeof BLOCK_REASONS)[number];

/** `persistence` on `expense_journey_ended`. */
export const JOURNEY_PERSISTENCE = ['server_confirmed', 'local_queued', 'mixed', 'none', 'unknown'] as const;
export type JourneyPersistence = (typeof JOURNEY_PERSISTENCE)[number];
/** `persistence` on the legacy `transaction_logged` (additive, §A.4). */
export const RECORD_PERSISTENCE = ['server_confirmed', 'local_queued'] as const;

export const EXIT_VIA = [
  'close_button',
  'backdrop',
  'system_back',
  'header_back',
  'cancel_recording',
  'not_now',
  'switched_task',
  'unmount',
  'process_ended_background',
  'process_ended_foreground',
  'sign_out',
  'unknown',
] as const;
export type ExitVia = (typeof EXIT_VIA)[number];

export const SWITCHED_TO = ['add_money', 'statement_import', 'manual_entry', 'other'] as const;
export type SwitchedTo = (typeof SWITCHED_TO)[number];

export const PREFILL_KINDS = ['none', 'receipt', 'recent_chip', 'whisper', 'plan_checkin', 'other'] as const;
export type PrefillKind = (typeof PREFILL_KINDS)[number];
/** The subset a Quick Expense journey can START with. */
export const START_PREFILL_KINDS = ['none', 'whisper', 'plan_checkin', 'other'] as const;

export const CATEGORY_CHOICES = ['user', 'auto', 'prefill'] as const;
export type CategoryChoice = (typeof CATEGORY_CHOICES)[number];

export const CORRECTED_FIELDS = ['amount', 'name', 'category', 'date', 'direction'] as const;
export type CorrectedField = (typeof CORRECTED_FIELDS)[number];

export const DIRECTIONS = ['expense', 'income'] as const;
/** `direction` on `expense_record_changed` (a stored row can be a transfer). */
export const RECORD_DIRECTIONS = ['expense', 'income', 'transfer', 'unknown'] as const;
export const DIRECTION_MIX = ['expense', 'income', 'mixed'] as const;

export const IMAGE_SOURCES = ['library', 'camera', 'none', 'unknown'] as const;
export const RESPONSE_SHAPES = ['empty_text', 'unparseable', 'no_list', 'list', 'unknown'] as const;

export const COUNT_BANDS = ['0', '1', '2-5', '6-20', '21+'] as const satisfies readonly CountBand[];
export const AMOUNT_BANDS = ['0', '<10', '10-50', '50-100', '100-500', '500+'] as const;
export const LOG_DELAYS = [
  'same_day',
  '1d',
  '2_7d',
  '8_30d',
  '31d_plus',
  'future',
  'unknown',
] as const satisfies readonly LogDelay[];
export const QUEUE_AGES = [
  'lt_1m',
  '1_10m',
  '10_60m',
  '1_6h',
  '6_24h',
  '1_7d',
  '7d_plus',
  'unknown',
] as const satisfies readonly QueueAge[];
export const NET_STATES = ['online', 'offline', 'unknown'] as const;

export const QUEUE_ORIGINS = [
  'qe_offline',
  'qe_net_fallback',
  'qe_write_ahead',
  'scanner_offline',
  'scanner_retry',
  'scanner_rejected',
  'pot_transfer_audit',
  'legacy_unknown',
] as const;
export type QueueOrigin = (typeof QUEUE_ORIGINS)[number];

export const FLUSH_TRIGGERS = [
  'netinfo',
  'banner_retry',
  'needs_attention_retry',
  'bank_account_screen',
  'balance_checkin',
  'scanner_post_save',
  'user',
  'unknown',
] as const;
export type FlushTrigger = (typeof FLUSH_TRIGGERS)[number];

export const RESOLUTIONS = ['synced', 'already_on_server', 'parked', 'removed_by_user'] as const;
export type Resolution = (typeof RESOLUTIONS)[number];

/** lib/analytics.ts `LogSheetEntry` (mirrored: this file may not import analytics). */
export const LOG_SHEET_ENTRIES = [
  'home',
  'plan_card',
  'weekly_recap',
  'offline',
  'shake',
  'push',
  'siri_widget',
  'whisper',
  'check_in',
  'plan_checkin',
  'scanner',
  'first_wins',
  // The vNext first-use card (components/plan/FirstMoneyActionCard).
  'first_use',
  'audit',
  'unknown',
] as const;

/** lib/balanceCheckIn.ts `CheckInSource`: `balance_checkin_*`'s own meaning of `source`. */
export const CHECK_IN_SOURCES = ['plan_card', 'reminder', 'link', 'home_balance', 'accounts', 'scan'] as const;

export const FEEDBACK_JOURNEYS = ['expense_log', 'account'] as const;
export type FeedbackJourney = (typeof FEEDBACK_JOURNEYS)[number];
export const FEEDBACK_QUESTIONS = ['intent', 'discovery'] as const;
export type FeedbackQuestion = (typeof FEEDBACK_QUESTIONS)[number];
/** `expense_log.intent` v1. */
export const INTENT_ANSWERS = ['just_bought', 'catching_up', 'checking_left', 'trying_app', 'other'] as const;
export type IntentAnswer = (typeof INTENT_ANSWERS)[number];
/** `account.discovery` v1. */
export const DISCOVERY_ANSWERS = [
  'friend',
  'tiktok',
  'instagram',
  'creator',
  'search',
  'app_store_browse',
  'school_uni',
  'other',
] as const;
export type DiscoveryAnswer = (typeof DISCOVERY_ANSWERS)[number];
/**
 * `acquisition_source_answered.source`: the chips of "How did you hear about Stash?", asked once at the
 * account step (components/onboarding/plan/screens/SavePlanScreen.tsx) and, for anyone who did not see
 * it there, on the first-use card (components/plan/FirstMoneyActionCard.tsx); both through
 * lib/plan/firstUseSource.ts. A self-reported answer, closed words only. 'prefer_not_to_say' is an
 * answer too (the response-rate denominator) but never becomes an attribution record. youtube, reddit,
 * x, creator_code and prefer_not_to_say were added 2 Nov 2026 (organic-growth channels). Separate from
 * DISCOVERY_ANSWERS (the post-expense feedback card, shipped dark).
 */
export const ACQUISITION_SOURCES = [
  'tiktok',
  'instagram',
  'youtube',
  'reddit',
  'x',
  'friend',
  'creator_code',
  'app_store',
  'ai_assistant',
  'other',
  'prefer_not_to_say',
] as const;
export type AcquisitionSource = (typeof ACQUISITION_SOURCES)[number];
/** Where "How did you hear about Stash?" was answered. */
export const ACQUISITION_PLACEMENTS = ['account_step', 'first_use'] as const;
export type AcquisitionPlacement = (typeof ACQUISITION_PLACEMENTS)[number];

/** Where a store purchase or restore was started (lib/purchaseFunnel.ts). */
export const PURCHASE_SURFACES = ['paywall', 'access'] as const;
export type PurchaseSurface = (typeof PURCHASE_SURFACES)[number];
export const RESTORE_SURFACES = ['paywall', 'customer_center', 'upgrade', 'access'] as const;
export const PRO_PLANS = ['monthly', 'annual', 'student_monthly', 'student_annual', 'lifetime'] as const;
/** RevenueCat offering ids and paywall triggers are short owner-made keys ('default', 'atlasUnlimited'): never user content. */
const PURCHASE_KEY = { t: 'code', re: /^[A-Za-z0-9_.:-]{1,48}$/, maxLen: 48 } as const;
/** A store product id (`stash_pro_monthly`, `stash_pro_annual:annual`): the catalogue's name for a plan, not a payment detail. */
const PRODUCT_ID = { t: 'code', re: /^[A-Za-z0-9_.:-]{1,100}$/, maxLen: 100 } as const;
/**
 * The props every purchase_* event shares: where, what was on offer, which plan. The OTA id and the
 * build ride on every event already (ota_update_id from APP_PROPERTIES; PostHog's own $app_version / $app_build). No price, currency,
 * receipt, transaction id or store account ever: RevenueCat is the revenue source of truth.
 */
const PURCHASE_BASE = {
  surface: { t: 'enum', values: PURCHASE_SURFACES, req: true },
  trigger: PURCHASE_KEY,
  offering: PURCHASE_KEY,
  arm: PURCHASE_KEY,
  plan: { t: 'enum', values: PRO_PLANS },
  product_id: PRODUCT_ID,
  has_trial: { t: 'bool' },
  paid_intro: { t: 'bool' },
} as const;
/** The union of both questions' codes (validated per question by the prompt itself). */
export const FEEDBACK_ANSWERS = [
  'just_bought',
  'catching_up',
  'checking_left',
  'trying_app',
  'other',
  'friend',
  'tiktok',
  'instagram',
  'creator',
  'search',
  'app_store_browse',
  'school_uni',
] as const;
export const DISMISS_HOW = ['not_now', 'ignored_timeout', 'navigated_away', 'backgrounded', 'undo'] as const;
export type DismissHow = (typeof DISMISS_HOW)[number];

export const STASH_STAGES = ['baby', 'kid', 'teen', 'grown'] as const;
export const STASH_BATTERY = ['ok', 'low', 'glitch', 'critical', 'dead'] as const;
/** Mirrors lib/stashBot/nudges.ts STASH_BOT_NUDGE_KINDS and StashBotReaction (a test keeps them equal). */
export const STASH_BOT_NUDGES = ['log_today', 'hungry', 'bill_tomorrow', 'over_budget', 'goal_close', 'streak', 'late_night', 'hello'] as const;
export const STASH_BOT_REACTIONS = ['peekIn', 'wave', 'point', 'celebrate', 'worried', 'sleepy', 'nudge'] as const;
export const STASH_KINDS = ['shell', 'led', 'face', 'hat', 'top', 'neck', 'hand', 'back', 'bag', 'glasses', 'watch'] as const;

// ─── Canonical event specs ───────────────────────────────────────────────────

export type PropSpec =
  | { readonly t: 'enum'; readonly values: readonly string[]; readonly req?: true }
  | { readonly t: 'enum_list'; readonly values: readonly string[]; readonly maxItems: number; readonly req?: true }
  | { readonly t: 'bool'; readonly req?: true }
  | { readonly t: 'int'; readonly min: number; readonly max: number; readonly req?: true }
  | { readonly t: 'local_id'; readonly req?: true }
  | { readonly t: 'code'; readonly re: RegExp; readonly maxLen: number; readonly req?: true };

export interface CanonicalSpec {
  readonly status: 'canonical';
  readonly since: 2;
  readonly evidence: 'observed' | 'exposure' | 'self_reported' | 'system';
  readonly questions: readonly QId[];
  readonly decision: string;
  readonly fires_on: string;
  readonly props: { readonly [prop: string]: PropSpec };
}

/** `surfaces_path` / `methods_path`: up to 4 hops, e.g. 'quick_expense>scanner'. */
const PATH_RE = /^[a-z_]+(>[a-z_]+){0,3}$/;
const MAX_MS = 1_800_000;

/**
 * Exactly final_design.md §A.2 (expense journeys) and §A.3 (platform and
 * self-report). `req: true` = R; conditional (C) and optional (O) props carry
 * no flag. Any other key is dropped at runtime.
 */

// ─── Seven-day access pilot (docs/implementation/stash-experience/EXPERIMENT.md) ─
// Behaviour signals only. Grants, assignments and revenue come from the
// database ledger, never from these events.
export const ACCESS_PHASES = [
  'loading', 'unknown', 'not_in_pilot', 'eligible', 'not_started', 'active', 'ending_soon', 'expired', 'subscribed',
] as const;
const ACCESS_CODE = { t: 'code', re: /^[a-z0-9_]{1,40}$/, maxLen: 40 } as const;
const ACCESS_ARMS = ['A', 'B', 'none'] as const;
const ACCESS_TERMS_KINDS = ['intro', 'regular', 'none'] as const;
export const FIRST_VALUE_PATHS = ['plan', 'scan', 'manual', 'statement'] as const;
export const RETURN_ACTIONS = ['expense_saved', 'scan_saved', 'bill_reviewed', 'recap_decision', 'plan_updated', 'action_approved'] as const;
export const FINDING_STATES = ['shown', 'dismissed', 'acted', 'stale', 'none_found', 'failed'] as const;

// ─── Goal saving journey (docs/plans/goals-saving-plan-2026-11-05.md) ───────
// The funnel steps and guardrails the existing goal events don't cover. Enums and
// booleans only: no goal name, amount or free text.
export const GOAL_PLAN_PROPOSAL_OUTCOMES = ['shown', 'later'] as const;
export const GOAL_REMINDER_OPEN_OUTCOMES = ['review', 'no_goal', 'complete', 'nothing_due'] as const;
export const GOAL_SAVING_NOT_RECORDED_STATUSES = ['refused', 'uncertain'] as const;
export const GOAL_SAVING_NOT_RECORDED_CAUSES = [
  'access', 'insufficient_balance', 'goal_complete', 'goal_archived', 'goal_not_found', 'shared_goal', 'invalid_amount',
  'rate_unavailable', 'currency_changed', 'stale_total', 'not_signed_in', 'unavailable', 'no_answer',
] as const;

// ─── Catch-up engagement (docs/metrics/catch-up/EVENTS.md) ──────────────────
// One catch-up = one deliberate "bring my spending up to date" task, from the
// moment it is offered to a completion. It is correlated with the expense
// journeys it launches through `catchup_id` (never a second save funnel: the
// save itself stays expense_journey_* / expense_save_result). Enums, counts and
// bands only: no amount, merchant, date, screenshot or free text.
export const CATCHUP_SURFACES = ['home', 'reminder', 'summary', 'settings', 'link', 'other', 'unknown'] as const;
export type CatchUpSurface = (typeof CATCHUP_SURFACES)[number];
export const CATCHUP_METHODS = ['scan', 'manual', 'import', 'no_spend', 'up_to_date'] as const;
export type CatchUpMethod = (typeof CATCHUP_METHODS)[number];
/** The durable fact kinds (logging brief section 2): what counts as one check-in. */
export const CATCHUP_KINDS = ['expense_save', 'reviewed_import', 'up_to_date', 'no_spend'] as const;
export type CatchUpKind = (typeof CATCHUP_KINDS)[number];
export const CATCHUP_CADENCES = ['daily', 'weekly', 'off', 'unset'] as const;
export type CatchUpCadence = (typeof CATCHUP_CADENCES)[number];
export const CATCHUP_REMINDER_SOURCES = ['after_first_catchup', 'settings', 'migration', 'other'] as const;
export type CatchUpReminderSource = (typeof CATCHUP_REMINDER_SOURCES)[number];
export const CATCHUP_REMINDER_OUTCOMES = [
  'scheduled',
  'cancelled',
  'permission_denied',
  'suppressed_after_completion',
  'failed',
] as const;
export type CatchUpReminderOutcome = (typeof CATCHUP_REMINDER_OUTCOMES)[number];
export const CATCHUP_REMINDER_RESPONSES = ['tapped', 'dismissed', 'received_foreground'] as const;
export type CatchUpReminderResponse = (typeof CATCHUP_REMINDER_RESPONSES)[number];

// ─── Budget product search (docs/plans/budget-product-recommendations-2026-11-05.md) ─
// One tap-started shop search from the purchase-verdict card: how it ended, how long it took, how
// many options came back. The product, the price cap, the balance and the chat text never leave.
export const SHOPPING_SEARCH_STATUSES = [
  'ok',
  'partial',
  'empty',
  'error',
  'rate_limited',
  'unsupported_market',
  'disabled',
  'offline',
] as const;
export type ShoppingSearchStatus = (typeof SHOPPING_SEARCH_STATUSES)[number];

export const CANONICAL_EVENTS = {
  expense_journey_started: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q1', 'Q2', 'Q3'],
    decision: 'Which entry points deserve prominence; who retries after failure',
    fires_on:
      'The user can SEE an expense surface for a new task (QE sheet first shown; scanner once access resolved; ' +
      'voice first ready; Atlas/Siri-text commit tap; backfill offer shown). Not re-fired on hand-off, vault ' +
      're-show or remount within the same journey.',
    props: {
      journey_id: { t: 'local_id', req: true },
      catchup_id: { t: 'local_id' },
      surface: { t: 'enum', values: SURFACES, req: true },
      entry_point: { t: 'enum', values: ENTRY_POINTS, req: true },
      start_kind: { t: 'enum', values: START_KINDS, req: true },
      net: { t: 'enum', values: NET_STATES, req: true },
      legacy_entry: { t: 'enum', values: LOG_SHEET_ENTRIES },
      prefill_kind: { t: 'enum', values: START_PREFILL_KINDS },
      host: { t: 'enum', values: ['route', 'dashboard_modal'] },
      scan_access: { t: 'enum', values: ['pro', 'free_left', 'locked', 'unknown'] },
      prev_journey_outcome: { t: 'enum', values: JOURNEY_OUTCOMES },
      prev_had_error: { t: 'bool' },
      prev_input_method: { t: 'enum', values: [...INPUT_METHODS, 'none'] },
    },
  },
  expense_capture_result: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q6'],
    decision: 'Client timeout, empty-vs-unparseable copy, permission copy',
    fires_on:
      'An assisted input attempt finished (receipt, screenshot, voice, Siri text): rows / empty / unparseable / ' +
      'cancelled / blocked / error.',
    props: {
      journey_id: { t: 'local_id', req: true },
      attempt_index: { t: 'int', min: 1, max: 20, req: true },
      surface: { t: 'enum', values: SURFACES, req: true },
      input_method: { t: 'enum', values: CAPTURE_INPUT_METHODS, req: true },
      outcome: { t: 'enum', values: CAPTURE_OUTCOMES, req: true },
      net: { t: 'enum', values: NET_STATES, req: true },
      error_code: { t: 'enum', values: ERROR_CODES },
      error_status: { t: 'int', min: 100, max: 599 },
      cancel_point: { t: 'enum', values: CANCEL_POINTS },
      image_source: { t: 'enum', values: IMAGE_SOURCES },
      image_count: { t: 'int', min: 0, max: 6 },
      result_count_band: { t: 'enum', values: COUNT_BANDS },
      duplicate_count_band: { t: 'enum', values: COUNT_BANDS },
      low_conf_count_band: { t: 'enum', values: COUNT_BANDS },
      dropped_invalid_band: { t: 'enum', values: COUNT_BANDS },
      response_shape: { t: 'enum', values: RESPONSE_SHAPES },
      foreign_currency: { t: 'bool' },
      source_date_delay: { t: 'enum', values: LOG_DELAYS },
      extract_ms: { t: 'int', min: 0, max: MAX_MS },
      is_fallback: { t: 'bool' },
      fallback_from: { t: 'enum', values: INPUT_METHODS },
      after_journey_end: { t: 'bool' },
    },
  },
  expense_save_result: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q6', 'Q7'],
    decision: 'Validation UX, durability fixes',
    fires_on:
      'A save try resolved non-durably (partial, duplicates_only, failed, blocked, cancelled, unconfirmed), or any ' +
      'save try flagged concurrent:true (then durable outcomes are sent too).',
    props: {
      journey_id: { t: 'local_id', req: true },
      catchup_id: { t: 'local_id' },
      attempt_index: { t: 'int', min: 1, max: 20, req: true },
      save_try: { t: 'int', min: 1, max: 50, req: true },
      surface: { t: 'enum', values: SURFACES, req: true },
      input_method: { t: 'enum', values: INPUT_METHODS, req: true },
      outcome: { t: 'enum', values: SAVE_OUTCOMES, req: true },
      net: { t: 'enum', values: NET_STATES, req: true },
      block_reason: { t: 'enum', values: BLOCK_REASONS },
      error_code: { t: 'enum', values: ERROR_CODES },
      error_status: { t: 'int', min: 100, max: 599 },
      cancel_point: { t: 'enum', values: ['reconcile'] },
      items_saved_band: { t: 'enum', values: COUNT_BANDS },
      items_queued_band: { t: 'enum', values: COUNT_BANDS },
      items_not_saved_band: { t: 'enum', values: COUNT_BANDS },
      items_duplicate_band: { t: 'enum', values: COUNT_BANDS },
      balance_update_failed: { t: 'bool' },
      concurrent: { t: 'bool' },
    },
  },
  expense_journey_ended: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7'],
    decision: 'Prioritisation across surfaces (the task row; supersedes transaction_logged for tasks completed)',
    fires_on:
      'Exactly once per journey at its terminal point; or reconstructed at the next launch (reconstructed:true, ' +
      'SDK timestamp = last activity).',
    props: {
      journey_id: { t: 'local_id', req: true },
      catchup_id: { t: 'local_id' },
      surface: { t: 'enum', values: SURFACES, req: true },
      surfaces_path: { t: 'code', re: PATH_RE, maxLen: 100, req: true },
      entry_point: { t: 'enum', values: ENTRY_POINTS, req: true },
      start_kind: { t: 'enum', values: START_KINDS, req: true },
      outcome: { t: 'enum', values: JOURNEY_OUTCOMES, req: true },
      persistence: { t: 'enum', values: JOURNEY_PERSISTENCE, req: true },
      last_stage: { t: 'enum', values: STAGES, req: true },
      attempt_count: { t: 'int', min: 0, max: 20, req: true },
      save_try_count: { t: 'int', min: 0, max: 50, req: true },
      error_count: { t: 'int', min: 0, max: 50, req: true },
      active_ms: { t: 'int', min: 0, max: MAX_MS, req: true },
      background_count: { t: 'int', min: 0, max: 100, req: true },
      net: { t: 'enum', values: NET_STATES, req: true },
      exit_via: { t: 'enum', values: EXIT_VIA },
      switched_to: { t: 'enum', values: SWITCHED_TO },
      error_code: { t: 'enum', values: ERROR_CODES },
      methods_path: { t: 'code', re: PATH_RE, maxLen: 100 },
      final_input_method: { t: 'enum', values: INPUT_METHODS },
      blocked_count: { t: 'int', min: 0, max: 50 },
      items_saved_band: { t: 'enum', values: COUNT_BANDS },
      items_not_saved_band: { t: 'enum', values: COUNT_BANDS },
      items_duplicate_band: { t: 'enum', values: COUNT_BANDS },
      items_queued: { t: 'int', min: 0, max: 200 },
      log_delay: { t: 'enum', values: LOG_DELAYS },
      log_delay_oldest: { t: 'enum', values: LOG_DELAYS },
      form_ms: { t: 'int', min: 0, max: MAX_MS },
      corrected_fields: { t: 'enum_list', values: CORRECTED_FIELDS, maxItems: 5 },
      rows_excluded_band: { t: 'enum', values: COUNT_BANDS },
      duplicates_included_band: { t: 'enum', values: COUNT_BANDS },
      category_choice: { t: 'enum', values: CATEGORY_CHOICES },
      named: { t: 'bool' },
      prefill_kind: { t: 'enum', values: PREFILL_KINDS },
      direction_mix: { t: 'enum', values: DIRECTION_MIX },
      suspended_count: { t: 'int', min: 0, max: 100 },
      had_amount: { t: 'bool' },
      had_name: { t: 'bool' },
      balance_update_failed: { t: 'bool' },
      net_fallback: { t: 'bool' },
      reconstructed: { t: 'bool' },
    },
  },
  expense_record_changed: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q5'],
    decision: 'Amount-entry UX, net vs gross logging',
    fires_on: 'editTransactionAmount / deleteTransaction returned (success or failure).',
    props: {
      action: { t: 'enum', values: ['edit', 'delete'], req: true },
      surface: { t: 'enum', values: ['activity_sheet', 'toast_undo', 'voice_undo', 'atlas_card', 'unknown'], req: true },
      outcome: { t: 'enum', values: ['saved', 'failed'], req: true },
      record_source: {
        t: 'enum',
        values: ['manual', 'statement_scan', 'statement_import', 'other', 'unknown'],
        req: true,
      },
      direction: { t: 'enum', values: RECORD_DIRECTIONS, req: true },
      fields: {
        t: 'enum_list',
        values: ['amount', 'name', 'category', 'date', 'budget_exclusion', 'direction', 'account'],
        maxItems: 7,
      },
      amount_change: {
        t: 'enum',
        values: ['same', 'down_small', 'down_large', 'up_small', 'up_large', 'decimal_slip'],
      },
      record_age: { t: 'enum', values: LOG_DELAYS },
      journey_id: { t: 'local_id' },
      error_code: { t: 'enum', values: ERROR_CODES },
    },
  },
  offline_record_resolved: {
    status: 'canonical',
    since: 2,
    evidence: 'system',
    questions: ['Q4', 'Q6'],
    decision: 'Flush-on-foreground, getSession fix',
    fires_on: 'A queued row left the active queue: synced, already on server (23505), parked, removed by user.',
    props: {
      origin: { t: 'enum', values: QUEUE_ORIGINS, req: true },
      record_kind: { t: 'enum', values: ['expense', 'income', 'transfer'], req: true },
      resolution: { t: 'enum', values: RESOLUTIONS, req: true },
      res_n: { t: 'int', min: 1, max: 20, req: true },
      attempts: { t: 'int', min: 0, max: 50, req: true },
      queue_age: { t: 'enum', values: QUEUE_AGES, req: true },
      trigger: { t: 'enum', values: FLUSH_TRIGGERS, req: true },
      park_reason: { t: 'enum', values: ['rejected_permanent', 'max_attempts'] },
      error_code: { t: 'enum', values: ERROR_CODES },
      qk: { t: 'local_id' },
      journey_id: { t: 'local_id' },
      input_method: { t: 'enum', values: INPUT_METHODS },
    },
  },
  offline_queue_discarded: {
    status: 'canonical',
    since: 2,
    evidence: 'system',
    questions: ['Q6'],
    decision: 'Prioritise backlog B1 (sign-out data loss)',
    fires_on:
      'Queue/dead-letter rows destroyed: Profile sign-out, account deletion (both AsyncStorage.clear()), user ' +
      'cleared dead letter. Sent only when pending+parked > 0 or the read failed.',
    props: {
      reason: { t: 'enum', values: ['sign_out', 'account_delete', 'user_cleared_dead_letter'], req: true },
      pending_band: { t: 'enum', values: COUNT_BANDS, req: true },
      parked_band: { t: 'enum', values: COUNT_BANDS, req: true },
      read_ok: { t: 'bool', req: true },
      oldest_pending_age: { t: 'enum', values: QUEUE_AGES },
    },
  },
  balance_checkin_failed: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4'],
    decision: 'Whether the pending-queue gate blocks the balance check-in habit',
    fires_on: 'A balance check-in save threw.',
    props: {
      source: { t: 'enum', values: CHECK_IN_SOURCES, req: true },
      error_code: { t: 'enum', values: ERROR_CODES, req: true },
    },
  },
  identity_reset: {
    status: 'canonical',
    since: 2,
    evidence: 'system',
    questions: ['Q4', 'Q0'],
    decision: 'Forced sign-outs are friction (fix session refresh); person boundaries',
    fires_on: 'Immediately BEFORE every posthog.reset() (after the before-reset hooks ran).',
    props: {
      cause: {
        t: 'enum',
        values: ['user_sign_out', 'account_deleted', 'account_switch', 'server_or_expired'],
        req: true,
      },
    },
  },
  account_deletion_result: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q5'],
    decision: 'Churn by deletion; input to the person-deletion script',
    fires_on: 'After delete-user returns, BEFORE local cleanup.',
    props: {
      outcome: { t: 'enum', values: ['deleted', 'failed', 'unconfirmed_timeout'], req: true },
      error_code: { t: 'enum', values: ERROR_CODES },
      error_status: { t: 'int', min: 100, max: 599 },
    },
  },
  analytics_delivery_issue: {
    status: 'canonical',
    since: 2,
    evidence: 'system',
    questions: ['Q0'],
    decision: 'Tune SDK config / investigate ingestion',
    fires_on: 'At most once per process, first background after any drop/overflow/shed/policy failure.',
    props: {
      http_drops_band: { t: 'enum', values: COUNT_BANDS, req: true },
      overflow_band: { t: 'enum', values: COUNT_BANDS, req: true },
      shed_band: { t: 'enum', values: COUNT_BANDS, req: true },
      network_errors_band: { t: 'enum', values: COUNT_BANDS, req: true },
      policy_failures_band: { t: 'enum', values: COUNT_BANDS, req: true },
      queue_band: { t: 'enum', values: COUNT_BANDS, req: true },
    },
  },
  feedback_prompt_shown: {
    status: 'canonical',
    since: 2,
    evidence: 'exposure',
    questions: ['Q1'],
    decision: 'Which jobs to make first-class [SELF] (response-rate numerator base)',
    fires_on: 'The feedback card became visible.',
    props: {
      journey: { t: 'enum', values: FEEDBACK_JOURNEYS, req: true },
      question: { t: 'enum', values: FEEDBACK_QUESTIONS, req: true },
      question_v: { t: 'int', min: 1, max: 9, req: true },
      placement: { t: 'enum', values: ['post_expense_save'], req: true },
      prompt_id: { t: 'local_id', req: true },
      journey_id: { t: 'local_id' },
    },
  },
  feedback_prompt_answered: {
    status: 'canonical',
    since: 2,
    evidence: 'self_reported',
    questions: ['Q1'],
    decision: 'Which jobs to make first-class; how users discover Stash',
    fires_on: 'A chip was tapped.',
    props: {
      journey: { t: 'enum', values: FEEDBACK_JOURNEYS, req: true },
      question: { t: 'enum', values: FEEDBACK_QUESTIONS, req: true },
      question_v: { t: 'int', min: 1, max: 9, req: true },
      placement: { t: 'enum', values: ['post_expense_save'], req: true },
      prompt_id: { t: 'local_id', req: true },
      answer: { t: 'enum', values: FEEDBACK_ANSWERS, req: true },
      journey_id: { t: 'local_id' },
    },
  },
  feedback_prompt_dismissed: {
    status: 'canonical',
    since: 2,
    evidence: 'self_reported',
    questions: ['Q1'],
    decision: 'Response-rate denominator for the self-reported answers',
    fires_on: 'Not now / timeout / navigated / backgrounded / undo.',
    props: {
      journey: { t: 'enum', values: FEEDBACK_JOURNEYS, req: true },
      question: { t: 'enum', values: FEEDBACK_QUESTIONS, req: true },
      question_v: { t: 'int', min: 1, max: 9, req: true },
      placement: { t: 'enum', values: ['post_expense_save'], req: true },
      prompt_id: { t: 'local_id', req: true },
      how: { t: 'enum', values: DISMISS_HOW, req: true },
    },
  },
  acquisition_source_answered: {
    status: 'canonical',
    since: 2,
    evidence: 'self_reported',
    questions: ['Q1'],
    decision: 'Which channels new installs say they came from (TikTok, Instagram, a friend, search, an AI assistant); where to spend creator and content effort',
    fires_on:
      '"How did you hear about Stash?" was answered: a chip chosen at the account step (sent when a sign-up button is tapped), ' +
      'or a chip of the first-use card (once per account; Skip sends nothing). Prefer not to say is sent as an answer.',
    props: {
      source: { t: 'enum', values: ACQUISITION_SOURCES, req: true },
      placement: { t: 'enum', values: ACQUISITION_PLACEMENTS },
    },
  },
  // ── Goal saving journey ──
  goal_plan_proposal: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q7'],
    decision: 'Does offering a plan at the moment of creating a goal get plans accepted, or get skipped',
    fires_on: 'The plan offer opened on a goal with no plan, or was declined (Set up later, or dismissed).',
    props: { outcome: { t: 'enum', values: GOAL_PLAN_PROPOSAL_OUTCOMES, req: true } },
  },
  goal_reminder_toggled: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q7'],
    decision: 'Reminder opt-out guardrail: are default-on reminders being turned off',
    fires_on: 'A plan was saved with a changed phone reminder switch (a new plan left on is not a choice, so it is not counted).',
    props: { on: { t: 'bool', req: true }, is_new_plan: { t: 'bool', req: true } },
  },
  goal_reminder_opened: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q3', 'Q7'],
    decision: 'Do reminders lead to a review, and how often is the tap stale by the time it opens',
    fires_on: 'A tapped saving reminder reached the goal screen and the goal and plan were re-read.',
    props: {
      outcome: { t: 'enum', values: GOAL_REMINDER_OPEN_OUTCOMES, req: true },
      is_shared: { t: 'bool', req: true },
    },
  },
  goal_saving_not_recorded: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q6'],
    decision: 'Which refusals and lost answers stop a saving being recorded',
    fires_on: 'A personal goal saving was refused, or its answer was lost.',
    props: {
      status: { t: 'enum', values: GOAL_SAVING_NOT_RECORDED_STATUSES, req: true },
      cause: { t: 'enum', values: GOAL_SAVING_NOT_RECORDED_CAUSES, req: true },
    },
  },
  // ── Purchase funnel (lib/purchaseFunnel.ts): paywall and the pilot's subscribe screen ──
  paywall_plan_selected: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q6'],
    decision: 'Which plan people reach for (and whether the preselected one is what they buy)',
    fires_on: 'A plan card on the paywall was tapped (each change of plan; not the preselection).',
    props: { ...PURCHASE_BASE },
  },
  purchase_started: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q6'],
    decision: 'Paywall view to checkout: does the price or the plan lose people before the store sheet',
    fires_on: 'The store purchase sheet was requested (after every in-app check passed).',
    props: { ...PURCHASE_BASE },
  },
  purchase_cancelled: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q6'],
    decision: 'Store-sheet abandonment: "didn\'t want it" (cancel) vs "couldn\'t buy" (failed)',
    fires_on: 'The person closed the store purchase sheet without buying.',
    props: { ...PURCHASE_BASE },
  },
  purchase_failed: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q6'],
    decision: 'Which store errors block paying people (fix config / network / eligibility)',
    fires_on: 'The store or RevenueCat returned an error for a started purchase (never the message, only the closed code).',
    props: { ...PURCHASE_BASE, error_code: { t: 'enum', values: ERROR_CODES, req: true } },
  },
  purchase_pending: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4'],
    decision: 'How often Ask to Buy / deferred payment holds a purchase',
    fires_on: 'The store accepted the purchase but is waiting for approval (Ask to Buy, deferred payment).',
    props: { ...PURCHASE_BASE },
  },
  purchase_succeeded: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q6', 'Q7'],
    decision: 'Client-side conversion per surface, trigger, offering and plan (billing truth stays RevenueCat)',
    fires_on: 'The store completed the purchase. pro_active false = the entitlement had not arrived yet.',
    props: {
      ...PURCHASE_BASE,
      pro_active: { t: 'bool', req: true },
      is_trial: { t: 'bool' },
      environment: { t: 'enum', values: ['sandbox', 'production'] },
    },
  },
  restore_started: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4'],
    decision: 'Restore demand per surface; the outcome is purchases_restored',
    fires_on: 'Restore purchases was tapped (the outcome follows as purchases_restored, or nothing on the pilot screen).',
    props: { surface: { t: 'enum', values: RESTORE_SURFACES, req: true } },
  },
  // ── Stash, the money pet (app/stash.tsx; points live in stash_pet_ledger) ──
  stash_opened: {
    status: 'canonical',
    since: 2,
    evidence: 'exposure',
    questions: ['Q5'],
    decision: 'Is the pet a daily reason to open the app (return rate of pet viewers vs not)',
    fires_on: 'The Stash screen showed a pet state (once per screen visit).',
    props: {
      stage: { t: 'enum', values: STASH_STAGES, req: true },
      battery: { t: 'enum', values: STASH_BATTERY, req: true },
      points: { t: 'int', min: 0, max: 1000000, req: true },
      first: { t: 'bool' },
    },
  },
  stash_points_earned: {
    status: 'canonical',
    since: 2,
    evidence: 'system',
    questions: ['Q3', 'Q5'],
    decision: 'Earning rates vs prices; which habits the pet actually drives',
    fires_on: 'A sync paid out points (one event per reason), shown on the Stash screen.',
    props: {
      reason: { t: 'enum', values: ['welcome', 'daily_log', 'goal_deposit', 'week_under_budget', 'pro_daily', 'daily_goal', 'weekly_goal'], req: true },
      points: { t: 'int', min: 0, max: 10000, req: true },
    },
  },
  stash_item_bought: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q5'],
    decision: 'Which items and prices people want; candidates for Pro-only items',
    fires_on: 'The server confirmed a purchase.',
    props: {
      kind: { t: 'enum', values: STASH_KINDS, req: true },
      item_id: { t: 'code', re: /^[a-z0-9_]{1,24}$/, maxLen: 24, req: true },
      cost_points: { t: 'int', min: 0, max: 100000, req: true },
      stage: { t: 'enum', values: STASH_STAGES, req: true },
    },
  },
  stash_shared: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q5'],
    decision: 'Does the Propeller cap invite reward get people sharing Stash Bot',
    fires_on: 'Share Stash Bot was tapped (the row on Today, or the locked invite piece).',
    props: { has_invite_item: { t: 'bool', req: true } },
  },
  stash_pro_item_tapped: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q5'],
    decision: 'Do the Pro-only pieces pull free users toward the paywall',
    fires_on: 'A user without Pro tapped a Pro-only piece in the Stash shop (the paywall opens).',
    props: {
      kind: { t: 'enum', values: STASH_KINDS, req: true },
      item_id: { t: 'code', re: /^[a-z0-9_]{1,24}$/, maxLen: 24, req: true },
    },
  },
  stash_tab_opened: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q2'],
    decision: 'Which parts of the pet screen get used',
    fires_on: 'A tab on the Stash screen was tapped.',
    props: { tab: { t: 'enum', values: ['today', 'wear', 'colour', 'face', 'light', 'earn', 'gym', 'about', 'play'], req: true } },
  },
  stash_tapped: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q5'],
    decision: 'Do people play with the pet itself',
    fires_on: 'Stash was tapped in the 3D scene.',
    props: { part: { t: 'enum', values: ['head', 'body', 'arm', 'antenna', 'slot', 'item', 'plant', 'leg'], req: true } },
  },
  stash_scene_error: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q5'],
    decision: 'How often the 3D scene cannot start, so the flat Stash Bot fallback is worth keeping',
    fires_on: 'The Stash Bot 3D scene reported it could not start (e.g. no WebGL) and the flat bot was shown.',
    props: { reason: { t: 'code', re: /^[a-z0-9_]{1,40}$/, maxLen: 40, req: true } },
  },
  stash_battery_state: {
    status: 'canonical',
    since: 2,
    evidence: 'system',
    questions: ['Q4', 'Q7'],
    decision: 'How often people let the battery drain; whether nudges recover them',
    fires_on: 'The Stash screen saw the battery move to a new state.',
    props: {
      battery: { t: 'enum', values: STASH_BATTERY, req: true },
      days: { t: 'int', min: 0, max: 7, req: true },
    },
  },
  stash_shut_down: {
    status: 'canonical',
    since: 2,
    evidence: 'system',
    questions: ['Q4'],
    decision: 'Is the 7-day shutdown too harsh (shut-downs vs reboots vs churn)',
    fires_on: 'The Stash screen first showed a shut-down pet.',
    props: { reboots: { t: 'int', min: 0, max: 1000, req: true } },
  },
  stash_rebooted: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q7'],
    decision: 'Do rebooted users come back; is losing all points too harsh',
    fires_on: 'The server confirmed a reboot.',
    props: {
      points_lost: { t: 'int', min: 0, max: 1000000, req: true },
      reboots: { t: 'int', min: 1, max: 1000, req: true },
    },
  },
  stash_gym: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q3', 'Q5'],
    decision: 'Do people spend points working off their eating-out habit, and does eating out then fall',
    fires_on: 'The server confirmed a gym session (25 points, once a day).',
    props: {
      stage: { t: 'enum', values: STASH_STAGES, req: true },
      workout: { t: 'enum', values: ['weights', 'bench', 'pilates', 'treadmill', 'star_jumps'], req: true },
      meals_out: { t: 'int', min: 0, max: 200, req: true },
    },
  },
  stash_bot_nudge_shown: {
    status: 'canonical',
    since: 2,
    evidence: 'exposure',
    questions: ['Q5', 'Q7'],
    decision: 'Which Stash Bot nudges people see; the denominator for whether they act on them',
    fires_on: 'The dashboard Stash Bot card showed a nudge (once per nudge per screen visit).',
    props: {
      nudge: { t: 'enum', values: STASH_BOT_NUDGES, req: true },
      reaction: { t: 'enum', values: STASH_BOT_REACTIONS, req: true },
    },
  },
  stash_bot_nudge_tapped: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q5', 'Q7'],
    decision: 'Which Stash Bot nudges get acted on (keep, reword or cut each one)',
    fires_on: 'The nudge button on the dashboard Stash Bot card was tapped.',
    props: {
      nudge: { t: 'enum', values: STASH_BOT_NUDGES, req: true },
      reaction: { t: 'enum', values: STASH_BOT_REACTIONS, req: true },
    },
  },
  access_offer_viewed: {
    status: 'canonical',
    since: 2,
    evidence: 'exposure',
    questions: ['Q4', 'Q7'],
    decision: 'Whether the free-week offer and its after-week terms render; exposure denominator for the price arms',
    fires_on: 'The start-your-free-week screen finished loading its terms (ready or unavailable), once per opening.',
    props: {
      source: ACCESS_CODE,
      arm: { t: 'enum', values: ACCESS_ARMS, req: true },
      offer_status: { t: 'enum', values: ['ready', 'unavailable', 'loading'], req: true },
      terms_kind: { t: 'enum', values: ACCESS_TERMS_KINDS, req: true },
      arm_mismatch: { t: 'bool' },
    },
  },
  access_start_result: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q7'],
    decision: 'Free-week start reliability; the authoritative start is access_grant_events',
    fires_on: 'The start request returned (started, existing, or refused with a reason).',
    props: {
      result: { t: 'enum', values: ['started', 'existing', 'refused'], req: true },
      reason: ACCESS_CODE,
      arm: { t: 'enum', values: ACCESS_ARMS, req: true },
    },
  },
  access_gate_shown: {
    status: 'canonical',
    since: 2,
    evidence: 'exposure',
    questions: ['Q4', 'Q6'],
    decision: 'Where members meet the start/subscribe door, and how often work waits on access',
    fires_on: 'New work was routed to the start or subscribe screen (or waited for access), or the expiry screen showed.',
    props: {
      kind: { t: 'enum', values: ['coreWrite', 'premium', 'expiry_screen'], req: true },
      phase: { t: 'enum', values: ACCESS_PHASES, req: true },
      door: { t: 'enum', values: ['start', 'subscribe', 'wait'], req: true },
      trigger: ACCESS_CODE,
    },
  },
  access_subscribe_result: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q7'],
    decision: 'Checkout reliability per arm (diagnostic); revenue comes from the store ledger',
    fires_on: 'A subscribe attempt from the pilot screen ended: purchased, purchased but not yet confirmed, cancelled, pending, failed, terms changed or price unavailable.',
    props: {
      result: { t: 'enum', values: ['purchased', 'unconfirmed', 'cancelled', 'pending', 'failed', 'terms_changed', 'unavailable'], req: true },
      arm: { t: 'enum', values: ACCESS_ARMS, req: true },
      terms_kind: { t: 'enum', values: ACCESS_TERMS_KINDS },
      phase: { t: 'enum', values: ACCESS_PHASES },
      error_code: { t: 'enum', values: ERROR_CODES },
    },
  },
  access_recap_viewed: {
    status: 'canonical',
    since: 2,
    evidence: 'exposure',
    questions: ['Q5', 'Q7'],
    decision: 'Whether the free-week recap reaches people before the end, and how much it has to say',
    fires_on: 'The free-week recap screen loaded its facts.',
    props: {
      phase: { t: 'enum', values: ACCESS_PHASES, req: true },
      coverage: { t: 'enum', values: ['none', 'setup_only', 'some'], req: true },
      lines: { t: 'int', min: 0, max: 10 },
    },
  },
  access_reminder_schedule: {
    status: 'canonical',
    since: 2,
    evidence: 'system',
    questions: ['Q3', 'Q4'],
    decision: 'How many members can be reminded at all; scheduling is not delivery',
    fires_on: 'The app (re)scheduled the free-week recap/end notifications.',
    props: {
      outcome: { t: 'enum', values: ['scheduled', 'no_permission', 'unsupported', 'nothing_due', 'error'], req: true },
      phase: { t: 'enum', values: ACCESS_PHASES, req: true },
    },
  },
  access_export_result: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4'],
    decision: 'The free CSV export works in every access state',
    fires_on: 'A CSV export of transactions finished.',
    props: {
      outcome: { t: 'enum', values: ['shared', 'empty', 'unavailable', 'error'], req: true },
      phase: { t: 'enum', values: ACCESS_PHASES, req: true },
    },
  },
  access_allowance_used: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q5'],
    decision: 'Whether the free weekly allowance after the free Pro gets used (and how fast it runs out), before deciding to keep, shrink or end it',
    fires_on: 'A manual expense that used one of an expired member\'s free weekly expenses was saved: confirmed by the server at the save, or sent later by the offline flush (one event per row, from the flush that inserted it, never from a row the server already had); `remaining` is how many are left after it.',
    props: {
      remaining: { t: 'int', min: 0, max: 20, req: true },
    },
  },
  access_allowance_exhausted: {
    status: 'canonical',
    since: 2,
    evidence: 'exposure',
    questions: ['Q4', 'Q6'],
    decision: 'How often an expired member meets "this week\'s free expenses are used up" and from where (the app knew, or the server said so), to size the weekly number',
    fires_on: 'A manual expense was stopped because this week\'s free expenses are gone: the app stopped it before saving (`gate`) or the server refused it with the hint allowance_used (`server`).',
    props: {
      via: { t: 'enum', values: ['gate', 'server'], req: true },
      trigger: ACCESS_CODE,
    },
  },
  first_value_reached: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q1', 'Q5', 'Q7'],
    decision: 'Frozen first-meaningful-value definition (EXPERIMENT.md): saved plan or reviewed import followed by a rendered grounded result',
    fires_on: 'The first grounded result rendered after a saved plan or a saved reviewed import, once per account.',
    props: {
      path: { t: 'enum', values: FIRST_VALUE_PATHS, req: true },
      phase: { t: 'enum', values: ACCESS_PHASES, req: true },
      minutes_since_access_start: { t: 'int', min: 0, max: 20160 },
    },
  },
  meaningful_return: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q3', 'Q5', 'Q7'],
    decision: 'Frozen meaningful-return definition: a completed money action on a later day, not an app open',
    fires_on: 'The first completed financial update / reviewed bill / recap decision / approved action of a calendar day after the first-value day.',
    props: {
      action: { t: 'enum', values: RETURN_ACTIONS, req: true },
      phase: { t: 'enum', values: ACCESS_PHASES, req: true },
      days_since_start: { t: 'int', min: 0, max: 400 },
    },
  },
  finding_event: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q5', 'Q7'],
    decision: 'Whether computed findings are useful (acted on) or noise (dismissed, stale)',
    fires_on: 'A computed finding was shown, dismissed, acted on, went stale, none was found, or the explanation failed.',
    props: {
      finding_kind: ACCESS_CODE,
      state: { t: 'enum', values: FINDING_STATES, req: true },
      action_kind: ACCESS_CODE,
    },
  },
  catchup_shown: {
    status: 'canonical',
    since: 2,
    evidence: 'exposure',
    questions: ['Q1', 'Q2', 'Q5', 'Q7'],
    decision: 'Exposure denominator of the catch-up funnel; which surface offers it, to first-timers vs repeaters',
    fires_on:
      'The person can SEE the catch-up offer (Home slot, reminder landing, summary, settings). Once per catchup_id; ' +
      'a re-render or remount of the same offer does not fire again.',
    props: {
      catchup_id: { t: 'local_id', req: true },
      surface: { t: 'enum', values: CATCHUP_SURFACES, req: true },
      first_use: { t: 'bool', req: true },
      cadence: { t: 'enum', values: CATCHUP_CADENCES, req: true },
      net: { t: 'enum', values: NET_STATES, req: true },
      has_draft: { t: 'bool' },
    },
  },
  catchup_method_selected: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q1', 'Q2', 'Q4'],
    decision: 'Which way in people choose (scan, manual, import, no-spend, up to date); where the capture step starts',
    fires_on:
      'The person chose a way to catch up. Once per (catchup_id, method); choosing a different method in the same ' +
      'catch-up fires again with switched:true. Opening the picker or cancelling it is not a selection.',
    props: {
      catchup_id: { t: 'local_id', req: true },
      catchup_method: { t: 'enum', values: CATCHUP_METHODS, req: true },
      first_use: { t: 'bool', req: true },
      surface: { t: 'enum', values: CATCHUP_SURFACES },
      switched: { t: 'bool' },
    },
  },
  catchup_completed: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q1', 'Q3', 'Q4', 'Q5', 'Q7'],
    decision: 'The deliberate-completion fact behind the 14-day repeat measure; local-only vs server-confirmed completions',
    fires_on:
      'A deliberate catch-up completed and was durably recorded (locally queued or server confirmed): a reviewed ' +
      'expense save, reviewed import, up-to-date confirmation or no-spend declaration. Once per operation_id; a failed ' +
      'write, a cancelled picker, a scan that found no rows and background imports never fire it.',
    props: {
      catchup_id: { t: 'local_id', req: true },
      operation_id: { t: 'local_id', req: true },
      kind: { t: 'enum', values: CATCHUP_KINDS, req: true },
      catchup_method: { t: 'enum', values: CATCHUP_METHODS, req: true },
      persistence: { t: 'enum', values: RECORD_PERSISTENCE, req: true },
      first_completion: { t: 'bool', req: true },
      cadence: { t: 'enum', values: CATCHUP_CADENCES, req: true },
      net: { t: 'enum', values: NET_STATES, req: true },
      items_saved_band: { t: 'enum', values: COUNT_BANDS },
      log_delay: { t: 'enum', values: LOG_DELAYS },
      elapsed_ms: { t: 'int', min: 0, max: MAX_MS },
      journey_id: { t: 'local_id' },
    },
  },
  catchup_synced: {
    status: 'canonical',
    since: 2,
    evidence: 'system',
    questions: ['Q4', 'Q6'],
    decision: 'Whether locally queued catch-ups reach the server, and how long they wait',
    fires_on: 'A catch-up completed as local_queued has now been confirmed by the server. Once per operation_id.',
    props: {
      operation_id: { t: 'local_id', req: true },
      kind: { t: 'enum', values: CATCHUP_KINDS, req: true },
      catchup_id: { t: 'local_id' },
      queue_age: { t: 'enum', values: QUEUE_AGES },
    },
  },
  catchup_undone: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q7'],
    decision: 'How often a completed catch-up is reversed (mistaken taps, wrong no-spend claims)',
    fires_on:
      'The person undid a completed catch-up (before or after it reached the server). Once per operation_id; ' +
      'persistence is the state at the moment of the undo.',
    props: {
      operation_id: { t: 'local_id', req: true },
      kind: { t: 'enum', values: CATCHUP_KINDS, req: true },
      persistence: { t: 'enum', values: RECORD_PERSISTENCE, req: true },
      catchup_id: { t: 'local_id' },
    },
  },
  catchup_summary_viewed: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q5', 'Q7'],
    decision: 'Whether people see the updated money summary after catching up (a view alone is not understanding)',
    fires_on:
      'The money summary became visible, either straight after a completion (after_completion:true) or on a later ' +
      'visit. Surface visits only; no figure is sent.',
    props: {
      after_completion: { t: 'bool', req: true },
      catchup_id: { t: 'local_id' },
      first_completion: { t: 'bool' },
    },
  },
  catchup_reminder_scheduled: {
    status: 'canonical',
    since: 2,
    evidence: 'system',
    questions: ['Q3', 'Q5', 'Q7'],
    decision: 'Which cadence people pick (daily, weekly, off) and whether scheduling works; opt-outs',
    fires_on:
      'A catch-up reminder schedule changed or was evaluated: set, cancelled, blocked by permission, suppressed by a ' +
      'completion, or failed. This is local scheduling, not provider acceptance or human viewing.',
    props: {
      cadence: { t: 'enum', values: CATCHUP_CADENCES, req: true },
      outcome: { t: 'enum', values: CATCHUP_REMINDER_OUTCOMES, req: true },
      source: { t: 'enum', values: CATCHUP_REMINDER_SOURCES, req: true },
      previous_cadence: { t: 'enum', values: CATCHUP_CADENCES },
      first_offer: { t: 'bool' },
    },
  },
  catchup_reminder_response: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q3', 'Q5', 'Q7'],
    decision: 'Whether reminders lead to a catch-up (join catchup_shown surface=reminder to catchup_completed)',
    fires_on: 'The person responded to a catch-up reminder (tapped it, dismissed it) or it arrived with the app open.',
    props: {
      cadence: { t: 'enum', values: CATCHUP_CADENCES, req: true },
      response: { t: 'enum', values: CATCHUP_REMINDER_RESPONSES, req: true },
    },
  },
  shopping_search_result: {
    status: 'canonical',
    since: 2,
    evidence: 'observed',
    questions: ['Q4', 'Q5', 'Q7'],
    decision: 'Whether the shop search returns useful options, how often it fails or is cut off, and how long people wait',
    fires_on:
      'A tap-started shop search from the purchase-verdict card settled: options found, partial, nothing confirmed, ' +
      'error, daily limit, market or switch-off, or not sent because the phone was offline. Once per settle ' +
      '(retry:true when the person tapped Try again). No query, price, balance or chat text is sent.',
    props: {
      status: { t: 'enum', values: SHOPPING_SEARCH_STATUSES, req: true },
      elapsed_ms: { t: 'int', min: 0, max: MAX_MS, req: true },
      offers: { t: 'int', min: 0, max: 4, req: true },
      unconfirmed: { t: 'int', min: 0, max: 2, req: true },
      retry: { t: 'bool' },
    },
  },
} as const satisfies { readonly [name: string]: CanonicalSpec };

export type CanonicalEventName = keyof typeof CANONICAL_EVENTS;

const SPECS: { readonly [name: string]: CanonicalSpec } = CANONICAL_EVENTS;

export function isCanonicalEvent(name: string): boolean {
  return typeof name === 'string' && Object.prototype.hasOwnProperty.call(SPECS, name);
}

/**
 * Synonyms that must never appear in a canonical spec: each would split one
 * meaning across two names (§A.1), or was deleted by review (§A.2).
 */
export const FORBIDDEN_CANONICAL_PROP_NAMES: readonly string[] = [
  'entry',
  'logging_delay_bucket',
  'currency_code',
  'ev_v',
  'event_key',
  'attempt_id',
  'flow_version',
  'flow_id',
  'schema_v',
  'env',
  'platform',
  'duration_ms',
  'duration_band',
  'recovered',
  'logging_mode',
  'method',
  'failure_class',
  'row_index',
  'is_batch_item',
];

// ─── Canonical validation ────────────────────────────────────────────────────

function valueFits(spec: PropSpec, value: unknown): { ok: boolean; value: unknown } {
  switch (spec.t) {
    case 'enum':
      return { ok: typeof value === 'string' && spec.values.includes(value), value };
    case 'enum_list': {
      if (!Array.isArray(value)) return { ok: false, value };
      const distinct = [...new Set(value)];
      const ok =
        distinct.length <= spec.maxItems &&
        distinct.every((item) => typeof item === 'string' && spec.values.includes(item));
      return { ok, value: distinct };
    }
    case 'bool':
      return { ok: typeof value === 'boolean', value };
    case 'int':
      return {
        ok: typeof value === 'number' && Number.isInteger(value) && value >= spec.min && value <= spec.max,
        value,
      };
    case 'local_id':
      return { ok: isUuid(value), value };
    case 'code':
      return {
        ok: typeof value === 'string' && value.length <= spec.maxLen && spec.re.test(value),
        value,
      };
    default:
      return { ok: false, value };
  }
}

/**
 * Strict allowlist for a canonical event (§B.5 step 2). Keys with an undefined
 * or null value are skipped silently; an unknown key or a value failing its spec
 * is dropped; a missing required key is recorded. Each costs one edit and one
 * `canonical_*` violation (the jest gate fails on those). A non-canonical name
 * passes through untouched. Never throws (an internal error returns `{}`).
 */
export function validateCanonical(
  event: string,
  props: Record<string, unknown> | undefined,
): { props: Record<string, unknown>; edits: number } {
  try {
    if (!isCanonicalEvent(event)) return { props: props ?? {}, edits: 0 };
    const spec = SPECS[event].props;
    const out: Record<string, unknown> = {};
    let edits = 0;
    const edit = (key: string, rule: string) => {
      edits += 1;
      recordPolicyViolation({ event, key, rule });
    };

    const input = props ?? {};
    if (typeof input !== 'object' || Array.isArray(input)) throw new Error('props is not an object');
    for (const key of Object.keys(input)) {
      const value = input[key];
      if (value === undefined || value === null) continue;
      if (!Object.prototype.hasOwnProperty.call(spec, key)) {
        edit(key, 'canonical_unknown_key');
        continue;
      }
      const fit = valueFits(spec[key], value);
      if (!fit.ok) {
        edit(key, 'canonical_bad_value');
        continue;
      }
      out[key] = fit.value;
    }
    for (const key of Object.keys(spec)) {
      if (spec[key].req !== true) continue;
      const value = input[key];
      if (value === undefined || value === null) edit(key, 'canonical_missing_required');
    }
    return { props: out, edits };
  } catch {
    recordPolicyViolation({ event: String(event), key: '', rule: 'canonical_validator_error' });
    return { props: {}, edits: 1 };
  }
}

// ─── Legacy events (frozen at f1dcad5b) ──────────────────────────────────────

/**
 * Every literal event name in lib/, app/, components/ and hooks/ at f1dcad5b
 * (found by the track/capture source scan in __tests__/analyticsFeatures.test.ts),
 * plus the names CoachMarks builds from its `analyticsEvent` prop
 * (`atlas_history_coachmark_*`, `atlas_persona_coachmark_*`) and the dynamic
 * `feature_nudge_shown` the feature registry already lists. Sorted. This list
 * only ever SHRINKS: a new event goes into CANONICAL_EVENTS.
 */
export const LEGACY_EVENTS: readonly string[] = Object.freeze([
  'account_deletion_survey',
  'activated',
  'affiliate_link_click',
  'affordability_check',
  'aha_cta_shown',
  'aha_cta_tapped',
  'atlas_chat_opened',
  'atlas_find_money_used',
  'atlas_history_coachmark_completed',
  'atlas_history_coachmark_shown',
  'atlas_history_coachmark_skipped',
  'atlas_limit_reached',
  'atlas_memory_prompt_answered',
  'atlas_memory_prompt_shown',
  'atlas_message_sent',
  'atlas_persona_coachmark_completed',
  'atlas_persona_coachmark_shown',
  'atlas_persona_coachmark_skipped',
  'atlas_reply_received',
  'attribution_recorded',
  'audit_viewed',
  'auto_save_opened',
  'balance_checkin_labelled',
  'balance_checkin_opened',
  'balance_checkin_saved',
  'bnpl_marked',
  'budget_rebalance_reviewed',
  'budget_rebalance_shown',
  'budget_viewed',
  'challenge_completed',
  'challenge_created',
  'challenge_day_result',
  'challenge_invite_shared',
  'challenge_joined',
  'challenge_left',
  'character_voice_played',
  'chat_retry_tapped',
  'checkin_advised',
  'checkin_answered',
  'checkin_card_opened',
  'checkin_dismissed',
  'checkin_error',
  'checkin_gate_converted',
  'checkin_gate_shown',
  'checkin_opened',
  'coach_call_tapped',
  'coach_empty_prompt_tapped',
  'coach_message_tapped',
  'coach_style_prompt_dismissed',
  'coach_style_prompt_shown',
  'coach_style_set',
  'colour_theme_changed',
  'comeback_finished',
  'comeback_offered',
  'comeback_started',
  'compare_invite_tapped',
  'compare_viewed',
  'complaint_copied',
  'complaint_draft_requested',
  'complaint_drafted',
  'complaint_emailed',
  'complaint_paywall_hit',
  'complaint_saved',
  'complaint_status_changed',
  'copy_mode_active',
  'creator_code_redeemed',
  'credit_health_action_toggled',
  'credit_health_atlas_opened',
  'credit_health_opened',
  'credit_health_resource_tapped',
  'credit_health_score_logged',
  'dashboard_layout_changed',
  'dashboard_layout_mode_applied',
  'dashboard_viewed',
  'debt_added',
  'debt_advice_opened',
  'debt_advice_shown',
  'debt_payment_logged',
  'debt_resource_tapped',
  'debt_strategy_changed',
  'deep_link_opened',
  'email_change_requested',
  'event_completed',
  'event_created',
  'expense_receipt_scanned',
  'faq_opened',
  'faq_question_opened',
  'feature_nudge_shown',
  'feature_tour_closed',
  'feature_tour_shown',
  'first_home_visit',
  'first_wins_card_shown',
  'first_wins_completed',
  'first_wins_row_completed',
  'first_wins_row_tapped',
  'free_trial_started',
  'friend_request_card_shown',
  'friend_request_responded',
  'friend_request_sent',
  'friends_opened',
  'friends_used',
  'get_money_idea_tapped',
  'get_money_opened',
  'giveaway_entered',
  'giveaway_entry_dismissed',
  'giveaway_entry_shown',
  'giveaway_hub_opened',
  'giveaway_invite_tapped',
  'giveaway_leaderboard_viewed',
  'giveaway_quest_tapped',
  'goal_coach_contribution_confirmed',
  'goal_coach_fallback',
  'goal_coach_feedback',
  'goal_coach_shown',
  'goal_created',
  'goal_invite_shared',
  'goal_plan_accepted',
  'goal_plan_cleared',
  'goal_plan_revised',
  'goal_plan_snoozed',
  'goal_priority_changed',
  'goal_priority_set',
  'goal_reserve_atlas_handoff',
  'goal_reserve_notice',
  'goal_savings_added',
  'goal_withdrawn',
  'habit_change_dismissed',
  'habit_change_explored',
  'habit_change_shown',
  'halal_pref_changed',
  'halal_search_shown',
  'home_slot_dismissed',
  'home_slot_shown',
  'home_widget_nudge_dismissed',
  'home_widget_nudge_opened',
  'income_mode_changed',
  'insight_action_tapped',
  'insight_streak_milestone',
  'iou_created',
  'lifecycle_push_tapped',
  'log_sheet_opened',
  'log_sheet_scan_tapped',
  'logging_reminder_set',
  'logging_streak_milestone',
  'merchant_nudge_clicked',
  'merchant_nudge_dismissed',
  'merchant_nudge_shown',
  'money_form_atlas_deep_dive',
  'money_form_metric_explained',
  'money_form_recomputed',
  'money_form_score_viewed',
  'money_personality_viewed',
  'notif_permission_result',
  'notif_preprompt_action',
  'notif_preprompt_shown',
  'notification_opened',
  'onboarding_affordability_autostart',
  'onboarding_ask_atlas',
  'onboarding_atlas_autostart',
  'onboarding_bank_invite',
  'onboarding_completed',
  'onboarding_drop_off',
  'onboarding_login_exit',
  'onboarding_money_sources_selected',
  'onboarding_offer',
  'onboarding_reminder_step',
  'onboarding_reveal_viewed',
  'onboarding_spend_scan_finished',
  'onboarding_spend_scan_started',
  'onboarding_spend_skipped',
  'onboarding_spend_typed',
  'onboarding_spends_saved',
  'onboarding_started',
  'onboarding_step_completed',
  'onboarding_step_viewed',
  'onboarding_swipe_answered',
  'payday_sweep_rule_saved',
  'paywall_viewed',
  'plan_day_cancelled',
  'plan_day_checkin_opened',
  'plan_day_created',
  'pmf_survey_answered',
  'pmf_survey_dismissed',
  'pmf_survey_shown',
  'pot_created',
  'pot_deposited',
  'pot_early_withdraw',
  'pot_locked',
  'pot_unlocked',
  'pot_withdrawn',
  'private_widgets_toggled',
  'pro_gate_viewed',
  'pro_welcome_dismissed',
  'pro_welcome_shown',
  'product_card_tap',
  'product_discovery_view',
  'promo_expiry_banner_shown',
  'promo_expiry_keep_pro_tapped',
  'promo_offer_dismissed',
  'promo_offer_redeem_tapped',
  'promo_offer_returned',
  'promo_offer_shown',
  'purchases_restored',
  'push_token_register_failed',
  'quick_expense_category_suggested',
  'quick_expense_recent_chip_tapped',
  'receipt_scanned',
  'receipt_tax_corrected',
  'receipt_tax_heuristic',
  'referral_code_entered',
  'referral_link_opened',
  'referral_link_shared',
  'referral_offer_trial_detected',
  'referral_redeem_failed',
  'referral_redeemed',
  'referral_referrer_rewarded',
  'reminders_off_banner_shown',
  'reminders_off_banner_tapped',
  'retention_grant_result',
  'retention_save_action',
  'retention_save_shown',
  'review_prompt_requested',
  'review_prompt_skipped',
  'roast_budget_cta_tapped',
  'roast_completed',
  'roast_level_chosen',
  'roast_opened',
  'roast_prompt_dismissed',
  'roast_prompt_shown',
  'roast_scan_cta_tapped',
  'roast_swaps_cta_tapped',
  'roast_too_thin',
  'roundup_rule_saved',
  'roundup_swept',
  'runway_abandoned',
  'runway_completed',
  'runway_created',
  'runway_topup',
  'runway_widget_viewed',
  'save_plan_created',
  'scan_gift_dismissed',
  'scan_gift_shown',
  'scan_gift_used',
  'scan_subscription_added',
  'scan_subscription_date_fixed',
  'scan_subscription_declined',
  'scan_subscription_prompt_shown',
  'scan_upsell_tapped',
  'screen_time',
  'selfclaim_bill_created',
  'selfclaim_finalized',
  'selfclaim_item_claimed',
  'selfclaim_self_added',
  'settle_confirmed',
  'settle_rail_opened',
  'settle_rejected',
  'settle_sheet_opened',
  'settle_submitted',
  'shake_to_log_toggled',
  'shake_to_log_triggered',
  'share_profile_card_shared',
  'sign_in',
  'sign_out',
  'sign_up',
  'signup_method_result',
  'signup_method_selected',
  'signup_prompt_viewed',
  'smart_import_completed',
  'smart_import_started',
  'solon_call_blocked',
  'solon_call_ended',
  'solon_call_started',
  'solon_character_picker_opened',
  'solon_character_set',
  'solon_free_call_badge_shown',
  'solon_free_call_offered',
  'solon_free_call_started',
  'solon_free_call_taken',
  'solon_reply_shared',
  'solon_swearing_set',
  'split_bill_created',
  'split_claim_made',
  'split_finalized',
  'split_items_created',
  'splitbill_assignments_edited',
  'statement_backfill_accepted',
  'statement_exported',
  'statement_scan_completed',
  'statement_scan_failed',
  'statement_scan_started',
  'statement_screenshots_added',
  'stretch_offer_accepted',
  'stretch_offer_dismissed',
  'stretch_offer_eligible',
  'stretch_offer_shown',
  'stretch_period_started',
  'sts_why_atlas_opened',
  'sub_audit_action_tapped',
  'subscription_cancel_intent',
  'subscription_cancelled',
  'subscription_cancelled_survey',
  'subscription_detected',
  'subscription_started',
  'summer_photocard_shared',
  'transaction_log_undone',
  'transaction_logged',
  'uk_tax_card_hidden',
  'voice_expense_logged',
  'web_audit_handoff',
  'weekly_sts_intro_closed',
  'weekly_sts_intro_shown',
  'whats_new_closed',
  'whats_new_shown',
]);

const LEGACY_SET = new Set(LEGACY_EVENTS);

export function isLegacyEvent(name: string): boolean {
  return LEGACY_SET.has(name);
}

/** Emitted from supabase/functions (documentation only; the client never sends these names from there). */
export const SERVER_EVENTS: readonly { name: string; source: 'revenuecat_webhook' | 'atlas_checkin'; emitter: string }[] = [
  {
    name: 'trial_started',
    source: 'revenuecat_webhook',
    emitter: 'revenuecat-webhook: INITIAL_PURCHASE with period_type TRIAL (_shared/revenueCatAnalytics.ts)',
  },
  {
    name: 'subscription_started',
    source: 'revenuecat_webhook',
    emitter: 'revenuecat-webhook: INITIAL_PURCHASE, NON_RENEWING_PURCHASE (_shared/revenueCatAnalytics.ts)',
  },
  {
    name: 'subscription_renewed',
    source: 'revenuecat_webhook',
    emitter: 'revenuecat-webhook: RENEWAL (_shared/revenueCatAnalytics.ts)',
  },
  {
    name: 'trial_converted',
    source: 'revenuecat_webhook',
    emitter: 'revenuecat-webhook: RENEWAL with is_trial_conversion (_shared/revenueCatAnalytics.ts)',
  },
  {
    name: 'subscription_cancelled',
    source: 'revenuecat_webhook',
    emitter: 'revenuecat-webhook: CANCELLATION (_shared/revenueCatAnalytics.ts)',
  },
  {
    name: 'subscription_refunded',
    source: 'revenuecat_webhook',
    emitter: 'revenuecat-webhook: CANCELLATION with cancel_reason CUSTOMER_SUPPORT (_shared/revenueCatAnalytics.ts)',
  },
  {
    name: 'subscription_expired',
    source: 'revenuecat_webhook',
    emitter: 'revenuecat-webhook: EXPIRATION (_shared/revenueCatAnalytics.ts)',
  },
  {
    name: 'subscription_billing_issue',
    source: 'revenuecat_webhook',
    emitter: 'revenuecat-webhook: BILLING_ISSUE (_shared/revenueCatAnalytics.ts)',
  },
  {
    name: 'subscription_product_changed',
    source: 'revenuecat_webhook',
    emitter: 'revenuecat-webhook: PRODUCT_CHANGE (_shared/revenueCatAnalytics.ts)',
  },
  {
    name: 'checkin_pushed',
    source: 'atlas_checkin',
    emitter: 'atlas-checkin: captureAnalytics after a delivered push (atlas-checkin/index.ts)',
  },
];

// ─── Changes to legacy events (§A.4, §A.5) ───────────────────────────────────

export type ChangeKind =
  | 'added'
  | 'added_prop'
  | 'removed_prop'
  | 'removed_prop+added_prop'
  | 'semantics_fix'
  | 'code_path_fix'
  | 'privacy_fix'
  | 'not_posthog';

/**
 * One schema change. `added_props` / `removed_props` are the machine-readable
 * property names (always present, [] when the change is a value or code-path
 * fix) so the privacy guard and property checks read them instead of `detail`.
 */
export interface ChangeEntry {
  readonly schema: 2;
  readonly kind: ChangeKind;
  readonly event: string;
  readonly detail: string;
  readonly added_props: readonly string[];
  readonly removed_props: readonly string[];
}

/** §A.4: legacy events that gain additive properties; their meaning is unchanged. */
export const LEGACY_CHANGED: readonly ChangeEntry[] = [
  {
    schema: 2,
    kind: 'added_prop',
    event: 'transaction_logged',
    detail:
      "Additive only: direction (expense/income), journey_id, currency_iso, persistence (server_confirmed/local_queued). " +
      "Privacy fix: category clamped to constants/Categories.ts CATEGORY_NAMES, else 'Other'. Legacy currency, surface, " +
      'entry, named, backdated unchanged; scanner and Atlas rows still send no surface. After cutover: record volume ' +
      "only (direction='expense'), never tasks; never summed with voice_expense_logged.",
    added_props: ['direction', 'journey_id', 'currency_iso', 'persistence'],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'added_prop',
    event: 'log_sheet_opened',
    detail: '+ journey_id',
    added_props: ['journey_id'],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'added_prop',
    event: 'expense_receipt_scanned',
    detail: '+ journey_id',
    added_props: ['journey_id'],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'added_prop',
    event: 'transaction_log_undone',
    detail: '+ journey_id (never summed with expense_record_changed)',
    added_props: ['journey_id'],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'added_prop',
    event: 'voice_expense_logged',
    detail: '+ journey_id (never summed with transaction_logged)',
    added_props: ['journey_id'],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'added_prop',
    event: 'statement_backfill_accepted',
    detail: '+ journey_id',
    added_props: ['journey_id'],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'added_prop',
    event: 'balance_checkin_saved',
    detail: '+ difference_band (amount_band of the correction) + currency_iso + queue_flushed_first bool',
    added_props: ['difference_band', 'currency_iso', 'queue_flushed_first'],
    removed_props: [],
  },
  // ─ vNext onboarding (25 Oct 2026). With ~12 installs a week a test has no power, so the
  // before/after read depends on these closed-enum properties. Never an amount.
  {
    schema: 2,
    kind: 'added_prop',
    event: 'onboarding_started',
    detail:
      'flow_variant (swipe/vnext/questions) + flow_version (v6_uk_spend/v8_swipe3/v9_vnext) are stamped on EVERY ' +
      'onboarding_* and signup_* event, so cohorts split by flow even when an OTA keeps $app_version.',
    added_props: ['flow_variant', 'flow_version'],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'added_prop',
    event: 'onboarding_step_viewed',
    detail: 'vNext: + plan_result (missing/positive/thin/zero/shortfall) and bills_state on the plan-state step events.',
    added_props: ['plan_result', 'bills_state'],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'added_prop',
    event: 'onboarding_step_completed',
    detail: "vNext 'first_money_action' only (the `extra` argument): action (scan/manual) + count_band; never an amount.",
    added_props: ['action', 'count_band'],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'added_prop',
    event: 'onboarding_completed',
    detail: "vNext: + outcome (plan_saved: a new account's plan was written / already_onboarded: an existing account signed in and nothing was written).",
    added_props: ['outcome'],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'added_prop',
    event: 'onboarding_reveal_viewed',
    detail:
      'vNext: + result (missing/positive/thin/zero/shortfall), bills_state (none_due/confirmed/estimated/partial/unknown), ' +
      'has_reserve bool, time_to_plan_seconds (whole seconds from Welcome first shown to this screen first shown, once; ' +
      'absent for a draft resumed past Welcome).',
    added_props: ['result', 'bills_state', 'has_reserve', 'time_to_plan_seconds'],
    removed_props: [],
  },
];

const SCAN_SUBSCRIPTION_EVENTS = [
  'scan_subscription_prompt_shown',
  'scan_subscription_added',
  'scan_subscription_date_fixed',
  'scan_subscription_declined',
];

/** §A.5: schema 2 privacy and code-path changes, then the canonical additions. */
export const CHANGELOG: readonly ChangeEntry[] = [
  {
    schema: 2,
    kind: 'removed_prop+added_prop',
    event: 'goal_reserve_notice',
    detail:
      'reserved_per_day, required_per_day -> reserved_per_day_band, required_per_day_band + currency_iso. ' +
      'days_left unchanged.',
    added_props: ['reserved_per_day_band', 'required_per_day_band', 'currency_iso'],
    removed_props: ['reserved_per_day', 'required_per_day'],
  },
  {
    schema: 2,
    kind: 'removed_prop',
    event: 'goal_invite_shared',
    detail: 'invite_code removed (builder takes no props)',
    added_props: [],
    removed_props: ['invite_code'],
  },
  {
    schema: 2,
    kind: 'removed_prop+added_prop',
    event: 'product_discovery_view',
    detail: 'query -> query_source in {item_query, item_label, default}; count kept',
    added_props: ['query_source'],
    removed_props: ['query'],
  },
  ...['account_deletion_survey', 'subscription_cancelled_survey'].map(
    (event): ChangeEntry => ({
      schema: 2,
      kind: 'removed_prop+added_prop',
      event,
      detail: 'detail -> has_detail bool',
      added_props: ['has_detail'],
      removed_props: ['detail'],
    }),
  ),
  {
    schema: 2,
    kind: 'removed_prop+added_prop',
    event: 'bnpl_marked',
    detail: 'provider -> has_provider bool',
    added_props: ['has_provider'],
    removed_props: ['provider'],
  },
  {
    schema: 2,
    kind: 'removed_prop',
    event: 'checkin_opened',
    detail: 'merchant removed',
    added_props: [],
    removed_props: ['merchant'],
  },
  {
    schema: 2,
    kind: 'removed_prop+added_prop',
    event: 'checkin_advised',
    detail: 'est_monthly_saving -> est_monthly_saving_band + currency_iso',
    added_props: ['est_monthly_saving_band', 'currency_iso'],
    removed_props: ['est_monthly_saving'],
  },
  ...['checkin_error', 'push_token_register_failed'].map(
    (event): ChangeEntry => ({
      schema: 2,
      kind: 'removed_prop+added_prop',
      event,
      detail: 'raw reason -> error_code (+ error_status)',
      added_props: ['error_code', 'error_status'],
      removed_props: ['reason'],
    }),
  ),
  {
    schema: 2,
    kind: 'semantics_fix',
    event: 'referral_redeem_failed',
    detail: "RPC-error branch sends reason:'rpc_error' + error_code; status branch unchanged",
    added_props: ['error_code', 'error_status'],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'semantics_fix',
    event: 'onboarding_offer',
    detail: "when action:'failed': error_code from purchaseErrorCode, no raw reason",
    added_props: ['error_code'],
    removed_props: ['reason'],
  },
  {
    schema: 2,
    kind: 'removed_prop+added_prop',
    event: 'selfclaim_finalized',
    detail: 'unclaimed, unclaimed_total -> unclaimed_band, unclaimed_total_band + currency_iso',
    added_props: ['unclaimed_band', 'unclaimed_total_band', 'currency_iso'],
    removed_props: ['unclaimed', 'unclaimed_total'],
  },
  {
    schema: 2,
    kind: 'removed_prop+added_prop',
    event: 'paywall_viewed',
    detail:
      'route removed (passed /join/CODE through), route_pattern added (normalizeScreenPath); cutover ' +
      'analytics_schema >= 2',
    added_props: ['route_pattern'],
    removed_props: ['route'],
  },
  ...SCAN_SUBSCRIPTION_EVENTS.map(
    (event): ChangeEntry => ({
      schema: 2,
      kind: 'removed_prop',
      event,
      detail: 'merchant_hash removed (reversible djb2; Analytics.merchantHash deleted)',
      added_props: [],
      removed_props: ['merchant_hash'],
    }),
  ),
  {
    schema: 2,
    kind: 'removed_prop',
    event: '$autocapture',
    detail: "attr__testID no longer captured (propsToCapture: ['ph-label'])",
    added_props: [],
    removed_props: ['attr__testID'],
  },
  {
    schema: 2,
    kind: 'privacy_fix',
    event: 'transaction_logged',
    detail: "category clamped to constants/Categories.ts CATEGORY_NAMES, else 'Other' (custom/model categories)",
    added_props: [],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'added_prop',
    event: 'sign_out',
    detail: 'surface in {profile, delete_save_step, username_gate}, clears_local_data bool',
    added_props: ['surface', 'clears_local_data'],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'code_path_fix',
    event: 'sign_out',
    detail: 'now also fired by Profile sign-out (counts rise because missing data appears)',
    added_props: [],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'code_path_fix',
    event: 'sign_up',
    detail: "now fired by the onboarding email path (markSignUpOnce('email') after a successful signUp())",
    added_props: [],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'code_path_fix',
    event: 'sign_up',
    detail:
      "2 Nov 2026: also fired at an email account's first sign-in through its confirmation link (trackSignUpIfNew), " +
      'deduped by the same install guard, for when the submit-time capture was lost',
    added_props: [],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'added_prop',
    event: 'acquisition_source_answered',
    detail:
      '2 Nov 2026: asked at the account step too (placement account_step | first_use); sources youtube, reddit, x, ' +
      'creator_code and prefer_not_to_say added. An answer now also becomes the install attribution record ' +
      '(method self_reported, confidence low) when nothing stronger is known',
    added_props: ['placement'],
    removed_props: [],
  },
  ...['subscription_started', 'free_trial_started'].map(
    (event): ChangeEntry => ({
      schema: 2,
      kind: 'added_prop',
      event,
      detail:
        "client event: source:'client', is_trial, period_type (TRIAL/INTRO/NORMAL), store (RC Store), " +
        'environment (sandbox/production, lowercase)',
      added_props: ['source', 'is_trial', 'period_type', 'store', 'environment'],
      removed_props: [],
    }),
  ),
  {
    schema: 2,
    kind: 'removed_prop+added_prop',
    event: 'checkin_pushed',
    detail:
      "server (PREPARED, OWNER deploys): merchant dropped; source:'atlas_checkin' and a deterministic uuid added; " +
      'capture gets a 5 s AbortController timeout',
    // The deterministic uuid is the capture body's event `uuid`, not a property.
    added_props: ['source'],
    removed_props: ['merchant'],
  },
  {
    schema: 2,
    kind: 'added_prop',
    event: 'merchant_nudge_clicked',
    detail: "+ intent_id ('insight.merchant_nudge', the stable id of the Atlas question the Smart Swap tap opens)",
    added_props: ['intent_id'],
    removed_props: [],
  },
  {
    schema: 2,
    kind: 'not_posthog',
    event: 'ai_error_code',
    detail: 'Sentry tag ai_error_code = errorCode(error).error_code, not the message (lib/gemini_v2.ts)',
    added_props: [],
    removed_props: [],
  },
  ...Object.keys(CANONICAL_EVENTS).map(
    (event): ChangeEntry => ({
      schema: 2,
      kind: 'added',
      event,
      detail: 'canonical since schema 2 (final_design.md §A.2/§A.3)',
      added_props: Object.keys(SPECS[event].props),
      removed_props: [],
    }),
  ),
];

// ─── Property dictionary (§A.1) ──────────────────────────────────────────────

export interface PropertyDefinition {
  readonly name: string;
  readonly type: 'enum' | 'enum_list' | 'bool' | 'int' | 'local_id' | 'code' | 'per_event';
  readonly values?: readonly string[];
  readonly meaning: string;
}

export const PROPERTY_DICTIONARY: readonly PropertyDefinition[] = [
  {
    name: 'journey_id',
    type: 'local_id',
    meaning:
      'One expense task from the first visible entry to one terminal outcome; client expo-crypto uuid, never a DB ' +
      'id, external_id, localId, voice op id, Siri request id or account id.',
  },
  { name: 'prompt_id', type: 'local_id', meaning: 'One feedback-prompt showing (client uuid).' },
  {
    name: 'catchup_id',
    type: 'local_id',
    meaning:
      'One catch-up task from offer to completion (client uuid). Also stamped on the expense journey it launches ' +
      '(expense_journey_started/_ended, expense_save_result) so the two join; never a DB id or account id.',
  },
  {
    name: 'operation_id',
    type: 'local_id',
    meaning:
      'The stable id of one catch-up check-in write: the durable fact\'s operation_id WITHOUT its "catchup:" prefix ' +
      '(a bare uuid, the only string shape the sanitiser never redacts). A client-minted random id, the same one its ' +
      'retries and replays use. ' +
      'Count distinct operation_id, never events: replays and retries repeat it.',
  },
  { name: 'catchup_method', type: 'enum', values: CATCHUP_METHODS, meaning: 'How the person chose to catch up.' },
  { name: 'cadence', type: 'enum', values: CATCHUP_CADENCES, meaning: "The person's chosen reminder cadence; unset = never chosen." },
  {
    name: 'status',
    type: 'enum',
    values: SHOPPING_SEARCH_STATUSES,
    meaning: 'How a shop search ended (shopping_search_result): the server status, or offline when it was never sent.',
  },
  { name: 'offers', type: 'int', meaning: 'Options with a confirmed total returned by a shop search, 0-4.' },
  { name: 'unconfirmed', type: 'int', meaning: 'Options returned with the delivery cost not confirmed, 0-2.' },
  { name: 'retry', type: 'bool', meaning: 'The person tapped Try again rather than the first search button.' },
  { name: 'first_use', type: 'bool', meaning: 'No completed catch-up existed before this one was offered (caller-supplied; the queries recompute it).' },
  { name: 'first_completion', type: 'bool', meaning: 'This completion is the signed-in account\'s first deliberate catch-up (caller-supplied; the queries recompute it).' },
  {
    name: 'qk',
    type: 'local_id',
    meaning: 'Client key of one offline-queue row (absent for rows queued before schema 2).',
  },
  {
    name: 'surface',
    type: 'per_event',
    values: SURFACES,
    meaning:
      'Where the action happened. Expense journey events use these values; expense_record_changed has its own list.',
  },
  {
    name: 'entry_point',
    type: 'enum',
    values: ENTRY_POINTS,
    meaning: "The journey's FIRST entry; hand-offs never change it.",
  },
  { name: 'start_kind', type: 'enum', values: START_KINDS, meaning: 'How the journey began.' },
  { name: 'input_method', type: 'enum', values: INPUT_METHODS, meaning: 'How the expense was entered.' },
  { name: 'last_stage', type: 'enum', values: STAGES, meaning: 'Furthest stage the journey reached (stage domain).' },
  {
    name: 'outcome',
    type: 'per_event',
    meaning:
      'Result of a step. Journey: ' +
      JOURNEY_OUTCOMES.join(', ') +
      '. Save: ' +
      SAVE_OUTCOMES.join(', ') +
      '. Capture: ' +
      CAPTURE_OUTCOMES.join(', ') +
      '. onboarding_completed (vNext): plan_saved, already_onboarded.',
  },
  { name: 'cancel_point', type: 'enum', values: CANCEL_POINTS, meaning: 'Where an assisted input was cancelled.' },
  { name: 'block_reason', type: 'enum', values: BLOCK_REASONS, meaning: 'Why a save was blocked before writing.' },
  {
    name: 'persistence',
    type: 'per_event',
    values: JOURNEY_PERSISTENCE,
    meaning:
      'Where the saved rows are durable: server_confirmed (server), local_queued (offline queue), mixed (both). ' +
      'On transaction_logged only server_confirmed / local_queued.',
  },
  { name: 'exit_via', type: 'enum', values: EXIT_VIA, meaning: 'How a journey that did not save was left.' },
  { name: 'switched_to', type: 'enum', values: SWITCHED_TO, meaning: 'The task the user switched to.' },
  { name: 'prefill_kind', type: 'enum', values: PREFILL_KINDS, meaning: 'What pre-filled the form.' },
  { name: 'category_choice', type: 'enum', values: CATEGORY_CHOICES, meaning: 'Who chose the saved category.' },
  {
    name: 'corrected_fields',
    type: 'enum_list',
    values: CORRECTED_FIELDS,
    meaning: 'Fields the user corrected after an assisted capture (list of at most 5).',
  },
  {
    name: 'direction',
    type: 'per_event',
    values: RECORD_DIRECTIONS,
    meaning: 'expense or income; expense_record_changed adds transfer and unknown.',
  },
  { name: 'direction_mix', type: 'enum', values: DIRECTION_MIX, meaning: 'Directions of the items a journey saved.' },
  { name: 'image_source', type: 'enum', values: IMAGE_SOURCES, meaning: 'Where a scanned image came from.' },
  {
    name: 'response_shape',
    type: 'enum',
    values: RESPONSE_SHAPES,
    meaning: "Shape of the AI extraction's raw response.",
  },
  {
    name: 'count_band',
    type: 'enum',
    values: COUNT_BANDS,
    meaning: 'Every *_band count (countBand()).',
  },
  {
    name: 'amount_band',
    type: 'enum',
    values: AMOUNT_BANDS,
    meaning: 'Money, coarse (amountBand(), absolute value); always with currency_iso on new/changed props.',
  },
  {
    name: 'currency_iso',
    type: 'code',
    meaning: "ISO 4217 /^[A-Z]{3}$/ via currencyIso() ('£'->GBP, '$'->USD, '€'->EUR, '₦'->NGN); else omitted.",
  },
  {
    name: 'log_delay',
    type: 'enum',
    values: LOG_DELAYS,
    meaning: 'Calendar days between the expense date and when it was logged (logDelayBucket()); never the date.',
  },
  {
    name: 'queue_age',
    type: 'enum',
    values: QUEUE_AGES,
    meaning: 'How long a row sat in the offline queue (queueAgeBucket()).',
  },
  {
    name: 'net',
    type: 'enum',
    values: NET_STATES,
    meaning: 'Network state from the in-memory cache fed by NetworkProvider (never a NetInfo call at capture).',
  },
  {
    name: 'error_code',
    type: 'enum',
    values: ERROR_CODES,
    meaning: 'Why it failed: closed vocabulary (errorCode(), purchaseErrorCode()); never text.',
  },
  { name: 'error_status', type: 'int', meaning: 'HTTP status 100-599, only when one existed.' },
  { name: 'active_ms', type: 'int', meaning: 'Foreground time of a journey, integer ms 0-1,800,000.' },
  { name: 'form_ms', type: 'int', meaning: 'Typed journeys: journey start to Save, integer ms 0-1,800,000.' },
  { name: 'extract_ms', type: 'int', meaning: 'Assisted capture extraction time, integer ms 0-1,800,000.' },
  {
    name: 'flow_variant',
    type: 'enum',
    values: ['swipe', 'vnext', 'questions'],
    meaning: 'Which onboarding produced an onboarding_* / signup_* event (vNext is the default from 25 Oct 2026).',
  },
  {
    name: 'flow_version',
    type: 'code',
    meaning:
      'Onboarding flow version stamped on every onboarding_* / signup_* event: v6_uk_spend (Questions), v8_swipe3 ' +
      '(swipe), v9_vnext. Legacy events only: canonical specs never use it.',
  },
  {
    name: 'result',
    type: 'enum',
    values: ['missing', 'positive', 'thin', 'zero', 'shortfall'],
    meaning: "onboarding_reveal_viewed (vNext): the plan's closed-enum outcome. plan_result on onboarding_step_viewed uses the same domain.",
  },
  {
    name: 'bills_state',
    type: 'enum',
    values: ['none_due', 'confirmed', 'estimated', 'partial', 'unknown'],
    meaning: 'What the vNext plan knows about bills (lib/plan/planBills.billsState); never an amount.',
  },
  { name: 'has_reserve', type: 'bool', meaning: 'The vNext plan keeps money outside it (a reserve above zero).' },
  {
    name: 'time_to_plan_seconds',
    type: 'int',
    meaning:
      'onboarding_reveal_viewed (vNext): whole seconds from Welcome first shown to the plan first shown, sent once; ' +
      'absent for a draft resumed past Welcome.',
  },
  {
    name: 'source',
    type: 'per_event',
    meaning:
      'Per event: subscription_* / free_trial_started / trial_* = the emitting system (client, revenuecat_webhook, ' +
      'atlas_checkin); balance_checkin_* = CheckInSource (' +
      CHECK_IN_SOURCES.join(', ') +
      '); acquisition_source_answered = AcquisitionSource (' +
      ACQUISITION_SOURCES.join(', ') +
      '); other legacy events unchanged.',
  },
];

// ─── Generated JSON (docs/analytics/catalogue.json) ──────────────────────────

/** Static per-process context every event carries (§B.1). */
export const APP_PROPERTIES = [
  '$os_name',
  '$os_version',
  '$is_emulator',
  'ota_update_id',
  'ota_embedded',
  'ota_emergency',
  'app_environment',
  'analytics_schema',
] as const;

/** Occurrence local time, added in before_send (§B.2). */
export const OCCURRENCE_PROPERTIES = ['local_hour', 'local_dow', 'utc_offset_min'] as const;

type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

function toJson(value: unknown): Json {
  if (value instanceof RegExp) return value.source;
  if (Array.isArray(value)) return value.map(toJson);
  if (value && typeof value === 'object') {
    const out: { [key: string]: Json } = {};
    const source = value as Record<string, unknown>;
    // A RegExp-valued key becomes its source plus a sibling `flags`.
    const expanded: Record<string, unknown> = { ...source };
    for (const key of Object.keys(source)) {
      const v = source[key];
      if (v instanceof RegExp) expanded.flags = v.flags;
    }
    for (const key of Object.keys(expanded).sort()) {
      const v = expanded[key];
      if (v === undefined) continue;
      out[key] = toJson(v);
    }
    return out;
  }
  if (value === undefined) return null;
  return value as Json;
}

/**
 * The plain-JSON snapshot scripts/posthog and the dashboards read without a TS
 * toolchain. Object keys are sorted at every level for a stable diff.
 */
export function buildCatalogueJson(): { [key: string]: Json } {
  return toJson({
    schema: ANALYTICS_SCHEMA,
    questions: QUESTIONS,
    canonical_events: CANONICAL_EVENTS,
    legacy_events: LEGACY_EVENTS,
    server_events: SERVER_EVENTS,
    legacy_changed: LEGACY_CHANGED,
    legacy_exemptions: LEGACY_EXEMPTIONS,
    reserved_prop_names: [...RESERVED_PROP_NAMES, '$*'],
    app_properties: APP_PROPERTIES,
    occurrence_properties: OCCURRENCE_PROPERTIES,
    property_dictionary: PROPERTY_DICTIONARY,
    changelog: CHANGELOG,
  }) as { [key: string]: Json };
}

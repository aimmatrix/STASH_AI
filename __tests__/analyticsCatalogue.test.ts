/**
 * __tests__/analyticsCatalogue.test.ts
 *
 * Guards the versioned event catalogue (lib/analyticsCatalogue.ts, analytics
 * schema 2, final_design.md §A):
 *   (a) integrity: every canonical spec names a question and a decision, uses
 *       valid prop specs, never a reserved or deleted synonym, and is mapped in
 *       the feature registry; the value domains match §A.1;
 *   (b) source scan: every literal event name in the app is canonical or in the
 *       frozen LEGACY_EVENTS list (a new event must be designed, not improvised);
 *   (c) validateCanonical drops/records exactly what it should;
 *   (d) docs/analytics/catalogue.json is fresh. Regenerate it with
 *       UPDATE_CATALOGUE_JSON=1 npx jest __tests__/analyticsCatalogue.test.ts
 */

import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';

import registry from '../lib/analyticsFeatures.json';
import {
    ANALYTICS_SCHEMA,
    CANONICAL_EVENTS,
    CHANGELOG,
    COUNT_BANDS,
    DISCOVERY_ANSWERS,
    DISMISS_HOW,
    ERROR_CODES,
    FEEDBACK_ANSWERS,
    FORBIDDEN_CANONICAL_PROP_NAMES,
    INTENT_ANSWERS,
    LEGACY_CHANGED,
    LEGACY_EVENTS,
    LOG_DELAYS,
    PROPERTY_DICTIONARY,
    QUESTIONS,
    QUEUE_AGES,
    QUEUE_ORIGINS,
    SERVER_EVENTS,
    SURFACES,
    buildCatalogueJson,
    isCanonicalEvent,
    validateCanonical,
    type CanonicalSpec,
    type PropSpec,
} from '../lib/analyticsCatalogue';
import {
    countBand,
    getPolicyViolations,
    isReservedPropName,
    logDelayBucket,
    queueAgeBucket,
    resetPolicyViolations,
    sanitizeProps,
} from '../lib/analyticsPolicy';

const ROOT = path.join(__dirname, '..');
const CATALOGUE_JSON = path.join(ROOT, 'docs/analytics/catalogue.json');
const SPECS = CANONICAL_EVENTS as unknown as Record<string, CanonicalSpec>;
const NAMES = Object.keys(SPECS);

beforeEach(() => {
    resetPolicyViolations();
});

/** One valid value per prop spec (used to prove the sanitiser is a no-op on canonical props). */
function sampleValue(name: string, spec: PropSpec): unknown {
    switch (spec.t) {
        case 'enum':
            return spec.values[spec.values.length - 1];
        case 'enum_list':
            return spec.values.slice(0, Math.min(2, spec.maxItems));
        case 'bool':
            return true;
        case 'int':
            return spec.max;
        case 'local_id':
            return randomUUID();
        case 'code':
            return name.endsWith('_path') ? 'quick_expense>scanner>voice>quick_expense' : 'x';
        default:
            throw new Error(`no sample for ${name}`);
    }
}

function fullSample(event: string): Record<string, unknown> {
    const props: Record<string, unknown> = {};
    for (const [name, spec] of Object.entries(SPECS[event].props)) props[name] = sampleValue(name, spec);
    return props;
}

function requiredSample(event: string): Record<string, unknown> {
    const props: Record<string, unknown> = {};
    for (const [name, spec] of Object.entries(SPECS[event].props)) {
        if (spec.req) props[name] = sampleValue(name, spec);
    }
    return props;
}


/**
 * Golden copy of final_design.md §A.2/§A.3, typed straight from the design text
 * (NOT generated from CANONICAL_EVENTS, which also generates catalogue.json):
 * every prop name, R (required) vs O (conditional/optional), its type and, for
 * ints and lists, the range. A misspelt prop, a dropped `req` or a wrong range
 * in the catalogue fails here.
 */
const EXPECTED_PROPS: Record<string, Record<string, string>> = {
    expense_journey_started: {
        journey_id: 'R local_id',
        catchup_id: 'O local_id',
        surface: 'R enum',
        entry_point: 'R enum',
        start_kind: 'R enum',
        net: 'R enum',
        legacy_entry: 'O enum',
        prefill_kind: 'O enum',
        host: 'O enum',
        scan_access: 'O enum',
        prev_journey_outcome: 'O enum',
        prev_had_error: 'O bool',
        prev_input_method: 'O enum',
    },
    expense_capture_result: {
        journey_id: 'R local_id',
        attempt_index: 'R int 1-20',
        surface: 'R enum',
        input_method: 'R enum',
        outcome: 'R enum',
        net: 'R enum',
        error_code: 'O enum',
        error_status: 'O int 100-599',
        cancel_point: 'O enum',
        image_source: 'O enum',
        image_count: 'O int 0-6',
        result_count_band: 'O enum',
        duplicate_count_band: 'O enum',
        low_conf_count_band: 'O enum',
        dropped_invalid_band: 'O enum',
        response_shape: 'O enum',
        foreign_currency: 'O bool',
        source_date_delay: 'O enum',
        extract_ms: 'O int 0-1800000',
        is_fallback: 'O bool',
        fallback_from: 'O enum',
        after_journey_end: 'O bool',
    },
    expense_save_result: {
        journey_id: 'R local_id',
        catchup_id: 'O local_id',
        attempt_index: 'R int 1-20',
        save_try: 'R int 1-50',
        surface: 'R enum',
        input_method: 'R enum',
        outcome: 'R enum',
        net: 'R enum',
        block_reason: 'O enum',
        error_code: 'O enum',
        error_status: 'O int 100-599',
        cancel_point: 'O enum',
        items_saved_band: 'O enum',
        items_queued_band: 'O enum',
        items_not_saved_band: 'O enum',
        items_duplicate_band: 'O enum',
        balance_update_failed: 'O bool',
        concurrent: 'O bool',
    },
    expense_journey_ended: {
        journey_id: 'R local_id',
        catchup_id: 'O local_id',
        surface: 'R enum',
        surfaces_path: 'R code 100',
        entry_point: 'R enum',
        start_kind: 'R enum',
        outcome: 'R enum',
        persistence: 'R enum',
        last_stage: 'R enum',
        attempt_count: 'R int 0-20',
        save_try_count: 'R int 0-50',
        error_count: 'R int 0-50',
        active_ms: 'R int 0-1800000',
        background_count: 'R int 0-100',
        net: 'R enum',
        exit_via: 'O enum',
        switched_to: 'O enum',
        error_code: 'O enum',
        methods_path: 'O code 100',
        final_input_method: 'O enum',
        blocked_count: 'O int 0-50',
        items_saved_band: 'O enum',
        items_not_saved_band: 'O enum',
        items_duplicate_band: 'O enum',
        items_queued: 'O int 0-200',
        log_delay: 'O enum',
        log_delay_oldest: 'O enum',
        form_ms: 'O int 0-1800000',
        corrected_fields: 'O enum_list 5',
        rows_excluded_band: 'O enum',
        duplicates_included_band: 'O enum',
        category_choice: 'O enum',
        named: 'O bool',
        prefill_kind: 'O enum',
        direction_mix: 'O enum',
        suspended_count: 'O int 0-100',
        had_amount: 'O bool',
        had_name: 'O bool',
        balance_update_failed: 'O bool',
        net_fallback: 'O bool',
        reconstructed: 'O bool',
    },
    expense_record_changed: {
        action: 'R enum',
        surface: 'R enum',
        outcome: 'R enum',
        record_source: 'R enum',
        direction: 'R enum',
        fields: 'O enum_list 7',
        amount_change: 'O enum',
        record_age: 'O enum',
        journey_id: 'O local_id',
        error_code: 'O enum',
    },
    offline_record_resolved: {
        origin: 'R enum',
        record_kind: 'R enum',
        resolution: 'R enum',
        res_n: 'R int 1-20',
        attempts: 'R int 0-50',
        queue_age: 'R enum',
        trigger: 'R enum',
        park_reason: 'O enum',
        error_code: 'O enum',
        qk: 'O local_id',
        journey_id: 'O local_id',
        input_method: 'O enum',
    },
    offline_queue_discarded: {
        reason: 'R enum',
        pending_band: 'R enum',
        parked_band: 'R enum',
        read_ok: 'R bool',
        oldest_pending_age: 'O enum',
    },
    balance_checkin_failed: {
        source: 'R enum',
        error_code: 'R enum',
    },
    identity_reset: {
        cause: 'R enum',
    },
    account_deletion_result: {
        outcome: 'R enum',
        error_code: 'O enum',
        error_status: 'O int 100-599',
    },
    analytics_delivery_issue: {
        http_drops_band: 'R enum',
        overflow_band: 'R enum',
        shed_band: 'R enum',
        network_errors_band: 'R enum',
        policy_failures_band: 'R enum',
        queue_band: 'R enum',
    },
    feedback_prompt_shown: {
        journey: 'R enum',
        question: 'R enum',
        question_v: 'R int 1-9',
        placement: 'R enum',
        prompt_id: 'R local_id',
        journey_id: 'O local_id',
    },
    feedback_prompt_answered: {
        journey: 'R enum',
        question: 'R enum',
        question_v: 'R int 1-9',
        placement: 'R enum',
        prompt_id: 'R local_id',
        answer: 'R enum',
        journey_id: 'O local_id',
    },
    feedback_prompt_dismissed: {
        journey: 'R enum',
        question: 'R enum',
        question_v: 'R int 1-9',
        placement: 'R enum',
        prompt_id: 'R local_id',
        how: 'R enum',
    },
    // "How did you hear about Stash?" at the account step or on the first-use card (self-reported).
    acquisition_source_answered: { source: 'R enum', placement: 'O enum' },
    // Purchase funnel (lib/purchaseFunnel.ts, 2 Nov 2026): no price, currency or receipt.
    goal_plan_proposal: { outcome: 'R enum' },
    goal_reminder_toggled: { on: 'R bool', is_new_plan: 'R bool' },
    goal_reminder_opened: { outcome: 'R enum', is_shared: 'R bool' },
    goal_saving_not_recorded: { status: 'R enum', cause: 'R enum' },
    paywall_plan_selected: { surface: 'R enum', trigger: 'O code 48', offering: 'O code 48', arm: 'O code 48', plan: 'O enum', product_id: 'O code 100', has_trial: 'O bool', paid_intro: 'O bool' },
    purchase_started: { surface: 'R enum', trigger: 'O code 48', offering: 'O code 48', arm: 'O code 48', plan: 'O enum', product_id: 'O code 100', has_trial: 'O bool', paid_intro: 'O bool' },
    purchase_cancelled: { surface: 'R enum', trigger: 'O code 48', offering: 'O code 48', arm: 'O code 48', plan: 'O enum', product_id: 'O code 100', has_trial: 'O bool', paid_intro: 'O bool' },
    purchase_failed: { surface: 'R enum', trigger: 'O code 48', offering: 'O code 48', arm: 'O code 48', plan: 'O enum', product_id: 'O code 100', has_trial: 'O bool', paid_intro: 'O bool', error_code: 'R enum' },
    purchase_pending: { surface: 'R enum', trigger: 'O code 48', offering: 'O code 48', arm: 'O code 48', plan: 'O enum', product_id: 'O code 100', has_trial: 'O bool', paid_intro: 'O bool' },
    purchase_succeeded: { surface: 'R enum', trigger: 'O code 48', offering: 'O code 48', arm: 'O code 48', plan: 'O enum', product_id: 'O code 100', has_trial: 'O bool', paid_intro: 'O bool', pro_active: 'R bool', is_trial: 'O bool', environment: 'O enum' },
    restore_started: { surface: 'R enum' },
    stash_opened: { stage: 'R enum', battery: 'R enum', points: 'R int 0-1000000', first: 'O bool' },
    stash_points_earned: { reason: 'R enum', points: 'R int 0-10000' },
    stash_item_bought: { kind: 'R enum', item_id: 'R code 24', cost_points: 'R int 0-100000', stage: 'R enum' },
    stash_shared: { has_invite_item: 'R bool' },
    stash_pro_item_tapped: { kind: 'R enum', item_id: 'R code 24' },
    stash_tab_opened: { tab: 'R enum' },
    stash_tapped: { part: 'R enum' },
    stash_scene_error: { reason: 'R code 40' },
    stash_battery_state: { battery: 'R enum', days: 'R int 0-7' },
    stash_shut_down: { reboots: 'R int 0-1000' },
    stash_rebooted: { points_lost: 'R int 0-1000000', reboots: 'R int 1-1000' },
    stash_gym: { stage: 'R enum', workout: 'R enum', meals_out: 'R int 0-200' },
    stash_bot_nudge_shown: { nudge: 'R enum', reaction: 'R enum' },
    stash_bot_nudge_tapped: { nudge: 'R enum', reaction: 'R enum' },
    // Seven-day access pilot (docs/implementation/stash-experience/EXPERIMENT.md).
    access_offer_viewed: { source: 'O code 40', arm: 'R enum', offer_status: 'R enum', terms_kind: 'R enum', arm_mismatch: 'O bool' },
    access_start_result: { result: 'R enum', reason: 'O code 40', arm: 'R enum' },
    access_gate_shown: { kind: 'R enum', phase: 'R enum', door: 'R enum', trigger: 'O code 40' },
    access_subscribe_result: { result: 'R enum', arm: 'R enum', terms_kind: 'O enum', phase: 'O enum', error_code: 'O enum' },
    access_recap_viewed: { phase: 'R enum', coverage: 'R enum', lines: 'O int 0-10' },
    access_reminder_schedule: { outcome: 'R enum', phase: 'R enum' },
    access_export_result: { outcome: 'R enum', phase: 'R enum' },
    // The free weekly allowance of manual expenses after the free Pro ends (DECISIONS D26).
    access_allowance_used: { remaining: 'R int 0-20' },
    access_allowance_exhausted: { via: 'R enum', trigger: 'O code 40' },
    first_value_reached: { path: 'R enum', phase: 'R enum', minutes_since_access_start: 'O int 0-20160' },
    meaningful_return: { action: 'R enum', phase: 'R enum', days_since_start: 'O int 0-400' },
    finding_event: { finding_kind: 'O code 40', state: 'R enum', action_kind: 'O code 40' },
    // Catch-up engagement (docs/metrics/catch-up/EVENTS.md): enums, bands and client uuids only.
    catchup_shown: { catchup_id: 'R local_id', surface: 'R enum', first_use: 'R bool', cadence: 'R enum', net: 'R enum', has_draft: 'O bool' },
    catchup_method_selected: { catchup_id: 'R local_id', catchup_method: 'R enum', first_use: 'R bool', surface: 'O enum', switched: 'O bool' },
    catchup_completed: { catchup_id: 'R local_id', operation_id: 'R local_id', kind: 'R enum', catchup_method: 'R enum', persistence: 'R enum', first_completion: 'R bool', cadence: 'R enum', net: 'R enum', items_saved_band: 'O enum', log_delay: 'O enum', elapsed_ms: 'O int 0-1800000', journey_id: 'O local_id' },
    catchup_synced: { operation_id: 'R local_id', kind: 'R enum', catchup_id: 'O local_id', queue_age: 'O enum' },
    catchup_undone: { operation_id: 'R local_id', kind: 'R enum', persistence: 'R enum', catchup_id: 'O local_id' },
    catchup_summary_viewed: { after_completion: 'R bool', catchup_id: 'O local_id', first_completion: 'O bool' },
    catchup_reminder_scheduled: { cadence: 'R enum', outcome: 'R enum', source: 'R enum', previous_cadence: 'O enum', first_offer: 'O bool' },
    catchup_reminder_response: { cadence: 'R enum', response: 'R enum' },
    // Budget product search: status, duration and counts only; never the product, cap, balance or chat text.
    shopping_search_result: { status: 'R enum', elapsed_ms: 'R int 0-1800000', offers: 'R int 0-4', unconfirmed: 'R int 0-2', retry: 'O bool' },
};

/** The enums §A.2/§A.3 spell out inline for one event (literal design values). */
const EXPECTED_INLINE_ENUMS: Record<string, readonly string[]> = {
    'expense_journey_started.prefill_kind': ['none', 'whisper', 'plan_checkin', 'other'],
    'expense_journey_started.host': ['route', 'dashboard_modal'],
    'expense_journey_started.scan_access': ['pro', 'free_left', 'locked', 'unknown'],
    'expense_journey_started.prev_input_method': [
        'typed',
        'receipt_scan',
        'screenshot_scan',
        'voice_dictation',
        'siri_text',
        'atlas_proposal',
        'atlas_affordability',
        'statement_import',
        'none',
    ],
    'expense_capture_result.input_method': ['receipt_scan', 'screenshot_scan', 'voice_dictation', 'siri_text'],
    'expense_save_result.cancel_point': ['reconcile'],
    'expense_record_changed.action': ['edit', 'delete'],
    'expense_record_changed.surface': ['activity_sheet', 'toast_undo', 'voice_undo', 'atlas_card', 'unknown'],
    'expense_record_changed.outcome': ['saved', 'failed'],
    'expense_record_changed.record_source': ['manual', 'statement_scan', 'statement_import', 'other', 'unknown'],
    'expense_record_changed.direction': ['expense', 'income', 'transfer', 'unknown'],
    'expense_record_changed.fields': ['amount', 'name', 'category', 'date', 'budget_exclusion', 'direction', 'account'],
    'expense_record_changed.amount_change': ['same', 'down_small', 'down_large', 'up_small', 'up_large', 'decimal_slip'],
    'access_allowance_exhausted.via': ['gate', 'server'],
    'stash_bot_nudge_shown.nudge': ['log_today', 'hungry', 'bill_tomorrow', 'over_budget', 'goal_close', 'streak', 'late_night', 'hello'],
    'stash_bot_nudge_shown.reaction': ['peekIn', 'wave', 'point', 'celebrate', 'worried', 'sleepy', 'nudge'],
    'stash_bot_nudge_tapped.nudge': ['log_today', 'hungry', 'bill_tomorrow', 'over_budget', 'goal_close', 'streak', 'late_night', 'hello'],
    'stash_bot_nudge_tapped.reaction': ['peekIn', 'wave', 'point', 'celebrate', 'worried', 'sleepy', 'nudge'],
    'offline_record_resolved.origin': [
        'qe_offline',
        'qe_net_fallback',
        'qe_write_ahead',
        'scanner_offline',
        'scanner_retry',
        'scanner_rejected',
        'pot_transfer_audit',
        'legacy_unknown',
    ],
    'offline_record_resolved.record_kind': ['expense', 'income', 'transfer'],
    'offline_record_resolved.resolution': ['synced', 'already_on_server', 'parked', 'removed_by_user'],
    'offline_record_resolved.trigger': [
        'netinfo',
        'banner_retry',
        'needs_attention_retry',
        'bank_account_screen',
        'balance_checkin',
        'scanner_post_save',
        'user',
        'unknown',
    ],
    'offline_record_resolved.park_reason': ['rejected_permanent', 'max_attempts'],
    'offline_queue_discarded.reason': ['sign_out', 'account_delete', 'user_cleared_dead_letter'],
    'balance_checkin_failed.source': ['plan_card', 'reminder', 'link', 'home_balance', 'accounts', 'scan'],
    'identity_reset.cause': ['user_sign_out', 'account_deleted', 'account_switch', 'server_or_expired'],
    'account_deletion_result.outcome': ['deleted', 'failed', 'unconfirmed_timeout'],
    'feedback_prompt_shown.journey': ['expense_log', 'account'],
    'feedback_prompt_shown.question': ['intent', 'discovery'],
    'feedback_prompt_shown.placement': ['post_expense_save'],
    'feedback_prompt_dismissed.how': ['not_now', 'ignored_timeout', 'navigated_away', 'backgrounded', 'undo'],
    'acquisition_source_answered.source': [
        'tiktok', 'instagram', 'youtube', 'reddit', 'x', 'friend', 'creator_code', 'app_store', 'ai_assistant', 'other', 'prefer_not_to_say',
    ],
    'acquisition_source_answered.placement': ['account_step', 'first_use'],
    'purchase_started.surface': ['paywall', 'access'],
    'purchase_started.plan': ['monthly', 'annual', 'student_monthly', 'student_annual', 'lifetime'],
    'purchase_succeeded.environment': ['sandbox', 'production'],
    'restore_started.surface': ['paywall', 'customer_center', 'upgrade', 'access'],
    'stash_points_earned.reason': ['welcome', 'daily_log', 'goal_deposit', 'week_under_budget', 'pro_daily', 'daily_goal', 'weekly_goal'],
    'stash_tab_opened.tab': ['today', 'wear', 'colour', 'face', 'light', 'earn', 'gym', 'about', 'play'],
    'stash_tapped.part': ['head', 'body', 'arm', 'antenna', 'slot', 'item', 'plant', 'leg'],
    'stash_gym.workout': ['weights', 'bench', 'pilates', 'treadmill', 'star_jumps'],
};

function describeProp(p: PropSpec): string {
    const head = `${p.req ? 'R' : 'O'} ${p.t}`;
    if (p.t === 'int') return `${head} ${p.min}-${p.max}`;
    if (p.t === 'enum_list') return `${head} ${p.maxItems}`;
    if (p.t === 'code') return `${head} ${p.maxLen}`;
    return head;
}

describe('(a) catalogue integrity', () => {
    it('is schema 2 with exactly the events of final_design.md §A.2/§A.3/§A.3b plus the access pilot and catch-up events', () => {
        expect(ANALYTICS_SCHEMA).toBe(2);
        expect(NAMES).toEqual([
            'expense_journey_started',
            'expense_capture_result',
            'expense_save_result',
            'expense_journey_ended',
            'expense_record_changed',
            'offline_record_resolved',
            'offline_queue_discarded',
            'balance_checkin_failed',
            'identity_reset',
            'account_deletion_result',
            'analytics_delivery_issue',
            'feedback_prompt_shown',
            'feedback_prompt_answered',
            'feedback_prompt_dismissed',
            'acquisition_source_answered',
            'goal_plan_proposal',
            'goal_reminder_toggled',
            'goal_reminder_opened',
            'goal_saving_not_recorded',
            'paywall_plan_selected',
            'purchase_started',
            'purchase_cancelled',
            'purchase_failed',
            'purchase_pending',
            'purchase_succeeded',
            'restore_started',
            'stash_opened',
            'stash_points_earned',
            'stash_item_bought',
            'stash_shared',
            'stash_pro_item_tapped',
            'stash_tab_opened',
            'stash_tapped',
            'stash_scene_error',
            'stash_battery_state',
            'stash_shut_down',
            'stash_rebooted',
            'stash_gym',
            'stash_bot_nudge_shown',
            'stash_bot_nudge_tapped',
            'access_offer_viewed',
            'access_start_result',
            'access_gate_shown',
            'access_subscribe_result',
            'access_recap_viewed',
            'access_reminder_schedule',
            'access_export_result',
            'access_allowance_used',
            'access_allowance_exhausted',
            'first_value_reached',
            'meaningful_return',
            'finding_event',
            'catchup_shown',
            'catchup_method_selected',
            'catchup_completed',
            'catchup_synced',
            'catchup_undone',
            'catchup_summary_viewed',
            'catchup_reminder_scheduled',
            'catchup_reminder_response',
            'shopping_search_result',
        ]);
        expect(new Set(NAMES).size).toBe(NAMES.length);
    });

    it('every prop name, R/O flag, type and range matches the design (golden map)', () => {
        expect(Object.keys(EXPECTED_PROPS)).toEqual(NAMES);
        for (const name of NAMES) {
            const actual = Object.fromEntries(Object.entries(SPECS[name].props).map(([k, p]) => [k, describeProp(p)]));
            expect({ name, props: actual }).toEqual({ name, props: EXPECTED_PROPS[name] });
        }
    });

    it('event-local enums carry exactly the values the design spells out', () => {
        for (const [where, values] of Object.entries(EXPECTED_INLINE_ENUMS)) {
            const [event, prop] = where.split('.');
            const p = SPECS[event].props[prop];
            expect({ where, values: p.t === 'enum' || p.t === 'enum_list' ? [...p.values] : p.t }).toEqual({
                where,
                values: [...values],
            });
        }
        // Shared domains: every expense journey event uses the one SURFACES list;
        // the three feedback events share journey/question/placement.
        for (const event of ['expense_journey_started', 'expense_capture_result', 'expense_save_result', 'expense_journey_ended']) {
            expect(SPECS[event].props.surface).toMatchObject({ values: SURFACES });
        }
        for (const event of ['feedback_prompt_answered', 'feedback_prompt_dismissed']) {
            for (const prop of ['journey', 'question', 'placement']) {
                expect(SPECS[event].props[prop]).toEqual(SPECS.feedback_prompt_shown.props[prop]);
            }
        }
        expect(SPECS.feedback_prompt_dismissed.props.how).toMatchObject({ values: DISMISS_HOW });
        expect(SPECS.expense_capture_result.props.source_date_delay).toMatchObject({ values: LOG_DELAYS });
        expect(SPECS.offline_record_resolved.props.queue_age).toMatchObject({ values: QUEUE_AGES });
        expect(SPECS.offline_queue_discarded.props.oldest_pending_age).toMatchObject({ values: QUEUE_AGES });
        expect(SPECS.expense_record_changed.props.record_age).toMatchObject({ values: LOG_DELAYS });
        expect(SPECS.analytics_delivery_issue.props.queue_band).toMatchObject({ values: COUNT_BANDS });
    });

    it('every canonical spec names >=1 question and a decision, and has valid prop specs', () => {
        const qids = Object.keys(QUESTIONS);
        for (const name of NAMES) {
            const spec = SPECS[name];
            expect({ name, status: spec.status, since: spec.since }).toEqual({ name, status: 'canonical', since: 2 });
            expect(['observed', 'exposure', 'self_reported', 'system']).toContain(spec.evidence);
            expect(spec.questions.length).toBeGreaterThan(0);
            for (const q of spec.questions) expect(qids).toContain(q);
            expect(spec.decision.trim()).not.toBe('');
            expect(spec.fires_on.trim()).not.toBe('');
            expect(Object.keys(spec.props).length).toBeGreaterThan(0);
            expect(Object.values(spec.props).some((p) => p.req === true)).toBe(true);

            for (const [prop, p] of Object.entries(spec.props)) {
                const where = `${name}.${prop}`;
                expect({ where, ok: /^[a-z][a-z0-9_]*$/.test(prop) }).toEqual({ where, ok: true });
                if (p.req !== undefined) expect({ where, req: p.req }).toEqual({ where, req: true });
                switch (p.t) {
                    case 'enum':
                    case 'enum_list':
                        expect(p.values.length).toBeGreaterThan(0);
                        expect({ where, unique: new Set(p.values).size === p.values.length }).toEqual({
                            where,
                            unique: true,
                        });
                        expect(p.values.every((v) => typeof v === 'string' && v.length > 0)).toBe(true);
                        if (p.t === 'enum_list') {
                            expect(Number.isInteger(p.maxItems) && p.maxItems >= 1).toBe(true);
                            expect(p.maxItems).toBeLessThanOrEqual(p.values.length);
                        }
                        break;
                    case 'int':
                        expect(Number.isInteger(p.min) && Number.isInteger(p.max) && p.min <= p.max).toBe(true);
                        break;
                    case 'code':
                        expect(p.re).toBeInstanceOf(RegExp);
                        expect(p.re.flags).not.toContain('g');
                        expect(p.maxLen).toBeGreaterThan(0);
                        break;
                    case 'bool':
                    case 'local_id':
                        break;
                    default:
                        throw new Error(`invalid PropSpec at ${where}`);
                }
            }
        }
    });

    it('no canonical prop is a reserved name or a deleted synonym', () => {
        const bad: string[] = [];
        for (const name of NAMES) {
            for (const prop of Object.keys(SPECS[name].props)) {
                if (isReservedPropName(prop) || FORBIDDEN_CANONICAL_PROP_NAMES.includes(prop)) {
                    bad.push(`${name}.${prop}`);
                }
            }
        }
        expect(bad).toEqual([]);
    });

    it('local_id is only used on *_id props or qk', () => {
        const bad: string[] = [];
        for (const name of NAMES) {
            for (const [prop, p] of Object.entries(SPECS[name].props)) {
                if (p.t === 'local_id' && !(prop.endsWith('_id') || prop === 'qk')) bad.push(`${name}.${prop}`);
            }
        }
        expect(bad).toEqual([]);
    });

    it('every error_code prop uses the closed vocabulary and every error_status is 100-599', () => {
        for (const name of NAMES) {
            const { error_code: code, error_status: status } = SPECS[name].props;
            if (code) expect(code).toMatchObject({ t: 'enum', values: ERROR_CODES });
            if (status) expect(status).toEqual({ t: 'int', min: 100, max: 599 });
        }
    });

    it('every canonical event is mapped in lib/analyticsFeatures.json', () => {
        const events = registry.events as Record<string, string>;
        const unmapped = NAMES.filter((name) => !events[name]);
        expect(unmapped).toEqual([]);
        expect(events.expense_journey_ended).toBe('transactions');
        expect(events.identity_reset).toBe('auth');
        expect(events.analytics_delivery_issue).toBe('profile');
        expect(events.feedback_prompt_answered).toBe('surveys');
    });

    it('the sanitiser is a no-op on valid canonical props (full and required-only)', () => {
        for (const name of NAMES) {
            for (const props of [fullSample(name), requiredSample(name)]) {
                const validated = validateCanonical(name, props);
                expect({ name, edits: validated.edits }).toEqual({ name, edits: 0 });
                const sanitized = sanitizeProps(name, validated.props);
                expect({ name, edits: sanitized.edits }).toEqual({ name, edits: 0 });
                expect(sanitized.props).toEqual(props);
            }
        }
        expect(getPolicyViolations()).toEqual([]);
    });

    it('value domains match §A.1 and the policy helpers', () => {
        expect(QUEUE_ORIGINS).toHaveLength(8);
        expect(QUEUE_ORIGINS).toContain('legacy_unknown');
        expect([...new Set([...INTENT_ANSWERS, ...DISCOVERY_ANSWERS])].sort()).toEqual([...FEEDBACK_ANSWERS].sort());
        for (const n of [-1, 0, 1, 2, 5, 6, 20, 21, 999]) expect(COUNT_BANDS).toContain(countBand(n));
        for (const key of ['2026-10-10', '2020-01-01', '2099-01-01', 'bad']) {
            expect(LOG_DELAYS).toContain(logDelayBucket(key, new Date('2026-10-10T12:00:00Z')));
        }
        for (const ms of [-1, 0, 60_000, 3_600_000, 86_400_000, 1e12]) expect(QUEUE_AGES).toContain(queueAgeBucket(ms));
        expect(new Set(ERROR_CODES).size).toBe(ERROR_CODES.length);
        expect(ERROR_CODES.indexOf('unknown')).toBeLessThan(ERROR_CODES.indexOf('image_unreadable'));
    });

    it('LEGACY_EVENTS is frozen, sorted, unique and disjoint from the canonical names', () => {
        expect(Object.isFrozen(LEGACY_EVENTS)).toBe(true);
        expect([...LEGACY_EVENTS]).toEqual([...LEGACY_EVENTS].sort());
        expect(new Set(LEGACY_EVENTS).size).toBe(LEGACY_EVENTS.length);
        expect(LEGACY_EVENTS.filter((e) => isCanonicalEvent(e))).toEqual([]);
        expect(LEGACY_EVENTS).toContain('transaction_logged');
        expect(LEGACY_EVENTS).toContain('atlas_persona_coachmark_shown');
    });

    it('every schema-2 change lists its property names in machine-readable form', () => {
        for (const row of [...LEGACY_CHANGED, ...CHANGELOG]) {
            const where = `${row.kind} ${row.event}`;
            expect({ where, arrays: Array.isArray(row.added_props) && Array.isArray(row.removed_props) }).toEqual({
                where,
                arrays: true,
            });
            for (const prop of [...row.added_props, ...row.removed_props]) {
                expect({ where, prop, ok: /^[A-Za-z][A-Za-z0-9_]*$/.test(prop) }).toEqual({ where, prop, ok: true });
            }
            expect(row.added_props.filter((p) => row.removed_props.includes(p))).toEqual([]);
            const has = { added: row.added_props.length > 0, removed: row.removed_props.length > 0 };
            if (row.kind === 'added' || row.kind === 'added_prop') expect({ where, ...has }).toEqual({ where, added: true, removed: false });
            if (row.kind === 'removed_prop') expect({ where, ...has }).toEqual({ where, added: false, removed: true });
            if (row.kind === 'removed_prop+added_prop') expect({ where, ...has }).toEqual({ where, added: true, removed: true });
            if (row.kind === 'code_path_fix' || row.kind === 'privacy_fix' || row.kind === 'not_posthog') {
                expect({ where, ...has }).toEqual({ where, added: false, removed: false });
            }
        }
        const find = (event: string, kind?: string) =>
            [...LEGACY_CHANGED, ...CHANGELOG].find((r) => r.event === event && (kind === undefined || r.kind === kind));
        expect(find('transaction_logged', 'added_prop')?.added_props).toEqual([
            'direction',
            'journey_id',
            'currency_iso',
            'persistence',
        ]);
        expect(find('balance_checkin_saved')?.added_props).toEqual(['difference_band', 'currency_iso', 'queue_flushed_first']);
        expect(find('goal_reserve_notice')).toMatchObject({
            removed_props: ['reserved_per_day', 'required_per_day'],
            added_props: ['reserved_per_day_band', 'required_per_day_band', 'currency_iso'],
        });
        expect(find('paywall_viewed')).toMatchObject({ removed_props: ['route'], added_props: ['route_pattern'] });
        expect(find('subscription_started')?.added_props).toEqual(['source', 'is_trial', 'period_type', 'store', 'environment']);
        expect(find('scan_subscription_added')?.removed_props).toEqual(['merchant_hash']);
    });

    it('every property a legacy event gains survives the sanitiser (no false privacy edit)', () => {
        const legacyRows = [...LEGACY_CHANGED, ...CHANGELOG].filter(
            (r) => r.kind !== 'added' && r.kind !== 'not_posthog' && !r.event.startsWith('$'),
        );
        for (const row of legacyRows) {
            for (const prop of row.added_props) {
                expect({ where: `${row.event}.${prop}`, reserved: isReservedPropName(prop) }).toEqual({
                    where: `${row.event}.${prop}`,
                    reserved: false,
                });
                for (const value of ['x', true]) {
                    const out = sanitizeProps(row.event, { [prop]: value });
                    expect({ where: `${row.event}.${prop}`, edits: out.edits }).toEqual({ where: `${row.event}.${prop}`, edits: 0 });
                }
            }
        }
        expect(getPolicyViolations()).toEqual([]);
    });

    it('changelog, legacy_changed, server events and the property dictionary are well-formed', () => {
        for (const row of [...LEGACY_CHANGED, ...CHANGELOG]) {
            expect(row.schema).toBe(2);
            expect(row.event).not.toBe('');
            expect(row.detail).not.toBe('');
        }
        expect(LEGACY_CHANGED.map((r) => r.event)).toEqual([
            'transaction_logged',
            'log_sheet_opened',
            'expense_receipt_scanned',
            'transaction_log_undone',
            'voice_expense_logged',
            'statement_backfill_accepted',
            'balance_checkin_saved',
            // vNext onboarding (25 Oct 2026): closed-enum properties on the funnel events.
            'onboarding_started',
            'onboarding_step_viewed',
            'onboarding_step_completed',
            'onboarding_completed',
            'onboarding_reveal_viewed',
        ]);
        const added = CHANGELOG.filter((r) => r.kind === 'added').map((r) => r.event);
        expect(added).toEqual(NAMES);
        for (const row of CHANGELOG.filter((r) => r.kind === 'added')) {
            expect(row.added_props).toEqual(Object.keys(SPECS[row.event].props));
        }
        for (const s of SERVER_EVENTS) expect(['revenuecat_webhook', 'atlas_checkin']).toContain(s.source);
        const dictNames = PROPERTY_DICTIONARY.map((d) => d.name);
        expect(new Set(dictNames).size).toBe(dictNames.length);
        for (const required of ['journey_id', 'entry_point', 'error_code', 'currency_iso', 'log_delay', 'net', 'source']) {
            expect(dictNames).toContain(required);
        }
        // The vNext onboarding's closed-enum properties are catalogued (never an amount).
        for (const required of ['flow_variant', 'flow_version', 'result', 'bills_state', 'has_reserve', 'time_to_plan_seconds']) {
            expect(dictNames).toContain(required);
        }
    });
});

// ─── (b) source scan ─────────────────────────────────────────────────────────

const SCAN_DIRS = ['lib', 'app', 'components', 'hooks'];
// Same as __tests__/analyticsFeatures.test.ts, plus the canonical `emit('…'`
// (a free function; `.emit(` on an event emitter is not an analytics call).
const EVENT_CALL = /(?:\btrack|(?<![\w.])emit|posthog\.capture)\(\s*(['"])([a-z0-9_]+)\1/g;

function sourceFiles(): string[] {
    const out: string[] = [];
    const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (entry.name === 'node_modules' || entry.name === '__tests__') continue;
                walk(full);
            } else if (/\.(ts|tsx)$/.test(entry.name) && !/\.(test|spec)\./.test(entry.name)) {
                out.push(full);
            }
        }
    };
    for (const d of SCAN_DIRS) walk(path.join(ROOT, d));
    return out;
}

describe('(b) every event name in source is catalogued', () => {
    it('is canonical or a frozen legacy name', () => {
        const legacy = new Set(LEGACY_EVENTS);
        const offenders: string[] = [];
        for (const file of sourceFiles()) {
            const src = fs.readFileSync(file, 'utf8');
            for (const m of src.matchAll(EVENT_CALL)) {
                const name = m[2];
                if (isCanonicalEvent(name) || legacy.has(name)) continue;
                const line = src.slice(0, m.index ?? 0).split('\n').length;
                offenders.push(
                    `${name} at ${path.relative(ROOT, file)}:${line} — add it to CANONICAL_EVENTS in lib/analyticsCatalogue.ts`,
                );
            }
        }
        expect(offenders).toEqual([]);
    });

    it('the scan pattern sees track, emit and posthog.capture but not emitter.emit', () => {
        const names = (src: string) => [...src.matchAll(EVENT_CALL)].map((m) => m[2]);
        expect(names("track('a', {}); emit(\"b\", {}); posthog.capture('c'); bus.emit('d'); DeviceEventEmitter.emit('e')")).toEqual([
            'a',
            'b',
            'c',
        ]);
    });
});

// ─── (c) validateCanonical ───────────────────────────────────────────────────

function validStarted(): Record<string, unknown> {
    return {
        journey_id: randomUUID(),
        surface: 'quick_expense',
        entry_point: 'home_fab',
        start_kind: 'user_open',
        net: 'online',
        legacy_entry: 'home',
        prefill_kind: 'none',
    };
}

function validEnded(): Record<string, unknown> {
    return {
        journey_id: randomUUID(),
        surface: 'scanner',
        surfaces_path: 'quick_expense>scanner',
        entry_point: 'home_fab',
        start_kind: 'user_open',
        outcome: 'saved',
        persistence: 'server_confirmed',
        last_stage: 'done',
        attempt_count: 1,
        save_try_count: 1,
        error_count: 0,
        active_ms: 41_000,
        background_count: 0,
        net: 'online',
        corrected_fields: ['amount', 'category'],
    };
}

function violationRules(): string[] {
    return getPolicyViolations().map((v) => `${v.event}.${v.key}:${v.rule}`);
}

/**
 * The tests below trigger canonical_* violations on purpose. The jest gate
 * (setupFilesAfterEnv afterEach, final_design.md §B.5) fails any test that leaves
 * one in the sink and runs before this file's own hooks, so each test clears the
 * sink itself once its assertions are done.
 */
function clearing<A extends unknown[]>(fn: (...args: A) => void): (...args: A) => void {
    return (...args: A) => {
        try {
            fn(...args);
        } finally {
            resetPolicyViolations();
        }
    };
}

describe('(c) validateCanonical', () => {
    it('a valid expense_journey_started passes untouched with 0 edits', clearing(() => {
        const props = validStarted();
        expect(validateCanonical('expense_journey_started', props)).toEqual({ props, edits: 0 });
        expect(getPolicyViolations()).toEqual([]);
    }));

    it('a non-canonical name passes through untouched', clearing(() => {
        const props = { anything: 'goes', n: 1.5 };
        expect(validateCanonical('pot_created', props)).toEqual({ props, edits: 0 });
        expect(validateCanonical('pot_created', undefined)).toEqual({ props: {}, edits: 0 });
        expect(getPolicyViolations()).toEqual([]);
    }));

    it('drops an unknown key (canonical_unknown_key)', clearing(() => {
        const out = validateCanonical('expense_journey_started', { ...validStarted(), merchant: 'Tesco' });
        expect(out.props).not.toHaveProperty('merchant');
        expect(out.edits).toBe(1);
        expect(violationRules()).toEqual(['expense_journey_started.merchant:canonical_unknown_key']);
    }));

    it('drops a bad enum value (canonical_bad_value)', clearing(() => {
        const out = validateCanonical('expense_journey_started', { ...validStarted(), surface: 'log_sheet' });
        expect(out.props).not.toHaveProperty('surface');
        expect(out.edits).toBe(1);
        expect(violationRules()).toEqual(['expense_journey_started.surface:canonical_bad_value']);
    }));

    it('drops a non-integer and an out-of-range int', clearing(() => {
        const out = validateCanonical('expense_journey_ended', { ...validEnded(), active_ms: 12.5, attempt_count: 21 });
        expect(out.props).not.toHaveProperty('active_ms');
        expect(out.props).not.toHaveProperty('attempt_count');
        expect(out.edits).toBe(2);
        expect(violationRules().sort()).toEqual([
            'expense_journey_ended.active_ms:canonical_bad_value',
            'expense_journey_ended.attempt_count:canonical_bad_value',
        ]);
    }));

    it('drops a non-uuid local_id (a DB id or an external id)', clearing(() => {
        const out = validateCanonical('offline_record_resolved', {
            origin: 'qe_offline',
            record_kind: 'expense',
            resolution: 'synced',
            res_n: 1,
            attempts: 0,
            queue_age: 'lt_1m',
            trigger: 'netinfo',
            qk: '12345',
        });
        expect(out.props).not.toHaveProperty('qk');
        expect(out.edits).toBe(1);
        expect(violationRules()).toEqual(['offline_record_resolved.qk:canonical_bad_value']);
    }));

    it.each([['quick_expense>scanner>voice>scanner>voice'], ['Quick Expense'], ['quick_expense>'], [`a${'b'.repeat(100)}`]])(
        'drops a bad surfaces_path %p',
        clearing((surfacesPath: unknown) => {
            const out = validateCanonical('expense_journey_ended', { ...validEnded(), surfaces_path: surfacesPath });
            expect(out.props).not.toHaveProperty('surfaces_path');
            expect(violationRules()).toEqual(['expense_journey_ended.surfaces_path:canonical_bad_value']);
        }),
    );

    it('drops an enum_list with a bad item or a non-array; dedupes silently', clearing(() => {
        const bad = validateCanonical('expense_journey_ended', { ...validEnded(), corrected_fields: ['amount', 'merchant'] });
        expect(bad.props).not.toHaveProperty('corrected_fields');
        expect(bad.edits).toBe(1);
        expect(violationRules()).toEqual(['expense_journey_ended.corrected_fields:canonical_bad_value']);

        resetPolicyViolations();
        const tooMany = validateCanonical('expense_journey_ended', {
            ...validEnded(),
            corrected_fields: ['amount', 'name', 'category', 'date', 'direction', 'amount'],
        });
        expect(tooMany.props.corrected_fields).toEqual(['amount', 'name', 'category', 'date', 'direction']);
        expect(tooMany.edits).toBe(0);

        const notArray = validateCanonical('expense_journey_ended', { ...validEnded(), corrected_fields: 'amount' });
        expect(notArray.props).not.toHaveProperty('corrected_fields');
        expect(notArray.edits).toBe(1);

        const fields = validateCanonical('expense_record_changed', {
            action: 'edit',
            surface: 'activity_sheet',
            outcome: 'saved',
            record_source: 'manual',
            direction: 'expense',
            fields: ['amount', 'amount'],
        });
        expect(fields).toEqual({
            props: {
                action: 'edit',
                surface: 'activity_sheet',
                outcome: 'saved',
                record_source: 'manual',
                direction: 'expense',
                fields: ['amount'],
            },
            edits: 0,
        });
    }));

    it('drops a non-boolean bool', clearing(() => {
        const out = validateCanonical('offline_queue_discarded', {
            reason: 'sign_out',
            pending_band: '1',
            parked_band: '0',
            read_ok: 'yes',
        });
        expect(out.props).not.toHaveProperty('read_ok');
        expect(out.edits).toBe(1);
        expect(violationRules()).toEqual(['offline_queue_discarded.read_ok:canonical_bad_value']);
    }));

    it('records a missing required key (canonical_missing_required)', clearing(() => {
        const { entry_point: _drop, ...props } = validStarted();
        const out = validateCanonical('expense_journey_started', props);
        expect(out.props).toEqual(props);
        expect(out.edits).toBe(1);
        expect(violationRules()).toEqual(['expense_journey_started.entry_point:canonical_missing_required']);
    }));

    it('undefined and null values are skipped silently (a null required key is then missing)', clearing(() => {
        const props = validStarted();
        const out = validateCanonical('expense_journey_started', {
            ...props,
            host: undefined,
            scan_access: null,
            not_in_spec: undefined,
        });
        expect(out).toEqual({ props, edits: 0 });
        expect(Object.keys(out.props)).toEqual(Object.keys(props));
        expect(getPolicyViolations()).toEqual([]);

        const missing = validateCanonical('identity_reset', { cause: null });
        expect(missing).toEqual({ props: {}, edits: 1 });
        expect(violationRules()).toEqual(['identity_reset.cause:canonical_missing_required']);
    }));

    it('never throws: hostile props fail closed (canonical_validator_error)', clearing(() => {
        const hostile = new Proxy(
            {},
            {
                ownKeys() {
                    throw new Error('boom');
                },
            },
        ) as Record<string, unknown>;
        expect(() => validateCanonical('identity_reset', hostile)).not.toThrow();
        expect(validateCanonical('identity_reset', hostile)).toEqual({ props: {}, edits: 1 });
        expect(violationRules()).toContain('identity_reset.:canonical_validator_error');
    }));

    it('feedback answers accept either question’s codes', clearing(() => {
        const base = {
            journey: 'account',
            question: 'discovery',
            question_v: 1,
            placement: 'post_expense_save',
            prompt_id: randomUUID(),
        };
        expect(validateCanonical('feedback_prompt_answered', { ...base, answer: 'tiktok' }).edits).toBe(0);
        expect(validateCanonical('feedback_prompt_answered', { ...base, answer: 'just_bought' }).edits).toBe(0);
        expect(validateCanonical('feedback_prompt_answered', { ...base, answer: 'ease_5' }).edits).toBe(1);
        expect(validateCanonical('feedback_prompt_dismissed', { ...base, how: 'not_now' }).edits).toBe(0);
        expect(validateCanonical('feedback_prompt_dismissed', { ...base, how: 'not_now', journey_id: randomUUID() }).edits).toBe(1);
    }));
});

// ─── (d) generated JSON ──────────────────────────────────────────────────────

describe('(d) docs/analytics/catalogue.json', () => {
    const expected = `${JSON.stringify(buildCatalogueJson(), null, 2)}\n`;

    it('is plain JSON with RegExps as source + flags and the documented top-level keys', () => {
        const json = JSON.parse(expected) as Record<string, unknown>;
        expect(Object.keys(json)).toEqual([
            'app_properties',
            'canonical_events',
            'changelog',
            'legacy_changed',
            'legacy_events',
            'legacy_exemptions',
            'occurrence_properties',
            'property_dictionary',
            'questions',
            'reserved_prop_names',
            'schema',
            'server_events',
        ]);
        const ended = (json.canonical_events as Record<string, { props: Record<string, unknown> }>).expense_journey_ended;
        expect(ended.props.surfaces_path).toEqual({ flags: '', maxLen: 100, re: '^[a-z_]+(>[a-z_]+){0,3}$', req: true, t: 'code' });
        expect(json.reserved_prop_names).toContain('$*');
        expect(json.schema).toBe(2);
    });

    it('matches the committed file', () => {
        if (process.env.UPDATE_CATALOGUE_JSON === '1') {
            fs.mkdirSync(path.dirname(CATALOGUE_JSON), { recursive: true });
            fs.writeFileSync(CATALOGUE_JSON, expected);
        }
        expect(fs.existsSync(CATALOGUE_JSON)).toBe(true);
        expect(fs.readFileSync(CATALOGUE_JSON, 'utf8')).toBe(expected);
    });
});

// The catalogue keeps its own copy of the Quick Expense entry vocabulary (it may
// not import lib/analytics). These two assignments fail `tsc` if either side gains
// or loses a value without the other, so `legacy_entry` never rejects a real entry.
type _LogSheetEntry = import('../lib/analytics').LogSheetEntry;
type _CatalogueLogSheetEntry = (typeof import('../lib/analyticsCatalogue').LOG_SHEET_ENTRIES)[number];
const _catalogueWithinType: _LogSheetEntry[] = [] as _CatalogueLogSheetEntry[];
const _typeWithinCatalogue: _CatalogueLogSheetEntry[] = [] as _LogSheetEntry[];
void _catalogueWithinType;
void _typeWithinCatalogue;

/**
 * Catch-up analytics: typed helpers for the catch-up journey
 * (docs/metrics/catch-up/EVENTS.md; logging brief section 8).
 *
 * One catch-up = one deliberate "bring my spending up to date" task. It EXTENDS
 * the expense journey instead of competing with it: the save itself stays
 * `expense_journey_*` / `expense_save_result`, and `catchUpMethodSelected` notes
 * the catch-up id so the next expense journey is stamped `catchup_id` and the
 * two join (lib/expenseJourney.ts `noteExpenseCatchUp`).
 *
 * Rules every export keeps (the lib/expenseJourney.ts pattern):
 * - Synchronous for the caller and never throws, including when the analytics
 *   client itself throws; nothing here is awaited on a user path, and no
 *   analytics failure can block or alter a save.
 * - Closed enums, counts, bands and client uuids only. Each helper builds its
 *   property bag key by key, so an amount, merchant, date, bank detail or free
 *   text passed by a careless caller (or a cast) is never read, let alone sent.
 * - An invalid REQUIRED value drops the event (and records a policy violation,
 *   which the jest gate reads); an invalid optional value is just omitted.
 * - Retries count once: `catchup_completed`, `catchup_synced` and
 *   `catchup_undone` are deduplicated by `operation_id` for the life of the JS
 *   runtime; `catchup_shown` by `catchup_id`; `catchup_method_selected` by
 *   (`catchup_id`, method). The dedupe is in-memory, so the queries also count
 *   distinct `operation_id`: call `catchUpCompleted` once, when the completion
 *   is first recorded locally, and `catchUpSynced` when a queued one is later
 *   confirmed, never on a replay.
 * - lib/analytics (posthog-react-native) and expo-crypto are required lazily, at
 *   the call, so pure modules and suites can import this file without the
 *   native modules (the lib/expenseJourney.ts pattern).
 */

import { getNetworkState, registerBeforeResetHook } from './analyticsBus';
import {
    CATCHUP_CADENCES,
    CATCHUP_KINDS,
    CATCHUP_METHODS,
    CATCHUP_REMINDER_OUTCOMES,
    CATCHUP_REMINDER_RESPONSES,
    CATCHUP_REMINDER_SOURCES,
    CATCHUP_SURFACES,
    COUNT_BANDS,
    LOG_DELAYS,
    RECORD_PERSISTENCE,
    type CatchUpCadence,
    type CatchUpKind,
    type CatchUpMethod,
    type CatchUpReminderOutcome,
    type CatchUpReminderResponse,
    type CatchUpReminderSource,
    type CatchUpSurface,
} from './analyticsCatalogue';
import { countBand, isUuid, queueAgeBucket, recordPolicyViolation, type LogDelay } from './analyticsPolicy';
import { newLocalId, noteExpenseCatchUp } from './expenseJourney';

export type {
    CatchUpCadence,
    CatchUpKind,
    CatchUpMethod,
    CatchUpReminderOutcome,
    CatchUpReminderResponse,
    CatchUpReminderSource,
    CatchUpSurface,
};

/** Where a completion is durable: `server_confirmed` = confirmed by the server, `local_queued` = offline queue. */
export type CatchUpPersistence = (typeof RECORD_PERSISTENCE)[number];

// ─── Internals ───────────────────────────────────────────────────────────────

const MAX_MS = 1_800_000;
const DEDUPE_CAP = 300;
const SHOWN_CAP = 50;

/** Insertion-ordered key set, oldest key evicted first. */
const seen = new Set<string>();
/** catchup_id -> wall-clock ms of its `catchup_shown`, for `elapsed_ms`. */
const shownAt = new Map<string, number>();

function firstTime(key: string): boolean {
    if (seen.has(key)) return false;
    seen.add(key);
    while (seen.size > DEDUPE_CAP) {
        const oldest = seen.values().next().value;
        if (oldest === undefined) break;
        seen.delete(oldest);
    }
    return true;
}

function inList<T extends string>(list: readonly T[], v: unknown): v is T {
    return typeof v === 'string' && (list as readonly string[]).includes(v);
}

type Props = Record<string, unknown>;

/** Drop undefined entries. */
function compact(props: Props): Props {
    const out: Props = {};
    for (const key of Object.keys(props)) if (props[key] !== undefined) out[key] = props[key];
    return out;
}

/** Send one canonical event through lib/analytics `track()` (it validates against the catalogue). Never throws. */
function send(event: string, props: Props): void {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { track } = require('./analytics') as { track: (e: string, p?: Props) => void };
        track(event, props);
    } catch {
        // analytics never reaches the caller
    }
}

function bad(event: string, key: string): void {
    recordPolicyViolation({ event, key, rule: 'catchup_bad_value' });
}

/** `v` when it is a valid client uuid, else a recorded violation and undefined. */
function requireId(event: string, key: string, v: unknown): string | undefined {
    if (isUuid(v)) return v;
    bad(event, key);
    return undefined;
}

const FACT_PREFIX = 'catchup:';

/**
 * The bare uuid of an operation id. Accepts the durable fact's own `catchup:<uuid>` (lib/catchUp/ids.ts) or a bare
 * uuid and always sends the bare one: the sanitiser redacts any other string with a long digit run, which would turn
 * a prefixed id into "[redacted]" and break the dedupe. Join to the table on `'catchup:' || operation_id`.
 */
function requireOperationId(event: string, v: unknown): string | undefined {
    if (typeof v === 'string') {
        const bare = v.startsWith(FACT_PREFIX) ? v.slice(FACT_PREFIX.length) : v;
        if (isUuid(bare)) return bare.toLowerCase();
    }
    bad(event, 'operation_id');
    return undefined;
}

function optionalId(v: unknown): string | undefined {
    return isUuid(v) ? v : undefined;
}

function requireEnum<T extends string>(event: string, key: string, list: readonly T[], v: unknown): T | undefined {
    if (inList(list, v)) return v;
    bad(event, key);
    return undefined;
}

function requireBool(event: string, key: string, v: unknown): boolean | undefined {
    if (typeof v === 'boolean') return v;
    bad(event, key);
    return undefined;
}

function optionalEnum<T extends string>(list: readonly T[], v: unknown): T | undefined {
    return inList(list, v) ? v : undefined;
}

function optionalBool(v: unknown): boolean | undefined {
    return typeof v === 'boolean' ? v : undefined;
}

function clampMs(v: unknown): number | undefined {
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) return undefined;
    return Math.min(MAX_MS, Math.round(v));
}

/** Run one helper body: nothing it does (including a throw) reaches the caller. */
function guarded(fn: () => void): void {
    try {
        fn();
    } catch {
        // never reaches the product path
    }
}

// ─── Ids ─────────────────────────────────────────────────────────────────────

/** A new catch-up id (client uuid), or undefined when expo-crypto is unavailable; every helper no-ops without one. */
export function newCatchUpId(): string | undefined {
    return newLocalId();
}

/**
 * A new operation id for one catch-up check-in write, in the durable fact's own format (`catchup:<uuid>`).
 * Prefer the id lib/catchUp mints (mintCatchUpOperationId) so the fact and these events share it exactly;
 * the helpers send only its uuid part.
 */
export function newCatchUpOperationId(): string | undefined {
    const id = newLocalId();
    return id ? `catchup:${id}` : undefined;
}

// ─── Funnel events ───────────────────────────────────────────────────────────

export interface CatchUpShownInput {
    catchUpId: string;
    surface: CatchUpSurface;
    /** No completed catch-up existed before this offer. */
    firstUse: boolean;
    cadence: CatchUpCadence;
    hasDraft?: boolean;
}

/** The person can see the catch-up offer. Once per catch-up id. */
export function catchUpShown(p: CatchUpShownInput): void {
    guarded(() => {
        const event = 'catchup_shown';
        const catchupId = requireId(event, 'catchup_id', p.catchUpId);
        const surface = requireEnum(event, 'surface', CATCHUP_SURFACES, p.surface);
        const firstUse = requireBool(event, 'first_use', p.firstUse);
        const cadence = requireEnum(event, 'cadence', CATCHUP_CADENCES, p.cadence);
        if (!catchupId || !surface || firstUse === undefined || !cadence) return;
        if (!firstTime(`${event}:${catchupId}`)) return;
        shownAt.set(catchupId, Date.now());
        while (shownAt.size > SHOWN_CAP) {
            const oldest = shownAt.keys().next().value;
            if (oldest === undefined) break;
            shownAt.delete(oldest);
        }
        send(event, compact({
            catchup_id: catchupId,
            surface,
            first_use: firstUse,
            cadence,
            net: getNetworkState(),
            has_draft: optionalBool(p.hasDraft),
        }));
    });
}

export interface CatchUpMethodSelectedInput {
    catchUpId: string;
    method: CatchUpMethod;
    firstUse: boolean;
    surface?: CatchUpSurface;
    /** A different method than one already chosen in this catch-up. */
    switched?: boolean;
}

/**
 * The person chose a way to catch up. For scan / manual / import it also notes
 * the catch-up id for the next expense journey (≤15 s), so that journey's
 * events carry `catchup_id`; no_spend and up_to_date launch no expense journey.
 */
export function catchUpMethodSelected(p: CatchUpMethodSelectedInput): void {
    guarded(() => {
        const event = 'catchup_method_selected';
        const catchupId = requireId(event, 'catchup_id', p.catchUpId);
        const method = requireEnum(event, 'catchup_method', CATCHUP_METHODS, p.method);
        const firstUse = requireBool(event, 'first_use', p.firstUse);
        if (!catchupId || !method || firstUse === undefined) return;
        if (method === 'scan' || method === 'manual' || method === 'import') noteExpenseCatchUp(catchupId);
        if (!firstTime(`${event}:${catchupId}:${method}`)) return;
        send(event, compact({
            catchup_id: catchupId,
            catchup_method: method,
            first_use: firstUse,
            surface: optionalEnum(CATCHUP_SURFACES, p.surface),
            switched: p.switched === true ? true : undefined,
        }));
    });
}

export interface CatchUpCompletedInput {
    catchUpId: string;
    /** Stable id of this check-in write: the durable fact's `operation_id` (`catchup:<uuid>`) or its bare uuid; the dedupe key. */
    operationId: string;
    kind: CatchUpKind;
    method: CatchUpMethod;
    persistence: CatchUpPersistence;
    /** The account's first deliberate catch-up (caller's view; the queries recompute it). */
    firstCompletion: boolean;
    cadence: CatchUpCadence;
    /** How many expenses the completion saved; sent as a band, never the number. */
    itemsSaved?: number;
    /** Already bucketed (logDelayBucket); never pass a date. */
    logDelay?: LogDelay;
    /** Offer-to-completion ms; measured from `catchUpShown` when omitted. */
    elapsedMs?: number;
    /** The expense journey that did the saving (JourneyHandle.id), when there was one. */
    journeyId?: string;
}

/** A deliberate catch-up completed and is durably recorded. Once per operation id. */
export function catchUpCompleted(p: CatchUpCompletedInput): void {
    guarded(() => {
        const event = 'catchup_completed';
        const catchupId = requireId(event, 'catchup_id', p.catchUpId);
        const operationId = requireOperationId(event, p.operationId);
        const kind = requireEnum(event, 'kind', CATCHUP_KINDS, p.kind);
        const method = requireEnum(event, 'catchup_method', CATCHUP_METHODS, p.method);
        const persistence = requireEnum(event, 'persistence', RECORD_PERSISTENCE, p.persistence);
        const first = requireBool(event, 'first_completion', p.firstCompletion);
        const cadence = requireEnum(event, 'cadence', CATCHUP_CADENCES, p.cadence);
        if (!catchupId || !operationId || !kind || !method || !persistence || first === undefined || !cadence) return;
        if (!firstTime(`${event}:${operationId}`)) return;
        const started = shownAt.get(catchupId);
        const elapsed = clampMs(p.elapsedMs) ?? (started !== undefined ? clampMs(Date.now() - started) : undefined);
        send(event, compact({
            catchup_id: catchupId,
            operation_id: operationId,
            kind,
            catchup_method: method,
            persistence,
            first_completion: first,
            cadence,
            net: getNetworkState(),
            items_saved_band: typeof p.itemsSaved === 'number' ? optionalEnum(COUNT_BANDS, countBand(p.itemsSaved)) : undefined,
            log_delay: optionalEnum(LOG_DELAYS, p.logDelay),
            elapsed_ms: elapsed,
            journey_id: optionalId(p.journeyId),
        }));
    });
}

export interface CatchUpSyncedInput {
    operationId: string;
    kind: CatchUpKind;
    catchUpId?: string;
    /** How long the completion sat in the offline queue (ms); sent as a bucket. */
    queuedForMs?: number;
}

/** A locally queued completion was confirmed by the server. Once per operation id. */
export function catchUpSynced(p: CatchUpSyncedInput): void {
    guarded(() => {
        const event = 'catchup_synced';
        const operationId = requireOperationId(event, p.operationId);
        const kind = requireEnum(event, 'kind', CATCHUP_KINDS, p.kind);
        if (!operationId || !kind) return;
        if (!firstTime(`${event}:${operationId}`)) return;
        send(event, compact({
            operation_id: operationId,
            kind,
            catchup_id: optionalId(p.catchUpId),
            queue_age: typeof p.queuedForMs === 'number' ? queueAgeBucket(p.queuedForMs) : undefined,
        }));
    });
}

export interface CatchUpUndoneInput {
    operationId: string;
    kind: CatchUpKind;
    /** Where the completion was durable when it was undone. */
    persistence: CatchUpPersistence;
    catchUpId?: string;
}

/** The person undid a completed catch-up. Once per operation id. */
export function catchUpUndone(p: CatchUpUndoneInput): void {
    guarded(() => {
        const event = 'catchup_undone';
        const operationId = requireOperationId(event, p.operationId);
        const kind = requireEnum(event, 'kind', CATCHUP_KINDS, p.kind);
        const persistence = requireEnum(event, 'persistence', RECORD_PERSISTENCE, p.persistence);
        if (!operationId || !kind || !persistence) return;
        if (!firstTime(`${event}:${operationId}`)) return;
        send(event, compact({
            operation_id: operationId,
            kind,
            persistence,
            catchup_id: optionalId(p.catchUpId),
        }));
    });
}

export interface CatchUpSummaryViewedInput {
    /** The summary opened straight after a completion (true) or on a later visit (false). */
    afterCompletion: boolean;
    catchUpId?: string;
    firstCompletion?: boolean;
}

/** The money summary became visible. A view alone is not understanding. */
export function catchUpSummaryViewed(p: CatchUpSummaryViewedInput): void {
    guarded(() => {
        const event = 'catchup_summary_viewed';
        const after = requireBool(event, 'after_completion', p.afterCompletion);
        if (after === undefined) return;
        const catchupId = optionalId(p.catchUpId);
        // A completion's own summary view counts once; later visits are separate observations.
        if (after && catchupId && !firstTime(`${event}:${catchupId}`)) return;
        send(event, compact({
            after_completion: after,
            catchup_id: catchupId,
            first_completion: optionalBool(p.firstCompletion),
        }));
    });
}

// ─── Reminder events ─────────────────────────────────────────────────────────

export interface CatchUpReminderScheduledInput {
    cadence: CatchUpCadence;
    outcome: CatchUpReminderOutcome;
    source: CatchUpReminderSource;
    previousCadence?: CatchUpCadence;
    /** The first time the reminder choice was offered. */
    firstOffer?: boolean;
}

/** A catch-up reminder schedule changed or was evaluated (local scheduling, not delivery). */
export function catchUpReminderScheduled(p: CatchUpReminderScheduledInput): void {
    guarded(() => {
        const event = 'catchup_reminder_scheduled';
        const cadence = requireEnum(event, 'cadence', CATCHUP_CADENCES, p.cadence);
        const outcome = requireEnum(event, 'outcome', CATCHUP_REMINDER_OUTCOMES, p.outcome);
        const source = requireEnum(event, 'source', CATCHUP_REMINDER_SOURCES, p.source);
        if (!cadence || !outcome || !source) return;
        send(event, compact({
            cadence,
            outcome,
            source,
            previous_cadence: optionalEnum(CATCHUP_CADENCES, p.previousCadence),
            first_offer: optionalBool(p.firstOffer),
        }));
    });
}

export interface CatchUpReminderResponseInput {
    cadence: CatchUpCadence;
    response: CatchUpReminderResponse;
}

/** The person responded to a catch-up reminder, or it arrived with the app open. */
export function catchUpReminderResponse(p: CatchUpReminderResponseInput): void {
    guarded(() => {
        const event = 'catchup_reminder_response';
        const cadence = requireEnum(event, 'cadence', CATCHUP_CADENCES, p.cadence);
        const response = requireEnum(event, 'response', CATCHUP_REMINDER_RESPONSES, p.response);
        if (!cadence || !response) return;
        send(event, { cadence, response });
    });
}

// ─── Lifecycle ───────────────────────────────────────────────────────────────

/** Forget every dedupe key and timer (sign-out, and tests). */
function forgetAll(): void {
    seen.clear();
    shownAt.clear();
}

/** Tests only. */
export function __resetCatchUpAnalyticsForTests(): void {
    forgetAll();
}

// Before every identity reset: nothing of the outgoing account may stay in memory.
try {
    registerBeforeResetHook(forgetAll);
} catch {
    // best-effort
}

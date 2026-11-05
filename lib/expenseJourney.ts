/**
 * Expense journey tracker (analytics schema 2, final_design.md §A.2 and §D.2).
 *
 * One journey = one user task "record this spending", from the first visible
 * expense surface to one terminal outcome. It survives hand-offs between Quick
 * Expense, the scanner and voice (`handoffExpenseJourney` + the next
 * `beginExpenseJourney` for that surface CONTINUE it). Inside a journey an
 * attempt is one input method (`beginAttempt`) and a save try is one commit
 * (`beginSave`). The events:
 *   expense_journey_started   once, when the user can SEE the surface
 *   expense_capture_result    an assisted attempt finished (receipt, screenshot, voice, Siri text)
 *   expense_save_result       a save try resolved NON-durably, or any concurrent try
 *   expense_journey_ended     exactly once per journey: the task row
 *
 * A catch-up (lib/catchUpAnalytics.ts) joins a journey by `catchup_id`, an optional prop on the started, save-result
 * and ended events; a journey with no catch-up carries no such key.
 *
 * Rules every export keeps:
 * - Synchronous for the caller and never throws (each body is a try/catch);
 *   persistence is fire-and-forget; nothing here is awaited on a user path.
 * - Never stores or sends an amount, a name, a merchant or a date: only the
 *   enums, bands, ints and the local uuid of §A.1.
 * - lib/analytics (posthog-react-native) and expo-crypto are required lazily,
 *   at the call, not at import: they load native modules at module-load time
 *   and the pure modules that import this tracker are tested without them (the
 *   lib/dashboardLayout.ts pattern). If either is missing, the tracker hands out
 *   a no-op journey and sends nothing.
 *
 * The open journeys are mirrored to AsyncStorage (`analytics:expense_journeys_v1`)
 * so a journey the process never finished is still ended at the next launch,
 * reconstructed, with the SDK timestamp of its last activity
 * (`recoverInterruptedExpenseJourneys`). Before every `posthog.reset()` the open
 * journeys end with `exit_via:'sign_out'` under the identity they started with.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, type AppStateStatus } from 'react-native';
import type { LogSheetEntry } from './analytics';
import { countBand, errorCode, isUuid, type ErrorCode, type LogDelay } from './analyticsPolicy';
import { getNetworkState, registerBeforeResetHook } from './analyticsBus';
import type {
    BlockReason,
    CancelPoint,
    CaptureOutcome,
    CategoryChoice,
    CorrectedField,
    EntryPoint,
    ExitVia,
    ExpenseSurface,
    InputMethod,
    JourneyOutcome,
    JourneyPersistence,
    PrefillKind,
    SaveOutcome,
    Stage,
    StartKind,
    SwitchedTo,
} from './analyticsCatalogue';

// ─── Public types (CONTRACT-E1, final_design.md §H.3) ────────────────────────

export interface CaptureResultInput {
    outcome: 'rows' | 'empty' | 'unparseable' | 'cancelled' | 'blocked' | 'error';
    errorCode?: ErrorCode;
    errorStatus?: number;
    cancelPoint?: CancelPoint;
    imageSource?: 'library' | 'camera' | 'none' | 'unknown';
    imageCount?: number;
    resultCount?: number;
    duplicateCount?: number;
    lowConfCount?: number;
    droppedInvalid?: number;
    responseShape?: 'empty_text' | 'unparseable' | 'no_list' | 'list' | 'unknown';
    foreignCurrency?: boolean;
    sourceDateDelay?: LogDelay;
    extractMs?: number;
    afterJourneyEnd?: boolean;
}

export interface SaveResultInput {
    outcome: 'server_confirmed' | 'local_queued' | 'mixed' | 'partial' | 'duplicates_only' | 'failed' | 'blocked' | 'cancelled' | 'unconfirmed';
    blockReason?: BlockReason;
    errorCode?: ErrorCode;
    errorStatus?: number;
    cancelPoint?: 'reconcile';
    items?: { saved?: number; queued?: number; notSaved?: number; duplicate?: number };
    balanceUpdateFailed?: boolean;
    netFallback?: boolean;
    logDelayNewest?: LogDelay;
    logDelayOldest?: LogDelay;
    formMs?: number;
    correctedFields?: CorrectedField[];
    rowsExcluded?: number;
    duplicatesIncluded?: number;
    categoryChoice?: 'user' | 'auto' | 'prefill';
    named?: boolean;
    prefillKind?: 'none' | 'receipt' | 'recent_chip' | 'whisper' | 'plan_checkin' | 'other';
    directionMix?: 'expense' | 'income' | 'mixed';
}

export interface SaveTry {
    readonly n: number;
    readonly concurrent: boolean;
    /** First call wins; a no-op once the journey has ended. */
    result(p: SaveResultInput): void;
}

export interface AttemptHandle {
    readonly index: number;
    readonly method: InputMethod;
    /** Emits expense_capture_result (assisted methods only, once per attempt). */
    captureResult(p: CaptureResultInput): void;
    /** `concurrent` = another save try of this journey has not resolved yet. */
    beginSave(): SaveTry;
}

export interface JourneyHandle {
    /** The journey_id ('' for the no-op journey handed out when no uuid is available). */
    readonly id: string;
    readonly surface: ExpenseSurface;
    /** Emits expense_journey_started once; a no-op if continued or already started. */
    start(): void;
    /** Written to the store at once for saving_local / saving_server. */
    stage(s: Stage): void;
    suspended(): void;
    dirty(p: { hadAmount: boolean; hadName: boolean }): void;
    beginAttempt(method: InputMethod, o?: { isFallback?: boolean; fallbackFrom?: InputMethod }): AttemptHandle;
    currentAttempt(): AttemptHandle | null;
    /** Idempotent: only the first effective call ends the journey. */
    end(o?: { outcome?: JourneyOutcome; exitVia?: ExitVia; switchedTo?: SwitchedTo }): void;
    isEnded(): boolean;
}

export interface BeginExpenseJourneyOptions {
    surface: ExpenseSurface;
    startKind: StartKind;
    userId: string | null;
    /** Omitted: the entry point noted by noteExpenseEntryPoint (≤15 s old), else 'unknown'. */
    entryPoint?: EntryPoint;
    legacyEntry?: LogSheetEntry;
    prefillKind?: 'none' | 'whisper' | 'plan_checkin' | 'other';
    host?: 'route' | 'dashboard_modal';
    scanAccess?: 'pro' | 'free_left' | 'locked' | 'unknown';
    /** Mint (or continue) now, but emit started only at handle.start(). */
    deferStart?: boolean;
    /**
     * The catch-up this journey belongs to (lib/catchUpAnalytics.ts). Omitted: the id noted by
     * noteExpenseCatchUp (≤15 s old). Stamped as `catchup_id` on this journey's events, so the
     * catch-up funnel joins the existing save funnel instead of duplicating it.
     */
    catchUpId?: string;
}

// ─── Constants ───────────────────────────────────────────────────────────────

const STORE_KEY = 'analytics:expense_journeys_v1';
const PERSIST_DEBOUNCE_MS = 500;
const HANDOFF_TTL_MS = 15_000;
const ENTRY_POINT_TTL_MS = 15_000;
const CATCHUP_TTL_MS = 15_000;
const PREV_LINK_MS = 30 * 60 * 1000;
const RECOVERY_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const RECOVERY_IDENTITY_TRIES = 3;
const RECOVERY_IDENTITY_WAIT_MS = 2_000;
const MAX_OPEN = 10;
const MAX_ATTEMPTS = 20;
const MAX_SAVE_TRIES = 50;
const MAX_MS = 1_800_000;
const MAX_PATH_HOPS = 4;

const CAPTURE_METHODS: ReadonlySet<InputMethod> = new Set(['receipt_scan', 'screenshot_scan', 'voice_dictation', 'siri_text']);
const DURABLE: ReadonlySet<SaveOutcome> = new Set(['server_confirmed', 'local_queued', 'mixed']);
/** Save outcomes that reached a write (blocked and cancelled never did). */
const WROTE: ReadonlySet<SaveOutcome> = new Set([
    'server_confirmed', 'local_queued', 'mixed', 'partial', 'duplicates_only', 'failed', 'unconfirmed',
]);
const SAVED_OUTCOMES: ReadonlySet<JourneyOutcome> = new Set(['saved', 'partially_saved', 'duplicates_only']);
/** expense_contract.md §2.2: `blocked` = nothing durable and last_stage is one of these. */
const GATE_STAGES: ReadonlySet<Stage> = new Set(['gate_pro', 'gate_offline', 'gate_permission', 'unavailable']);

// ─── State ───────────────────────────────────────────────────────────────────

interface AttemptState {
    index: number;
    method: InputMethod;
    is_fallback?: boolean;
    fallback_from?: InputMethod;
    captured: boolean;
}

interface TryState {
    n: number;
    attempt: number;
    method: InputMethod;
    began_at: number;
    resolved: boolean;
    outcome: SaveOutcome | null;
}

interface JourneyState {
    id: string;
    /** The local user id: never sent, only used to drop another account's journeys. */
    uid: string | null;
    runtime_id: string;
    surface: ExpenseSurface;
    surfaces_path: ExpenseSurface[];
    /** Bumped on every continuation: a handle from before it is stale. */
    seq: number;
    entry_point: EntryPoint;
    start_kind: StartKind;
    legacy_entry?: LogSheetEntry;
    start_prefill_kind?: 'none' | 'whisper' | 'plan_checkin' | 'other';
    host?: 'route' | 'dashboard_modal';
    scan_access?: 'pro' | 'free_left' | 'locked' | 'unknown';
    /** The catch-up that launched this journey (a client uuid), when there was one. */
    catchup_id?: string;
    started_emitted: boolean;
    started_at: number | null;
    last_activity_at: number;
    ended_at: number | null;
    stage: Stage;
    attempts: AttemptState[];
    attempt_count: number;
    tries: TryState[];
    try_count: number;
    saved: number;
    queued: number;
    not_saved: number;
    duplicate: number;
    server_durable: boolean;
    queue_durable: boolean;
    error_count: number;
    blocked_count: number;
    last_error_code: ErrorCode | null;
    methods_path: InputMethod[];
    final_input_method: InputMethod | null;
    corrected_fields: CorrectedField[];
    log_delay?: LogDelay;
    log_delay_oldest?: LogDelay;
    form_ms?: number;
    rows_excluded?: number;
    duplicates_included?: number;
    category_choice?: CategoryChoice;
    named?: boolean;
    prefill_kind?: PrefillKind;
    direction_mix?: 'expense' | 'income' | 'mixed';
    active_ms: number;
    last_fg_at: number | null;
    in_background: boolean;
    background_count: number;
    suspended_count: number;
    had_amount?: boolean;
    had_name?: boolean;
    balance_update_failed: boolean;
    net_fallback: boolean;
}

interface LastEnded {
    at: number;
    outcome: JourneyOutcome;
    had_error: boolean;
    input_method: InputMethod | 'none';
    uid: string | null;
}

/** One random id per JS runtime: a stored journey from another runtime was cut off. */
const RUNTIME_ID = makeRuntimeId();

const journeys = new Map<string, JourneyState>();
/** Journeys stored by an earlier runtime, kept in every write until recovery handles them. */
let foreignOpen: JourneyState[] = [];
let lastEnded: LastEnded | null = null;
let handoff: { journeyId: string; to: ExpenseSurface; at: number } | null = null;
let handoffTimer: ReturnType<typeof setTimeout> | null = null;
let notedEntryPoint: { ep: EntryPoint; at: number } | null = null;
let notedCatchUp: { id: string; at: number } | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let writeChain: Promise<void> = Promise.resolve();
let hydration: Promise<void> | null = null;
let recovery: Promise<void> | null = null;
let appStateSub: { remove: () => void } | null = null;
/** Bumped by every identity reset: async work begun under the outgoing account must not land after it. */
let resetEpoch = 0;

// ─── Lazy native helpers ─────────────────────────────────────────────────────

type TrackFn = (event: string, properties?: Record<string, unknown>, options?: { timestamp?: Date }) => void;

/** Send one event through lib/analytics `track()`. Never throws. */
function send(event: string, props: Record<string, unknown>, timestamp?: Date): void {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { track } = require('./analytics') as { track: TrackFn };
        if (timestamp) track(event, props, { timestamp });
        else track(event, props);
    } catch {
        // analytics never reaches the caller
    }
}

/** A client uuid (`journey_id`, `qk`) from expo-crypto, or undefined when none is available. */
export function newLocalId(): string | undefined {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { randomUUID } = require('expo-crypto') as { randomUUID: () => string };
        const id = randomUUID();
        return isUuid(id) ? id : undefined;
    } catch {
        return undefined;
    }
}

function makeRuntimeId(): string {
    return newLocalId() ?? `rt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function isForeground(): boolean {
    try {
        return AppState.currentState !== 'background';
    } catch {
        return true;
    }
}

// ─── Persistence ─────────────────────────────────────────────────────────────

function isStoredJourney(v: unknown): v is JourneyState {
    if (!v || typeof v !== 'object') return false;
    const j = v as Partial<JourneyState>;
    return typeof j.id === 'string' && typeof j.last_activity_at === 'number'
        && Array.isArray(j.surfaces_path) && Array.isArray(j.tries) && Array.isArray(j.attempts);
}

function isLastEnded(v: unknown): v is LastEnded {
    return !!v && typeof v === 'object' && typeof (v as LastEnded).at === 'number'
        && typeof (v as LastEnded).outcome === 'string';
}

/** Read the store once per runtime: earlier runtimes' journeys and the last ended one. */
function hydrate(): Promise<void> {
    if (!hydration) {
        const epoch = resetEpoch;
        hydration = (async () => {
            try {
                const raw = await AsyncStorage.getItem(STORE_KEY);
                // An identity reset meanwhile: what was stored belongs to the outgoing account.
                if (!raw || epoch !== resetEpoch) return;
                const parsed = JSON.parse(raw) as { open?: unknown; lastEnded?: unknown };
                const open = Array.isArray(parsed?.open) ? parsed.open.filter(isStoredJourney) : [];
                const mine = new Set(journeys.keys());
                foreignOpen = open
                    .filter((j) => j.runtime_id !== RUNTIME_ID && !mine.has(j.id))
                    .sort((a, b) => a.last_activity_at - b.last_activity_at)
                    .slice(-MAX_OPEN);
                if (isLastEnded(parsed?.lastEnded) && (!lastEnded || parsed.lastEnded.at > lastEnded.at)) {
                    lastEnded = parsed.lastEnded;
                }
            } catch {
                // An unreadable store is an empty one.
            }
        })();
    }
    return hydration;
}

/**
 * Write the store now (fire-and-forget). The snapshot is taken synchronously,
 * so a write requested before a capture holds the state of that moment; writes
 * are chained so they land in the order they were asked for, each after the
 * first read of the store (an earlier runtime's journeys are never clobbered).
 */
function persistNow(): void {
    try {
        if (persistTimer) {
            clearTimeout(persistTimer);
            persistTimer = null;
        }
        const mine = JSON.stringify([...journeys.values()]);
        const ended = lastEnded ? { ...lastEnded } : null;
        writeChain = writeChain
            .then(() => hydrate())
            .then(() => AsyncStorage.setItem(
                STORE_KEY,
                `{"v":1,"open":${JSON.stringify([...foreignOpen, ...(JSON.parse(mine) as JourneyState[])])},"lastEnded":${JSON.stringify(ended)}}`,
            ))
            .catch(() => {});
    } catch {
        // persistence is best-effort
    }
}

/** Ordinary updates: one write at most every 500 ms. */
function schedulePersist(): void {
    try {
        if (persistTimer) return;
        persistTimer = setTimeout(() => {
            persistTimer = null;
            persistNow();
        }, PERSIST_DEBOUNCE_MS);
    } catch {
        // best-effort
    }
}

function touch(j: JourneyState): void {
    j.last_activity_at = Date.now();
    if (journeys.has(j.id)) schedulePersist();
}

// ─── AppState: foreground time and background count ─────────────────────────

function onAppStateChange(next: AppStateStatus): void {
    try {
        const now = Date.now();
        if (next === 'background') {
            for (const j of journeys.values()) {
                if (j.ended_at !== null || !j.started_emitted) continue;
                if (j.last_fg_at !== null) {
                    j.active_ms += Math.max(0, now - j.last_fg_at);
                    j.last_fg_at = null;
                }
                if (!j.in_background) j.background_count = Math.min(100, j.background_count + 1);
                j.in_background = true;
            }
            if (journeys.size > 0) persistNow();
        } else if (next === 'active') {
            for (const j of journeys.values()) {
                if (j.ended_at !== null || !j.started_emitted) continue;
                j.in_background = false;
                if (j.last_fg_at === null) j.last_fg_at = now;
            }
        }
    } catch {
        // best-effort
    }
}

function ensureAppStateListener(): void {
    if (appStateSub) return;
    try {
        const sub = AppState.addEventListener('change', onAppStateChange) as unknown;
        appStateSub = sub && typeof (sub as { remove?: unknown }).remove === 'function'
            ? (sub as { remove: () => void })
            : { remove: () => {} };
    } catch {
        // No AppState: active_ms then counts wall time since start.
    }
}

// ─── Derivations ─────────────────────────────────────────────────────────────

function pushHop<T extends string>(path: T[], value: T): void {
    if (path[path.length - 1] === value) return;
    path.push(value);
    // At most 4 hops: keep where it began and the latest three.
    if (path.length > MAX_PATH_HOPS) path.splice(1, path.length - MAX_PATH_HOPS);
}

function inFlightTry(j: JourneyState): boolean {
    return j.tries.some((t) => !t.resolved);
}

/** final_design.md §A.2 "Journey outcome derivation", from the save tries. */
function deriveOutcome(j: JourneyState): JourneyOutcome {
    const lastTry = j.tries[j.tries.length - 1];
    // A save still in flight on the server when the journey is closed (process
    // end, sign-out) cannot be known either way.
    if (lastTry && !lastTry.resolved && j.stage === 'saving_server') return 'unconfirmed';
    const wrote = j.tries.filter((t) => t.resolved && t.outcome !== null && WROTE.has(t.outcome));
    if (wrote.length === 0) return GATE_STAGES.has(j.stage) ? 'blocked' : 'abandoned';
    const anyDurable = wrote.some((t) => DURABLE.has(t.outcome!) || t.outcome === 'partial');
    switch (wrote[wrote.length - 1].outcome) {
        case 'server_confirmed':
        case 'local_queued':
        case 'mixed':
            return 'saved';
        case 'partial':
            return 'partially_saved';
        case 'duplicates_only':
            return anyDurable ? 'saved' : 'duplicates_only';
        case 'unconfirmed':
            return 'unconfirmed';
        default:
            return anyDurable ? 'partially_saved' : 'failed';
    }
}

function derivePersistence(j: JourneyState): JourneyPersistence {
    if (j.server_durable && j.queue_durable) return 'mixed';
    if (j.server_durable) return 'server_confirmed';
    if (j.queue_durable) return 'local_queued';
    return 'none';
}

const clampInt = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)));
const msProp = (n: number | undefined) => (typeof n === 'number' && Number.isFinite(n) ? clampInt(n, 0, MAX_MS) : undefined);

/** Drop undefined values so the payload holds only what is known. */
function compact(props: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(props)) if (props[key] !== undefined) out[key] = props[key];
    return out;
}

function activeMs(j: JourneyState, until: number): number {
    const running = j.last_fg_at !== null ? Math.max(0, until - j.last_fg_at) : 0;
    return clampInt(j.active_ms + running, 0, MAX_MS);
}

function endedProps(
    j: JourneyState,
    outcome: JourneyOutcome,
    o: { exitVia?: ExitVia; switchedTo?: SwitchedTo },
    at: number,
    reconstructed: boolean,
): Record<string, unknown> {
    const saved = SAVED_OUTCOMES.has(outcome);
    const exitVia: ExitVia | undefined = reconstructed || !saved ? (o.exitVia ?? 'unknown') : undefined;
    const hadTries = j.try_count > 0;
    const itemCount = j.saved + j.queued;
    return compact({
        journey_id: j.id,
        catchup_id: j.catchup_id,
        surface: j.surface,
        surfaces_path: j.surfaces_path.join('>'),
        entry_point: j.entry_point,
        start_kind: j.start_kind,
        outcome,
        persistence: derivePersistence(j),
        last_stage: j.stage,
        attempt_count: clampInt(j.attempt_count, 0, MAX_ATTEMPTS),
        save_try_count: clampInt(j.try_count, 0, MAX_SAVE_TRIES),
        error_count: clampInt(j.error_count, 0, 50),
        active_ms: activeMs(j, at),
        background_count: clampInt(j.background_count, 0, 100),
        net: reconstructed ? 'unknown' : getNetworkState(),
        exit_via: exitVia,
        switched_to: exitVia === 'switched_task' ? o.switchedTo : undefined,
        error_code: (outcome === 'failed' || outcome === 'partially_saved' || outcome === 'unconfirmed')
            ? (j.last_error_code ?? undefined)
            : undefined,
        methods_path: j.methods_path.length > 0 ? j.methods_path.join('>') : undefined,
        final_input_method: j.final_input_method ?? undefined,
        blocked_count: j.blocked_count > 0 ? clampInt(j.blocked_count, 0, 50) : undefined,
        items_saved_band: hadTries ? countBand(j.saved) : undefined,
        items_not_saved_band: hadTries ? countBand(j.not_saved) : undefined,
        items_duplicate_band: hadTries ? countBand(j.duplicate) : undefined,
        items_queued: hadTries ? clampInt(j.queued, 0, 200) : undefined,
        log_delay: j.log_delay,
        log_delay_oldest: itemCount > 1 ? j.log_delay_oldest : undefined,
        form_ms: msProp(j.form_ms),
        corrected_fields: j.corrected_fields.length > 0 ? [...j.corrected_fields] : undefined,
        rows_excluded_band: j.rows_excluded !== undefined ? countBand(j.rows_excluded) : undefined,
        duplicates_included_band: j.duplicates_included !== undefined ? countBand(j.duplicates_included) : undefined,
        category_choice: j.category_choice,
        named: j.named,
        prefill_kind: j.prefill_kind,
        direction_mix: j.direction_mix,
        suspended_count: j.suspended_count > 0 ? clampInt(j.suspended_count, 0, 100) : undefined,
        had_amount: outcome === 'abandoned' ? j.had_amount : undefined,
        had_name: outcome === 'abandoned' ? j.had_name : undefined,
        balance_update_failed: j.balance_update_failed ? true : undefined,
        net_fallback: j.net_fallback ? true : undefined,
        reconstructed: reconstructed ? true : undefined,
    });
}

/** End `j` now: store first (with ended_at), then the event, then drop it from the open list. */
function finishJourney(j: JourneyState, o: { outcome?: JourneyOutcome; exitVia?: ExitVia; switchedTo?: SwitchedTo }): void {
    if (j.ended_at !== null) return;
    const now = Date.now();
    if (handoff?.journeyId === j.id) clearHandoff();
    if (!j.started_emitted) {
        // Never visible (a sheet the vault kept hidden): not a journey.
        j.ended_at = now;
        journeys.delete(j.id);
        schedulePersist();
        return;
    }
    const outcome = o.outcome ?? deriveOutcome(j);
    const props = endedProps(j, outcome, o, now, false);
    if (j.last_fg_at !== null) {
        j.active_ms += Math.max(0, now - j.last_fg_at);
        j.last_fg_at = null;
    }
    j.ended_at = now;
    lastEnded = {
        at: now,
        outcome,
        had_error: j.error_count > 0,
        input_method: j.final_input_method ?? 'none',
        uid: j.uid,
    };
    persistNow();
    send('expense_journey_ended', props);
    journeys.delete(j.id);
    persistNow();
}

function clearHandoff(): void {
    handoff = null;
    if (handoffTimer) {
        clearTimeout(handoffTimer);
        handoffTimer = null;
    }
}

function handoffPendingFor(j: JourneyState, now: number): boolean {
    return !!handoff && handoff.journeyId === j.id && now - handoff.at <= HANDOFF_TTL_MS;
}

// ─── Handles ─────────────────────────────────────────────────────────────────

const NOOP_TRY: SaveTry = { n: 1, concurrent: false, result: () => {} };

function noopAttempt(method: InputMethod): AttemptHandle {
    return { index: 1, method, captureResult: () => {}, beginSave: () => NOOP_TRY };
}

/** Handed out when no journey can be tracked (no uuid): every method is a no-op. */
function noopHandle(surface: ExpenseSurface): JourneyHandle {
    return {
        id: '',
        surface,
        start: () => {},
        stage: () => {},
        suspended: () => {},
        dirty: () => {},
        beginAttempt: (method) => noopAttempt(method),
        currentAttempt: () => null,
        end: () => {},
        isEnded: () => true,
    };
}

function makeSaveTry(j: JourneyState, t: TryState, concurrent: boolean): SaveTry {
    return {
        n: t.n,
        concurrent,
        result(p: SaveResultInput): void {
            try {
                if (t.resolved || j.ended_at !== null) return;
                t.resolved = true;
                const items = p.items ?? {};
                const count = (n: number | undefined) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
                // A save that threw after some items were already durable (a scan
                // batch or statement backfill part-way through) is a partial save,
                // not a failure: those rows are on the server or in the queue (§A.2).
                const outcome: SaveResultInput['outcome'] =
                    p.outcome === 'failed' && (count(items.saved) > 0 || count(items.queued) > 0) ? 'partial' : p.outcome;
                t.outcome = outcome;
                j.saved += count(items.saved);
                j.queued += count(items.queued);
                j.duplicate += count(items.duplicate);
                if (WROTE.has(outcome)) j.not_saved = count(items.notSaved);
                const durable = DURABLE.has(outcome);
                if (outcome === 'server_confirmed' || outcome === 'mixed' || (outcome === 'partial' && count(items.saved) > 0)) {
                    j.server_durable = true;
                }
                if (outcome === 'local_queued' || outcome === 'mixed' || (outcome === 'partial' && count(items.queued) > 0)) {
                    j.queue_durable = true;
                }
                if (p.balanceUpdateFailed) j.balance_update_failed = true;
                if (p.netFallback) j.net_fallback = true;
                if (durable || outcome === 'partial') {
                    // What was saved: the newest saved item's fields win.
                    if (p.logDelayNewest) j.log_delay = p.logDelayNewest;
                    if (p.logDelayOldest) j.log_delay_oldest = p.logDelayOldest;
                    const formMs = p.formMs ?? (t.method === 'typed' && j.started_at !== null ? t.began_at - j.started_at : undefined);
                    if (formMs !== undefined) j.form_ms = formMs;
                    for (const f of p.correctedFields ?? []) if (!j.corrected_fields.includes(f)) j.corrected_fields.push(f);
                    if (p.rowsExcluded !== undefined) j.rows_excluded = p.rowsExcluded;
                    if (p.duplicatesIncluded !== undefined) j.duplicates_included = p.duplicatesIncluded;
                    if (p.categoryChoice) j.category_choice = p.categoryChoice;
                    if (p.named !== undefined) j.named = p.named;
                    if (p.prefillKind) j.prefill_kind = p.prefillKind;
                    if (p.directionMix) j.direction_mix = p.directionMix;
                }
                if (outcome === 'failed' || outcome === 'partial' || outcome === 'unconfirmed') {
                    j.error_count = Math.min(50, j.error_count + 1);
                    if (p.errorCode) j.last_error_code = p.errorCode;
                }
                if (outcome === 'blocked') j.blocked_count = Math.min(50, j.blocked_count + 1);
                // Something landed (or was already there): the task is done.
                if (durable || outcome === 'partial' || outcome === 'duplicates_only') j.stage = 'done';
                touch(j);
                // Durable tries fold into the journey's end; only the rest (and
                // any concurrent try, to measure double saves) are their own event.
                if (durable && !concurrent) return;
                const withError = outcome === 'failed' || outcome === 'partial' || outcome === 'unconfirmed';
                send('expense_save_result', compact({
                    journey_id: j.id,
                    catchup_id: j.catchup_id,
                    attempt_index: t.attempt,
                    save_try: t.n,
                    surface: j.surface,
                    input_method: t.method,
                    outcome: outcome,
                    net: getNetworkState(),
                    block_reason: outcome === 'blocked' ? p.blockReason : undefined,
                    error_code: withError ? p.errorCode : undefined,
                    error_status: withError && p.errorCode ? statusProp(p.errorStatus) : undefined,
                    cancel_point: outcome === 'cancelled' ? p.cancelPoint : undefined,
                    items_saved_band: items.saved !== undefined ? countBand(items.saved) : undefined,
                    items_queued_band: items.queued !== undefined ? countBand(items.queued) : undefined,
                    items_not_saved_band: items.notSaved !== undefined ? countBand(items.notSaved) : undefined,
                    items_duplicate_band: items.duplicate !== undefined ? countBand(items.duplicate) : undefined,
                    balance_update_failed: p.balanceUpdateFailed ? true : undefined,
                    concurrent: concurrent ? true : undefined,
                }));
            } catch {
                // never reaches the save path
            }
        },
    };
}

function statusProp(status: number | undefined): number | undefined {
    return typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599 ? status : undefined;
}

function makeAttempt(j: JourneyState, a: AttemptState): AttemptHandle {
    return {
        index: a.index,
        method: a.method,
        captureResult(p: CaptureResultInput): void {
            try {
                if (!CAPTURE_METHODS.has(a.method) || a.captured) return;
                a.captured = true;
                const outcome: CaptureOutcome = p.outcome;
                if (outcome === 'error') {
                    j.error_count = Math.min(50, j.error_count + 1);
                    if (p.errorCode) j.last_error_code = p.errorCode;
                } else if (outcome === 'blocked') {
                    j.blocked_count = Math.min(50, j.blocked_count + 1);
                }
                touch(j);
                const coded = outcome === 'error' || outcome === 'blocked';
                send('expense_capture_result', compact({
                    journey_id: j.id,
                    attempt_index: a.index,
                    surface: j.surface,
                    input_method: a.method,
                    outcome,
                    net: getNetworkState(),
                    error_code: coded ? p.errorCode : undefined,
                    error_status: coded && p.errorCode ? statusProp(p.errorStatus) : undefined,
                    cancel_point: outcome === 'cancelled' ? p.cancelPoint : undefined,
                    image_source: p.imageSource,
                    image_count: typeof p.imageCount === 'number' && Number.isFinite(p.imageCount) ? clampInt(p.imageCount, 0, 6) : undefined,
                    result_count_band: p.resultCount !== undefined ? countBand(p.resultCount) : undefined,
                    duplicate_count_band: p.duplicateCount !== undefined ? countBand(p.duplicateCount) : undefined,
                    low_conf_count_band: p.lowConfCount !== undefined ? countBand(p.lowConfCount) : undefined,
                    dropped_invalid_band: p.droppedInvalid !== undefined ? countBand(p.droppedInvalid) : undefined,
                    response_shape: p.responseShape,
                    foreign_currency: typeof p.foreignCurrency === 'boolean' ? p.foreignCurrency : undefined,
                    source_date_delay: p.sourceDateDelay,
                    extract_ms: msProp(p.extractMs),
                    is_fallback: a.is_fallback ? true : undefined,
                    fallback_from: a.is_fallback ? a.fallback_from : undefined,
                    after_journey_end: p.afterJourneyEnd === true || j.ended_at !== null ? true : undefined,
                }));
            } catch {
                // never reaches the capture path
            }
        },
        beginSave(): SaveTry {
            try {
                const concurrent = inFlightTry(j);
                const t: TryState = {
                    n: Math.min(MAX_SAVE_TRIES, j.try_count + 1),
                    attempt: a.index,
                    method: a.method,
                    began_at: Date.now(),
                    resolved: j.ended_at !== null,
                    outcome: null,
                };
                if (j.ended_at !== null) return makeSaveTry(j, t, false);
                j.try_count = Math.min(MAX_SAVE_TRIES, j.try_count + 1);
                j.tries.push(t);
                if (j.tries.length > MAX_SAVE_TRIES) j.tries.shift();
                touch(j);
                return makeSaveTry(j, t, concurrent);
            } catch {
                return NOOP_TRY;
            }
        },
    };
}

function makeHandle(j: JourneyState, surface: ExpenseSurface, continued: boolean): JourneyHandle {
    const seq = j.seq;
    const attemptHandles = new Map<number, AttemptHandle>();
    const attemptHandle = (a: AttemptState) => {
        let h = attemptHandles.get(a.index);
        if (!h) {
            h = makeAttempt(j, a);
            attemptHandles.set(a.index, h);
        }
        return h;
    };
    return {
        id: j.id,
        surface,
        start(): void {
            try {
                if (continued || j.started_emitted || j.ended_at !== null) return;
                const now = Date.now();
                ensureAppStateListener();
                j.started_emitted = true;
                j.started_at = now;
                j.last_fg_at = isForeground() ? now : null;
                j.in_background = j.last_fg_at === null;
                const prev = lastEnded && lastEnded.uid !== null && lastEnded.uid === j.uid
                    && now - lastEnded.at >= 0 && now - lastEnded.at <= PREV_LINK_MS
                    ? lastEnded
                    : null;
                touch(j);
                send('expense_journey_started', compact({
                    journey_id: j.id,
                    catchup_id: j.catchup_id,
                    surface: j.surface,
                    entry_point: j.entry_point,
                    start_kind: j.start_kind,
                    net: getNetworkState(),
                    legacy_entry: j.legacy_entry,
                    prefill_kind: j.start_prefill_kind,
                    host: j.host,
                    scan_access: j.scan_access,
                    prev_journey_outcome: prev?.outcome,
                    prev_had_error: prev ? prev.had_error : undefined,
                    prev_input_method: prev?.input_method,
                }));
            } catch {
                // never reaches the surface
            }
        },
        stage(s: Stage): void {
            try {
                if (j.ended_at !== null) return;
                j.stage = s;
                j.last_activity_at = Date.now();
                if (s === 'saving_local' || s === 'saving_server') persistNow();
                else schedulePersist();
            } catch {
                // best-effort
            }
        },
        suspended(): void {
            try {
                if (j.ended_at !== null) return;
                j.suspended_count = Math.min(100, j.suspended_count + 1);
                touch(j);
            } catch {
                // best-effort
            }
        },
        dirty(p: { hadAmount: boolean; hadName: boolean }): void {
            try {
                if (j.ended_at !== null) return;
                j.had_amount = p.hadAmount === true;
                j.had_name = p.hadName === true;
            } catch {
                // best-effort
            }
        },
        beginAttempt(method: InputMethod, o?: { isFallback?: boolean; fallbackFrom?: InputMethod }): AttemptHandle {
            try {
                const index = Math.min(MAX_ATTEMPTS, j.attempt_count + 1);
                const a: AttemptState = {
                    index,
                    method,
                    ...(o?.isFallback ? { is_fallback: true } : {}),
                    ...(o?.isFallback && o.fallbackFrom ? { fallback_from: o.fallbackFrom } : {}),
                    captured: false,
                };
                if (j.ended_at === null) {
                    j.attempt_count = index;
                    j.attempts.push(a);
                    if (j.attempts.length > MAX_ATTEMPTS) j.attempts.shift();
                    pushHop(j.methods_path, method);
                    j.final_input_method = method;
                    touch(j);
                }
                attemptHandles.delete(index);
                return attemptHandle(a);
            } catch {
                return noopAttempt(method);
            }
        },
        currentAttempt(): AttemptHandle | null {
            try {
                const a = j.attempts[j.attempts.length - 1];
                return a ? attemptHandle(a) : null;
            } catch {
                return null;
            }
        },
        end(o?: { outcome?: JourneyOutcome; exitVia?: ExitVia; switchedTo?: SwitchedTo }): void {
            try {
                if (j.ended_at !== null || !journeys.has(j.id)) return;
                if (!o?.outcome) {
                    // The surface this journey was handed to owns its end now.
                    if (handoffPendingFor(j, Date.now()) || seq !== j.seq) return;
                    // The save tail owns the end while a save is on its way.
                    if ((j.stage === 'saving_local' || j.stage === 'saving_server') && inFlightTry(j)) return;
                }
                finishJourney(j, o ?? {});
            } catch {
                // never reaches the surface
            }
        },
        isEnded(): boolean {
            return j.ended_at !== null;
        },
    };
}

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Start (or continue) a journey. A fresh hand-off (≤15 s) to `o.surface`
 * continues that journey: same journey_id, `o.surface` appended to the path, no
 * second started event. Otherwise a new journey is minted, and started at once
 * unless `deferStart`.
 */
export function beginExpenseJourney(o: BeginExpenseJourneyOptions): JourneyHandle {
    try {
        const now = Date.now();
        const h = handoff;
        if (h && h.to === o.surface && now - h.at <= HANDOFF_TTL_MS) {
            const continuing = journeys.get(h.journeyId);
            if (continuing && continuing.ended_at === null) {
                clearHandoff();
                continuing.surface = o.surface;
                continuing.seq += 1;
                pushHop(continuing.surfaces_path, o.surface);
                touch(continuing);
                return makeHandle(continuing, o.surface, true);
            }
        }

        const id = newLocalId();
        if (!id) return noopHandle(o.surface);
        void hydrate();
        ensureAppStateListener();

        // At most 10 open journeys: the oldest one gives way.
        const open = [...journeys.values()].filter((j) => j.ended_at === null);
        if (open.length >= MAX_OPEN) {
            open.sort((a, b) => a.last_activity_at - b.last_activity_at);
            for (const old of open.slice(0, open.length - MAX_OPEN + 1)) finishJourney(old, { exitVia: 'unknown' });
        }

        let entryPoint: EntryPoint = 'unknown';
        if (o.entryPoint) entryPoint = o.entryPoint;
        else if (notedEntryPoint) {
            if (now - notedEntryPoint.at <= ENTRY_POINT_TTL_MS) entryPoint = notedEntryPoint.ep;
            notedEntryPoint = null;
        }

        let catchUpId: string | undefined;
        if (isUuid(o.catchUpId)) catchUpId = o.catchUpId;
        else if (notedCatchUp) {
            if (now - notedCatchUp.at <= CATCHUP_TTL_MS) catchUpId = notedCatchUp.id;
            notedCatchUp = null;
        }

        const j: JourneyState = {
            id,
            uid: o.userId ?? null,
            runtime_id: RUNTIME_ID,
            surface: o.surface,
            surfaces_path: [o.surface],
            seq: 0,
            entry_point: entryPoint,
            start_kind: o.startKind,
            ...(o.legacyEntry ? { legacy_entry: o.legacyEntry } : {}),
            ...(o.prefillKind ? { start_prefill_kind: o.prefillKind } : {}),
            ...(o.host ? { host: o.host } : {}),
            ...(o.scanAccess ? { scan_access: o.scanAccess } : {}),
            ...(catchUpId ? { catchup_id: catchUpId } : {}),
            started_emitted: false,
            started_at: null,
            last_activity_at: now,
            ended_at: null,
            stage: 'entry',
            attempts: [],
            attempt_count: 0,
            tries: [],
            try_count: 0,
            saved: 0,
            queued: 0,
            not_saved: 0,
            duplicate: 0,
            server_durable: false,
            queue_durable: false,
            error_count: 0,
            blocked_count: 0,
            last_error_code: null,
            methods_path: [],
            final_input_method: null,
            corrected_fields: [],
            active_ms: 0,
            last_fg_at: null,
            in_background: false,
            background_count: 0,
            suspended_count: 0,
            balance_update_failed: false,
            net_fallback: false,
        };
        journeys.set(id, j);
        schedulePersist();
        const handle = makeHandle(j, o.surface, false);
        if (!o.deferStart) handle.start();
        return handle;
    } catch {
        return noopHandle(o.surface);
    }
}

/** Say where the next journey comes from, right before navigating to its surface (TTL 15 s). */
export function noteExpenseEntryPoint(ep: EntryPoint): void {
    try {
        notedEntryPoint = { ep, at: Date.now() };
    } catch {
        // best-effort
    }
}

/**
 * Say which catch-up the next NEW journey belongs to, right before navigating to
 * its capture surface (TTL 15 s, consumed by the next beginExpenseJourney that
 * mints a journey). A continued hand-off keeps the id it already has.
 */
export function noteExpenseCatchUp(catchUpId: string): void {
    try {
        if (isUuid(catchUpId)) notedCatchUp = { id: catchUpId, at: Date.now() };
    } catch {
        // best-effort
    }
}

/**
 * The surface closing now hands this journey to `to`. Its own later `end()`
 * (without an outcome) is ignored while the hand-off is fresh; when `to` never
 * picks it up within 15 s the journey ends, cause unknown.
 */
export function handoffExpenseJourney(h: JourneyHandle, to: ExpenseSurface): void {
    try {
        const j = h && h.id ? journeys.get(h.id) : undefined;
        if (!j || j.ended_at !== null) return;
        clearHandoff();
        handoff = { journeyId: j.id, to, at: Date.now() };
        touch(j);
        handoffTimer = setTimeout(() => {
            try {
                handoffTimer = null;
                if (handoff?.journeyId !== j.id) return;
                handoff = null;
                finishJourney(j, { exitVia: 'unknown' });
            } catch {
                // best-effort
            }
        }, HANDOFF_TTL_MS + 100);
    } catch {
        // best-effort
    }
}

/**
 * The closed error_code for an expense failure. `domain` (an expense-domain
 * code the caller already knows) wins; then the two expense sentinels; then the
 * generic classifier. Only the code (and an HTTP status) ever leaves.
 *
 * The sentinels are matched by name: PendingSpendsError sets `name`, but
 * SiriInputError does not, so it is matched by its constructor's name, which a
 * release minifier may rename. Callers that hold the class test `instanceof`
 * first and pass the code; this is the fallback. An unconfirmed Siri save (a
 * SiriInputError subclass) is not a rejected transcript and is never matched.
 */
export function classifyExpenseError(err: unknown, domain?: ErrorCode): { error_code: ErrorCode; error_status?: number } {
    try {
        if (domain) return { error_code: domain };
        const e = err && (typeof err === 'object' || typeof err === 'function') ? (err as { name?: unknown; constructor?: { name?: unknown } }) : null;
        const names = e ? [e.name, e.constructor?.name] : [];
        if (names.includes('PendingSpendsError')) return { error_code: 'pending_spends' };
        if (names.includes('SiriInputError')) return { error_code: 'parse_rejected' };
        return errorCode(err);
    } catch {
        return { error_code: 'unknown' };
    }
}

/**
 * How a failed voice / Siri text save reads for analytics, from how far
 * performSiriAction got (its analytics-only onStage callback) and which error
 * class it threw. The message is only inspected here, on device; it is never
 * sent. `inputError` = SiriInputError (user-facing, nothing written);
 * `unconfirmed` = SiriSaveUnconfirmedError (the write may have committed).
 *  - unconfirmed once the RPC was sent: an unconfirmed save; before that (the
 *    screen's deadline ran out while reading or parsing): a capture timeout;
 *  - after the RPC was sent: a refused write is a failed save
 *    (permission when it asks to sign in, conflict when the currency changed,
 *    else server); any other error is a failed save with its own code;
 *  - while parsing: a SiriInputError is the parser rejecting the words;
 *  - after parsing, before the RPC: a SiriInputError is the liveness check (auth);
 *  - before parsing: the session check (auth) or the currency read (network).
 */
export function classifySiriFailure(
    err: unknown,
    stage: 'parsing' | 'parsed' | 'save_sent' | undefined,
    flags: { inputError: boolean; unconfirmed: boolean },
): { kind: 'save'; outcome: 'failed' | 'unconfirmed'; errorCode?: ErrorCode } | { kind: 'capture'; errorCode: ErrorCode } {
    try {
        // Only a sent write can be unconfirmed. Before that, an "unconfirmed" is the
        // screen's own deadline: nothing was written, so it is a capture timeout.
        if (flags.unconfirmed) {
            return stage === 'save_sent' ? { kind: 'save', outcome: 'unconfirmed' } : { kind: 'capture', errorCode: 'timeout' };
        }
        const said = err instanceof Error ? err.message : '';
        if (stage === 'save_sent') {
            if (!flags.inputError) return { kind: 'save', outcome: 'failed', errorCode: errorCode(err).error_code };
            const code: ErrorCode = /sign in/i.test(said) ? 'permission' : /currency/i.test(said) ? 'conflict' : 'server';
            return { kind: 'save', outcome: 'failed', errorCode: code };
        }
        if (!flags.inputError) return { kind: 'capture', errorCode: errorCode(err).error_code };
        if (stage === 'parsing') return { kind: 'capture', errorCode: 'parse_rejected' };
        if (stage === 'parsed') return { kind: 'capture', errorCode: 'auth' };
        if (/currency|subscriptions/i.test(said)) return { kind: 'capture', errorCode: 'network' };
        if (/unlock|sign in/i.test(said)) return { kind: 'capture', errorCode: 'auth' };
        return { kind: 'capture', errorCode: 'unknown' };
    } catch {
        return { kind: 'capture', errorCode: 'unknown' };
    }
}

/** The §A.1 entry point a legacy LogSheetEntry stands for (the 1:1 cases). */
export function entryPointFromLegacy(entry: LogSheetEntry): EntryPoint {
    switch (entry) {
        case 'home': return 'home_fab';
        case 'plan_card': return 'plan_card';
        case 'weekly_recap': return 'weekly_recap';
        case 'offline': return 'offline_fab';
        case 'shake': return 'shake';
        case 'push': return 'push_quick_add';
        case 'siri_widget': return 'siri_or_widget';
        case 'whisper': return 'whisper';
        case 'check_in': return 'check_in_link';
        case 'plan_checkin': return 'plan_checkin';
        case 'first_wins': return 'first_wins';
        case 'audit': return 'audit';
        default: return 'unknown';
    }
}

/** Before every posthog.reset(): end every open journey under the identity it started with. */
function endAllOpen(exitVia: ExitVia): void {
    for (const j of [...journeys.values()]) {
        try {
            finishJourney(j, { exitVia });
        } catch {
            // the next one still ends
        }
    }
}

/**
 * The before-reset hook: end every open journey as `sign_out`, then forget the
 * outgoing account. Nothing of it may stay in memory (the last ended journey,
 * an earlier runtime's journeys, a hand-off, a noted entry point) to be written
 * back under the next account, and the store key is removed after the final
 * writes the endings queued (same chain), so a sign-out that cleared storage
 * leaves it cleared. Synchronous and fire-and-forget; never throws.
 */
function resetForIdentityChange(): void {
    endAllOpen('sign_out');
    try {
        resetEpoch += 1;
        lastEnded = null;
        foreignOpen = [];
        clearHandoff();
        notedEntryPoint = null;
        notedCatchUp = null;
        if (persistTimer) {
            clearTimeout(persistTimer);
            persistTimer = null;
        }
        writeChain = writeChain.then(() => AsyncStorage.removeItem(STORE_KEY)).catch(() => {});
    } catch {
        // best-effort
    }
}

function wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

/** posthog.ready(), then the SDK's distinct id must be `uid` (3 tries, 2 s apart). */
async function identityIs(uid: string): Promise<boolean> {
    try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { posthog } = require('./posthog') as { posthog: { ready?: () => Promise<void>; getDistinctId?: () => string } };
        if (typeof posthog.ready === 'function') await posthog.ready();
        for (let tryNo = 1; tryNo <= RECOVERY_IDENTITY_TRIES; tryNo++) {
            if (typeof posthog.getDistinctId === 'function' && posthog.getDistinctId() === uid) return true;
            if (tryNo < RECOVERY_IDENTITY_TRIES) await wait(RECOVERY_IDENTITY_WAIT_MS);
        }
        return false;
    } catch {
        return false;
    }
}

/**
 * At launch, once per signed-in user: end every journey an earlier runtime left
 * open, as `expense_journey_ended{reconstructed:true}` at the time of its last
 * activity. Another account's journeys, ones idle for over 7 days, ones that
 * already ended and ones that were never visible are dropped without an event;
 * when the SDK is not (yet) identified as `uid`, all of them are. Never throws.
 */
export function recoverInterruptedExpenseJourneys(uid: string): Promise<void> {
    try {
        if (recovery) return recovery;
        const run = runRecovery(uid);
        recovery = run;
        void run.then(() => {
            if (recovery === run) recovery = null;
        });
        return run;
    } catch {
        return Promise.resolve();
    }
}

async function runRecovery(uid: string): Promise<void> {
    try {
        if (!uid) return;
        const epoch = resetEpoch;
        await hydrate();
        // Signed out meanwhile: the reset already dropped every stored journey.
        if (epoch !== resetEpoch) return;
        const now = Date.now();
        const due = foreignOpen.filter((j) => j.ended_at === null
            && j.uid === uid
            && j.started_emitted
            && now - j.last_activity_at <= RECOVERY_MAX_AGE_MS);
        if (due.length > 0 && await identityIs(uid)) {
            if (epoch !== resetEpoch) return;
            for (const j of due.sort((a, b) => a.last_activity_at - b.last_activity_at)) {
                try {
                    // A save still on its way to the server when the process died is
                    // 'unconfirmed' (deriveOutcome); anything else is derived as usual.
                    const outcome = deriveOutcome(j);
                    const exitVia: ExitVia = j.in_background ? 'process_ended_background' : 'process_ended_foreground';
                    send(
                        'expense_journey_ended',
                        endedProps(j, outcome, { exitVia }, j.last_activity_at, true),
                        new Date(j.last_activity_at),
                    );
                    if (!lastEnded || j.last_activity_at > lastEnded.at) {
                        lastEnded = {
                            at: j.last_activity_at,
                            outcome,
                            had_error: j.error_count > 0,
                            input_method: j.final_input_method ?? 'none',
                            uid: j.uid,
                        };
                    }
                } catch {
                    // the next one still goes
                }
            }
        }
        if (epoch !== resetEpoch) return;
        // Emitted or dropped, none of them is pending any more.
        foreignOpen = [];
        persistNow();
    } catch {
        // recovery is best-effort
    }
}

/** Tests only: forget every journey, the store snapshot and the timers. */
export function __resetExpenseJourneysForTests(): void {
    journeys.clear();
    foreignOpen = [];
    lastEnded = null;
    clearHandoff();
    notedEntryPoint = null;
    notedCatchUp = null;
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = null;
    writeChain = Promise.resolve();
    hydration = null;
    recovery = null;
    resetEpoch = 0;
    try {
        appStateSub?.remove();
    } catch {
        // ignore
    }
    appStateSub = null;
}

// Module load: read the store early (so the first journey can link to the one
// an earlier launch ended) and end open journeys before every identity reset.
try {
    void hydrate();
    registerBeforeResetHook(resetForIdentityChange);
} catch {
    // best-effort
}

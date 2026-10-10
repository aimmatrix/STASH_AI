// supabase/functions/_shared/atlasMemoryV2Types.ts
// Atlas memory V2: the shared contract (docs/atlas-memory/DESIGN-V2.md).
//
// Types, enums and policy constants ONLY. Every V2 module (extract, recall,
// the migration's JSON shapes, the client parser, the eval harness) builds
// against this file, so change it only through the integrator. No Deno
// globals, no remote imports: jest imports it directly.
//
// V2 is additive over V1 (docs/atlas-memory/DESIGN.md): V1 rows stay valid
// (schema_version 1, unknown provenance), V1 RPCs keep working, and a client
// that declares only `memory.v1` never receives a V2-only kind or outcome.

import type { MemoryCandidate, MemoryState } from './atlasMemory.ts';

// ── Enums ────────────────────────────────────────────────────────────────────

/** V1 kinds plus `intention` (wants/considers/plans to do or buy) and `pattern` (a self-reported habit). */
export const MEMORY_KINDS_V2 = ['commitment', 'saving_intention', 'intention', 'circumstance', 'preference', 'pattern'] as const;
export type MemoryKindV2 = typeof MEMORY_KINDS_V2[number];
/** The kinds a `memory.v1`-only client can display. V2-only kinds are never written for it. */
export const MEMORY_KINDS_V1_SAFE: readonly MemoryKindV2[] = ['commitment', 'saving_intention', 'circumstance', 'preference'];

/**
 * How firmly the USER holds an intention/commitment. Separate from how sure
 * Atlas is of its reading (interpretation), which is never stored as a number.
 * null = not applicable (preference, circumstance, pattern) or unknown (legacy V1 row).
 * A condition ("if my bonus comes") is `condition_text`, orthogonal to strength.
 */
export const INTENT_STRENGTHS = ['considering', 'planning', 'committed'] as const;
export type IntentStrength = typeof INTENT_STRENGTHS[number];

/** Why a memory stopped being active. status stays 'active' | 'resolved' (V1 shape); outcome says how. */
export const MEMORY_OUTCOMES = ['paid', 'fulfilled', 'cancelled', 'retracted'] as const;
export type MemoryOutcome = typeof MEMORY_OUTCOMES[number];
/** `memory.v1`-only clients render every resolved row as "Paid", so only `paid` is written for them. */
export const MEMORY_OUTCOMES_V1_SAFE: readonly MemoryOutcome[] = ['paid'];

/**
 * Time meaning, anchored to the day the user said it (`anchor_date`, their local day).
 *  exact       due_date set; window null. "15 November".
 *  month       window = first..last day of one month. "next month" said 10 Oct 2026 → 2026-11-01..2026-11-30.
 *  interval    window = an explicit or calendar span. "next year" → 2027-01-01..2027-12-31; "between X and Y".
 *  approximate text only; window_start MAY be a lower bound when the phrase fixes one ("after Christmas" → 2026-12-26, end null). Never a purchase day.
 *  none        nothing stated.
 */
export const TIME_PRECISIONS = ['exact', 'month', 'interval', 'approximate', 'none'] as const;
export type TimePrecision = typeof TIME_PRECISIONS[number];

/** What an amount means. `budget` = "maybe £400 for it" / "up to £400"; `approximate` = "about £2,000". */
export const AMOUNT_BASES = ['stated', 'approximate', 'budget'] as const;
export type AmountBasis = typeof AMOUNT_BASES[number];

/** What the model says a candidate statement is. Only the SAVEABLE ones may become a save. */
export const STATEMENT_TYPES = [
    'fact', 'preference', 'pattern', 'considering', 'planning', 'conditional', 'commitment', 'outcome', 'correction',
    'question', 'hypothetical', 'third_party', 'assistant_suggestion', 'transient_mood', 'chatter',
] as const;
export type StatementType = typeof STATEMENT_TYPES[number];
export const SAVEABLE_STATEMENT_TYPES: readonly StatementType[] = [
    'fact', 'preference', 'pattern', 'considering', 'planning', 'conditional', 'commitment', 'outcome', 'correction',
];

/** Bounded, content-free reason codes (stored, logged as counts, never shown raw in the product). */
export const REASON_CODES = [
    'future_plan', 'tentative_plan', 'conditional_plan', 'obligation', 'saving_target', 'stable_preference', 'constraint',
    'life_context', 'future_context', 'self_reported_pattern', 'motivation', 'user_correction', 'reschedule',
    'outcome_fulfilled', 'outcome_paid', 'outcome_cancelled', 'not_users', 'clears_field', 'reaffirmed',
    'low_future_value', 'question_only', 'hypothetical', 'third_party', 'assistant_suggestion', 'transient_mood',
    'sensitive', 'no_save_requested', 'ambiguous_reference', 'duplicate',
] as const;
export type ReasonCode = typeof REASON_CODES[number];

/** Fields an update may explicitly CLEAR. Omission = unchanged; only an entry here empties a field. */
export const CLEARABLE_FIELDS = ['amount', 'time', 'condition_text', 'reason_text', 'recurrence'] as const;
export type ClearableField = typeof CLEARABLE_FIELDS[number];

export type Recurrence = 'one_off' | 'weekly' | 'monthly' | 'yearly';

// ── Bounds (the migration's CHECKs use the same numbers) ─────────────────────

export const V2_BOUNDS = {
    fact: [3, 200],
    subject: [1, 60],
    entityKey: [1, 60],
    occurrenceKey: [1, 40],
    aliasesMax: 8,
    aliasLen: [2, 30],
    conditionText: [3, 120],
    reasonText: [3, 160],
    timeText: [1, 40],
    evidenceMax: 8,
    reasonCodesMax: 4,
    opsPerTurn: 6, // SQL limit; at most 5 content ops + 1 note_callback
    contentOpsPerTurn: 5,
    activeCap: 200,
    contextMessages: 6,
} as const;

// ── Freshness policy (product choice; documented in DESIGN-V2.md) ─────────────

export const FRESHNESS_POLICY = {
    /** An undated tentative intention becomes a recheck candidate this long after it was last explicitly stated. */
    undatedIntentionReviewDays: 30,
    /** A dated intention/commitment becomes a recheck candidate the day after its date/window ends. */
    datedGraceDays: 1,
    /** Stable preferences/patterns: no review date (usable until contradicted). */
    /** A future-effective circumstance is reviewed when it takes effect. */
    /** Unresolved obligations NEVER resolve because time passed; past-due ones are flagged, not dropped. */
    /** Unsolicited callbacks for one memory: at most once per this many hours. */
    callbackCooldownHours: 72,
} as const;

// ── Row (atlas_memories after migration 20261010170000_atlas_memory_v2) ──────

/** Content-free provenance: which user message/turn evidenced the memory. Never a quote. */
export interface EvidenceRef {
    /** 'turn' = a memory_turn_ref of a capture; 'message' = a chat_history row id (a USER message). */
    source: 'turn' | 'message';
    ref: string;
    /** When that message was sent (ISO timestamp). */
    at: string;
}

export interface TimeMeaning {
    precision: TimePrecision;
    /** exact only. */
    due_date: string | null;
    window_start: string | null;
    window_end: string | null;
    /** The user's own phrase (≤40), kept so the meaning can be re-read. */
    text: string | null;
    /** The user's local day when they said it; all relative phrases resolve from here. Null on legacy rows. */
    anchor_date: string | null;
    /** IANA zone used for anchor_date; null = UTC/unknown. */
    time_zone: string | null;
}

export interface MemoryRowV2 {
    id: string;
    /** 1 = V1 row (provenance and strength unknown, never upgraded by guessing); 2 = written by V2. */
    schema_version: 1 | 2;
    kind: MemoryKindV2;
    /** User-readable, concise, no amounts/dates ("Considering a console"). */
    fact: string;
    subject: string;
    /** Normalised topic/entity the memory is about ("console"); V1 rows: their normalised subject. */
    entity_key: string;
    /** Other words the user used for the SAME thing in the evidenced conversation ("ps5", "playstation"). Retrieval only. */
    aliases: string[];
    /** Distinguishes two events of one entity ("2026-11" vs "2027-01" tuition instalment; "gift" console). */
    occurrence_key: string | null;
    intent_strength: IntentStrength | null;
    condition_text: string | null;
    reason_text: string | null;
    amount: number | null;
    currency_code: string | null;
    amount_basis: AmountBasis | null;
    /** V1 columns kept: due_date/due_text/due_precision mirror `time` for V1 clients ('interval' is written as 'approximate' there). */
    time: TimeMeaning;
    recurrence: Recurrence | null;
    certainty: 'stated' | 'tentative';
    status: 'active' | 'resolved';
    outcome: MemoryOutcome | null;
    revision: number;
    asserted_at: string | null;
    confirmed_at: string | null;
    review_after: string | null;
    evidence: EvidenceRef[];
    reason_codes: ReasonCode[];
    linked_record_kind: 'goal' | 'planned_cashflow' | null;
    linked_record_id: string | null;
    suggestion_dismissed_at: string | null;
    callback_suppressed_at: string | null;
    last_callback_at: string | null;
    created_at: string | null;
    updated_at: string | null;
    /** Filled by the loader, as in V1. */
    linked_record?: { amount: number | null; due_date: string | null } | null;
    possibly_recorded?: { kind: 'planned_cashflow' | 'goal' | 'obligation' | 'subscription'; label: string; amount: number | null; due_date: string | null } | null;
}

// ── Extraction input (proxy → extract module) ────────────────────────────────

/**
 * One message in the bounded context window. Only USER messages read by the
 * server from chat_history (verified = true), sent after the user's
 * context_floor_at, can be evidence. Assistant messages only disambiguate what
 * a short answer refers to; they are never evidence.
 */
export interface ContextMessage {
    /** Stable label shown to the model: 'cur' for this turn, 'u1'..'u5' / 'a1'..'a5' for earlier (u1 = oldest). */
    label: string;
    role: 'user' | 'assistant';
    /** chat_history.id, null for the current message. */
    id: string | null;
    text: string;
    at: string | null;
    verified: boolean;
}

export interface ExtractContextV2 {
    /** This turn's user message (always evidence-eligible). */
    current: { text: string; turnRef: string; at: string };
    /** Oldest → newest, ≤ V2_BOUNDS.contextMessages, server-read, after context_floor_at; [] = current-message path. */
    recent: ContextMessage[];
    todayIso: string;
    timeZone: string | null;
    /** Memories retrieved THIS turn: the only ids update/resolve/suppress/forget/callback may name. */
    allowed: ReadonlyMap<string, MemoryRowV2>;
    userCurrency: string | null;
    hasConversation: boolean;
    /** False in a paused conversation. */
    allowSave: boolean;
    /** False for a memory.v1-only client: V2-only kinds and outcomes are refused (reason 'duplicate' is NOT used for this; use rejected token 'v1_client'). */
    v2Client: boolean;
}

// ── Sanitized ops (extract module → SQL atlas_memory_apply_turn_v2) ──────────

export interface SaveOpV2 {
    op: 'save';
    kind: MemoryKindV2;
    fact: string;
    subject: string;
    entity_key: string;
    aliases: string[];
    occurrence_key: string | null;
    intent_strength: IntentStrength | null;
    condition_text: string | null;
    reason_text: string | null;
    amount: number | null;
    currency_code: string | null;
    amount_basis: AmountBasis | null;
    time: TimeMeaning;
    recurrence: Recurrence | null;
    certainty: 'stated' | 'tentative';
    review_after: string | null;
    evidence: EvidenceRef[];
    reason_codes: ReasonCode[];
}

/** Every key of `set` is a field the user evidenced this turn; `clear` empties fields explicitly. */
export interface UpdateOpV2 {
    op: 'update';
    memory_id: string;
    expected_revision: number;
    set: Partial<Pick<SaveOpV2,
        'fact' | 'kind' | 'aliases' | 'occurrence_key' | 'intent_strength' | 'condition_text' | 'reason_text'
        | 'amount' | 'currency_code' | 'amount_basis' | 'time' | 'recurrence' | 'certainty' | 'review_after'>>;
    clear: ClearableField[];
    /** The user explicitly restated/confirmed it: confirmed_at = now, review_after recomputed. Reading or mentioning never sets this. */
    reaffirm: boolean;
    evidence: EvidenceRef[];
    reason_codes: ReasonCode[];
}

export interface ResolveOpV2 {
    op: 'resolve';
    memory_id: string;
    expected_revision: number;
    outcome: MemoryOutcome;
    evidence: EvidenceRef[];
    reason_codes: ReasonCode[];
}

/** "Don't bring that up": stops unsolicited callbacks, keeps the memory. */
export interface SuppressCallbacksOp { op: 'suppress_callbacks'; memory_id: string }
/** Atlas brought this memory up unsolicited in this reply (cooldown bookkeeping only; never evidence, never freshness). */
export interface NoteCallbackOp { op: 'note_callback'; memory_id: string }
export interface PauseConversationOp { op: 'pause_conversation' }

export type MemoryOpV2 = SaveOpV2 | UpdateOpV2 | ResolveOpV2 | SuppressCallbacksOp | NoteCallbackOp | PauseConversationOp;

export type ForgetRequestV2 = { scope: 'one'; memory_id: string; fact: string } | { scope: 'all' };

export interface SanitizedMemoryOpsV2 {
    ops: MemoryOpV2[];
    forget: ForgetRequestV2 | null;
    /** The user asked not to save anything from this message ("don't save this: …"): no save/update content ops went out. */
    noSaveRequested: boolean;
    /** Content-free rejection tokens (e.g. 'question', 'not_evidenced', 'v1_client'), for counts/telemetry/evals. */
    rejected: string[];
    /** Content-free decision codes of the ops that survived (evals). */
    accepted: ReasonCode[][];
}

// ── SQL result (atlas_memory_apply_turn_v2) ──────────────────────────────────

export interface MemoryRefV2 { id: string; fact: string; revision: number; kind?: MemoryKindV2; outcome?: MemoryOutcome | null }

export interface ApplyTurnResultV2 {
    saved: MemoryRefV2[];
    updated: MemoryRefV2[];
    resolved: MemoryRefV2[];
    conflicts: string[];
    /** Ids whose unsolicited callbacks were switched off this turn ("don't bring that up"). */
    suppressed?: string[];
    /** Ops the SQL skipped (invalid, sensitive or without usable evidence); a count, never content. */
    skipped?: number;
    paused: boolean;
    full: boolean;
    replayed?: boolean;
    /** 'disabled' | 'stale' (generation or context floor moved after the turn started). */
    rejected?: 'disabled' | 'stale';
}

// ── Client envelope (V1 shape + additive fields) ─────────────────────────────

export interface MemoryEnvelopeV2 {
    state: MemoryState;
    saved: MemoryRefV2[];
    updated: MemoryRefV2[];
    resolved: MemoryRefV2[];
    conflicts: string[];
    paused: boolean;
    /** A V1-shaped candidate (no `v`) or a V2 one (`v: 2`); the client picks the RPC by `v`. */
    offer: { turn_ref: string; candidate: MemoryCandidate | Record<string, unknown> } | null;
    forget_request: ForgetRequestV2 | null;
    write_failed: boolean;
    /** NEW: the 200-active cap stopped a save (client explains and links to Profile). */
    full?: boolean;
}

// ── Recall (recall module) ───────────────────────────────────────────────────

export type Freshness = 'fresh' | 'review' | 'stale';

export interface SelectOptionsV2 {
    userMessage: string;
    /** Verified recent USER text of this conversation (for "that PlayStation" after an earlier mention). */
    recentUserText: string;
    todayIso: string;
    /** An affordability / purchase turn. */
    affordability: boolean;
    focusId?: string | null;
    max?: number;
    maxChars?: number;
    /** Lines reserved for unresolved commitments on an affordability turn, so a preference cannot crowd out tuition. */
    criticalSlots?: number;
    nowIso: string;
}

export interface SelectedMemoryV2 extends MemoryRowV2 {
    flags: string[];
    line: string;
    /** Why it was picked (content-free): 'focus' | 'critical' | 'relevant' | 'recent'. */
    tier: 'focus' | 'critical' | 'relevant' | 'recent';
    freshness: Freshness;
}

export interface SelectionResultV2 {
    selected: SelectedMemoryV2[];
    /** Unresolved commitments that were relevant but did not fit: the prompt must not claim a complete check. */
    omittedCritical: number;
}

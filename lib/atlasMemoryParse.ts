// lib/atlasMemoryParse.ts
//
// The pure half of Atlas memory (no React Native, no Supabase): types, the
// defensive parsers for the server's `memory` envelope block, the notice rules,
// turn-ref minting and the request payload fields. Split out so
// lib/api/geminiWrapper.ts and lib/gemini_v2.ts can use it without pulling a
// database client into every test that imports them. Re-exported by
// lib/atlasMemory.ts.
//
// Privacy: memory text is the user's own financial detail. Nothing here logs,
// reports or tracks it.

// ── Types ───────────────────────────────────────────────────────────────────

/** The kinds a `memory.v1` server writes. A V1 offer candidate (no `v: 2`) carries only these. */
export const MEMORY_KINDS = ['commitment', 'saving_intention', 'circumstance', 'preference'] as const;
export type MemoryKind = typeof MEMORY_KINDS[number];
/**
 * Atlas memory V2 enums. MIRRORED BY HAND from supabase/functions/_shared/atlasMemoryV2Types.ts
 * (a different runtime: the app cannot import it). __tests__/atlasMemoryV2Client.test.tsx
 * asserts these arrays equal the server's, so a drift fails a test, not a user.
 */
export const MEMORY_KINDS_V2 = ['commitment', 'saving_intention', 'intention', 'circumstance', 'preference', 'pattern'] as const;
export type MemoryKindV2 = typeof MEMORY_KINDS_V2[number];
/** A row whose kind this build does not know: still listed, generically, never dropped. */
export type MemoryRowKind = MemoryKindV2 | 'unknown';
export const INTENT_STRENGTHS = ['considering', 'planning', 'committed'] as const;
export type IntentStrength = typeof INTENT_STRENGTHS[number];
export const MEMORY_OUTCOMES = ['paid', 'fulfilled', 'cancelled', 'retracted'] as const;
export type MemoryOutcome = typeof MEMORY_OUTCOMES[number];
export const TIME_PRECISIONS = ['exact', 'month', 'interval', 'approximate', 'none'] as const;
export type TimePrecision = typeof TIME_PRECISIONS[number];
export const AMOUNT_BASES = ['stated', 'approximate', 'budget'] as const;
export type AmountBasis = typeof AMOUNT_BASES[number];

export const MEMORY_DUE_PRECISIONS = ['exact', 'month', 'approximate', 'none'] as const;
export type MemoryDuePrecision = typeof MEMORY_DUE_PRECISIONS[number];
export const MEMORY_RECURRENCES = ['one_off', 'weekly', 'monthly', 'yearly'] as const;
export type MemoryRecurrence = typeof MEMORY_RECURRENCES[number];
export type MemoryCertainty = 'stated' | 'tentative';

/** When it happens, anchored to the day the user said it (never re-derived from today). */
export interface MemoryTime {
    precision: TimePrecision;
    due_date: string | null;
    window_start: string | null;
    window_end: string | null;
    /** The user's own phrase, kept so the meaning can be re-read. */
    text: string | null;
    anchor_date: string | null;
    time_zone: string | null;
}

/** Content-free provenance of a memory: which message evidenced it, and when. Never a quote. */
export interface MemoryEvidence {
    source: 'turn' | 'message';
    ref: string;
    at: string;
}

/**
 * A memory the user can offer to save (opt-in card). The V1 fields are always
 * present (display + the V1 RPC). `v: 2` marks a V2 candidate, which also
 * carries the V2 fields and is saved through atlas_memory_save_from_offer_v2.
 */
export interface MemoryCandidate {
    kind: MemoryKindV2;
    fact: string;
    subject: string;
    amount: number | null;
    currency_code: string | null;
    due_date: string | null;
    due_text: string | null;
    due_precision: MemoryDuePrecision;
    recurrence: MemoryRecurrence | null;
    certainty: MemoryCertainty;
    v?: 2;
    entity_key?: string;
    aliases?: string[];
    occurrence_key?: string | null;
    intent_strength?: IntentStrength | null;
    condition_text?: string | null;
    reason_text?: string | null;
    amount_basis?: AmountBasis | null;
    time?: MemoryTime;
    review_after?: string | null;
}

/** One saved row of public.atlas_memories, as the screen needs it. */
export interface MemoryRow {
    id: string;
    kind: MemoryRowKind;
    fact: string;
    subject: string;
    amount: number | null;
    currency_code: string | null;
    due_date: string | null;
    due_text: string | null;
    due_precision: MemoryDuePrecision;
    recurrence: MemoryRecurrence | null;
    certainty: MemoryCertainty;
    status: 'active' | 'resolved';
    resolved_at: string | null;
    revision: number;
    source_conversation_id: string | null;
    linked_record_kind: 'goal' | 'planned_cashflow' | null;
    linked_record_id: string | null;
    suggestion_dismissed_at: string | null;
    created_at: string;
    updated_at: string;
    // ── V2 (all defaulted for a V1 row or an old server) ──
    /** 1 = legacy row: provenance and strength unknown, shown exactly as V1 showed it. */
    schema_version: 1 | 2;
    entity_key: string;
    aliases: string[];
    occurrence_key: string | null;
    /** null = not applicable or unknown (an unrecognised value is dropped, never guessed). */
    intent_strength: IntentStrength | null;
    condition_text: string | null;
    reason_text: string | null;
    amount_basis: AmountBasis | null;
    /** `time_precision ?? due_precision`, with the window/anchor columns. */
    time: MemoryTime;
    outcome: MemoryOutcome | null;
    asserted_at: string | null;
    confirmed_at: string | null;
    review_after: string | null;
    evidence: MemoryEvidence[];
    callback_suppressed_at: string | null;
    last_callback_at: string | null;
}

export interface MemorySettings {
    /** null = the user never decided (the opt-in card may be offered). */
    enabled: boolean | null;
    offerDismissed: boolean;
}

export type MemoryState = 'on' | 'off' | 'undecided' | 'paused' | 'unavailable';

export interface MemorySavedRef {
    id: string;
    fact: string;
    revision: number;
    /** V2 servers only. An unrecognised kind is omitted. */
    kind?: MemoryKindV2;
    /** V2 servers only, on a resolved ref. undefined = the server sent none (V1: paid); null = sent but not recognised. */
    outcome?: MemoryOutcome | null;
}

export interface MemoryForgetRequest {
    ids: string[];
    facts: string[];
    all: boolean;
}

export interface MemoryOffer {
    turn_ref: string;
    candidate: MemoryCandidate;
}

/** The `memory` object the server adds to an eligible atlas_chat envelope. */
export interface MemoryEnvelope {
    state: MemoryState;
    saved: MemorySavedRef[];
    updated: MemorySavedRef[];
    resolved: MemorySavedRef[];
    conflicts: string[];
    paused: boolean;
    /** The server's opt-in offer: the candidate and the turn ref to save it against. */
    offer: MemoryOffer | null;
    forget_request: MemoryForgetRequest | null;
    write_failed: boolean;
    /** V2 servers: the 200-active cap stopped a save. */
    full: boolean;
}

// ── Validation helpers ──────────────────────────────────────────────────────

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_FACT = 200;
const MAX_SUBJECT = 60;
const MAX_DUE_TEXT = 40;
const MAX_AMOUNT = 100_000_000;
const MAX_REFS = 20;

export const isMemoryUuid = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);

export const isRecord = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === 'object' && !Array.isArray(v);

export const asIsoDay = (v: unknown): string | null => {
    if (typeof v !== 'string' || !ISO_DAY_RE.test(v)) return null;
    const t = Date.parse(`${v}T00:00:00Z`);
    if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== v) return null;
    return v;
};

export const oneOf = <T extends string>(list: readonly T[], v: unknown): T | null =>
    typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : null;

export const cleanText = (v: unknown, min: number, max: number): string | null => {
    if (typeof v !== 'string') return null;
    const s = v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
    return s.length >= min && s.length <= max ? s : null;
};

const MAX_TIME_ZONE = 64;
const MAX_ALIASES = 8;

export const cleanAliases = (v: unknown): string[] => {
    if (!Array.isArray(v)) return [];
    const out: string[] = [];
    for (const item of v) {
        const a = cleanText(item, 2, 30);
        if (a && !out.includes(a)) out.push(a);
        if (out.length >= MAX_ALIASES) break;
    }
    return out;
};

/**
 * The time columns/object read defensively. `fallbackPrecision` is the V1
 * `due_precision` (a V1 row, or a V2 row whose `time_precision` is unreadable).
 * exact needs a real date; any other precision never carries one; an end before
 * its start is dropped rather than shown backwards.
 */
export function parseMemoryTime(raw: {
    precision?: unknown; due_date?: unknown; window_start?: unknown; window_end?: unknown;
    text?: unknown; anchor_date?: unknown; time_zone?: unknown;
}, fallbackPrecision: unknown): MemoryTime {
    let precision: TimePrecision = oneOf(TIME_PRECISIONS, raw.precision) ?? oneOf(TIME_PRECISIONS, fallbackPrecision) ?? 'none';
    let dueDate = asIsoDay(raw.due_date);
    if (precision === 'exact' && !dueDate) precision = 'none';
    if (precision !== 'exact') dueDate = null;
    const start = asIsoDay(raw.window_start);
    let end = asIsoDay(raw.window_end);
    if (start && end && end < start) end = null;
    const zone = typeof raw.time_zone === 'string' && raw.time_zone.length > 0 && raw.time_zone.length <= MAX_TIME_ZONE ? raw.time_zone : null;
    return {
        precision,
        due_date: dueDate,
        window_start: precision === 'exact' || precision === 'none' ? null : start,
        window_end: precision === 'exact' || precision === 'none' ? null : end,
        text: raw.text == null ? null : cleanText(raw.text, 1, MAX_DUE_TEXT),
        anchor_date: asIsoDay(raw.anchor_date),
        time_zone: zone,
    };
}

/** The V1 `due_precision` a V2 time meaning mirrors to ('interval' reads as 'approximate' there). */
export const duePrecisionOf = (p: TimePrecision): MemoryDuePrecision => (p === 'interval' ? 'approximate' : p);

export function parseEvidence(raw: unknown): MemoryEvidence[] {
    if (!Array.isArray(raw)) return [];
    const out: MemoryEvidence[] = [];
    for (const item of raw.slice(0, 8)) {
        if (!isRecord(item)) continue;
        const source = oneOf(['turn', 'message'] as const, item.source);
        if (!source || typeof item.ref !== 'string' || typeof item.at !== 'string' || !Number.isFinite(Date.parse(item.at))) continue;
        out.push({ source, ref: item.ref, at: item.at });
    }
    return out;
}

/** The V2 half of an offer candidate, or null when it is not a usable V2 candidate. */
function parseCandidateV2(raw: Record<string, unknown>, base: MemoryCandidate): MemoryCandidate | null {
    const kind = oneOf(MEMORY_KINDS_V2, raw.kind);
    if (!kind) return null;
    const rawTime = isRecord(raw.time) ? raw.time : {};
    const time = parseMemoryTime({
        precision: rawTime.precision, due_date: rawTime.due_date, window_start: rawTime.window_start,
        window_end: rawTime.window_end, text: rawTime.text, anchor_date: rawTime.anchor_date, time_zone: rawTime.time_zone,
    }, 'none');
    const amountBasis = base.amount == null ? null : oneOf(AMOUNT_BASES, raw.amount_basis);
    return {
        ...base,
        kind,
        due_date: time.due_date,
        due_text: time.text,
        due_precision: duePrecisionOf(time.precision),
        v: 2,
        entity_key: cleanText(raw.entity_key, 1, 60) ?? base.subject.toLowerCase(),
        aliases: cleanAliases(raw.aliases),
        occurrence_key: raw.occurrence_key == null ? null : cleanText(raw.occurrence_key, 1, 40),
        intent_strength: oneOf(INTENT_STRENGTHS, raw.intent_strength),
        condition_text: raw.condition_text == null ? null : cleanText(raw.condition_text, 3, 120),
        reason_text: raw.reason_text == null ? null : cleanText(raw.reason_text, 3, 160),
        amount_basis: amountBasis,
        time,
        review_after: asIsoDay(raw.review_after),
    };
}

/**
 * A candidate the server offered, validated field by field. Anything off -> null
 * (no card). A candidate with `v: 2` may carry any V2 kind; without it only the
 * V1 kinds are accepted, exactly as before.
 */
export function parseMemoryCandidate(raw: unknown): MemoryCandidate | null {
    if (!isRecord(raw)) return null;
    const isV2 = raw.v === 2;
    const kind = isV2 ? oneOf(MEMORY_KINDS_V2, raw.kind) : oneOf(MEMORY_KINDS, raw.kind);
    const fact = cleanText(raw.fact, 3, MAX_FACT);
    const subject = cleanText(raw.subject, 1, MAX_SUBJECT);
    if (!kind || !fact || !subject) return null;

    let amount: number | null = null;
    if (raw.amount != null) {
        const n = typeof raw.amount === 'number' ? raw.amount : Number.NaN;
        if (!Number.isFinite(n) || n <= 0 || n > MAX_AMOUNT) return null;
        amount = n;
    }
    let currency: string | null = null;
    if (raw.currency_code != null) {
        if (typeof raw.currency_code !== 'string' || !/^[A-Z]{3}$/.test(raw.currency_code)) return null;
        currency = raw.currency_code;
    }
    // An amount with no currency is shown as "amount, no currency" never guessed;
    // a currency with no amount says nothing.
    if (amount == null) currency = null;

    let precision = oneOf(MEMORY_DUE_PRECISIONS, raw.due_precision) ?? 'none';
    let dueDate = raw.due_date == null ? null : asIsoDay(raw.due_date);
    // exact needs a real date; any other precision never carries one.
    if (precision === 'exact' && !dueDate) precision = 'none';
    if (precision !== 'exact') dueDate = null;
    const dueText = raw.due_text == null ? null : cleanText(raw.due_text, 1, MAX_DUE_TEXT);

    const recurrence = raw.recurrence == null ? null : oneOf(MEMORY_RECURRENCES, raw.recurrence);
    const certainty: MemoryCertainty = raw.certainty === 'tentative' ? 'tentative' : 'stated';

    const base: MemoryCandidate = {
        kind, fact, subject, amount, currency_code: currency,
        due_date: dueDate, due_text: dueText, due_precision: precision,
        recurrence, certainty,
    };
    return isV2 ? parseCandidateV2(raw, base) : base;
}

/** The exact object an offer is saved with: the V1 shape for V1, the server's V2 shape (`v: 2` + `time`) for V2. */
export function memoryCandidatePayload(c: MemoryCandidate): Record<string, unknown> {
    if (c.v !== 2 || !c.time) return c as unknown as Record<string, unknown>;
    return {
        v: 2,
        kind: c.kind, fact: c.fact, subject: c.subject,
        entity_key: c.entity_key ?? c.subject.toLowerCase(),
        aliases: c.aliases ?? [],
        occurrence_key: c.occurrence_key ?? null,
        intent_strength: c.intent_strength ?? null,
        condition_text: c.condition_text ?? null,
        reason_text: c.reason_text ?? null,
        amount: c.amount, currency_code: c.currency_code,
        amount_basis: c.amount_basis ?? null,
        time: c.time,
        recurrence: c.recurrence,
        certainty: c.certainty,
        review_after: c.review_after ?? null,
    };
}

export function parseRefs(raw: unknown): MemorySavedRef[] {
    if (!Array.isArray(raw)) return [];
    const out: MemorySavedRef[] = [];
    for (const item of raw.slice(0, MAX_REFS)) {
        if (!isRecord(item) || !isMemoryUuid(item.id)) continue;
        const fact = cleanText(item.fact, 1, MAX_FACT);
        if (!fact) continue;
        const revision = typeof item.revision === 'number' && Number.isInteger(item.revision) && item.revision >= 1
            ? item.revision : 1;
        const ref: MemorySavedRef = { id: item.id.toLowerCase(), fact, revision };
        const kind = oneOf(MEMORY_KINDS_V2, item.kind);
        if (kind) ref.kind = kind;
        if (item.outcome != null) ref.outcome = oneOf(MEMORY_OUTCOMES, item.outcome);
        out.push(ref);
    }
    return out;
}

const TURN_REF_RE = /^[A-Za-z0-9_:-]{8,80}$/;

function parseOffer(raw: unknown): MemoryOffer | null {
    if (!isRecord(raw) || typeof raw.turn_ref !== 'string' || !TURN_REF_RE.test(raw.turn_ref)) return null;
    const candidate = parseMemoryCandidate(raw.candidate);
    return candidate ? { turn_ref: raw.turn_ref, candidate } : null;
}

/** Server shapes: {scope:'one', memory_id, fact} | {scope:'all'}. Anything else -> no card. */
function parseForgetRequest(raw: unknown): MemoryForgetRequest | null {
    if (!isRecord(raw)) return null;
    if (raw.scope === 'all') return { ids: [], facts: [], all: true };
    if (raw.scope === 'one' && isMemoryUuid(raw.memory_id)) {
        const fact = cleanText(raw.fact, 1, MAX_FACT);
        return { ids: [raw.memory_id.toLowerCase()], facts: fact ? [fact] : [], all: false };
    }
    return null;
}

/**
 * Validate the envelope's `memory` block. Defensive by design: a malformed
 * block is ignored (null), never half-trusted. Unknown `state` degrades to
 * 'unavailable', which renders nothing. V2 additions (`full`, per-ref
 * `kind`/`outcome`) are optional: absent from an old server, ignored here.
 */
export function parseMemoryEnvelope(raw: unknown): MemoryEnvelope | null {
    if (!isRecord(raw)) return null;
    const state = oneOf(['on', 'off', 'undecided', 'paused', 'unavailable'] as const, raw.state) ?? 'unavailable';
    return {
        state,
        saved: parseRefs(raw.saved),
        updated: parseRefs(raw.updated),
        resolved: parseRefs(raw.resolved),
        conflicts: Array.isArray(raw.conflicts) ? raw.conflicts.filter(isMemoryUuid).slice(0, MAX_REFS) : [],
        paused: raw.paused === true,
        offer: parseOffer(raw.offer),
        forget_request: parseForgetRequest(raw.forget_request),
        write_failed: raw.write_failed === true,
        full: raw.full === true,
    };
}

export type MemoryNoticeKind = 'saved' | 'updated' | 'paid' | 'changed' | 'full' | 'failed' | 'paused';

/**
 * The one quiet line under a reply. Only a CONFIRMED write earns "saved",
 * "updated", "paid" or "changed": the arrays are the server's receipt, so an
 * empty array is never reported as saved, and a flag with no receipt says
 * nothing. One line per reply, in this order: full, failed, saved, updated,
 * resolved.
 *
 *  - `full` (the 200-active cap stopped a save) beats `write_failed`: the V2
 *    server sets both, and "Atlas memory is full" is the true, actionable
 *    line. It also beats a save in the same reply (a dropped save must not
 *    hide behind a "Saved" line).
 *  - `write_failed` beats everything else: a partly failed turn must not
 *    claim success.
 *  - Resolved: "paid" only when every resolved ref is paid (a V1 server sends
 *    no outcome = paid); fulfilled/cancelled/retracted/unrecognised read as
 *    "Updated in Atlas memory", never "paid".
 */
export function memoryNoticeKind(memory: MemoryEnvelope | null | undefined): MemoryNoticeKind | null {
    if (!memory) return null;
    if (memory.state === 'on' && memory.full) return 'full';
    if (memory.write_failed) return 'failed';
    if (memory.state === 'on') {
        if (memory.saved.length > 0) return 'saved';
        if (memory.updated.length > 0) return 'updated';
        if (memory.resolved.length > 0) {
            return memory.resolved.every((r) => r.outcome === undefined || r.outcome === 'paid') ? 'paid' : 'changed';
        }
    }
    if (memory.paused) return 'paused';
    return null;
}

/** How many things the "saved" line counts (1 = "Saved to Atlas memory"). */
export function memoryNoticeCount(memory: MemoryEnvelope | null | undefined): number {
    return memory && memoryNoticeKind(memory) === 'saved' ? memory.saved.length : 0;
}

/** The opt-in card shows only while the user has never decided. */
export function memoryOfferToShow(memory: MemoryEnvelope | null | undefined): MemoryOffer | null {
    return memory && memory.state === 'undecided' ? memory.offer : null;
}

/** True when the reply carries anything the chat should render for memory. */
export function memoryEnvelopeHasUi(memory: MemoryEnvelope | null | undefined): boolean {
    return memoryNoticeKind(memory) !== null
        || memoryOfferToShow(memory) !== null
        || (memory?.forget_request ?? null) !== null;
}

/** Drop the client-only memory block before an envelope is stored in chat_history. */
export function withoutMemory<T extends { memory?: unknown; memory_turn_ref?: unknown }>(envelope: T): Omit<T, 'memory' | 'memory_turn_ref'> {
    const { memory: _memory, memory_turn_ref: _ref, ...rest } = envelope;
    return rest;
}

// ── Turn refs (idempotency across a retry) ──────────────────────────────────

const MAX_TURN_REFS = 30;
const normalizeTurnKey = (text: string, scope?: string | null): string =>
    `${scope ?? ''}\u0000${text.replace(/\s+/g, ' ').trim()}`;

export interface TurnRefStore {
    /** The ref for this message: minted once, the SAME one on every retry of it. */
    refFor(messageText: string, scope?: string | null): string;
    /** The turn reached a final outcome: the next identical message is a new message with a new ref. */
    settle(messageText: string, scope?: string | null): void;
}

/**
 * One memory_turn_ref per user message. The server processes a ref at most once
 * and replays the stored result for a repeat, so a retry after a lost reply
 * can never save (or re-save a forgotten memory) twice.
 */
export function createTurnRefStore(mint: () => string): TurnRefStore {
    const refs = new Map<string, string>();
    return {
        refFor(messageText, scope) {
            const key = normalizeTurnKey(messageText, scope);
            const existing = refs.get(key);
            if (existing) return existing;
            const ref = mint();
            refs.set(key, ref);
            while (refs.size > MAX_TURN_REFS) {
                const oldest = refs.keys().next().value;
                if (oldest === undefined) break;
                refs.delete(oldest);
            }
            return ref;
        },
        settle(messageText, scope) {
            refs.delete(normalizeTurnKey(messageText, scope));
        },
    };
}

/** What a chat turn sends for memory. Only built for an eligible Atlas text turn. */
export interface MemoryTurnOptions {
    turnRef: string;
    conversationId?: string | null;
    focusMemoryId?: string | null;
}

/** The payload fields for a memory turn, omitting anything not a valid id. */
export function memoryPayloadFields(opts: MemoryTurnOptions): Record<string, string> {
    const out: Record<string, string> = { memory_turn_ref: opts.turnRef };
    if (isMemoryUuid(opts.conversationId)) out.conversation_id = opts.conversationId;
    if (isMemoryUuid(opts.focusMemoryId)) out.focus_memory_id = opts.focusMemoryId;
    return out;
}


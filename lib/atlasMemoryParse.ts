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

export const MEMORY_KINDS = ['commitment', 'saving_intention', 'circumstance', 'preference'] as const;
export type MemoryKind = typeof MEMORY_KINDS[number];
export const MEMORY_DUE_PRECISIONS = ['exact', 'month', 'approximate', 'none'] as const;
export type MemoryDuePrecision = typeof MEMORY_DUE_PRECISIONS[number];
export const MEMORY_RECURRENCES = ['one_off', 'weekly', 'monthly', 'yearly'] as const;
export type MemoryRecurrence = typeof MEMORY_RECURRENCES[number];
export type MemoryCertainty = 'stated' | 'tentative';

/** A memory the user can offer to save (opt-in card). */
export interface MemoryCandidate {
    kind: MemoryKind;
    fact: string;
    subject: string;
    amount: number | null;
    currency_code: string | null;
    due_date: string | null;
    due_text: string | null;
    due_precision: MemoryDuePrecision;
    recurrence: MemoryRecurrence | null;
    certainty: MemoryCertainty;
}

/** One saved row of public.atlas_memories, as the screen needs it. */
export interface MemoryRow {
    id: string;
    kind: MemoryKind;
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

const cleanText = (v: unknown, min: number, max: number): string | null => {
    if (typeof v !== 'string') return null;
    const s = v.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
    return s.length >= min && s.length <= max ? s : null;
};

/** A candidate the server offered, validated field by field. Anything off -> null (no card). */
export function parseMemoryCandidate(raw: unknown): MemoryCandidate | null {
    if (!isRecord(raw)) return null;
    const kind = oneOf(MEMORY_KINDS, raw.kind);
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

    return {
        kind, fact, subject, amount, currency_code: currency,
        due_date: dueDate, due_text: dueText, due_precision: precision,
        recurrence, certainty,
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
        out.push({ id: item.id.toLowerCase(), fact, revision });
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
 * 'unavailable', which renders nothing.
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
    };
}

export type MemoryNoticeKind = 'saved' | 'updated' | 'paid' | 'failed' | 'paused';

/**
 * The one quiet line under a reply. Only a CONFIRMED write earns "saved",
 * "updated" or "paid": the arrays are the server's receipt, so an empty array
 * is never reported as saved, and a flag with no receipt says nothing.
 * `write_failed` always wins: a partly failed turn must not claim success.
 */
export function memoryNoticeKind(memory: MemoryEnvelope | null | undefined): MemoryNoticeKind | null {
    if (!memory) return null;
    if (memory.write_failed) return 'failed';
    if (memory.state === 'on') {
        if (memory.saved.length > 0) return 'saved';
        if (memory.updated.length > 0) return 'updated';
        if (memory.resolved.length > 0) return 'paid';
    }
    if (memory.paused) return 'paused';
    return null;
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


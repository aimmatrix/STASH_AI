// supabase/functions/_shared/atlasMemoryV2.ts
// Atlas memory V2 glue (docs/atlas-memory/DESIGN-V2.md): the per-turn DB read
// (rows, settings, the verified recent-message window), the V1 projection the
// rest of the Atlas pipeline already understands, and the capture call. The
// semantics live in atlasMemoryExtract.ts (what to save) and
// atlasMemoryRecall.ts (what to bring up); this file only moves data.
//
// Same rules as V1: every query is filtered by the verified user id, any read
// failure degrades (state 'unavailable', or the current-message path when only
// the recent window failed), and no memory text or message text is logged.

import {
    attachMemoryToEnvelope, emptyMemoryEnvelope, isUuid, localDateIso, memoryCaptureEnabled, reconcileMemoryRows,
    type MemoryDb, type MemoryEnvelope, type MemoryKind, type MemoryRow, type MemoryState, type SelectedMemory,
} from './atlasMemory.ts';
import { memoryCaptureRulesV2, renderContextWindow } from './atlasMemoryExtract.ts';
import { MEMORY_RULES_V2, renderMemoryBlockV2 } from './atlasMemoryRecall.ts';
import {
    AMOUNT_BASES, INTENT_STRENGTHS, MEMORY_KINDS_V1_SAFE, MEMORY_KINDS_V2, MEMORY_OUTCOMES, REASON_CODES, TIME_PRECISIONS, V2_BOUNDS,
    type ApplyTurnResultV2, type ContextMessage, type EvidenceRef, type MemoryEnvelopeV2, type MemoryRefV2,
    type MemoryRowV2, type SanitizedMemoryOpsV2, type SelectionResultV2, type TimeMeaning,
} from './atlasMemoryV2Types.ts';

export const MEMORY_COLUMNS_V2 = [
    'id', 'schema_version', 'kind', 'fact', 'subject', 'entity_key', 'aliases', 'occurrence_key', 'intent_strength',
    'condition_text', 'reason_text', 'amount', 'currency_code', 'amount_basis', 'due_date', 'due_text', 'due_precision',
    'time_precision', 'window_start', 'window_end', 'time_anchor_date', 'time_zone', 'recurrence', 'certainty', 'status',
    'outcome', 'revision', 'asserted_at', 'confirmed_at', 'review_after', 'evidence', 'reason_codes', 'linked_record_kind',
    'linked_record_id', 'suggestion_dismissed_at', 'callback_suppressed_at', 'last_callback_at', 'created_at', 'updated_at',
].join(', ');

function oneOf<T extends string>(values: readonly T[], v: unknown): T | null {
    return typeof v === 'string' && (values as readonly string[]).includes(v) ? v as T : null;
}
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
const day = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : null);

/** The normalised subject a V1 row stands for (its entity_key before the migration backfills one). */
export function entityKeyFor(subject: string): string {
    return String(subject ?? '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu, ' ').trim().slice(0, 60);
}

/** One atlas_memories row as V2 sees it. A V1 row keeps unknowns unknown (no strength, no provenance). */
export function toRowV2(r: Record<string, unknown>): MemoryRowV2 {
    const v1Precision = oneOf(['exact', 'month', 'approximate', 'none'] as const, r.due_precision) ?? 'none';
    const precision = oneOf(TIME_PRECISIONS, r.time_precision) ?? v1Precision;
    const time: TimeMeaning = {
        precision,
        due_date: precision === 'exact' ? day(r.due_date) : null,
        window_start: day(r.window_start),
        window_end: day(r.window_end),
        text: str(r.due_text),
        anchor_date: day(r.time_anchor_date),
        time_zone: str(r.time_zone),
    };
    const evidence: EvidenceRef[] = Array.isArray(r.evidence)
        ? (r.evidence as Record<string, unknown>[]).filter((e) => e && (e.source === 'turn' || e.source === 'message') && typeof e.ref === 'string' && typeof e.at === 'string')
            .slice(0, V2_BOUNDS.evidenceMax).map((e) => ({ source: e.source as EvidenceRef['source'], ref: String(e.ref), at: String(e.at) }))
        : [];
    const subject = String(r.subject ?? '');
    return {
        id: String(r.id),
        schema_version: Number(r.schema_version) === 2 ? 2 : 1,
        kind: oneOf(MEMORY_KINDS_V2, r.kind) ?? 'circumstance',
        fact: String(r.fact ?? ''),
        subject,
        entity_key: str(r.entity_key) ?? entityKeyFor(subject),
        aliases: Array.isArray(r.aliases) ? (r.aliases as unknown[]).filter((a): a is string => typeof a === 'string').slice(0, V2_BOUNDS.aliasesMax) : [],
        occurrence_key: str(r.occurrence_key),
        intent_strength: oneOf(INTENT_STRENGTHS, r.intent_strength),
        condition_text: str(r.condition_text),
        reason_text: str(r.reason_text),
        amount: r.amount == null ? null : Number(r.amount),
        currency_code: str(r.currency_code),
        amount_basis: oneOf(AMOUNT_BASES, r.amount_basis),
        time,
        recurrence: oneOf(['one_off', 'weekly', 'monthly', 'yearly'] as const, r.recurrence),
        certainty: r.certainty === 'tentative' ? 'tentative' : 'stated',
        status: r.status === 'resolved' ? 'resolved' : 'active',
        outcome: oneOf(MEMORY_OUTCOMES, r.outcome),
        revision: Number(r.revision ?? 1),
        asserted_at: str(r.asserted_at),
        confirmed_at: str(r.confirmed_at),
        review_after: day(r.review_after),
        evidence,
        reason_codes: Array.isArray(r.reason_codes) ? (r.reason_codes as unknown[]).map((c) => oneOf(REASON_CODES, c)).filter((c): c is NonNullable<typeof c> => c != null).slice(0, V2_BOUNDS.reasonCodesMax) : [],
        linked_record_kind: r.linked_record_kind === 'goal' || r.linked_record_kind === 'planned_cashflow' ? r.linked_record_kind : null,
        linked_record_id: str(r.linked_record_id),
        suggestion_dismissed_at: str(r.suggestion_dismissed_at),
        callback_suppressed_at: str(r.callback_suppressed_at),
        last_callback_at: str(r.last_callback_at),
        created_at: str(r.created_at),
        updated_at: str(r.updated_at),
    };
}

/**
 * The V1 shape of a V2 row, for the parts of the pipeline that predate V2
 * (proposal linking, LINKED/POSSIBLY_RECORDED reconciliation, the commitment
 * note). V2-only kinds read as 'circumstance' there, which only ever means
 * "no proposal, no commitment note".
 */
export function projectV1(row: MemoryRowV2): MemoryRow {
    const t = row.time;
    const precision = t.precision === 'interval' ? 'approximate' : t.precision;
    const kind: MemoryKind = row.kind === 'intention' || row.kind === 'pattern' ? 'circumstance' : row.kind;
    return {
        id: row.id, kind, fact: row.fact, subject: row.subject, amount: row.amount, currency_code: row.currency_code,
        due_date: precision === 'exact' ? t.due_date : null,
        due_text: precision === 'none' ? null : t.text,
        due_precision: precision === 'exact' && !t.due_date ? 'none' : precision,
        recurrence: row.recurrence, certainty: row.certainty, status: row.status, revision: row.revision,
        linked_record_kind: row.linked_record_kind, linked_record_id: row.linked_record_id,
        suggestion_dismissed_at: row.suggestion_dismissed_at, created_at: row.created_at, updated_at: row.updated_at,
        linked_record: row.linked_record, possibly_recorded: row.possibly_recorded,
    };
}

// ── The verified recent-message window ───────────────────────────────────────

/** The text a chat_history row shows: assistant rows may hold the JSON envelope. */
function displayText(role: 'user' | 'assistant', content: unknown): string {
    const raw = typeof content === 'string' ? content : '';
    if (role === 'assistant' && raw.trimStart().startsWith('{')) {
        try {
            const env = JSON.parse(raw) as Record<string, unknown>;
            if (typeof env.text_reply === 'string') return env.text_reply;
        } catch { /* plain text */ }
    }
    return raw;
}

const foldMsg = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * Up to six earlier messages of THIS conversation, oldest first, labelled
 * u1../a1.. for the model. Only rows after the context floor (enable, disable,
 * forget, clear-all) and not in the future. The current message, if the client
 * already stored it, is skipped. Rows are user-inserted, so only USER rows are
 * marked as evidence (they are the user's own words); assistant rows only
 * disambiguate.
 */
export function contextWindowFrom(
    rows: readonly Record<string, unknown>[],
    o: { currentMessage: string; floorAt: string | null; nowIso: string },
): ContextMessage[] {
    const floor = o.floorAt ? Date.parse(o.floorAt) : -Infinity;
    const now = Date.parse(o.nowIso);
    const current = foldMsg(o.currentMessage);
    const kept: { role: 'user' | 'assistant'; id: string; text: string; at: string }[] = [];
    let skippedCurrent = false;
    // rows arrive newest first
    for (const r of rows) {
        const role = r.role === 'user' ? 'user' : r.role === 'assistant' || r.role === 'model' ? 'assistant' : null;
        const at = typeof r.created_at === 'string' ? r.created_at : null;
        if (!role || !at || typeof r.id !== 'string') continue;
        const t = Date.parse(at);
        if (!Number.isFinite(t) || t <= floor || t > now + 60_000) continue;
        const text = displayText(role, r.content).replace(/\s+/g, ' ').trim().slice(0, 1200);
        if (!text) continue;
        if (!skippedCurrent && role === 'user' && kept.length === 0 && foldMsg(text) === current) { skippedCurrent = true; continue; }
        kept.push({ role, id: r.id, text, at });
        if (kept.length >= V2_BOUNDS.contextMessages) break;
    }
    kept.reverse();
    let u = 0;
    let a = 0;
    return kept.map((m) => ({
        label: m.role === 'user' ? `u${++u}` : `a${++a}`,
        role: m.role,
        id: m.id,
        text: m.text,
        at: m.at,
        verified: m.role === 'user',
    }));
}

// ── Per-turn read ────────────────────────────────────────────────────────────

export interface MemoryContextV2 {
    state: MemoryState;
    generation: number;
    rows: MemoryRowV2[];
    offerDismissed: boolean;
    conversationId: string | null;
    focusId: string | null;
    contextFloorAt: string | null;
    recent: ContextMessage[];
    rowCount: number;
    autoLinked: number;
}

const unavailableV2 = (): MemoryContextV2 => ({
    state: 'unavailable', generation: 0, rows: [], offerDismissed: false, conversationId: null, focusId: null,
    contextFloorAt: null, recent: [], rowCount: 0, autoLinked: 0,
});

/** Postgres "undefined column/function": the V2 migration is not applied, so the caller uses V1. */
function isSchemaMissing(err: { code?: string } | null | undefined): boolean {
    return !!err && (err.code === '42703' || err.code === '42883' || err.code === 'PGRST204' || err.code === 'PGRST202');
}

/**
 * The V2 memory read for one turn. Returns null when the V2 schema is not in
 * the database yet (the proxy then runs the V1 path unchanged); otherwise a
 * context whose state is 'unavailable' on any failure.
 */
export async function loadMemoryContextV2(
    db: MemoryDb,
    a: { userId: string; conversationId: string | null; focusMemoryId: string | null; currentMessage: string; nowIso: string },
): Promise<MemoryContextV2 | null> {
    try {
        const settingsRes = await db.from('atlas_memory_settings')
            .select('enabled, generation, offer_dismissed_at, context_floor_at').eq('user_id', a.userId).maybeSingle();
        if (isSchemaMissing(settingsRes.error)) return null;
        if (settingsRes.error) return unavailableV2();
        const s = settingsRes.data as { enabled?: boolean | null; generation?: number; offer_dismissed_at?: string | null; context_floor_at?: string | null } | null;
        const base = { ...unavailableV2(), generation: Number(s?.generation ?? 0), offerDismissed: !!s?.offer_dismissed_at, contextFloorAt: s?.context_floor_at ?? null };
        if (s?.enabled == null) return { ...base, state: 'undecided' };
        if (s.enabled === false) return { ...base, state: 'off' };

        const wantConversation = isUuid(a.conversationId);
        const wantFocus = isUuid(a.focusMemoryId);
        const none = Promise.resolve({ data: null, error: null });
        const [convRes, optoutRes, activeRes, focusRes, historyRes] = await Promise.all([
            wantConversation ? db.from('conversations').select('id').eq('id', a.conversationId).eq('user_id', a.userId).maybeSingle() : none,
            wantConversation ? db.from('atlas_memory_conversation_optouts').select('conversation_id').eq('user_id', a.userId).eq('conversation_id', a.conversationId).maybeSingle() : none,
            db.from('atlas_memories').select(MEMORY_COLUMNS_V2).eq('user_id', a.userId).eq('status', 'active').order('updated_at', { ascending: false }).limit(V2_BOUNDS.activeCap),
            wantFocus ? db.from('atlas_memories').select(MEMORY_COLUMNS_V2).eq('id', a.focusMemoryId).eq('user_id', a.userId).maybeSingle() : none,
            wantConversation
                ? Promise.resolve(db.from('chat_history').select('id, role, content, created_at').eq('user_id', a.userId).eq('conversation_id', a.conversationId)
                    .order('created_at', { ascending: false }).limit(V2_BOUNDS.contextMessages + 2)).catch(() => ({ data: null, error: { code: 'fetch' } }))
                : none,
        ]);
        if (isSchemaMissing(activeRes.error)) return null;
        if (convRes.error || optoutRes.error || activeRes.error || focusRes.error) return unavailableV2();

        const conversationId = wantConversation && convRes.data ? String(a.conversationId) : null;
        const paused = conversationId != null && !!optoutRes.data;
        const rows = (Array.isArray(activeRes.data) ? activeRes.data as Record<string, unknown>[] : []).map(toRowV2);
        let focusId: string | null = null;
        if (focusRes.data) {
            const focus = toRowV2(focusRes.data as Record<string, unknown>);
            focusId = focus.id;
            if (!rows.some((r) => r.id === focus.id)) rows.push(focus);
        }
        // The recent window is optional: a failed read is the current-message path.
        const recent = conversationId && !historyRes.error && Array.isArray(historyRes.data)
            ? contextWindowFrom(historyRes.data as Record<string, unknown>[], { currentMessage: a.currentMessage, floorAt: base.contextFloorAt, nowIso: a.nowIso })
            : [];

        // Linked-record snapshots and "already in Stash?" run on the V1 projection, then copy back.
        const projected = rows.map(projectV1);
        const autoLinked = await reconcileMemoryRows(db, a.userId, projected);
        projected.forEach((p, i) => {
            rows[i].linked_record_kind = p.linked_record_kind;
            rows[i].linked_record_id = p.linked_record_id;
            rows[i].linked_record = p.linked_record ?? null;
            rows[i].possibly_recorded = p.possibly_recorded ?? null;
        });

        return {
            ...base, state: paused ? 'paused' : 'on', rows, conversationId, focusId, recent, rowCount: rows.length, autoLinked,
        };
    } catch {
        return unavailableV2();
    }
}

/** The user's local day for memory, from user signals or the profile zone. */
export function memoryToday(nowMs: number, zone: string | null): string {
    return localDateIso(nowMs, zone);
}

// ── Capture ──────────────────────────────────────────────────────────────────

function refsV2(v: unknown): MemoryRefV2[] {
    if (!Array.isArray(v)) return [];
    return (v as Record<string, unknown>[]).filter((e) => e && typeof e.id === 'string').map((e) => ({
        id: String(e.id),
        fact: typeof e.fact === 'string' ? e.fact : '',
        revision: Number(e.revision ?? 1),
        ...(oneOf(MEMORY_KINDS_V2, e.kind) ? { kind: oneOf(MEMORY_KINDS_V2, e.kind)! } : {}),
        ...(e.outcome !== undefined ? { outcome: oneOf(MEMORY_OUTCOMES, e.outcome) } : {}),
    }));
}

export interface CaptureArgsV2 {
    userId: string;
    turnRef: string;
    generation: number;
    conversationId: string | null;
    state: MemoryState;
    offerDismissed: boolean;
    sanitized: SanitizedMemoryOpsV2;
    turnStartedAt: string;
}

/**
 * Validated V2 ops → the `memory` envelope (V1 shape + `full`). 'undecided'
 * gets an offer for the first save and writes nothing; 'on'/'paused' make one
 * atlas_memory_apply_turn_v2 call. A failed write is write_failed, never an
 * error; no Postgres message is copied anywhere.
 */
export async function runMemoryCaptureV2(db: MemoryDb, a: CaptureArgsV2): Promise<MemoryEnvelopeV2> {
    const memory: MemoryEnvelopeV2 = { ...emptyMemoryEnvelope(a.state), offer: null, forget_request: a.sanitized.forget };
    if (a.state === 'undecided') {
        const save = a.sanitized.ops.find((o) => o.op === 'save');
        if (save && !a.offerDismissed) {
            const { op: _op, evidence: _e, reason_codes: _r, ...candidate } = save;
            memory.offer = { turn_ref: a.turnRef, candidate: { ...candidate, v: 2 } };
        }
        return memory;
    }
    const ops = a.state === 'paused' ? a.sanitized.ops.filter((o) => o.op !== 'save' && o.op !== 'pause_conversation') : a.sanitized.ops;
    if ((a.state !== 'on' && a.state !== 'paused') || ops.length === 0) return memory;
    const contentOps = ops.filter((o) => o.op !== 'note_callback').length;
    try {
        const { data, error } = await db.rpc('atlas_memory_apply_turn_v2', {
            p_user_id: a.userId,
            p_turn_ref: a.turnRef,
            p_generation: a.generation,
            p_conversation_id: a.conversationId,
            p_ops: ops,
            p_turn_started_at: a.turnStartedAt,
        });
        if (error || !data || typeof data !== 'object') {
            // A note_callback-only turn failing is bookkeeping, not a failed save.
            memory.write_failed = contentOps > 0;
            return memory;
        }
        const r = data as Partial<ApplyTurnResultV2> & Record<string, unknown>;
        if (r.rejected === 'disabled') { memory.state = 'off'; return memory; }
        if (a.state === 'paused') { memory.state = 'paused'; memory.paused = true; }
        if (r.rejected === 'stale') return memory;
        memory.saved = refsV2(r.saved);
        memory.updated = refsV2(r.updated);
        memory.resolved = refsV2(r.resolved);
        memory.conflicts = Array.isArray(r.conflicts) ? (r.conflicts as unknown[]).filter((c): c is string => typeof c === 'string') : [];
        if (r.paused === true) { memory.paused = true; memory.state = 'paused'; }
        if (r.full === true) { memory.full = true; memory.write_failed = true; }
    } catch {
        memory.write_failed = contentOps > 0;
    }
    return memory;
}

/** A V2 envelope for a memory.v1-only client: the V1 keys only. */
export function toV1Envelope(m: MemoryEnvelopeV2): MemoryEnvelope {
    const strip = (rs: MemoryRefV2[]) => rs.map(({ id, fact, revision }) => ({ id, fact, revision }));
    return {
        state: m.state, saved: strip(m.saved), updated: strip(m.updated), resolved: strip(m.resolved), conflicts: m.conflicts,
        paused: m.paused, offer: m.offer ? v1Offer(m.offer) : null, forget_request: m.forget_request, write_failed: m.write_failed,
    };
}

/** The opt-in candidate in the exact V1 shape atlas_memory_save_from_offer takes; null for a V2-only kind. */
function v1Offer(offer: NonNullable<MemoryEnvelopeV2['offer']>): MemoryEnvelope['offer'] {
    const c = offer.candidate as Partial<MemoryRowV2> & { time?: TimeMeaning };
    if (!c.kind || !MEMORY_KINDS_V1_SAFE.includes(c.kind) || !c.time) return null;
    const v1 = projectV1({ ...(c as MemoryRowV2), id: '', status: 'active', revision: 1 });
    return {
        turn_ref: offer.turn_ref,
        candidate: {
            kind: v1.kind, fact: v1.fact, subject: v1.subject, amount: v1.amount, currency_code: v1.currency_code,
            due_date: v1.due_date, due_text: v1.due_text, due_precision: v1.due_precision, recurrence: v1.recurrence, certainty: v1.certainty,
        },
    };
}

// ── Prompt section ───────────────────────────────────────────────────────────

/** What derive hands the prompt builder for a V2 turn. */
export interface AtlasMemoryDerivedV2 {
    selection: SelectionResultV2;
    recent: ContextMessage[];
    timeZone: string | null;
    nowIso: string;
    v2Client: boolean;
}

/**
 * Everything memory adds to the Atlas text prompt on a V2 turn: the reply rules,
 * the fenced memory block, the capture instructions (state on/undecided/paused)
 * and the verified recent-message window the capture may cite.
 */
export function renderMemoryPromptSectionV2(v2: AtlasMemoryDerivedV2, state: MemoryState, todayIso: string): string {
    const parts = [MEMORY_RULES_V2, renderMemoryBlockV2(v2.selection, state)];
    if (memoryCaptureEnabled(state)) {
        const window = renderContextWindow(v2.recent);
        if (window) parts.push(window);
        parts.push(memoryCaptureRulesV2({
            todayIso, timeZone: v2.timeZone, allowSave: state !== 'paused', v2Client: v2.v2Client, hasContext: window.length > 0,
        }));
    }
    return `\n\n${parts.join('\n\n')}`;
}

/** The V1-shaped selected rows (flags and the V2 line kept) for proposal linking and the finaliser. */
export function selectedAsV1(sel: SelectionResultV2): SelectedMemory[] {
    return sel.selected.map((s) => ({ ...projectV1(s), flags: s.flags, line: s.line }));
}

/** Puts the V2 `memory` on a finalised envelope, removes the model-only fields and guards the reply text. */
export function attachMemoryToEnvelopeV2(envelopeJson: string, memory: MemoryEnvelopeV2, v2Client: boolean): string {
    const out = attachMemoryToEnvelope(envelopeJson, v2Client ? memory as unknown as MemoryEnvelope : toV1Envelope(memory));
    try {
        const env = JSON.parse(out) as Record<string, unknown>;
        if (!env || typeof env !== 'object' || Array.isArray(env)) return out;
        delete env.memory_no_save;
        delete env.memory_callback_id;
        return JSON.stringify(env);
    } catch {
        return out;
    }
}

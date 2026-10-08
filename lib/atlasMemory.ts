// lib/atlasMemory.ts
//
// Client half of "Atlas memory" V1 (docs/atlas-memory/DESIGN.md).
//
// Memory is what the user TOLD Atlas. Stash records stay authoritative; nothing
// here changes a balance, a goal or a bill. Every control in this module works
// without an AI call or a chat quota: reads go straight to the tables (RLS
// scopes them to the caller) and writes go through the SECURITY DEFINER RPCs.
//
// Privacy: memory text is the user's own financial detail. Nothing in this file
// logs, reports or tracks it. Errors are swallowed into plain results; callers
// show a fixed sentence, never the server message.

import { DeviceEventEmitter } from 'react-native';
import { supabase } from './supabase';
import { fillTokens, getActiveTranslationLanguage, translateUiString } from './i18n/translationStore';
import {
    MEMORY_DUE_PRECISIONS,
    MEMORY_KINDS,
    MEMORY_RECURRENCES,
    ISO_DAY_RE,
    asIsoDay,
    isMemoryUuid,
    isRecord,
    oneOf,
    parseRefs,
    type MemoryCandidate,
    type MemoryRow,
    type MemorySavedRef,
    type MemorySettings,
} from './atlasMemoryParse';

export * from './atlasMemoryParse';

// ── Change event ────────────────────────────────────────────────────────────

export const MEMORIES_CHANGED_EVENT = 'atlas-memories:changed';

export function emitMemoriesChanged(): void {
    DeviceEventEmitter.emit(MEMORIES_CHANGED_EVENT);
}

export function subscribeMemoriesChanged(cb: () => void): () => void {
    const sub = DeviceEventEmitter.addListener(MEMORIES_CHANGED_EVENT, cb);
    return () => sub.remove();
}

// ── Reads ───────────────────────────────────────────────────────────────────

const MEMORY_COLUMNS =
    'id,kind,fact,subject,amount,currency_code,due_date,due_text,due_precision,recurrence,certainty,'
    + 'status,resolved_at,revision,source_conversation_id,linked_record_kind,linked_record_id,'
    + 'suggestion_dismissed_at,created_at,updated_at';

function toRow(raw: unknown): MemoryRow | null {
    if (!isRecord(raw) || !isMemoryUuid(raw.id)) return null;
    const kind = oneOf(MEMORY_KINDS, raw.kind);
    const fact = typeof raw.fact === 'string' && raw.fact.trim() ? raw.fact.trim() : null;
    if (!kind || !fact) return null;
    const amountNum = raw.amount == null ? null : Number(raw.amount);
    const linkedKind = raw.linked_record_kind === 'goal' || raw.linked_record_kind === 'planned_cashflow'
        ? raw.linked_record_kind : null;
    return {
        id: raw.id,
        kind,
        fact,
        subject: typeof raw.subject === 'string' ? raw.subject : '',
        amount: amountNum != null && Number.isFinite(amountNum) && amountNum > 0 ? amountNum : null,
        currency_code: typeof raw.currency_code === 'string' && /^[A-Z]{3}$/.test(raw.currency_code) ? raw.currency_code : null,
        due_date: asIsoDay(raw.due_date),
        due_text: typeof raw.due_text === 'string' && raw.due_text.trim() ? raw.due_text.trim() : null,
        due_precision: oneOf(MEMORY_DUE_PRECISIONS, raw.due_precision) ?? 'none',
        recurrence: oneOf(MEMORY_RECURRENCES, raw.recurrence),
        certainty: raw.certainty === 'tentative' ? 'tentative' : 'stated',
        status: raw.status === 'resolved' ? 'resolved' : 'active',
        resolved_at: typeof raw.resolved_at === 'string' ? raw.resolved_at : null,
        revision: typeof raw.revision === 'number' && raw.revision >= 1 ? raw.revision : 1,
        source_conversation_id: isMemoryUuid(raw.source_conversation_id) ? raw.source_conversation_id : null,
        linked_record_kind: linkedKind,
        linked_record_id: isMemoryUuid(raw.linked_record_id) ? raw.linked_record_id : null,
        suggestion_dismissed_at: typeof raw.suggestion_dismissed_at === 'string' ? raw.suggestion_dismissed_at : null,
        created_at: typeof raw.created_at === 'string' ? raw.created_at : '',
        updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : '',
    };
}

/** The caller's memories, newest change first. THROWS on any failure: an error is not an empty list. */
export async function fetchMemories(): Promise<MemoryRow[]> {
    const { data, error } = await supabase
        .from('atlas_memories')
        .select(MEMORY_COLUMNS)
        .order('updated_at', { ascending: false })
        .limit(200);
    if (error) throw new Error('memory_read_failed');
    return (Array.isArray(data) ? data : []).map(toRow).filter((r): r is MemoryRow => r !== null);
}

/** How many memories the caller has (RLS scoped). THROWS on failure. */
export async function countMemories(): Promise<number> {
    const { count, error } = await supabase
        .from('atlas_memories')
        .select('id', { count: 'exact', head: true });
    if (error || typeof count !== 'number') throw new Error('memory_count_failed');
    return count;
}

/** One of the caller's memories (RLS scopes it). null when it is gone; THROWS when the read fails. */
export async function fetchMemoryById(id: string): Promise<MemoryRow | null> {
    if (!isMemoryUuid(id)) return null;
    const { data, error } = await supabase
        .from('atlas_memories')
        .select(MEMORY_COLUMNS)
        .eq('id', id)
        .maybeSingle();
    if (error) throw new Error('memory_read_failed');
    return toRow(data);
}

/** No row = the user never decided. THROWS on failure so "unknown" is never shown as "off". */
export async function fetchMemorySettings(): Promise<MemorySettings> {
    const { data, error } = await supabase
        .from('atlas_memory_settings')
        .select('enabled,offer_dismissed_at')
        .maybeSingle();
    if (error) throw new Error('memory_settings_read_failed');
    const row = isRecord(data) ? data : null;
    return {
        enabled: typeof row?.enabled === 'boolean' ? row.enabled : null,
        offerDismissed: typeof row?.offer_dismissed_at === 'string',
    };
}

// ── Writes (RPCs) ───────────────────────────────────────────────────────────

export type RpcResult<T = Record<string, never>> = ({ ok: true } & T) | { ok: false };

async function callRpc(name: string, args?: Record<string, unknown>): Promise<{ ok: true; data: unknown } | { ok: false }> {
    try {
        const { data, error } = args ? await supabase.rpc(name, args) : await supabase.rpc(name);
        if (error) return { ok: false };
        return { ok: true, data };
    } catch {
        return { ok: false };
    }
}

const firstRow = (data: unknown): unknown => (Array.isArray(data) ? data[0] : data);

/** Turn memory on or off. ok only when the server confirms the state we asked for. */
export async function setMemoryEnabled(enabled: boolean): Promise<RpcResult<{ enabled: boolean }>> {
    const res = await callRpc('atlas_memory_set_enabled', { p_enabled: enabled });
    if (!res.ok) return { ok: false };
    const row = firstRow(res.data);
    if (!isRecord(row) || row.enabled !== enabled) return { ok: false };
    emitMemoriesChanged();
    return { ok: true, enabled };
}

export async function dismissMemoryOffer(): Promise<boolean> {
    return (await callRpc('atlas_memory_dismiss_offer')).ok;
}

/** Save the offered memory. ok only when the server returns at least one saved row. */
export async function saveMemoryFromOffer(
    turnRef: string,
    candidate: MemoryCandidate,
    conversationId?: string | null,
): Promise<RpcResult<{ saved: MemorySavedRef[] }>> {
    const res = await callRpc('atlas_memory_save_from_offer', {
        p_turn_ref: turnRef,
        p_candidate: candidate,
        // Lets Profile say "From an Atlas chat". Only a real uuid is sent.
        ...(isMemoryUuid(conversationId) ? { p_conversation_id: conversationId } : {}),
    });
    if (!res.ok) return { ok: false };
    const row = firstRow(res.data);
    const saved = isRecord(row) ? parseRefs(row.saved) : [];
    if (saved.length === 0) return { ok: false };
    emitMemoriesChanged();
    return { ok: true, saved };
}

/** Hard-delete one memory. true only when the server says a row was deleted. */
export async function forgetMemory(id: string): Promise<boolean> {
    if (!isMemoryUuid(id)) return false;
    const res = await callRpc('atlas_memory_forget', { p_memory_id: id });
    const ok = res.ok && res.data === true;
    if (ok) emitMemoriesChanged();
    return ok;
}

/**
 * Forget with a safety net: `atlas_memory_forget` answers false both for a
 * failure and for a row that is already gone (deleted on another screen or a
 * retry). On false, look the row up: confirmed gone counts as forgotten; a row
 * still there, or a lookup that fails, does not.
 */
export async function forgetMemoryConfirmed(id: string): Promise<boolean> {
    if (await forgetMemory(id)) return true;
    try {
        if ((await fetchMemoryById(id)) === null) {
            emitMemoriesChanged();
            return true;
        }
    } catch { /* cannot tell: not forgotten */ }
    return false;
}

/** Delete every memory. ok carries the number removed. */
export async function clearAllMemories(): Promise<RpcResult<{ count: number }>> {
    const res = await callRpc('atlas_memory_clear_all');
    if (!res.ok) return { ok: false };
    const n = typeof res.data === 'number' ? res.data : Number(firstRow(res.data));
    if (!Number.isFinite(n) || n < 0) return { ok: false };
    emitMemoriesChanged();
    return { ok: true, count: n };
}

export async function dismissMemorySuggestion(id: string): Promise<boolean> {
    if (!isMemoryUuid(id)) return false;
    const ok = (await callRpc('atlas_memory_dismiss_suggestion', { p_memory_id: id })).ok;
    if (ok) emitMemoriesChanged();
    return ok;
}

export async function pauseMemoryInConversation(conversationId: string): Promise<boolean> {
    if (!isMemoryUuid(conversationId)) return false;
    return (await callRpc('atlas_memory_pause_conversation', { p_conversation_id: conversationId })).ok;
}

// ── Same-reply opt-in + proposal: linking the saved memory to the record ────
//
// When the opt-in card and an add_planned_bill / create_goal proposal sit under
// the SAME reply, the server could not link them (the memory did not exist yet
// when the proposal was built). The client joins them, in either order:
//  - opt-in first: the proposal's RPC action carries the saved memory_id;
//  - proposal first: its record id is kept, and once the memory is saved we call
//    atlas_memory_link_record. A failed link is silent and never claimed.

export type LinkedRecordKind = 'goal' | 'planned_cashflow';
const MAX_MESSAGE_LINKS = 100;
const savedMemoryByMessage = new Map<string, string>();
const recordByMessage = new Map<string, { kind: LinkedRecordKind; recordId: string }>();

function boundedSet<V>(map: Map<string, V>, key: string, value: V): void {
    map.delete(key);
    map.set(key, value);
    while (map.size > MAX_MESSAGE_LINKS) {
        const oldest = map.keys().next().value;
        if (oldest === undefined) break;
        map.delete(oldest);
    }
}

export const noteSavedMemoryForMessage = (messageKey: string, memoryId: string): void => boundedSet(savedMemoryByMessage, messageKey, memoryId);
export const savedMemoryIdForMessage = (messageKey: string): string | null => savedMemoryByMessage.get(messageKey) ?? null;
export const noteRecordForMessage = (messageKey: string, kind: LinkedRecordKind, recordId: string): void => boundedSet(recordByMessage, messageKey, { kind, recordId });
export const recordForMessage = (messageKey: string): { kind: LinkedRecordKind; recordId: string } | null => recordByMessage.get(messageKey) ?? null;

/** Link a saved memory to the record created from it. true only when the server confirms. */
export async function linkMemoryRecord(memoryId: string, kind: LinkedRecordKind, recordId: string): Promise<boolean> {
    if (!isMemoryUuid(memoryId) || !isMemoryUuid(recordId)) return false;
    const ok = (await callRpc('atlas_memory_link_record', { p_memory_id: memoryId, p_kind: kind, p_record_id: recordId })).ok;
    if (ok) emitMemoriesChanged();
    return ok;
}

/** Tests only. */
export function __resetMessageLinksForTests(): void {
    savedMemoryByMessage.clear();
    recordByMessage.clear();
}

// ── Display helpers (pure) ──────────────────────────────────────────────────

/** "8 Oct" (or "8 Oct 2027" when not this year) for a stored timestamp or YYYY-MM-DD; '' if unreadable. */
export function memoryDayLabel(value: string | null | undefined, now: Date = new Date()): string {
    if (!value) return '';
    const iso = ISO_DAY_RE.test(value) ? `${value}T12:00:00` : value;
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return '';
    const sameYear = d.getFullYear() === now.getFullYear();
    try {
        return d.toLocaleDateString(getActiveTranslationLanguage(), {
            day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }),
        });
    } catch {
        return value.slice(0, 10);
    }
}

type DueFields = Pick<MemoryRow, 'due_date' | 'due_text' | 'due_precision'>;

/** The due line: the exact date, else the user's own words, else nothing. */
export function memoryDueLabel(row: DueFields): string {
    if (row.due_precision === 'exact' && row.due_date) return memoryDayLabel(row.due_date);
    return row.due_text ?? '';
}

/** "Saved 8 Oct", or "Updated 9 Oct" after a correction. */
export function memoryStampLabel(row: Pick<MemoryRow, 'revision' | 'created_at' | 'updated_at'>): string {
    if (row.revision > 1 && row.updated_at) {
        return fillTokens(translateUiString('Updated {date}'), { '{date}': memoryDayLabel(row.updated_at) });
    }
    return fillTokens(translateUiString('Saved {date}'), { '{date}': memoryDayLabel(row.created_at) });
}

/** The badge for a memory that already exists in Stash, or 'Paid'. null = no badge. */
export function memoryBadge(row: Pick<MemoryRow, 'status' | 'linked_record_kind'>): string | null {
    if (row.status === 'resolved') return translateUiString('Paid');
    if (row.linked_record_kind === 'goal') return translateUiString('In Stash as a goal');
    if (row.linked_record_kind === 'planned_cashflow') return translateUiString('In Stash as a planned bill');
    return null;
}

// ── Chat card outcomes (survive a row remount) ──────────────────────────────

export type MemoryCardOutcome = 'saved' | 'dismissed' | 'forgotten' | 'kept';
const MAX_OUTCOMES = 100;
const cardOutcomes = new Map<string, MemoryCardOutcome>();

export function getMemoryCardOutcome(key: string): MemoryCardOutcome | null {
    return cardOutcomes.get(key) ?? null;
}

export function setMemoryCardOutcome(key: string, outcome: MemoryCardOutcome): void {
    cardOutcomes.delete(key);
    cardOutcomes.set(key, outcome);
    while (cardOutcomes.size > MAX_OUTCOMES) {
        const oldest = cardOutcomes.keys().next().value;
        if (oldest === undefined) break;
        cardOutcomes.delete(oldest);
    }
}

/** Tests only. */
export function __resetMemoryCardOutcomesForTests(): void {
    cardOutcomes.clear();
}

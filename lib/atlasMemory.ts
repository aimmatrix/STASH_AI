// lib/atlasMemory.ts
//
// Client half of "Atlas memory" (docs/atlas-memory/DESIGN.md, DESIGN-V2.md).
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
import { formatIsolatedAmount } from './currencyBidi';
import { formatMoneyAnyCurrency, formatMoneyWholeAnyCurrency } from '../constants/Currencies';
import { dayNumberFromKey, localDayNumber } from '../utils/calendarDays';
import {
    AMOUNT_BASES,
    INTENT_STRENGTHS,
    MEMORY_DUE_PRECISIONS,
    MEMORY_KINDS_V2,
    MEMORY_OUTCOMES,
    MEMORY_RECURRENCES,
    ISO_DAY_RE,
    asIsoDay,
    cleanAliases,
    cleanText,
    isMemoryUuid,
    isRecord,
    memoryCandidatePayload,
    oneOf,
    parseEvidence,
    parseMemoryTime,
    parseRefs,
    type MemoryCandidate,
    type MemoryRow,
    type MemorySavedRef,
    type MemorySettings,
    type MemoryTime,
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

/** The V1 columns: what an old server has, and the floor every row is read with. */
const MEMORY_COLUMNS_V1 =
    'id,kind,fact,subject,amount,currency_code,due_date,due_text,due_precision,recurrence,certainty,'
    + 'status,resolved_at,revision,source_conversation_id,linked_record_kind,linked_record_id,'
    + 'suggestion_dismissed_at,created_at,updated_at';
/** V1 + the Atlas memory V2 columns (migration 20261010170000). */
const MEMORY_COLUMNS =
    `${MEMORY_COLUMNS_V1},schema_version,entity_key,aliases,occurrence_key,intent_strength,condition_text,`
    + 'reason_text,amount_basis,time_precision,window_start,window_end,time_anchor_date,time_zone,outcome,'
    + 'asserted_at,confirmed_at,review_after,evidence,reason_codes,callback_suppressed_at,last_callback_at';

/** Postgres undefined_column / PostgREST "column not in the schema cache": the server has no V2 columns yet. */
const isMissingColumnError = (error: unknown): boolean => {
    const code = isRecord(error) ? error.code : null;
    return code === '42703' || code === 'PGRST204';
};

/**
 * Read with the V2 column list; if (and only if) the server says a column does
 * not exist, read once more with the V1 list so an app update that lands before
 * the migration still shows the user their memories. Rows from that read are
 * legacy rows (no V2 columns). Any other error is a real failure.
 */
async function selectMemories<T extends { data: unknown; error: unknown }>(run: (columns: string) => PromiseLike<T>): Promise<T> {
    const first = await run(MEMORY_COLUMNS);
    if (first.error && isMissingColumnError(first.error)) return run(MEMORY_COLUMNS_V1);
    return first;
}

const nullableText = (v: unknown, min: number, max: number): string | null => cleanText(v, min, max);
const timestamp = (v: unknown): string | null => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null);

/**
 * One row, read defensively. A row is NEVER dropped for a value this build does
 * not know: an unknown kind becomes 'unknown' (listed generically); an unknown
 * strength / outcome / basis is omitted (null). Only a row with no usable id or
 * text is skipped, because there is nothing to show.
 */
function toRow(raw: unknown): MemoryRow | null {
    if (!isRecord(raw) || !isMemoryUuid(raw.id)) return null;
    const fact = typeof raw.fact === 'string' && raw.fact.trim() ? raw.fact.trim() : null;
    if (!fact) return null;
    const kind = oneOf(MEMORY_KINDS_V2, raw.kind) ?? 'unknown';
    const amountNum = raw.amount == null ? null : Number(raw.amount);
    const amount = amountNum != null && Number.isFinite(amountNum) && amountNum > 0 ? amountNum : null;
    const linkedKind = raw.linked_record_kind === 'goal' || raw.linked_record_kind === 'planned_cashflow'
        ? raw.linked_record_kind : null;
    const duePrecision = oneOf(MEMORY_DUE_PRECISIONS, raw.due_precision) ?? 'none';
    const subject = typeof raw.subject === 'string' ? raw.subject : '';
    return {
        id: raw.id,
        kind,
        fact,
        subject,
        amount,
        currency_code: typeof raw.currency_code === 'string' && /^[A-Z]{3}$/.test(raw.currency_code) ? raw.currency_code : null,
        due_date: asIsoDay(raw.due_date),
        due_text: typeof raw.due_text === 'string' && raw.due_text.trim() ? raw.due_text.trim() : null,
        due_precision: duePrecision,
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
        // V2. An old server (or a V1 row) sends none of these: every default is "unknown", never invented.
        schema_version: raw.schema_version === 2 ? 2 : 1,
        entity_key: typeof raw.entity_key === 'string' ? raw.entity_key : subject.toLowerCase(),
        aliases: cleanAliases(raw.aliases),
        occurrence_key: nullableText(raw.occurrence_key, 1, 40),
        intent_strength: oneOf(INTENT_STRENGTHS, raw.intent_strength),
        condition_text: nullableText(raw.condition_text, 3, 120),
        reason_text: nullableText(raw.reason_text, 3, 160),
        amount_basis: amount == null ? null : oneOf(AMOUNT_BASES, raw.amount_basis),
        time: parseMemoryTime({
            precision: raw.time_precision, due_date: raw.due_date, window_start: raw.window_start,
            window_end: raw.window_end, text: raw.due_text, anchor_date: raw.time_anchor_date, time_zone: raw.time_zone,
        }, raw.due_precision),
        outcome: oneOf(MEMORY_OUTCOMES, raw.outcome),
        asserted_at: timestamp(raw.asserted_at),
        confirmed_at: timestamp(raw.confirmed_at),
        review_after: asIsoDay(raw.review_after),
        evidence: parseEvidence(raw.evidence),
        callback_suppressed_at: timestamp(raw.callback_suppressed_at),
        last_callback_at: timestamp(raw.last_callback_at),
    };
}

/**
 * The caller's memories, newest change first. THROWS on any failure: an error
 * is not an empty list. The 500 cap is above the 200-ACTIVE cap so a full store
 * is never hidden behind newer resolved rows.
 */
export async function fetchMemories(): Promise<MemoryRow[]> {
    const { data, error } = await selectMemories((columns) => supabase
        .from('atlas_memories')
        .select(columns)
        .order('updated_at', { ascending: false })
        .limit(500));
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
    const { data, error } = await selectMemories((columns) => supabase
        .from('atlas_memories')
        .select(columns)
        .eq('id', id)
        .maybeSingle());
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
    // A V2 candidate (`v: 2`) goes to the V2 RPC in the server's V2 shape; anything else is the V1 path unchanged.
    const v2 = candidate.v === 2;
    const res = await callRpc(v2 ? 'atlas_memory_save_from_offer_v2' : 'atlas_memory_save_from_offer', {
        p_turn_ref: turnRef,
        p_candidate: v2 ? memoryCandidatePayload(candidate) : candidate,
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

/**
 * "Don't bring this up": Atlas keeps the memory and still uses it when it
 * helps, but never raises it on its own. A plain RPC: no AI call, no chat
 * quota. true only when the server did not refuse; never logs the memory.
 */
export async function setMemoryCallbacksSuppressed(id: string, suppressed: boolean): Promise<boolean> {
    if (!isMemoryUuid(id)) return false;
    const res = await callRpc('atlas_memory_suppress_callbacks', { p_memory_id: id, p_suppressed: suppressed });
    const ok = res.ok && res.data !== false;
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

const FULL_STORE_ACTIVE = 200;

/** A stored YYYY-MM-DD as a Date at 12:00 UTC: formatting it with timeZone 'UTC' can never slip a day, whatever the device zone. */
const utcNoon = (iso: string): Date => new Date(`${iso}T12:00:00Z`);

/** "8 Oct" (or "8 Oct 2027" when not this year) for a stored timestamp or YYYY-MM-DD; '' if unreadable. */
function dayLabelIn(value: string | null | undefined, locale: string, now: Date): string {
    if (!value) return '';
    const dateOnly = ISO_DAY_RE.test(value);
    const d = dateOnly ? utcNoon(value) : new Date(value);
    if (!Number.isFinite(d.getTime())) return '';
    const sameYear = (dateOnly ? d.getUTCFullYear() : d.getFullYear()) === now.getFullYear();
    try {
        return d.toLocaleDateString(locale, {
            day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }),
            ...(dateOnly ? { timeZone: 'UTC' } : {}),
        });
    } catch {
        return value.slice(0, 10);
    }
}

/** "8 Oct" (or "8 Oct 2027" when not this year) for a stored timestamp or YYYY-MM-DD; '' if unreadable. */
export function memoryDayLabel(value: string | null | undefined, now: Date = new Date()): string {
    return dayLabelIn(value, getActiveTranslationLanguage(), now);
}

type DueFields = Pick<MemoryRow, 'due_date' | 'due_text' | 'due_precision'>;

/** The due line: the exact date, else the user's own words, else nothing. */
export function memoryDueLabel(row: DueFields): string {
    if (row.due_precision === 'exact' && row.due_date) return memoryDayLabel(row.due_date);
    return row.due_text ?? '';
}

/** What a memory can be described from: a saved row, or an offer candidate dressed as one (`memoryFromCandidate`). */
export type DescribableMemory = Pick<MemoryRow, 'kind' | 'fact' | 'amount' | 'currency_code' | 'due_date' | 'due_text' | 'due_precision' | 'status' | 'linked_record_kind'>
    & Partial<Pick<MemoryRow, 'schema_version' | 'amount_basis' | 'intent_strength' | 'condition_text' | 'time' | 'outcome' | 'review_after'>>;

export interface MemoryDescription {
    title: string;
    /** "£2,000 · due 15 Nov". '' when there is nothing more to say. */
    detail: string;
    /** One quiet chip ("Considering", "Needs a check", "In Stash as a goal", "Paid"…), or null. */
    status: string | null;
}

/** An offer candidate as a describable, still-unsaved memory. */
export const memoryFromCandidate = (c: MemoryCandidate): DescribableMemory => ({
    kind: c.kind, fact: c.fact, amount: c.amount, currency_code: c.currency_code,
    due_date: c.due_date, due_text: c.due_text, due_precision: c.due_precision,
    status: 'active', linked_record_kind: null,
    schema_version: c.v === 2 ? 2 : 1,
    amount_basis: c.amount_basis ?? null, intent_strength: c.intent_strength ?? null,
    condition_text: c.condition_text ?? null, time: c.time, outcome: null, review_after: c.review_after ?? null,
});

/**
 * The amount as the user said it. A V2 row's whole amount reads "£2,000" (not
 * "£2,000.00": nobody says "two thousand pounds and no pence"); a legacy row
 * keeps the formatting V1 always showed.
 */
const amountText = (m: Pick<DescribableMemory, 'amount' | 'currency_code' | 'schema_version'>): string | null => {
    if (m.amount == null) return null;
    if (!m.currency_code) return m.amount.toLocaleString();
    const whole = m.schema_version === 2 && Number.isInteger(m.amount);
    return formatIsolatedAmount('', whole ? formatMoneyWholeAnyCurrency(m.amount, m.currency_code) : formatMoneyAnyCurrency(m.amount, m.currency_code));
};

// A preference or circumstance has no amount to be "not known": no line at all.
const amountMissingText = (kind: DescribableMemory['kind']): string | null =>
    kind === 'commitment' || kind === 'saving_intention' ? translateUiString('Amount not known') : null;

const monthYear = (iso: string, locale: string): string =>
    utcNoon(iso).toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthOnly = (iso: string, locale: string): string =>
    utcNoon(iso).toLocaleDateString(locale, { month: 'long', timeZone: 'UTC' });
const lastDayOfMonth = (iso: string): string => {
    const [y, m] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

/**
 * The time line, read from the STORED window / anchor fields only. Nothing
 * here looks at today (except to drop the year from a day label): "next month"
 * said in October stays "November 2026" when opened in December.
 */
function timeText(m: DescribableMemory, time: MemoryTime, locale: string, now: Date): string {
    const day = (iso: string) => dayLabelIn(iso, locale, now);
    const { window_start: start, window_end: end } = time;
    switch (time.precision) {
        case 'exact': {
            if (!time.due_date) return '';
            const label = day(time.due_date);
            return m.kind === 'commitment' ? fillTokens(translateUiString('due {date}'), { '{date}': label }) : label;
        }
        case 'month':
            return start ? monthYear(start, locale) : (time.text ?? '');
        case 'interval': {
            if (start && end) {
                if (start.slice(5) === '01-01' && end.slice(5) === '12-31' && start.slice(0, 4) === end.slice(0, 4)) return start.slice(0, 4);
                if (start.slice(8) === '01' && end === lastDayOfMonth(start)) return monthYear(start, locale);
                return fillTokens(translateUiString('{start} to {end}'), { '{start}': day(start), '{end}': day(end) });
            }
            if (start) return fillTokens(translateUiString('from {date}'), { '{date}': day(start) });
            if (end) return fillTokens(translateUiString('until {date}'), { '{date}': day(end) });
            return time.text ?? '';
        }
        case 'approximate': {
            if (start && end && start.slice(0, 7) === end.slice(0, 7)) {
                // The year only when it is not the year the user said it in, so "around November" stays unambiguous.
                const anchorYear = time.anchor_date?.slice(0, 4) ?? String(now.getFullYear());
                const label = start.slice(0, 4) === anchorYear ? monthOnly(start, locale) : monthYear(start, locale);
                return fillTokens(translateUiString('around {month}'), { '{month}': label });
            }
            // A lone lower bound ("after Christmas"): the user's own words say it better than a made-up date.
            if (time.text) return time.text;
            if (start) return fillTokens(translateUiString('after {date}'), { '{date}': day(start) });
            return '';
        }
        default:
            return '';
    }
}

/** True once a memory's own review date has arrived: it may need a check, never a deletion. */
export function memoryNeedsCheck(m: Pick<DescribableMemory, 'status' | 'review_after'>, now: Date): boolean {
    if (m.status !== 'active' || !m.review_after) return false;
    const due = dayNumberFromKey(m.review_after);
    return due != null && localDayNumber(now) >= due;
}

/** The one status chip. Order: how it ended, in Stash, needs a check, conditional, how firm. */
export function memoryStatusChip(m: DescribableMemory, now: Date): string | null {
    const legacy = m.schema_version !== 2;
    if (m.status === 'resolved') {
        // A V1 row can only be resolved by "paid". A V2 row says how; a value we cannot read gets no chip.
        const outcome = legacy ? 'paid' : m.outcome;
        if (outcome === 'paid') return translateUiString('Paid');
        if (outcome === 'fulfilled') return translateUiString('Bought');
        if (outcome === 'cancelled') return translateUiString('Cancelled');
        return null;
    }
    if (m.linked_record_kind === 'goal') return translateUiString('In Stash as a goal');
    if (m.linked_record_kind === 'planned_cashflow') return translateUiString('In Stash as a planned bill');
    if (legacy) return null;
    if (memoryNeedsCheck(m, now)) return translateUiString('Needs a check');
    if (m.condition_text) return translateUiString('If…');
    if (m.intent_strength === 'considering') return translateUiString('Considering');
    if (m.intent_strength === 'planning') return translateUiString('Planning');
    return null;
}

/**
 * The plain statement a memory is shown as: a title, one detail line, one chip.
 * Pure: `locale` and `now` are passed in (the screen passes the app language
 * and the clock), so it is testable with explicit dates and any time zone.
 *
 *  - A legacy V1 row reads exactly as V1 showed it: its fact, "Amount not
 *    known" for a commitment/goal with no amount, then its date or own words.
 *    No strength is invented.
 *  - A V2 row's fact is already the statement ("Considering a console"); a
 *    condition follows it ("A console, if my bonus comes"); the amount says
 *    "about" when it was approximate or a budget.
 *  - A kind this build does not know is "Something you told Atlas", with the
 *    row's own text underneath.
 */
export function describeMemory(m: DescribableMemory, opts: { locale: string; now: Date }): MemoryDescription {
    const { locale, now } = opts;
    const status = memoryStatusChip(m, now);
    const amount = amountText(m);

    if (m.schema_version !== 2) {
        const parts = [amount ?? amountMissingText(m.kind), memoryDueLabel(m)].filter((p): p is string => !!p);
        return { title: m.fact, detail: parts.join(' · '), status };
    }

    const time: MemoryTime = m.time ?? {
        precision: m.due_precision, due_date: m.due_date, window_start: null, window_end: null,
        text: m.due_text, anchor_date: null, time_zone: null,
    };
    const approx = m.amount_basis === 'approximate' || m.amount_basis === 'budget';
    const amountPart = amount == null
        ? amountMissingText(m.kind)
        : approx ? fillTokens(translateUiString('about {amount}'), { '{amount}': amount }) : amount;
    const parts = [amountPart, timeText(m, time, locale, now)].filter((p): p is string => !!p);

    if (m.kind === 'unknown') {
        return { title: translateUiString('Something you told Atlas'), detail: [m.fact, ...parts].join(' · '), status };
    }
    const title = m.condition_text ? `${m.fact}, ${m.condition_text}` : m.fact;
    return { title, detail: parts.join(' · '), status };
}

/**
 * "From an Atlas chat on 8 Oct" (V2: when it was said, else the newest evidence),
 * or "Saved on 8 Oct" for a legacy row. null when nothing is known.
 */
export function memorySourceLabel(
    row: Pick<MemoryRow, 'schema_version' | 'asserted_at' | 'evidence' | 'created_at' | 'source_conversation_id'>,
    opts: { locale: string; now: Date },
): string | null {
    const label = (value: string | null) => dayLabelIn(value, opts.locale, opts.now);
    if (row.schema_version !== 2) {
        const date = label(row.created_at);
        return date ? fillTokens(translateUiString('Saved on {date}'), { '{date}': date }) : null;
    }
    const newest = row.evidence.reduce<string | null>((best, e) => (!best || Date.parse(e.at) > Date.parse(best) ? e.at : best), null);
    const date = label(row.asserted_at ?? newest);
    if (date) return fillTokens(translateUiString('From an Atlas chat on {date}'), { '{date}': date });
    return row.source_conversation_id ? translateUiString('From an Atlas chat') : null;
}

/** A row the user said was not theirs: kept out of the list, but still removed by "Clear all". */
export const isMemoryHidden = (row: Pick<MemoryRow, 'status' | 'outcome'>): boolean =>
    row.status === 'resolved' && row.outcome === 'retracted';

/** The 200-active cap is reached: new things cannot be saved until some are forgotten. */
export const isMemoryStoreFull = (rows: readonly Pick<MemoryRow, 'status'>[]): boolean =>
    rows.filter((r) => r.status === 'active').length >= FULL_STORE_ACTIVE;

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

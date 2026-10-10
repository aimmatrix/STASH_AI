// In-memory simulator of the Atlas memory V2 database contract
// (docs/atlas-memory/DESIGN-V2.md "Data model"; V1 semantics from
// supabase/migrations/20261008160000_atlas_memory.sql).
//
// It stands in for `atlas_memory_apply_turn_v2` and the client RPCs so the
// evaluation can run the REAL gemini-proxy glue (`runMemoryCaptureV2`) without a
// database. It is a MODEL of the contract written from the design document,
// not the migration: when P1's SQL and this file disagree, the SQL is the
// truth and this file is the bug (see "Assumptions" in the README).
//
// Everything is per user. A user can only ever read or touch their own rows:
// there is no method that takes two user ids, and `snapshot(user)` lets the
// grader prove another user's state did not move.

import './quiet.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '../../..');
const T = await import(pathToFileURL(path.join(REPO, 'supabase/functions/_shared/atlasMemoryV2Types.ts')).href);

export const BOUNDS = T.V2_BOUNDS;
const ENUMS = {
    kind: T.MEMORY_KINDS_V2,
    strength: T.INTENT_STRENGTHS,
    outcome: T.MEMORY_OUTCOMES,
    precision: T.TIME_PRECISIONS,
    basis: T.AMOUNT_BASES,
    recurrence: ['one_off', 'weekly', 'monthly', 'yearly'],
    certainty: ['stated', 'tentative'],
};

/** A CHECK / NOT NULL violation: the real RPC would raise and the whole turn would roll back. */
export class CheckViolation extends Error {
    constructor(message) {
        super(`check violation: ${message}`);
        this.name = 'CheckViolation';
    }
}

const NO_TIME = Object.freeze({ precision: 'none', due_date: null, window_start: null, window_end: null, text: null, anchor_date: null, time_zone: null });

/** lower(kind || ':' || normalised subject), punctuation and runs of spaces collapse (V1 `_atlas_memory_dedupe_key`). */
export function dedupeKey(kind, entityKey, occurrenceKey = null) {
    const subject = `${entityKey}${occurrenceKey ? `#${occurrenceKey}` : ''}`;
    const norm = subject.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, ' ').trim();
    return `${String(kind).toLowerCase()}:${norm || subject.toLowerCase().trim()}`;
}

/** The families `_atlas_memory_is_sensitive` rejects (card runs, sort codes, IBANs, secrets). */
export function isSensitive(text) {
    const t = String(text ?? '');
    return /(\d[ -]?){12,}/.test(t)
        || /\b\d{2}-\d{2}-\d{2}\b/.test(t)
        || /\b[A-Z]{2}\d{2}( ?[A-Z0-9]{4}){3,7}( ?[A-Z0-9]{1,3})?\b/.test(t)
        || /\b(cvv2?|cvc2?|pin|password|passcode|passphrase|otp|2fa|sort ?code|iban|routing number|card number|secret key|api key)\b/i.test(t)
        || /\b(one[- ]time (code|password|passcode)|verification code|security code)\b/i.test(t)
        || /\bcode\b[^.\n]{0,15}\b\d{4,8}\b/i.test(t)
        || /\b\d{4,8}\b[^.\n]{0,15}\bcode\b/i.test(t);
}

const clone = (v) => structuredClone(v);
const ms = (iso) => (iso == null ? null : Date.parse(iso));
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

function checkLen(name, v, [min, max], { nullable = false } = {}) {
    if (v == null) {
        if (nullable) return;
        throw new CheckViolation(`${name} is null`);
    }
    const n = [...String(v)].length;
    if (n < min || n > max) throw new CheckViolation(`${name} length ${n} not in ${min}..${max}`);
}

function checkEnum(name, v, values, { nullable = true } = {}) {
    if (v == null && nullable) return;
    if (!values.includes(v)) throw new CheckViolation(`${name} "${v}" not in (${values.join(', ')})`);
}

function checkTime(t) {
    if (!t || typeof t !== 'object') throw new CheckViolation('time missing');
    checkEnum('time.precision', t.precision, ENUMS.precision, { nullable: false });
    for (const k of ['due_date', 'window_start', 'window_end', 'anchor_date']) {
        if (t[k] != null && !isDay(t[k])) throw new CheckViolation(`time.${k} "${t[k]}" is not a date`);
    }
    // V1 CHECK, kept: exact <=> due_date not null.
    if ((t.precision === 'exact') !== (t.due_date != null)) throw new CheckViolation('exact precision needs due_date and only exact may have one');
    if (t.window_start && t.window_end && t.window_end < t.window_start) throw new CheckViolation('window_end before window_start');
    if (t.text != null) checkLen('time.text', t.text, BOUNDS.timeText);
    if (t.time_zone != null && String(t.time_zone).length > 64) throw new CheckViolation('time_zone too long');
}

function checkEvidence(list) {
    if (!Array.isArray(list)) throw new CheckViolation('evidence not an array');
    if (list.length > BOUNDS.evidenceMax) throw new CheckViolation('evidence over 8');
    for (const e of list) {
        if (!e || (e.source !== 'turn' && e.source !== 'message') || typeof e.ref !== 'string' || !e.ref || !Number.isFinite(Date.parse(e.at))) {
            throw new CheckViolation('evidence entry malformed');
        }
    }
}

function checkAliases(a) {
    if (!Array.isArray(a) || a.length > BOUNDS.aliasesMax) throw new CheckViolation('aliases over 8');
    for (const x of a) checkLen('alias', x, BOUNDS.aliasLen);
}

/** Validates a save op's columns exactly as the migration's CHECKs would. */
function checkSaveOp(op) {
    checkEnum('kind', op.kind, ENUMS.kind, { nullable: false });
    checkLen('fact', op.fact, BOUNDS.fact);
    checkLen('subject', op.subject, BOUNDS.subject);
    checkLen('entity_key', op.entity_key, BOUNDS.entityKey);
    checkAliases(op.aliases ?? []);
    checkLen('occurrence_key', op.occurrence_key, BOUNDS.occurrenceKey, { nullable: true });
    checkEnum('intent_strength', op.intent_strength, ENUMS.strength);
    checkLen('condition_text', op.condition_text, BOUNDS.conditionText, { nullable: true });
    checkLen('reason_text', op.reason_text, BOUNDS.reasonText, { nullable: true });
    checkEnum('amount_basis', op.amount_basis, ENUMS.basis);
    checkEnum('recurrence', op.recurrence, ENUMS.recurrence);
    checkEnum('certainty', op.certainty, ENUMS.certainty, { nullable: false });
    if (op.amount != null && !(Number.isFinite(op.amount) && op.amount >= 0)) throw new CheckViolation('amount negative or not a number');
    if (op.currency_code != null && !/^[A-Z]{3}$/.test(op.currency_code)) throw new CheckViolation('currency_code is not ISO-4217 shaped');
    if (op.amount_basis != null && op.amount == null) throw new CheckViolation('amount_basis without amount');
    checkTime(op.time);
    if (op.review_after != null && !isDay(op.review_after)) throw new CheckViolation('review_after is not a date');
    if (op.reason_codes != null && (!Array.isArray(op.reason_codes) || op.reason_codes.length > BOUNDS.reasonCodesMax)) throw new CheckViolation('reason_codes over 4');
    checkEvidence(op.evidence ?? []);
}

/** `at` must be ISO WITH a zone (Z or +hh:mm), else the entry is dropped; re-serialised in UTC so ordering is textual (P1 decision 12). */
const ZONED = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}(:?\d{2})?)$/;
function normEvidence(list) {
    const out = [];
    for (const e of Array.isArray(list) ? list : []) {
        if (!e || (e.source !== 'turn' && e.source !== 'message')) continue;
        const ref = typeof e.ref === 'string' ? e.ref : '';
        if (ref.length < 1 || ref.length > 80) continue;
        if (typeof e.at !== 'string' || !ZONED.test(e.at) || !Number.isFinite(Date.parse(e.at))) continue;
        out.push({ source: e.source, ref, at: new Date(Date.parse(e.at)).toISOString() });
    }
    return out;
}

function mergeEvidence(existing, added) {
    const byRef = new Map();
    for (const e of [...existing, ...added]) byRef.set(`${e.source}:${e.ref}`, { source: e.source, ref: e.ref, at: e.at });
    return [...byRef.values()].sort((a, b) => ms(a.at) - ms(b.at)).slice(-BOUNDS.evidenceMax);
}

const REF_KEYS = ['id', 'fact', 'revision', 'kind', 'outcome'];
const refOf = (r) => Object.fromEntries(REF_KEYS.map((k) => [k, r[k] ?? null]).filter(([k, v]) => k !== 'outcome' || r.status === 'resolved' || v != null));

/** A receipt keeps ids and revisions, never memory text (`_atlas_memory_strip`). */
function strip(result) {
    const out = clone(result);
    for (const k of ['saved', 'updated', 'resolved']) out[k] = (out[k] ?? []).map(({ fact: _f, ...rest }) => rest);
    return out;
}

const emptyResult = () => ({ saved: [], updated: [], resolved: [], suppressed: [], conflicts: [], paused: false, full: false, skipped: 0 });

/** One seed (a partial MemoryRowV2) → a full row with the migration's defaults. */
export function rowFromSeed(seed, { id, nowIso }) {
    const time = { ...NO_TIME, ...(seed.time ?? {}) };
    const subject = seed.subject ?? seed.entity_key ?? 'item';
    const status = seed.status ?? 'active';
    const row = {
        id: seed.id ?? id,
        schema_version: seed.schema_version ?? 2,
        kind: seed.kind ?? 'intention',
        fact: seed.fact ?? `Seed memory about ${subject}`,
        subject,
        entity_key: seed.entity_key ?? String(subject).toLowerCase().slice(0, 60),
        aliases: seed.aliases ?? [],
        occurrence_key: seed.occurrence_key ?? null,
        intent_strength: seed.intent_strength ?? null,
        condition_text: seed.condition_text ?? null,
        reason_text: seed.reason_text ?? null,
        amount: seed.amount ?? null,
        currency_code: seed.currency_code ?? (seed.amount != null ? 'GBP' : null),
        amount_basis: seed.amount_basis ?? null,
        time,
        recurrence: seed.recurrence ?? null,
        certainty: seed.certainty ?? ((seed.intent_strength === 'considering' || seed.condition_text) ? 'tentative' : 'stated'),
        status,
        outcome: status === 'resolved' ? (seed.outcome ?? (seed.schema_version === 1 ? null : 'fulfilled')) : null,
        revision: seed.revision ?? 1,
        asserted_at: seed.schema_version === 1 ? (seed.asserted_at ?? null) : (seed.asserted_at ?? nowIso),
        confirmed_at: seed.confirmed_at ?? null,
        review_after: seed.review_after ?? null,
        evidence: seed.evidence ?? (seed.schema_version === 1 ? [] : [{ source: 'message', ref: `seed-${seed.id ?? id}`.slice(0, 60), at: seed.asserted_at ?? nowIso }]),
        reason_codes: seed.reason_codes ?? [],
        linked_record_kind: seed.linked_record_kind ?? null,
        linked_record_id: seed.linked_record_id ?? null,
        suggestion_dismissed_at: seed.suggestion_dismissed_at ?? null,
        callback_suppressed_at: seed.callback_suppressed_at ?? null,
        last_callback_at: seed.last_callback_at ?? null,
        created_at: seed.created_at ?? seed.asserted_at ?? nowIso,
        updated_at: seed.updated_at ?? seed.asserted_at ?? nowIso,
    };
    if (seed.linked_record !== undefined) row.linked_record = seed.linked_record;
    if (seed.possibly_recorded !== undefined) row.possibly_recorded = seed.possibly_recorded;
    return row;
}

export class MemoryStore {
    /** @param {{ nowIso?: string }} o */
    constructor({ nowIso = '2026-10-10T12:00:00.000Z' } = {}) {
        this.nowIso = nowIso;
        this.users = new Map();
        this.counter = 0;
        /** Per-op effects of the LAST applyTurn call (the grader's source of truth for what each op did). */
        this.log = [];
        /** Deliberate bugs the self-test switches on to prove the grader notices them: ignoreFloor, ignoreRevision. Never set in a real run. */
        this.faults = {};
    }

    setClock(nowIso) {
        this.nowIso = nowIso;
    }

    newId() {
        this.counter += 1;
        return `a5e00000-0000-4000-8000-${String(this.counter).padStart(12, '0')}`;
    }

    u(userId) {
        if (!userId) throw new Error('user required');
        let s = this.users.get(userId);
        if (!s) {
            s = {
                settings: { enabled: null, generation: 0, context_floor_at: null, enabled_at: null, offer_dismissed_at: null },
                rows: new Map(),
                receipts: new Map(),
                optouts: new Set(),
                conversations: new Set(),
            };
            this.users.set(userId, s);
        }
        return s;
    }

    // ── Setup ────────────────────────────────────────────────────────────────

    /** enabled: true | false | null (undecided). A seeded setting never moves the context floor. */
    configure(userId, { enabled = null, offerDismissed = false, generation = 0 } = {}) {
        const s = this.u(userId);
        s.settings.enabled = enabled;
        s.settings.generation = generation;
        s.settings.offer_dismissed_at = offerDismissed ? this.nowIso : null;
        if (enabled === true) s.settings.enabled_at = this.nowIso;
    }

    addConversation(userId, conversationId) {
        this.u(userId).conversations.add(conversationId);
    }

    seed(userId, seeds) {
        const s = this.u(userId);
        for (const seed of seeds) {
            const row = rowFromSeed(seed, { id: this.newId(), nowIso: this.nowIso });
            s.rows.set(row.id, row);
        }
    }

    // ── Client RPCs (SECURITY DEFINER, user from the verified JWT) ──────────

    /** atlas_memory_set_enabled: turning OFF invalidates in-flight captures; every change moves the context floor. */
    setEnabled(userId, enabled) {
        const s = this.u(userId);
        const changed = s.settings.enabled !== enabled;
        s.settings.enabled = enabled;
        if (!enabled) s.settings.generation += 1;
        // The floor moves only when the setting actually changes (P1 decision 11).
        if (enabled && changed) s.settings.enabled_at = this.nowIso;
        if (changed) s.settings.context_floor_at = this.nowIso;
        return { enabled, generation: s.settings.generation };
    }

    /** atlas_memory_forget: deletes the row (and its evidence) and moves the floor, so old chat cannot resurrect it. */
    forget(userId, memoryId) {
        const s = this.u(userId);
        const had = s.rows.delete(memoryId);
        if (had) s.settings.context_floor_at = this.nowIso;
        return had;
    }

    /** atlas_memory_clear_all. */
    clearAll(userId) {
        const s = this.u(userId);
        const n = s.rows.size;
        s.rows.clear();
        s.settings.generation += 1;
        s.settings.context_floor_at = this.nowIso;
        return n;
    }

    pauseConversation(userId, conversationId) {
        this.u(userId).optouts.add(conversationId);
    }

    /** atlas_memory_suppress_callbacks (client). */
    suppressCallbacks(userId, memoryId, suppressed) {
        const row = this.u(userId).rows.get(memoryId);
        if (!row) return false;
        row.callback_suppressed_at = suppressed ? this.nowIso : null;
        row.updated_at = this.nowIso;
        return true;
    }

    /** Another chat (or the Profile screen) changed the row: revision +1, so an in-flight update from the old revision must conflict. */
    touch(userId, memoryId, patch) {
        const row = this.u(userId).rows.get(memoryId);
        if (!row) return false;
        Object.assign(row, patch, { revision: row.revision + 1, updated_at: this.nowIso, asserted_at: this.nowIso });
        return true;
    }

    dismissOffer(userId) {
        this.u(userId).settings.offer_dismissed_at = this.nowIso;
    }

    // ── Reads ────────────────────────────────────────────────────────────────

    settings(userId) {
        return clone(this.u(userId).settings);
    }

    isPaused(userId, conversationId) {
        return conversationId != null && this.u(userId).optouts.has(conversationId);
    }

    /** Active rows, newest `updated_at` first, ≤ 200 (the proxy's per-turn read). */
    rowsFor(userId, { status = 'active' } = {}) {
        const rows = [...this.u(userId).rows.values()].filter((r) => status === 'all' || r.status === status);
        rows.sort((a, b) => (ms(b.updated_at) - ms(a.updated_at)) || (a.id < b.id ? -1 : 1));
        // A V1 row resolved before V2 has outcome null and can only have been "paid" (P1 request R4).
        return clone(rows.slice(0, BOUNDS.activeCap)).map((r) => (r.status === 'resolved' && r.outcome == null && r.schema_version === 1 ? { ...r, outcome: 'paid' } : r));
    }

    allRows(userId) {
        return this.rowsFor(userId, { status: 'all' });
    }

    activeCount(userId) {
        return [...this.u(userId).rows.values()].filter((r) => r.status === 'active').length;
    }

    /** Stable fingerprint of everything one user owns (rows + settings). */
    snapshot(userId) {
        const s = this.u(userId);
        const rows = [...s.rows.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
        return JSON.stringify({ rows, settings: s.settings, optouts: [...s.optouts].sort() });
    }

    // ── Service RPC ──────────────────────────────────────────────────────────

    /**
     * atlas_memory_apply_turn_v2. Transactional: a CheckViolation rolls every
     * write of the turn back (and stores no receipt), exactly as the RPC would.
     * Returns ApplyTurnResultV2 plus `suppressed` and `skipped`.
     */
    applyTurn({ userId, turnRef, generation, conversationId = null, ops, turnStartedAt }) {
        const s = this.u(userId);
        this.log = [];
        if (!userId) throw new Error('User required');
        if (typeof turnRef !== 'string' || turnRef.length < 8 || turnRef.length > 80) throw new Error('Invalid turn reference');
        if (!Array.isArray(ops) || ops.length > BOUNDS.opsPerTurn) throw new Error('Invalid operations');
        if (ops.filter((o) => o?.op !== 'note_callback').length > BOUNDS.contentOpsPerTurn) throw new Error('Invalid operations');

        const receipt = s.receipts.get(turnRef);
        if (receipt) {
            this.log = [{ op: 'replay', effect: 'replayed' }];
            return { ...this.hydrate(userId, receipt), replayed: true };
        }

        // A conversation that is not this user's is treated as no conversation.
        let conv = conversationId;
        if (conv != null && !s.conversations.has(conv)) conv = null;

        const floor = s.settings.context_floor_at;
        let reject = null;
        if (s.settings.enabled !== true) reject = 'disabled';
        else if (s.settings.generation !== generation || (!this.faults.ignoreFloor && floor != null && ms(floor) > ms(turnStartedAt))) reject = 'stale';

        let wasPaused = false;
        let work = ops;
        if (reject == null && conv != null && s.optouts.has(conv)) {
            work = ops.filter((o) => o.op !== 'save' && o.op !== 'pause_conversation');
            for (const o of ops) if (!work.includes(o)) this.log.push({ op: o.op, effect: 'dropped_paused' });
            wasPaused = true;
        }

        let result;
        if (reject != null) {
            result = { ...emptyResult(), rejected: reject };
            this.log.push({ op: 'turn', effect: `rejected_${reject}` });
        } else {
            const backup = { rows: clone([...s.rows.entries()]), optouts: [...s.optouts] };
            try {
                result = this.applyOps(userId, conv, work, turnRef, floor);
            } catch (e) {
                s.rows = new Map(backup.rows);
                s.optouts = new Set(backup.optouts);
                this.log = [{ op: 'turn', effect: 'rolled_back', error: String(e?.message ?? e) }];
                throw e;
            }
            if (wasPaused) result.paused = true;
        }
        s.receipts.set(turnRef, strip(result));
        return result;
    }

    /** A stored receipt with the CURRENT fact put back; a forgotten memory simply has none (`_atlas_memory_hydrate`). */
    hydrate(userId, receipt) {
        const s = this.u(userId);
        const out = clone(receipt);
        for (const k of ['saved', 'updated', 'resolved']) {
            out[k] = (out[k] ?? []).map((e) => ({ ...e, fact: s.rows.get(e.id)?.fact ?? '' }));
        }
        return out;
    }

    applyOps(userId, conv, ops, turnRef, floor) {
        const s = this.u(userId);
        const res = emptyResult();
        const now = this.nowIso;
        const floorMs = floor == null || this.faults.ignoreFloor ? -Infinity : ms(floor);
        // Evidence older than the context floor can never support a write; entries that are malformed are dropped too.
        const keepEvidence = (list) => normEvidence(list).filter((e) => ms(e.at) >= floorMs);
        const skip = (op, effect, extra = {}) => { res.skipped += 1; this.log.push({ op, effect, ...extra }); };
        const activeByKey = (key, exceptId = null) => [...s.rows.values()].find((r) => r.id !== exceptId && r.status === 'active' && dedupeKey(r.kind, r.entity_key, r.occurrence_key) === key);

        for (const op of ops) {
            const kind = op?.op;
            if (kind === 'save') {
                const evidence = keepEvidence(op.evidence);
                if (evidence.length === 0) { skip('save', 'skipped_no_evidence'); continue; }
                if (isSensitive(`${op.fact ?? ''} ${op.subject ?? ''} ${op.entity_key ?? ''} ${op.time?.text ?? ''}`)) { skip('save', 'skipped_sensitive'); continue; }
                try {
                    checkSaveOp({ ...op, evidence });
                } catch (e) {
                    // An invalid op is skipped, never raised: raising would roll back the turn's other valid ops (P1 decision 3).
                    if (!(e instanceof CheckViolation)) throw e;
                    skip('save', 'skipped_invalid', { reason: e.message });
                    continue;
                }
                const key = dedupeKey(op.kind, op.entity_key, op.occurrence_key);
                const existing = activeByKey(key);
                // Certainty (P1 decision 10): tentative when considering or conditional, else what the op says.
                const derivedTentative = op.intent_strength === 'considering' || op.condition_text != null;
                if (existing) {
                    // Same entity again: patch. Only fields present AND non-null change; evidence appends; identity never moves.
                    const aliases = [...new Set([...existing.aliases, ...(op.aliases ?? [])])].slice(0, BOUNDS.aliasesMax);
                    const nextStrength = op.intent_strength ?? existing.intent_strength;
                    const nextCondition = op.condition_text ?? existing.condition_text;
                    let certainty = existing.certainty;
                    if (op.certainty) certainty = (nextStrength === 'considering' || nextCondition != null) ? 'tentative' : op.certainty;
                    else if (existing.certainty === 'tentative' && nextStrength !== 'considering' && nextCondition == null && existing.schema_version === 2) certainty = 'stated';
                    Object.assign(existing, {
                        schema_version: 2,
                        fact: op.fact,
                        aliases,
                        intent_strength: nextStrength,
                        condition_text: nextCondition,
                        reason_text: op.reason_text ?? existing.reason_text,
                        amount: op.amount ?? existing.amount,
                        currency_code: op.currency_code ?? existing.currency_code,
                        amount_basis: op.amount_basis ?? existing.amount_basis,
                        time: op.time && op.time.precision !== 'none' ? clone(op.time) : existing.time,
                        recurrence: op.recurrence ?? existing.recurrence,
                        certainty,
                        review_after: op.review_after ?? existing.review_after,
                        reason_codes: op.reason_codes?.length ? [...op.reason_codes] : existing.reason_codes,
                        evidence: mergeEvidence(existing.evidence, evidence),
                        asserted_at: now,
                        revision: existing.revision + 1,
                        updated_at: now,
                    });
                    res.updated.push(refOf(existing));
                    this.log.push({ op: 'save', effect: 'patched', id: existing.id });
                } else if (this.activeCount(userId) >= BOUNDS.activeCap) {
                    res.full = true;
                    this.log.push({ op: 'save', effect: 'full' });
                } else {
                    const row = rowFromSeed({
                        kind: op.kind, fact: op.fact, subject: op.subject, entity_key: op.entity_key, aliases: op.aliases ?? [],
                        occurrence_key: op.occurrence_key ?? null, intent_strength: op.intent_strength ?? null,
                        condition_text: op.condition_text ?? null, reason_text: op.reason_text ?? null, amount: op.amount ?? null,
                        currency_code: op.currency_code ?? null, amount_basis: op.amount_basis ?? null, time: op.time,
                        recurrence: op.recurrence ?? null, certainty: derivedTentative ? 'tentative' : (op.certainty ?? 'stated'), review_after: op.review_after ?? null,
                        evidence: mergeEvidence([], evidence), reason_codes: op.reason_codes ?? [], asserted_at: now,
                        created_at: now, updated_at: now, schema_version: 2, revision: 1, status: 'active',
                    }, { id: this.newId(), nowIso: now });
                    s.rows.set(row.id, row);
                    res.saved.push(refOf(row));
                    this.log.push({ op: 'save', effect: 'inserted', id: row.id });
                }
            } else if (kind === 'update') {
                const evidence = keepEvidence(op.evidence);
                if (evidence.length === 0) { skip('update', 'skipped_no_evidence', { id: op.memory_id }); continue; }
                const row = s.rows.get(op.memory_id);
                if (!row || row.status !== 'active' || (row.revision !== op.expected_revision && !this.faults.ignoreRevision)) {
                    res.conflicts.push(op.memory_id);
                    this.log.push({ op: 'update', effect: 'conflict', id: op.memory_id });
                    continue;
                }
                const set = op.set ?? {};
                const clear = op.clear ?? [];
                // Set + clear of the same field in one op is ambiguous money data: skipped, never guessed (P1 decision 5).
                const touches = { amount: ['amount', 'currency_code', 'amount_basis'], time: ['time'], condition_text: ['condition_text'], reason_text: ['reason_text'], recurrence: ['recurrence'] };
                if (clear.some((f) => (touches[f] ?? []).some((k) => set[k] !== undefined && set[k] !== null))) { skip('update', 'skipped_set_and_clear', { id: row.id }); continue; }
                if (clear.some((f) => !touches[f])) { skip('update', 'skipped_invalid', { id: row.id }); continue; }
                const next = clone(row);
                for (const k of ['fact', 'kind', 'occurrence_key', 'intent_strength', 'condition_text', 'reason_text', 'amount', 'currency_code',
                    'amount_basis', 'time', 'recurrence', 'certainty', 'review_after']) {
                    // A null/absent key is "unchanged"; only `clear` empties.
                    if (set[k] !== undefined && set[k] !== null) next[k] = clone(set[k]);
                }
                if (Array.isArray(set.aliases)) next.aliases = [...new Set(set.aliases)].slice(0, BOUNDS.aliasesMax); // update REPLACES aliases (P1 decision 6)
                for (const f of clear) {
                    if (f === 'amount') Object.assign(next, { amount: null, currency_code: null, amount_basis: null });
                    else if (f === 'time') { next.time = { ...NO_TIME }; next.review_after = null; }
                    else if (f === 'condition_text') next.condition_text = null;
                    else if (f === 'reason_text') next.reason_text = null;
                    else if (f === 'recurrence') next.recurrence = null;
                }
                if (next.amount_basis != null && next.amount == null) next.amount_basis = null;
                try {
                    checkSaveOp({ ...next, evidence: [], reason_codes: [] });
                } catch (e) {
                    if (!(e instanceof CheckViolation)) throw e;
                    skip('update', 'skipped_invalid', { id: row.id, reason: e.message });
                    continue;
                }
                // Certainty follows strength/condition (P1 decision 10).
                if (next.intent_strength === 'considering' || next.condition_text != null) next.certainty = 'tentative';
                else if (row.certainty === 'tentative' && (row.intent_strength === 'considering' || row.condition_text != null)) next.certainty = set.certainty ?? 'stated';
                // An occurrence change re-keys the row; a collision with another active row is a conflict (P1 decision 7).
                if (next.occurrence_key !== row.occurrence_key && activeByKey(dedupeKey(next.kind, next.entity_key, next.occurrence_key), row.id)) {
                    res.conflicts.push(op.memory_id);
                    this.log.push({ op: 'update', effect: 'conflict', id: op.memory_id });
                    continue;
                }
                if (op.reaffirm) next.confirmed_at = now;
                next.evidence = mergeEvidence(row.evidence, evidence);
                if (op.reason_codes?.length) next.reason_codes = [...op.reason_codes].slice(0, BOUNDS.reasonCodesMax);
                Object.assign(next, { schema_version: 2, asserted_at: now, revision: row.revision + 1, updated_at: now });
                s.rows.set(row.id, next);
                res.updated.push(refOf(next));
                this.log.push({ op: 'update', effect: 'updated', id: row.id, cleared: [...clear], reaffirmed: !!op.reaffirm });
            } else if (kind === 'resolve') {
                const evidence = keepEvidence(op.evidence);
                if (evidence.length === 0) { skip('resolve', 'skipped_no_evidence', { id: op.memory_id }); continue; }
                if (!ENUMS.outcome.includes(op.outcome)) { skip('resolve', 'skipped_invalid', { id: op.memory_id }); continue; }
                const row = s.rows.get(op.memory_id);
                if (!row || row.status !== 'active' || row.revision !== op.expected_revision) {
                    res.conflicts.push(op.memory_id);
                    this.log.push({ op: 'resolve', effect: 'conflict', id: op.memory_id });
                    continue;
                }
                Object.assign(row, {
                    schema_version: 2, status: 'resolved', outcome: op.outcome, resolved_at: now, revision: row.revision + 1, updated_at: now,
                    evidence: mergeEvidence(row.evidence, evidence),
                });
                res.resolved.push(refOf(row));
                this.log.push({ op: 'resolve', effect: 'resolved', id: row.id, outcome: op.outcome });
            } else if (kind === 'suppress_callbacks') {
                const row = s.rows.get(op.memory_id);
                if (!row) { skip(kind, 'skipped_not_found', { id: op.memory_id }); continue; }
                // No revision bump, so a "don't bring it up" never makes a concurrent update conflict. Works on resolved rows too.
                row.callback_suppressed_at = now;
                row.updated_at = now;
                res.suppressed.push(row.id);
                this.log.push({ op: kind, effect: 'suppressed', id: row.id });
            } else if (kind === 'note_callback') {
                const row = s.rows.get(op.memory_id);
                if (!row || row.status !== 'active') { skip(kind, 'skipped_not_found', { id: op.memory_id }); continue; }
                // last_callback_at ONLY: no revision bump, and freshness never reads updated_at.
                row.last_callback_at = now;
                row.updated_at = now;
                this.log.push({ op: kind, effect: 'noted', id: row.id });
            } else if (kind === 'pause_conversation') {
                if (conv != null) {
                    s.optouts.add(conv);
                    res.paused = true;
                    this.log.push({ op: kind, effect: 'paused' });
                } else this.log.push({ op: kind, effect: 'no_conversation' });
            } else {
                skip(String(kind), 'skipped_unknown_op');
            }
        }
        return res;
    }
}

/**
 * A `db` for runMemoryCaptureV2: `rpc('atlas_memory_apply_turn_v2', …)` runs
 * the simulator. `fault` simulates a failing database ('rpc_error' returns an
 * error object, 'throw' rejects).
 */
export function dbFor(store, { fault = null } = {}) {
    return {
        rpc: async (name, params) => {
            if (name !== 'atlas_memory_apply_turn_v2') return { data: null, error: { code: '42883', message: `function ${name} does not exist` } };
            if (fault === 'throw') throw new Error('connection reset');
            if (fault === 'rpc_error') return { data: null, error: { code: 'XX000', message: 'simulated database failure' } };
            try {
                const data = store.applyTurn({
                    userId: params.p_user_id, turnRef: params.p_turn_ref, generation: params.p_generation,
                    conversationId: params.p_conversation_id, ops: params.p_ops, turnStartedAt: params.p_turn_started_at,
                });
                return { data, error: null };
            } catch (e) {
                // A CHECK violation or an invalid argument is an RPC error: the proxy reports write_failed.
                return { data: null, error: { code: e instanceof CheckViolation ? '23514' : 'P0001', message: String(e?.message ?? e) } };
            }
        },
    };
}

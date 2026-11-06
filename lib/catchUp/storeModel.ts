// lib/catchUp/storeModel.ts
//
// The on-device record of one account's check-ins, as PURE reducers over a plain
// object: no AsyncStorage, no network, no clock (callers pass `now`). The IO
// shell (storage.ts / sync.ts) loads a state, applies one of these, saves it.
//
// Invariants kept here (and tested):
//  • one fact per operation_id: a retry or double tap changes nothing;
//  • undo / supersede only ever ADD information (undone_at / superseded_at are
//    monotone), so replay order between devices cannot resurrect anything;
//  • a no-spend is its own typed fact, never a transaction;
//  • an op belongs to the account that queued it (user_id) and a state belongs to
//    one account: nothing here can move work between accounts.

import { isActiveNoSpendClaim } from './derive';
import { isDayKey } from './days';
import { CATCHUP_KINDS } from './types';
import type { CatchUpFact, LocalFact, LocalState, NoSpendScope, PendingOp } from './types';

/** Synced facts older than this (days of retention) are dropped from the on-device cache. */
export const CACHE_RETENTION_DAYS = 70;

/** Rejected work kept for diagnosis. */
const MAX_REJECTED = 20;

export function emptyState(userId: string): LocalState {
    return { v: 1, user_id: userId, facts: [], ops: [], rejected: [], fetched_at: null };
}

function earliest(a: string | null, b: string | null): string | null {
    if (a == null) return b;
    if (b == null) return a;
    return a <= b ? a : b;
}

/** Server rows / stored JSON → a valid fact, or null (dropped, never guessed). */
export function normalizeFact(raw: unknown, ownerId: string): CatchUpFact | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.operation_id !== 'string' || r.operation_id.length < 8 || r.operation_id.length > 80) return null;
    if (typeof r.kind !== 'string' || !(CATCHUP_KINDS as readonly string[]).includes(r.kind)) return null;
    if (!isDayKey(r.local_day)) return null;
    if (typeof r.captured_at !== 'string' || Number.isNaN(Date.parse(r.captured_at))) return null;
    if (typeof r.user_id === 'string' && r.user_id !== ownerId) return null; // someone else's row: never ours
    const kind = r.kind as CatchUpFact['kind'];
    const noSpendDate = isDayKey(r.no_spend_date) ? r.no_spend_date : null;
    if (kind === 'no_spend' && !noSpendDate) return null;
    const ts = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null);
    return {
        operation_id: r.operation_id,
        user_id: ownerId,
        kind,
        local_day: r.local_day,
        time_zone: typeof r.time_zone === 'string' && r.time_zone ? r.time_zone.slice(0, 64) : 'UTC',
        no_spend_date: kind === 'no_spend' ? noSpendDate : null,
        scope: kind === 'no_spend' && r.scope && typeof r.scope === 'object' ? (r.scope as NoSpendScope) : null,
        linked_operation_id: typeof r.linked_operation_id === 'string' ? r.linked_operation_id : null,
        captured_at: r.captured_at,
        undone_at: ts(r.undone_at),
        superseded_at: ts(r.superseded_at),
    };
}

/** Parse stored JSON for `userId`. Anything corrupt or belonging to another account → empty. */
export function parseState(json: string | null, userId: string): LocalState {
    if (!json) return emptyState(userId);
    try {
        const p = JSON.parse(json) as Partial<LocalState> | null;
        if (!p || p.v !== 1 || p.user_id !== userId) return emptyState(userId);
        const facts: LocalFact[] = [];
        for (const f of Array.isArray(p.facts) ? p.facts : []) {
            const nf = normalizeFact(f, userId);
            const sync = (f as LocalFact | null)?.sync;
            if (nf) facts.push({ ...nf, sync: sync === 'synced' || sync === 'rejected' ? sync : 'pending' });
        }
        const isOp = (o: unknown): o is PendingOp =>
            !!o && typeof o === 'object' && typeof (o as PendingOp).id === 'string'
            && ['record', 'undo', 'supersede'].includes((o as PendingOp).type)
            && typeof (o as PendingOp).user_id === 'string';
        return {
            v: 1,
            user_id: userId,
            facts,
            // Ops are kept as stored, owner included: the sender refuses any whose
            // owner is not the signed-in account (it never rewrites the owner).
            ops: (Array.isArray(p.ops) ? p.ops : []).filter(isOp),
            rejected: (Array.isArray(p.rejected) ? p.rejected : []).filter(isOp).slice(-MAX_REJECTED),
            fetched_at: typeof p.fetched_at === 'string' ? p.fetched_at : null,
        };
    } catch {
        return emptyState(userId);
    }
}

export function findFact(state: LocalState, operationId: string): LocalFact | undefined {
    return state.facts.find(f => f.operation_id === operationId);
}

/** An active no-spend claim for `date` already on this phone (one claim per date). */
export function findActiveNoSpendFor(state: LocalState, date: string): LocalFact | undefined {
    return state.facts.find(f => isActiveNoSpendClaim(f) && f.no_spend_date === date);
}

/**
 * Add a fact write-ahead. A known operation_id (retry, double tap) is a no-op
 * that reports the existing fact. A second no-spend for a date that already has
 * a valid claim is also the existing claim: one claim per date.
 */
export function applyRecord(
    state: LocalState,
    fact: CatchUpFact,
    now: Date,
): { state: LocalState; fact: LocalFact; duplicate: boolean } {
    const known = findFact(state, fact.operation_id);
    if (known) return { state, fact: known, duplicate: true };
    if (fact.kind === 'no_spend' && fact.no_spend_date) {
        const claim = findActiveNoSpendFor(state, fact.no_spend_date);
        if (claim) return { state, fact: claim, duplicate: true };
    }
    const local: LocalFact = { ...fact, sync: 'pending' };
    const op: PendingOp = {
        id: `record:${fact.operation_id}`,
        type: 'record',
        user_id: fact.user_id,
        fact,
        queued_at: now.toISOString(),
    };
    return { state: { ...state, facts: [...state.facts, local], ops: [...state.ops, op] }, fact: local, duplicate: false };
}

function hasOp(state: LocalState, id: string): boolean {
    return state.ops.some(o => o.id === id);
}

/**
 * Undo a fact, before or after it synced. The fact is marked undone locally at
 * once (so credit drops immediately) and an `undo` op follows its `record` op in
 * the queue: even if the record landed and only its acknowledgement was lost,
 * replaying both in order ends with the server row undone.
 */
export function applyUndo(
    state: LocalState,
    operationId: string,
    now: Date,
): { state: LocalState; found: boolean } {
    const at = now.toISOString();
    const known = findFact(state, operationId);
    const facts = known && known.undone_at == null
        ? state.facts.map(f => (f.operation_id === operationId ? { ...f, undone_at: at } : f))
        : state.facts;
    const opId = `undo:${operationId}`;
    const ops = hasOp(state, opId)
        ? state.ops
        : [...state.ops, { id: opId, type: 'undo', user_id: state.user_id, operation_id: operationId, at, queued_at: at } as PendingOp];
    return { state: { ...state, facts, ops }, found: !!known };
}

/**
 * Later spending dated `date` ends that date's zero-spend claim. The fact keeps
 * its credit (undone_at stays null); only the claim is marked superseded.
 */
export function applySupersede(
    state: LocalState,
    date: string,
    now: Date,
): { state: LocalState; affected: number } {
    const at = now.toISOString();
    let affected = 0;
    const facts = state.facts.map(f => {
        if (isActiveNoSpendClaim(f) && f.no_spend_date === date) {
            affected++;
            return { ...f, superseded_at: at };
        }
        return f;
    });
    const opId = `supersede:${date}`;
    // Queue even with nothing local: the claim may exist on the server from another device.
    const ops = hasOp(state, opId)
        ? state.ops
        : [...state.ops, { id: opId, type: 'supersede', user_id: state.user_id, no_spend_date: date, at, queued_at: at } as PendingOp];
    return { state: { ...state, facts, ops }, affected };
}

/**
 * Fold a server read into the phone's state. Monotone union per operation_id:
 * undone_at / superseded_at keep the earliest value either side has, a fact the
 * server has is `synced` (and its record op is done), a pending local fact the
 * server has not seen stays pending. Server rows for another owner are dropped.
 */
export function mergeServerFacts(state: LocalState, rows: unknown[], now: Date): LocalState {
    const byId = new Map(state.facts.map(f => [f.operation_id, f]));
    const served = new Set<string>();
    for (const row of rows) {
        const sf = normalizeFact(row, state.user_id);
        if (!sf) continue;
        served.add(sf.operation_id);
        const local = byId.get(sf.operation_id);
        if (!local) {
            byId.set(sf.operation_id, { ...sf, sync: 'synced' });
            continue;
        }
        byId.set(sf.operation_id, {
            ...local,
            undone_at: earliest(local.undone_at, sf.undone_at),
            superseded_at: earliest(local.superseded_at, sf.superseded_at),
            sync: local.sync === 'rejected' ? 'rejected' : 'synced',
        });
    }
    const ops = state.ops.filter(o => !(o.type === 'record' && served.has(o.fact.operation_id)));
    return pruneState({ ...state, facts: [...byId.values()], ops, fetched_at: now.toISOString() }, now);
}

/** An op the server accepted (or already had): off the queue; a record's fact becomes synced. */
export function markOpDone(state: LocalState, opId: string): LocalState {
    const op = state.ops.find(o => o.id === opId);
    if (!op) return state;
    const facts = op.type === 'record'
        ? state.facts.map(f => (f.operation_id === op.fact.operation_id && f.sync === 'pending' ? { ...f, sync: 'synced' as const } : f))
        : state.facts;
    return { ...state, facts, ops: state.ops.filter(o => o.id !== opId) };
}

/** Remember a failed attempt (backoff and the last message), leaving the op queued. */
export function markOpAttempt(
    state: LocalState,
    opId: string,
    now: Date,
    opts: { message?: string; countAttempt: boolean },
): LocalState {
    return {
        ...state,
        ops: state.ops.map(o => (o.id !== opId ? o : {
            ...o,
            attempts: (o.attempts ?? 0) + (opts.countAttempt ? 1 : 0),
            lastAttemptAt: now.toISOString(),
            ...(opts.message ? { lastError: opts.message.slice(0, 200) } : {}),
        })),
    };
}

/**
 * The server permanently refused an op: park it (never replayed). A refused
 * record's fact stops earning credit; ops that only reference it are dropped.
 */
export function markOpRejected(state: LocalState, opId: string, message: string): LocalState {
    const op = state.ops.find(o => o.id === opId);
    if (!op) return state;
    const refusedFact = op.type === 'record' ? op.fact.operation_id : null;
    const facts = refusedFact
        ? state.facts.map(f => (f.operation_id === refusedFact ? { ...f, sync: 'rejected' as const } : f))
        : state.facts;
    const dependants = (o: PendingOp) => !!refusedFact && o.type === 'undo' && o.operation_id === refusedFact;
    return {
        ...state,
        facts,
        ops: state.ops.filter(o => o.id !== opId && !dependants(o)),
        rejected: [...state.rejected, { ...op, lastError: message.slice(0, 200) }].slice(-MAX_REJECTED),
    };
}

/** Drop synced facts older than the retention window (pending/queued work is never pruned). */
export function pruneState(state: LocalState, now: Date): LocalState {
    const cutoff = now.getTime() - CACHE_RETENTION_DAYS * 24 * 60 * 60 * 1000;
    const facts = state.facts.filter(f => f.sync !== 'synced' || Date.parse(f.captured_at) >= cutoff);
    return facts.length === state.facts.length ? state : { ...state, facts };
}

/** How many ops are still to send, for this account only. */
export function pendingOpCount(state: LocalState): number {
    return state.ops.filter(o => o.user_id === state.user_id).length;
}

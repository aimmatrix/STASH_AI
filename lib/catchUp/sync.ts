// lib/catchUp/sync.ts
//
// Sending queued check-in work to Supabase. The exact write shapes live here, in
// one place, and match supabase/migrations/20261104120000_catchup_checkins.sql
// (pinned by __tests__/catchUpMigrationContract.test.ts):
//
//   record     INSERT … ON CONFLICT (user_id, operation_id) DO NOTHING
//              — `upsert(..., { ignoreDuplicates: true })`, which needs INSERT
//              only. NEVER a DO UPDATE upsert: authenticated has column-level
//              UPDATE without id, so that fails 42501 (the profiles upsert bug).
//   undo       UPDATE undone_at      WHERE user_id = me AND operation_id = …
//   supersede  UPDATE superseded_at  WHERE user_id = me AND no_spend_date = …
//
// Ownership: an op is sent only while its owner is the signed-in account. A flush
// that is running when someone signs out stops writing (signOutEpoch).

import { signOutEpoch } from '../signOutEpoch';
import { isPermanentFailure, MAX_ATTEMPTS, nextRetryDelayMs } from './retry';
import { loadState, mutateState, type CatchUpStorage, defaultStorage } from './storage';
import {
    markOpAttempt,
    markOpDone,
    markOpRejected,
    mergeServerFacts,
} from './storeModel';
import { addDaysToKey } from './days';
import type { CatchUpFact, PendingOp } from './types';

export const CATCHUP_TABLE = 'catchup_checkins';

/** Columns the client may INSERT. Must equal the migration's GRANT INSERT list. */
export const CATCHUP_INSERT_COLUMNS = [
    'user_id', 'operation_id', 'kind', 'local_day', 'time_zone',
    'no_spend_date', 'scope', 'linked_operation_id', 'captured_at',
] as const;

/** Columns the client may UPDATE. Must equal the migration's GRANT UPDATE list. */
export const CATCHUP_UPDATE_COLUMNS = ['undone_at', 'superseded_at'] as const;

/** Columns read back. */
export const CATCHUP_SELECT_COLUMNS =
    'operation_id,user_id,kind,local_day,time_zone,no_spend_date,scope,linked_operation_id,captured_at,undone_at,superseded_at';

/** How far back the on-device cache is refreshed from the server. */
export const SERVER_READ_DAYS = 70;

/** While the table is not live yet (migration not applied), wait this long between tries. */
export const UNAVAILABLE_BACKOFF_MS = 10 * 60 * 1000;

/** Minimal slice of the supabase client the sync uses (so tests pass a stand-in). */
export interface CatchUpClient {
    from(table: string): any;
}

export type WriteOutcome = 'ok' | 'offline' | 'unavailable' | 'retry' | 'permanent';

interface ErrorLike { code?: string | null; message?: string | null; details?: string | null }

/**
 * Sort a failed write into what to do next:
 *  ok          — nothing to do (23505: the row already exists from an earlier attempt).
 *  offline     — no connection; stop, burn no attempt.
 *  unavailable — table/schema not live yet; keep the work, back off, burn no attempt.
 *  permanent   — the payload itself is refused (CHECK/NOT NULL/FK, bad data): park it.
 *  retry       — anything else (5xx, expired JWT, RLS 42501 a refresh may clear).
 */
export function classifyWriteError(error: ErrorLike | null | undefined): WriteOutcome {
    if (!error) return 'ok';
    const code = String(error.code ?? '');
    const text = `${error.message ?? ''} ${error.details ?? ''}`;
    if (code === '23505') return 'ok';
    if (code === 'PGRST205' || code === '42P01' || /schema cache|relation .* does not exist/i.test(text)) {
        return 'unavailable';
    }
    if (!code && /network|fetch|timed? ?out|timeout|abort|offline|internet|connection/i.test(text)) return 'offline';
    if (isPermanentFailure(error)) return 'permanent';
    return 'retry';
}

/** The INSERT payload for a fact: exactly the granted columns, nothing else. */
export function toInsertRow(fact: CatchUpFact): Record<(typeof CATCHUP_INSERT_COLUMNS)[number], unknown> {
    return {
        user_id: fact.user_id,
        operation_id: fact.operation_id,
        kind: fact.kind,
        local_day: fact.local_day,
        time_zone: fact.time_zone,
        no_spend_date: fact.no_spend_date,
        scope: fact.scope,
        linked_operation_id: fact.linked_operation_id,
        captured_at: fact.captured_at,
    };
}

async function sendOp(client: CatchUpClient, op: PendingOp, userId: string): Promise<ErrorLike | null> {
    const table = client.from(CATCHUP_TABLE);
    if (op.type === 'record') {
        const { error } = await table.upsert(toInsertRow(op.fact), {
            onConflict: 'user_id,operation_id',
            ignoreDuplicates: true,
        });
        return error ?? null;
    }
    if (op.type === 'undo') {
        const { error } = await table
            .update({ undone_at: op.at })
            .eq('user_id', userId)
            .eq('operation_id', op.operation_id)
            .is('undone_at', null);
        return error ?? null; // zero rows = already undone / nothing to undo: fine
    }
    const { error } = await table
        .update({ superseded_at: op.at })
        .eq('user_id', userId)
        .eq('kind', 'no_spend')
        .eq('no_spend_date', op.no_spend_date)
        .is('superseded_at', null)
        .is('undone_at', null);
    return error ?? null;
}

function errorMessage(e: unknown): ErrorLike {
    if (e && typeof e === 'object') return e as ErrorLike;
    return { message: String(e) };
}

/** Whether an op has waited out its backoff (fresh ops are always due). */
export function isOpDue(op: PendingOp, now: number, force: boolean): boolean {
    if (force) return true;
    if (!op.lastAttemptAt) return true;
    const last = Date.parse(op.lastAttemptAt);
    if (!Number.isFinite(last)) return true;
    const wait = op.lastError && /does not exist|schema cache|PGRST205|42P01/i.test(op.lastError)
        ? UNAVAILABLE_BACKOFF_MS
        : (op.attempts ?? 0) > 0 ? nextRetryDelayMs(op.attempts ?? 0) : 0;
    return now - last >= wait;
}

export interface FlushDeps {
    client: CatchUpClient;
    getSessionUserId: () => Promise<string | null>;
    now: () => Date;
    storage?: CatchUpStorage;
}

export interface FlushResult {
    /** Ops the server took (or already had). */
    sent: number;
    /** Ops still queued afterwards. */
    remaining: number;
    /** Ops the server permanently refused (parked). */
    rejected: number;
    /** Why nothing was attempted, if so. */
    skipped?: 'wrong_account' | 'in_flight' | 'signed_out' | 'empty';
}

let flushing: Promise<FlushResult> | null = null;

/** A flush asked for while one was running: one extra pass per account, merged, run after the current pass. */
interface ExtraPass {
    userId: string;
    deps: FlushDeps;
    force: boolean;
    waiters: ((result: FlushResult) => void)[];
}
let extraPasses: ExtraPass[] = [];

const NOTHING_SENT: FlushResult = { sent: 0, remaining: 0, rejected: 0 };

/**
 * Send queued work for `userId`, oldest first, stopping at the first failure that
 * means "try later" so an undo can never overtake the record it follows.
 * Refuses (and sends nothing) unless `userId` is the signed-in account, and
 * never touches ops owned by anyone else. Never throws.
 *
 * A flush asked for while another is running is not dropped: the running flush makes
 * one more pass when it finishes (requests made during it are merged into that one
 * pass), so an op written mid-flush does not wait for the next foreground. Passes run
 * strictly one after another, so ordering holds, and every pass re-checks the signed-in
 * account and the sign-out epoch itself, so nothing is written after a sign-out.
 * The caller's promise resolves with the result of the pass that covers its request.
 */
export function flushCatchUpQueue(
    userId: string,
    deps: FlushDeps,
    opts?: { force?: boolean },
): Promise<FlushResult> {
    const force = opts?.force === true;
    if (flushing) {
        return new Promise<FlushResult>((resolve) => {
            const existing = extraPasses.find((p) => p.userId === userId);
            if (existing) {
                existing.force = existing.force || force;
                existing.deps = deps;
                existing.waiters.push(resolve);
            } else {
                extraPasses.push({ userId, deps, force, waiters: [resolve] });
            }
        });
    }
    const pass = (id: string, d: FlushDeps, f: boolean) => doFlush(id, d, f).catch((): FlushResult => NOTHING_SENT);
    const run = (async () => {
        const first = await pass(userId, deps, force);
        while (extraPasses.length > 0) {
            const next = extraPasses.shift() as ExtraPass;
            const result = await pass(next.userId, next.deps, next.force);
            for (const resolve of next.waiters) resolve(result);
        }
        // Cleared in the same tick as the empty check above: a flush requested after this line starts its own run
        // instead of queuing into a pass that will never happen.
        flushing = null;
        return first;
    })().finally(() => {
        flushing = null;
        // Defensive: nothing may be left waiting if a pass above threw past its own catch.
        for (const left of extraPasses) for (const resolve of left.waiters) resolve(NOTHING_SENT);
        extraPasses = [];
    });
    flushing = run;
    return run;
}

async function doFlush(userId: string, deps: FlushDeps, force: boolean): Promise<FlushResult> {
    const storage = deps.storage ?? defaultStorage;
    const startEpoch = signOutEpoch();
    const fenced = () => signOutEpoch() !== startEpoch;

    const sessionUser = await deps.getSessionUserId();
    if (!sessionUser) return { sent: 0, remaining: 0, rejected: 0, skipped: 'signed_out' };
    if (sessionUser !== userId) return { sent: 0, remaining: 0, rejected: 0, skipped: 'wrong_account' };

    let sent = 0;
    let rejected = 0;
    const initial = await loadState(userId, storage);
    // Only this account's ops, in queue order. Another owner's op is never sent.
    const mine = initial.ops.filter(o => o.user_id === userId);
    if (mine.length === 0) return { sent: 0, remaining: 0, rejected: 0, skipped: 'empty' };

    for (const op of mine) {
        if (fenced()) break;
        const now = deps.now();
        if (!isOpDue(op, now.getTime(), force)) break; // keep order: nothing later may overtake it
        // A forced send (a save, a foreground, a reconnect) may skip the wait, but a failed forced try only counts
        // against the attempt budget when the op was due on its own backoff; otherwise a short outage would park
        // the person's check-in after five quick taps.
        const dueOnItsOwn = force ? isOpDue(op, now.getTime(), false) : true;

        let error: ErrorLike | null;
        try {
            error = await sendOp(deps.client, op, userId);
        } catch (e) {
            error = errorMessage(e);
        }
        if (fenced()) break; // signed out mid-flight: write nothing back

        const outcome = classifyWriteError(error);
        const message = String(error?.message ?? '');
        if (outcome === 'ok') {
            await mutateState(userId, s => ({ state: markOpDone(s, op.id), result: null }), storage);
            sent++;
            continue;
        }
        if (outcome === 'permanent') {
            await mutateState(userId, s => ({ state: markOpRejected(s, op.id, message), result: null }), storage);
            rejected++;
            continue; // a refused op never blocks the ones after it
        }
        if (outcome === 'retry') {
            const attempts = (op.attempts ?? 0) + 1;
            if (dueOnItsOwn && attempts >= MAX_ATTEMPTS) {
                await mutateState(userId, s => ({ state: markOpRejected(s, op.id, message || 'gave up'), result: null }), storage);
                rejected++;
                continue;
            }
            await mutateState(userId, s => ({ state: markOpAttempt(s, op.id, now, { message, countAttempt: dueOnItsOwn }), result: null }), storage);
            break;
        }
        // offline / unavailable: keep everything, burn no attempt, stop for now.
        await mutateState(userId, s => ({
            state: markOpAttempt(s, op.id, now, { message: outcome === 'unavailable' ? (message || 'schema cache') : undefined, countAttempt: false }),
            result: null,
        }), storage);
        break;
    }

    const after = await loadState(userId, storage);
    return { sent, remaining: after.ops.filter(o => o.user_id === userId).length, rejected };
}

/**
 * Read this account's recent facts from the server and fold them into the
 * on-device cache (monotone union; pending local work is kept). Returns false if
 * the read failed or the account is not the signed-in one. Never throws.
 */
export async function refreshCatchUpFromServer(userId: string, deps: FlushDeps): Promise<boolean> {
    const storage = deps.storage ?? defaultStorage;
    const startEpoch = signOutEpoch();
    try {
        const sessionUser = await deps.getSessionUserId();
        if (!sessionUser || sessionUser !== userId) return false;
        const now = deps.now();
        const todayish = now.toISOString().slice(0, 10);
        const cutoff = addDaysToKey(todayish, -SERVER_READ_DAYS) ?? todayish;
        const { data, error } = await deps.client
            .from(CATCHUP_TABLE)
            .select(CATCHUP_SELECT_COLUMNS)
            .eq('user_id', userId)
            .gte('local_day', cutoff)
            .order('local_day', { ascending: false })
            .limit(500);
        if (error || !Array.isArray(data)) return false;
        if (signOutEpoch() !== startEpoch) return false;
        await mutateState(userId, s => ({ state: mergeServerFacts(s, data, now), result: null }), storage);
        return true;
    } catch {
        return false;
    }
}

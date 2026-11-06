// lib/catchUp/controller.ts
//
// The imperative API other slices call: record, undo, supersede, read. Every
// function takes the owning `userId` explicitly (the hook passes `user?.id`) and
// its dependencies as an argument, so jest runs the real logic against a stand-in
// server and storage. `runtime.ts` supplies the real ones. Nothing here throws.
//
// Order that keeps money safe: the CALLER commits the expense first (queued or
// live), THEN records the fact with `linkedOperationId`. A fact that fails to
// write stays queued and is retried by the same operation id; the expense is
// never re-sent to repair progress, and a failed fact never un-saves an expense.

import { deviceTimeZone, isDayKey, localDayKey } from './days';
import { creditedDayCount, declaredNoSpendDates, todayState, weekProgress } from './derive';
import { isValidCatchUpOperationId, mintCatchUpOperationId } from './ids';
import { loadState, mutateState } from './storage';
import { applyRecord, applySupersede, applyUndo, pendingOpCount } from './storeModel';
import { flushCatchUpQueue, refreshCatchUpFromServer, type FlushDeps } from './sync';
import { CATCHUP_KINDS } from './types';
import type {
    CatchUpFact,
    CatchUpKind,
    CatchUpTodayState,
    LocalFact,
    NoSpendScope,
    WeekProgress,
} from './types';

export interface CatchUpDeps extends FlushDeps {
    timeZone?: () => string;
}

export interface RecordCatchUpInput {
    /** What the person did. Anything outside the four kinds is refused. */
    kind: CatchUpKind;
    /**
     * Stable id for THIS logical action. Mint it once when the sheet/flow opens
     * (mintCatchUpOperationId) and pass it on every retry and double tap. Omit it
     * only for a one-shot call that will never be retried.
     */
    operationId?: string;
    /** transactions.external_id of the expense this came from (not required for up_to_date / no_spend). */
    linkedOperationId?: string | null;
    /** no_spend only: the date declared. Defaults to the captured local day; may not be in the future. */
    noSpendDate?: string;
    /** no_spend only: what the claim covers. Required for no_spend. */
    scope?: NoSpendScope;
}

export type RecordFailureReason =
    | 'disabled'
    | 'invalid_kind'
    | 'invalid_input'
    | 'wrong_account'
    | 'persist_failed';

export type RecordCatchUpResult =
    | {
        ok: true;
        fact: CatchUpFact;
        operationId: string;
        /** true when this operation id (or this date's no-spend claim) was already recorded: nothing new was written. */
        duplicate: boolean;
        /** true once the server has it; false = "Saved on this phone — will sync". */
        synced: boolean;
    }
    | { ok: false; reason: RecordFailureReason; message?: string };

export interface UndoCatchUpResult {
    ok: boolean;
    /** false when this phone had never heard of the id (e.g. made on another device); the undo is still sent. */
    found: boolean;
    synced: boolean;
}

export interface CatchUpSnapshot {
    facts: LocalFact[];
    today: CatchUpTodayState;
    week: WeekProgress;
    /** Valid, still-standing no-spend dates (queued ones included). */
    declaredNoSpendDates: string[];
    /** Distinct credited days in the cached window. One per local day. */
    creditedDayCount: number;
    /** Work still waiting to reach the server. */
    pendingCount: number;
}

function withoutSync(f: LocalFact): CatchUpFact {
    return {
        operation_id: f.operation_id, user_id: f.user_id, kind: f.kind, local_day: f.local_day,
        time_zone: f.time_zone, no_spend_date: f.no_spend_date, scope: f.scope,
        linked_operation_id: f.linked_operation_id, captured_at: f.captured_at,
        undone_at: f.undone_at, superseded_at: f.superseded_at,
    };
}

const tz = (deps: CatchUpDeps) => (deps.timeZone ?? deviceTimeZone)();

function validate(input: RecordCatchUpInput, capturedDay: string): { ok: true; noSpendDate: string | null; scope: NoSpendScope | null } | { ok: false; reason: RecordFailureReason; message: string } {
    if (!input || typeof input !== 'object') return { ok: false, reason: 'invalid_input', message: 'input required' };
    if (!(CATCHUP_KINDS as readonly string[]).includes(input.kind as string)) {
        return { ok: false, reason: 'invalid_kind', message: `not a check-in kind: ${String(input.kind)}` };
    }
    if (input.operationId !== undefined && !isValidCatchUpOperationId(input.operationId)) {
        return { ok: false, reason: 'invalid_input', message: 'operationId must be 8..80 characters' };
    }
    if (input.kind === 'no_spend') {
        const date = input.noSpendDate ?? capturedDay;
        if (!isDayKey(date)) return { ok: false, reason: 'invalid_input', message: 'noSpendDate must be YYYY-MM-DD' };
        if (date > capturedDay) return { ok: false, reason: 'invalid_input', message: 'cannot declare a future day' };
        const scope = input.scope;
        if (!scope || scope.v !== 1 || typeof scope.all_tracked !== 'boolean') {
            return { ok: false, reason: 'invalid_input', message: 'no_spend needs a scope' };
        }
        if (JSON.stringify(scope).length > 2048) return { ok: false, reason: 'invalid_input', message: 'scope too large' };
        return { ok: true, noSpendDate: date, scope };
    }
    if (input.noSpendDate !== undefined || input.scope !== undefined) {
        return { ok: false, reason: 'invalid_input', message: 'noSpendDate/scope are for no_spend only' };
    }
    return { ok: true, noSpendDate: null, scope: null };
}

async function trySend(userId: string, deps: CatchUpDeps): Promise<void> {
    try {
        await flushCatchUpQueue(userId, deps, { force: true });
    } catch {
        // the work is queued; the next trigger sends it
    }
}

/**
 * Record one deliberate catch-up. The fact is made durable on this phone FIRST
 * (write-ahead), then sent; if sending fails it stays queued and replays with the
 * same operation id, under the same account, with its captured local day and zone.
 * Retries and double taps are no-ops. Never throws.
 */
export async function recordCatchUp(
    userId: string,
    input: RecordCatchUpInput,
    deps: CatchUpDeps,
): Promise<RecordCatchUpResult> {
    if (!userId) return { ok: false, reason: 'wrong_account', message: 'no signed-in account' };
    const now = deps.now();
    const zone = tz(deps);
    const capturedDay = localDayKey(now, zone);
    const v = validate(input, capturedDay);
    if (!v.ok) return v;

    const fact: CatchUpFact = {
        operation_id: input.operationId ?? mintCatchUpOperationId(),
        user_id: userId,
        kind: input.kind,
        local_day: capturedDay,
        time_zone: zone,
        no_spend_date: v.noSpendDate,
        scope: v.scope,
        linked_operation_id: input.linkedOperationId ?? null,
        captured_at: now.toISOString(),
        undone_at: null,
        superseded_at: null,
    };

    let recorded: { fact: LocalFact; duplicate: boolean };
    try {
        recorded = await mutateState(userId, s => {
            const r = applyRecord(s, fact, now);
            return { state: r.state, result: { fact: r.fact, duplicate: r.duplicate } };
        }, deps.storage);
    } catch (e) {
        return { ok: false, reason: 'persist_failed', message: e instanceof Error ? e.message : String(e) };
    }

    if (!recorded.duplicate || recorded.fact.sync === 'pending') await trySend(userId, deps);
    const after = (await loadState(userId, deps.storage)).facts.find(f => f.operation_id === recorded.fact.operation_id);
    const plain = withoutSync(after ?? recorded.fact);
    return {
        ok: true,
        fact: plain,
        operationId: plain.operation_id,
        duplicate: recorded.duplicate,
        synced: after?.sync === 'synced',
    };
}

/**
 * Undo a check-in, before or after it synced. Credit for the day drops at once
 * if nothing else qualifies that day. This reverses ONLY the check-in fact: the
 * caller reverses the linked expense through the existing expense undo. Never throws.
 */
export async function undoCatchUp(userId: string, operationId: string, deps: CatchUpDeps): Promise<UndoCatchUpResult> {
    if (!userId || !isValidCatchUpOperationId(operationId)) return { ok: false, found: false, synced: false };
    const now = deps.now();
    let found = false;
    try {
        found = await mutateState(userId, s => {
            const r = applyUndo(s, operationId, now);
            return { state: r.state, result: r.found };
        }, deps.storage);
    } catch {
        return { ok: false, found: false, synced: false };
    }
    await trySend(userId, deps);
    const left = (await loadState(userId, deps.storage)).ops.some(o => o.type === 'undo' && o.operation_id === operationId);
    return { ok: true, found, synced: !left };
}

/**
 * Real spending dated `spendDate` has arrived (saved by hand, scanned, imported,
 * or from a bank): end that date's zero-spend claim. The day keeps its credit.
 * Call it after ANY transaction lands for a past or present date; with no claim
 * it is a harmless no-op. Never throws.
 */
export async function supersedeNoSpendForDate(userId: string, spendDate: string, deps: CatchUpDeps): Promise<{ ok: boolean; affectedLocally: number }> {
    if (!userId || !isDayKey(spendDate)) return { ok: false, affectedLocally: 0 };
    const now = deps.now();
    let affected = 0;
    try {
        affected = await mutateState(userId, s => {
            const r = applySupersede(s, spendDate, now);
            return { state: r.state, result: r.affected };
        }, deps.storage);
    } catch {
        return { ok: false, affectedLocally: 0 };
    }
    await trySend(userId, deps);
    return { ok: true, affectedLocally: affected };
}

/** Today / this week / declared no-spend dates, derived from what this phone knows. */
export async function getCatchUpSnapshot(
    userId: string,
    deps: Pick<CatchUpDeps, 'now' | 'storage' | 'timeZone'>,
    opts?: { knownSpendDates?: ReadonlySet<string> },
): Promise<CatchUpSnapshot> {
    const state = await loadState(userId, deps.storage);
    const todayKey = localDayKey(deps.now(), (deps.timeZone ?? deviceTimeZone)());
    return {
        facts: state.facts,
        today: todayState(state.facts, todayKey),
        week: weekProgress(state.facts, todayKey),
        declaredNoSpendDates: declaredNoSpendDates(state.facts, opts?.knownSpendDates),
        creditedDayCount: creditedDayCount(state.facts),
        pendingCount: pendingOpCount(state),
    };
}

/** Send anything queued, then refresh the cache from the server. For app start / reconnect. */
export async function syncCatchUp(userId: string, deps: CatchUpDeps): Promise<void> {
    await trySend(userId, deps);
    await refreshCatchUpFromServer(userId, deps);
}

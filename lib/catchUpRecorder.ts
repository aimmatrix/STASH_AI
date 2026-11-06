// lib/catchUpRecorder.ts
//
// Turns "an expense / a reviewed scan was saved" (lib/catchUpSaveEvents.ts) into a
// check-in fact via the foundation API, and tells the open catch-up visit what
// happened. Pure of React: components/catchUp/CatchUpRecorder.tsx wires it up.
//
// Order of operations (CONTRACT.md "What other slices must do"):
//   1. The expense is ALREADY committed (live or queued) by the time this runs.
//   2. Record the fact with a stable operation id. If that write fails, the expense
//      stays saved and we say so (`factFailed`); we never resubmit the expense.
//   3. End the claim of "nothing spent" for every date real spending landed on.
//   4. One fact per batch (classifyReviewOutcome), never one per row.
//
// Nothing here can throw into a saving flow.

import { classifyReviewOutcome } from './catchUp';
import type { RecordCatchUpInput, RecordCatchUpResult, UndoCatchUpResult } from './catchUp';
import type { CatchUpFlowEvent } from './catchUpSaveEvents';
import type { CatchUpOutcome } from './catchUpSession';
import { clearAwaitingMethod, getCatchUpSession, patchCatchUpOutcome, setCatchUpOutcome } from './catchUpSession';
import { trackCatchUpComplete, trackCatchUpUndo } from './catchUpTelemetry';

export interface RecorderApi {
    userId: string;
    recordCatchUp: (input: RecordCatchUpInput) => Promise<RecordCatchUpResult>;
    undoCatchUp: (operationId: string) => Promise<UndoCatchUpResult>;
    supersedeNoSpendForDate: (spendDate: string) => Promise<{ ok: boolean; affectedLocally: number }>;
    now?: () => number;
}

/** txnId → fact operation id, so the toast's Undo can take the check-in back too. Per app run, small. */
const factByTxn = new Map<string, string>();
const MAX_TRACKED = 30;

function rememberTxn(txnId: string, operationId: string): void {
    factByTxn.set(txnId, operationId);
    while (factByTxn.size > MAX_TRACKED) {
        const first = factByTxn.keys().next();
        if (first.done) break;
        factByTxn.delete(first.value);
    }
}

export function resetRecorderForTests(): void {
    factByTxn.clear();
    tails.clear();
}

async function endNoSpendClaims(api: RecorderApi, dateKeys: readonly string[]): Promise<void> {
    for (const date of new Set(dateKeys)) {
        try {
            await api.supersedeNoSpendForDate(date);
        } catch {
            // a claim that cannot be ended here is also ended at read time (declaredNoSpendDates(knownSpendDates))
        }
    }
}

/** The visit this save belongs to (the person came through the sheet and has not come back yet), for analytics only. */
function openVisitOperationId(userId: string): string | undefined {
    const session = getCatchUpSession(userId);
    return session && (session.awaiting !== null || session.open) ? session.operationId : undefined;
}

/** Per account: the tail of the events handled so far. One account's events run strictly in arrival order. */
const tails = new Map<string, Promise<void>>();

/**
 * Handle one event. Events for the same account run one at a time, in the order they arrived, so an
 * `expense_undone` always runs after the save event it follows (the save is still on the network when Undo is tapped).
 * Resolves when this event is done; never rejects. Another account's events are never held up by this one.
 */
export function processCatchUpFlowEvent(event: CatchUpFlowEvent, api: RecorderApi): Promise<void> {
    const previous = tails.get(api.userId) ?? Promise.resolve();
    const run = previous.then(() => handleEvent(event, api));
    const tail = run.then(() => undefined, () => undefined);
    tails.set(api.userId, tail);
    void tail.then(() => {
        if (tails.get(api.userId) === tail) tails.delete(api.userId);
    });
    return run.catch(() => undefined);
}

async function handleEvent(event: CatchUpFlowEvent, api: RecorderApi): Promise<void> {
    const now = (api.now ?? Date.now)();
    try {
        if (event.type === 'expense_undone') {
            const operationId = factByTxn.get(event.txnId);
            if (!operationId) return;
            factByTxn.delete(event.txnId);
            const undone = await api.undoCatchUp(operationId);
            if (undone.ok) trackCatchUpUndo({ operationId });
            return;
        }

        if (event.type === 'reviewed_up_to_date') {
            const result = await api.recordCatchUp({ kind: 'up_to_date', operationId: event.operationId });
            const outcome: CatchUpOutcome = {
                kind: 'up_to_date', savedRows: 0, queuedRows: 0, unresolvedRows: 0,
                operationId: event.operationId,
                factSynced: result.ok && result.synced, factFailed: !result.ok,
                txnId: null, noSpendDate: null, at: now,
            };
            if (result.ok) trackCatchUpComplete({ userId: api.userId, kind: 'up_to_date', savedRows: 0, unresolvedRows: 0, synced: result.synced, operationId: event.operationId, duplicate: result.duplicate, offerOperationId: openVisitOperationId(api.userId) });
            setCatchUpOutcome(api.userId, outcome, now);
            return;
        }

        // expenses_saved. Remember which fact this expense belongs to BEFORE any network call, so the toast's Undo can
        // always find it (it waits its turn behind this event, and the link does not depend on the write succeeding).
        if (event.txnId) rememberTxn(event.txnId, event.operationId);

        // Spending landed: end "nothing spent" for those dates whatever happens to the fact.
        await endNoSpendClaims(api, event.dateKeys);

        const kind = event.source === 'manual'
            ? (event.savedRows > 0 ? 'expense_save' : null)
            : classifyReviewOutcome({
                foundRows: Math.max(event.foundRows, event.savedRows + event.duplicateRows + event.unresolvedRows),
                savedRows: event.savedRows,
                duplicateRows: event.duplicateRows,
                unresolvedRows: event.unresolvedRows,
            }).kind;
        // A scan with nothing durably saved, nothing duplicate-confirmed: no check-in, no "caught up".
        if (kind === null) return;

        const result = await api.recordCatchUp({
            kind,
            operationId: event.operationId,
            ...(event.linkedOperationId ? { linkedOperationId: event.linkedOperationId } : {}),
        });
        // Analytics: a catch-up ended with a durable save (a partial batch and a retry are filtered inside).
        if (result.ok) {
            trackCatchUpComplete({
                userId: api.userId, kind, savedRows: event.savedRows, unresolvedRows: event.unresolvedRows,
                synced: result.synced, operationId: event.operationId, duplicate: result.duplicate,
                offerOperationId: openVisitOperationId(api.userId),
            });
        }

        // A typed spend is acknowledged by Quick Expense's own toast ("logged" + Undo), which stays the one
        // confirmation and the one Undo for it: the sheet does not reopen over it. The fact still counts.
        if (event.source === 'manual') {
            clearAwaitingMethod(api.userId);
            return;
        }

        const outcome: CatchUpOutcome = {
            kind,
            savedRows: event.savedRows,
            queuedRows: event.queuedRows,
            unresolvedRows: event.unresolvedRows,
            operationId: event.operationId,
            factSynced: result.ok && result.synced,
            factFailed: !result.ok,
            txnId: event.txnId,
            txnExternalIds: event.undoExternalIds && event.undoExternalIds.length > 0 ? event.undoExternalIds : null,
            noSpendDate: null,
            at: now,
        };
        setCatchUpOutcome(api.userId, outcome, now);
    } catch {
        // never into the saving flow
    }
}

/** The fact synced after the sheet showed "saved on this phone". */
export function noteFactSynced(userId: string): void {
    patchCatchUpOutcome(userId, { factSynced: true });
}

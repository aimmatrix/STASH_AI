// lib/catchUpBatchUndo.ts
//
// Undo for a reviewed screenshot scan inside a catch-up visit (logging brief §3:
// "Undo works"). The scanner gives every row a stable idempotency key
// (transactions.external_id = 'local:<opKey>'), so the batch is found again by
// those keys, never by amount or merchant.
//
// Each row goes through the EXISTING deleteTransaction (lib/transactionEdit.ts),
// which reverses the row's balance effect before deleting it and compensates if
// the delete fails. Nothing here moves a balance by itself, so a retry cannot
// reverse a row twice: a row already deleted is simply not found again.
//
// Offered only for a batch whose rows all reached the server during this visit
// (none on this phone's queue, none refused). Anything else is removed from
// Activity, as before.

import { deleteTransaction } from './transactionEdit';
import { supabase } from './supabase';

export interface BatchUndoResult {
    /** Every row of the batch is gone from the server. */
    ok: boolean;
    /** Rows removed by this call. */
    removed: number;
    /** external_ids still on the server (their delete failed, or the lookup did). A retry passes these. */
    remaining: string[];
}

export interface BatchUndoDeps {
    findRows: (userId: string, externalIds: readonly string[]) => Promise<{ rows: { id: string; external_id: string }[] | null; error: unknown }>;
    deleteRow: (userId: string, id: string) => Promise<{ error?: unknown }>;
}

const realDeps: BatchUndoDeps = {
    findRows: async (userId, externalIds) => {
        const { data, error } = await supabase
            .from('transactions')
            .select('id, external_id')
            .eq('user_id', userId)
            .in('external_id', [...externalIds]);
        return { rows: (data as { id: string; external_id: string }[] | null) ?? null, error };
    },
    deleteRow: (userId, id) => deleteTransaction({ userId, id }),
};

/** One batch undo at a time per account: a second tap while one runs gets the first one's result. */
const inFlight = new Map<string, Promise<BatchUndoResult>>();

export function undoScanBatchRows(
    userId: string,
    externalIds: readonly string[],
    deps: BatchUndoDeps = realDeps,
): Promise<BatchUndoResult> {
    const running = inFlight.get(userId);
    if (running) return running;
    const run = runUndo(userId, externalIds, deps).finally(() => {
        if (inFlight.get(userId) === run) inFlight.delete(userId);
    });
    inFlight.set(userId, run);
    return run;
}

async function runUndo(userId: string, externalIds: readonly string[], deps: BatchUndoDeps): Promise<BatchUndoResult> {
    const wanted = Array.from(new Set(externalIds.filter((id) => typeof id === 'string' && id.length > 0)));
    if (wanted.length === 0) return { ok: true, removed: 0, remaining: [] };
    let found: { id: string; external_id: string }[];
    try {
        const { rows, error } = await deps.findRows(userId, wanted);
        if (error || !rows) return { ok: false, removed: 0, remaining: wanted };
        found = rows;
    } catch {
        return { ok: false, removed: 0, remaining: wanted };
    }
    // A key with no row is already gone (removed from Activity, or by an earlier try): nothing to reverse.
    const remaining: string[] = [];
    let removed = 0;
    for (const row of found) {
        try {
            const { error } = await deps.deleteRow(userId, row.id);
            if (error) remaining.push(row.external_id);
            else removed += 1;
        } catch {
            remaining.push(row.external_id);
        }
    }
    return { ok: remaining.length === 0, removed, remaining };
}

export function resetBatchUndoForTests(): void {
    inFlight.clear();
}

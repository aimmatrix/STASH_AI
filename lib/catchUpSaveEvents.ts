// lib/catchUpSaveEvents.ts
//
// "Something durable just happened in an existing logging flow": the places that
// already save an expense (Quick Expense, the screenshot scanner) report it here,
// and the catch-up recorder (components/catchUp/CatchUpRecorder.tsx) turns it into
// a check-in fact. The saving flows never import lib/catchUp, so they cannot be
// slowed, blocked or broken by it.
//
// Flag off = nobody subscribes = every report below is a no-op. Reports carry
// counts, local day keys and ids only: never amounts, merchants or free text.
// Listeners never throw into the saving flow.

export type CatchUpFlowEvent =
    | {
        type: 'expenses_saved';
        /** Where the save came from. */
        source: 'manual' | 'scan';
        /** Rows durably saved (committed, or stored on this phone's queue). */
        savedRows: number;
        /** Of those, rows that are on this phone only so far. */
        queuedRows: number;
        /** Rows the scan found at all (manual: 1). */
        foundRows: number;
        /** Rows the person confirmed already exist, not saved again. */
        duplicateRows: number;
        /** Rows still needing an answer (nothing was written for them). */
        unresolvedRows: number;
        /** Local 'YYYY-MM-DD' of each saved row, for ending that day's no-spend claim. */
        dateKeys: string[];
        /** One id per logical save (a manual expense's external id, a scan batch's id). Retries reuse it. */
        operationId: string;
        /** The committed transactions row of a single manual save, when the server has it (for Undo). */
        txnId: string | null;
        /** transactions.external_id of a single manual save (links the fact to its expense); null for a batch. */
        linkedOperationId: string | null;
    }
    | {
        type: 'reviewed_up_to_date';
        duplicateRows: number;
        operationId: string;
    }
    | {
        /** The person took a saved expense back (the toast's Undo). */
        type: 'expense_undone';
        txnId: string;
    };

type Listener = (event: CatchUpFlowEvent) => void;

const listeners = new Set<Listener>();

/** True while a recorder is listening (the flag is on). Saving flows may skip work when false. */
export function isCatchUpFlowObserved(): boolean {
    return listeners.size > 0;
}

export function subscribeCatchUpFlowEvents(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

/** Report an event to the recorder. Never throws, whatever a listener does. */
export function reportCatchUpFlowEvent(event: CatchUpFlowEvent): void {
    if (listeners.size === 0) return;
    for (const listener of Array.from(listeners)) {
        try {
            listener(event);
        } catch {
            // a recorder fault must never reach the saving flow
        }
    }
}

/** Local calendar day key ('YYYY-MM-DD') of a transaction date. Pure; the device zone, like the rest of the app. */
export function expenseDayKey(at: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
}

/** The catch-up operation id for a manual expense: derived from its external id so a double report is one fact. */
export function manualOperationId(externalId: string): string {
    const body = externalId.replace(/^local:/, '');
    return `catchup:x:${body}`.slice(0, 80);
}

/**
 * A single typed expense is durable (committed, or stored on this phone's queue).
 * Called by Quick Expense after its own save; never throws, does nothing without a recorder.
 */
export function reportManualExpenseSaved(args: {
    externalId: string;
    /** ISO time the expense is dated (today, or yesterday when backdated). */
    createdAtIso: string;
    /** On this phone's queue only so far. */
    queued: boolean;
    /** The committed transactions row, when the server has it. */
    txnId: string | null;
}): void {
    if (listeners.size === 0) return;
    const at = new Date(args.createdAtIso);
    reportCatchUpFlowEvent({
        type: 'expenses_saved',
        source: 'manual',
        savedRows: 1,
        queuedRows: args.queued ? 1 : 0,
        foundRows: 1,
        duplicateRows: 0,
        unresolvedRows: 0,
        dateKeys: Number.isNaN(at.getTime()) ? [] : [expenseDayKey(at)],
        operationId: manualOperationId(args.externalId),
        txnId: args.txnId,
        linkedOperationId: args.externalId,
    });
}

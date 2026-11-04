/**
 * The toast's Undo can always find the fact: the txn -> fact link is remembered before any network call, and one
 * account's recorder events run in arrival order, so an `expense_undone` never overtakes the save it follows.
 */
import { processCatchUpFlowEvent, resetRecorderForTests, type RecorderApi } from '../lib/catchUpRecorder';
import { manualOperationId, type CatchUpFlowEvent } from '../lib/catchUpSaveEvents';
import { resetCatchUpSessionForTests } from '../lib/catchUpSession';

jest.mock('../lib/catchUpTelemetry', () => ({ trackCatchUpComplete: jest.fn(), trackCatchUpUndo: jest.fn() }));

const U = 'aaaaaaaa-0000-4000-8000-000000000001';
const V = 'bbbbbbbb-0000-4000-8000-000000000002';
const EXTERNAL = 'local:11111111-2222-4333-8444-555555555555';
const OP = manualOperationId(EXTERNAL);

const saved = (over: Partial<Extract<CatchUpFlowEvent, { type: 'expenses_saved' }>> = {}): CatchUpFlowEvent => ({
    type: 'expenses_saved', source: 'manual', savedRows: 1, queuedRows: 0, foundRows: 1, duplicateRows: 0, unresolvedRows: 0,
    dateKeys: ['2026-11-04'], operationId: OP, txnId: 'txn-1', linkedOperationId: EXTERNAL, ...over,
});
const undone = (txnId = 'txn-1'): CatchUpFlowEvent => ({ type: 'expense_undone', txnId });

function deferred<T>() {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((r) => { resolve = r; });
    return { promise, resolve };
}
const flush = async () => { for (let i = 0; i < 10; i += 1) await Promise.resolve(); };

function makeApi(userId: string, log: string[], over: Partial<RecorderApi> = {}): RecorderApi {
    return {
        userId,
        recordCatchUp: jest.fn(async () => { log.push(`record:${userId}`); return { ok: true as const, fact: {} as never, operationId: OP, duplicate: false, synced: true }; }),
        undoCatchUp: jest.fn(async (id: string) => { log.push(`undo:${id}`); return { ok: true, found: true, synced: true }; }),
        supersedeNoSpendForDate: jest.fn(async () => { log.push('supersede'); return { ok: true, affectedLocally: 0 }; }),
        now: () => Date.now(),
        ...over,
    };
}

beforeEach(() => { resetRecorderForTests(); resetCatchUpSessionForTests(); });

it('Undo tapped while the save is still on the network runs after it, and takes the fact back', async () => {
    const log: string[] = [];
    const gate = deferred<{ ok: true; affectedLocally: number }>();
    const api = makeApi(U, log, {
        supersedeNoSpendForDate: jest.fn(async () => { log.push('supersede:start'); const r = await gate.promise; log.push('supersede:end'); return r; }),
    });
    const save = processCatchUpFlowEvent(saved(), api);
    const undo = processCatchUpFlowEvent(undone(), api);
    await flush();
    // The save is stuck in its first round trip; the undo has not run, and has not been dropped.
    expect(api.undoCatchUp).not.toHaveBeenCalled();
    gate.resolve({ ok: true, affectedLocally: 0 });
    await Promise.all([save, undo]);
    expect(log).toEqual(['supersede:start', 'supersede:end', 'record:' + U, 'undo:' + OP]);
});

it('the link is remembered before any network call: a fact write that fails still lets Undo name its operation', async () => {
    const log: string[] = [];
    const api = makeApi(U, log, { recordCatchUp: jest.fn(async () => ({ ok: false as const, reason: 'persist_failed' as const })) });
    await processCatchUpFlowEvent(saved(), api);
    await processCatchUpFlowEvent(undone(), api);
    expect(api.undoCatchUp).toHaveBeenCalledWith(OP);
});

it('a record that throws does not break the account\'s chain', async () => {
    const log: string[] = [];
    const api = makeApi(U, log, { recordCatchUp: jest.fn(async () => { throw new Error('boom'); }) });
    await expect(processCatchUpFlowEvent(saved(), api)).resolves.toBeUndefined();
    await processCatchUpFlowEvent(undone(), api);
    expect(api.undoCatchUp).toHaveBeenCalledWith(OP);
});

it('events for the same account keep arrival order even when an earlier one is slow', async () => {
    const log: string[] = [];
    const gate = deferred<void>();
    const api = makeApi(U, log, {
        recordCatchUp: jest.fn(async (input) => { await gate.promise; log.push(`record:${input.operationId}`); return { ok: true as const, fact: {} as never, operationId: input.operationId ?? '', duplicate: false, synced: true }; }),
    });
    const first = processCatchUpFlowEvent(saved({ operationId: 'catchup:00000000-0000-4000-8000-0000000000a1', txnId: null, linkedOperationId: null, source: 'scan', foundRows: 1 }), api);
    const second = processCatchUpFlowEvent(saved({ operationId: 'catchup:00000000-0000-4000-8000-0000000000a2', txnId: null, linkedOperationId: null, source: 'scan', foundRows: 1 }), api);
    gate.resolve();
    await Promise.all([first, second]);
    expect(log.filter((l) => l.startsWith('record:'))).toEqual(['record:catchup:00000000-0000-4000-8000-0000000000a1', 'record:catchup:00000000-0000-4000-8000-0000000000a2']);
});

it('another account is never held up by a stuck one', async () => {
    const log: string[] = [];
    const gate = deferred<void>();
    const stuck = makeApi(U, log, { recordCatchUp: jest.fn(async () => { await gate.promise; return { ok: false as const, reason: 'disabled' as const }; }) });
    const free = makeApi(V, log);
    const a = processCatchUpFlowEvent(saved(), stuck);
    await processCatchUpFlowEvent(saved({ operationId: 'catchup:00000000-0000-4000-8000-0000000000b9', txnId: null, linkedOperationId: null, source: 'scan' }), free);
    expect(log).toContain('record:' + V);
    gate.resolve();
    await a;
});

/**
 * lib/catchUpRecorder.ts -> lib/catchUpTelemetry.ts: what the recorder asks the analytics adapter for, against the real
 * foundation and its stand-in server. A completion is reported only after the fact is durable, a failed write reports
 * nothing, a partial batch carries its unresolved count, and a save that came through the open sheet names that visit.
 */
import { recordCatchUp, supersedeNoSpendForDate, undoCatchUp } from '../lib/catchUp/controller';
import { processCatchUpFlowEvent, resetRecorderForTests, type RecorderApi } from '../lib/catchUpRecorder';
import { manualOperationId, type CatchUpFlowEvent } from '../lib/catchUpSaveEvents';
import { beginCatchUpMethod, openCatchUpSession, resetCatchUpSessionForTests } from '../lib/catchUpSession';
import { createHarness, type Harness } from './helpers/catchUpFakes';

const mockTrack = { trackCatchUpComplete: jest.fn(), trackCatchUpUndo: jest.fn() };
jest.mock('../lib/catchUpTelemetry', () => ({
    trackCatchUpComplete: (...a: unknown[]) => mockTrack.trackCatchUpComplete(...a),
    trackCatchUpUndo: (...a: unknown[]) => mockTrack.trackCatchUpUndo(...a),
}));

const A = 'aaaaaaaa-0000-4000-8000-000000000001';
let h: Harness;
let api: RecorderApi;
beforeEach(() => {
    jest.clearAllMocks();
    h = createHarness(A);
    resetRecorderForTests();
    resetCatchUpSessionForTests();
    api = {
        userId: A,
        recordCatchUp: (input) => recordCatchUp(A, input, h.deps),
        undoCatchUp: (id) => undoCatchUp(A, id, h.deps),
        supersedeNoSpendForDate: (d) => supersedeNoSpendForDate(A, d, h.deps),
        now: () => h.clock.now.getTime(),
    };
});

const scan = (over: Partial<Extract<CatchUpFlowEvent, { type: 'expenses_saved' }>> = {}): CatchUpFlowEvent => ({
    type: 'expenses_saved', source: 'scan', savedRows: 3, queuedRows: 0, foundRows: 3, duplicateRows: 0, unresolvedRows: 0,
    dateKeys: ['2026-11-04'], operationId: 'catchup:00000000-0000-4000-8000-0000000000b1', txnId: null, linkedOperationId: null, ...over,
});

describe('a saved batch', () => {
    it('reports one completion for the whole batch, after the fact is durable, naming the open visit', async () => {
        const visit = openCatchUpSession(A, h.clock.now.getTime());
        beginCatchUpMethod(A, 'scan');
        await processCatchUpFlowEvent(scan({ savedRows: 7, foundRows: 7 }), api);
        expect(h.server.rows.filter((r) => r.kind === 'reviewed_import')).toHaveLength(1);
        expect(mockTrack.trackCatchUpComplete).toHaveBeenCalledTimes(1);
        expect(mockTrack.trackCatchUpComplete).toHaveBeenCalledWith({
            userId: A, kind: 'reviewed_import', savedRows: 7, unresolvedRows: 0, synced: true,
            operationId: 'catchup:00000000-0000-4000-8000-0000000000b1', duplicate: false, offerOperationId: visit.operationId,
        });
    });

    it('a save with no visit open carries no visit id (a plain Add expense from Home)', async () => {
        await processCatchUpFlowEvent(scan(), api);
        expect(mockTrack.trackCatchUpComplete).toHaveBeenCalledWith(expect.objectContaining({ offerOperationId: undefined }));
    });

    it('a partial batch is passed with its unresolved count (the adapter will not claim a catch-up)', async () => {
        openCatchUpSession(A, h.clock.now.getTime());
        beginCatchUpMethod(A, 'scan');
        await processCatchUpFlowEvent(scan({ savedRows: 3, foundRows: 5, unresolvedRows: 2 }), api);
        expect(mockTrack.trackCatchUpComplete).toHaveBeenCalledWith(expect.objectContaining({ savedRows: 3, unresolvedRows: 2 }));
    });

    it('a scan that saved nothing reports nothing', async () => {
        await processCatchUpFlowEvent(scan({ savedRows: 0, foundRows: 2, unresolvedRows: 2 }), api);
        expect(mockTrack.trackCatchUpComplete).not.toHaveBeenCalled();
    });

    it('a write that failed reports nothing, and the expense stays saved', async () => {
        const failing: RecorderApi = { ...api, recordCatchUp: async () => ({ ok: false, reason: 'persist_failed' }) };
        await processCatchUpFlowEvent(scan(), failing);
        expect(mockTrack.trackCatchUpComplete).not.toHaveBeenCalled();
    });

    it('a retry of the same batch reports duplicate so the adapter claims nothing new', async () => {
        await processCatchUpFlowEvent(scan(), api);
        await processCatchUpFlowEvent(scan(), api);
        expect(mockTrack.trackCatchUpComplete.mock.calls.map((c) => c[0].duplicate)).toEqual([false, true]);
    });
});

describe('a typed spend, "already up to date", and an undo', () => {
    it('a typed spend reports its own catchup:x: id, which the adapter reads the uuid out of', async () => {
        const externalId = 'local:11111111-2222-4333-8444-555555555555';
        await processCatchUpFlowEvent({
            type: 'expenses_saved', source: 'manual', savedRows: 1, queuedRows: 0, foundRows: 1, duplicateRows: 0, unresolvedRows: 0,
            dateKeys: ['2026-11-04'], operationId: manualOperationId(externalId), txnId: 'txn-1', linkedOperationId: externalId,
        }, api);
        expect(mockTrack.trackCatchUpComplete).toHaveBeenCalledWith(expect.objectContaining({
            kind: 'expense_save', operationId: 'catchup:x:11111111-2222-4333-8444-555555555555',
        }));
    });

    it('reviewed "already up to date" is a completion of kind up_to_date', async () => {
        await processCatchUpFlowEvent({ type: 'reviewed_up_to_date', duplicateRows: 4, operationId: 'catchup:00000000-0000-4000-8000-0000000000c1' }, api);
        expect(mockTrack.trackCatchUpComplete).toHaveBeenCalledWith(expect.objectContaining({ kind: 'up_to_date', savedRows: 0, userId: A }));
    });

    it('the toast\'s Undo reports the undo of the fact it saved, once the foundation took it back', async () => {
        const externalId = 'local:11111111-2222-4333-8444-555555555555';
        await processCatchUpFlowEvent({
            type: 'expenses_saved', source: 'manual', savedRows: 1, queuedRows: 0, foundRows: 1, duplicateRows: 0, unresolvedRows: 0,
            dateKeys: ['2026-11-04'], operationId: manualOperationId(externalId), txnId: 'txn-1', linkedOperationId: externalId,
        }, api);
        await processCatchUpFlowEvent({ type: 'expense_undone', txnId: 'txn-1' }, api);
        expect(mockTrack.trackCatchUpUndo).toHaveBeenCalledWith({ operationId: manualOperationId(externalId) });
        // An unknown expense is not a catch-up undo.
        await processCatchUpFlowEvent({ type: 'expense_undone', txnId: 'txn-other' }, api);
        expect(mockTrack.trackCatchUpUndo).toHaveBeenCalledTimes(1);
    });
});

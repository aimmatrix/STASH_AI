/**
 * The recorder: existing save flows report a durable save, the foundation records ONE fact
 * for it. Run against the real foundation and its stand-in server (no mocks of lib/catchUp),
 * so "no-spend creates no transaction", "an expense save ends that day's no-spend", "the
 * expense stays saved if the fact write fails" and "a partial save is never caught up" are
 * proven end to end.
 */
import { getCatchUpSnapshot, recordCatchUp, supersedeNoSpendForDate, undoCatchUp } from '../lib/catchUp/controller';
import { processCatchUpFlowEvent, resetRecorderForTests, type RecorderApi } from '../lib/catchUpRecorder';
import {
    expenseDayKey,
    manualOperationId,
    reportCatchUpFlowEvent,
    reportManualExpenseSaved,
    subscribeCatchUpFlowEvents,
    type CatchUpFlowEvent,
} from '../lib/catchUpSaveEvents';
import {
    beginCatchUpMethod,
    getCatchUpSession,
    openCatchUpSession,
    resetCatchUpSessionForTests,
} from '../lib/catchUpSession';
import { createHarness, type Harness } from './helpers/catchUpFakes';

const A = 'aaaaaaaa-0000-4000-8000-000000000001';
const ALL_TRACKED = { v: 1 as const, all_tracked: true };

let h: Harness;
let api: RecorderApi;
beforeEach(() => {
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

const awaitingScan = () => {
    openCatchUpSession(A, h.clock.now.getTime());
    beginCatchUpMethod(A, 'scan');
};

const scanEvent = (over: Partial<Extract<CatchUpFlowEvent, { type: 'expenses_saved' }>> = {}): CatchUpFlowEvent => ({
    type: 'expenses_saved', source: 'scan', savedRows: 3, queuedRows: 0, foundRows: 3, duplicateRows: 0, unresolvedRows: 0,
    dateKeys: ['2026-11-02', '2026-11-03', '2026-11-04'], operationId: 'catchup:batch-0001', txnId: null, linkedOperationId: null, ...over,
});

describe('a screenshot batch', () => {
    it('records ONE reviewed_import fact for the whole batch, never one per row', async () => {
        awaitingScan();
        await processCatchUpFlowEvent(scanEvent({ savedRows: 7, foundRows: 7 }), api);
        expect(h.server.rows.filter((r) => r.kind === 'reviewed_import')).toHaveLength(1);
        expect(getCatchUpSession(A)?.outcome).toMatchObject({ kind: 'reviewed_import', savedRows: 7, unresolvedRows: 0, factSynced: true, factFailed: false });
    });

    it('a retry of the same batch is the same fact (idempotent by operation id)', async () => {
        awaitingScan();
        await processCatchUpFlowEvent(scanEvent(), api);
        await processCatchUpFlowEvent(scanEvent(), api);
        expect(h.server.rows).toHaveLength(1);
    });

    it('a partial save credits what was saved and is NEVER all caught up', async () => {
        awaitingScan();
        await processCatchUpFlowEvent(scanEvent({ savedRows: 2, foundRows: 3, unresolvedRows: 1 }), api);
        const outcome = getCatchUpSession(A)?.outcome;
        expect(outcome).toMatchObject({ kind: 'reviewed_import', savedRows: 2, unresolvedRows: 1 });
        expect(h.server.rows).toHaveLength(1);
    });

    it('nothing durably saved and nothing confirmed: no fact and no outcome', async () => {
        awaitingScan();
        await processCatchUpFlowEvent(scanEvent({ savedRows: 0, foundRows: 3, unresolvedRows: 3, dateKeys: [] }), api);
        expect(h.server.rows).toHaveLength(0);
        expect(getCatchUpSession(A)?.outcome).toBeNull();
    });

    it('a failed fact write keeps the outcome (the expenses ARE saved) and flags the fact', async () => {
        awaitingScan();
        const failing: RecorderApi = { ...api, recordCatchUp: async () => ({ ok: false, reason: 'persist_failed' }) };
        await processCatchUpFlowEvent(scanEvent(), failing);
        expect(getCatchUpSession(A)?.outcome).toMatchObject({ savedRows: 3, factFailed: true, factSynced: false });
    });

    it('offline: the fact is durable on the phone and the outcome says it is not synced yet', async () => {
        awaitingScan();
        h.server.failNext.push({ code: '', message: 'TypeError: Network request failed' });
        await processCatchUpFlowEvent(scanEvent({ queuedRows: 3, dateKeys: [] }), api);
        expect(getCatchUpSession(A)?.outcome).toMatchObject({ factSynced: false, factFailed: false, queuedRows: 3 });
        expect((await getCatchUpSnapshot(A, h.deps)).pendingCount).toBeGreaterThan(0);
    });

    it('a duplicate-only review is an explicit up_to_date, not an expense save', async () => {
        awaitingScan();
        await processCatchUpFlowEvent({ type: 'reviewed_up_to_date', duplicateRows: 4, operationId: 'catchup:upto-0001' }, api);
        expect(h.server.rows).toMatchObject([{ kind: 'up_to_date' }]);
        expect(getCatchUpSession(A)?.outcome).toMatchObject({ kind: 'up_to_date', savedRows: 0 });
    });
});

describe('Nothing today and spending', () => {
    it('a no-spend creates no transaction and moves no balance (a fact, not an expense)', async () => {
        await recordCatchUp(A, { kind: 'no_spend', noSpendDate: '2026-11-04', scope: ALL_TRACKED }, h.deps);
        // The fact store is the only thing written: one row of check-in fields, nothing money-shaped on it.
        expect(Object.keys(h.server.rows[0] ?? {}).some((k) => /amount|balance|merchant|category/i.test(k))).toBe(false);
        expect(h.server.rows.map((r) => r.kind)).toEqual(['no_spend']);
    });

    it('an expense saved for that date ends the claim, and the day keeps its credit', async () => {
        await recordCatchUp(A, { kind: 'no_spend', noSpendDate: '2026-11-04', scope: ALL_TRACKED, operationId: 'catchup:nospend-01' }, h.deps);
        expect((await getCatchUpSnapshot(A, h.deps)).declaredNoSpendDates).toEqual(['2026-11-04']);

        await processCatchUpFlowEvent({
            type: 'expenses_saved', source: 'manual', savedRows: 1, queuedRows: 0, foundRows: 1, duplicateRows: 0, unresolvedRows: 0,
            dateKeys: ['2026-11-04'], operationId: manualOperationId('local:abc-123'), txnId: 't1', linkedOperationId: 'local:abc-123',
        }, api);

        const snap = await getCatchUpSnapshot(A, h.deps);
        expect(snap.declaredNoSpendDates).toEqual([]);          // the zero-spend claim is gone
        expect(snap.creditedDayCount).toBe(1);                  // the day is still credited, once
        expect(h.server.rows.find((r) => r.kind === 'no_spend')?.superseded_at).toBeTruthy();
    });

    it('supersession happens even when the expense fact itself cannot be written', async () => {
        await recordCatchUp(A, { kind: 'no_spend', noSpendDate: '2026-11-04', scope: ALL_TRACKED }, h.deps);
        const failing: RecorderApi = { ...api, recordCatchUp: async () => ({ ok: false, reason: 'persist_failed' }) };
        await processCatchUpFlowEvent(scanEvent({ dateKeys: ['2026-11-04'] }), failing);
        expect((await getCatchUpSnapshot(A, h.deps)).declaredNoSpendDates).toEqual([]);
    });

    it('a scan of several days ends only those days', async () => {
        for (const d of ['2026-11-02', '2026-11-03', '2026-11-04']) {
            await recordCatchUp(A, { kind: 'no_spend', noSpendDate: d, scope: ALL_TRACKED, operationId: `catchup:ns-${d}` }, h.deps);
        }
        await processCatchUpFlowEvent(scanEvent({ dateKeys: ['2026-11-02', '2026-11-02'] }), api);
        expect((await getCatchUpSnapshot(A, h.deps)).declaredNoSpendDates.sort()).toEqual(['2026-11-03', '2026-11-04']);
    });
});

describe('a typed expense', () => {
    const manual = (txnId: string | null = 't1'): CatchUpFlowEvent => ({
        type: 'expenses_saved', source: 'manual', savedRows: 1, queuedRows: txnId ? 0 : 1, foundRows: 1, duplicateRows: 0, unresolvedRows: 0,
        dateKeys: ['2026-11-04'], operationId: manualOperationId('local:11111111-2222'), txnId, linkedOperationId: 'local:11111111-2222',
    });

    it('records expense_save linked to the expense, and does not reopen the sheet over the toast', async () => {
        openCatchUpSession(A, h.clock.now.getTime());
        beginCatchUpMethod(A, 'type');
        await processCatchUpFlowEvent(manual(), api);
        expect(h.server.rows).toMatchObject([{ kind: 'expense_save', linked_operation_id: 'local:11111111-2222' }]);
        const session = getCatchUpSession(A);
        expect(session?.open).toBe(false);
        expect(session?.awaiting).toBeNull();
        expect(session?.outcome).toBeNull();
    });

    it('the same expense reported twice (queued, then committed) is one fact', async () => {
        await processCatchUpFlowEvent(manual(null), api);
        await processCatchUpFlowEvent(manual('t1'), api);
        expect(h.server.rows).toHaveLength(1);
    });

    it("taking the expense back (the toast's Undo) takes its check-in back too", async () => {
        await processCatchUpFlowEvent(manual('t1'), api);
        expect((await getCatchUpSnapshot(A, h.deps)).creditedDayCount).toBe(1);
        await processCatchUpFlowEvent({ type: 'expense_undone', txnId: 't1' }, api);
        expect((await getCatchUpSnapshot(A, h.deps)).creditedDayCount).toBe(0);
    });

    it('an undo for an expense this run never saw is a harmless no-op', async () => {
        await processCatchUpFlowEvent({ type: 'expense_undone', txnId: 'unknown' }, api);
        expect(h.server.rows).toHaveLength(0);
    });
});

describe('the events seam', () => {
    it('with nobody listening (flag off) a report does nothing and never throws', () => {
        expect(() => reportManualExpenseSaved({ externalId: 'local:x', createdAtIso: new Date().toISOString(), queued: false, txnId: null })).not.toThrow();
        expect(() => reportCatchUpFlowEvent({ type: 'expense_undone', txnId: 'x' })).not.toThrow();
    });

    it('a listener that throws can never reach the saving flow', () => {
        const unsubscribe = subscribeCatchUpFlowEvents(() => { throw new Error('boom'); });
        expect(() => reportCatchUpFlowEvent({ type: 'expense_undone', txnId: 'x' })).not.toThrow();
        unsubscribe();
    });

    it('carries counts, ids and day keys only: no amount, merchant or free text', () => {
        const seen: CatchUpFlowEvent[] = [];
        const unsubscribe = subscribeCatchUpFlowEvents((e) => seen.push(e));
        reportManualExpenseSaved({ externalId: 'local:abc', createdAtIso: '2026-11-04T09:00:00', queued: true, txnId: null });
        unsubscribe();
        expect(Object.keys(seen[0]).sort()).toEqual([
            'dateKeys', 'duplicateRows', 'foundRows', 'linkedOperationId', 'operationId', 'queuedRows', 'savedRows', 'source', 'txnId', 'type', 'unresolvedRows',
        ]);
        expect(seen[0]).toMatchObject({ dateKeys: [expenseDayKey(new Date('2026-11-04T09:00:00'))], queuedRows: 1 });
    });

    it('derives a stable, valid operation id from the expense id', () => {
        const id = manualOperationId('local:3f2b6c1e-8a4d-4e0b-9c1d-5a6b7c8d9e0f');
        expect(id.length).toBeGreaterThanOrEqual(8);
        expect(id.length).toBeLessThanOrEqual(80);
        expect(manualOperationId('local:3f2b6c1e-8a4d-4e0b-9c1d-5a6b7c8d9e0f')).toBe(id);
    });
});

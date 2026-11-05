/**
 * Undo for a reviewed scan batch in a catch-up visit (logging brief §3 "Undo works").
 *  - The scanner hands over the batch's idempotency keys only when every row landed live.
 *  - Undo removes each row through the existing deleteTransaction (its own balance reversal), then the check-in.
 *  - A row whose delete fails stays, the check-in stays, and a retry touches only the rows still there:
 *    a row is never reversed twice.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../lib/featureFlags', () => ({ isCatchUpPilotEnabled: () => true }));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../context/NetworkContext', () => ({ useNetwork: () => ({ isOnline: true, pendingCount: 0 }) }));
jest.mock('../lib/balanceCheckIn', () => ({ fetchLastCheckInAt: jest.fn(async () => null) }));

const mockIn = jest.fn();
const mockFrom = jest.fn(() => {
    const chain: Record<string, unknown> = {};
    chain.select = () => chain;
    chain.eq = () => chain;
    chain.in = (...a: unknown[]) => mockIn(...a);
    return chain;
});
jest.mock('../lib/supabase', () => ({ supabase: { from: (...a: unknown[]) => (mockFrom as (...x: unknown[]) => unknown)(...a) } }));
const mockDeleteTransaction = jest.fn();
jest.mock('../lib/transactionEdit', () => ({ deleteTransaction: (...a: unknown[]) => mockDeleteTransaction(...a) }));

type Home = import('../hooks/useCatchUpHome').CatchUpHome;
let mockHome: Home | null = null;
jest.mock('../hooks/useCatchUpHome', () => ({ useCatchUpHomeSnapshot: () => mockHome, useCatchUpHome: () => mockHome, publishCatchUpHome: jest.fn() }));

import { CatchUpSheet, type CatchUpSheetProps } from '../components/catchUp/CatchUpSheet';
import { resetBatchUndoForTests, undoScanBatchRows, type BatchUndoDeps } from '../lib/catchUpBatchUndo';
import { deriveSheetView } from '../lib/catchUpJourney';
import { processCatchUpFlowEvent, resetRecorderForTests } from '../lib/catchUpRecorder';
import { MAX_BATCH_UNDO_ROWS, noteBatchSaveForUndo, type BatchUndoTracker } from '../lib/catchUpSaveEvents';
import {
    beginCatchUpMethod,
    getCatchUpSession,
    openCatchUpSession,
    resetCatchUpSessionForTests,
    setCatchUpOutcome,
    type CatchUpOutcome,
} from '../lib/catchUpSession';

const U = 'aaaaaaaa-0000-4000-8000-000000000001';
const K1 = 'local:11111111-1111-4111-8111-111111111111';
const K2 = 'local:22222222-2222-4222-8222-222222222222';
const K3 = 'local:33333333-3333-4333-8333-333333333333';

beforeEach(() => {
    resetBatchUndoForTests();
    resetRecorderForTests();
    resetCatchUpSessionForTests();
    mockIn.mockReset();
    mockFrom.mockClear();
    mockDeleteTransaction.mockReset();
    mockHome = null;
});

/** A stand-in server: rows by external_id; a delete removes the row (and, in the real path, reverses its balance). */
function server(keys: string[], failDeletes: Set<string> = new Set()) {
    const rows = new Map(keys.map((k, i) => [`t${i + 1}`, k]));
    const deleted: string[] = [];
    const deps: BatchUndoDeps = {
        findRows: async (_u, ids) => ({ rows: [...rows].filter(([, k]) => ids.includes(k)).map(([id, k]) => ({ id, external_id: k })), error: null }),
        deleteRow: async (_u, id) => {
            const key = rows.get(id);
            if (key && failDeletes.has(key)) return { error: new Error('offline') };
            rows.delete(id);
            deleted.push(id);
            return {};
        },
    };
    return { deps, deleted, rows, failDeletes };
}

describe('the scanner hands over keys only for a batch that landed whole', () => {
    const tracker = (): BatchUndoTracker => ({ keys: new Set(), unsure: false });
    const OP1 = K1.slice('local:'.length);
    const OP2 = K2.slice('local:'.length);

    it('every row inserted live: its keys, exactly as sent as external_id', () => {
        const t = tracker();
        const rows = [{ id: 'a', opKey: OP1 }, { id: 'b', opKey: OP2 }];
        expect(noteBatchSaveForUndo(t, { queued: 0, rejected: 0, failed: 0 }, rows, new Set(['a', 'b']))).toEqual([K1, K2]);
    });

    it('a queued, refused or unstored row means no batch Undo, for the rest of the batch', () => {
        for (const applied of [{ queued: 1, rejected: 0, failed: 0 }, { queued: 0, rejected: 1, failed: 0 }, { queued: 0, rejected: 0, failed: 1 }]) {
            const t = tracker();
            expect(noteBatchSaveForUndo(t, applied, [{ id: 'a', opKey: OP1 }], new Set(['a']))).toBeNull();
            // A later clean retry of the same batch still cannot undo the queued row: stays null.
            expect(noteBatchSaveForUndo(t, { queued: 0, rejected: 0, failed: 0 }, [{ id: 'b', opKey: OP2 }], new Set(['b']))).toBeNull();
        }
    });

    it('a row without a stable key (flag-off shape) is never guessed at', () => {
        expect(noteBatchSaveForUndo(tracker(), { queued: 0, rejected: 0, failed: 0 }, [{ id: 'a' }], new Set(['a']))).toBeNull();
    });

    it('a retry that saves the rest adds its rows to the same batch', () => {
        const t = tracker();
        expect(noteBatchSaveForUndo(t, { queued: 0, rejected: 0, failed: 0 }, [{ id: 'a', opKey: OP1 }, { id: 'b', opKey: OP2 }], new Set(['a']))).toEqual([K1]);
        expect(noteBatchSaveForUndo(t, { queued: 0, rejected: 0, failed: 0 }, [{ id: 'a', opKey: OP1 }, { id: 'b', opKey: OP2 }], new Set(['a', 'b']))).toEqual([K1, K2]);
    });

    it('past the size cap no Undo is offered', () => {
        const rows = Array.from({ length: MAX_BATCH_UNDO_ROWS + 1 }, (_, i) => ({ id: `r${i}`, opKey: `op-${i}` }));
        expect(noteBatchSaveForUndo(tracker(), { queued: 0, rejected: 0, failed: 0 }, rows, new Set(rows.map((r) => r.id)))).toBeNull();
    });

    it('scan-expenses reports the batch keys from this helper, and resets them with the batch id', () => {
        const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'app/scan-expenses.tsx'), 'utf8') as string;
        expect(source).toMatch(/const undoExternalIds = noteBatchSaveForUndo\(catchUpBatchRowsRef\.current, applied, prepared, progress\)/);
        expect(source).toMatch(/undoExternalIds,\n\s*\}\);/);
        expect(source).toMatch(/catchUpBatchIdRef\.current = null;\n\s*catchUpBatchRowsRef\.current = \{ keys: new Set\(\), unsure: false \};/);
    });
});

describe('undoScanBatchRows', () => {
    it('removes every row of the batch, each once', async () => {
        const s = server([K1, K2, K3]);
        await expect(undoScanBatchRows(U, [K1, K2, K3], s.deps)).resolves.toEqual({ ok: true, removed: 3, remaining: [] });
        expect(s.deleted).toEqual(['t1', 't2', 't3']);
    });

    it('a failed delete is left for a retry; the retry never touches rows already removed', async () => {
        const s = server([K1, K2, K3], new Set([K2]));
        const first = await undoScanBatchRows(U, [K1, K2, K3], s.deps);
        expect(first).toEqual({ ok: false, removed: 2, remaining: [K2] });
        s.failDeletes.clear();
        // Even if the whole list is passed again, removed rows are simply not found: no second reversal.
        const second = await undoScanBatchRows(U, [K1, K2, K3], s.deps);
        expect(second).toEqual({ ok: true, removed: 1, remaining: [] });
        expect(s.deleted).toEqual(['t1', 't3', 't2']);
    });

    it('a failed lookup deletes nothing', async () => {
        const deleteRow = jest.fn();
        const r = await undoScanBatchRows(U, [K1], { findRows: async () => ({ rows: null, error: new Error('x') }), deleteRow });
        expect(r).toEqual({ ok: false, removed: 0, remaining: [K1] });
        expect(deleteRow).not.toHaveBeenCalled();
    });

    it('a second tap while one runs shares it (no parallel deletes)', async () => {
        const s = server([K1, K2]);
        const [a, b] = await Promise.all([undoScanBatchRows(U, [K1, K2], s.deps), undoScanBatchRows(U, [K1, K2], s.deps)]);
        expect(a).toBe(b);
        expect(s.deleted).toEqual(['t1', 't2']);
    });

    it('the real path finds rows by the account and keys, and deletes through deleteTransaction', async () => {
        mockIn.mockResolvedValue({ data: [{ id: 't1', external_id: K1 }], error: null });
        mockDeleteTransaction.mockResolvedValue({});
        await expect(undoScanBatchRows(U, [K1, K1])).resolves.toEqual({ ok: true, removed: 1, remaining: [] });
        expect(mockFrom).toHaveBeenCalledWith('transactions');
        expect(mockIn).toHaveBeenCalledWith('external_id', [K1]);
        expect(mockDeleteTransaction).toHaveBeenCalledTimes(1);
        expect(mockDeleteTransaction).toHaveBeenCalledWith({ userId: U, id: 't1' });
    });
});

describe('the recorder and the sheet state', () => {
    const outcome = (over: Partial<CatchUpOutcome> = {}): CatchUpOutcome => ({
        kind: 'reviewed_import', savedRows: 2, queuedRows: 0, unresolvedRows: 0, operationId: 'catchup:batch-1',
        factSynced: true, factFailed: false, txnId: null, noSpendDate: null, at: Date.now(), ...over,
    });
    const viewFor = (o: CatchUpOutcome) => deriveSheetView({
        online: true, scan: 'allowed', draftCount: 0, creditedDayCount: 1, daysSinceLastCredit: 0,
        noSpendOfferable: false, spendKnownToday: true, today: { status: 'checked_in' }, reminderAllowed: false, saving: false, writeFailed: false, outcome: o,
    } as Parameters<typeof deriveSheetView>[0]);

    it('a batch with keys offers Undo; one without does not', () => {
        expect(viewFor(outcome({ txnExternalIds: [K1, K2] })).secondary).toContain('undo');
        expect(viewFor(outcome()).secondary).not.toContain('undo');
        expect(viewFor(outcome({ txnExternalIds: [] })).secondary).not.toContain('undo');
    });

    it('the recorder carries the scanner keys into the visit outcome', async () => {
        openCatchUpSession(U);
        beginCatchUpMethod(U, 'scan');
        await processCatchUpFlowEvent({
            type: 'expenses_saved', source: 'scan', savedRows: 2, queuedRows: 0, foundRows: 2, duplicateRows: 0, unresolvedRows: 0,
            dateKeys: ['2026-11-04'], operationId: 'catchup:batch-1', txnId: null, linkedOperationId: null, undoExternalIds: [K1, K2],
        }, {
            userId: U,
            recordCatchUp: async () => ({ ok: true, synced: true, duplicate: false } as never),
            undoCatchUp: async () => ({ ok: true, found: true, synced: true } as never),
            supersedeNoSpendForDate: async () => ({ ok: true, affectedLocally: 0 }),
        });
        expect(getCatchUpSession(U)?.outcome?.txnExternalIds).toEqual([K1, K2]);
    });
});

describe('the sheet Undo', () => {
    const undoCatchUp = jest.fn();
    function openWith(o: Partial<CatchUpOutcome>) {
        openCatchUpSession(U);
        beginCatchUpMethod(U, 'scan');
        setCatchUpOutcome(U, {
            kind: 'reviewed_import', savedRows: 3, queuedRows: 0, unresolvedRows: 0, operationId: 'catchup:batch-1',
            factSynced: true, factFailed: false, txnId: null, noSpendDate: null, at: Date.now(), ...o,
        });
        mockHome = {
            userId: U,
            status: {
                enabled: true, ready: true, today: { status: 'checked_in', kind: 'reviewed_import', operationId: 'catchup:batch-1', noSpendSuperseded: false },
                week: {} as never, creditedDayCount: 1, declaredNoSpendDates: [], pendingCount: 0,
                recordCatchUp: jest.fn(), undoCatchUp, supersedeNoSpendForDate: jest.fn(), refresh: jest.fn(),
            } as unknown as Home['status'],
            daysSinceLastCredit: 0, draftCount: 0, session: getCatchUpSession(U), todayKey: '2026-11-04',
        } as Home;
    }
    const props: CatchUpSheetProps = {
        rows: [], scanAccess: { loading: false, canScan: true, freeLeft: 3, isPro: false, pilotMember: false },
        reminderAllowed: false, summary: null,
        onTypeSpend: jest.fn(), onUpdateBalance: jest.fn(), onImportStatement: jest.fn(), onSetReminder: jest.fn(),
    };

    beforeEach(() => {
        undoCatchUp.mockReset().mockResolvedValue({ ok: true, found: true, synced: true });
    });

    it('removes the batch rows, then takes the check-in back', async () => {
        mockIn.mockResolvedValue({ data: [{ id: 't1', external_id: K1 }, { id: 't2', external_id: K2 }, { id: 't3', external_id: K3 }], error: null });
        mockDeleteTransaction.mockResolvedValue({});
        openWith({ txnExternalIds: [K1, K2, K3] });
        const ui = render(<CatchUpSheet {...props} />);
        await act(async () => { fireEvent.press(ui.getByTestId('catchup-action-undo')); });
        expect(mockDeleteTransaction).toHaveBeenCalledTimes(3);
        expect(undoCatchUp).toHaveBeenCalledWith('catchup:batch-1');
        expect(mockDeleteTransaction.mock.invocationCallOrder[2]).toBeLessThan(undoCatchUp.mock.invocationCallOrder[0]);
    });

    it('a row that will not delete keeps the check-in, says so, and the retry only sends what is left', async () => {
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
        mockIn.mockResolvedValueOnce({ data: [{ id: 't1', external_id: K1 }, { id: 't2', external_id: K2 }], error: null });
        mockDeleteTransaction.mockResolvedValueOnce({}).mockResolvedValueOnce({ error: new Error('offline') });
        openWith({ txnExternalIds: [K1, K2] });
        const ui = render(<CatchUpSheet {...props} />);
        await act(async () => { fireEvent.press(ui.getByTestId('catchup-action-undo')); });
        expect(undoCatchUp).not.toHaveBeenCalled();
        expect(alert).toHaveBeenCalledWith('Could not undo that. Open Activity to remove it.');
        expect(getCatchUpSession(U)?.outcome?.txnExternalIds).toEqual([K2]);
        expect(getCatchUpSession(U)?.outcome?.savedRows).toBe(1);
        alert.mockRestore();
    });

    it('a no-spend or up-to-date outcome never touches transactions', async () => {
        openWith({ kind: 'no_spend', savedRows: 0, noSpendDate: '2026-11-04' });
        const ui = render(<CatchUpSheet {...props} />);
        await act(async () => { fireEvent.press(ui.getByTestId('catchup-action-undo')); });
        expect(mockFrom).not.toHaveBeenCalled();
        expect(mockDeleteTransaction).not.toHaveBeenCalled();
        expect(undoCatchUp).toHaveBeenCalledTimes(1);
    });
});

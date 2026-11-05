// record_age is a local day bucket: pin the zone (jest runs in UTC otherwise).
process.env.TZ = 'Europe/London';

/**
 * editTransactionAmount writes the row first, then moves the balance. When the
 * balance step fails it puts the row back so a retry re-derives the full
 * delta. Until 2026-09-24 it only put back amount, type and date: a new
 * category (say, to a transfer) or the out-of-budget flag stayed on a failed
 * edit and quietly changed what counts as spend.
 */
import { DeviceEventEmitter } from 'react-native';

const mockUpdates: Record<string, unknown>[] = [];
const mockSelects: string[] = [];
let mockRpcError: { message: string } | null = null;
/** Errors for successive transaction updates (the edit, then the rollback). */
let mockUpdateErrors: ({ message: string } | null)[] = [];
let mockRow: Record<string, unknown> = {};
let mockAccountRead: { data: unknown; error: { message: string } | null } = { data: { is_manual: true }, error: null };
let mockDeletes = 0;
const ORIGINAL = {
    amount: -10,
    bank_account_id: null,
    type: 'expense',
    source: null,
    created_at: '2026-09-20T10:00:00.000Z',
    merchant: 'Tesco',
    category: 'Food',
    exclude_from_budget: false,
};

jest.mock('../lib/supabase', () => {
    const chain = (result: () => unknown) => {
        const c: any = {
            eq: () => c,
            single: async () => result(),
            maybeSingle: async () => result(),
            then: (res: (v: unknown) => unknown) => res(result()),
        };
        return c;
    };
    return {
        supabase: {
            from: (table: string) => ({
                select: (columns: string) => {
                    mockSelects.push(`${table}: ${columns}`);
                    return chain(() => (table === 'bank_accounts' ? mockAccountRead : { data: { ...mockRow }, error: null }));
                },
                update: (patch: Record<string, unknown>) => {
                    mockUpdates.push(patch);
                    return chain(() => ({ error: mockUpdateErrors.shift() ?? null }));
                },
                delete: () => {
                    mockDeletes += 1;
                    return chain(() => ({ error: null }));
                },
            }),
            rpc: async () => ({ error: mockRpcError }),
        },
    };
});

// Analytics: expense_record_changed goes through lib/analytics `track` (required lazily).
const mockTrack = jest.fn();
jest.mock('../lib/analytics', () => ({ track: (...args: unknown[]) => mockTrack(...args) }));

// Logging habit: a deleted expense takes back the catch-up credit it earned (credit id = transaction id).
const mockUndoCredit = jest.fn((..._args: unknown[]) => Promise.resolve());
jest.mock('../lib/catchUp', () => ({ undoExpenseSavedCheckIn: (...args: unknown[]) => mockUndoCredit(...args) }));

import { deleteTransaction, editTransactionAmount } from '../lib/transactionEdit';
import { DASHBOARD_INVALIDATE_EVENT } from '../lib/offlineEvents';
import { getPolicyViolations, resetPolicyViolations } from '../lib/analyticsPolicy';
import { validateCanonical } from '../lib/analyticsCatalogue';

/** The one expense_record_changed a call sent, checked against the catalogue on its own (RULE 7). */
function recordChanged(): Record<string, unknown> {
    const calls = mockTrack.mock.calls.filter(([name]) => name === 'expense_record_changed');
    expect(calls).toHaveLength(1);
    const props = calls[0][1] as Record<string, unknown>;
    const before = getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length;
    expect(validateCanonical('expense_record_changed', props).edits).toBe(0);
    expect(getPolicyViolations().filter((v) => v.rule.startsWith('canonical_')).length).toBe(before);
    // Never the row's values: no amount, merchant, category name, date or id.
    const sent = JSON.stringify(props);
    for (const value of ['Tesco', 'Rent', '-10', '-25', '2026-09-20', 't1', 'u1', 'acct-1']) expect(sent).not.toContain(value);
    return props;
}

beforeEach(() => {
    mockUpdates.length = 0;
    mockSelects.length = 0;
    mockRpcError = null;
    mockUpdateErrors = [];
    mockRow = { ...ORIGINAL };
    mockAccountRead = { data: { is_manual: true }, error: null };
    mockDeletes = 0;
    mockTrack.mockReset();
    resetPolicyViolations();
});

describe('editTransactionAmount when the wallet step fails', () => {
    it('puts back the merchant, category and budget flag along with the amount', async () => {
        mockRpcError = { message: 'wallet update failed' };
        const invalidated = jest.fn();
        const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, invalidated);
        try {
            const result = await editTransactionAmount({
                userId: 'u1',
                id: 't1',
                newSignedAmount: -25,
                merchant: 'Rent',
                category: 'Transfer',
                excludeFromBudget: true,
            });

            expect(result.error).toEqual({ message: 'wallet update failed' });
            expect(mockUpdates).toHaveLength(2);
            expect(mockUpdates[0]).toEqual(expect.objectContaining({ amount: -25, merchant: 'Rent', category: 'Transfer', exclude_from_budget: true }));
            expect(mockUpdates[1]).toEqual({ amount: -10, merchant: 'Tesco', category: 'Food', exclude_from_budget: false });
            // Nothing changed in the end, so the dashboard has nothing to redraw.
            expect(invalidated).not.toHaveBeenCalled();
        } finally {
            sub.remove();
        }
    });

    it('reads the budget flag only when the edit changes it', async () => {
        mockRpcError = { message: 'wallet update failed' };
        await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -25 });
        expect(mockSelects[0]).not.toContain('exclude_from_budget');
        expect(mockUpdates[1]).toEqual({ amount: -10 });
    });

    it('tells the dashboard when the edit and the wallet step both land', async () => {
        const invalidated = jest.fn();
        const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, invalidated);
        try {
            const result = await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -25, category: 'Transfer' });
            expect(result.error).toBeUndefined();
            expect(mockUpdates).toHaveLength(1);
            expect(invalidated).toHaveBeenCalledTimes(1);
        } finally {
            sub.remove();
        }
    });
});

describe('editTransactionAmount on a manual card whose account cannot be read', () => {
    it('stops before writing the row instead of skipping the balance step', async () => {
        mockRow = { ...ORIGINAL, bank_account_id: 'acct-1' };
        mockAccountRead = { data: null, error: { message: 'network' } };
        const invalidated = jest.fn();
        const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, invalidated);
        try {
            const result = await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -25 });
            expect(result.error).toBeInstanceOf(Error);
            // The account is read before the row is written, so nothing changed.
            expect(mockUpdates).toEqual([]);
            expect(invalidated).not.toHaveBeenCalled();
        } finally {
            sub.remove();
        }
    });
});

describe('editTransactionAmount when the rollback itself fails', () => {
    it('still reports the failure, and tells the dashboard the row changed', async () => {
        mockRpcError = { message: 'wallet update failed' };
        mockUpdateErrors = [null, { message: 'rollback failed' }];
        const invalidated = jest.fn();
        const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, invalidated);
        try {
            const result = await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -25 });
            expect(result.error).toEqual({ message: 'wallet update failed' });
            expect(invalidated).toHaveBeenCalledTimes(1);
        } finally {
            sub.remove();
        }
    });
});

describe('deleteTransaction on a card whose account cannot be read', () => {
    it('writes nothing', async () => {
        mockRow = { ...ORIGINAL, bank_account_id: 'acct-1' };
        mockAccountRead = { data: null, error: { message: 'network' } };
        const rpc = jest.spyOn(jest.requireMock('../lib/supabase').supabase, 'rpc');
        const result = await deleteTransaction({ userId: 'u1', id: 't1' });
        expect(result.error).toBeInstanceOf(Error);
        expect(rpc).not.toHaveBeenCalled();
        expect(mockDeletes).toBe(0);
    });
});


describe('expense_record_changed (analytics)', () => {
    it('an edit says which fields changed and how the amount moved, never the values', async () => {
        const result = await editTransactionAmount({
            userId: 'u1', id: 't1', newSignedAmount: -25, merchant: 'Rent', category: 'Food',
            analytics: { surface: 'activity_sheet' },
        });
        expect(result).toEqual({});
        expect(recordChanged()).toEqual({
            action: 'edit', surface: 'activity_sheet', outcome: 'saved', record_source: 'unknown', direction: 'expense',
            fields: ['amount', 'name'], amount_change: 'up_large', record_age: expect.any(String),
        });
    });

    it('a ×10 typo fixed is a decimal slip; a failed balance step is a failed edit with its code', async () => {
        mockRow = { ...ORIGINAL, amount: -100, source: 'manual' };
        mockRpcError = { message: 'wallet update failed' };
        await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -10 });
        expect(recordChanged()).toMatchObject({
            action: 'edit', surface: 'unknown', outcome: 'failed', record_source: 'manual', amount_change: 'decimal_slip', error_code: 'unknown',
        });
    });

    it('a sign flip edits the direction too, and the date and budget flag are named when given', async () => {
        await editTransactionAmount({
            userId: 'u1', id: 't1', newSignedAmount: 10, createdAt: '2026-09-21T10:00:00.000Z', excludeFromBudget: true,
        });
        expect(recordChanged().fields).toEqual(['amount', 'date', 'budget_exclusion', 'direction']);
    });

    it('a statement-import row edit is reported with its source', async () => {
        mockRow = { ...ORIGINAL, source: 'statement_import' };
        await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -9 });
        expect(recordChanged()).toMatchObject({ record_source: 'statement_import', amount_change: 'down_small', outcome: 'saved' });
    });

    it('a delete (the toast Undo) carries its journey and the row\'s kind, from the columns it already reads', async () => {
        const journeyId = '9a8b7c6d-5e4f-4a3b-9c2d-1e0f9a8b7c6d';
        mockRow = { ...ORIGINAL, source: 'statement_scan', created_at: new Date().toISOString() };
        const result = await deleteTransaction({ userId: 'u1', id: 't1', analytics: { surface: 'toast_undo', journeyId } });
        expect(result).toEqual({});
        // Direction from the stored sign; no row age (the delete never reads the date).
        expect(recordChanged()).toEqual({
            action: 'delete', surface: 'toast_undo', outcome: 'saved', record_source: 'statement_scan', direction: 'expense',
            journey_id: journeyId,
        });
        // The product read is unchanged: no column is read for analytics.
        expect(mockSelects[0]).toBe('transactions: amount, bank_account_id, source');
    });

    it('a delete that lands takes back the catch-up credit of that transaction', async () => {
        mockUndoCredit.mockClear();
        const result = await deleteTransaction({ userId: 'u1', id: 't1', analytics: { surface: 'activity_sheet' } });
        expect(result).toEqual({});
        expect(mockUndoCredit).toHaveBeenCalledWith('u1', 't1');
    });

    it('a failed delete leaves the credit alone, and a failing credit never fails the delete', async () => {
        mockUndoCredit.mockClear();
        mockRow = { ...ORIGINAL, bank_account_id: 'acct-1' };
        mockAccountRead = { data: null, error: { message: 'network' } };
        await deleteTransaction({ userId: 'u1', id: 't1' });
        expect(mockUndoCredit).not.toHaveBeenCalled();

        mockRow = { ...ORIGINAL };
        mockAccountRead = { data: { is_manual: true }, error: null };
        mockUndoCredit.mockRejectedValueOnce(new Error('store down'));
        await expect(deleteTransaction({ userId: 'u1', id: 't1' })).resolves.toEqual({});
    });

    it('a deleted positive row is income, even when the row also says otherwise', async () => {
        // The mock hands back every column; only the ones the delete selects may count.
        mockRow = { ...ORIGINAL, amount: 40, type: 'expense' };
        await deleteTransaction({ userId: 'u1', id: 't1', analytics: { surface: 'activity_sheet' } });
        expect(recordChanged()).toEqual({
            action: 'delete', surface: 'activity_sheet', outcome: 'saved', record_source: 'unknown', direction: 'income',
        });
    });

    it('a delete that cannot read its account fails with a code', async () => {
        mockRow = { ...ORIGINAL, bank_account_id: 'acct-1' };
        mockAccountRead = { data: null, error: { message: 'network' } };
        await deleteTransaction({ userId: 'u1', id: 't1', analytics: { surface: 'voice_undo' } });
        expect(recordChanged()).toMatchObject({ action: 'delete', surface: 'voice_undo', outcome: 'failed', error_code: 'unknown' });
    });

    it('a throwing analytics call never changes what the edit returns or writes', async () => {
        mockTrack.mockImplementation(() => { throw new Error('analytics down'); });
        const result = await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -25 });
        expect(result).toEqual({});
        expect(mockUpdates).toEqual([{ amount: -25 }]);
    });
});

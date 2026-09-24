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

import { deleteTransaction, editTransactionAmount } from '../lib/transactionEdit';
import { DASHBOARD_INVALIDATE_EVENT } from '../lib/offlineEvents';

beforeEach(() => {
    mockUpdates.length = 0;
    mockSelects.length = 0;
    mockRpcError = null;
    mockUpdateErrors = [];
    mockRow = { ...ORIGINAL };
    mockAccountRead = { data: { is_manual: true }, error: null };
    mockDeletes = 0;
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
    it('stops and puts the row back instead of skipping the balance step', async () => {
        mockRow = { ...ORIGINAL, bank_account_id: 'acct-1' };
        mockAccountRead = { data: null, error: { message: 'network' } };
        const invalidated = jest.fn();
        const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, invalidated);
        try {
            const result = await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -25 });
            expect(result.error).toBeInstanceOf(Error);
            expect(mockUpdates).toEqual([{ amount: -25 }, { amount: -10 }]);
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


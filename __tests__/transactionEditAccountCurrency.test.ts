/**
 * Editing or deleting a spend on a manual account moves its balance_minor by
 * the delta through the same two RPCs the live save uses. The amount sent is
 * in the ACCOUNT's minor units, so the edit reads the account's currency in
 * the same query that checks it is manual (one read, no extra round trip).
 */

type Rpc = { name: string; args: Record<string, unknown> };

const mockRpcCalls: Rpc[] = [];
const mockSelects: string[] = [];
let mockRow: Record<string, unknown> = {};
let mockAccount: Record<string, unknown> | null = null;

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
                    return chain(() => (table === 'bank_accounts'
                        ? { data: mockAccount, error: null }
                        : { data: { ...mockRow }, error: null }));
                },
                update: () => chain(() => ({ error: null })),
                delete: () => chain(() => ({ error: null })),
            }),
            rpc: async (name: string, args: Record<string, unknown>) => {
                mockRpcCalls.push({ name, args });
                return { error: null };
            },
        },
    };
});

import { deleteTransaction, editTransactionAmount } from '../lib/transactionEdit';

const baseRow = (amount: number, over: Record<string, unknown> = {}) => ({
    amount,
    bank_account_id: 'acct-1',
    type: amount < 0 ? 'expense' : 'income',
    source: null,
    created_at: '2026-09-20T10:00:00.000Z',
    merchant: 'Lulu',
    category: 'Food',
    ...over,
});

beforeEach(() => {
    mockRpcCalls.length = 0;
    mockSelects.length = 0;
    mockRow = {};
    mockAccount = null;
});

describe('editTransactionAmount on a manual account', () => {
    it('debits an OMR account the extra spend in baisa', async () => {
        mockRow = baseRow(-1);
        mockAccount = { is_manual: true, currency: 'OMR' };

        const result = await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -2.234 });

        expect(result).toEqual({});
        expect(mockRpcCalls).toEqual([
            { name: 'apply_transaction_to_account', args: { p_account_id: 'acct-1', p_amount_minor: 1234 } },
        ]);
    });

    it('credits an OMR account back when the spend is reduced', async () => {
        mockRow = baseRow(-2.234);
        mockAccount = { is_manual: true, currency: 'OMR' };

        await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -1 });

        expect(mockRpcCalls).toEqual([
            { name: 'add_income_to_account', args: { p_account_id: 'acct-1', p_amount_minor: 1234 } },
        ]);
    });

    it('moves a 2-decimal account exactly as before', async () => {
        mockRow = baseRow(-10);
        mockAccount = { is_manual: true, currency: 'GBP' };

        await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -15 });

        expect(mockRpcCalls).toEqual([
            { name: 'apply_transaction_to_account', args: { p_account_id: 'acct-1', p_amount_minor: 500 } },
        ]);
    });

    it('falls back to x100 when the account row carries no currency', async () => {
        mockRow = baseRow(-1);
        mockAccount = { is_manual: true };

        await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -2.234 });

        expect(mockRpcCalls).toEqual([
            { name: 'apply_transaction_to_account', args: { p_account_id: 'acct-1', p_amount_minor: 123 } },
        ]);
    });

    it('reads is_manual and currency in ONE bank_accounts query', async () => {
        mockRow = baseRow(-1);
        mockAccount = { is_manual: true, currency: 'OMR' };

        await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -2 });

        expect(mockSelects.filter((s) => s.startsWith('bank_accounts:'))).toEqual(['bank_accounts: is_manual, currency']);
    });

    it('does not touch a linked (non-manual) account', async () => {
        mockRow = baseRow(-1);
        mockAccount = { is_manual: false, currency: 'OMR' };

        await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -2 });

        expect(mockRpcCalls).toEqual([]);
    });
});

describe('deleteTransaction on a manual account', () => {
    it('credits an OMR account the deleted spend back in baisa', async () => {
        mockRow = baseRow(-1.234);
        mockAccount = { is_manual: true, currency: 'OMR' };

        const result = await deleteTransaction({ userId: 'u1', id: 't1' });

        expect(result).toEqual({});
        expect(mockRpcCalls).toEqual([
            { name: 'add_income_to_account', args: { p_account_id: 'acct-1', p_amount_minor: 1234 } },
        ]);
    });

    it('debits an OMR account when deleted income is reversed', async () => {
        mockRow = baseRow(2.5);
        mockAccount = { is_manual: true, currency: 'OMR' };

        await deleteTransaction({ userId: 'u1', id: 't1' });

        expect(mockRpcCalls).toEqual([
            { name: 'apply_transaction_to_account', args: { p_account_id: 'acct-1', p_amount_minor: 2500 } },
        ]);
    });

    it('reverses a 2-decimal account exactly as before', async () => {
        mockRow = baseRow(-15);
        mockAccount = { is_manual: true, currency: 'GBP' };

        await deleteTransaction({ userId: 'u1', id: 't1' });

        expect(mockRpcCalls).toEqual([
            { name: 'add_income_to_account', args: { p_account_id: 'acct-1', p_amount_minor: 1500 } },
        ]);
    });
});

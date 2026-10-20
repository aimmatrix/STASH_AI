/**
 * Moving a logged transaction to another wallet (Wallet ↔ manual card) from the
 * edit sheet. The old side gets the ORIGINAL amount back, the new side takes
 * the NEW amount, and a failure part-way undoes what landed plus the row.
 * Before this the only fix for "logged it on the wrong card" was delete + re-log.
 */
const mockUpdates: Record<string, unknown>[] = [];
const mockRpcs: { name: string; args: Record<string, unknown> }[] = [];
let mockRpcErrors: ({ message: string } | null)[] = [];
let mockRow: Record<string, unknown> = {};
let mockAccounts: Record<string, { is_manual: boolean; currency: string | null }> = {};

jest.mock('../lib/supabase', () => {
    const chain = (result: (filters: Record<string, unknown>) => unknown) => {
        const filters: Record<string, unknown> = {};
        const c: any = {
            eq: (col: string, val: unknown) => { filters[col] = val; return c; },
            single: async () => result(filters),
            maybeSingle: async () => result(filters),
            then: (res: (v: unknown) => unknown) => res(result(filters)),
        };
        return c;
    };
    return {
        supabase: {
            from: (table: string) => ({
                select: () => chain((f) => (table === 'bank_accounts'
                    ? { data: mockAccounts[f.id as string] ?? null, error: null }
                    : { data: { ...mockRow }, error: null })),
                update: (patch: Record<string, unknown>) => {
                    mockUpdates.push(patch);
                    return chain(() => ({ error: null }));
                },
            }),
            rpc: async (name: string, args: Record<string, unknown>) => {
                mockRpcs.push({ name, args });
                return { error: mockRpcErrors.shift() ?? null };
            },
        },
    };
});
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));

import { balanceStepsForEdit, editTransactionAmount } from '../lib/transactionEdit';

const EXPENSE = { amount: -5, bank_account_id: null, type: 'expense', source: 'manual', created_at: '2026-10-19T10:00:00.000Z', merchant: 'Tesco', category: 'Food' };

beforeEach(() => {
    mockUpdates.length = 0;
    mockRpcs.length = 0;
    mockRpcErrors = [];
    mockRow = { ...EXPENSE };
    mockAccounts = {
        card: { is_manual: true, currency: 'GBP' },
        card2: { is_manual: true, currency: 'GBP' },
        linked: { is_manual: false, currency: 'GBP' },
    };
});

describe('balanceStepsForEdit', () => {
    const wallet = { accountId: null, isManual: false, currency: null };
    const card = { accountId: 'card', isManual: true, currency: 'GBP' };
    it('same wallet: one step by the delta', () => {
        expect(balanceStepsForEdit({ oldSignedAmount: -5, newSignedAmount: -15, oldSide: wallet, newSide: wallet }))
            .toEqual([{ accountId: null, delta: -10, currency: null }]);
    });
    it('moved: old side gets the original back, new side takes the new amount', () => {
        expect(balanceStepsForEdit({ oldSignedAmount: -5, newSignedAmount: -7, oldSide: wallet, newSide: card }))
            .toEqual([{ accountId: null, delta: 5, currency: null }, { accountId: 'card', delta: -7, currency: 'GBP' }]);
    });
    it('moved income reverses the other way', () => {
        expect(balanceStepsForEdit({ oldSignedAmount: 100, newSignedAmount: 100, oldSide: card, newSide: wallet }))
            .toEqual([{ accountId: 'card', delta: -100, currency: 'GBP' }, { accountId: null, delta: 100, currency: null }]);
    });
    it('unchanged amount on the same wallet moves nothing', () => {
        expect(balanceStepsForEdit({ oldSignedAmount: -5, newSignedAmount: -5, oldSide: card, newSide: card })).toEqual([]);
    });
});

describe('editTransactionAmount moving wallets', () => {
    it('Wallet → card: credits the Wallet, debits the card, re-points the row', async () => {
        const result = await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -5, bankAccountId: 'card' });
        expect(result.error).toBeUndefined();
        expect(mockUpdates).toEqual([{ amount: -5, bank_account_id: 'card' }]);
        expect(mockRpcs).toEqual([
            { name: 'adjust_wallet_balance', args: { p_user_id: 'u1', p_delta: 5 } },
            { name: 'apply_transaction_to_account', args: { p_account_id: 'card', p_amount_minor: 500 } },
        ]);
    });

    it('card → Wallet with a new amount: card gets the old amount back, Wallet takes the new one', async () => {
        mockRow = { ...EXPENSE, bank_account_id: 'card' };
        const result = await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -8, bankAccountId: null });
        expect(result.error).toBeUndefined();
        expect(mockUpdates).toEqual([{ amount: -8, bank_account_id: null }]);
        expect(mockRpcs).toEqual([
            { name: 'add_income_to_account', args: { p_account_id: 'card', p_amount_minor: 500 } },
            { name: 'adjust_wallet_balance', args: { p_user_id: 'u1', p_delta: -8 } },
        ]);
    });

    it('passing the current wallet is not a move', async () => {
        mockRow = { ...EXPENSE, bank_account_id: 'card' };
        await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -5, bankAccountId: 'card' });
        expect(mockUpdates).toEqual([{ amount: -5 }]);
        expect(mockRpcs).toEqual([]);
    });

    it('a failed second step undoes the first and puts the row back', async () => {
        mockRow = { ...EXPENSE, bank_account_id: 'card' };
        mockRpcErrors = [null, { message: 'card2 failed' }];
        const result = await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -5, bankAccountId: 'card2' });
        expect(result.error).toEqual({ message: 'card2 failed' });
        expect(mockRpcs.map((r) => [r.name, r.args.p_account_id])).toEqual([
            ['add_income_to_account', 'card'],
            ['apply_transaction_to_account', 'card2'],
            ['apply_transaction_to_account', 'card'], // the undo
        ]);
        expect(mockUpdates).toEqual([{ amount: -5, bank_account_id: 'card2' }, { amount: -5, bank_account_id: 'card' }]);
    });

    it('refuses to move a bank-synced row and writes nothing', async () => {
        mockRow = { ...EXPENSE, bank_account_id: 'linked' };
        const result = await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -5, bankAccountId: null });
        expect(result.error).toBeInstanceOf(Error);
        expect(mockUpdates).toEqual([]);
        expect(mockRpcs).toEqual([]);
    });

    it('a statement-import row moves its label only, no balance', async () => {
        mockRow = { ...EXPENSE, source: 'statement_import' };
        const result = await editTransactionAmount({ userId: 'u1', id: 't1', newSignedAmount: -5, bankAccountId: 'card' });
        expect(result.error).toBeUndefined();
        expect(mockUpdates).toEqual([{ amount: -5, bank_account_id: 'card' }]);
        expect(mockRpcs).toEqual([]);
    });
});

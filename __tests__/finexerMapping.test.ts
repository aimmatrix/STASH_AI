/**
 * __tests__/finexerMapping.test.ts
 *
 * Regression coverage for the PURE Finexer → bank_accounts/transactions
 * mapping (supabase/functions/_shared/finexerMapping.ts). That module is
 * dependency-free precisely so it can be exercised from this jest suite
 * without the Deno edge runtime (the sibling finexerClient.ts reads Deno.env
 * at module top and must NOT be imported here — see ebTransactionImport.test.ts
 * for the same split on the Enable Banking side). These tests lock the
 * money-critical invariants: correct sign, exact currency scaling, and the
 * pending/zero-amount/no-timestamp skips.
 */

// parseFinexerCallback (tested at the bottom of this file) pulls in
// expo-linking / expo-web-browser / ../supabase via lib/banking/finexer.ts's
// module-level imports. Same minimal stubs __tests__/bankSyncSingleFlight.test.ts
// uses for the sibling enableBanking.ts import chain — expo-linking/
// expo-web-browser reach expo-modules-core, which explodes at load under jest.
jest.mock('expo-linking', () => ({
    createURL: jest.fn(() => 'stashai://callback'),
    openURL: jest.fn(),
}));
jest.mock('expo-web-browser', () => ({
    openAuthSessionAsync: jest.fn(),
    dismissBrowser: jest.fn(),
}));
jest.mock('../lib/supabase', () => ({
    supabase: { functions: { invoke: jest.fn() } },
}));

import {
    describeFinexerAccount,
    fxCurrency,
    fxToIso,
    fxToMinor,
    mapFinexerAccountType,
    mapFinexerTransactionToRow,
    pickFinexerBalances,
    type FxBalanceInput,
    type FxTxnInput,
} from '../supabase/functions/_shared/finexerMapping';
import { parseFinexerCallback } from '../lib/banking/finexer';

describe('fxToMinor — sign + currency-aware scaling', () => {
    it('positive amount', () => {
        expect(fxToMinor(23.61, 'GBP')).toBe(2361);
    });

    it('negative amount', () => {
        expect(fxToMinor(-23.61, 'GBP')).toBe(-2361);
    });

    it('numeric string amount', () => {
        expect(fxToMinor('10.5', 'GBP')).toBe(1050);
    });

    it('float noise (0.1 + 0.2) rounds to the currency precision, not the drift', () => {
        expect(fxToMinor(0.1 + 0.2, 'GBP')).toBe(30);
    });

    it('0-decimal currency (JPY) is not divided', () => {
        expect(fxToMinor(1234, 'JPY')).toBe(1234);
    });

    it('3-decimal currency (KWD) scales by 10^3', () => {
        expect(fxToMinor('1.234', 'KWD')).toBe(1234);
    });

    it('null/NaN/unparseable input returns null', () => {
        expect(fxToMinor(null, 'GBP')).toBeNull();
        expect(fxToMinor(undefined, 'GBP')).toBeNull();
        expect(fxToMinor(NaN, 'GBP')).toBeNull();
        expect(fxToMinor('abc', 'GBP')).toBeNull();
    });

    it('lowercase currency code is treated the same as uppercase', () => {
        expect(fxToMinor(23.61, 'gbp')).toBe(2361);
        expect(fxCurrency('gbp')).toBe('GBP');
    });
});

describe('mapFinexerAccountType', () => {
    it('savings → SAVINGS', () => {
        expect(mapFinexerAccountType('savings')).toBe('SAVINGS');
    });

    it('credit_card → CREDIT_CARD', () => {
        expect(mapFinexerAccountType('credit_card')).toBe('CREDIT_CARD');
    });

    it('loan → LOAN', () => {
        expect(mapFinexerAccountType('loan')).toBe('LOAN');
    });

    it('current/emoney/null → TRANSACTION', () => {
        expect(mapFinexerAccountType('current')).toBe('TRANSACTION');
        expect(mapFinexerAccountType('emoney')).toBe('TRANSACTION');
        expect(mapFinexerAccountType(null)).toBe('TRANSACTION');
    });
});

describe('pickFinexerBalances', () => {
    it('picks the actual entry for current, and interim available for available', () => {
        const balances: FxBalanceInput[] = [
            { type: 'actual', current: 100, available: 90, currency: 'gbp' },
            { type: 'interim', current: 105, available: 95, currency: 'gbp' },
        ];
        const result = pickFinexerBalances(balances, 'GBP', 'TRANSACTION');
        expect(result.balanceMinor).toBe(10000);
        expect(result.availableMinor).toBe(9500);
        expect(result.currency).toBe('GBP');
    });

    it('falls back to actual.available when there is no interim entry', () => {
        const balances: FxBalanceInput[] = [
            { type: 'actual', current: 100, available: 80, currency: 'GBP' },
        ];
        const result = pickFinexerBalances(balances, 'GBP', 'TRANSACTION');
        expect(result.availableMinor).toBe(8000);
    });

    it('converts the overdraft limit to minor units', () => {
        const balances: FxBalanceInput[] = [
            { type: 'actual', current: 100, currency: 'GBP', overdraft: { limit: 500 } },
        ];
        const result = pickFinexerBalances(balances, 'GBP', 'TRANSACTION');
        expect(result.overdraftMinor).toBe(50000);
    });

    it('CREDIT_CARD: a negative reported balance becomes positive', () => {
        const balances: FxBalanceInput[] = [
            { type: 'actual', current: -250.5, available: -250.5, currency: 'GBP' },
        ];
        const result = pickFinexerBalances(balances, 'GBP', 'CREDIT_CARD');
        expect(result.balanceMinor).toBe(25050);
        expect(result.availableMinor).toBe(25050);
    });

    it('uppercases the currency', () => {
        const balances: FxBalanceInput[] = [{ type: 'actual', current: 10, currency: 'gbp' }];
        const result = pickFinexerBalances(balances, 'gbp', 'TRANSACTION');
        expect(result.currency).toBe('GBP');
    });

    it('empty list returns nulls with the fallback currency', () => {
        const result = pickFinexerBalances([], 'eur', 'TRANSACTION');
        expect(result).toEqual({
            currency: 'EUR',
            balanceMinor: null,
            availableMinor: null,
            overdraftMinor: null,
        });
    });
});

describe('describeFinexerAccount', () => {
    it('prefers nickname over holder_name', () => {
        const result = describeFinexerAccount({ id: 'a1', nickname: 'Everyday', holder_name: 'J Smith' });
        expect(result.accountName).toBe('Everyday');
    });

    it('falls back to "Account" when neither nickname nor holder_name is set', () => {
        const result = describeFinexerAccount({ id: 'a1' });
        expect(result.accountName).toBe('Account');
    });

    it('last4 comes from account_number, falling back to pan', () => {
        const withAccountNumber = describeFinexerAccount({
            id: 'a1',
            identification: { account_number: '12345678' },
        });
        expect(withAccountNumber.last4).toBe('5678');

        const withPanOnly = describeFinexerAccount({
            id: 'a1',
            identification: { pan: '************0912' },
        });
        expect(withPanOnly.last4).toBe('0912');
    });

    it('sort code keeps only the last 2 digits', () => {
        const result = describeFinexerAccount({ id: 'a1', identification: { sort_code: '00-20-20' } });
        expect(result.sortCodeLast2).toBe('20');
    });
});

describe('mapFinexerTransactionToRow', () => {
    function txn(overrides: Partial<FxTxnInput> = {}): FxTxnInput {
        return {
            id: 'trn_1',
            timestamp: '2026-09-20T10:00:00Z',
            amount: -23.61,
            currency: 'gbp',
            type: 'debit',
            description: 'Tesco Superstore',
            status: 'booked',
            ...overrides,
        };
    }

    it('debit: negative amount, expense, uppercased currency, fx_-prefixed external id', () => {
        const row = mapFinexerTransactionToRow({
            userId: 'u1',
            bankAccountId: 'acc1',
            txn: txn({ id: 'trn_abc', amount: -23.61 }),
            ownAccountNames: [],
        });
        expect(row).not.toBeNull();
        expect(row!.amount).toBe(-23.61);
        expect(row!.type).toBe('expense');
        expect(row!.currency_code).toBe('GBP');
        expect(row!.external_id).toBe('fx_trn_abc');
    });

    it('credit: positive amount, income', () => {
        const row = mapFinexerTransactionToRow({
            userId: 'u1',
            bankAccountId: 'acc1',
            txn: txn({ amount: 90.77, type: 'credit' }),
            ownAccountNames: [],
        });
        expect(row!.amount).toBe(90.77);
        expect(row!.type).toBe('income');
    });

    it('type is authoritative: a debit with a POSITIVE amount is still negative/expense', () => {
        const row = mapFinexerTransactionToRow({
            userId: 'u1',
            bankAccountId: 'acc1',
            txn: txn({ amount: 23.61, type: 'debit' }),
            ownAccountNames: [],
        });
        expect(row!.amount).toBe(-23.61);
        expect(row!.type).toBe('expense');
    });

    it('a pending transaction is skipped', () => {
        const row = mapFinexerTransactionToRow({
            userId: 'u1',
            bankAccountId: 'acc1',
            txn: txn({ status: 'pending' }),
            ownAccountNames: [],
        });
        expect(row).toBeNull();
    });

    it('missing or invalid timestamp is skipped', () => {
        expect(mapFinexerTransactionToRow({
            userId: 'u1', bankAccountId: 'acc1', txn: txn({ timestamp: null }), ownAccountNames: [],
        })).toBeNull();
        expect(mapFinexerTransactionToRow({
            userId: 'u1', bankAccountId: 'acc1', txn: txn({ timestamp: 'not-a-date' }), ownAccountNames: [],
        })).toBeNull();
    });

    it('a zero amount is skipped', () => {
        const row = mapFinexerTransactionToRow({
            userId: 'u1',
            bankAccountId: 'acc1',
            txn: txn({ amount: 0 }),
            ownAccountNames: [],
        });
        expect(row).toBeNull();
    });

    it('merchant precedence: merchant → metadata.party_name → description → "Bank transaction"', () => {
        const withMerchant = mapFinexerTransactionToRow({
            userId: 'u1', bankAccountId: 'acc1',
            txn: txn({ merchant: 'Tesco', metadata: { party_name: 'Other Name' }, description: 'desc' }),
            ownAccountNames: [],
        });
        expect(withMerchant!.merchant).toBe('Tesco');

        const withPartyName = mapFinexerTransactionToRow({
            userId: 'u1', bankAccountId: 'acc1',
            txn: txn({ merchant: undefined, metadata: { party_name: 'Party Co' }, description: 'desc' }),
            ownAccountNames: [],
        });
        expect(withPartyName!.merchant).toBe('Party Co');

        const withDescriptionOnly = mapFinexerTransactionToRow({
            userId: 'u1', bankAccountId: 'acc1',
            txn: txn({ merchant: undefined, metadata: undefined, description: 'Just a description' }),
            ownAccountNames: [],
        });
        expect(withDescriptionOnly!.merchant).toBe('Just a description');

        const withNoneAtAll = mapFinexerTransactionToRow({
            userId: 'u1', bankAccountId: 'acc1',
            txn: txn({ merchant: undefined, metadata: undefined, description: undefined }),
            ownAccountNames: [],
        });
        expect(withNoneAtAll!.merchant).toBe('Bank transaction');
    });

    it('description is null when empty', () => {
        const row = mapFinexerTransactionToRow({
            userId: 'u1', bankAccountId: 'acc1',
            txn: txn({ description: '' }),
            ownAccountNames: [],
        });
        expect(row!.description).toBeNull();
    });

    it('a counterparty matching one of the user\'s own account names (case-insensitive) is categorised Manual Stash', () => {
        const row = mapFinexerTransactionToRow({
            userId: 'u1', bankAccountId: 'acc1',
            txn: txn({ merchant: 'MY SAVINGS POT', description: undefined }),
            ownAccountNames: ['My Savings Pot'],
        });
        expect(row!.category).toBe('Manual Stash');
    });

    it('created_at is a valid ISO string and is_verified is true', () => {
        const row = mapFinexerTransactionToRow({
            userId: 'u1', bankAccountId: 'acc1',
            txn: txn(),
            ownAccountNames: [],
        });
        expect(row!.created_at).toBe(new Date(row!.created_at).toISOString());
        expect(row!.is_verified).toBe(true);
    });
});

describe('parseFinexerCallback', () => {
    it('a successful redirect returns ok + the consent id', () => {
        expect(parseFinexerCallback({ fx_consent: 'bc_123' })).toEqual({ ok: true, consentId: 'bc_123' });
    });

    it('an error param is reported as denied', () => {
        expect(parseFinexerCallback({ error: 'access_denied', error_description: 'User cancelled' })).toEqual({
            ok: false,
            reason: 'denied',
            message: 'User cancelled',
        });
    });

    it('neither param present is reported as missing', () => {
        expect(parseFinexerCallback({})).toEqual({
            ok: false,
            reason: 'missing',
            message: 'The bank did not return a connection.',
        });
    });
});

describe('fxToIso', () => {
    it('passes ISO strings through as ISO', () => {
        expect(fxToIso('2019-10-02T00:00:00Z')).toBe('2019-10-02T00:00:00.000Z');
        expect(fxToIso('2026-12-27')).toBe('2026-12-27T00:00:00.000Z');
    });

    it('accepts unix seconds and milliseconds, as numbers or digit strings', () => {
        expect(fxToIso(1715520000)).toBe('2024-05-12T13:20:00.000Z');
        expect(fxToIso(1715520000000)).toBe('2024-05-12T13:20:00.000Z');
        expect(fxToIso('1715520000')).toBe('2024-05-12T13:20:00.000Z');
    });

    it('rejects empty, zero, negative and garbage input', () => {
        expect(fxToIso(null)).toBeNull();
        expect(fxToIso(undefined)).toBeNull();
        expect(fxToIso('')).toBeNull();
        expect(fxToIso(0)).toBeNull();
        expect(fxToIso(-5)).toBeNull();
        expect(fxToIso('not a date')).toBeNull();
    });

    it('lets a transaction with a unix timestamp through mapFinexerTransactionToRow', () => {
        const row = mapFinexerTransactionToRow({
            userId: 'u1',
            bankAccountId: 'b1',
            ownAccountNames: [],
            txn: { id: 'trn_unix', timestamp: 1715520000 as unknown as string, amount: -5, currency: 'gbp', type: 'debit', status: 'booked' },
        });
        expect(row?.created_at).toBe('2024-05-12T13:20:00.000Z');
        expect(row?.amount).toBe(-5);
    });
});

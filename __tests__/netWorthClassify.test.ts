/**
 * Regression: net-worth edge-function account classification.
 * LOAN must never be treated as liquid/cash; liability balances normalize
 * to a positive owed magnitude.
 */

import {
    classifyAccountType,
    isLiabilityAccountType,
    isLiquidAccountType,
    liabilityOwedMinor,
    LIQUID_ACCOUNT_TYPES,
    LIABILITY_ACCOUNT_TYPES,
} from '../supabase/functions/net-worth/classify';

describe('net-worth classifyAccountType', () => {
    it('classifies TRANSACTION, SAVINGS, DEBIT_CARD as liquid', () => {
        for (const t of ['TRANSACTION', 'SAVINGS', 'DEBIT_CARD']) {
            expect(classifyAccountType(t)).toBe('liquid');
            expect(isLiquidAccountType(t)).toBe(true);
            expect(isLiabilityAccountType(t)).toBe(false);
        }
        expect(LIQUID_ACCOUNT_TYPES.size).toBe(3);
    });

    it('classifies CREDIT_CARD and LOAN as liabilities (never cash)', () => {
        expect(classifyAccountType('CREDIT_CARD')).toBe('liability');
        expect(classifyAccountType('LOAN')).toBe('liability');
        expect(isLiquidAccountType('LOAN')).toBe(false);
        expect(isLiabilityAccountType('LOAN')).toBe(true);
        expect(LIABILITY_ACCOUNT_TYPES.has('LOAN')).toBe(true);
    });

    it('excludes unknown / empty account types from totals', () => {
        for (const t of [null, undefined, '', 'MORTGAGE', 'INVESTMENT', 'PROPERTY', 'OTHER']) {
            expect(classifyAccountType(t as string | null)).toBe('excluded');
            expect(isLiquidAccountType(t as string | null)).toBe(false);
            expect(isLiabilityAccountType(t as string | null)).toBe(false);
        }
    });

    it('normalises case and whitespace', () => {
        expect(classifyAccountType('  loan  ')).toBe('liability');
        expect(classifyAccountType('savings')).toBe('liquid');
    });
});

describe('liabilityOwedMinor', () => {
    it('normalises positive and negative raw balances to a positive owed magnitude', () => {
        expect(liabilityOwedMinor(12_500)).toBe(12_500);
        expect(liabilityOwedMinor(-12_500)).toBe(12_500);
        expect(liabilityOwedMinor(0)).toBe(0);
    });

    it('rounds and guards non-finite input', () => {
        expect(liabilityOwedMinor(100.6)).toBe(101);
        expect(liabilityOwedMinor(Number.NaN)).toBe(0);
        expect(liabilityOwedMinor(Number.POSITIVE_INFINITY)).toBe(0);
    });
});

// __tests__/dashboardNetWorth.test.ts
/* eslint-disable import/first */
// Unit tests for computeBankNetWorth — the currency-aware net-worth
// aggregation used by hooks/useDashboardData.ts (lib/bankNetWorth.ts).
//
// The function is pure (it takes an FX-rate Map directly and never hits the
// network). It imports bucketByCurrency from lib/currencyAggregation, which in
// turn imports formatBalance from banking/trueLayer — that pulls expo-linking's
// native module and crashes at load. computeBankNetWorth never calls
// formatBalance, so we stub the module to break the native chain while keeping
// the real bucketByCurrency and currencyMinorUnitFactor under test.
jest.mock('../lib/banking/trueLayer', () => ({ formatBalance: jest.fn() }));

import { computeBankNetWorth, type BankNetWorthRow } from '../lib/bankNetWorth';

describe('computeBankNetWorth — same-currency (no FX)', () => {
    it('sums liquid vs credit balances at the currency minor-unit factor (GBP /100)', () => {
        const rows: BankNetWorthRow[] = [
            { account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }, // £100
            { account_type: 'SAVINGS', balance_minor: 5000, currency: 'GBP' },      // £50
            { account_type: 'DEBIT_CARD', balance_minor: 2500, currency: 'GBP' },   // £25
            { account_type: 'CREDIT_CARD', balance_minor: 2000, currency: 'GBP' },  // £20 debt
        ];
        const res = computeBankNetWorth(rows, 'GBP', null);
        expect(res.liquidMajor).toBeCloseTo(175, 6);   // 100 + 50 + 25
        expect(res.creditDebtMajor).toBeCloseTo(20, 6);
        expect(res.needsFx).toBe(false);
        expect(res.fullyConverted).toBe(true);
    });

    it('uses the 3-decimal factor for OMR (balance_minor /1000, not /100)', () => {
        const rows: BankNetWorthRow[] = [
            { account_type: 'TRANSACTION', balance_minor: 1500, currency: 'OMR' }, // 1.500 OMR
            { account_type: 'CREDIT_CARD', balance_minor: 2500, currency: 'OMR' }, // 2.500 OMR debt
        ];
        const res = computeBankNetWorth(rows, 'OMR', null);
        expect(res.liquidMajor).toBeCloseTo(1.5, 6);
        expect(res.creditDebtMajor).toBeCloseTo(2.5, 6);
        expect(res.needsFx).toBe(false);
        expect(res.fullyConverted).toBe(true);
    });

    it('defaults a null account currency to the base currency', () => {
        const rows: BankNetWorthRow[] = [
            { account_type: 'TRANSACTION', balance_minor: 10000, currency: null },
        ];
        const res = computeBankNetWorth(rows, 'GBP', null);
        expect(res.liquidMajor).toBeCloseTo(100, 6);
        expect(res.needsFx).toBe(false);
    });
});

describe('computeBankNetWorth — mixed-currency (FX via rates map)', () => {
    it('converts foreign buckets into base using the supplied from→base rates', () => {
        const rows: BankNetWorthRow[] = [
            { account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }, // £100
            { account_type: 'SAVINGS', balance_minor: 20000, currency: 'EUR' },     // €200
        ];
        const rates = new Map<string, number>([['EUR', 0.85]]); // €1 = £0.85
        const res = computeBankNetWorth(rows, 'GBP', rates);
        expect(res.liquidMajor).toBeCloseTo(100 + 200 * 0.85, 6); // 270
        expect(res.needsFx).toBe(true);
        expect(res.fullyConverted).toBe(true);
    });

    it('converts a 3-decimal foreign currency (OMR) correctly', () => {
        const rows: BankNetWorthRow[] = [
            { account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }, // £100
            { account_type: 'TRANSACTION', balance_minor: 1500, currency: 'OMR' },  // 1.5 OMR
        ];
        const rates = new Map<string, number>([['OMR', 2]]); // 1 OMR = £2
        const res = computeBankNetWorth(rows, 'GBP', rates);
        expect(res.liquidMajor).toBeCloseTo(100 + 1.5 * 2, 6); // 103
        expect(res.needsFx).toBe(true);
        expect(res.fullyConverted).toBe(true);
    });

    it('falls back to a raw same-number blend when a rate is missing (never drops the balance)', () => {
        const rows: BankNetWorthRow[] = [
            { account_type: 'TRANSACTION', balance_minor: 10000, currency: 'GBP' }, // £100
            { account_type: 'SAVINGS', balance_minor: 20000, currency: 'EUR' },     // €200
        ];
        // rates=null models "FX still loading / failed" — the sync fast path.
        const res = computeBankNetWorth(rows, 'GBP', null);
        expect(res.liquidMajor).toBeCloseTo(100 + 200, 6); // blended at par: 300
        expect(res.needsFx).toBe(true);
        expect(res.fullyConverted).toBe(false);
    });

    it('flags a partial conversion when only some foreign rates are present', () => {
        const rows: BankNetWorthRow[] = [
            { account_type: 'TRANSACTION', balance_minor: 10000, currency: 'EUR' }, // €100
            { account_type: 'TRANSACTION', balance_minor: 10000, currency: 'USD' }, // $100
        ];
        const rates = new Map<string, number>([['EUR', 0.85]]); // USD missing
        const res = computeBankNetWorth(rows, 'GBP', rates);
        // EUR converts (85); USD folds in raw (100) => 185
        expect(res.liquidMajor).toBeCloseTo(85 + 100, 6);
        expect(res.needsFx).toBe(true);
        expect(res.fullyConverted).toBe(false);
    });
});

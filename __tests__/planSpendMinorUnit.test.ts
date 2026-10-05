/**
 * The onboarding spend step in the plan currency's MINOR UNIT.
 *
 * parseMoneyInput now reads "1,234" as 1.234 OMR, but typedSpendAmount used to round to
 * the penny (1.23) and reject anything under 0.005, and typedSpend / spendsTotal /
 * scannedToSpends / the Starting Balance rounded to 2 decimals the same way. They now carry
 * the currency's minor-unit factor (OMR 1000). Every 2-decimal currency, and a caller that
 * passes no currency, is pinned IDENTICAL to the old penny behaviour.
 */

const mockGetLocales = jest.fn<{ decimalSeparator?: string | null }[], []>();
jest.mock('expo-localization', () => ({ getLocales: () => mockGetLocales() }));

import { typedSpendAmount } from '../components/onboarding/plan/sheets/TypeSpendSheet';
import { parseMoneyInput } from '../lib/parseMoneyInput';
import {
    isValidPlanSpend,
    scannedToSpends,
    spendMinorFactor,
    spendsTotal,
    spendSummary,
    typedSpend,
} from '../lib/plan/planSpend';
import type { ScannedTransaction } from '../lib/scanParsing';

const TODAY = '2026-09-23';

beforeEach(() => {
    mockGetLocales.mockReset();
    mockGetLocales.mockReturnValue([{ decimalSeparator: '.' }]);
});

/** The penny rule exactly as it was before the currency argument. */
function legacyTypedSpendAmount(raw: string): number | null {
    const amount = parseMoneyInput(raw);
    if (!Number.isFinite(amount)) return null;
    const minor = Math.round(amount * 100);
    return minor >= 1 && minor <= 10_000_000 * 100 ? minor / 100 : null;
}

describe('2-decimal currencies behave exactly as before', () => {
    const inputs = [
        '', '0', '0.', '-3', 'abc', '4.50', '4,5', '12,50', '4.499', '4.5', '0.004', '0.005', '0.0049', '0.01',
        '1.234', '1,234', '1.234,56', '1,234.56', '10000000', '10000000.004', '10000000.005', '10000000.009',
        '10000000.01', '99999999', '0.1', '19.995', '1e3',
    ];

    it.each(['GBP', 'EUR', 'USD', 'JPY', 'TRY', undefined])('typedSpendAmount(%p) equals the old penny rule', (code) => {
        for (const comma of [false, true]) {
            mockGetLocales.mockReturnValue([{ decimalSeparator: comma ? ',' : '.' }]);
            for (const raw of inputs) {
                expect(typedSpendAmount(raw, code)).toBe(legacyTypedSpendAmount(raw));
            }
        }
    });

    it('keeps the pinned values the existing spend-step tests assert', () => {
        expect(typedSpendAmount('0.004', 'GBP')).toBeNull();
        expect(typedSpendAmount('0.005', 'GBP')).toBe(0.01);
        expect(typedSpendAmount('4.499', 'GBP')).toBe(4.5);
        expect(typedSpendAmount('10000000.004', 'GBP')).toBe(10_000_000);
        expect(typedSpendAmount('10000000.009', 'GBP')).toBeNull();
    });

    it('typedSpend rounds to the penny with or without a 2-decimal currency', () => {
        for (const currency of [undefined, null, 'GBP', 'EUR', 'JPY']) {
            expect(typedSpend({ amount: 1.234, category: 'Food', label: 'Food & groceries', today: TODAY, currency }).amount).toBe(1.23);
            expect(typedSpend({ amount: 4.499, category: 'Food', label: 'Food & groceries', today: TODAY, currency }).amount).toBe(4.5);
        }
    });

    it('spendsTotal and spendSummary sum in pennies', () => {
        const spends = [
            { ...typedSpend({ amount: 0.1, category: 'Food', label: 'a', today: TODAY }) },
            { ...typedSpend({ amount: 0.2, category: 'Food', label: 'b', today: TODAY }) },
        ];
        expect(spendsTotal(spends)).toBe(0.3);
        expect(spendsTotal(spends, 'GBP')).toBe(0.3);
        expect(spendSummary(spends, TODAY)).toEqual({ total: 0.3, label: 'today' });
        expect(spendSummary(spends, TODAY, 'EUR')).toEqual({ total: 0.3, label: 'today' });
        // A stored 3-decimal amount (it can only have come from an OMR draft) still sums as pennies for GBP.
        const odd = [{ ...spends[0], amount: 1.234 }];
        expect(spendsTotal(odd, 'GBP')).toBe(1.23);
    });

    it('spendMinorFactor is 100 for everything but OMR, and for no currency', () => {
        expect(spendMinorFactor()).toBe(100);
        expect(spendMinorFactor(null)).toBe(100);
        expect(spendMinorFactor('')).toBe(100);
        for (const code of ['GBP', 'EUR', 'USD', 'JPY', 'AED']) expect(spendMinorFactor(code)).toBe(100);
        expect(spendMinorFactor('OMR')).toBe(1000);
        expect(spendMinorFactor(' omr ')).toBe(1000);
    });
});

describe('OMR keeps its third decimal', () => {
    it('accepts 1.234 as 1.234 and 0.001 as the smallest spend', () => {
        expect(typedSpendAmount('1.234', 'OMR')).toBe(1.234);
        expect(typedSpendAmount('0.001', 'OMR')).toBe(0.001);
        expect(typedSpendAmount('0.5', 'OMR')).toBe(0.5);
        expect(typedSpendAmount('12', 'OMR')).toBe(12);
    });

    it('rounds and rejects on the baisa, not the penny', () => {
        expect(typedSpendAmount('0.0004', 'OMR')).toBeNull();
        expect(typedSpendAmount('0.0005', 'OMR')).toBe(0.001);
        expect(typedSpendAmount('4.4994', 'OMR')).toBe(4.499);
        expect(typedSpendAmount('0', 'OMR')).toBeNull();
        expect(typedSpendAmount('-3', 'OMR')).toBeNull();
        expect(typedSpendAmount('abc', 'OMR')).toBeNull();
    });

    it('keeps the 10,000,000 ceiling, judged after baisa rounding', () => {
        expect(typedSpendAmount('10000000', 'OMR')).toBe(10_000_000);
        expect(typedSpendAmount('10000000.0004', 'OMR')).toBe(10_000_000);
        expect(typedSpendAmount('10000000.0006', 'OMR')).toBeNull();
        expect(typedSpendAmount('10000000.001', 'OMR')).toBeNull();
    });

    it('reads "1,234" as 1.234 on a comma-decimal device, as 1234 elsewhere (the parser rule)', () => {
        mockGetLocales.mockReturnValue([{ decimalSeparator: ',' }]);
        expect(typedSpendAmount('1,234', 'OMR')).toBe(1.234);
        mockGetLocales.mockReturnValue([{ decimalSeparator: '.' }]);
        expect(typedSpendAmount('1,234', 'OMR')).toBe(1234);
    });

    it('whatever it accepts is a spend the plan keeps (the save would not drop it)', () => {
        for (const raw of ['0.0005', '0.001', '1.234', '4.4994', '10000000.0004']) {
            const amount = typedSpendAmount(raw, 'OMR');
            expect(amount).not.toBeNull();
            const spend = typedSpend({ amount: amount as number, category: 'Food', label: 'Food & groceries', today: TODAY, currency: 'OMR' });
            expect(spend.amount).toBeGreaterThan(0);
            expect(isValidPlanSpend(spend, TODAY)).toBe(true);
        }
    });

    it('typedSpend stores the baisa', () => {
        expect(typedSpend({ amount: 1.234, category: 'Food', label: 'Food & groceries', today: TODAY, currency: 'OMR' }).amount).toBe(1.234);
        expect(typedSpend({ amount: 0.001, category: 'Food', label: 'x', today: TODAY, currency: 'OMR' }).amount).toBe(0.001);
    });

    it('spendsTotal and spendSummary sum in baisa', () => {
        const spends = [
            typedSpend({ amount: 1.234, category: 'Food', label: 'a', today: TODAY, currency: 'OMR' }),
            typedSpend({ amount: 2, category: 'Food', label: 'b', today: TODAY, currency: 'OMR' }),
        ];
        expect(spendsTotal(spends, 'OMR')).toBe(3.234);
        expect(spendSummary(spends, TODAY, 'OMR')).toEqual({ total: 3.234, label: 'today' });
    });

    it('scannedToSpends keeps the baisa of a scanned row', () => {
        const row = {
            id: 'row-1', merchant: 'Lulu', amount: 1.234, category: 'Food', dateISO: TODAY, direction: 'expense', duplicate: false,
        } as unknown as ScannedTransaction;
        expect(scannedToSpends([row], new Set(['row-1']), TODAY, 'OMR')[0].amount).toBe(1.234);
        expect(scannedToSpends([row], new Set(['row-1']), TODAY, 'GBP')[0].amount).toBe(1.23);
        expect(scannedToSpends([row], new Set(['row-1']), TODAY)[0].amount).toBe(1.23);
    });
});

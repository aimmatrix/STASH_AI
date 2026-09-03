// __tests__/statementParsing.test.ts
//
// The two money-math bugs these lock down (both silent, both ~1000x or a
// swapped month wrong):
//   (a) "1.234,56" from any German/Spanish/Dutch/Italian/Turkish CSV export was
//       parsed as 1.23456;
//   (b) every NN/NN/NNNN was read day-first, so US MM/DD/YYYY exports swapped
//       month and day, and any row with a day > 12 in the month slot was
//       dropped entirely.

import {
    DEFAULT_NUMBER_FORMAT,
    detectDateOrder,
    detectNumberFormat,
    parseMoneyWith,
    parseTransactionDateWith,
    type NumberFormat,
} from '../supabase/functions/_shared/statementParsing';

const COMMA_DECIMAL: NumberFormat = { decimal: ',', thousands: '.', confidence: 1 };
const DOT_DECIMAL: NumberFormat = { decimal: '.', thousands: ',', confidence: 1 };

describe('detectNumberFormat', () => {
    it('reads a German/Spanish export as comma-decimal, dot-thousands', () => {
        const format = detectNumberFormat(['1.234,56', '2.000,00', '-45,90']);
        expect(format.decimal).toBe(',');
        expect(format.thousands).toBe('.');
        expect(format.confidence).toBe(1);
    });

    it('reads a UK/US export as dot-decimal, comma-thousands', () => {
        const format = detectNumberFormat(['1,234.56', '45.90', '-8.00']);
        expect(format.decimal).toBe('.');
        expect(format.thousands).toBe(',');
        expect(format.confidence).toBe(1);
    });

    it('reads a French export with space thousands', () => {
        const format = detectNumberFormat(['1 234,56', '2 000,00']);
        expect(format.decimal).toBe(',');
        expect(format.thousands).toBe(' ');
    });

    it('treats a separator followed by three digits as grouping, not a decimal', () => {
        expect(detectNumberFormat(['1,234', '5,678']).decimal).toBe('.');
        expect(detectNumberFormat(['1.234', '5.678']).decimal).toBe(',');
    });

    it('falls back to the region hint when the file never disambiguates', () => {
        expect(detectNumberFormat(['1250', '500'], ',')).toMatchObject({ decimal: ',', confidence: 0 });
        expect(detectNumberFormat(['1250', '500'], '.')).toMatchObject({ decimal: '.', confidence: 0 });
        expect(detectNumberFormat([]).decimal).toBe('.');
    });
});

describe('parseMoneyWith', () => {
    it('parses continental amounts under a comma-decimal file format', () => {
        expect(parseMoneyWith('1.234,56', COMMA_DECIMAL)).toBe(1234.56);
        expect(parseMoneyWith('1 234,56', COMMA_DECIMAL)).toBe(1234.56);
        expect(parseMoneyWith('1234,5', COMMA_DECIMAL)).toBe(1234.5);
        expect(parseMoneyWith('-€5', COMMA_DECIMAL)).toBe(-5);
    });

    it('parses anglo amounts under a dot-decimal file format', () => {
        expect(parseMoneyWith('1,234.56', DOT_DECIMAL)).toBe(1234.56);
        expect(parseMoneyWith('£1,234', DOT_DECIMAL)).toBe(1234);
        expect(parseMoneyWith('-€5', DOT_DECIMAL)).toBe(-5);
    });

    it('keeps the parentheses / trailing-minus / DR / CR semantics', () => {
        expect(parseMoneyWith('(12.50)', DOT_DECIMAL)).toBe(-12.5);
        expect(parseMoneyWith('12.50-', DOT_DECIMAL)).toBe(-12.5);
        expect(parseMoneyWith('12.50 DR', DOT_DECIMAL)).toBe(-12.5);
        expect(parseMoneyWith('5.00 CR', DOT_DECIMAL)).toBe(5);
        expect(parseMoneyWith('(1.234,56)', COMMA_DECIMAL)).toBe(-1234.56);
    });

    it('returns 0 for empty and non-numeric cells', () => {
        expect(parseMoneyWith('', DOT_DECIMAL)).toBe(0);
        expect(parseMoneyWith(null)).toBe(0);
        expect(parseMoneyWith(undefined)).toBe(0);
        expect(parseMoneyWith('n/a', DOT_DECIMAL)).toBe(0);
    });

    it('regression: a German amount is no longer read ~1000x too small', () => {
        const format = detectNumberFormat(['1.234,56', '2.000,00']);
        expect(parseMoneyWith('1.234,56', format)).toBe(1234.56);
        expect(parseMoneyWith('1.234,56', format)).not.toBeCloseTo(1.23456, 5);
    });

    it('does not mistake grouped thousands for a decimal point', () => {
        expect(parseMoneyWith('1.234.567', DOT_DECIMAL)).toBe(1234567);
        expect(parseMoneyWith('1,234,567', COMMA_DECIMAL)).toBe(1234567);
    });

    it('defaults to dot-decimal when no format is supplied', () => {
        expect(parseMoneyWith('12.50', DEFAULT_NUMBER_FORMAT)).toBe(12.5);
    });
});

describe('detectDateOrder', () => {
    it('detects a day-first file from a day > 12', () => {
        expect(detectDateOrder(['31/01/2026', '05/02/2026', '28/02/2026'])).toMatchObject({ order: 'DMY' });
        expect(detectDateOrder(['31/01/2026', '05/02/2026']).confidence).toBe(1);
    });

    it('detects a month-first file from a day > 12 in the second slot', () => {
        expect(detectDateOrder(['01/31/2026', '02/05/2026', '12/25/2026'])).toMatchObject({ order: 'MDY' });
    });

    it('uses the region hint on a genuine draw (both readings equally plausible)', () => {
        expect(detectDateOrder(['01/02/2026', '03/04/2026'], 'MDY')).toEqual({ order: 'MDY', confidence: 0 });
        expect(detectDateOrder(['01/02/2026', '03/04/2026'], 'DMY')).toEqual({ order: 'DMY', confidence: 0 });
    });

    it('prefers the monotonic reading over the region hint (single-month file)', () => {
        // Six rows, one European month, every day <= 12 so nothing in the file
        // disambiguates. Read DMY they are 1-12 March; read MDY they are the
        // 3rd of six different months. A US/MDY hint used to smear one month
        // across half a year.
        const oneMonthDmy = ['01/03/2026', '04/03/2026', '05/03/2026', '07/03/2026', '09/03/2026', '12/03/2026'];
        expect(detectDateOrder(oneMonthDmy, 'MDY')).toEqual({ order: 'DMY', confidence: 0 });

        // ...and the mirror image: a genuine US single-month export must stay
        // MDY even when the profile says DMY.
        const oneMonthMdy = ['03/01/2026', '03/04/2026', '03/05/2026', '03/07/2026', '03/09/2026', '03/12/2026'];
        expect(detectDateOrder(oneMonthMdy, 'DMY')).toEqual({ order: 'MDY', confidence: 0 });
    });

    it('detects an ISO file', () => {
        expect(detectDateOrder(['2026-01-31', '2026-02-05'], 'MDY')).toMatchObject({ order: 'YMD' });
    });
});

describe('parseTransactionDateWith', () => {
    const ymd = (date: Date | null) => (date ? `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}` : null);

    it('applies the file order to ambiguous numeric dates', () => {
        expect(ymd(parseTransactionDateWith('03/04/2026', 'DMY'))).toBe('2026-4-3');
        expect(ymd(parseTransactionDateWith('03/04/2026', 'MDY'))).toBe('2026-3-4');
    });

    it('lets a row that contradicts the file order parse correctly anyway', () => {
        expect(ymd(parseTransactionDateWith('12/25/2026', 'DMY'))).toBe('2026-12-25');
        expect(ymd(parseTransactionDateWith('25/12/2026', 'MDY'))).toBe('2026-12-25');
    });

    it('reads ISO and month-name forms regardless of order', () => {
        expect(ymd(parseTransactionDateWith('2026-03-15', 'MDY'))).toBe('2026-3-15');
        expect(ymd(parseTransactionDateWith('15 Mar 2026', 'MDY'))).toBe('2026-3-15');
        expect(ymd(parseTransactionDateWith('Mar 15, 2026', 'DMY'))).toBe('2026-3-15');
        expect(ymd(parseTransactionDateWith('15 September 26', 'DMY'))).toBe('2026-9-15');
    });

    it('expands two-digit years', () => {
        expect(ymd(parseTransactionDateWith('05/02/26', 'DMY'))).toBe('2026-2-5');
    });

    it('returns null for impossible or unreadable dates', () => {
        expect(parseTransactionDateWith('31/02/2026', 'DMY')).toBeNull();
        expect(parseTransactionDateWith('99/99/2026', 'DMY')).toBeNull();
        expect(parseTransactionDateWith('', 'DMY')).toBeNull();
        expect(parseTransactionDateWith('not a date', 'DMY')).toBeNull();
    });

    it('regression: a US export no longer drops every row dated after the 12th', () => {
        const usDates = ['01/13/2026', '01/25/2026', '02/28/2026'];
        const { order } = detectDateOrder(usDates, 'MDY');
        const parsed = usDates.map((value) => parseTransactionDateWith(value, order));
        expect(parsed.every((date) => date instanceof Date)).toBe(true);
        expect(ymd(parsed[2])).toBe('2026-2-28');
    });
});

import { parseSiriExpense, SiriInputError } from '../lib/siriExpense';

describe('spoken expenses', () => {
    test.each([
        ["I just spent £15 at Sainsbury's", 15, "Sainsbury's", 'Food'],
        ['I just spent fifteen pounds at Sainsbury’s.', 15, 'Sainsbury’s', 'Food'],
        ['I spent 15 pounds at Sainsburys', 15, 'Sainsburys', 'Food'],
        ["I just spent £10 at McDonald's", 10, "McDonald's", 'Food'],
        ["I spent ten pounds at McDonald’s", 10, 'McDonald’s', 'Food'],
        ['spent 10.50 at Costa', 10.5, 'Costa', 'Food'],
        ['I paid ten pounds and fifty pence at Costa.', 10.5, 'Costa', 'Food'],
        ['£1,250.99 at Apple', 1250.99, 'Apple', 'Other'],
        ['twenty-one pounds at Tesco', 21, 'Tesco', 'Food'],
        ['10 pounds 50 at Tesco', 10.5, 'Tesco', 'Food'],
        ['10 pounds at Tesco today', 10, 'Tesco', 'Food'],
    ])('parses %s', (text, amount, merchant, category) => {
        expect(parseSiriExpense(text as string, 'GBP')).toEqual({ amount, merchant, currency: 'GBP', category });
    });
    test.each([
        '', 'I spent money', '10', '10 at', '-10 at Tesco', '0 at Tesco',
        'ten-ish at Tesco', '£10,50 at Tesco', '10.001 pounds at Tesco',
        'I spent 10 at Tesco yesterday', '10 at Tesco and spent 20 at Asda',
        '10 at Tesco and £20 at Asda', '10 at Tesco\nmore text',
        '10 at Tesco and then £20 at Asda', '10 at Tesco, 20 at Asda',
        '10.50 pounds and fifty pence at Costa', '1000001 at Tesco',
        '£10 euros at Tesco', '10 pounds and one hundred pence at Tesco',
    ])('rejects ambiguous or invalid input: %s', text => {
        expect(() => parseSiriExpense(text, 'GBP')).toThrow(SiriInputError);
    });
    it('does not relabel foreign currency', () => {
        expect(() => parseSiriExpense('€10 at Lidl', 'GBP')).toThrow('manual wallet uses GBP');
        expect(() => parseSiriExpense('$10 at Target', 'GBP')).toThrow('currency code');
        expect(parseSiriExpense('$10 at Target', 'USD').currency).toBe('USD');
    });
    it('rejects unsupported wallet currencies and preserves three decimal currencies', () => {
        expect(() => parseSiriExpense('10.50 at Shop', 'JPY')).toThrow(SiriInputError);
        expect(parseSiriExpense('10.125 at Shop', 'OMR').amount).toBe(10.125);
    });
    it('does not classify an expense as income from merchant text', () => {
        expect(parseSiriExpense('10 at Payroll', 'GBP').category).toBe('Other');
    });
});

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
        ['a hundred pounds at Tesco', 100, 'Tesco', 'Food'],
        ['one hundred and five pounds at Tesco', 105, 'Tesco', 'Food'],
        ['two thousand one hundred and nine pounds at Tesco', 2109, 'Tesco', 'Food'],
        ['I just spent £15 at Tesco. Log that', 15, 'Tesco', 'Food'],
        ['I just spent £15 at Tesco log that', 15, 'Tesco', 'Food'],
        ['I just spent £15 at Tesco record it', 15, 'Tesco', 'Food'],
        ['I just spent £15 at Tesco save that', 15, 'Tesco', 'Food'],
        ['I just spent £15 at Tesco add it', 15, 'Tesco', 'Food'],
        ["I just spent £15 at Sainsbury's. Easy", 15, "Sainsbury's", 'Food'],
        ['please log I paid £15 to Tesco', 15, 'Tesco', 'Food'],
        ['record £15 at Tesco', 15, 'Tesco', 'Food'],
        ['add £15 at Tesco', 15, 'Tesco', 'Food'],
        ['I have just spent £15 at Tesco', 15, 'Tesco', 'Food'],
        ['I spent £15 at Tesco this morning', 15, 'Tesco', 'Food'],
        ['Tesco for fifteen pounds', 15, 'Tesco', 'Food'],
        ['I paid at Tesco £15', 15, 'Tesco', 'Food'],
        ['Sainsbury’s £15', 15, 'Sainsbury’s', 'Food'],
    ])('parses %s', (text, amount, merchant, category) => {
        expect(parseSiriExpense(text as string, 'GBP')).toEqual({ amount, merchant, currency: 'GBP', category });
    });
    it('preserves every whole-unit amount across deterministic spoken-number boundaries', () => {
        const underOneHundred = (n: number): string => {
            const ones = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
            const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
            return n < 20 ? ones[n] : `${tens[Math.floor(n / 10)]}${n % 10 ? `-${ones[n % 10]}` : ''}`;
        };
        const speak = (n: number): string => {
            if (n < 100) return underOneHundred(n);
            if (n < 1000) return `${underOneHundred(Math.floor(n / 100))} hundred${n % 100 ? ` and ${underOneHundred(n % 100)}` : ''}`;
            return `${speak(Math.floor(n / 1000))} thousand${n % 1000 ? ` ${speak(n % 1000)}` : ''}`;
        };
        for (let amount = 1; amount <= 9999; amount++) {
            expect(parseSiriExpense(`${speak(amount)} pounds at Tesco`, 'GBP').amount).toBe(amount);
        }
    });
    test.each([
        '', 'I spent money', '10', '10 at', '-10 at Tesco', '0 at Tesco',
        'ten-ish at Tesco', '£10,50 at Tesco', '10.001 pounds at Tesco',
        'I spent 10 at Tesco yesterday', '10 at Tesco and spent 20 at Asda',
        '10 at Tesco and £20 at Asda', '10 at Tesco\nmore text',
        '10 at Tesco and then £20 at Asda', '10 at Tesco, 20 at Asda',
        '10.50 pounds and fifty pence at Costa', '1000001 at Tesco',
        '£10 euros at Tesco', '10 pounds and one hundred pence at Tesco',
        'one and two pounds at Tesco', 'hundred pounds at Tesco', 'twenty thirteen pounds at Tesco',
        'two thousand thousand pounds at Tesco', '10 at Tesco last month',
        '10 at Tesco and eleven pounds at Lidl', '10 at Tesco plus twenty at Lidl',
        '10 at Tesco, I spent 5 at Lidl',
        '10 at Tesco and eleven', '10 at Tesco and 20', '10 at Tesco plus GBP 20 at Lidl',
        '10 at Tesco two days ago', '10 at Tesco on 1 January', '10 at Tesco last Friday',
        'Did I spend £15 at Tesco?', "I didn't spend £15 at Tesco", 'Please log £15 at Tesco and £20 at Lidl',
        'I spent £15 on groceries at Tesco',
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
    it('keeps real merchant names that contain a number or connector', () => {
        expect(parseSiriExpense('10 at Five Guys', 'GBP')).toMatchObject({ amount: 10, merchant: 'Five Guys' });
        expect(parseSiriExpense('10 at 7-Eleven', 'GBP')).toMatchObject({ amount: 10, merchant: '7-Eleven' });
        expect(parseSiriExpense('10 at Marks and Spencer', 'GBP')).toMatchObject({ amount: 10, merchant: 'Marks and Spencer' });
    });
    it.each([['USD', 100, 2], ['GBP', 100, 2], ['OMR', 1000, 3]] as const)(
        'preserves 2,000 minor-unit amounts in %s', (currency, factor, digits) => {
            for (let minor = 1; minor <= 2000; minor++) {
                const amount = minor / factor;
                expect(parseSiriExpense(`${amount.toFixed(digits)} at Shop`, currency).amount).toBe(amount);
            }
        },
    );
    it('rejects a matrix of second purchases regardless of connector or money notation', () => {
        for (const connector of ['and', 'then', 'plus', 'and I spent']) {
            for (const money of ['11', 'eleven', 'twenty one', 'GBP 11', '£11', '11 pounds']) {
                for (const ending of ['', ' at Lidl']) {
                    expect(() => parseSiriExpense(`10 at Tesco ${connector} ${money}${ending}`, 'GBP')).toThrow(SiriInputError);
                }
            }
        }
    });
});

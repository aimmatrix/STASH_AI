import { parseSiriExpense, previewTypedExpense, SiriInputError } from '../lib/siriExpense';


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
        // Everyday phrasings a real transcript produces.
        ['I spent £15 on groceries at Tesco', 15, 'Tesco', 'Food'],
        ['£15 on groceries at Tesco', 15, 'Tesco', 'Food'],
        ['I spent £15 on groceries', 15, 'Groceries', 'Food'],
        ['£4.20 on coffee', 4.2, 'Coffee', 'Food'],
        ['£4.20 on a coffee at Pret', 4.2, 'Pret', 'Food'],
        ['£2.80 on the bus', 2.8, 'Bus', 'Transport'],
        ['£60 on petrol at Shell', 60, 'Shell', 'Transport'],
        ['I got £20 of petrol at Shell', 20, 'Shell', 'Transport'],
        ['I bought a coffee for £3', 3, 'Coffee', 'Food'],
        ['bought lunch for £8 at Pret', 8, 'Pret', 'Food'],
        ['I had lunch at Pret for £8', 8, 'Pret', 'Food'],
        ['got groceries at Tesco for £15', 15, 'Tesco', 'Food'],
        ['£15 for Uber', 15, 'Uber', 'Transport'],
        ['I just paid £3 for parking', 3, 'Parking', 'Transport'],
        ['£9.99 for Netflix', 9.99, 'Netflix', 'Subscriptions'],
        ['£3.50 for a meal deal', 3.5, 'Meal deal', 'Food'],
        ['Tesco 15 pounds', 15, 'Tesco', 'Food'],
        ['Tesco twenty one pounds', 21, 'Tesco', 'Food'],
        ['Five Guys twenty one pounds', 21, 'Five Guys', 'Food'],
        ['lunch cost me £8', 8, 'Lunch', 'Food'],
        ['Tesco cost £15', 15, 'Tesco', 'Food'],
        ['twelve ninety nine at Amazon', 12.99, 'Amazon', 'Shopping'],
        ['four fifty at Greggs', 4.5, 'Greggs', 'Food'],
        ['a fiver at Greggs', 5, 'Greggs', 'Food'],
        ['spent a tenner at Tesco', 10, 'Tesco', 'Food'],
        ["I've just spent £15 at Tesco", 15, 'Tesco', 'Food'],
        ['I’ve just spent £15 at Tesco', 15, 'Tesco', 'Food'],
        ['Just spent £15 at Tesco', 15, 'Tesco', 'Food'],
        ['I Just Spent £15 At Tesco', 15, 'Tesco', 'Food'],
        ['I spend £15 at Tesco', 15, 'Tesco', 'Food'],
        ['I spent £15 in Tesco', 15, 'Tesco', 'Food'],
        ['15 quid at Tesco', 15, 'Tesco', 'Food'],
        ['I just spent 15 pound at Tesco', 15, 'Tesco', 'Food'],
        ['£15 and 50p at Tesco', 15.5, 'Tesco', 'Food'],
        ['15 pounds 50p at Tesco', 15.5, 'Tesco', 'Food'],
        ['80p at Greggs', 0.8, 'Greggs', 'Food'],
        ['fifty pence at the shop', 0.5, 'Shop', 'Other'],
        ['15£ at Tesco', 15, 'Tesco', 'Food'],
        ['£ 15 at Tesco', 15, 'Tesco', 'Food'],
        ['GBP 15 at Tesco', 15, 'Tesco', 'Food'],
        ['Stash £15 at Tesco', 15, 'Tesco', 'Food'],
        ['Stash it, £15 at Tesco', 15, 'Tesco', 'Food'],
        ['Hey Stash, I just spent £15 at Tesco', 15, 'Tesco', 'Food'],
        ['I spent £15 at Tesco on my card', 15, 'Tesco', 'Food'],
        // A market is where Nigerian students buy food (2026-09-23 keyword audit).
        ['£15 in cash at the market', 15, 'Market', 'Food'],
        ['£15 at Tesco for groceries', 15, 'Tesco', 'Food'],
        ['£20 at Fish for Thought', 20, 'Fish for Thought', 'Other'],
        ['£20 at the pub', 20, 'Pub', 'Entertainment'],
        ['£50 at The Ivy', 50, 'The Ivy', 'Other'],
        ['£15 at M&S', 15, 'M&S', 'Food'],
        ['£15 at Tesco just now, thanks', 15, 'Tesco', 'Food'],
        ['£15 at Tesco earlier', 15, 'Tesco', 'Food'],
        ['£30 at TGI Friday’s', 30, 'TGI Friday’s', 'Other'],
        ['£20 to Tom', 20, 'Tom', 'Other'],
        ['£1,200 at Currys', 1200, 'Currys', 'Shopping'],
        ['a grand at Currys', 1000, 'Currys', 'Shopping'],
        ['£15.5 at Pret', 15.5, 'Pret', 'Food'],
        ['15 at Studio 54', 15, 'Studio 54', 'Other'],
        ['Studio 54 £20', 20, 'Studio 54', 'Other'],
        ['£3 at Try Thai', 3, 'Try Thai', 'Other'],
    ])('parses %s', (text, amount, merchant, category) => {
        expect(parseSiriExpense(text as string, 'GBP')).toMatchObject({ amount, merchant, currency: 'GBP', category });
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
        // A range or a second amount is never guessed at.
        'I spent 20 to 25 pounds at Tesco', 'I spent 5 pounds at Tesco 10 pounds at Boots',
        'I spent 5 pounds at Tesco also 10 at Boots', '£15 at Tesco and another five at Lidl',
        '£15 on groceries and £3 on coffee', 'Tesco £15 and Lidl £3', '1.500 at Tesco',
        // Not purchases.
        'I got paid £500 at work', 'I received £20 from Tom', 'Tom owes me £20', 'I lent Tom £20',
        'I spent £15 at Tesco on Monday', '£15 at Tesco a couple of days ago', 'I paid £15',
    ])('rejects ambiguous or invalid input: %s', text => {
        expect(() => parseSiriExpense(text, 'GBP')).toThrow(SiriInputError);
    });
    it('says whether the name is the shop or the thing bought', () => {
        expect(parseSiriExpense('£15 at Tesco', 'GBP').via).toBe('place');
        expect(parseSiriExpense('£3 for parking', 'GBP').via).toBe('item');
        expect(parseSiriExpense('£4.20 on a coffee at Pret', 'GBP')).toMatchObject({ merchant: 'Pret', via: 'place' });
    });
    it('asks for the shop when only an amount was heard', () => {
        expect(() => parseSiriExpense('I spent £15', 'GBP')).toThrow('Where was that?');
        expect(() => parseSiriExpense('blah', 'GBP')).toThrow('Say the amount and where');
    });
    it('does not relabel foreign currency', () => {
        expect(() => parseSiriExpense('€10 at Lidl', 'GBP')).toThrow('manual wallet uses GBP');
        expect(() => parseSiriExpense('Lidl €10', 'GBP')).toThrow('manual wallet uses GBP');
        expect(() => parseSiriExpense('15 bucks at Starbucks', 'GBP')).toThrow('currency code');
        expect(parseSiriExpense('I spent 15 bucks at Starbucks', 'USD')).toEqual({ amount: 15, merchant: 'Starbucks', currency: 'USD', category: 'Food', via: 'place' });
        expect(parseSiriExpense('50 cents at the kiosk', 'EUR')).toMatchObject({ amount: 0.5, currency: 'EUR' });
        expect(parseSiriExpense('€15 at Lidl', 'EUR')).toMatchObject({ amount: 15, currency: 'EUR' });
        expect(parseSiriExpense('5000 naira at Shoprite', 'NGN')).toMatchObject({ amount: 5000, merchant: 'Shoprite', currency: 'NGN' });
        expect(parseSiriExpense('₦5,000 at Shoprite', 'NGN')).toMatchObject({ amount: 5000, currency: 'NGN' });
        expect(parseSiriExpense('50 pounds at the market', 'EGP')).toMatchObject({ amount: 50, currency: 'EGP' });
        expect(parseSiriExpense('20 dirhams at Carrefour', 'AED')).toMatchObject({ amount: 20, currency: 'AED' });
        expect(() => parseSiriExpense('$10 at Target', 'GBP')).toThrow('currency code');
        expect(parseSiriExpense('$10 at Target', 'USD').currency).toBe('USD');
    });
    it('rejects unsupported wallet currencies and keeps the ledger to two decimals', () => {
        expect(() => parseSiriExpense('10.50 at Shop', 'JPY')).toThrow(SiriInputError);
        // transactions.amount is numeric(12,2): a third decimal would split the
        // row from the wallet debit, so it is refused rather than rounded.
        expect(() => parseSiriExpense('10.125 at Shop', 'OMR')).toThrow(SiriInputError);
        expect(parseSiriExpense('10.12 at Shop', 'OMR').amount).toBe(10.12);
    });
    it('does not classify an expense as income from merchant text', () => {
        expect(parseSiriExpense('10 at Payroll', 'GBP').category).toBe('Other');
    });
    it('keeps real merchant names that contain a number or connector', () => {
        expect(parseSiriExpense('10 at Five Guys', 'GBP')).toMatchObject({ amount: 10, merchant: 'Five Guys' });
        expect(parseSiriExpense('10 at 7-Eleven', 'GBP')).toMatchObject({ amount: 10, merchant: '7-Eleven' });
        expect(parseSiriExpense('10 at Marks and Spencer', 'GBP')).toMatchObject({ amount: 10, merchant: 'Marks and Spencer' });
    });
    it.each([['USD', 100, 2], ['GBP', 100, 2], ['OMR', 100, 2]] as const)(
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

// Every phrasing the 2026-09-22 logging audit (ai-map/logging_ai.md §3) found
// failing, plus the multi-purchase refusals that must survive the new readings.
describe('Nigerian and money-first phrasing', () => {
    test.each([
        // k shorthand, every form
        ['3.5k on bolt', 3500, 'Bolt', 'Transport'],
        ['2k for data', 2000, 'Data', 'Bills'],
        ['I spent 2k on suya', 2000, 'Suya', 'Food'],
        ['₦2k at Chicken Republic', 2000, 'Chicken Republic', 'Food'],
        ['2K at Shoprite', 2000, 'Shoprite', 'Food'],
        ['two k at Shoprite', 2000, 'Shoprite', 'Food'],
        ['5k transfer to mum', 5000, 'Transfer to mum', 'Other'],
        ['1.5k data', 1500, 'Data', 'Bills'],
        ['MTN data 1.5k', 1500, 'MTN data', 'Bills'],
        ['suya 2k', 2000, 'Suya', 'Food'],
        // amount first, no preposition
        ['₦3,500 bolt ride', 3500, 'Bolt ride', 'Transport'],
        ['3,500 bolt', 3500, 'Bolt', 'Transport'],
        ['3500 naira bolt', 3500, 'Bolt', 'Transport'],
        ['200 naira pure water', 200, 'Pure water', 'Food'],
        ['3.5k bolt', 3500, 'Bolt', 'Transport'],
        // N for naira
        ['N3500 for bolt', 3500, 'Bolt', 'Transport'],
        ['N500 pure water', 500, 'Pure water', 'Food'],
        ['n1,500 keke', 1500, 'Keke', 'Transport'],
        ['N2k airtime', 2000, 'Airtime', 'Bills'],
        // what already worked keeps working
        ['Bolt ₦3,500', 3500, 'Bolt', 'Transport'],
        ['3,500 naira on bolt', 3500, 'Bolt', 'Transport'],
        ['two thousand naira at Shoprite', 2000, 'Shoprite', 'Food'],
        ['NGN 3500 at Shoprite', 3500, 'Shoprite', 'Food'],
    ])('NGN wallet: %s', (text, amount, merchant, category) => {
        expect(parseSiriExpense(text as string, 'NGN')).toMatchObject({ amount, merchant, currency: 'NGN', category });
    });
    test.each([
        ['£4.50 Greggs', 4.5, 'Greggs', 'Food'],
        ['15 Tesco', 15, 'Tesco', 'Food'],
        ['£3 coffee', 3, 'Coffee', 'Food'],
        ['3.99 meal deal', 3.99, 'Meal deal', 'Food'],
        ['£12 Five Guys', 12, 'Five Guys', 'Food'],
        ['£5 One Stop', 5, 'One Stop', 'Other'],
        ['£3 4K TV cable', 3, '4K TV cable', 'Other'],
    ])('GBP wallet: %s', (text, amount, merchant, category) => {
        expect(parseSiriExpense(text as string, 'GBP')).toMatchObject({ amount, merchant, currency: 'GBP', category });
    });
    it('reads N as naira only in a naira wallet', () => {
        expect(parseSiriExpense('N26 £5', 'GBP')).toMatchObject({ amount: 5, merchant: 'N26' });
        expect(() => parseSiriExpense('N500 pure water', 'GBP')).toThrow(SiriInputError);
    });
    it('never scales a k that is not an amount', () => {
        expect(() => parseSiriExpense('1000k at Shoprite', 'NGN')).toThrow(SiriInputError);
        expect(() => parseSiriExpense('1.2345k at Shoprite', 'NGN')).toThrow(SiriInputError);
    });
    test.each([
        'suya 2k, keke 500', 'suya 2k and keke 1k', 'two k suya and five hundred keke',
        'two k suya, five hundred keke', '2k suya 500 keke', 'suya 2000 keke 500',
        '5k at Chicken Republic and 2k keke', '₦2,000 suya, ₦500 keke', '3.5k Bolt, 2k suya',
        '₦500 at Spar and ₦300 at Shoprite',
    ])('still refuses two purchases: %s', (text) => {
        expect(() => parseSiriExpense(text, 'NGN')).toThrow('One purchase at a time');
    });
    it('refuses what it refused before', () => {
        expect(() => parseSiriExpense('same as yesterday', 'NGN')).toThrow(SiriInputError);
        expect(() => parseSiriExpense('N500', 'NGN')).toThrow('Where was that?');
        expect(() => parseSiriExpense('10 pounds and one hundred pence at Tesco', 'GBP')).toThrow(SiriInputError);
    });
    it('keeps names with a number or a connector whole', () => {
        expect(parseSiriExpense('£3 at Studio 54', 'GBP')).toMatchObject({ amount: 3, merchant: 'Studio 54' });
        expect(parseSiriExpense('£5 coffee and a croissant', 'GBP')).toMatchObject({ amount: 5, merchant: 'Coffee and a croissant' });
        expect(parseSiriExpense('₦1,500 9mobile data', 'NGN')).toMatchObject({ amount: 1500, merchant: '9mobile data', category: 'Bills' });
    });
});


// Review C1: the + sheet splits a typed name line only when it is clearly money.
describe('previewTypedExpense', () => {
    it.each(['Forever 21', 'Studio 54', '7 Eleven', '3 Mobile', '2 coffees', '24 hour gym', 'Route 66', '100 Montaditos', '99p Store', 'Starbucks 2'])(
        'keeps "%s" a name',
        (name) => {
            expect(previewTypedExpense(name, 'GBP')).toBeNull();
            expect(previewTypedExpense(name, 'NGN')).toBeNull();
        },
    );

    it('reads a line that is clearly money', () => {
        expect(previewTypedExpense('3.5k bolt', 'NGN')).toMatchObject({ amount: 3500 });
        expect(previewTypedExpense('₦3,500 bolt ride', 'NGN')).toMatchObject({ amount: 3500 });
        expect(previewTypedExpense('£4.50 Greggs', 'GBP')).toMatchObject({ amount: 4.5, merchant: 'Greggs' });
        expect(previewTypedExpense('N3500 suya', 'NGN')).toMatchObject({ amount: 3500 });
    });
});

// Matrix: every way a money amount can reach the TTS pre-pass (prefix symbol,
// ISO code before/after, trailing symbol, comma decimal, European grouping),
// for GBP / EUR / USD across edge amounts, in English and Dutch. Language and
// currency are independent: the unit words come from the reply language, the
// currency from the symbol/code written (the home currency never relabels an
// explicit symbol or code).

import { makeSpeakable } from '../lib/voice/speakableText';

type Cur = 'GBP' | 'EUR' | 'USD';

const SYMBOL: Record<Cur, string> = { GBP: '£', EUR: '€', USD: '$' };

// Amount → [major, minor] as numbers/strings for building the written forms.
const AMOUNTS: { value: string; int: string; dec?: string; grouped?: string }[] = [
    { value: '0.01', int: '0', dec: '01' },
    { value: '0.86', int: '0', dec: '86' },
    { value: '1.00', int: '1', dec: '00' },
    { value: '5.99', int: '5', dec: '99' },
    { value: '1234.56', int: '1234', dec: '56', grouped: '1,234' },
    { value: '0', int: '0' },
];

// Expected spoken output, per language/currency/amount (positive).
const EXPECTED: Record<string, Record<Cur, Record<string, string>>> = {
    en: {
        GBP: { '0.01': '1 penny', '0.86': '86 pence', '1.00': '1 pound', '5.99': '5 pounds 99 pence', '1234.56': '1,234 pounds 56 pence', '0': '0 pounds' },
        EUR: { '0.01': '1 cent', '0.86': '86 cents', '1.00': '1 euro', '5.99': '5 euros 99 cents', '1234.56': '1,234 euros 56 cents', '0': '0 euros' },
        USD: { '0.01': '1 cent', '0.86': '86 cents', '1.00': '1 dollar', '5.99': '5 dollars 99 cents', '1234.56': '1,234 dollars 56 cents', '0': '0 dollars' },
    },
    nl: {
        GBP: { '0.01': '1 penny', '0.86': '86 pence', '1.00': '1 pond', '5.99': '5 ponden 99 pence', '1234.56': '1234 ponden 56 pence', '0': '0 ponden' },
        EUR: { '0.01': '1 cent', '0.86': '86 cent', '1.00': '1 euro', '5.99': '5 euro 99 cent', '1234.56': '1234 euro 56 cent', '0': '0 euro' },
        USD: { '0.01': '1 cent', '0.86': '86 cent', '1.00': '1 dollar', '5.99': '5 dollar 99 cent', '1234.56': '1234 dollar 56 cent', '0': '0 dollar' },
    },
};

const MINUS = { en: 'minus', nl: 'min' } as const;

/** Every written form of one amount. */
function forms(cur: Cur, a: (typeof AMOUNTS)[number]): Record<string, string> {
    const s = SYMBOL[cur];
    const dot = a.value; // 1234.56
    const grouped = a.grouped ? `${a.grouped}${a.dec ? `.${a.dec}` : ''}` : dot; // 1,234.56
    const comma = dot.replace('.', ','); // 1234,56
    const european = a.grouped ? `${a.grouped.replace(',', '.')}${a.dec ? `,${a.dec}` : ''}` : comma; // 1.234,56
    const out: Record<string, string> = {
        prefix: `${s}${dot}`,
        iso_prefix: `${cur} ${dot}`,
        iso_suffix: `${dot} ${cur}`,
        trailing_symbol: `${dot}${s}`,
        trailing_symbol_spaced: `${comma} ${s}`,
        comma_decimal_prefix: `${s}${comma}`,
    };
    if (a.grouped) {
        out.grouped_prefix = `${s}${grouped}`;
        out.european_prefix = `${s}${european}`;
        out.european_suffix = `${european} ${s}`;
        out.iso_grouped = `${cur} ${grouped}`;
    }
    return out;
}

describe('money matrix: GBP / EUR / USD x edge amounts x written form', () => {
    for (const lang of ['en', 'nl'] as const) {
        for (const cur of ['GBP', 'EUR', 'USD'] as const) {
            for (const a of AMOUNTS) {
                const expectedGrouped = EXPECTED[lang][cur][a.value];
                // Digits are spoken as written: ungrouped input stays ungrouped.
                const expected = expectedGrouped.replace('1,234', '1234');
                for (const [form, written] of Object.entries(forms(cur, a))) {
                    const expectedForm = (/grouped|european/.test(form) && lang === 'en') ? expectedGrouped : expected;
                    // "0" has no comma-decimal / trailing variants worth asserting separately,
                    // but they must still resolve to the same words.
                    it(`${lang}/${cur} ${form}: "${written}" -> "${expectedForm}"`, () => {
                        const sentence = makeSpeakable(`It is ${written} today.`, { language: lang, currencyCode: cur });
                        expect(sentence).toBe(`It is ${expectedForm} today.`);
                    });

                    it(`${lang}/${cur} ${form}: "${written}" is idempotent`, () => {
                        const once = makeSpeakable(written, { language: lang, currencyCode: cur });
                        expect(makeSpeakable(once, { language: lang, currencyCode: cur })).toBe(once);
                    });
                }

                it(`${lang}/${cur} negative ${a.value}: hyphen and U+2212 minus`, () => {
                    if (a.value === '0') return; // "-£0" is not a meaningful negative
                    const s = SYMBOL[cur];
                    for (const dash of ['-', '−']) {
                        expect(makeSpeakable(`${dash}${s}${a.value}`, { language: lang, currencyCode: cur }))
                            .toBe(`${MINUS[lang]} ${expected}`);
                    }
                });
            }
        }
    }

    it('keeps the grouped digits of large amounts (documented choice: "1,234 pounds")', () => {
        expect(makeSpeakable('£1,000,000', { currencyCode: 'GBP' })).toBe('1,000,000 pounds');
        expect(makeSpeakable('£1,234.56', { currencyCode: 'GBP' })).toBe('1,234 pounds 56 pence');
    });

    it('ungrouped digits stay as written', () => {
        expect(makeSpeakable('£1234.56', { currencyCode: 'GBP' })).toBe('1234 pounds 56 pence');
    });
});

describe('non-English output never carries a digit,digit sequence', () => {
    it('no thousands commas for any matrix input in nl', () => {
        for (const cur of ['GBP', 'EUR', 'USD'] as const) {
            for (const a of AMOUNTS) {
                for (const written of Object.values(forms(cur, a))) {
                    const out = makeSpeakable(`It is ${written} today.`, { language: 'nl', currencyCode: cur });
                    expect(out).not.toMatch(/\d,\d/);
                }
            }
        }
        expect(makeSpeakable('£1,000,000', { language: 'nl', currencyCode: 'GBP' })).toBe('1000000 ponden');
        expect(makeSpeakable('£1,000-2,000', { language: 'nl', currencyCode: 'GBP' })).toBe('1000 tot 2000 ponden');
        for (const language of ['de', 'fr', 'es', 'it', 'tr']) {
            expect(makeSpeakable('£1,234.56', { language, currencyCode: 'GBP' })).not.toMatch(/\d,\d/);
        }
    });

    it('single pass keeps euro cents for a GBP home (documented: do not re-apply)', () => {
        expect(makeSpeakable('€0.86', { currencyCode: 'GBP' })).toBe('86 cents');
    });
});

describe('minor-unit pluralisation', () => {
    it('singular vs plural', () => {
        expect(makeSpeakable('£0.01', { currencyCode: 'GBP' })).toBe('1 penny');
        expect(makeSpeakable('£0.02', { currencyCode: 'GBP' })).toBe('2 pence');
        expect(makeSpeakable('€0.01', { currencyCode: 'EUR' })).toBe('1 cent');
        expect(makeSpeakable('€0.02', { currencyCode: 'EUR' })).toBe('2 cents');
        expect(makeSpeakable('£1.01', { currencyCode: 'GBP' })).toBe('1 pound 1 penny');
    });
});

describe('3-decimal OMR vs European thousands', () => {
    it('OMR dot + 3 digits is a decimal (1 rial 250 baisa)', () => {
        expect(makeSpeakable('OMR 1.250')).toBe('1 rial 250 baisa');
        expect(makeSpeakable('OMR 1.250', { currencyCode: 'OMR' })).toBe('1 rial 250 baisa');
        expect(makeSpeakable('ر.ع.1.250', { currencyCode: 'OMR' })).toBe('1 rial 250 baisa');
        expect(makeSpeakable('1.250 OMR')).toBe('1 rial 250 baisa');
    });

    it('OMR is padded to three decimals', () => {
        expect(makeSpeakable('OMR 1.25')).toBe('1 rial 250 baisa');
        expect(makeSpeakable('OMR 0.5')).toBe('500 baisa');
        expect(makeSpeakable('ر.ع.0.500', { currencyCode: 'OMR' })).toBe('500 baisa');
        expect(makeSpeakable('OMR 12')).toBe('12 rials');
    });

    it('OMR with both separators: the last one is the decimal point', () => {
        expect(makeSpeakable('OMR 1,234.500')).toBe('1,234 rials 500 baisa');
        expect(makeSpeakable('OMR 1.234,500')).toBe('1,234 rials 500 baisa');
    });

    it('for a 2-decimal currency a dot followed by 3 digits is a thousands group', () => {
        expect(makeSpeakable('€1.234')).toBe('1,234 euros');
        expect(makeSpeakable('€1.234,56')).toBe('1,234 euros 56 cents');
        expect(makeSpeakable('1.234.567,89 €')).toBe('1,234,567 euros 89 cents');
    });

    it('more decimals than the currency has: left untouched, not mis-spoken', () => {
        expect(makeSpeakable('€5.9999')).toBe('€5.9999');
    });

    it('NGN is whole', () => {
        expect(makeSpeakable('₦5000', { currencyCode: 'NGN' })).toBe('5000 naira');
        expect(makeSpeakable('NGN 5,000', { currencyCode: 'NGN' })).toBe('5,000 naira');
        expect(makeSpeakable('NGN 1,500.50', { currencyCode: 'NGN' })).toBe('1,500 naira 50 kobo');
    });
});

describe('ISO code and word forms across languages', () => {
    it('words in the reply language', () => {
        expect(makeSpeakable('12.50 euros')).toBe('12 euros 50 cents');
        expect(makeSpeakable('0.86 pounds', { currencyCode: 'GBP' })).toBe('86 pence');
        expect(makeSpeakable('12.50 dollars')).toBe('12 dollars 50 cents');
        expect(makeSpeakable('5,99 euro', { language: 'nl' })).toBe('5 euro 99 cent');
    });

    it('does not rewrite non-money "pounds"', () => {
        expect(makeSpeakable('It weighs 12.5 pounds.')).toBe('It weighs 12.5 pounds.');
        expect(makeSpeakable('Buy 5 pounds of rice.')).toBe('Buy 5 pounds of rice.');
    });

    it('already-spoken text is left alone', () => {
        expect(makeSpeakable('5 euros 99 cents')).toBe('5 euros 99 cents');
        expect(makeSpeakable('5 pounds 99 pence', { currencyCode: 'GBP' })).toBe('5 pounds 99 pence');
    });

    it('ranges with a trailing symbol are spoken as a range', () => {
        expect(makeSpeakable('10-20 €')).toBe('10 to 20 euros');
        expect(makeSpeakable('£10-20', { currencyCode: 'GBP' })).toBe('10 to 20 pounds');
    });

    it('two prefixed amounts side by side are not read as a trailing symbol', () => {
        expect(makeSpeakable('£5 £6', { currencyCode: 'GBP' })).toBe('5 pounds 6 pounds');
    });
});

describe('EGP and GMD', () => {
    it('E£ and EGP', () => {
        expect(makeSpeakable('E£20', { currencyCode: 'EGP' })).toBe('20 Egyptian pounds');
        expect(makeSpeakable('E£20.50', { currencyCode: 'EGP' })).toBe('20 Egyptian pounds 50 piastres');
        expect(makeSpeakable('EGP 1', { currencyCode: 'EGP' })).toBe('1 Egyptian pound');
        expect(makeSpeakable('20 EGP', { currencyCode: 'EGP' })).toBe('20 Egyptian pounds');
    });

    it('a bare D is the dalasi ONLY for a GMD home currency', () => {
        expect(makeSpeakable('D500', { currencyCode: 'GMD' })).toBe('500 dalasis');
        expect(makeSpeakable('D500.50', { currencyCode: 'GMD' })).toBe('500 dalasis 50 bututs');
        expect(makeSpeakable('D500', { currencyCode: 'GBP' })).toBe('D500');
        expect(makeSpeakable('D500')).toBe('D500');
        expect(makeSpeakable('Room ID500 is open', { currencyCode: 'GMD' })).toBe('Room ID500 is open');
    });

    it('an explicit GMD code works for any home currency', () => {
        expect(makeSpeakable('GMD 500', { currencyCode: 'GBP' })).toBe('500 dalasis');
    });

    it('all eight languages have EGP and GMD names', () => {
        for (const language of ['en', 'ar', 'de', 'fr', 'es', 'it', 'nl', 'tr']) {
            const egp = makeSpeakable('E£5.50', { language, currencyCode: 'EGP' });
            const gmd = makeSpeakable('D5.50', { language, currencyCode: 'GMD' });
            expect(egp).not.toMatch(/E£/);
            expect(gmd).not.toMatch(/D5/);
        }
    });
});

describe('bare "$" follows the home currency, explicit symbols never relabel', () => {
    it('CAD and AUD homes read a bare "$" as their own dollar', () => {
        expect(makeSpeakable('$5.50', { currencyCode: 'CAD' })).toBe('5 dollars 50 cents');
        expect(makeSpeakable('$5.50', { currencyCode: 'AUD' })).toBe('5 Australian dollars 50 cents');
    });

    it('USD and GBP homes: "$" stays dollars', () => {
        expect(makeSpeakable('$5.50', { currencyCode: 'USD' })).toBe('5 dollars 50 cents');
        expect(makeSpeakable('$5.50', { currencyCode: 'GBP' })).toBe('5 dollars 50 cents');
        expect(makeSpeakable('$5.50')).toBe('5 dollars 50 cents');
    });

    it('explicit symbols are never relabelled by the home currency', () => {
        expect(makeSpeakable('A$5.50', { currencyCode: 'CAD' })).toBe('5 Australian dollars 50 cents');
        expect(makeSpeakable('CA$5.50', { currencyCode: 'AUD' })).toBe('5 dollars 50 cents');
        expect(makeSpeakable('US$5.50', { currencyCode: 'AUD' })).toBe('5 dollars 50 cents');
        expect(makeSpeakable('USD 5.50', { currencyCode: 'AUD' })).toBe('5 dollars 50 cents');
    });
});

describe('euro cents are not rewritten to pence for a GBP user', () => {
    it('keeps "cents" when the sentence names a euro amount', () => {
        expect(makeSpeakable('The €2.50 coffee and 20 cents tip.', { currencyCode: 'GBP' }))
            .toBe('The 2 euros 50 cents coffee and 20 cents tip.');
        expect(makeSpeakable('That is 3 euros, about 40 cents more.', { currencyCode: 'GBP' }))
            .toBe('That is 3 euros, about 40 cents more.');
        expect(makeSpeakable('EUR 2.50 plus 20 cents', { currencyCode: 'GBP' }))
            .toBe('2 euros 50 cents plus 20 cents');
        expect(makeSpeakable('$3 and 50 cents', { currencyCode: 'GBP' })).toBe('3 dollars and 50 cents');
    });

    it('still rewrites stray cents when no other cent-currency is named', () => {
        expect(makeSpeakable('You have 50 cents left, £4.', { currencyCode: 'GBP' }))
            .toBe('You have 50 pence left, 4 pounds.');
    });

    it('a EUR user keeps euro cents (and gets localized céntimos in Spanish)', () => {
        expect(makeSpeakable('€2.50 y 30 cents', { language: 'es', currencyCode: 'EUR' }))
            .toBe('2 euros 50 céntimos y 30 céntimos');
    });

    it('a dollar-family home treats a generic "$" / "dollars" as its own', () => {
        expect(makeSpeakable('$5 and 30 cents', { currencyCode: 'CAD' })).toBe('5 dollars and 30 cents');
    });
});

describe('existing guards still hold', () => {
    it('percentages', () => {
        expect(makeSpeakable('You spent 40% of £100.', { currencyCode: 'GBP' }))
            .toBe('You spent 40 percent of 100 pounds.');
    });

    it('bullet "- " is not a minus', () => {
        expect(makeSpeakable('- £10 for food\n- €5.50 for coffee', { currencyCode: 'GBP' }))
            .toBe('10 pounds for food\n5 euros 50 cents for coffee');
    });

    it('CJK is stripped', () => {
        expect(makeSpeakable('哎呀 that is £40.', { currencyCode: 'GBP' })).toBe('that is 40 pounds.');
    });

    it('plain numbers and years are left alone', () => {
        expect(makeSpeakable('In 2024 you had 5 or 6 trips.')).toBe('In 2024 you had 5 or 6 trips.');
    });

    it('a currency code inside a longer word is left alone', () => {
        expect(makeSpeakable('GBPS 5')).toBe('GBPS 5');
    });
});

describe('British pence shorthand', () => {
    it('reads "86p" as pence for a GBP home only', () => {
        expect(makeSpeakable('An 86p snack fits.', { language: 'en', currencyCode: 'GBP' })).toBe('An 86 pence snack fits.');
        expect(makeSpeakable('Only 1p left.', { language: 'en', currencyCode: 'GBP' })).toBe('Only 1 penny left.');
        expect(makeSpeakable('Een snack van 86p.', { language: 'nl', currencyCode: 'GBP' })).toBe('Een snack van 86 pence.');
        // Not GBP, a page/size reference or a longer token: untouched.
        expect(makeSpeakable('An 86p snack fits.', { language: 'en', currencyCode: 'EUR' })).toBe('An 86p snack fits.');
        expect(makeSpeakable('Size 12px and 1080p video.', { language: 'en', currencyCode: 'GBP' })).toBe('Size 12px and 1080p video.');
    });
});

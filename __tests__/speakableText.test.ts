// Tests for lib/voice/speakableText.ts — the TTS pre-pass that makes Solon
// read money correctly (pounds/pence for GBP, not dollars/cents).

import {
    currencyUnitWordsFor,
    expandCurrencyAmounts,
    expandCurrencyRanges,
    expandPercentages,
    fixMinorUnitWords,
    makeSpeakable,
    normalizeCommaDecimals,
    normalizeMoneyNotation,
    stripMarkdown,
} from '../lib/voice/speakableText';

describe('expandCurrencyAmounts', () => {
    it('expands a pounds-and-pence amount', () => {
        expect(expandCurrencyAmounts('You have £1,234.56 left.'))
            .toBe('You have 1,234 pounds 56 pence left.');
    });

    it('expands a whole-pound amount without minor units', () => {
        expect(expandCurrencyAmounts('Safe to spend is £250.'))
            .toBe('Safe to spend is 250 pounds.');
    });

    it('drops a zero minor part', () => {
        expect(expandCurrencyAmounts('That costs £12.00.'))
            .toBe('That costs 12 pounds.');
    });

    it('speaks a sub-pound amount as pence only', () => {
        expect(expandCurrencyAmounts('Just £0.75 over.'))
            .toBe('Just 75 pence over.');
    });

    it('pads a single decimal digit ("£1.5" is 50 pence, not 5)', () => {
        expect(expandCurrencyAmounts('£1.5')).toBe('1 pound 50 pence');
    });

    it('uses singular forms for 1', () => {
        expect(expandCurrencyAmounts('£1 and £0.01')).toBe('1 pound and 1 penny');
    });

    it('handles a negative amount', () => {
        expect(expandCurrencyAmounts('You are -£5.25 overdrawn.'))
            .toBe('You are minus 5 pounds 25 pence overdrawn.');
    });

    it('handles a space between symbol and number', () => {
        expect(expandCurrencyAmounts('£ 99.99')).toBe('99 pounds 99 pence');
    });

    it('expands zero', () => {
        expect(expandCurrencyAmounts('£0 left')).toBe('0 pounds left');
    });

    it('expands multiple amounts in one sentence', () => {
        expect(expandCurrencyAmounts('Balance £2,000, spent £150.10 today.'))
            .toBe('Balance 2,000 pounds, spent 150 pounds 10 pence today.');
    });

    it('expands dollars and euros with their own units', () => {
        expect(expandCurrencyAmounts('$5.25 or €3.40'))
            .toBe('5 dollars 25 cents or 3 euros 40 cents');
    });

    it('prefers CA$ over $ for Canadian amounts', () => {
        expect(expandCurrencyAmounts('CA$10.50')).toBe('10 dollars 50 cents');
    });

    it('prefers A$ over $ and identifies Australian dollars', () => {
        expect(expandCurrencyAmounts('A$10.50')).toBe('10 Australian dollars 50 cents');
    });

    it('expands naira/kobo and lira', () => {
        expect(expandCurrencyAmounts('₦9,900.50 and ₺20'))
            .toBe('9,900 naira 50 kobo and 20 lira');
    });

    it('handles 3-decimal Omani rial (1 rial = 1000 baisa)', () => {
        expect(expandCurrencyAmounts('ر.ع.5.500')).toBe('5 rials 500 baisa');
    });

    it('leaves suffixed shorthand like £1.2k alone', () => {
        expect(expandCurrencyAmounts('around £1.2k saved')).toBe('around £1.2k saved');
    });

    it('leaves a 3-decimal value on a 2-decimal currency alone', () => {
        expect(expandCurrencyAmounts('£12.345')).toBe('£12.345');
    });

    it('leaves text without currency symbols untouched', () => {
        const t = 'You spent 20 per cent more on groceries (about 15 transactions).';
        expect(expandCurrencyAmounts(t)).toBe(t);
    });
});

describe('fixMinorUnitWords', () => {
    it('replaces cents with pence for a GBP user', () => {
        expect(fixMinorUnitWords('That leaves 50 cents a day.', 'GBP'))
            .toBe('That leaves 50 pence a day.');
    });

    it('replaces singular cent with penny for a GBP user', () => {
        expect(fixMinorUnitWords('every cent counts', 'GBP'))
            .toBe('every penny counts');
    });

    it('never rewrites "per cent"', () => {
        expect(fixMinorUnitWords('Spending rose 20 per cent, saving 30 cents.', 'GBP'))
            .toBe('Spending rose 20 per cent, saving 30 pence.');
    });

    it('never rewrites "percent" (one word)', () => {
        expect(fixMinorUnitWords('20 percent more', 'GBP')).toBe('20 percent more');
    });

    it('maps the right minor unit per currency', () => {
        expect(fixMinorUnitWords('save 50 cents', 'NGN')).toBe('save 50 kobo');
        expect(fixMinorUnitWords('save 50 cents', 'TRY')).toBe('save 50 kuruş');
        expect(fixMinorUnitWords('save 50 cents', 'AED')).toBe('save 50 fils');
        expect(fixMinorUnitWords('save 50 cents', 'OMR')).toBe('save 50 baisa');
        expect(fixMinorUnitWords('save 50 cents', 'AUD')).toBe('save 50 cents');
    });

    it('leaves cents alone for cent-based currencies and unknown codes', () => {
        expect(fixMinorUnitWords('save 50 cents', 'USD')).toBe('save 50 cents');
        expect(fixMinorUnitWords('save 50 cents', 'EUR')).toBe('save 50 cents');
        expect(fixMinorUnitWords('save 50 cents', undefined)).toBe('save 50 cents');
    });
});

describe('makeSpeakable', () => {
    it('applies both passes for a typical GBP reply', () => {
        expect(makeSpeakable(
            "Your Safe to Spend is £84.20, and your total balance is £1,902.45 — that's about 12 cents per minute.",
            { currencyCode: 'GBP' },
        )).toBe(
            "Your Safe to Spend is 84 pounds 20 pence, and your total balance is 1,902 pounds 45 pence — that's about 12 pence per minute.",
        );
    });

    it('keeps foreign-symbol amounts in their own units for a GBP user', () => {
        expect(makeSpeakable('That would be about $13.40 in US dollars.', { currencyCode: 'GBP' }))
            .toBe('That would be about 13 dollars 40 cents in US dollars.');
    });
});

describe('makeSpeakable — never speaks CJK (the speech engine reads it as Mandarin)', () => {
    it('drops stray Chinese from a reply and keeps the rest', () => {
        expect(makeSpeakable('Ha! 哎呀 my friend, that is £40.', { currencyCode: 'GBP' }))
            .toBe('Ha! my friend, that is 40 pounds.');
    });

    it('leaves nothing to speak when the whole reply was CJK', () => {
        expect(makeSpeakable('你好，朋友！')).toBe('');
    });
});

describe('makeSpeakable — localized currency speech', () => {
    it('expands £ amounts with German unit words', () => {
        expect(makeSpeakable('Das sind £20 für dich.', { language: 'de', currencyCode: 'GBP' }))
            .toBe('Das sind 20 Pfund für dich.');
    });

    it('expands £ amounts with Spanish unit words', () => {
        expect(makeSpeakable('Son £12.50 en total.', { language: 'es', currencyCode: 'GBP' }))
            .toBe('Son 12 libras 50 peniques en total.');
    });

    it('uses localized minus for negative amounts in Spanish', () => {
        expect(makeSpeakable('Estás -£5.', { language: 'es' }))
            .toBe('Estás menos 5 libras.');
    });

    it('fixes stray cents to localized minor units for a GBP user in German', () => {
        expect(makeSpeakable('Spare 30 cents am Tag — Safe to Spend ist £84.', {
            language: 'de',
            currencyCode: 'GBP',
        })).toBe('Spare 30 Pence am Tag — Safe to Spend ist 84 Pfund.');
    });
});


describe('expandPercentages', () => {
    it('expands a bare percentage', () => {
        expect(expandPercentages('You have spent 40% of your budget.'))
            .toBe('You have spent 40 percent of your budget.');
    });

    it('keeps the decimal part intact', () => {
        expect(expandPercentages('Up 12.5% this month')).toBe('Up 12.5 percent this month');
    });

    it('handles a space before the sign and thousands separators', () => {
        expect(expandPercentages('1,200 % growth')).toBe('1,200 percent growth');
    });

    it('uses the localized word', () => {
        expect(expandPercentages('40%', 'de')).toBe('40 Prozent');
        expect(expandPercentages('40%', 'es')).toBe('40 por ciento');
        expect(expandPercentages('40%', 'fr')).toBe('40 pour cent');
        expect(expandPercentages('40%', 'nl')).toBe('40 procent');
        expect(expandPercentages('40%', 'it')).toBe('40 per cento');
    });

    it('puts the word FIRST in Turkish', () => {
        expect(expandPercentages('40%', 'tr')).toBe('yüzde 40');
    });

    it('uses the Arabic word, asserted by code point', () => {
        // Per the repo bidi gotcha, Arabic strings are compared as code points
        // rather than by eye — a visually identical string can differ.
        const out = expandPercentages('40%', 'ar');
        expect([...out].map((c) => c.codePointAt(0))).toEqual([
            0x34, 0x30, 0x20, // "40 "
            0x628, 0x627, 0x644, 0x645, 0x626, 0x629, // بالمئة
        ]);
    });

    it('leaves a currency amount alone', () => {
        expect(expandPercentages('£40')).toBe('£40');
    });
});

describe('normalizeCommaDecimals', () => {
    it('rewrites a comma decimal into the dot form', () => {
        expect(normalizeCommaDecimals('€12,50')).toBe('€12.50');
    });

    it('leaves a thousands separator alone', () => {
        expect(normalizeCommaDecimals('£1,234')).toBe('£1,234');
        expect(normalizeCommaDecimals('£1,234,567')).toBe('£1,234,567');
    });
});

describe('comma-decimal amounts expand like dot amounts', () => {
    it('expands €12,50 exactly like €12.50', () => {
        expect(makeSpeakable('€12,50')).toBe(makeSpeakable('€12.50'));
        expect(makeSpeakable('€12,50')).toBe('12 euros 50 cents');
    });

    it('expands a comma decimal with a thousands group', () => {
        expect(makeSpeakable('€1,234,56')).toBe('1,234 euros 56 cents');
    });

    it('still expands a plain thousands amount', () => {
        expect(makeSpeakable('£1,234')).toBe('1,234 pounds');
    });
});

describe('expandCurrencyRanges', () => {
    it('expands a bare hyphen range with the unit once', () => {
        expect(expandCurrencyRanges('£10-20')).toBe('10 to 20 pounds');
    });

    it('expands a repeated-symbol en-dash range', () => {
        expect(expandCurrencyRanges('£10–£20')).toBe('10 to 20 pounds');
    });

    it('expands a spaced em-dash range', () => {
        expect(expandCurrencyRanges('$5 — $9')).toBe('5 to 9 dollars');
    });

    it('expands both ends in full when minor units are present', () => {
        expect(expandCurrencyRanges('£10.50-£20.25'))
            .toBe('10 pounds 50 pence to 20 pounds 25 pence');
    });

    it('uses the singular unit when the high end is 1', () => {
        expect(expandCurrencyRanges('£0-1')).toBe('0 to 1 pound');
    });

    it('localizes the joiner', () => {
        expect(expandCurrencyRanges('£10-20', 'de')).toBe('10 bis 20 Pfund');
        expect(expandCurrencyRanges('£10-20', 'es')).toBe('10 a 20 libras');
        expect(expandCurrencyRanges('£10-20', 'tr')).toBe('10 ile 20 sterlin');
    });

    it('does not turn a real negative amount into a range', () => {
        expect(makeSpeakable('You are -£5.25 overdrawn.'))
            .toBe('You are minus 5 pounds 25 pence overdrawn.');
    });

    it('runs before the amount expander in makeSpeakable (no stray minus)', () => {
        expect(makeSpeakable('Budget £10-20 a day.')).toBe('Budget 10 to 20 pounds a day.');
    });
});

describe('stripMarkdown', () => {
    it('removes bold and italic markers', () => {
        expect(stripMarkdown('You have **£250** left, *really*.'))
            .toBe('You have £250 left, really.');
    });

    it('removes backticks', () => {
        expect(stripMarkdown('Try `safe to spend`.')).toBe('Try safe to spend.');
    });

    it('removes leading list markers', () => {
        expect(stripMarkdown('- Rent\n- Food\n2. Fun')).toBe('Rent\nFood\nFun');
    });

    it('removes headings and blockquotes', () => {
        expect(stripMarkdown('## This month\n> Careful')).toBe('This month\nCareful');
    });

    it('leaves plain prose untouched', () => {
        expect(stripMarkdown('You have 250 pounds left.')).toBe('You have 250 pounds left.');
    });

    it('is applied by makeSpeakable after expansion', () => {
        expect(makeSpeakable('**You have £250 left** — that is 40% of budget.'))
            .toBe('You have 250 pounds left — that is 40 percent of budget.');
    });
});

/**
 * Leading list/heading markers MUST be stripped before any amount expansion.
 * A bullet's "- " is the same hyphen the currency expander reads as a minus, so
 * with the strip running last a budget line "- £10 for food" was spoken as
 * "minus 10 pounds for food" — the opposite of what the reply meant.
 */
describe('makeSpeakable — a bullet marker is not a minus sign', () => {
    it('speaks a bulleted amount as a positive figure', () => {
        expect(makeSpeakable('- £10 for food', { currencyCode: 'GBP' }))
            .toBe('10 pounds for food');
    });

    it('still speaks a GENUINE negative as minus', () => {
        expect(makeSpeakable('-£10', { currencyCode: 'GBP' })).toBe('minus 10 pounds');
    });

    it('keeps a mid-sentence negative negative, bullet or not', () => {
        expect(makeSpeakable("- You're at -£10 this week", { currencyCode: 'GBP' }))
            .toBe("You're at minus 10 pounds this week");
    });

    it('handles a whole bulleted list without inventing a minus on any line', () => {
        expect(makeSpeakable('- £10 for food\n- £20 for travel', { currencyCode: 'GBP' }))
            .toBe('10 pounds for food\n20 pounds for travel');
    });

    it('does the same for numbered and heading markers', () => {
        expect(makeSpeakable('## £250 left\n1. £10 for food', { currencyCode: 'GBP' }))
            .toBe('250 pounds left\n10 pounds for food');
    });

    it('is language-aware — a German bullet is not "minus" either', () => {
        expect(makeSpeakable('- £10 fürs Essen', { language: 'de', currencyCode: 'GBP' }))
            .toBe('10 Pfund fürs Essen');
    });
});

describe('makeSpeakable — percent word survives the minor-unit fix', () => {
    it('does not turn French "pour cent" into a minor unit', () => {
        // fixMinorUnitWords rewrites the WORD "cent"; expandPercentages must run
        // after it, or "40 pour cent" would become "40 pour penny" for a GBP user.
        expect(makeSpeakable('40%', { language: 'fr', currencyCode: 'GBP' }))
            .toBe('40 pour cent');
    });
});

describe('fixMinorUnitWords — other cent-currencies named in the text', () => {
    it('keeps euro cents for a GBP user', () => {
        expect(fixMinorUnitWords('The €2.50 item and 20 cents', 'GBP')).toBe('The €2.50 item and 20 cents');
        expect(fixMinorUnitWords('3 euros and 40 cents', 'GBP')).toBe('3 euros and 40 cents');
        expect(fixMinorUnitWords('CA$3 and 40 cents', 'GBP')).toBe('CA$3 and 40 cents');
    });

    it('still rewrites stray cents when nothing else is named', () => {
        expect(fixMinorUnitWords('£3 and 40 cents', 'GBP')).toBe('£3 and 40 pence');
    });

    it('the user\'s own cent-currency never blocks the localized word', () => {
        expect(fixMinorUnitWords('€3 y 40 cents', 'EUR', 'es')).toBe('€3 y 40 céntimos');
    });
});

describe('normalizeMoneyNotation', () => {
    it('writes every form as symbol + dot decimal', () => {
        expect(normalizeMoneyNotation('EUR 0.86 and 5,99 € and 1.234,56 € and 12.50 euros'))
            .toBe('€0.86 and €5.99 and €1,234.56 and €12.50');
    });

    it('is idempotent', () => {
        const once = normalizeMoneyNotation('GBP 5.99, 5,99 €, OMR 1.250, 10-20 €');
        expect(normalizeMoneyNotation(once)).toBe(once);
    });
});

describe('currencyUnitWordsFor', () => {
    it('returns plural major + minor words in the reply language', () => {
        expect(currencyUnitWordsFor('GBP', 'en')).toEqual(['pounds', 'pence']);
        expect(currencyUnitWordsFor('EUR', 'nl')).toEqual(['euro', 'cent']);
        expect(currencyUnitWordsFor('GBP', 'nl')).toEqual(['ponden', 'pence']);
        expect(currencyUnitWordsFor('OMR', 'en')).toEqual(['rials', 'baisa']);
        expect(currencyUnitWordsFor('egp', 'en')).toEqual(['Egyptian pounds', 'piastres']);
    });

    it('collapses duplicates and handles missing or unknown codes', () => {
        expect(currencyUnitWordsFor('NGN', 'en')).toEqual(['naira', 'kobo']);
        expect(currencyUnitWordsFor('', 'en')).toEqual([]);
        expect(currencyUnitWordsFor(undefined, 'en')).toEqual([]);
        expect(currencyUnitWordsFor('XYZ', 'en')).toEqual([]);
    });

    it('falls back to English for an unsupported language', () => {
        expect(currencyUnitWordsFor('GBP', 'xx')).toEqual(['pounds', 'pence']);
    });
});

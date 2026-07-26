// Tests for lib/voice/speakableText.ts — the TTS pre-pass that makes Solon
// read money correctly (pounds/pence for GBP, not dollars/cents).

import {
    expandCurrencyAmounts,
    fixMinorUnitWords,
    makeSpeakable,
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

    it('expands naira/kobo and lira', () => {
        expect(expandCurrencyAmounts('₦9,900.50 and ₺20'))
            .toBe('9,900 naira 50 kobo and 20 lira');
    });

    it('handles 3-decimal Omani rial (1 rial = 1000 baisa)', () => {
        expect(expandCurrencyAmounts('ر.ع.5.500')).toBe('5 rials 500 baisa');
    });

    it('expands suffixed shorthand like £1.2k into words', () => {
        expect(expandCurrencyAmounts('around £1.2k saved')).toBe('around 1.2 thousand pounds saved');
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
            'GBP',
        )).toBe(
            "Your Safe to Spend is 84 pounds 20 pence, and your total balance is 1,902 pounds 45 pence — that's about 12 pence per minute.",
        );
    });

    it('keeps foreign-symbol amounts in their own units for a GBP user', () => {
        expect(makeSpeakable('That would be about $13.40 in US dollars.', 'GBP'))
            .toBe('That would be about 13 dollars 40 cents in US dollars.');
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

describe('makeSpeakable — ranges, magnitudes and ISO codes', () => {
    const gbp = { language: 'en' as const, currencyCode: 'GBP' };

    it('speaks a currency range instead of gluing it to a minus sign', () => {
        expect(makeSpeakable('Budget £10-£20 a week.', gbp))
            .toBe('Budget 10 pounds to 20 pounds a week.');
    });

    it('speaks a spaced range the same way', () => {
        expect(makeSpeakable('Budget £10 - £20 a week.', gbp))
            .toBe('Budget 10 pounds to 20 pounds a week.');
    });

    it('still reads a real negative amount as minus', () => {
        expect(makeSpeakable('You are -£5 today.', gbp)).toBe('You are minus 5 pounds today.');
    });

    it('leaves hyphenated words and compounds alone', () => {
        expect(makeSpeakable('Covid-19 and a 5-year plan.', gbp)).toBe('Covid-19 and a 5-year plan.');
    });

    it('expands k/M magnitude suffixes rather than spelling the letter', () => {
        expect(makeSpeakable('Roughly £3.4k left.', gbp)).toBe('Roughly 3.4 thousand pounds left.');
        expect(makeSpeakable('You saved £12M this year.', gbp)).toBe('You saved 12 million pounds this year.');
    });

    it('localizes the magnitude word', () => {
        expect(makeSpeakable('Das sind £3.4k.', { language: 'de', currencyCode: 'GBP' }))
            .toBe('Das sind 3.4 tausend Pfund.');
    });

    it('replaces a trailing ISO code with the spoken unit', () => {
        expect(makeSpeakable('Rent is 1200 GBP monthly.', gbp)).toBe('Rent is 1200 pounds monthly.');
    });

    it('moves a leading ISO code after the figure', () => {
        expect(makeSpeakable('Pay GBP 300 a week.', gbp)).toBe('Pay 300 pounds a week.');
    });

    it('leaves percentages untouched', () => {
        expect(makeSpeakable('A 25% drop, 12.5% of income.', gbp)).toBe('A 25% drop, 12.5% of income.');
    });
});

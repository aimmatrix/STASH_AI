import { formatPlainAmount, seedFromHandoffParams } from '../lib/atlasHandoffSeeds';
import { setActiveTranslationLanguage } from '../lib/i18n/translationStore';
import { getAutoTranslations } from '../constants/i18n/autoStrings';

const nlTable = getAutoTranslations('nl');
const nl = (en: string) => nlTable[en] ?? en;
const impulse = (o: object) => JSON.stringify({ kind: 'pre_spend', verdict: 'wait', reason: 'SECRET-REASON', seed: 'OLD-SEED', ...o });
const flag = (o: object) =>
    JSON.stringify({ id: 'uuid-1234', merchant: 'Deliveroo', amount: 23.4, category: 'Food', solon_reason: 'SECRET-REASON', solon_flagged_at: '2026-10-01T10:00:00Z', ...o });
const GBP = { currencySymbol: '£' };

describe('seedFromHandoffParams', () => {
    it('impulse with item (English)', () => {
        const r = seedFromHandoffParams({ solonImpulse: impulse({ item: 'trainers', amount: 129, category: 'Shopping' }) }, GBP);
        expect(r).toEqual({ intentId: 'handoff.solon_impulse', text: "I'm thinking of buying trainers for £129.00. What do you reckon?" });
    });

    it('impulse without item uses the category template', () => {
        const r = seedFromHandoffParams({ solonImpulse: impulse({ item: '', amount: 20, category: 'Shopping' }) }, GBP);
        expect(r?.text).toBe("I'm thinking of an impulse purchase: £20.00 on shopping. What do you reckon?");
    });

    it('flag (English)', () => {
        const r = seedFromHandoffParams({ solonFlag: flag({}) }, GBP);
        expect(r).toEqual({
            intentId: 'handoff.solon_flag',
            text: 'Solon flagged Deliveroo for £23.40. Was that a good call, and what should I do next time?',
        });
    });

    it('Dutch output has no English template words and keeps € amounts exactly', () => {
        const r = seedFromHandoffParams({ solonImpulse: impulse({ item: 'schoenen', amount: 1234.5, category: 'Other' }) }, { currencySymbol: '€', translate: nl });
        expect(r?.text).toBe('Ik overweeg schoenen te kopen voor €1234.50. Wat denk je?');
        const f = seedFromHandoffParams({ solonFlag: flag({ amount: 1234.5 }) }, { currencySymbol: '€', translate: nl });
        expect(f?.text).toContain('€1234.50');
        for (const w of ['flagged', 'Was that', 'thinking', 'reckon', 'should I do']) {
            expect(f?.text).not.toContain(w);
            expect(r?.text).not.toContain(w);
        }
    });

    it('NL with GBP symbol keeps £ and the same intent id as EN', () => {
        const en = seedFromHandoffParams({ solonFlag: flag({}) }, GBP);
        const dutch = seedFromHandoffParams({ solonFlag: flag({}) }, { currencySymbol: '£', translate: nl });
        expect(dutch?.intentId).toBe(en?.intentId);
        expect(dutch?.text).toContain('£23.40');
    });

    it('custom formatAmount is used verbatim', () => {
        const r = seedFromHandoffParams({ solonFlag: flag({ amount: 5 }) }, { currencySymbol: '£', formatAmount: (n) => `${n} EUR` });
        expect(r?.text).toContain('5 EUR');
    });

    it('never leaks the reason, id, date, verdict or old seed', () => {
        const texts = [
            seedFromHandoffParams({ solonImpulse: impulse({ item: 'x', amount: 1 }) }, GBP)?.text,
            seedFromHandoffParams({ solonFlag: flag({}) }, GBP)?.text,
        ].join(' ');
        for (const leak of ['SECRET-REASON', 'uuid-1234', '2026-10-01', 'OLD-SEED', 'wait']) expect(texts).not.toContain(leak);
    });

    it('accepts a parsed object, a double-encoded string and an array param', () => {
        const obj = { item: 'bag', amount: 10, category: 'Shopping' };
        const want = "I'm thinking of buying bag for £10.00. What do you reckon?";
        expect(seedFromHandoffParams({ solonImpulse: obj }, GBP)?.text).toBe(want);
        expect(seedFromHandoffParams({ solonImpulse: JSON.stringify(JSON.stringify(obj)) }, GBP)?.text).toBe(want);
        expect(seedFromHandoffParams({ solonImpulse: [JSON.stringify(obj)] }, GBP)?.text).toBe(want);
        expect(seedFromHandoffParams({ solonImpulse: encodeURIComponent(JSON.stringify(obj)) }, GBP)?.text).toBe(want);
    });

    it('returns null for malformed, empty or wrong-typed input without throwing', () => {
        const bad: unknown[] = [undefined, null, '', '{', 'not json', '[]', '123', 42, true, [], {}, '"just a string"', { amount: 'abc' }];
        for (const b of bad) {
            expect(() => seedFromHandoffParams({ solonImpulse: b }, GBP)).not.toThrow();
            expect(seedFromHandoffParams({ solonImpulse: b }, GBP)).toBeNull();
            expect(seedFromHandoffParams({ solonFlag: b }, GBP)).toBeNull();
        }
        expect(seedFromHandoffParams({}, GBP)).toBeNull();
    });

    it('returns null for non-finite or non-positive impulse amounts and non-finite flag amounts', () => {
        for (const amount of [NaN, Infinity, -Infinity, 0, 'x', null, 1e15]) {
            expect(seedFromHandoffParams({ solonImpulse: { item: 'a', amount } }, GBP)).toBeNull();
            expect(seedFromHandoffParams({ solonFlag: { merchant: 'M', amount } }, GBP)).toBeNull();
        }
        // JSON.stringify turns NaN into null
        expect(seedFromHandoffParams({ solonImpulse: JSON.stringify({ item: 'a', amount: NaN }) }, GBP)).toBeNull();
    });

    it('flag without a merchant is null', () => {
        expect(seedFromHandoffParams({ solonFlag: flag({ merchant: '   ' }) }, GBP)).toBeNull();
    });

    it('caps huge strings at 80 chars and strips control characters', () => {
        const r = seedFromHandoffParams({ solonFlag: flag({ merchant: `A\u0000B\n\tC${'x'.repeat(5000)}` }) }, GBP);
        expect(r).not.toBeNull();
        expect(r!.text).not.toMatch(/[\u0000-\u001F]/);
        expect(r!.text.length).toBeLessThan(220);
        expect(r!.text).toContain('A B C');
    });

    it('oversized raw param is rejected', () => {
        expect(seedFromHandoffParams({ solonImpulse: 'x'.repeat(50000) }, GBP)).toBeNull();
    });

    it('user text containing placeholders is not re-expanded', () => {
        const r = seedFromHandoffParams({ solonFlag: flag({ merchant: '{amount}' }) }, GBP);
        expect(r?.text).toBe('Solon flagged {amount} for £23.40. Was that a good call, and what should I do next time?');
    });

    it('impulse wins when both params are present', () => {
        const r = seedFromHandoffParams({ solonImpulse: impulse({ item: 'a', amount: 1 }), solonFlag: flag({}) }, GBP);
        expect(r?.intentId).toBe('handoff.solon_impulse');
    });

    it('a throwing translate returns null instead of throwing', () => {
        const r = seedFromHandoffParams({ solonFlag: flag({}) }, { currencySymbol: '£', translate: () => { throw new Error('x'); } });
        expect(r).toBeNull();
    });
});

// Amounts use the currency's own minor unit, not a hard-coded two decimals,
// and an unknown currency is spoken without a symbol rather than guessed.
describe('handoff amounts follow the currency fraction digits', () => {
    it.each([
        ['OMR', 'ر.ع.', 12.3456, 'ر.ع.12.346'],
        ['KWD', 'KD', 12.3456, 'KD12.346'],
        ['JPY', '¥', 1234.5, '¥1235'],
        ['GBP', '£', 12.3456, '£12.35'],
    ])('formatPlainAmount %s', (code, symbol, n, want) => {
        expect(formatPlainAmount(n, { symbol, code })).toBe(want);
    });

    it('unknown currency: no symbol, no invented code, two decimals', () => {
        expect(formatPlainAmount(129, { symbol: '', code: '' })).toBe('129.00');
        expect(formatPlainAmount(129, {})).toBe('129.00');
    });

    it('known code but blank symbol still names the currency', () => {
        expect(formatPlainAmount(129, { symbol: '', code: 'JPY' })).toBe('129 JPY');
    });

    it('seeds format with the currency code when given', () => {
        const omr = seedFromHandoffParams({ solonFlag: flag({ amount: 5.1234 }) }, { currencySymbol: 'ر.ع.', currencyCode: 'OMR' });
        expect(omr?.text).toContain('ر.ع.5.123');
        const jpy = seedFromHandoffParams({ solonImpulse: impulse({ item: 'bag', amount: 2500 }) }, { currencySymbol: '¥', currencyCode: 'JPY' });
        expect(jpy?.text).toBe("I'm thinking of buying bag for ¥2500. What do you reckon?");
    });

    it('an unknown currency (empty symbol and code) still produces a seed', () => {
        const r = seedFromHandoffParams({ solonFlag: flag({}) }, { currencySymbol: '', currencyCode: '' });
        expect(r?.text).toBe('Solon flagged Deliveroo for 23.40. Was that a good call, and what should I do next time?');
    });
});

// Amounts in the chat text follow the ACTIVE UI language's decimal mark ("£23,50"
// in Dutch), not a hard-coded dot. Arabic keeps its current form; the currency
// symbol placement and the minor-unit digits are unchanged.
describe('handoff amounts use the active language decimal separator', () => {
    afterEach(() => setActiveTranslationLanguage('en'));

    it.each([
        ['nl', '£23,50'],
        ['de', '£23,50'],
        ['fr', '£23,50'],
        ['es', '£23,50'],
        ['it', '£23,50'],
        ['tr', '£23,50'],
        ['en', '£23.50'],
        ['ar', '£23.50'],
    ] as const)('%s -> %s', (lang, want) => {
        setActiveTranslationLanguage(lang);
        expect(formatPlainAmount(23.5, { symbol: '£', code: 'GBP' })).toBe(want);
    });

    it('keeps OMR at 3 decimals and JPY at 0 in a comma language', () => {
        setActiveTranslationLanguage('nl');
        expect(formatPlainAmount(12.3456, { symbol: 'ر.ع.', code: 'OMR' })).toBe('ر.ع.12,346');
        expect(formatPlainAmount(1234.5, { symbol: '¥', code: 'JPY' })).toBe('¥1235');
        expect(formatPlainAmount(129, { symbol: '', code: 'JPY' })).toBe('129 JPY');
        expect(formatPlainAmount(129, {})).toBe('129,00');
    });

    it('the Dutch flag hand-off seed carries the comma amount (merchant text untouched)', () => {
        setActiveTranslationLanguage('nl');
        const r = seedFromHandoffParams({ solonFlag: flag({ merchant: 'Deliveroo 1.5', amount: 23.5 }) }, { currencySymbol: '£', currencyCode: 'GBP', translate: nl });
        expect(r?.text).toBe('Solon markeerde Deliveroo 1.5 voor £23,50. Was dat terecht en wat moet ik de volgende keer doen?');
    });
});

import { extractHypotheticalAmount } from '../lib/simulationProjection';
import { buildSimulatorExample, exceedsMaxSimulationAmount, hasCommaDecimal, SIMULATOR_EXAMPLE_TEMPLATE } from '../lib/simulatorExample';

const currencies: [string, string][] = [['£', 'GBP'], ['€', 'EUR'], ['$', 'USD'], ['د.إ', 'AED'], ['ر.ع.', 'OMR'], ['₺', 'TRY'], ['₦', 'NGN']];
const templates: Record<string, string> = {
    en: SIMULATOR_EXAMPLE_TEMPLATE,
    nl: 'Wat als ik {amount} uitgeef aan concertkaartjes?',
    de: 'Was wäre, wenn ich {amount} für Konzertkarten ausgebe?',
    fr: 'Et si je dépensais {amount} en billets de concert ?',
    es: '¿Y si gasto {amount} en entradas de concierto?',
    it: 'E se spendessi {amount} per i biglietti del concerto?',
    tr: 'Konser biletlerine {amount} harcarsam ne olur?',
    ar: 'ماذا لو أنفقت {amount} على تذاكر حفلة؟',
};

describe('buildSimulatorExample', () => {
    for (const [lang, template] of Object.entries(templates)) {
        for (const [symbol, code] of currencies) {
            it(`${lang} / ${code} parses back to exactly 120`, () => {
                const text = buildSimulatorExample(template, symbol, code);
                expect(text).not.toContain('{amount}');
                expect(extractHypotheticalAmount(text, symbol, code)).toBe(120);
            });
        }
    }
    it('falls back to "120 CODE" when there is no symbol', () => {
        const text = buildSimulatorExample(templates.en, '', 'GBP');
        expect(text).toBe('What if I spend 120 GBP on concert tickets?');
        expect(extractHypotheticalAmount(text, '', 'GBP')).toBe(120);
    });
    it('uses no space, decimals or separators with a symbol', () => {
        expect(buildSimulatorExample(templates.en, '£', 'GBP')).toBe('What if I spend £120 on concert tickets?');
    });
});

describe('exceedsMaxSimulationAmount', () => {
    it.each([['100,000,001', true], ['200000k', true], ['spend £200000 k', true], ['5000', false], ['99,999,999', false], ['spend £5k', false], ['no number here', false]])(
        '%s -> %s', (q, expected) => expect(exceedsMaxSimulationAmount(q)).toBe(expected),
    );
});

describe('hasCommaDecimal', () => {
    it.each(['€12,50', 'spend €1.234,56 on a bike', 'pay 3,5 euros', 'cost 99,9'])('flags %s', (q) => {
        expect(hasCommaDecimal(q)).toBe(true);
    });
    it.each(['£1,250', '£12.50', '1,000,000', '2026-10-14', 'spend £120', '£1,250.75'])('does not flag %s', (q) => {
        expect(hasCommaDecimal(q)).toBe(false);
    });
});

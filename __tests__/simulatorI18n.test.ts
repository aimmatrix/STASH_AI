/**
 * __tests__/simulatorI18n.test.ts
 *
 * Copy for the what-if simulator (SimulationScreen, the Chat TOOLS row and the
 * dashboard chip) must be translated in all seven non-English languages.
 * Source-keyed i18n fails silently (the English key renders), so this guards:
 *   - every source has a non-empty, different translation in all 7;
 *   - {tokens} survive translation;
 *   - every source is really what a component renders;
 *   - the example template matches the lib constant, and translateUiString
 *     resolves once a language is active.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { SIMULATOR_TRANSLATIONS } from '../constants/i18n/simulatorStrings';
import { SIMULATOR_EXAMPLE_TEMPLATE } from '../lib/simulatorExample';
import { setActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const root = join(__dirname, '..');
const rendered = ['components/SimulationScreen.tsx', 'app/(tabs)/chat.tsx', 'app/(tabs)/index.tsx', 'lib/simulatorExample.ts', 'lib/simulator.ts', 'lib/simulationProjection.ts']
    .map(f => readFileSync(join(root, f), 'utf8'))
    .join('\n');
const sources = Object.keys(SIMULATOR_TRANSLATIONS.nl ?? {});
const tokensOf = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

// Exactly what lib/simulatorExample tests expect for the concert template.
const EXAMPLE: Record<string, string> = {
    nl: 'Wat als ik {amount} uitgeef aan concertkaartjes?',
    de: 'Was wäre, wenn ich {amount} für Konzertkarten ausgebe?',
    fr: 'Et si je dépensais {amount} en billets de concert ?',
    es: '¿Y si gasto {amount} en entradas de concierto?',
    it: 'E se spendessi {amount} per i biglietti del concerto?',
    tr: 'Konser biletlerine {amount} harcarsam ne olur?',
    ar: 'ماذا لو أنفقت {amount} على تذاكر حفلة؟',
};

describe('simulator copy is translated', () => {
    it('has sources', () => {
        expect(sources.length).toBeGreaterThan(40);
        expect(sources).toContain('Try a what-if');
        expect(sources).toContain(SIMULATOR_EXAMPLE_TEMPLATE);
    });

    describe.each(NON_ENGLISH)('%s', lang => {
        const dict = SIMULATOR_TRANSLATIONS[lang] ?? {};

        it.each(sources)('%s', src => {
            const translated = dict[src];
            expect(typeof translated).toBe('string');
            expect(translated.trim().length).toBeGreaterThan(0);
            expect(translated).not.toBe(src);
            expect(tokensOf(translated)).toEqual(tokensOf(src));
            expect(getAutoTranslations(lang)[src]).toBe(translated);
        });

        it('has no keys outside the source list', () => {
            expect(Object.keys(dict).filter(k => !sources.includes(k))).toEqual([]);
        });

        it('uses the agreed example template', () => {
            expect(dict[SIMULATOR_EXAMPLE_TEMPLATE]).toBe(EXAMPLE[lang]);
        });
    });
});

describe('every source is rendered by a component', () => {
    it.each(sources)('%s', src => {
        const needle = src.replace(/'/g, "\\'");
        expect({ src, used: rendered.includes(src) || rendered.includes(needle) || rendered.includes(src.replace(/"/g, '\\"')) }).toEqual({ src, used: true });
    });
});

describe('translateUiString resolves through the active language', () => {
    afterEach(() => setActiveTranslationLanguage('en'));

    it('translates for nl and leaves tokens in place', () => {
        setActiveTranslationLanguage('nl');
        expect(translateUiString('Try this example')).toBe('Probeer dit voorbeeld');
        expect(translateUiString('Enter an amount under {max}.')).toBe('Vul een bedrag onder {max} in.');
    });

    it('is a no-op in English', () => {
        expect(translateUiString('Try this example')).toBe('Try this example');
    });
});

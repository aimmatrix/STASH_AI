/**
 * Atlas / Solon starter, insight-seed, hand-off and suggested-questions copy is
 * translated in all 7 non-English languages (constants/i18n/atlasStarterStrings.ts).
 */
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { ATLAS_STARTER_TRANSLATIONS, ATLAS_STARTER_UI_STRINGS } from '../constants/i18n/atlasStarterStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { ATLAS_INSIGHT_GENERIC_TEMPLATE, ATLAS_INSIGHT_SEEDS } from '../lib/insightActions';
import { HANDOFF_TEMPLATES } from '../lib/atlasHandoffSeeds';
import { ATLAS_STARTERS } from '../lib/atlasStarters';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

describe.each(NON_ENGLISH)('atlas starter copy is translated in %s', (lang) => {
    const dict = ATLAS_STARTER_TRANSLATIONS[lang] ?? {};

    it.each(ATLAS_STARTER_UI_STRINGS)('%s', (source) => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
    });

    it('renders through the merged table, not just the module', () => {
        const rendered = getAutoTranslations(lang);
        for (const source of ATLAS_STARTER_UI_STRINGS) expect(rendered[source]).toBe(dict[source]);
    });

    it('has no keys outside ATLAS_STARTER_UI_STRINGS', () => {
        const known = new Set<string>(ATLAS_STARTER_UI_STRINGS);
        expect(Object.keys(dict).filter((k) => !known.has(k))).toEqual([]);
    });

    it('every starter label and payload resolves to a translation in the merged table', () => {
        const rendered = getAutoTranslations(lang);
        for (const s of ATLAS_STARTERS) {
            expect(rendered[s.labelEn]).toBeTruthy();
            expect(rendered[s.textEn] ?? rendered[s.textEn.trim()]).toBeTruthy();
        }
    });
});

describe('atlas starter strings module', () => {
    it('declares each source once', () => {
        expect(new Set(ATLAS_STARTER_UI_STRINGS).size).toBe(ATLAS_STARTER_UI_STRINGS.length);
    });

    it('covers every insight seed, the generic template and every hand-off template', () => {
        const declared = new Set<string>(ATLAS_STARTER_UI_STRINGS);
        for (const s of Object.values(ATLAS_INSIGHT_SEEDS)) expect(declared.has(s)).toBe(true);
        expect(declared.has(ATLAS_INSIGHT_GENERIC_TEMPLATE)).toBe(true);
        for (const s of Object.values(HANDOFF_TEMPLATES)) expect(declared.has(s)).toBe(true);
        // The two send chips use the language session's reviewed wording, owned by
        // constants/i18n/languageRepairStrings.ts (one translation per source).
        expect(declared.has('How much can I spend today?')).toBe(false);
        expect(declared.has('Suggest one way I can save money this week.')).toBe(false);
    });
});

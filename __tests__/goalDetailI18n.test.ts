/**
 * The personal goal detail's new copy (constants/i18n/goalDetailStrings.ts) is translated in
 * all 7 non-English languages, keeps its {tokens}, and only ADDS sources (the generic
 * "Record savings", "Adjust plan", "More goal options", "{amount} left", ... are not repeated).
 * The generic-key and informal-register guards run over this module too (i18nFeatureModule
 * GenericKeys, i18nInformalRegister).
 */
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { GOAL_DETAIL_TRANSLATIONS, GOAL_DETAIL_UI_STRINGS } from '../constants/i18n/goalDetailStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const tokensOf = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe.each(NON_ENGLISH)('goal detail copy is translated in %s', lang => {
    const dict = GOAL_DETAIL_TRANSLATIONS[lang] ?? {};
    const rendered = getAutoTranslations(lang);

    it.each(GOAL_DETAIL_UI_STRINGS)('%s', source => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect(tokensOf(translated)).toEqual(tokensOf(source));
        expect(rendered[source]).toBe(translated);
    });

    it('has no keys outside GOAL_DETAIL_UI_STRINGS', () => {
        const known = new Set<string>(GOAL_DETAIL_UI_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });
});

describe('goal detail strings module', () => {
    it('declares each source string once', () => {
        expect(new Set(GOAL_DETAIL_UI_STRINGS).size).toBe(GOAL_DETAIL_UI_STRINGS.length);
    });

    it('every word the "More goal options" summary can show is translated', () => {
        for (const lang of NON_ENGLISH) {
            const rendered = getAutoTranslations(lang);
            for (const source of ['More goal options', 'Priority: {priority}', 'Keep {period} after', 'Keep forever', '1 week', '30 days', '90 days', '1 year', 'Forever']) {
                expect(rendered[source]).toBeTruthy();
            }
            // Some languages write a number-and-unit label the same way ("1 week" in Dutch).
            for (const source of ['More goal options', 'Priority: {priority}', 'Keep {period} after', 'Keep forever', 'Forever']) {
                expect(rendered[source]).not.toBe(source);
            }
        }
    });
});

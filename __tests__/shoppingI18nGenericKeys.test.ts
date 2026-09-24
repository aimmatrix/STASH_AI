/**
 * __tests__/shoppingI18nGenericKeys.test.ts
 *
 * autoStrings.ts merges SHOPPING_TRANSLATIONS after the generic tables
 * (curated, bulk, supplemental, dialog), and there is one translation per
 * English source. When the shopping table had its own "Done" (the finished-lists
 * tab), every Done button in the app, the keyboard Done bar included, read
 * "Terminées" in French and "مكتملة" in Arabic. So the shopping table may only
 * add shopping sources, never re-translate a generic one.
 */
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { BULK_TRANSLATIONS } from '../constants/i18n/bulkStrings';
import { DIALOG_TRANSLATIONS } from '../constants/i18n/dialogStrings';
import { SUPPORTED_LANGUAGE_CODES, type LanguageCode } from '../constants/i18n/languages';
import { SHOPPING_TRANSLATIONS } from '../constants/i18n/shoppingStrings';
import { EN_STRINGS, STRINGS } from '../constants/i18n/strings';
import { SUPPLEMENTAL_TRANSLATIONS } from '../constants/i18n/supplementalStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');

/** The generic layers of one language's table, merged as autoStrings.ts does. */
function genericTable(code: LanguageCode): Record<string, string> {
    const table: Record<string, string> = {};
    const curated = STRINGS[code] || {};
    for (const key of Object.keys(EN_STRINGS) as (keyof typeof EN_STRINGS)[]) {
        const src = EN_STRINGS[key];
        const translated = curated[key];
        if (src && translated) table[src] = translated;
    }
    return Object.assign(table, BULK_TRANSLATIONS[code], SUPPLEMENTAL_TRANSLATIONS[code], DIALOG_TRANSLATIONS[code]);
}

describe('shopping i18n table', () => {
    it.each(NON_ENGLISH)('does not redefine a generic source (%s)', lang => {
        const generic = genericTable(lang);
        const redefined = Object.keys(SHOPPING_TRANSLATIONS[lang] ?? {}).filter(key => key in generic);
        expect(redefined).toEqual([]);
    });

    it.each(NON_ENGLISH)('leaves Done as the generic confirm word (%s)', lang => {
        const generic = genericTable(lang);
        expect(generic.Done).toBeTruthy();
        expect(getAutoTranslations(lang).Done).toBe(generic.Done);
    });

    it.each(NON_ENGLISH)('translates the Finished tab (%s)', lang => {
        expect(getAutoTranslations(lang).Finished).toBeTruthy();
    });
});

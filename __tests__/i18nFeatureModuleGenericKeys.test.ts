/**
 * __tests__/i18nFeatureModuleGenericKeys.test.ts
 *
 * autoStrings.ts builds ONE flat English-source → translation table per
 * language: the generic layers (curated, bulk, supplemental, dialog), then
 * every feature module, where the later module wins. There is no context key,
 * so a feature module that re-translates a generic source renames it across
 * the whole app. When the shopping table had its own "Done" (the finished-lists
 * tab), every Done button, the keyboard Done bar included, read "Terminées" in
 * French and "مكتملة" in Arabic. So a feature module may only add its own
 * sources, and no two feature modules may define the same source. Better
 * wording for a generic source, or a source two features share, goes into the
 * generic table.
 *
 * The feature modules are read from autoStrings.ts's own imports, so a new
 * module is covered without editing this test.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { BULK_TRANSLATIONS } from '../constants/i18n/bulkStrings';
import { DIALOG_TRANSLATIONS } from '../constants/i18n/dialogStrings';
import { SUPPORTED_LANGUAGE_CODES, type LanguageCode } from '../constants/i18n/languages';
import { EN_STRINGS, STRINGS } from '../constants/i18n/strings';
import { SUPPLEMENTAL_TRANSLATIONS } from '../constants/i18n/supplementalStrings';

type Table = Partial<Record<LanguageCode, Record<string, string>>>;
type FeatureModule = { file: string; table: Table; ui: readonly string[] };

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const GENERIC_FILES = new Set(['bulkStrings', 'supplementalStrings', 'dialogStrings']);

const I18N_DIR = join(__dirname, '../constants/i18n');
const FEATURE_MODULES: FeatureModule[] = [
    ...readFileSync(join(I18N_DIR, 'autoStrings.ts'), 'utf8').matchAll(/import \{ (\w+)_TRANSLATIONS \} from '\.\/(\w+)'/g),
]
    .filter(([, , file]) => !GENERIC_FILES.has(file))
    .map(([, prefix, file]) => {
        const exports = jest.requireActual<Record<string, unknown>>(join(I18N_DIR, file));
        // A module may also export the list of sources its screens render.
        return { file, table: exports[`${prefix}_TRANSLATIONS`] as Table, ui: (exports[`${prefix}_UI_STRINGS`] as readonly string[]) ?? [] };
    });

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

/** Every English source a module declares, in any language, plus its UI list. */
function sourcesOf({ table, ui }: FeatureModule): Set<string> {
    const sources = new Set<string>(ui);
    for (const lang of NON_ENGLISH) for (const key of Object.keys(table[lang] ?? {})) sources.add(key);
    return sources;
}

describe('i18n feature modules', () => {
    it('are all found in autoStrings.ts', () => {
        const files = FEATURE_MODULES.map(m => m.file);
        expect(files).toEqual(expect.arrayContaining([
            'shoppingStrings', 'feedbackStrings', 'retentionStrings', 'gapfillStrings',
            'onboardingSpendStrings', 'scanAccessStrings', 'reminderStrings', 'homeActivationStrings', 'openBankingHideStrings', 'onboardingBankInviteStrings',
        ]));
        for (const { file, table } of FEATURE_MODULES) expect({ file, isTable: typeof table === 'object' }).toEqual({ file, isTable: true });
    });

    it.each(NON_ENGLISH)('do not redefine a generic source (%s)', lang => {
        const generic = genericTable(lang);
        const redefined = FEATURE_MODULES.flatMap(({ file, table }) =>
            Object.keys(table[lang] ?? {})
                .filter(key => key in generic)
                .map(key => `${file}: ${key}`),
        );
        expect(redefined).toEqual([]);
    });

    // Two features can disagree the same way: "{amount} left" rendered the
    // shopping wording on the family screens, and "See all" the giveaway
    // wording on split bills. A source two features share goes into the
    // generic table instead. Counted across languages, so a source one module
    // translates in French and another in Arabic still has two owners.
    it('each own their sources, shared by no other module', () => {
        const owners = new Map<string, string[]>();
        for (const mod of FEATURE_MODULES) {
            for (const src of sourcesOf(mod)) owners.set(src, [...(owners.get(src) ?? []), mod.file]);
        }
        const shared = [...owners].filter(([, files]) => files.length > 1).map(([src, files]) => `${src}: ${files.join(', ')}`);
        expect(shared).toEqual([]);
    });

    it('list each English source once in a UI list', () => {
        const repeated = FEATURE_MODULES.flatMap(({ file, ui }) =>
            ui.filter((src, i) => ui.indexOf(src) !== i).map(src => `${file}: ${src}`),
        );
        expect(repeated).toEqual([]);
    });

    it.each(NON_ENGLISH)('render every translation as its module wrote it (%s)', lang => {
        const rendered = getAutoTranslations(lang);
        const overridden = FEATURE_MODULES.flatMap(({ file, table }) =>
            Object.entries(table[lang] ?? {})
                .filter(([src, value]) => rendered[src] !== value)
                .map(([src]) => `${file}: ${src}`),
        );
        expect(overridden).toEqual([]);
    });

    it.each(NON_ENGLISH)('render the generic translation for every generic source (%s)', lang => {
        const generic = genericTable(lang);
        const rendered = getAutoTranslations(lang);
        const changed = Object.keys(generic).filter(key => rendered[key] !== generic[key]);
        expect(changed).toEqual([]);
    });

    it.each(NON_ENGLISH)('leave Done as the generic confirm word (%s)', lang => {
        const generic = genericTable(lang);
        expect(generic.Done).toBeTruthy();
        expect(getAutoTranslations(lang).Done).toBe(generic.Done);
    });

    it.each(NON_ENGLISH)('translate the shopping Finished tab (%s)', lang => {
        expect(getAutoTranslations(lang).Finished).toBeTruthy();
    });

    it.each(NON_ENGLISH)('show stretch mode as spreading money, not a stretch goal (%s)', lang => {
        const STRETCH_GOAL = /ambitieux|ambiciosa|ambizioso|Streckziel|Stretchdoel|İddialı|طموح/;
        expect(getAutoTranslations(lang)['Stretch / day']).not.toMatch(STRETCH_GOAL);
    });
});

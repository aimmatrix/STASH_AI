/**
 * __tests__/i18nModuleCollisions.test.ts
 *
 * The UK activation build (BUILD_SPEC §5.8) keeps each work item's copy in its
 * own i18n module, and autoStrings.ts merges them with Object.assign, where the
 * later module silently wins. So an English source must live in exactly one of
 * the five modules: a second copy would override the first owner's
 * translation without any error. This also checks every module is registered,
 * so each translation is what the app actually renders.
 */
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { HOME_ACTIVATION_TRANSLATIONS, HOME_ACTIVATION_UI_STRINGS } from '../constants/i18n/homeActivationStrings';
import { SUPPORTED_LANGUAGE_CODES, type LanguageCode } from '../constants/i18n/languages';
import { ONBOARDING_SPEND_TRANSLATIONS, ONBOARDING_SPEND_UI_STRINGS } from '../constants/i18n/onboardingSpendStrings';
import { OPEN_BANKING_HIDE_TRANSLATIONS, OPEN_BANKING_HIDE_UI_STRINGS } from '../constants/i18n/openBankingHideStrings';
import { REMINDER_TRANSLATIONS, REMINDER_UI_STRINGS } from '../constants/i18n/reminderStrings';
import { SCAN_ACCESS_TRANSLATIONS, SCAN_ACCESS_UI_STRINGS } from '../constants/i18n/scanAccessStrings';

type Module = {
    ui: readonly string[];
    translations: Partial<Record<LanguageCode, Record<string, string>>>;
};

const MODULES: Record<string, Module> = {
    onboardingSpendStrings: { ui: ONBOARDING_SPEND_UI_STRINGS, translations: ONBOARDING_SPEND_TRANSLATIONS },
    scanAccessStrings: { ui: SCAN_ACCESS_UI_STRINGS, translations: SCAN_ACCESS_TRANSLATIONS },
    reminderStrings: { ui: REMINDER_UI_STRINGS, translations: REMINDER_TRANSLATIONS },
    homeActivationStrings: { ui: HOME_ACTIVATION_UI_STRINGS, translations: HOME_ACTIVATION_TRANSLATIONS },
    openBankingHideStrings: { ui: OPEN_BANKING_HIDE_UI_STRINGS, translations: OPEN_BANKING_HIDE_TRANSLATIONS },
};

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');

/** Every English key a module declares: its UI list plus any translation key. */
function keysOf(mod: Module): Set<string> {
    const keys = new Set<string>(mod.ui);
    for (const lang of NON_ENGLISH) for (const key of Object.keys(mod.translations[lang] ?? {})) keys.add(key);
    return keys;
}

describe('UK activation i18n modules', () => {
    it('declare each English source in exactly one module', () => {
        const owners = new Map<string, string[]>();
        for (const [name, mod] of Object.entries(MODULES)) {
            for (const key of keysOf(mod)) owners.set(key, [...(owners.get(key) ?? []), name]);
        }
        const shared = [...owners].filter(([, names]) => names.length > 1).map(([key, names]) => ({ key, names }));
        expect(shared).toEqual([]);
    });

    it('list each English source once within a module', () => {
        for (const [name, mod] of Object.entries(MODULES)) {
            const repeated = mod.ui.filter((key, i) => mod.ui.indexOf(key) !== i);
            expect({ name, repeated }).toEqual({ name, repeated: [] });
        }
    });

    it.each(NON_ENGLISH)('are registered in autoStrings and not overridden (%s)', lang => {
        const table = getAutoTranslations(lang);
        const wrong: { module: string; key: string; rendered: string | undefined }[] = [];
        for (const [name, mod] of Object.entries(MODULES)) {
            for (const [key, value] of Object.entries(mod.translations[lang] ?? {})) {
                if (table[key] !== value) wrong.push({ module: name, key, rendered: table[key] });
            }
        }
        expect(wrong).toEqual([]);
    });
});

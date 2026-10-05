/**
 * Every string in constants/i18n/subscriptionPopupStrings.ts (the redesigned
 * subscription-detected flow, 2026-09-30) is translated in all 7 non-English languages, keeps its
 * {placeholders}, and the module only adds sources the generic layers don't own.
 */
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { SUBSCRIPTION_POPUP_TRANSLATIONS, SUBSCRIPTION_POPUP_UI_STRINGS } from '../constants/i18n/subscriptionPopupStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

describe.each(NON_ENGLISH)('subscription popup copy is translated in %s', lang => {
    const dict = SUBSCRIPTION_POPUP_TRANSLATIONS[lang] ?? {};

    it.each(SUBSCRIPTION_POPUP_UI_STRINGS)('%s', source => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
    });

    it('has no keys outside SUBSCRIPTION_POPUP_UI_STRINGS', () => {
        const known = new Set<string>(SUBSCRIPTION_POPUP_UI_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });
});

describe('subscription popup strings module', () => {
    it('declares each source string once', () => {
        expect(new Set(SUBSCRIPTION_POPUP_UI_STRINGS).size).toBe(SUBSCRIPTION_POPUP_UI_STRINGS.length);
    });

    it('never redeclares a word the generic layers own', () => {
        for (const generic of ['Review', 'Weekly', 'Monthly', 'Yearly', 'Free', 'Trial ends', 'Next payment', 'Not now']) {
            expect(SUBSCRIPTION_POPUP_UI_STRINGS).not.toContain(generic);
        }
    });
});

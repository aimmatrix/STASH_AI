/**
 * __tests__/solonCharacterI18n.test.ts
 *
 * Every "Solon characters" UI string in lib/solonCharacter.ts (character
 * names, taglines, sample lines, picker/chip/row/share copy) must have a
 * translation in every supported non-English language. Source-keyed i18n
 * fails silently — the English key just renders — so this is what catches
 * the Solon-character copy shipping untranslated.
 */

import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { SOLON_CHARACTER_UI_STRINGS } from '../lib/solonCharacter';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');

// "Solon" is the brand/character name — every other locale in this codebase
// keeps it unchanged (Latin-script languages never transliterate it; see
// e.g. "Meet Solon" / "Solon speaks your language" elsewhere in
// supplementalStrings.ts). Arabic is the one locale that renders it
// phonetically ("سولون"), so it does NOT need this exception.
// "Recap" is likewise a character NAME (and his spoken self-name), so the
// Latin-script locales keep it; Arabic renders it phonetically ("ريكاب").
const ALLOWED_SAME_AS_SOURCE: Record<string, readonly string[]> = {
    Solon: ['de', 'fr', 'es', 'it', 'nl', 'tr'],
    Recap: ['de', 'fr', 'es', 'it', 'nl', 'tr'],
};

describe.each(NON_ENGLISH)('Solon character copy is translated in %s', (lang) => {
    const dict = AUTO_TRANSLATIONS[lang] ?? {};
    it.each(SOLON_CHARACTER_UI_STRINGS)('%s', (source) => {
        const t = dict[source];
        expect(typeof t).toBe('string');
        expect(t.trim().length).toBeGreaterThan(0);
        if (!ALLOWED_SAME_AS_SOURCE[source]?.includes(lang)) {
            expect(t).not.toBe(source);
        }
    });
});

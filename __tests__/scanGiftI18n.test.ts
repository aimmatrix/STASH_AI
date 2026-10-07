/**
 * __tests__/scanGiftI18n.test.ts
 *
 * Copy for the one-time "1 free scan" gift popup must be translated in every
 * supported non-English language. Source-keyed i18n fails silently (the English
 * key renders), so this guards:
 *   - every source string has a non-empty, different translation in all 7;
 *   - the brand name Stash survives untranslated;
 *   - the module holds no stray keys the popup never renders;
 *   - each source string is really what the popup renders, and the two generic
 *     strings it reuses ("Maybe later", "Close") are translated elsewhere.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SCAN_GIFT_TRANSLATIONS, SCAN_GIFT_UI_STRINGS } from '../constants/i18n/scanGiftStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const popup = readFileSync(join(__dirname, '..', 'components/ScanGiftPopup.tsx'), 'utf8');

describe.each(NON_ENGLISH)('scan gift copy is translated in %s', lang => {
    const dict = SCAN_GIFT_TRANSLATIONS[lang] ?? {};

    it.each(SCAN_GIFT_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        if (/\bStash\b/.test(src)) expect(translated).toContain('Stash');
        // Reaches the app through the merged table, not just this module.
        expect(getAutoTranslations(lang)?.[src]).toBe(translated);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(SCAN_GIFT_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });

    it.each(['Maybe later', 'Close'])('the reused generic "%s" is translated', src => {
        expect(((getAutoTranslations(lang)?.[src]) ?? '').trim().length).toBeGreaterThan(0);
    });
});

describe('source strings match what the popup renders', () => {
    it('every source string is rendered by the popup', () => {
        for (const src of SCAN_GIFT_UI_STRINGS) {
            // JSX text keeps apostrophes as typed; strings in the popup are plain JSX children.
            expect({ src, used: popup.includes(src) }).toEqual({ src, used: true });
        }
    });

    it('does not redeclare the generic strings', () => {
        expect(SCAN_GIFT_UI_STRINGS as readonly string[]).not.toContain('Maybe later');
        expect(SCAN_GIFT_UI_STRINGS as readonly string[]).not.toContain('Close');
    });
});

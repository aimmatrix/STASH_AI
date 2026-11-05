/**
 * Every catch-up string (constants/i18n/catchUpStrings.ts) is translated in every
 * non-English language, with {placeholders} kept verbatim, and reaches the
 * merged table. Source-keyed i18n fails silently (English renders), so this is the guard.
 */
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { CATCH_UP_TRANSLATIONS, CATCH_UP_UI_STRINGS } from '../constants/i18n/catchUpStrings';

const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');

describe('catch-up strings', () => {
    it.each(NON_ENGLISH)('translates every string in %s with placeholders intact', (code) => {
        const table = CATCH_UP_TRANSLATIONS[code];
        expect(table).toBeDefined();
        for (const source of CATCH_UP_UI_STRINGS) {
            const value = table?.[source];
            expect(value && value.trim().length > 0).toBe(true);
            expect((value ?? '').match(PLACEHOLDER)?.sort() ?? []).toEqual(source.match(PLACEHOLDER)?.sort() ?? []);
        }
    });

    it.each(NON_ENGLISH)('reaches the merged %s table', (code) => {
        const merged = (AUTO_TRANSLATIONS as Record<string, Record<string, string>>)[code];
        for (const source of CATCH_UP_UI_STRINGS) expect(merged?.[source]).toBe(CATCH_UP_TRANSLATIONS[code]?.[source]);
    });
});

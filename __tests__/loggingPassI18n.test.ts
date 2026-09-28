/**
 * Every string in constants/i18n/loggingPassStrings.ts (the launch logging
 * pass, 2026-09-28) is translated in all 7 non-English languages, keeps its
 * {placeholders}, and the module only adds sources the generic layers don't own.
 */
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { LOGGING_PASS_TRANSLATIONS, LOGGING_PASS_UI_STRINGS } from '../constants/i18n/loggingPassStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

describe.each(NON_ENGLISH)('logging pass copy is translated in %s', lang => {
    const dict = LOGGING_PASS_TRANSLATIONS[lang] ?? {};

    it.each(LOGGING_PASS_UI_STRINGS)('%s', source => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
    });

    it('the composer half-sentence keeps its trailing space, so typing continues the sentence', () => {
        expect(dict['Can I afford ']).toMatch(/ $/);
    });

    it('has no keys outside LOGGING_PASS_UI_STRINGS', () => {
        const known = new Set<string>(LOGGING_PASS_UI_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });
});

describe('logging pass strings module', () => {
    it('declares each source string once', () => {
        expect(new Set(LOGGING_PASS_UI_STRINGS).size).toBe(LOGGING_PASS_UI_STRINGS.length);
    });

    it('never redeclares a word the generic layers own', () => {
        for (const generic of ['When', 'Today', 'Yesterday', 'Undo', 'Expense', 'Add money', 'Log expense']) {
            expect(LOGGING_PASS_UI_STRINGS).not.toContain(generic);
        }
    });
});

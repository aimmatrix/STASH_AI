/**
 * __tests__/languageDirective.test.ts
 *
 * The app speaks to the user informally in every UI language (tu, du, tú…;
 * __tests__/i18nInformalRegister.test.ts). The AI reply sits under that copy,
 * so the language directive asks for the same "you". Arabic has no formal
 * pronoun to avoid, and English gets no directive at all.
 */
import { languageDirective } from '../supabase/functions/_shared/language';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const INFORMAL = /Address the user as /;

describe('languageDirective', () => {
    it('is empty for English and for no language', () => {
        expect(languageDirective('en')).toBe('');
        expect(languageDirective('en-GB')).toBe('');
        expect(languageDirective(null)).toBe('');
    });

    it.each(SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en' && c !== 'ar'))('asks for the informal you in %s', code => {
        expect(languageDirective(code)).toMatch(INFORMAL);
    });

    it('names the pronoun, and the formal one to avoid', () => {
        expect(languageDirective('fr')).toContain('Address the user as "tu", not "vous"');
        expect(languageDirective('de-AT')).toContain('"du", not "Sie"');
        expect(languageDirective('TR')).toContain('"sen", not "siz"');
    });

    it('keeps a letter the user sends to someone else in its own register', () => {
        expect(languageDirective('fr')).toContain('a letter or message the user will send to someone else keeps the register its reader expects');
    });

    it('says nothing about formality where "informal" is not a pronoun choice', () => {
        for (const code of ['ar', 'ja', 'ko', 'pt', 'xx']) expect(languageDirective(code)).not.toMatch(INFORMAL);
    });

    it('still names the language and the terms to keep', () => {
        const fr = languageDirective('fr', ['URSSAF']);
        expect(fr).toContain('Respond ONLY in French');
        expect(fr).toContain('currency symbols, monetary amounts, product names, URSSAF');
    });
});

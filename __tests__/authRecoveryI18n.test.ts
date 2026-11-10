/**
 * The 2.3.6 logged-out auth copy is translated in every app language, keeps its
 * {tokens}, and every source is still rendered by the screens it was written for.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { AUTH_RECOVERY_TRANSLATIONS, AUTH_RECOVERY_UI_STRINGS } from '../constants/i18n/authRecoveryStrings';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const tokens = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe('auth recovery strings', () => {
    it('cover the seven non-English languages', () => {
        expect(NON_ENGLISH).toHaveLength(7);
    });

    it.each(NON_ENGLISH)('translate every source, keeping its tokens (%s)', (lang) => {
        const table = AUTH_RECOVERY_TRANSLATIONS[lang] ?? {};
        const rendered = getAutoTranslations(lang);
        for (const src of AUTH_RECOVERY_UI_STRINGS) {
            expect({ src, has: typeof table[src] === 'string' && table[src].length > 0 }).toEqual({ src, has: true });
            expect({ src, tokens: tokens(table[src]) }).toEqual({ src, tokens: tokens(src) });
            expect(rendered[src]).toBe(table[src]);
        }
        expect(Object.keys(table).sort()).toEqual([...AUTH_RECOVERY_UI_STRINGS].sort());
    });

    it('are all still used by the auth screens or the sign-in error mapper', () => {
        const root = join(__dirname, '..');
        const code = [
            'app/(auth)/login.tsx',
            'app/(auth)/forgot-password.tsx',
            'app/(auth)/reset-password.tsx',
            'app/(auth)/confirm-email.tsx',
            'lib/authValidation.ts',
        ].map((f) => readFileSync(join(root, f), 'utf8')).join('\n');
        const unused = AUTH_RECOVERY_UI_STRINGS.filter((src) => !code.includes(src));
        expect(unused).toEqual([]);
    });
});

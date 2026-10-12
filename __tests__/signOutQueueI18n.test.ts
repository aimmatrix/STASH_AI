/**
 * The sign-out "not synced yet" dialog must be translated in every supported
 * non-English language. Source-keyed i18n fails silently (the English key
 * renders), so this guards: each source has a different, non-empty translation
 * that keeps its {count} slot; the module holds no stray keys; every source is
 * really what lib/safeSignOut.ts renders.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SIGN_OUT_QUEUE_TRANSLATIONS, SIGN_OUT_QUEUE_UI_STRINGS } from '../constants/i18n/signOutQueueStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const source = readFileSync(join(__dirname, '..', 'lib/safeSignOut.ts'), 'utf8');

describe.each(NON_ENGLISH)('sign-out dialog copy is translated in %s', lang => {
    const dict = SIGN_OUT_QUEUE_TRANSLATIONS[lang] ?? {};

    it.each(SIGN_OUT_QUEUE_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect(translated.includes('{count}')).toBe(src.includes('{count}'));
        expect(getAutoTranslations(lang)?.[src]).toBe(translated);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(SIGN_OUT_QUEUE_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });
});

describe('source strings match what the dialog renders', () => {
    it('every source string appears in lib/safeSignOut.ts', () => {
        for (const src of SIGN_OUT_QUEUE_UI_STRINGS) {
            expect({ src, used: source.includes(src) }).toEqual({ src, used: true });
        }
    });
});

/**
 * Copy for the once-per-release "a new version is ready" prompt must be translated in every
 * supported non-English language. Source-keyed i18n fails silently (the English key renders),
 * so this guards: every source string has a different, non-empty translation in all 7; the
 * brand name Stash survives; the module holds no stray keys; every source string is really
 * what the prompt renders; and the generic strings it reuses are translated elsewhere.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SOFT_UPDATE_TRANSLATIONS, SOFT_UPDATE_UI_STRINGS } from '../constants/i18n/softUpdateStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const prompt = readFileSync(join(__dirname, '..', 'components/SoftUpdatePrompt.tsx'), 'utf8');

describe.each(NON_ENGLISH)('soft update copy is translated in %s', lang => {
    const dict = SOFT_UPDATE_TRANSLATIONS[lang] ?? {};

    it.each(SOFT_UPDATE_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        if (/\bStash\b/.test(src)) expect(translated).toContain('Stash');
        expect(getAutoTranslations(lang)?.[src]).toBe(translated);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(SOFT_UPDATE_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });

    it.each(['Update now', 'Not now'])('the reused generic "%s" is translated', src => {
        expect(((getAutoTranslations(lang)?.[src]) ?? '').trim().length).toBeGreaterThan(0);
    });
});

describe('source strings match what the prompt renders', () => {
    it('every source string is rendered by the prompt', () => {
        for (const src of SOFT_UPDATE_UI_STRINGS) {
            expect({ src, used: prompt.includes(src) }).toEqual({ src, used: true });
        }
    });

    it('does not redeclare the generic strings, and uses no template-literal labels', () => {
        expect(SOFT_UPDATE_UI_STRINGS as readonly string[]).not.toContain('Update now');
        expect(SOFT_UPDATE_UI_STRINGS as readonly string[]).not.toContain('Not now');
        expect(prompt).not.toMatch(/accessibilityLabel=\{`/);
        expect(prompt).not.toMatch(/<Text[^>]*>\s*\{`/);
    });
});

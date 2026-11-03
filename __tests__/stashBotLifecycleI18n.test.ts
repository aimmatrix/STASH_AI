/**
 * Stash Bot's spare battery, dying and switched-off copy (constants/i18n/stashBotLifecycleStrings.ts)
 * resolves in every language through the merged table, keeps its tokens, and never translates the
 * names "Stash Bot" / "Stash Bucks".
 */
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { STASH_BOT_LIFECYCLE_TRANSLATIONS, STASH_BOT_LIFECYCLE_UI_STRINGS } from '../constants/i18n/stashBotLifecycleStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');

it.each(NON_ENGLISH)('every lifecycle source resolves in %s', (code) => {
    const merged = getAutoTranslations(code);
    for (const src of STASH_BOT_LIFECYCLE_UI_STRINGS) {
        const translated = STASH_BOT_LIFECYCLE_TRANSLATIONS[code]?.[src];
        expect({ src, translated }).toEqual({ src, translated: expect.any(String) });
        expect(merged[src]).toBe(translated);
        for (const token of src.match(/\{\w+\}/g) ?? []) expect(translated).toContain(token);
        for (const name of ['Stash Bot', 'Stash Bucks']) if (src.includes(name)) expect(translated).toContain(name);
    }
});

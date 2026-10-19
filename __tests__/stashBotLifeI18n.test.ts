/**
 * Stash Bot's life speaks every language the app does: each line he can say (LIFE_LINES) and
 * each word of his learning settings is translated, with nothing dropped or left in English.
 */
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { STASH_BOT_LIFE_TRANSLATIONS, STASH_BOT_LIFE_UI_STRINGS } from '../constants/i18n/stashBotLifeStrings';
import { LIFE_LINES } from '../lib/stashBot/life';
import { trickLevel } from '../components/stashBot/LifeSettings';

jest.mock('../components/Pressable', () => ({ Pressable: () => null }));
jest.mock('../components/Text', () => ({ Text: () => null }));

const LANGS = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const;

describe('Stash Bot life i18n', () => {
    it('lists every line he can say and every settings word', () => {
        const mine = new Set<string>(STASH_BOT_LIFE_UI_STRINGS);
        Object.values(LIFE_LINES).flat().forEach((line) => expect({ line, listed: mine.has(line) }).toEqual({ line, listed: true }));
        [0, 0.3, 0.6, 0.9].map(trickLevel).forEach((w) => expect(mine.has(w)).toBe(true));
    });

    it.each(LANGS)('%s translates every source', (lang) => {
        const table = getAutoTranslations(lang);
        expect(Object.keys(STASH_BOT_LIFE_TRANSLATIONS[lang] ?? {}).sort()).toEqual([...STASH_BOT_LIFE_UI_STRINGS].sort());
        for (const key of STASH_BOT_LIFE_UI_STRINGS) {
            expect({ key, ok: typeof table[key] === 'string' && table[key].trim() !== '' && table[key] !== key }).toEqual({ key, ok: true });
            if (key.includes('Stash Bot')) expect(table[key]).toContain('Stash Bot'); // his name is never translated
        }
    });

    it('writes Arabic in Arabic script', () => {
        expect(getAutoTranslations('ar')['Right. Where was I?']).toMatch(/[؀-ۿ]/);
    });
});

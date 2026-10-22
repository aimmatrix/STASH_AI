import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { STASH_BOT_WIDGET_LINE_TRANSLATIONS, STASH_BOT_WIDGET_LINE_UI_STRINGS } from '../constants/i18n/stashBotWidgetLineStrings';
import { allWidgetLineSources } from '../lib/widgetBotLine';

// Every line the Stash Bot widget can build (lib/widgetBotLine.ts), in every language. A typo'd key, a
// dropped language or a lost placeholder would otherwise ship silently as English.
const LANGS = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const;
const placeholders = (s: string) => (s.match(/\{[a-z]+\}/g) ?? []).sort();

describe('Stash Bot widget line i18n', () => {
    it('the module lists exactly the sources the code can show', () => {
        expect([...STASH_BOT_WIDGET_LINE_UI_STRINGS].sort()).toEqual(allWidgetLineSources().sort());
    });

    it.each(LANGS)('%s translates every source and keeps its placeholders', (lang) => {
        const table = getAutoTranslations(lang);
        expect(Object.keys(STASH_BOT_WIDGET_LINE_TRANSLATIONS[lang] ?? {}).sort()).toEqual([...STASH_BOT_WIDGET_LINE_UI_STRINGS].sort());
        for (const key of allWidgetLineSources()) {
            expect({ key, ok: typeof table[key] === 'string' && table[key].trim() !== '' && table[key] !== key }).toEqual({ key, ok: true });
            expect({ key, p: placeholders(table[key]) }).toEqual({ key, p: placeholders(key) });
        }
    });
});

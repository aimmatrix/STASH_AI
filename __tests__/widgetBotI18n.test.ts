/**
 * __tests__/widgetBotI18n.test.ts
 *
 * Every Stash Bot widget line and sub-line (lib/widgetBotMood.ts) is translated
 * in all 7 non-English languages with {placeholders} kept, is registered in the
 * merged table, still fits the widget, and the sources are plain literals (a
 * template literal would never match a source key). Source-keyed i18n fails
 * silently (English renders), so this is the guard.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { WIDGET_BOT_TRANSLATIONS } from '../constants/i18n/widgetBotStrings';
import { BOT_SUB_DAYS_LEFT, BOT_SUB_DAYS_TO_PAYDAY, BOT_SUB_LAST_DAY, BOT_SUB_PAYDAY_TOMORROW, BOT_SUB_STREAK, WIDGET_BOT_UI_STRINGS } from '../lib/widgetBotMood';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const SUBS = new Set([BOT_SUB_DAYS_LEFT, BOT_SUB_LAST_DAY, BOT_SUB_DAYS_TO_PAYDAY, BOT_SUB_PAYDAY_TOMORROW, BOT_SUB_STREAK]);
/** Widest a filled placeholder gets: a two-digit day or streak count. */
const fill = (s: string) => s.replace(PLACEHOLDER, '99');
const limit = (source: string) => (SUBS.has(source) ? 40 : 60);

describe.each(NON_ENGLISH)('Stash Bot widget copy is translated in %s', lang => {
    const dict = WIDGET_BOT_TRANSLATIONS[lang] ?? {};

    it.each(WIDGET_BOT_UI_STRINGS)('%s', source => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
        expect(AUTO_TRANSLATIONS[lang]?.[source]).toBe(translated);
        expect(fill(translated).length).toBeLessThanOrEqual(limit(source));
    });

    it('has no keys outside WIDGET_BOT_UI_STRINGS', () => {
        const known = new Set<string>(WIDGET_BOT_UI_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });
});

describe('Stash Bot widget strings', () => {
    it('declares each source once', () => {
        expect(new Set(WIDGET_BOT_UI_STRINGS).size).toBe(WIDGET_BOT_UI_STRINGS.length);
    });

    it('English fits the widget: line ≤ 60, sub ≤ 40', () => {
        expect(WIDGET_BOT_UI_STRINGS.filter(s => fill(s).length > limit(s))).toEqual([]);
    });

    it('Arabic lines carry no hard-coded direction marks (the widget sets direction)', () => {
        const ar = WIDGET_BOT_TRANSLATIONS.ar ?? {};
        expect(Object.values(ar).filter(v => /[‎‏⁦-⁩]/.test(v))).toEqual([]);
    });

    it('no template literal builds a line or sub-line in the bot modules', () => {
        for (const file of ['lib/widgetBotMood.ts', 'lib/widgetBot.ts']) {
            const src = readFileSync(join(__dirname, '..', file), 'utf8');
            expect(src).not.toMatch(/`[^`]*\$\{/);
        }
    });
});

import { SUPPLEMENTAL_TRANSLATIONS } from '../constants/i18n/supplementalStrings';

// Source-keyed strings rendered by components/HomeWidgetNudge.tsx. A typo'd
// key or a dropped language would otherwise ship silently as English.
const KEYS = [
    "Put today's number on your Home Screen",
    'Add the Stash widget and see it without opening the app.',
    "Add the Stash widget and see today's number without opening the app.",
    'Add a Home Screen widget',
    'Touch and hold an empty spot on your Home Screen until the apps wiggle.',
    'Tap the + (or Edit → Add Widget), then search for Stash.',
    "Choose what it shows: today's safe to spend, your score, your streak or the next bill.",
    'It works on your Lock Screen too.',
    'Dismiss widget tip',
    'Left today',
];
const LANGS = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const;

describe('Home Screen widget nudge i18n', () => {
    it.each(LANGS)('%s translates every nudge string', (lang) => {
        const table = SUPPLEMENTAL_TRANSLATIONS[lang] ?? {};
        for (const key of KEYS) {
            expect(typeof table[key]).toBe('string');
            expect(table[key].trim()).not.toBe('');
            expect(table[key]).not.toBe(key);
        }
    });

    it('keeps the brand name untranslated', () => {
        for (const lang of LANGS) {
            expect(SUPPLEMENTAL_TRANSLATIONS[lang]?.['Tap the + (or Edit → Add Widget), then search for Stash.']).toContain('Stash');
        }
    });
});

/**
 * Every English source the Money Stretch UI prints resolves in all seven other languages:
 * the new ones from constants/i18n/moneyStretchStrings.ts (tokens kept, nothing left English),
 * and the generic ones the sheets reuse from elsewhere (they must keep resolving).
 */
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { MONEY_STRETCH_TRANSLATIONS, MONEY_STRETCH_UI_STRINGS } from '../constants/i18n/moneyStretchStrings';
import { SUPPORTED_LANGUAGE_CODES, type LanguageCode } from '../constants/i18n/languages';

const OTHER = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en') as LanguageCode[];

// Reused as-is (never re-translated here): see the header of moneyStretchStrings.ts.
const REUSED = [
    'When does your next money come in?', '1 week', '2 weeks', 'End of month', 'Pick a date', 'Save date',
    "I'm not sure", 'Not now', 'Close', 'Try again', 'Review bills', 'Kept aside', 'Available', 'Bills',
    'You’re offline. Connect to the internet to save.',
    'Food', 'Entertainment', 'Shopping', 'Got it',
];

describe('Money Stretch strings', () => {
    it('has seven translated languages and no duplicate sources', () => {
        expect(OTHER).toHaveLength(7);
        expect(new Set(MONEY_STRETCH_UI_STRINGS).size).toBe(MONEY_STRETCH_UI_STRINGS.length);
    });

    it.each(OTHER)('%s: every new source is translated, merged, and keeps its tokens', (code) => {
        const merged = getAutoTranslations(code);
        for (const src of MONEY_STRETCH_UI_STRINGS) {
            const translated = MONEY_STRETCH_TRANSLATIONS[code]?.[src];
            expect({ src, ok: typeof translated === 'string' && translated.length > 0 }).toEqual({ src, ok: true });
            expect(merged[src]).toBe(translated);
            for (const token of src.match(/\{\w+\}/g) ?? []) expect({ src, token, has: String(translated).includes(token) }).toEqual({ src, token, has: true });
        }
        // Nothing translated that is not a declared source.
        expect(Object.keys(MONEY_STRETCH_TRANSLATIONS[code] ?? {}).sort()).toEqual([...MONEY_STRETCH_UI_STRINGS].sort());
    });

    it.each(OTHER)('%s: the reused generic sources still resolve', (code) => {
        const merged = getAutoTranslations(code);
        for (const src of REUSED) expect({ src, has: !!merged[src] }).toEqual({ src, has: true });
    });
});

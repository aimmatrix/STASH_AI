import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { PAYWALL_SIMPLE_UI_STRINGS } from '../constants/i18n/paywallSimpleStrings';

// Source-keyed copy on the redesigned Stash Pro paywall (components/ProPaywallModal.tsx).
const KEYS = [
    'Know how many days your money lasts.',
    'Days of money left',
    'of {total} days',
    'Example',
    'One payment. Nothing renews.',
    ...PAYWALL_SIMPLE_UI_STRINGS,
];
// Filled after translation, so every language must keep them verbatim.
const TOKENS = ['{total}', '{days}', '{price}', '{percent}'];
const LANGS = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const;

describe('Paywall redesign i18n', () => {
    it.each(LANGS)('%s translates every paywall string and keeps the {total} token', (lang) => {
        const table = getAutoTranslations(lang) ?? {};
        for (const key of KEYS) {
            expect(typeof table[key]).toBe('string');
            expect(table[key].trim()).not.toBe('');
            expect(table[key]).not.toBe(key);
        }
        for (const key of KEYS) {
            for (const token of TOKENS.filter(t => key.includes(t))) expect(table[key]).toContain(token);
        }
        expect(table['Atlas, your AI money coach, with no daily chat limit']).toContain('Atlas');
    });
});

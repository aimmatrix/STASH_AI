import { getAutoTranslations } from '../constants/i18n/autoStrings';

// Source-keyed copy on the redesigned Stash Pro paywall (components/ProPaywallModal.tsx).
const KEYS = [
    'Know how many days your money lasts.',
    'Every morning: what is safe to spend today, and how many days you have left.',
    'Days of money left',
    'of {total} days',
    'Example',
    'Your bank statement, scored pillar by pillar',
    'Unlimited Atlas: ask anything about your money',
    'Runway history and where the money went',
    'Pay once. Yours for good.',
    'One payment. Nothing renews.',
];
const LANGS = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const;

describe('Paywall redesign i18n', () => {
    it.each(LANGS)('%s translates every paywall string and keeps the {total} token', (lang) => {
        const table = getAutoTranslations(lang) ?? {};
        for (const key of KEYS) {
            expect(typeof table[key]).toBe('string');
            expect(table[key].trim()).not.toBe('');
            expect(table[key]).not.toBe(key);
        }
        expect(table['of {total} days']).toContain('{total}');
        expect(table['Unlimited Atlas: ask anything about your money']).toContain('Atlas');
    });
});

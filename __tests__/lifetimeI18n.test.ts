import { SUPPLEMENTAL_TRANSLATIONS } from '../constants/i18n/supplementalStrings';

// Source-keyed strings added for the one-time Lifetime plan (2026-09-07):
// components/ProPaywallModal.tsx, app/customer-center.tsx and
// components/pro/ProWelcomeModal.tsx. A typo'd key or a dropped language would
// otherwise ship silently as English on the highest-intent screen in the app.
const KEYS = [
    'Lifetime',
    '{price} once',
    'one-time',
    'Pay once',
    'Founding price',
    'Founding price until {date}',
    'Pays for itself in {count} months',
    'Get Lifetime — Pay Once',
    'Stash Pro — Lifetime (one-time purchase)',
    'Payment will be charged to your Apple ID account at confirmation of purchase. This is a one-time purchase, not a subscription: it does not renew and there is nothing to cancel. Restore Purchases brings it to your other devices.',
    'Stash Pro — Lifetime',
    'Yours for good. Nothing renews.',
    'Stash Pro is yours for good. Nothing renews.',
    'Restored',
    'Stash Pro is active on this device.',
    'No purchase found',
    'We could not find a Stash Pro purchase on this Apple ID.',
];

// Already shipped in an earlier block, but the lifetime surfaces are the first
// to render them — assert they resolve rather than assume.
const REUSED_KEYS = ['Restore purchases', 'Close', 'Error', 'Something went wrong'];

const LANGS = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const;

describe('Lifetime plan i18n', () => {
    it.each(LANGS)('%s translates every lifetime string', (lang) => {
        const table = SUPPLEMENTAL_TRANSLATIONS[lang] ?? {};
        for (const key of KEYS) {
            expect(typeof table[key]).toBe('string');
            expect(table[key].trim()).not.toBe('');
            expect(table[key]).not.toBe(key);
        }
        // Reused keys only have to RESOLVE — a few ('Error' in Spanish) are
        // legitimately identical to the English source.
        for (const key of REUSED_KEYS) {
            expect(typeof table[key]).toBe('string');
            expect(table[key].trim()).not.toBe('');
        }
    });

    it('keeps every interpolation placeholder intact', () => {
        const placeholders: Record<string, string> = {
            '{price} once': '{price}',
            'Founding price until {date}': '{date}',
            'Pays for itself in {count} months': '{count}',
        };
        for (const lang of LANGS) {
            const table = SUPPLEMENTAL_TRANSLATIONS[lang] ?? {};
            for (const [key, token] of Object.entries(placeholders)) {
                expect(table[key]).toContain(token);
            }
        }
    });

    it('keeps the brand name untranslated', () => {
        for (const lang of LANGS) {
            expect(SUPPLEMENTAL_TRANSLATIONS[lang]?.['Stash Pro — Lifetime']).toContain('Stash Pro');
        }
    });
});

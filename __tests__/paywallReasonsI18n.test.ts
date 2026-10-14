import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { PAYWALL_REASON_UI_STRINGS } from '../constants/i18n/paywallReasonStrings';
import { PAYWALL_SIMPLE_UI_STRINGS } from '../constants/i18n/paywallSimpleStrings';
import { GENERIC_PAYWALL_BENEFITS, PAYWALL_REASON_SOURCES } from '../lib/paywallReasons';

const LANGS = ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const;
// Alert titles/bodies the paywall raises. Same-as-English is fine for names that
// are identical in a language (es "Error"), so only presence is required.
const ALERTS = [
    'Purchase failed', 'Restored!', 'Your Pro subscription has been restored.', 'No subscription found',
    'No active subscription was found for this account.', 'Error', 'Something went wrong.', 'Not Available Yet',
    'Subscriptions are being set up and will be available soon. Please try again later.',
    'Student verification required', 'Verify your student email to use this discount.',
    'Purchase pending', 'Your purchase is waiting for approval. Pro unlocks once the store confirms it.',
];
// "Check a payment" must never read as the app controlling the bank account.
const BANNED: Record<string, RegExp> = {
    nl: /controleer|gecontroleerd|controle(?!ren)/i,
    it: /controllar|controllat/i,
};

describe('paywall reason strings', () => {
    it('every source the reasons can show is declared by a module', () => {
        const declared = new Set([...PAYWALL_REASON_UI_STRINGS, ...PAYWALL_SIMPLE_UI_STRINGS]);
        for (const s of PAYWALL_REASON_SOURCES) expect(declared.has(s)).toBe(true);
    });

    it.each(LANGS)('%s translates every reason string and keeps {count}', lang => {
        const table = getAutoTranslations(lang) ?? {};
        for (const key of [...PAYWALL_REASON_SOURCES, ...ALERTS]) {
            const t = table[key];
            expect({ key, ok: typeof t === 'string' && t.trim() !== '' }).toEqual({ key, ok: true });
            if (!ALERTS.includes(key)) expect({ key, same: t === key }).toEqual({ key, same: false });
            if (key.includes('{count}')) expect(t).toContain('{count}');
        }
        for (const key of GENERIC_PAYWALL_BENEFITS) expect(table[key]).not.toBe(key);
    });

    it.each(LANGS)('%s keeps product names untranslated', lang => {
        const table = getAutoTranslations(lang) ?? {};
        for (const key of PAYWALL_REASON_SOURCES) {
            for (const name of ['Atlas', 'Solon', 'Pro', 'Stash', 'Halifax', 'Monzo', 'First Direct']) {
                if (key.includes(name)) expect({ key, name, kept: table[key].includes(name) }).toEqual({ key, name, kept: true });
            }
        }
    });

    it.each(['nl', 'it'] as const)('%s never uses the "controlling" verb for checking', lang => {
        const table = getAutoTranslations(lang) ?? {};
        for (const key of [...PAYWALL_REASON_SOURCES, ...ALERTS]) expect(table[key]).not.toMatch(BANNED[lang]);
    });
});

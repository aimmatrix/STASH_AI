/**
 * __tests__/onboardingBankInviteI18n.test.ts
 *
 * The onboarding bank-link copy must be translated in every supported
 * non-English language. Source-keyed i18n fails silently (the English key
 * renders), so this guards:
 *   - every source has a non-empty, different translation in all 7;
 *   - {placeholders} survive verbatim and brand names are never translated;
 *   - the module holds no stray keys;
 *   - every source is really rendered by BankLinkStep (an edited literal would
 *     drop its translation);
 *   - the generic words the step also shows ('Continue', 'Try again',
 *     'Skip for now') already translate through the generic tables.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { fillTokens } from '../lib/i18n/translationStore';
import {
    ONBOARDING_BANK_INVITE_TRANSLATIONS,
    ONBOARDING_BANK_INVITE_UI_STRINGS,
} from '../constants/i18n/onboardingBankInviteStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const step = readFileSync(join(__dirname, '..', 'components/onboarding/BankLinkStep.tsx'), 'utf8');

describe.each(NON_ENGLISH)('bank-link invitation copy is translated in %s', lang => {
    const dict = ONBOARDING_BANK_INVITE_TRANSLATIONS[lang] ?? {};

    it.each(ONBOARDING_BANK_INVITE_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
        for (const brand of ['Stash', 'TrueLayer']) {
            if (src.includes(brand)) expect(translated).toContain(brand);
        }
        const filled = fillTokens(translated, { '{country}': 'France', '{bank}': 'Monzo' });
        expect(filled).not.toMatch(/[{}]/);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(ONBOARDING_BANK_INVITE_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });

    it('is merged into the live table, and the generic words already translate', () => {
        const table = getAutoTranslations(lang);
        for (const src of ONBOARDING_BANK_INVITE_UI_STRINGS) expect(table[src]).toBe(dict[src]);
        for (const generic of ['Continue', 'Try again', 'Skip for now']) {
            expect({ generic, translated: typeof table[generic] }).toEqual({ generic, translated: 'string' });
            expect(ONBOARDING_BANK_INVITE_UI_STRINGS as readonly string[]).not.toContain(generic);
        }
    });
});

describe('source strings match what the step renders', () => {
    it('every source string appears in BankLinkStep verbatim', () => {
        for (const src of ONBOARDING_BANK_INVITE_UI_STRINGS) {
            expect({ src, used: step.includes(src) }).toEqual({ src, used: true });
        }
    });
});

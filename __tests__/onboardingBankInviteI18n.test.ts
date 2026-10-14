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
import { TRUELAYER_INVITE_COUNTRIES } from '../lib/banking/onboardingBankInvite';
import {
    ONBOARDING_BANK_INVITE_TRANSLATIONS,
    ONBOARDING_BANK_INVITE_UI_STRINGS,
} from '../constants/i18n/onboardingBankInviteStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const step = readFileSync(join(__dirname, '..', 'components/onboarding/BankLinkStep.tsx'), 'utf8');
const invite = readFileSync(join(__dirname, '..', 'lib/banking/onboardingBankInvite.ts'), 'utf8');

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
    it('every source string is rendered verbatim by BankLinkStep (country names: by the shared country list)', () => {
        for (const src of ONBOARDING_BANK_INVITE_UI_STRINGS) {
            const used = step.includes(src) || invite.includes(`label: '${src}'`);
            expect({ src, used }).toEqual({ src, used: true });
        }
    });

    it('the agreed lines are the source strings, exactly', () => {
        const agreed = [
            'See your balances and spending without typing them in.',
            "You sign in on your bank's own page through TrueLayer. Stash never sees your password.",
            "This link only reads your accounts. It can't move money.",
            'Access lasts 90 days. Remove it any time in Accounts.',
            "We couldn't confirm Pro for this account yet. You can link later from Accounts.",
            "Transactions haven't come in yet. Stash will try again, or you can sync from Accounts.",
        ];
        for (const line of agreed) {
            expect({ line, inModule: (ONBOARDING_BANK_INVITE_UI_STRINGS as readonly string[]).includes(line) }).toEqual({ line, inModule: true });
            expect({ line, inStep: step.includes(line) }).toEqual({ line, inStep: true });
        }
    });

    it('holds no stale wording', () => {
        const stale = [
            "You sign in on your bank's own page through TrueLayer. Stash never sees your password and can't move money.",
            'Bank linking is part of Pro. You can link later from Accounts.',
            'Your bank is linked. Transactions will follow; you can sync from Accounts.',
        ];
        for (const line of stale) {
            expect({ line, inModule: (ONBOARDING_BANK_INVITE_UI_STRINGS as readonly string[]).includes(line) }).toEqual({ line, inModule: false });
            expect({ line, inStep: step.includes(line) }).toEqual({ line, inStep: false });
            for (const lang of NON_ENGLISH) expect(Object.keys(ONBOARDING_BANK_INVITE_TRANSLATIONS[lang] ?? {})).not.toContain(line);
        }
    });
});

describe.each(NON_ENGLISH)('country names (the Intl.DisplayNames fallback) are translated in %s', lang => {
    it('every country in the list has a full-name translation through the live table', () => {
        const table = getAutoTranslations(lang);
        for (const { code, label } of TRUELAYER_INVITE_COUNTRIES) {
            expect({ code, label, translated: typeof table[label] }).toEqual({ code, label, translated: 'string' });
            expect(table[label].trim().length).toBeGreaterThan(0);
            // Never an abbreviation like "UK" as the label.
            expect(label.length).toBeGreaterThan(3);
        }
    });
});

/**
 * __tests__/openBankingHideI18n.test.ts
 *
 * Copy that replaced "link your bank" wording when Open Banking was hidden
 * (PLAN Decision 3) must be translated in every supported non-English language.
 * Source-keyed i18n fails silently (the English key renders), so this guards:
 *   - every source string has a non-empty, different translation in all 7;
 *   - {placeholders} survive verbatim and the Stash brand is never translated;
 *   - the module holds no stray keys the UI never renders;
 *   - each source string is really what the FAQ, the Cards tile and Your
 *     accounts render (an edited literal would drop its translation);
 *   - the retired "link your bank" wording is gone from those surfaces.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FAQ_SECTIONS } from '../constants/faqContent';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import {
    OPEN_BANKING_HIDE_TRANSLATIONS,
    OPEN_BANKING_HIDE_UI_STRINGS,
} from '../constants/i18n/openBankingHideStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

function source(file: string): string {
    return readFileSync(join(__dirname, '..', file), 'utf8');
}

describe.each(NON_ENGLISH)('open banking hide copy is translated in %s', lang => {
    const dict = OPEN_BANKING_HIDE_TRANSLATIONS[lang] ?? {};

    it.each(OPEN_BANKING_HIDE_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
        if (src.includes('Stash')) expect(translated).toContain('Stash');
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(OPEN_BANKING_HIDE_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });
});

describe('source strings match what the UI renders', () => {
    const faqAnswers = new Set(FAQ_SECTIONS.flatMap(s => s.entries.map(e => e.a)));

    it('the two reworded FAQ answers are rendered verbatim', () => {
        expect(faqAnswers.has(
            'Yes. Scan a bank statement and Stash flags recurring charges. You confirm each one before it is tracked.',
        )).toBe(true);
        expect(faqAnswers.has(
            "We do not sell your personal data. Stash can't move money. You can export or delete everything from Profile.",
        )).toBe(true);
    });

    it('no FAQ answer still offers to link a bank or talks about bank connections', () => {
        for (const answer of faqAnswers) {
            expect(answer).not.toMatch(/link an account|link your bank|bank connections/i);
        }
    });

    it('the empty Cards tile no longer offers to link a bank', () => {
        const card = source('components/CreditCardDashboardCard.tsx');
        expect(card).toContain('Track balances, utilization, and payment dates. Enter the details yourself.');
        expect(card).not.toContain('Link your bank');
    });

    it('Your accounts renders both consent notes from this module', () => {
        const screen = source('app/connected-accounts.tsx');
        expect(screen).toContain('Bank sync has ended. Your past transactions stay in Stash.');
        expect(screen).toContain("'Bank sync ends {date}. Your past transactions stay in Stash.'");
    });

    it('every source string is used by one of the owning surfaces', () => {
        const surfaces = [
            source('constants/faqContent.ts'),
            source('components/CreditCardDashboardCard.tsx'),
            source('app/connected-accounts.tsx'),
        ].join('\n');
        for (const src of OPEN_BANKING_HIDE_UI_STRINGS) {
            // faqContent stores the apostrophe answer in double quotes; match the raw text.
            expect({ src, used: surfaces.includes(src) }).toEqual({ src, used: true });
        }
    });
});

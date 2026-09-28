/**
 * __tests__/onboardingOfferI18n.test.ts
 *
 * Every string in constants/i18n/onboardingOfferStrings.ts (the onboarding Pro
 * offer, its student check and the reminder step's "Pro is on" card) must be
 * translated in every supported non-English language with {placeholders}
 * kept verbatim, and the three screens must leave no English literal that no
 * registered module translates. Source-keyed i18n fails silently (the English
 * key renders), so this is the guard.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { ONBOARDING_OFFER_TRANSLATIONS, ONBOARDING_OFFER_UI_STRINGS } from '../constants/i18n/onboardingOfferStrings';

const ts = require('typescript') as typeof import('typescript');

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const BRANDS = ['Stash', 'Pro'];

/** String and JSX-text literals that read like copy (comments are ignored). */
function userFacingLiterals(file: string): string[] {
    const source = readFileSync(join(__dirname, '..', file), 'utf8');
    const root = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const found = new Set<string>();
    const visit = (node: import('typescript').Node) => {
        let value: string | null = null;
        if (ts.isStringLiteralLike(node)) value = node.text;
        else if (ts.isJsxText(node)) value = node.getText(root).replace(/\s+/g, ' ').trim();
        if (value !== null && /^(?:[A-Z]|\{)/.test(value) && value.includes(' ')) found.add(value);
        ts.forEachChild(node, visit);
    };
    visit(root);
    return [...found];
}

describe.each(NON_ENGLISH)('onboarding offer copy is translated in %s', lang => {
    const dict = ONBOARDING_OFFER_TRANSLATIONS[lang] ?? {};

    it.each(ONBOARDING_OFFER_UI_STRINGS)('%s', source => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
        for (const brand of BRANDS) {
            const word = new RegExp(`\\b${brand}\\b`);
            if (word.test(source)) expect(translated).toMatch(word);
        }
        // Registered: the merged table serves this module's translation.
        expect(AUTO_TRANSLATIONS[lang]?.[source]).toBe(translated);
    });

    it('has no keys outside ONBOARDING_OFFER_UI_STRINGS', () => {
        const known = new Set<string>(ONBOARDING_OFFER_UI_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });
});

describe('onboarding offer strings module', () => {
    it('declares each source string once', () => {
        expect(new Set(ONBOARDING_OFFER_UI_STRINGS).size).toBe(ONBOARDING_OFFER_UI_STRINGS.length);
    });

    it.each([
        'components/onboarding/OfferStep.tsx',
        'components/onboarding/StudentCheckSheet.tsx',
        'components/onboarding/ReminderStep.tsx',
    ])('leaves no untranslatable copy in %s', file => {
        const registered = AUTO_TRANSLATIONS.de ?? {};
        const missing = userFacingLiterals(file).filter(literal => registered[literal] === undefined);
        expect(missing).toEqual([]);
    });
});

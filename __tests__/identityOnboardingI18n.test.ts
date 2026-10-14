/**
 * The onboarding-identity copy must be translated in every supported
 * non-English language. Source-keyed i18n fails silently (the English key
 * renders), so: every string has a non-empty, different translation in all 7,
 * the module has no stray keys or duplicates, it is registered, and the owning
 * files really render each string.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import {
    ONBOARDING_IDENTITY_STRINGS,
    ONBOARDING_IDENTITY_TRANSLATIONS,
} from '../constants/i18n/onboardingIdentityStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

describe.each(NON_ENGLISH)('onboarding identity copy is translated in %s', lang => {
    const dict = ONBOARDING_IDENTITY_TRANSLATIONS[lang] ?? {};

    it.each(ONBOARDING_IDENTITY_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(ONBOARDING_IDENTITY_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });

    it('is registered and not overridden by another module', () => {
        const table = AUTO_TRANSLATIONS[lang] ?? {};
        for (const src of ONBOARDING_IDENTITY_STRINGS) expect({ src, registered: table[src] }).toEqual({ src, registered: dict[src] });
    });
});

test('the source list has no duplicates', () => {
    expect(new Set(ONBOARDING_IDENTITY_STRINGS).size).toBe(ONBOARDING_IDENTITY_STRINGS.length);
});

test('the save screen renders every source string', () => {
    const screen = readFileSync(join(__dirname, '../components/onboarding/plan/screens/SavePlanScreen.tsx'), 'utf8');
    // The placeholder question is a generic key owned by feedbackStrings.
    for (const src of [...ONBOARDING_IDENTITY_STRINGS, 'What should we call you?']) {
        expect({ src, found: screen.includes(src) }).toEqual({ src, found: true });
    }
    for (const lang of NON_ENGLISH) {
        expect(typeof AUTO_TRANSLATIONS[lang]?.['What should we call you?']).toBe('string');
    }
});

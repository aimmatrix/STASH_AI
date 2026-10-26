/**
 * The 25 Oct journey design pass's copy is translated (constants/i18n/stashJourneyStrings.ts):
 * every source is rendered by one of its owning files, translated in all seven languages with
 * the same placeholders and Pro kept, served by the merged table, and new (no other module
 * already owns it).
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { STASH_JOURNEY_TRANSLATIONS, STASH_JOURNEY_UI_STRINGS } from '../constants/i18n/stashJourneyStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const PLACEHOLDER = /\{[a-z]+\}/g;
const OWNERS = [
    'components/onboarding/plan/screens/VNextScreens.tsx',
    'components/access/AccessStatusBanner.tsx',
    'components/access/AccessPriceBlock.tsx',
    'app/access/recap.tsx',
    'components/ExpenseEntry.tsx',
    'components/onboarding/plan/screens/VNextStatementScreen.tsx',
    'components/onboarding/plan/PlanOnboardingFlow.tsx',
];
const rendered = OWNERS.map((f) => readFileSync(join(__dirname, '..', f), 'utf8')).join('\n');
const literal = (s: string) => rendered.includes(`'${s}'`) || rendered.includes(`"${s}"`) || rendered.includes(`>${s}<`);

describe.each(NON_ENGLISH)('journey copy is translated in %s', (lang) => {
    const dict = STASH_JOURNEY_TRANSLATIONS[lang] ?? {};
    it.each(STASH_JOURNEY_UI_STRINGS)('%s', (src) => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
        if (src.includes('Pro')) expect(translated).toContain('Pro');
        // Registered last for these sources: no later module overrides them.
        expect(getAutoTranslations(lang)[src]).toBe(translated);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(STASH_JOURNEY_UI_STRINGS);
        expect(Object.keys(dict).filter((k) => !known.has(k))).toEqual([]);
    });
});

test('the source list has no duplicates', () => {
    expect(new Set(STASH_JOURNEY_UI_STRINGS).size).toBe(STASH_JOURNEY_UI_STRINGS.length);
});

test('every source is rendered by one of the owning files', () => {
    expect(STASH_JOURNEY_UI_STRINGS.filter((src) => !literal(src))).toEqual([]);
});

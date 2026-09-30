/**
 * The copy added when the Home overdraft tile became tappable (2026-09-30) is
 * translated in all 7 non-English languages, keeps its {placeholders}, and is
 * spelled EXACTLY as the screens spell it. The lookup is an exact string match
 * on the English source, so a typo on either side fails silently: the table
 * looks right and the user sees English.
 *
 * These sources live in the generic supplemental table (the strings are shared
 * by three screens), so the feature-module guards in
 * i18nFeatureModuleGenericKeys.test.ts also apply: no feature module may
 * re-translate them.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

const SOURCES = [
    'Add your rate',
    'Add rate',
    'Tap to add your overdraft rate.',
    'Tap to view your account.',
    'Tap to view your accounts.',
    'View overdraft',
    'Costs you',
    '≈ {amount} a month',
    'Save overdraft',
    'Remove overdraft details',
    'Remove rate',
    'Interest rate (EAR %)',
    'Your bank shows this as EAR in its app or on your statement.',
] as const;

const SCREENS = [
    'components/DebtSummaryCard.tsx',
    'components/DebtsList.tsx',
    'app/bank-account/[id].tsx',
].map(file => readFileSync(join(__dirname, '..', file), 'utf8'));

describe.each(NON_ENGLISH)('overdraft tap copy is translated in %s', lang => {
    const table = getAutoTranslations(lang);

    it.each(SOURCES)('%s', source => {
        const translated = table[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
    });
});

describe('overdraft tap copy is spelled as the screens spell it', () => {
    it.each(SOURCES)('%s', source => {
        expect(SCREENS.some(code => code.includes(source))).toBe(true);
    });
});

/**
 * Every literal ActionProposalCard wraps in translateUiString has a
 * translation in every app language. Source-keyed i18n fails silently (the
 * English key renders), so this scans the card's source rather than trusting
 * a hand-kept list. Regression: the update_budget scaling note and the
 * goal-limit error shipped English to seven languages (review C3, 2026-09-23).
 */
import fs from 'fs';
import path from 'path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES, type LanguageCode } from '../constants/i18n/languages';

const source = fs.readFileSync(path.join(process.cwd(), 'components/chat/ActionProposalCard.tsx'), 'utf8');
const literals = [...source.matchAll(/translateUiString\((['"])((?:(?!\1).)+)\1\)/g)].map((m) => m[2]);
const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((code) => code !== 'en') as LanguageCode[];

it('finds the card strings, including the two that were missing', () => {
    expect(literals).toEqual(expect.arrayContaining([
        'Spending categories will scale to this total. Your savings allocation stays the same.',
        'You have reached your goal limit.',
    ]));
});

it.each(NON_ENGLISH)('%s: every card string has a translation', (code) => {
    const table = getAutoTranslations(code);
    const missing = [...new Set(literals)].filter((s) => !table[s]?.trim());
    expect(missing).toEqual([]);
});

/**
 * __tests__/splitBillSelfRowLabel.test.ts
 *
 * The split-bill create screen locks the user's own participant row, stored as
 * 'You', and several hints name that row ("Your row is locked as "You""). A
 * TextInput value is never auto-translated, so until 2026-09-24 the row showed
 * the English "You" while the hints quoted "Toi", "Du", "Siz" or "You": the
 * hint named a row the user could not see. The row now renders
 * translateUiString('You'), and each hint must quote that same word.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const HINTS = [
    'Keep the "You" row so we know your share.',
    'Keep one "You" row so we know what you personally owe.',
    'Your row is locked as "You" — add the people who owe you their share.',
    'Your row is locked as "You" — add other friends who also owe {name}.',
    'Your row is locked as "You" — add other friends who also owe this person.',
];

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(code => code !== 'en');

it.each(NON_ENGLISH)('split-bill hints quote the row label the user sees (%s)', lang => {
    const table = getAutoTranslations(lang);
    const label = table.You;
    expect(label).toBeTruthy();
    const quoted = new RegExp(`["„«]\\s?${label}\\s?["“»]`);
    const wrong = HINTS.filter(hint => !quoted.test(table[hint] ?? '')).map(hint => `${hint} → ${table[hint]}`);
    expect(wrong).toEqual([]);
});

it('the locked self row renders the translated label', () => {
    const src = readFileSync(join(__dirname, '../app/split-bill/create.tsx'), 'utf8');
    expect(src).toMatch(/value=\{p\.isSelf \? translateUiString\(p\.contactName\) : p\.contactName\}/);
});

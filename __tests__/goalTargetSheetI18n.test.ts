/**
 * __tests__/goalTargetSheetI18n.test.ts
 *
 * Every literal GoalTargetSheet passes to translateUiString must resolve in all
 * seven non-English languages. Live iOS 2.3.3 (8e8641b4) showed the discard
 * dialog's "Discard" button in English: goalTargetStrings.ts left it to a shared
 * table that did not have it. It now comes from sharedGoalPlanStrings (one
 * translation per source); this guard catches the gap if that ever moves.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(code => code !== 'en');
const source = readFileSync(join(__dirname, '../components/GoalTargetSheet.tsx'), 'utf8');
const literals = [...source.matchAll(/translateUiString\('([^']+)'\)/g)].map(match => match[1]);
const tokens = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(match => match[0]).sort();

it('finds the sheet’s dialog strings', () => {
    expect(literals).toEqual(expect.arrayContaining(['Discard your new target?', 'Keep editing', 'Discard']));
});

describe.each(NON_ENGLISH)('GoalTargetSheet copy in %s', code => {
    it.each(literals)('%s', literal => {
        const translated = getAutoTranslations(code)[literal];
        expect(typeof translated).toBe('string');
        expect(translated.trim()).not.toBe('');
        expect(tokens(translated)).toEqual(tokens(literal));
    });
});

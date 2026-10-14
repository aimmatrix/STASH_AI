/**
 * __tests__/statementCheckCopy.test.ts
 *
 * The statement screen's allowance ("N free scans left", "Your first scan is
 * free") read exactly like the screenshot scanner's own allowance, though the
 * two are separate quotas. The statement screen now says "statement check".
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const SOURCES = [
    '1 free statement check left',
    '{count} free statement checks left',
    'Your first statement check is free — no card needed.',
    "You've used your free statement checks. Upgrade to Stash Pro to keep analysing statements.",
];
const screen = readFileSync(join(__dirname, '../components/BankImportScreen.tsx'), 'utf8');
const tokens = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(match => match[0]).sort();

it('the statement screen no longer reuses the screenshot scanner’s allowance wording', () => {
    expect(screen).not.toContain("translateUiString('1 free scan left')");
    expect(screen).not.toContain("translateUiString('{count} free scans left')");
    expect(screen).not.toContain('Your first scan is free');
    expect(screen).not.toContain("You\\'ve used your free scans.");
    expect(screen).toContain("translateUiString('1 free statement check left')");
    expect(screen).toContain("translateUiString('{count} free statement checks left')");
    expect(screen).toContain('Your first statement check is free — no card needed.');
    expect(screen).toContain("You\\'ve used your free statement checks.");
});

describe.each(SUPPORTED_LANGUAGE_CODES.filter(code => code !== 'en'))('statement check copy in %s', code => {
    it.each(SOURCES)('%s', source => {
        const translated = getAutoTranslations(code)[source];
        expect(typeof translated).toBe('string');
        expect(translated).not.toBe(source);
        expect(tokens(translated)).toEqual(tokens(source));
        if (source.includes('Stash Pro')) expect(translated).toContain('Stash Pro');
    });
});

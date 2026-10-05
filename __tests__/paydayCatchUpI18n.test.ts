/**
 * The payday modal's catch-up lines (lib/paydayCatchUp.ts, shown by
 * components/PaydaySuccessModal.tsx) are translated in all 7 non-English
 * languages via constants/i18n/paydayCatchUpStrings.ts. Source-keyed i18n fails
 * silently (the English key renders), so this guards:
 *   - every source has a non-empty, different translation in all 7;
 *   - {amount} / {date} survive verbatim and fill completely;
 *   - the merged table the app reads carries them, and the module has no stray keys;
 *   - each source is really the literal the helper translates (an edited literal
 *     would drop its translation), and the tokens are filled AFTER translating
 *     rather than through a template literal (which can never translate).
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { PAYDAY_CATCH_UP_TRANSLATIONS, PAYDAY_CATCH_UP_UI_STRINGS } from '../constants/i18n/paydayCatchUpStrings';
import { fillTokens } from '../lib/i18n/translationStore';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

describe.each(NON_ENGLISH)('payday catch-up copy is translated in %s', lang => {
    const dict = PAYDAY_CATCH_UP_TRANSLATIONS[lang] ?? {};

    it.each(PAYDAY_CATCH_UP_UI_STRINGS)('%s', source => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
        const filled = fillTokens(translated, { '{amount}': '£800', '{date}': '25 Sep' });
        expect(filled).not.toMatch(/[{}]/);
    });

    it('renders through the merged table, not just the module', () => {
        const rendered = getAutoTranslations(lang);
        for (const source of PAYDAY_CATCH_UP_UI_STRINGS) expect(rendered[source]).toBe(dict[source]);
    });

    it('has no keys outside PAYDAY_CATCH_UP_UI_STRINGS', () => {
        const known = new Set<string>(PAYDAY_CATCH_UP_UI_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });
});

describe('payday catch-up strings module', () => {
    it('declares each source string once', () => {
        expect(new Set(PAYDAY_CATCH_UP_UI_STRINGS).size).toBe(PAYDAY_CATCH_UP_UI_STRINGS.length);
    });

    it('the helper translates exactly these sources and fills the tokens after translating', () => {
        const helper = readFileSync(join(__dirname, '../lib/paydayCatchUp.ts'), 'utf8');
        for (const source of PAYDAY_CATCH_UP_UI_STRINGS) expect(helper).toContain(`translateUiString('${source}')`);
        expect(helper).not.toMatch(/`[^`]*\$\{[^}]*(amount|date)[^}]*\}[^`]*has been added/i);
    });
});

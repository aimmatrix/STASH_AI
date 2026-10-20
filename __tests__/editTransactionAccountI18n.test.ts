/**
 * Edit transaction › "Paid from": the label and the move-summary line must be
 * translated in every non-English language. Source-keyed i18n fails silently
 * (the English key renders), so this guards that each source has a real
 * translation, that every {placeholder} survives, that the table holds no stray
 * keys, and that the sheet still renders these exact sources.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { fillTokens } from '../lib/i18n/translationStore';
import {
    EDIT_TRANSACTION_ACCOUNT_TRANSLATIONS,
    EDIT_TRANSACTION_ACCOUNT_UI_STRINGS,
} from '../constants/i18n/editTransactionAccountStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const VARS = { '{amount}': '£5.00', '{oldAmount}': '£5.00', '{newAmount}': '£7.00', '{from}': 'Wallet', '{to}': 'Monzo' };

describe.each(NON_ENGLISH)('edit transaction account copy is translated in %s', (lang) => {
    const dict = EDIT_TRANSACTION_ACCOUNT_TRANSLATIONS[lang] ?? {};

    it.each(EDIT_TRANSACTION_ACCOUNT_UI_STRINGS)('%s', (src) => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
        expect(fillTokens(translated, VARS)).not.toMatch(/[{}]/);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(EDIT_TRANSACTION_ACCOUNT_UI_STRINGS);
        expect(Object.keys(dict).filter((k) => !known.has(k))).toEqual([]);
    });
});

it('the sheet renders these exact sources', () => {
    const sheet = readFileSync(join(__dirname, '..', 'components/EditTransactionSheet.tsx'), 'utf8');
    for (const src of EDIT_TRANSACTION_ACCOUNT_UI_STRINGS) expect(sheet).toContain(`'${src}'`);
});

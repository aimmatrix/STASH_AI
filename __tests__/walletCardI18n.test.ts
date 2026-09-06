/**
 * Wiring guard for the 2026-09-06 wallet-card rows (components/BalanceHeader.tsx).
 * Lookup is an EXACT source-string match, so a key drift ("pots" vs "Pots",
 * "&" vs "and") ships fine and silently shows English. Assert the two row
 * labels resolve through the merged table for every non-English language.
 */

import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const LANGS = SUPPORTED_LANGUAGE_CODES.filter((code) => code !== 'en');
const WALLET_CARD_KEYS = ['Total, incl. savings & debt', 'Locked in Pots'];

describe('wallet card translations', () => {
    it('resolves every row label in every non-English language', () => {
        const gaps: string[] = [];
        for (const code of LANGS) {
            const table = AUTO_TRANSLATIONS[code] ?? {};
            for (const key of WALLET_CARD_KEYS) {
                const hit = table[key];
                if (!hit || hit === key) gaps.push(`${code}: ${key}`);
            }
        }
        expect(gaps).toEqual([]);
    });
});

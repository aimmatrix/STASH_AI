/**
 * Translation coverage for the Friends surface.
 *
 * components/friends/friendsCopy.ts is the single place Friends copy is
 * declared, and every string it passes to t()/fill() must exist in the
 * source-keyed translation tables for all seven non-English languages —
 * otherwise that string silently ships in English.
 *
 * This reads the copy module's source rather than a hardcoded list, so adding
 * a string to friendsCopy.ts without translating it fails here instead of in
 * a user's hands.
 */

import fs from 'fs';
import path from 'path';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const COPY_FILE = path.join(__dirname, '..', 'components', 'friends', 'friendsCopy.ts');

/** Every string literal handed to t(...) or fill(...), including inside ternaries. */
function extractCopyStrings(source: string): string[] {
    const found = new Set<string>();

    // Narrow to the copy builders, so the module's own imports and the
    // fill() helper's internals aren't scooped up.
    const body = source.slice(source.indexOf('export function friendsScreenCopy'));

    // Any quoted literal that is an argument to t( or fill( — the ternary form
    // `t(open ? 'a' : 'b')` means we can't anchor on the opening paren alone,
    // so take every literal inside those call expressions.
    const callRe = /\b(?:t|fill)\(([\s\S]*?)\)/g;
    for (const call of body.matchAll(callRe)) {
        const args = call[1];
        for (const lit of args.matchAll(/(["'])((?:\\.|(?!\1).)*)\1/g)) {
            const value = lit[2].replace(/\\(.)/g, '$1');
            // Placeholder keys like '{n}' are substitution targets, not copy.
            if (/^\{[a-z]+\}$/.test(value)) continue;
            if (value.trim().length < 2) continue;
            found.add(value);
        }
    }

    return [...found];
}

const strings = extractCopyStrings(fs.readFileSync(COPY_FILE, 'utf8'));
const languages = SUPPORTED_LANGUAGE_CODES.filter((code) => code !== 'en');

describe('Friends copy translation coverage', () => {
    it('extracts a plausible number of strings from friendsCopy.ts', () => {
        // Guards the extractor itself — if the regex silently stops matching,
        // every other assertion in this file would vacuously pass.
        expect(strings.length).toBeGreaterThan(50);
    });

    it.each(languages)('has a translation for every Friends string in %s', (code) => {
        const table = AUTO_TRANSLATIONS[code] ?? {};
        const missing = strings.filter((s) => !table[s]);
        expect(missing).toEqual([]);
    });

    it.each(languages)('preserves every {placeholder} token in %s', (code) => {
        const table = AUTO_TRANSLATIONS[code] ?? {};
        const tokensOf = (s: string) => (s.match(/\{[a-z]+\}/g) ?? []).sort().join(',');

        const broken = strings
            .filter((s) => table[s])
            .filter((s) => tokensOf(table[s]) !== tokensOf(s))
            .map((s) => `${s} -> ${table[s]}`);

        expect(broken).toEqual([]);
    });

    it('never pairs French "tu es" with the plural "amis"', () => {
        // "Tu es maintenant amis avec {name}" was the tu rewrite of a vous
        // sentence; friendship takes both people as the subject.
        const table = AUTO_TRANSLATIONS.fr ?? {};
        const mismatched = strings.filter((s) => /\btu es\b[^.!?]*\bamis\b/i.test(table[s] ?? ''));
        expect(mismatched).toEqual([]);
    });
});

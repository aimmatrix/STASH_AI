/**
 * Wiring + key-fidelity guard for the 2026-08-28 i18n gap-fill sweep.
 *
 * constants/i18n/gapfillStrings.ts is source(English)-keyed like every other
 * module in that directory: the English string in the code IS the lookup key,
 * and the runtime lookup is an EXACT string match. That makes the failure mode
 * silent — a key whose curly apostrophe got straightened, or whose em dash got
 * hyphenated, parses fine, ships fine, and then simply never matches, so the
 * user sees English while the table sits there looking correct. Every
 * generation pass of this module produced exactly that bug at least once.
 *
 * So this asserts two things a type-check can't:
 *   1. Every gap-fill key actually resolves through the merged AUTO_TRANSLATIONS
 *      table — i.e. the module is wired into autoStrings.ts and nothing dropped
 *      it. (Adding a module and forgetting the merge block is the other half of
 *      the same silent failure.)
 *   2. Brand names survive translation. A previous run turned "AI" into "KI"
 *      and "الذكي"; brand tokens are not words.
 */

import { GAPFILL_TRANSLATIONS } from '../constants/i18n/gapfillStrings';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const LANGS = SUPPORTED_LANGUAGE_CODES.filter((code) => code !== 'en');

/**
 * Tokens that must appear untouched in a translation whenever they appear in
 * the English source. "Pro" is deliberately absent: it is a brand in "Stash
 * Pro" but an ordinary word elsewhere, so a blanket rule would fire falsely.
 */
const BRAND_TOKENS = ['Stash', 'Solon', 'Atlas', 'Snapchat', 'Instagram'];

describe('gap-fill translations', () => {
    it('covers every non-English language', () => {
        for (const code of LANGS) {
            expect(Object.keys(GAPFILL_TRANSLATIONS[code] ?? {}).length).toBeGreaterThan(0);
        }
    });

    it('is wired into autoStrings — every key resolves in the merged table', () => {
        const unresolved: string[] = [];
        for (const code of LANGS) {
            const table = AUTO_TRANSLATIONS[code];
            for (const key of Object.keys(GAPFILL_TRANSLATIONS[code] ?? {})) {
                const hit = table[key];
                if (typeof hit !== 'string' || !hit.trim()) unresolved.push(`${code}: ${JSON.stringify(key)}`);
            }
        }
        expect(unresolved).toEqual([]);
    });

    it('never translates a brand name', () => {
        const leaks: string[] = [];
        for (const code of LANGS) {
            for (const [source, translated] of Object.entries(GAPFILL_TRANSLATIONS[code] ?? {})) {
                for (const brand of BRAND_TOKENS) {
                    if (source.includes(brand) && !translated.includes(brand)) {
                        leaks.push(`${code}: "${brand}" lost in ${JSON.stringify(source)} -> ${JSON.stringify(translated)}`);
                    }
                }
            }
        }
        expect(leaks).toEqual([]);
    });

    it('never echoes a multi-word English phrase back as a translation', () => {
        // An echoed source string usually means the translator gave up and
        // pasted the input: it reads as "translated" to every tool and to no
        // user. Single words are exempt because cognates are real — "Document"
        // is the French and Dutch word, "Photo" is French, "File" is what
        // Italian actually calls a file. A whole PHRASE coming back byte-
        // identical is not a coincidence, so that is what this catches.
        const echoed: string[] = [];
        for (const code of LANGS) {
            for (const [source, translated] of Object.entries(GAPFILL_TRANSLATIONS[code] ?? {})) {
                if (!source.includes(' ')) continue;
                if (translated === source) echoed.push(`${code}: ${JSON.stringify(source)}`);
            }
        }
        expect(echoed).toEqual([]);
    });
});

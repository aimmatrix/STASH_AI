/**
 * Translation coverage for the split-bill item-assignment screen.
 *
 * app/split-bill/assign/[id].tsx is the creator-only screen for re-assigning
 * receipt items to participants, components/SplitReceiptCard.tsx is the
 * receipt block rendered on the bill detail screen, and
 * components/SplitParticipantItems.tsx is the per-person item breakdown under
 * each participant row. Every static string any of the three surfaces render
 * must exist in the source-keyed tables for all seven non-English languages —
 * otherwise it silently ships in English to everyone outside the UK.
 *
 * This reads the three files' SOURCE rather than a hardcoded list, so adding a
 * string to any of them without translating it fails here instead of in a
 * user's hands. Screen-reader labels count: they are read aloud, so an
 * English one is an English one.
 */

import fs from 'fs';
import path from 'path';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const FILES = [
    path.join(__dirname, '..', 'app', 'split-bill', 'assign', '[id].tsx'),
    path.join(__dirname, '..', 'components', 'SplitReceiptCard.tsx'),
    path.join(__dirname, '..', 'components', 'SplitParticipantItems.tsx'),
];

const LANGS = SUPPORTED_LANGUAGE_CODES.filter((code) => code !== 'en');

/**
 * Strings that are deliberately NOT looked up in the tables:
 *  - '—' is a dash the FX-unavailable state renders in place of a figure.
 *  - '+' / '−' are the qty-stepper glyphs, not words — the icons themselves
 *    come from lucide-react-native, but keep these excluded in case a bare
 *    glyph is ever extracted as literal text.
 */
const NOT_TRANSLATABLE = new Set(['—', '+', '−']);

function extractStrings(src: string): Set<string> {
    const found = new Set<string>();

    // <Text …>Literal copy</Text> — the auto-translating Text component.
    for (const m of src.matchAll(/<Text\b[^>]*>\s*([^<>{}]+?)\s*</gs)) {
        const text = m[1].split(/\s+/).join(' ').trim();
        if (text) found.add(text);
    }
    // translateUiString('…') / translateUiString("…"), both ternary arms.
    for (const m of src.matchAll(/translateUiString\(\s*'((?:[^'\\]|\\.)*)'/g)) {
        found.add(m[1].replace(/\\'/g, "'"));
    }
    for (const m of src.matchAll(/translateUiString\(\s*"((?:[^"\\]|\\.)*)"/g)) {
        found.add(m[1]);
    }
    for (const m of src.matchAll(
        /translateUiString\(\s*\n?\s*[^)]*?\?\s*\n?\s*'((?:[^'\\]|\\.)*)'\s*,?\s*\n?\s*:\s*\n?\s*'((?:[^'\\]|\\.)*)'/g,
    )) {
        found.add(m[1].replace(/\\'/g, "'"));
        found.add(m[2].replace(/\\'/g, "'"));
    }

    for (const skip of NOT_TRANSLATABLE) found.delete(skip);
    return found;
}

const strings = [...FILES.reduce((acc, file) => {
    for (const s of extractStrings(fs.readFileSync(file, 'utf8'))) acc.add(s);
    return acc;
}, new Set<string>())].sort();

describe('Split Bill assignment screen i18n', () => {
    it('finds the strings to check (guards the extractor itself)', () => {
        // If the extractor silently stops matching, every other test in here
        // passes vacuously. Anchor it on copy that must always be present.
        expect(strings.length).toBeGreaterThan(8);
        expect(strings).toEqual(expect.arrayContaining([
            'Who had what?',
            'Edit who had what',
            "Hasn't picked yet",
            'No items assigned',
        ]));
    });

    it.each(LANGS)('has every string translated in %s', (lang) => {
        const table = AUTO_TRANSLATIONS[lang];
        const missing = strings.filter((s) => table[s] === undefined);
        expect(missing).toEqual([]);
    });
});

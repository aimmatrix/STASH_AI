/**
 * Translation coverage for the Split Bills hub.
 *
 * app/split-bill/index.tsx is where the dashboard's Split Bills card lands, and
 * components/SplitBillCard.tsx is the card itself. Every static string either
 * surface renders must exist in the source-keyed tables for all seven
 * non-English languages — otherwise it silently ships in English to everyone
 * outside the UK.
 *
 * This reads the two files' SOURCE rather than a hardcoded list, so adding a
 * string to either without translating it fails here instead of in a user's
 * hands. Screen-reader labels count: they are read aloud, so an English one is
 * an English one.
 *
 * The templates carrying {amount}/{paid}/{owe}/{n} get a second check. A
 * dropped token doesn't fall back to English — it renders the brace literally,
 * so a French user would hear "Vous devez {amount}".
 */

import fs from 'fs';
import path from 'path';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';

const FILES = [
    path.join(__dirname, '..', 'app', 'split-bill', 'index.tsx'),
    path.join(__dirname, '..', 'app', 'split-bill', '[id].tsx'),
    path.join(__dirname, '..', 'app', 'split-bill', 'person', '[participantId].tsx'),
    path.join(__dirname, '..', 'components', 'SplitBillCard.tsx'),
    path.join(__dirname, '..', 'app', 'split-bill', 'proof', '[participantId].tsx'),
    path.join(__dirname, '..', 'components', 'SplitNotifyRow.tsx'),
];

const LANGS = SUPPORTED_LANGUAGE_CODES.filter((code) => code !== 'en');

/**
 * Strings that are deliberately NOT looked up in the tables:
 *  - '—' is a dash the FX-unavailable state renders in place of a figure.
 *  - 'Split Bills' / 'Log an IOU' etc. ARE translated; they're just already
 *    covered by other modules, so they're not listed here.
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

describe('Split Bills hub i18n', () => {
    it('finds the strings to check (guards the extractor itself)', () => {
        // If the extractor silently stops matching, every other test in here
        // passes vacuously. Anchor it on copy that must always be present.
        expect(strings.length).toBeGreaterThan(20);
        expect(strings).toEqual(expect.arrayContaining([
            'Who owes you',
            "Bills you're splitting",
            'Split manually',
            'Scan a receipt',
            'Log an IOU',
        ]));
    });

    it.each(LANGS)('has every string translated in %s', (lang) => {
        const table = AUTO_TRANSLATIONS[lang];
        const missing = strings.filter((s) => table[s] === undefined);
        expect(missing).toEqual([]);
    });

    it.each(LANGS)('keeps every {token} intact in %s', (lang) => {
        const table = AUTO_TRANSLATIONS[lang];
        const broken: string[] = [];
        for (const source of strings) {
            const tokens = source.match(/\{[a-zA-Z]+\}/g);
            if (!tokens) continue;
            const translated = table[source];
            if (translated === undefined) continue; // covered by the test above
            for (const token of tokens) {
                if (!translated.includes(token)) broken.push(`${source} → missing ${token}`);
            }
        }
        expect(broken).toEqual([]);
    });

    it.each(LANGS)('never translates the Pro tier marker in %s', (lang) => {
        // 'PRO' is the tier's name. A translated one reads as a typo on a badge.
        expect(AUTO_TRANSLATIONS[lang]['PRO']).toBe('PRO');
    });

    it.each(LANGS)('translates the participant statuses rendered inline in %s', (lang) => {
        // "You owe {amount} · {status}" interpolates a raw DB enum.
        const table = AUTO_TRANSLATIONS[lang];
        for (const status of ['pending', 'accepted', 'declined', 'paid']) {
            expect(table[status]).toBeDefined();
        }
    });
});

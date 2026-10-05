/**
 * __tests__/statementScanI18n.test.ts
 *
 * The Money Scan copy added for the scan that survives leaving the screen, its
 * honesty lines and the statement-took-too-long advice
 * (constants/i18n/statementScanStrings.ts) must be translated in every
 * supported non-English language. Source-keyed i18n fails silently (the English
 * key renders), so this guards that every source is translated, keeps its
 * {placeholders}, is not overridden by another module, is really rendered by
 * the screen, and speaks informally.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as ts from 'typescript';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { STATEMENT_SCAN_TRANSLATIONS, STATEMENT_SCAN_UI_STRINGS } from '../constants/i18n/statementScanStrings';
import { FORMAL, INFORMAL_LANGS, type Lang } from './helpers/informalRegister';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const SCREEN = 'components/BankImportScreen.tsx';

function decodeJsx(value: string): string {
    return value.replace(/&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

/** Every string literal and JSX text in the screen, decoded as it renders. */
function literals(): Set<string> {
    const text = readFileSync(join(__dirname, '..', SCREEN), 'utf8');
    const root = ts.createSourceFile(SCREEN, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const found = new Set<string>();
    const visit = (node: ts.Node) => {
        if (ts.isStringLiteralLike(node)) found.add(decodeJsx(node.text));
        else if (ts.isJsxText(node)) {
            const t = decodeJsx(node.getText(root));
            if (t) found.add(t);
        }
        ts.forEachChild(node, visit);
    };
    visit(root);
    return found;
}

const tokens = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe.each(NON_ENGLISH)('Money Scan restore / honesty copy is translated in %s', lang => {
    const dict = STATEMENT_SCAN_TRANSLATIONS[lang] ?? {};

    it.each(STATEMENT_SCAN_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        // {date} {n} {from} {to} are filled in at runtime and must each survive.
        expect(tokens(translated)).toEqual(tokens(src));
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(STATEMENT_SCAN_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });

    it('is not overridden by another registered module', () => {
        const table = AUTO_TRANSLATIONS[lang] ?? {};
        for (const src of STATEMENT_SCAN_UI_STRINGS) expect({ src, registered: table[src] }).toEqual({ src, registered: dict[src] });
    });
});

test('the source list has no duplicates and no curly apostrophes', () => {
    expect(new Set(STATEMENT_SCAN_UI_STRINGS).size).toBe(STATEMENT_SCAN_UI_STRINGS.length);
    for (const src of STATEMENT_SCAN_UI_STRINGS) expect(src).not.toMatch(/[‘’]/);
});

test('every source string is rendered by the screen (an edited literal would drop its translation)', () => {
    const rendered = literals();
    expect(STATEMENT_SCAN_UI_STRINGS.filter(src => !rendered.has(src))).toEqual([]);
});

describe.each(INFORMAL_LANGS)('speaks informally in %s', lang => {
    it('addresses the user as one person', () => {
        const formal = Object.entries(STATEMENT_SCAN_TRANSLATIONS[lang as Lang] ?? {})
            .map(([src, value]) => ({ src, words: FORMAL[lang](value) }))
            .filter(row => row.words.length > 0);
        expect(formal).toEqual([]);
    });
});

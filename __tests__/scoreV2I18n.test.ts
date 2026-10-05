/**
 * __tests__/scoreV2I18n.test.ts
 *
 * The Stash Score v2 copy (constants/i18n/scoreV2Strings.ts, rendered by
 * lib/scoreV2.ts) must be translated in every supported non-English language.
 * Source-keyed i18n fails silently (the English key renders), so this guards
 * that every source is translated, keeps its {placeholders}, is not overridden
 * by another module, is really a literal in lib/scoreV2.ts, and speaks
 * informally. Overlap with the generic table is guarded by
 * i18nFeatureModuleGenericKeys.test.ts.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as ts from 'typescript';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { SCORE_V2_TRANSLATIONS, SCORE_V2_UI_STRINGS } from '../constants/i18n/scoreV2Strings';
import { FORMAL, INFORMAL_LANGS, type Lang } from './helpers/informalRegister';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const SOURCE_FILE = 'lib/scoreV2.ts';

/** Every string literal in lib/scoreV2.ts (the English templates it renders). */
function literals(): Set<string> {
    const text = readFileSync(join(__dirname, '..', SOURCE_FILE), 'utf8');
    const root = ts.createSourceFile(SOURCE_FILE, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const found = new Set<string>();
    const visit = (node: ts.Node) => {
        if (ts.isStringLiteralLike(node)) found.add(node.text);
        ts.forEachChild(node, visit);
    };
    visit(root);
    return found;
}

const tokens = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

describe.each(NON_ENGLISH)('Score v2 copy is translated in %s', lang => {
    const dict = SCORE_V2_TRANSLATIONS[lang] ?? {};

    it.each(SCORE_V2_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        // Filled in after translation, so each token must survive.
        expect(tokens(translated)).toEqual(tokens(src));
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(SCORE_V2_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });

    it('is not overridden by another registered module', () => {
        const table = AUTO_TRANSLATIONS[lang] ?? {};
        for (const src of SCORE_V2_UI_STRINGS) expect({ src, registered: table[src] }).toEqual({ src, registered: dict[src] });
    });
});

test('the source list has no duplicates and no curly apostrophes', () => {
    expect(new Set(SCORE_V2_UI_STRINGS).size).toBe(SCORE_V2_UI_STRINGS.length);
    for (const src of SCORE_V2_UI_STRINGS) expect(src).not.toMatch(/[‘’]/);
});

test('every source string is a literal in lib/scoreV2.ts (an edited literal would drop its translation)', () => {
    const rendered = literals();
    expect(SCORE_V2_UI_STRINGS.filter(src => !rendered.has(src))).toEqual([]);
});

test('no translation key contains a template-literal interpolation', () => {
    for (const src of SCORE_V2_UI_STRINGS) expect(src).not.toContain('${');
});

describe.each(INFORMAL_LANGS)('speaks informally in %s', lang => {
    it('addresses the user as one person', () => {
        const formal = Object.entries(SCORE_V2_TRANSLATIONS[lang as Lang] ?? {})
            .map(([src, value]) => ({ src, words: FORMAL[lang](value) }))
            .filter(row => row.words.length > 0);
        expect(formal).toEqual([]);
    });
});

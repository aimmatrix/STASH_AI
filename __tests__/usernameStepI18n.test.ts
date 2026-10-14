/**
 * __tests__/usernameStepI18n.test.ts
 *
 * Every string in constants/i18n/usernameStepStrings.ts (the optional onboarding
 * username step and the two Personal details sub-lines) is translated in all 7
 * non-English languages with {placeholders} kept, is registered in the merged
 * table, is declared once, and every capitalised literal in the step is
 * translatable. Source-keyed i18n fails silently (English renders), so this is
 * the guard.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { USERNAME_STEP_STRINGS, USERNAME_STEP_TRANSLATIONS } from '../constants/i18n/usernameStepStrings';

const ts = require('typescript') as typeof import('typescript');
const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

function userFacingLiterals(file: string): string[] {
    const source = readFileSync(join(__dirname, '..', file), 'utf8');
    const root = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const found = new Set<string>();
    const visit = (node: import('typescript').Node) => {
        let value: string | null = null;
        if (ts.isStringLiteralLike(node)) value = node.text;
        else if (ts.isJsxText(node)) value = node.getText(root).replace(/\s+/g, ' ').trim();
        if (value !== null && /^[A-Z]/.test(value) && value.includes(' ')) found.add(value);
        ts.forEachChild(node, visit);
    };
    visit(root);
    return [...found];
}

describe.each(NON_ENGLISH)('username step copy is translated in %s', lang => {
    const dict = USERNAME_STEP_TRANSLATIONS[lang] ?? {};

    it.each(USERNAME_STEP_STRINGS)('%s', source => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
        expect(AUTO_TRANSLATIONS[lang]?.[source]).toBe(translated);
    });

    it('has no keys outside USERNAME_STEP_STRINGS', () => {
        const known = new Set<string>(USERNAME_STEP_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });
});

describe('username step strings module', () => {
    it('declares each source once', () => {
        expect(new Set(USERNAME_STEP_STRINGS).size).toBe(USERNAME_STEP_STRINGS.length);
    });

    it('leaves no untranslatable copy in the step', () => {
        const registered = AUTO_TRANSLATIONS.de ?? {};
        const missing = userFacingLiterals('components/onboarding/UsernameStep.tsx')
            .filter(literal => registered[literal] === undefined);
        expect(missing).toEqual([]);
    });
});

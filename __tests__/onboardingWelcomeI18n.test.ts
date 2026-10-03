/**
 * __tests__/onboardingWelcomeI18n.test.ts
 *
 * The polished Welcome (the goal pager the Questions flow opens on) must be
 * translated in every supported non-English language. Source-keyed i18n fails
 * silently (the English key renders), so this guards, like
 * onboardingSwipeI18n.test.ts does for the swipe flow:
 *   - every source string has a non-empty, different translation in all 7;
 *   - the module holds no stray keys and no duplicates;
 *   - every source is really rendered by the Welcome files, newlines included;
 *   - every user-facing literal in those files is translatable;
 *   - nothing registered later overrides these translations.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as ts from 'typescript';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { ONBOARDING_WELCOME_TRANSLATIONS, ONBOARDING_WELCOME_UI_STRINGS } from '../constants/i18n/onboardingWelcomeStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLAN = 'components/onboarding/plan';
const FILES = [`${PLAN}/screens/WelcomeScreen.tsx`, `${PLAN}/ui/GoalIllustration.tsx`];

/** Every string literal and JSX text in a file, exactly as it renders (newlines kept). */
function literals(file: string): string[] {
    const source = readFileSync(join(__dirname, '..', file), 'utf8');
    const root = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const found = new Set<string>();
    const visit = (node: ts.Node) => {
        if (ts.isStringLiteralLike(node)) found.add(node.text);
        else if (ts.isJsxText(node)) {
            const text = node.getText(root).replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
            if (text) found.add(text);
        }
        ts.forEachChild(node, visit);
    };
    visit(root);
    return [...found];
}

describe.each(NON_ENGLISH)('welcome copy is translated in %s', lang => {
    const dict = ONBOARDING_WELCOME_TRANSLATIONS[lang] ?? {};

    it.each(ONBOARDING_WELCOME_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        // A two-line description stays two lines.
        expect(translated.split('\n').length).toBe(src.split('\n').length);
        expect(AUTO_TRANSLATIONS[lang]?.[src]).toBe(translated);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(ONBOARDING_WELCOME_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });
});

test('the source list has no duplicates', () => {
    expect(new Set(ONBOARDING_WELCOME_UI_STRINGS).size).toBe(ONBOARDING_WELCOME_UI_STRINGS.length);
});

test('every source string is rendered by the Welcome files', () => {
    const rendered = new Set(FILES.flatMap(literals));
    expect(ONBOARDING_WELCOME_UI_STRINGS.filter(src => !rendered.has(src))).toEqual([]);
});

test('every user-facing literal in the Welcome files is translatable in all seven languages', () => {
    const mine = new Set<string>(ONBOARDING_WELCOME_UI_STRINGS);
    const translatedEverywhere = (src: string) => NON_ENGLISH.every(lang => typeof AUTO_TRANSLATIONS[lang]?.[src] === 'string');
    for (const file of FILES) {
        for (const literal of literals(file)) {
            // Words and sentences a person reads; colours, ids and style keys have no space or capital.
            if (!/^[A-Z]/.test(literal) || !/[ \n]/.test(literal)) continue;
            expect({ file, literal, known: mine.has(literal) || translatedEverywhere(literal) })
                .toEqual({ file, literal, known: true });
        }
    }
});

test('the Welcome promises nothing the flow no longer does: no weekly number, no choosing what to set aside', () => {
    for (const file of FILES) {
        const text = literals(file).join('\n');
        expect(text).not.toMatch(/each week|a week|per week/i);
        expect(text).not.toMatch(/choose a little|set aside/i);
        expect(text).not.toMatch(/free|trial|\bpro\b/i);
    }
});

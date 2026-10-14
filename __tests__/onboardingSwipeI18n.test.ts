/**
 * __tests__/onboardingSwipeI18n.test.ts
 *
 * The swipe variant's copy (five-card step, "Anything else?", the cards
 * themselves) must be translated in every supported non-English language,
 * Arabic included. Source-keyed i18n fails silently (the English key renders),
 * so this guards, like onboardingSpendI18n.test.ts does for the live flow:
 *   - every source string has a non-empty, different translation in all 7;
 *   - {placeholders} survive verbatim;
 *   - the module holds no stray keys and no duplicates;
 *   - every source string is really rendered by one of the owning files;
 *   - every user-facing literal in the new files is translatable;
 *   - no other registered module overrides these translations.
 */
import { readFileSync } from 'node:fs';
import * as ts from 'typescript';
import { join } from 'node:path';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import {
    ONBOARDING_SWIPE_TRANSLATIONS,
    ONBOARDING_SWIPE_UI_STRINGS,
} from '../constants/i18n/onboardingSwipeStrings';
import { SWIPE_CARDS } from '../lib/plan/swipeCards';

import { SWIPE_V3_TRANSLATIONS, SWIPE_V3_STRINGS } from '../constants/i18n/onboardingSwipeV3Strings';
import { HABIT_CARDS } from '../lib/plan/swipeV3';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

const PLAN = 'components/onboarding/plan';
const OWNERS = [
    `${PLAN}/PlanOnboardingFlow.tsx`,
    `${PLAN}/screens/SwipeCardsScreen.tsx`,
    `${PLAN}/ui/SwipeDeck.tsx`,
    `${PLAN}/screens/ExtrasScreen.tsx`,
    'lib/plan/swipeCards.ts',
    'lib/plan/swipeV3.ts',
    `${PLAN}/screens/SwipeV3Screens.tsx`,
];
/** Files whose every capitalised literal must already be translatable. The dev-only link is not user-facing. */
const NEW_FILES = [
    `${PLAN}/screens/SwipeCardsScreen.tsx`,
    `${PLAN}/ui/SwipeDeck.tsx`,
    `${PLAN}/screens/ExtrasScreen.tsx`,
    `${PLAN}/sheets/SwipeAmountSheet.tsx`,
    `${PLAN}/sheets/LocaleSheet.tsx`,
    'lib/plan/swipeCards.ts',
    'lib/plan/swipeV3.ts',
    `${PLAN}/screens/SwipeV3Screens.tsx`,
];

function read(file: string): string {
    return readFileSync(join(__dirname, '..', file), 'utf8');
}

/** Every string literal and JSX text in a file, decoded as it renders. */
function literals(file: string): string[] {
    const root = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const found = new Set<string>();
    const visit = (node: ts.Node) => {
        if (ts.isStringLiteralLike(node)) found.add(node.text.replace(/\s+/g, ' ').trim());
        else if (ts.isJsxText(node)) {
            const text = node.getText(root).replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
            if (text) found.add(text);
        }
        ts.forEachChild(node, visit);
    };
    visit(root);
    return [...found];
}

describe.each(NON_ENGLISH)('swipe onboarding copy is translated in %s', lang => {
    const dict = ONBOARDING_SWIPE_TRANSLATIONS[lang] ?? {};

    it.each(ONBOARDING_SWIPE_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(ONBOARDING_SWIPE_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });

    it('is not overridden by another registered module', () => {
        const table = AUTO_TRANSLATIONS[lang] ?? {};
        for (const src of ONBOARDING_SWIPE_UI_STRINGS) expect({ src, registered: table[src] }).toEqual({ src, registered: dict[src] });
    });
});

test('the source list has no duplicates', () => {
    expect(new Set(ONBOARDING_SWIPE_UI_STRINGS).size).toBe(ONBOARDING_SWIPE_UI_STRINGS.length);
});

test('every source string is rendered by one of the owning files', () => {
    const rendered = new Set(OWNERS.flatMap(literals));
    expect(ONBOARDING_SWIPE_UI_STRINGS.filter(src => !rendered.has(src))).toEqual([]);
});

test('every user-facing literal in the new files is translatable', () => {
    const mine = new Set<string>([...ONBOARDING_SWIPE_UI_STRINGS, ...SWIPE_V3_STRINGS]);
    const translatedEverywhere = (src: string) =>
        NON_ENGLISH.every(lang => typeof AUTO_TRANSLATIONS[lang]?.[src] === 'string');
    for (const file of NEW_FILES) {
        for (const literal of literals(file)) {
            if (!/^[A-Z]/.test(literal) || !literal.includes(' ')) continue;
            expect({ file, literal, known: mine.has(literal) || translatedEverywhere(literal) })
                .toEqual({ file, literal, known: true });
        }
    }
});

test('every card title and line is translated in all seven languages', () => {
    for (const card of [...SWIPE_CARDS, ...HABIT_CARDS]) {
        for (const lang of NON_ENGLISH) {
            for (const src of [card.title, card.line]) {
                expect({ lang, src, translated: typeof AUTO_TRANSLATIONS[lang]?.[src] === 'string' })
                    .toEqual({ lang, src, translated: true });
            }
        }
    }
});

test('no button on the new screens is labelled Done', () => {
    for (const file of NEW_FILES) {
        expect({ file, done: literals(file).includes('Done') }).toEqual({ file, done: false });
    }
});

test('the dev-only link renders nothing outside __DEV__ and is not in the welcome copy', () => {
    const link = read(`${PLAN}/ui/DevSwipeLink.tsx`);
    expect(link).toMatch(/if \(!__DEV__\) return null;/);
    expect(literals(`${PLAN}/screens/WelcomeScreen.tsx`).some(l => /try swipe/i.test(l))).toBe(false);
});

describe.each(NON_ENGLISH)('v3 copy in %s', lang => {
    it.each(SWIPE_V3_STRINGS)('%s', src => {
        const translated = SWIPE_V3_TRANSLATIONS[lang]?.[src];
        expect(typeof translated).toBe('string');
        expect(translated!.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect((translated!.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
        expect(AUTO_TRANSLATIONS[lang]?.[src]).toBe(translated);
    });
});

// Dining-card copy contract: the old "always" wording is gone everywhere and the new
// "ever / now and then" wording is translated in all seven languages.
describe('dining card copy', () => {
    const NEW = ['Do you ever eat out or get takeaway?', 'Even now and then counts: cafés, takeaways, nights out', 'Eat out sometimes?'];
    const OLD = ['Do you eat out or order in?', 'Takeaways, cafés, nights out', 'Do you eat out?'];
    it('uses the new source strings and drops the old ones', () => {
        for (const s of NEW) expect(SWIPE_V3_STRINGS).toContain(s);
        for (const s of OLD) expect(SWIPE_V3_STRINGS).not.toContain(s);
        expect(HABIT_CARDS[0].question).toBe(NEW[0]);
        expect(HABIT_CARDS[0].line).toBe(NEW[1]);
        expect(read(`${PLAN}/screens/SwipeV3Screens.tsx`)).toContain(NEW[2].replace('?', '') + '?');
    });
    it.each(NON_ENGLISH)('has no stale keys in %s', lang => {
        for (const s of OLD) expect(SWIPE_V3_TRANSLATIONS[lang]?.[s]).toBeUndefined();
    });
});

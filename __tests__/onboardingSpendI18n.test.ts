/**
 * __tests__/onboardingSpendI18n.test.ts
 *
 * The v6 onboarding copy (spend step, daily-number reveal, D18 rewording) and
 * the 2026-09-24 simplified-onboarding copy (welcome goal picker, generalised
 * money/date questions, shortened save-plan screen) must be translated in
 * every supported non-English language. Source-keyed i18n fails silently (the
 * English key renders), so this guards:
 *   - every source string has a non-empty, different translation in all 7;
 *   - {placeholders} survive verbatim and brand names are never translated;
 *   - the module holds no stray keys;
 *   - each source string is really rendered by one of the owning files (an
 *     edited literal would drop its translation);
 *   - every user-facing literal in the new spend and simplified-onboarding
 *     files is translated, either here or by an existing module;
 *   - no other registered module overrides these translations.
 */
import { readFileSync } from 'node:fs';
import * as ts from 'typescript';
import { join } from 'node:path';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { THREE_FREE_SCANS_UI_STRINGS } from '../constants/i18n/threeFreeScansStrings';
import {
    ONBOARDING_SPEND_TRANSLATIONS,
    ONBOARDING_SPEND_UI_STRINGS,
} from '../constants/i18n/onboardingSpendStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const BRANDS = ['Stash', 'Monzo', 'Starling', 'Revolut', 'Santander'];

const PLAN = 'components/onboarding/plan';
const OWNERS = [
    `${PLAN}/PlanOnboardingFlow.tsx`,
    `${PLAN}/screens/SpendTodayScreen.tsx`,
    `${PLAN}/sheets/SpendReviewSheet.tsx`,
    `${PLAN}/sheets/TypeSpendSheet.tsx`,
    `${PLAN}/screens/MoneyTodayScreen.tsx`,
    `${PLAN}/screens/DateToReachScreen.tsx`,
    `${PLAN}/screens/RevealScreen.tsx`,
    `${PLAN}/screens/SavePlanScreen.tsx`,
    `${PLAN}/screens/PaymentsScreen.tsx`,
    `${PLAN}/sheets/AddUpSheet.tsx`,
    `${PLAN}/sheets/HowSheet.tsx`,
    `${PLAN}/screens/WelcomeScreen.tsx`,
    `${PLAN}/ui/PlanField.tsx`,
    'lib/plan/planBudgetBuilder.ts',
];
/** Files whose every capitalised literal must already be translatable: the
 * spend step files plus the screens simplified on 2026-09-24 (welcome goal
 * picker, generalised money/date questions, and the shortened save-plan
 * screen). */
const NEW_FILES = [
    `${PLAN}/screens/SpendTodayScreen.tsx`,
    `${PLAN}/sheets/SpendReviewSheet.tsx`,
    `${PLAN}/sheets/TypeSpendSheet.tsx`,
    `${PLAN}/screens/WelcomeScreen.tsx`,
    `${PLAN}/screens/MoneyTodayScreen.tsx`,
    `${PLAN}/screens/DateToReachScreen.tsx`,
    `${PLAN}/screens/RevealScreen.tsx`,
    `${PLAN}/screens/SavePlanScreen.tsx`,
    `${PLAN}/ui/PlanField.tsx`,
    `${PLAN}/ui/StepHeader.tsx`,
];

function read(file: string): string {
    return readFileSync(join(__dirname, '..', file), 'utf8');
}

function decodeJsx(value: string): string {
    return value
        .replace(/&apos;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Every string literal and JSX text in a file, decoded as it renders. */
function literals(file: string): string[] {
    const root = ts.createSourceFile(file, read(file), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const found = new Set<string>();
    const visit = (node: ts.Node) => {
        if (ts.isStringLiteralLike(node)) found.add(decodeJsx(node.text));
        else if (ts.isJsxText(node)) {
            const text = decodeJsx(node.getText(root));
            if (text) found.add(text);
        }
        ts.forEachChild(node, visit);
    };
    visit(root);
    return [...found];
}

describe.each(NON_ENGLISH)('onboarding spend copy is translated in %s', lang => {
    const dict = ONBOARDING_SPEND_TRANSLATIONS[lang] ?? {};

    it.each(ONBOARDING_SPEND_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
        for (const brand of BRANDS) if (src.includes(brand)) expect(translated).toContain(brand);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(ONBOARDING_SPEND_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });

    it('is not overridden by another registered module', () => {
        const table = AUTO_TRANSLATIONS[lang] ?? {};
        for (const src of ONBOARDING_SPEND_UI_STRINGS) {
            const registered = table[src];
            if (registered !== undefined) expect({ src, registered }).toEqual({ src, registered: dict[src] });
        }
    });
});

test('the source list has no duplicates', () => {
    expect(new Set(ONBOARDING_SPEND_UI_STRINGS).size).toBe(ONBOARDING_SPEND_UI_STRINGS.length);
});

test('every source string is rendered by one of the owning files', () => {
    const rendered = new Set(OWNERS.flatMap(literals));
    const missing = ONBOARDING_SPEND_UI_STRINGS.filter(src => !rendered.has(src));
    expect(missing).toEqual([]);
});

test('every user-facing literal in the new spend files is translatable', () => {
    const mine = new Set<string>(ONBOARDING_SPEND_UI_STRINGS);
    const translatedEverywhere = (src: string) =>
        NON_ENGLISH.every(lang => typeof AUTO_TRANSLATIONS[lang]?.[src] === 'string');
    for (const file of NEW_FILES) {
        for (const literal of literals(file)) {
            // Copy starts with a capital letter and has a space; paths, style
            // keys, categories and ids do not.
            if (!/^[A-Z]/.test(literal) || !literal.includes(' ')) continue;
            expect({ file, literal, known: mine.has(literal) || translatedEverywhere(literal) })
                .toEqual({ file, literal, known: true });
        }
    }
});

test('the spend step scan problems are the module strings', () => {
    const flow = read(`${PLAN}/PlanOnboardingFlow.tsx`);
    const block = flow.slice(flow.indexOf('const SPEND_SCAN_MESSAGES'), flow.indexOf('} as const;'));
    const messages = [...block.matchAll(/:\s*(['"])(.+?)\1,/g)].map(m => m[2]);
    // pro_required (the guest preview line), pro_required_account (a signed-in
    // account out of scans, 2026-10-14), empty, busy, auth, unreadable, start
    // (the session could not be made, before any picker) and unavailable.
    expect(messages.length).toBe(8);
    // The two used-up lines live in constants/i18n/threeFreeScansStrings.ts.
    const mine = new Set<string>([...ONBOARDING_SPEND_UI_STRINGS, ...THREE_FREE_SCANS_UI_STRINGS]);
    for (const message of messages) expect({ message, known: mine.has(message) }).toEqual({ message, known: true });
});

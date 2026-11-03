/**
 * The vNext onboarding's copy is translated (constants/i18n/onboardingVNextStrings.ts):
 * every source is rendered somewhere, translated in all seven languages with the
 * same placeholders, and every user-facing literal in the new surfaces is
 * translatable (by this module or an existing one). No new button is "Done".
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import ts from 'typescript';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { ONBOARDING_VNEXT_TRANSLATIONS, ONBOARDING_VNEXT_UI_STRINGS } from '../constants/i18n/onboardingVNextStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const PLACEHOLDER = /\{[a-z]+\}/g;
const OWNERS = [
    'components/onboarding/plan/screens/VNextScreens.tsx',
    'components/onboarding/plan/screens/VNextBillsScreen.tsx',
    'components/onboarding/plan/sheets/VNextHowSheet.tsx',
    'components/onboarding/plan/ui/PlanShape.tsx',
    'components/onboarding/plan/ui/StageHeader.tsx',
    'components/onboarding/plan/ui/PlanSoFar.tsx',
    'components/onboarding/plan/screens/SavePlanScreen.tsx',
    'components/onboarding/plan/PlanOnboardingFlow.tsx',
    'lib/plan/planBills.ts',
    'lib/plan/existingAccountNotice.ts',
    'lib/plan/firstUseSource.ts',
    'components/onboarding/plan/ui/SourceChips.tsx',
    'components/plan/FirstMoneyActionCard.tsx',
    'components/plan/ReminderChoiceSheet.tsx',
    'components/plan/PlanHomeRow.tsx',
    'components/scan/ScanAnchorCard.tsx',
    'app/scan-expenses.tsx',
];
/** The new files: every capitalised, multi-word literal in them must translate. */
const NEW_FILES = [
    'components/onboarding/plan/screens/VNextScreens.tsx',
    'components/onboarding/plan/screens/VNextBillsScreen.tsx',
    'components/onboarding/plan/sheets/VNextHowSheet.tsx',
    'components/onboarding/plan/ui/PlanShape.tsx',
    'components/onboarding/plan/ui/StageHeader.tsx',
    'components/onboarding/plan/ui/PlanSoFar.tsx',
    'components/onboarding/plan/ui/PlanCalendar.tsx',
    'components/onboarding/plan/ui/SourceChips.tsx',
    'components/plan/FirstMoneyActionCard.tsx',
    'components/plan/ReminderChoiceSheet.tsx',
    'components/scan/ScanAnchorCard.tsx',
];

function literals(file: string): string[] {
    const source = readFileSync(join(__dirname, '..', file), 'utf8');
    const root = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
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

describe.each(NON_ENGLISH)('vNext copy is translated in %s', (lang) => {
    const dict = ONBOARDING_VNEXT_TRANSLATIONS[lang] ?? {};
    it.each(ONBOARDING_VNEXT_UI_STRINGS)('%s', (src) => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
        // Registered: no later module overrides it.
        expect(AUTO_TRANSLATIONS[lang]?.[src]).toBe(translated);
    });
});

test('the source list has no duplicates', () => {
    expect(new Set(ONBOARDING_VNEXT_UI_STRINGS).size).toBe(ONBOARDING_VNEXT_UI_STRINGS.length);
});

test('every source is rendered by one of the owning files', () => {
    const rendered = new Set(OWNERS.flatMap(literals));
    expect(ONBOARDING_VNEXT_UI_STRINGS.filter((src) => !rendered.has(src))).toEqual([]);
});

test('every user-facing literal in the new files is translatable', () => {
    const translatedEverywhere = (src: string) => NON_ENGLISH.every((lang) => typeof AUTO_TRANSLATIONS[lang]?.[src] === 'string');
    for (const file of NEW_FILES) {
        for (const literal of literals(file)) {
            if (!/^[A-Z{1]/.test(literal) || !literal.includes(' ')) continue;
            expect({ file, literal, known: translatedEverywhere(literal) }).toEqual({ file, literal, known: true });
        }
    }
});

test('no button on the new screens is labelled Done', () => {
    for (const file of NEW_FILES) expect({ file, done: literals(file).includes('Done') }).toEqual({ file, done: false });
});

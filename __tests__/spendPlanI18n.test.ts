/**
 * __tests__/spendPlanI18n.test.ts
 *
 * Every string in constants/i18n/spendPlanStrings.ts (the plan sheet, the comeback
 * sheet, the hero's plan line, the Why-this-number plan row and the over-today toast)
 * must be translated in every supported non-English language, with {placeholders} kept
 * verbatim: they are filled after translation, so a dropped {amount} or {label} renders
 * no value. Source-keyed i18n fails silently (the English key renders), so this is the
 * guard. autoStrings.ts registers the module; this test reads the module itself so it
 * holds before and after.
 *
 * Also pins the sources this feature REUSES instead of redeclaring (the generic words
 * and the Atlas plan card's lines), so a rename over there cannot leave a sheet in
 * English without a failing test, and that the code only asks for sources that exist.
 */
import fs from 'fs';
import path from 'path';

import { ATLAS_ACTION_TRANSLATIONS } from '../constants/i18n/atlasActionStrings';
import { AUTO_TRANSLATIONS } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { SPEND_PLAN_TRANSLATIONS, SPEND_PLAN_UI_STRINGS } from '../constants/i18n/spendPlanStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
const BRANDS = ['Stash', 'Pro', 'App Store', 'Runway'];

describe.each(NON_ENGLISH)('spend plan copy is translated in %s', lang => {
    const dict = SPEND_PLAN_TRANSLATIONS[lang] ?? {};

    it.each(SPEND_PLAN_UI_STRINGS)('%s', source => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
        // Whole words only: "Profile" is not the brand "Pro".
        for (const brand of BRANDS) {
            const word = new RegExp(`\\b${brand}\\b`);
            if (word.test(source)) expect(translated).toMatch(word);
        }
    });

    it('has no keys outside SPEND_PLAN_UI_STRINGS', () => {
        const known = new Set<string>(SPEND_PLAN_UI_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });

    it('is merged into the auto-translator table', () => {
        const rendered = AUTO_TRANSLATIONS[lang] ?? {};
        for (const source of SPEND_PLAN_UI_STRINGS) expect(rendered[source]).toBe(dict[source]);
    });

    // The sources the sheets reuse. They live in the generic tables or in the Atlas
    // plan card's module, so they must already render translated here.
    it.each([
        'Today', 'Tomorrow', 'Yesterday', 'Pick a date', 'Save changes', 'Saving…', 'Close', 'Got it', 'Not now', 'Try again',
        'Plan it', 'Plan {max}', 'The most you can plan is {max}', 'Plans need a payday set.',
        "Plans aren't available while you're making your money last.", "There's no room for a bigger day right now.",
    ])('reuses %s from the shared tables', source => {
        const rendered = AUTO_TRANSLATIONS[lang] ?? {};
        expect(typeof rendered[source]).toBe('string');
        // Dutch writes "Plan" the same way English does.
        if (!(lang === 'nl' && source === 'Plan {max}')) expect(rendered[source]).not.toBe(source);
        // ...and the Atlas module stays the owner of its own lines.
        if (source in (ATLAS_ACTION_TRANSLATIONS[lang] ?? {})) expect(dict[source]).toBeUndefined();
    });
});

describe('spend plan strings module', () => {
    it('declares each source string once', () => {
        expect(new Set(SPEND_PLAN_UI_STRINGS).size).toBe(SPEND_PLAN_UI_STRINGS.length);
    });

    it('never redeclares a string another module owns', () => {
        for (const owned of ['Today', 'Tomorrow', 'Yesterday', 'Pick a date', 'Save changes', 'Saving…', 'Close', 'Got it',
            'Not now', 'Try again', 'Plan it', 'Plan {max}', 'The most you can plan is {max}', 'Plans need a payday set.']) {
            expect(SPEND_PLAN_UI_STRINGS).not.toContain(owned);
        }
    });

    // The five Why-this-number plan-row templates come from lib/safeToSpendBreakdown.ts
    // (BreakdownPlanRow.label): the module must carry every one of them.
    it('carries the five breakdown plan-row labels the engine emits', () => {
        for (const label of ['{label} plan', 'Your plan for today', 'Saving for {day}: {label}', 'Saving for {day}', 'Saving for {count} planned days']) {
            expect(SPEND_PLAN_UI_STRINGS).toContain(label);
            const src = fs.readFileSync(path.join(__dirname, '..', 'lib/safeToSpendBreakdown.ts'), 'utf8');
            expect(src).toContain(`'${label}'`);
        }
    });

    // Every English template the copy helpers translate must be a declared source (or an
    // owned one), so a reworded template cannot silently fall back to English.
    it('declares every template the plan copy asks to translate', () => {
        const files = ['lib/heroPlanLine.ts', 'lib/planCopy.ts', 'components/PlanDaySheet.tsx', 'components/ComebackSheet.tsx', 'components/ExpenseLoggedToast.tsx'];
        const declared = new Set<string>(SPEND_PLAN_UI_STRINGS);
        const owned = new Set([
            'Today', 'Tomorrow', 'Yesterday', 'Pick a date', 'Save changes', 'Saving…', 'Close', 'Got it', 'Not now', 'Try again',
            'Plan it', 'Plan {max}', 'The most you can plan is {max}', 'Plans need a payday set.',
            "Plans aren't available while you're making your money last.", "There's no room for a bigger day right now.",
            // Existing generic sources the code also uses.
            'Cancel', 'Plan a bigger day',
        ]);
        const missing: string[] = [];
        for (const file of files) {
            const src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
            // planTf('...'), translateUiString('...') / translateUiString("..."), and the template arrays in planCopy.
            for (const m of src.matchAll(/(?:planTf|translateUiString)\(\s*(?:\n\s*)?(['"])((?:\\.|(?!\1).)*)\1/g)) {
                const text = m[2].replace(/\\'/g, "'");
                if (!declared.has(text) && !owned.has(text)) missing.push(`${file}: ${text}`);
            }
        }
        expect(missing).toEqual([]);
    });

    // The Atlas plan card names today's plan "Today" in every language, never "Tonight": it is
    // read in the morning too. "Today" is a generic source (already translated), so the Atlas
    // module no longer owns a "Tonight" at all and the card asks for the generic one.
    it('the Atlas plan card says Today, not Tonight, in every language', () => {
        const card = fs.readFileSync(path.join(__dirname, '..', 'components/chat/ActionProposalCard.tsx'), 'utf8');
        expect(card).toMatch(/dayLabel === 'today'\) return translateUiString\('Today'\)/);
        expect(card).not.toMatch(/translateUiString\('Tonight'\)/);
        for (const lang of NON_ENGLISH) {
            expect(ATLAS_ACTION_TRANSLATIONS[lang]?.['Tonight']).toBeUndefined();
            expect(ATLAS_ACTION_TRANSLATIONS[lang]?.['Today']).toBeUndefined();
            const today = AUTO_TRANSLATIONS[lang]?.['Today'];
            expect(typeof today).toBe('string');
            expect(today).not.toBe('Today');
            // Same keys, in every language: nothing was dropped from one table only.
            expect(Object.keys(ATLAS_ACTION_TRANSLATIONS[lang] ?? {})).toEqual(Object.keys(ATLAS_ACTION_TRANSLATIONS.de ?? {}));
        }
    });

    // The one sentence this review adds to the plan sheet is its own: the Atlas card's is about "the card".
    it('"Check and tap again." is a separate source from the Atlas card\'s "Check the card and tap again."', () => {
        expect(SPEND_PLAN_UI_STRINGS).toContain('Your numbers just changed. Check and tap again.');
        expect(SPEND_PLAN_UI_STRINGS).not.toContain('Your numbers just changed. Check the card and tap again.');
    });
});

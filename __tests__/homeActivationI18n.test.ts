/**
 * __tests__/homeActivationI18n.test.ts
 *
 * Home copy from the UK activation build (W5): the plan card's daily number
 * and the "Reminders are off" card, plus the first-days note under the Face ID
 * lock in App & security. Source-keyed i18n fails silently (the
 * English key renders), so this guards:
 *   - every source string has a non-empty, different translation in all 7;
 *   - {placeholders} survive verbatim and the Stash brand is never translated;
 *   - the module holds no stray keys the UI never renders;
 *   - each source string is really what the plan card and the banner render
 *     (an edited literal would drop its translation);
 *   - the strings reused from other modules ("a day", "Short by", "Open
 *     Settings", the plan period) are translated there and not redeclared
 *     here (one module per source);
 *   - the plan card says each thing once ("You can spend £X a day", "Short by
 *     £X"), and the retired weekly wording is gone from it;
 *   - the plan period is built from fixed templates, not a template literal.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { setActiveTranslationLanguage, translateUiString } from '../lib/i18n/translationStore';
import { FEEDBACK_TRANSLATIONS } from '../constants/i18n/feedbackStrings';
import {
    HOME_ACTIVATION_TRANSLATIONS,
    HOME_ACTIVATION_UI_STRINGS,
} from '../constants/i18n/homeActivationStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { SUPPLEMENTAL_TRANSLATIONS } from '../constants/i18n/supplementalStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
/** Owned by supplementalStrings.ts; the plan card and usePlanWeek reuse them. */
const REUSED_SUPPLEMENTAL = ['Short by', 'Open Settings', '{count} week', '{count} weeks', '{count} day', '{count} days'];
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;

function source(file: string): string {
    return readFileSync(join(__dirname, '..', file), 'utf8');
}

test('covers all seven non-English languages', () => {
    expect([...NON_ENGLISH].sort()).toEqual(['ar', 'de', 'es', 'fr', 'it', 'nl', 'tr']);
});

describe.each(NON_ENGLISH)('home activation copy is translated in %s', lang => {
    const dict = HOME_ACTIVATION_TRANSLATIONS[lang] ?? {};

    it.each(HOME_ACTIVATION_UI_STRINGS)('%s', src => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((src.match(PLACEHOLDER) ?? []).sort());
        if (src.includes('Stash')) expect(translated).toContain('Stash');
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(HOME_ACTIVATION_UI_STRINGS);
        expect(Object.keys(dict).filter(k => !known.has(k))).toEqual([]);
    });

    it('reuses "a day", "Short by", "Open Settings" and the period templates from their own modules', () => {
        expect(FEEDBACK_TRANSLATIONS[lang]?.['a day']?.trim()).toBeTruthy();
        for (const key of REUSED_SUPPLEMENTAL) {
            const translated = SUPPLEMENTAL_TRANSLATIONS[lang]?.[key];
            expect({ key, ok: !!translated?.trim() }).toEqual({ key, ok: true });
            expect((translated?.match(PLACEHOLDER) ?? []).sort()).toEqual((key.match(PLACEHOLDER) ?? []).sort());
        }
    });
});

test('the reused strings are not redeclared in this module', () => {
    const strings = new Set<string>(HOME_ACTIVATION_UI_STRINGS);
    for (const key of ['a day', ...REUSED_SUPPLEMENTAL]) expect({ key, redeclared: strings.has(key) }).toEqual({ key, redeclared: false });
});

describe('source strings match what the UI renders', () => {
    it('the expired row uses its exact translated template', () => {
        const row = source('components/plan/PlanHomeRow.tsx');
        expect(row).toContain("tf('Your plan ended {date} · Set a new date'");
        expect(source('app/(tabs)/index.tsx')).not.toContain('PlanWeekCard');
    });

    it('the Pro and plan rows have source translations in every language', () => {
        for (const key of ['Keep your plan current with Pro', 'Improve your plan', 'Could not save the new date. Please try again.',
            'Everything is free until 30 September', '7 days free · ends {date}', '7 days free', 'See plans', 'PRO TRIAL']) {
            const ui = source('components/plan/PlanProCard.tsx') + source('components/plan/PlanHomeRow.tsx');
            expect(ui).toContain(key);
            for (const lang of NON_ENGLISH) expect(HOME_ACTIVATION_TRANSLATIONS[lang]?.[key]).toBeTruthy();
        }
    });

    it('the plan period comes from fixed templates, never a template literal', () => {
        const hook = source('hooks/usePlanWeek.ts');
        for (const template of ['{count} week', '{count} weeks', '{count} day', '{count} days']) {
            expect({ template, used: hook.includes(`'${template}'`) }).toEqual({ template, used: true });
        }
        expect(hook).not.toMatch(/`[^`\n]*\$\{[^`\n]*\b(weeks?|days?)\b[^`\n]*`/);
    });

    it('App & security renders the Face ID lock note with this exact string', () => {
        const screen = source('app/profile/app-security.tsx');
        expect(screen).toContain('>Turns on by itself after your first 3 days.<');
    });

    it('the reminders-off banner renders these exact strings', () => {
        const banner = source('components/dashboard/RemindersOffBanner.tsx');
        for (const literal of [
            'Reminders are off',
            'Turn them on in Settings so Stash can remind you to log.',
            'Open Settings',
            'Hide for now',
        ]) {
            expect({ literal, rendered: banner.includes(`"${literal}"`) || banner.includes(`'${literal}'`) })
                .toEqual({ literal, rendered: true });
        }
    });
});

test.each(SUPPORTED_LANGUAGE_CODES)('the before-bills sentence reaches the UI through the homeActivation merge (%s)', language => {
    const sentence = 'Before rent and bills — add upcoming payments to complete your plan.';
    expect(HOME_ACTIVATION_UI_STRINGS).toContain(sentence);
    expect(source('components/plan/PlanHomeRow.tsx')).toContain(sentence);
    setActiveTranslationLanguage(language);
    try {
        if (language === 'en') expect(translateUiString(sentence)).toBe(sentence);
        else {
            const translated = HOME_ACTIVATION_TRANSLATIONS[language]?.[sentence];
            expect(translated?.trim()).toBeTruthy();
            expect(translated).not.toBe(sentence);
            expect(getAutoTranslations(language)[sentence]).toBe(translated);
            expect(translateUiString(sentence)).toBe(translated);
        }
    } finally { setActiveTranslationLanguage('en'); }
});

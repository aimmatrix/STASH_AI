/**
 * The budget editor's "Build from spending" notes were English template
 * literals, so they never translated. Every note is now built from fixed
 * sources (lib/spendingAudit.ts BUILD_FROM_SPENDING_NOTES) that
 * constants/i18n/budgetNotesStrings.ts translates in all 7 non-English
 * languages; the editor translates each sentence, then fills its tokens.
 */
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { BUDGET_NOTES_TRANSLATIONS, BUDGET_NOTES_UI_STRINGS } from '../constants/i18n/budgetNotesStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import {
    auditFromCategoryAverages,
    buildBudgetFromAudit,
    BUILD_CONFIDENCE_LABELS,
    BUILD_FROM_SPENDING_NOTES,
    fillBuildNote,
} from '../lib/spendingAudit';
import { BUDGET_PLAN_NOTES } from '../lib/budgetPlanNotes';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en');
const PLACEHOLDER = /\{[a-zA-Z_]+\}/g;
// Review 2026-10-30: the plan's own sentences (lib/budgetPlan.ts) and the
// editor's preview lines are translated in the same module.
const EDITOR_SOURCES = [
    'No changes suggested from the information available.',
    'Check before saving',
    'How this was worked out',
    'Bills, income and evidence behind these suggestions',
    'Essentials and bills in this plan',
    'Checking your spending, bills and balances…',
    'Suggestions need internet. You can still type limits.',
];
const LIB_SOURCES = [
    ...Object.values(BUILD_FROM_SPENDING_NOTES),
    ...Object.values(BUILD_CONFIDENCE_LABELS),
    ...Object.values(BUDGET_PLAN_NOTES),
    ...EDITOR_SOURCES,
];

/** One build per advice branch. */
const BUILDS = {
    trimToSave: buildBudgetFromAudit(auditFromCategoryAverages([
        { category: 'Housing', monthly_average: 500 },
        { category: 'Shopping', monthly_average: 600 },
    ], { income: 1100, monthsCovered: 3 }), { currencySymbol: '£' }),
    trimOverspend: buildBudgetFromAudit(auditFromCategoryAverages([
        { category: 'Housing', monthly_average: 700 },
        { category: 'Shopping', monthly_average: 500 },
    ], { income: 1000, monthsCovered: 3 }), { currencySymbol: '£' }),
    overIncome: buildBudgetFromAudit(auditFromCategoryAverages([
        { category: 'Housing', monthly_average: 900 },
        { category: 'Subscriptions', monthly_average: 50 },
    ], { income: 1000, monthsCovered: 1 }), { currencySymbol: '£', committedMonthly: { Subscriptions: 200 } }),
    noIncome: buildBudgetFromAudit(auditFromCategoryAverages([
        { category: 'Food', monthly_average: 200 },
    ], { monthsCovered: 2 }), { currencySymbol: '£' }),
    fits: buildBudgetFromAudit(auditFromCategoryAverages([
        { category: 'Food', monthly_average: 200 },
    ], { income: 2000, monthsCovered: 2 }), { currencySymbol: '£' }),
    // Against a saved plan (keepSavedLimits): what changed, or that it was kept.
    raisedBySubscriptions: buildBudgetFromAudit(auditFromCategoryAverages([
        { category: 'Food', monthly_average: 200 },
        { category: 'Subscriptions', monthly_average: 100 },
    ], { income: 2000, monthsCovered: 3 }), {
        currencySymbol: '£', currentBudgets: { Food: 300, Subscriptions: 100 }, committedMonthly: { Subscriptions: 130 }, keepSavedLimits: true,
    }),
    raisedToMatchSpend: buildBudgetFromAudit(auditFromCategoryAverages([
        { category: 'Food', monthly_average: 400 },
    ], { income: 2000, monthsCovered: 3 }), { currencySymbol: '£', currentBudgets: { Food: 300 }, keepSavedLimits: true }),
    keptLimits: buildBudgetFromAudit(auditFromCategoryAverages([
        { category: 'Food', monthly_average: 200 },
    ], { income: 2000, monthsCovered: 3 }), { currencySymbol: '£', currentBudgets: { Food: 300 }, keepSavedLimits: true }),
};

describe('build from spending notes: sources', () => {
    it('the module translates every sentence the build and the editor can show', () => {
        expect([...BUDGET_NOTES_UI_STRINGS]).toEqual(expect.arrayContaining(LIB_SOURCES));
    });

    it('declares each source once', () => {
        expect(new Set(BUDGET_NOTES_UI_STRINGS).size).toBe(BUDGET_NOTES_UI_STRINGS.length);
    });

    it('English fill is the advice string the rest of the app reads', () => {
        for (const build of Object.values(BUILDS)) {
            expect(fillBuildNote(build.adviceParts)).toBe(build.advice);
            expect(build.advice).not.toMatch(PLACEHOLDER);
        }
    });

    it('covers each advice branch', () => {
        const N = BUILD_FROM_SPENDING_NOTES;
        const used = (b: keyof typeof BUILDS) => BUILDS[b].adviceParts.map(p => p.text);
        expect(used('trimToSave')).toEqual(expect.arrayContaining([N.trimToSave, N.firstStep]));
        expect(used('trimOverspend')).toContain(N.trimOverspend);
        expect(used('overIncome')).toEqual([N.builtFromOneMonth, N.overIncome]);
        expect(used('noIncome')).toContain(N.noIncome);
        expect(used('fits')).toContain(N.fits);
        expect(used('raisedBySubscriptions')).toContain(N.raisedBySubscriptions);
        expect(used('raisedToMatchSpend')).toContain(N.raisedToMatchSpend);
        expect(used('keptLimits')).toContain(N.keptLimits);
    });
});

describe.each(NON_ENGLISH)('build from spending notes in %s', lang => {
    const dict = BUDGET_NOTES_TRANSLATIONS[lang] ?? ({} as Record<string, string>);
    const table = getAutoTranslations(lang);

    it.each(BUDGET_NOTES_UI_STRINGS)('%s', source => {
        const translated = dict[source];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(source);
        expect((translated.match(PLACEHOLDER) ?? []).sort()).toEqual((source.match(PLACEHOLDER) ?? []).sort());
        // Wired into autoStrings, and no later module overrides it.
        expect(table[source]).toBe(translated);
    });

    it('has no keys outside BUDGET_NOTES_UI_STRINGS', () => {
        const known = new Set<string>(BUDGET_NOTES_UI_STRINGS);
        expect(Object.keys(dict).filter(key => !known.has(key))).toEqual([]);
    });

    it.each(Object.keys(BUILDS) as (keyof typeof BUILDS)[])('a %s note reads fully translated, tokens filled', branch => {
        const translate = (source: string) => table[source] ?? source;
        const note = fillBuildNote(BUILDS[branch].adviceParts, translate);
        expect(note).not.toMatch(PLACEHOLDER);
        for (const part of BUILDS[branch].adviceParts) expect(note).not.toContain(part.text.split('{')[0].trim() || part.text);
        for (const category of BUILDS[branch].adviceParts.flatMap(p => Object.values(p.sourceTokens ?? {}))) {
            expect(note).toContain(translate(category));
        }
        if (branch !== 'noIncome') expect(note).toMatch(/£\d/);
    });
});

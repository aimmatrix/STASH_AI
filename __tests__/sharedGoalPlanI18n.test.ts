/**
 * constants/i18n/sharedGoalPlanStrings.ts: the shared goal planning copy is
 * translated in every non-English app language. Source-keyed i18n fails
 * silently (the English key renders), so this checks the module, the merged
 * table the app reads, and that every source is still rendered by the shared
 * plan UI.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getAutoTranslations } from '../constants/i18n/autoStrings';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { SHARED_GOAL_PLAN_TRANSLATIONS, SHARED_GOAL_PLAN_UI_STRINGS } from '../constants/i18n/sharedGoalPlanStrings';

const NON_ENGLISH = SUPPORTED_LANGUAGE_CODES.filter((c) => c !== 'en');
const tokens = (s: string) => (s.match(/\{[a-z]+\}/g) ?? []).sort();
const read = (file: string) => readFileSync(join(__dirname, '..', file), 'utf8');

const UI_FILES = [
    'lib/sharedGoalPlan/view.ts',
    'components/sharedGoalPlan/SharedPlanSheet.tsx',
    'components/sharedGoalPlan/SharedPlanSummary.tsx',
    'app/(tabs)/goals/[id].tsx',
    'app/goal-chat/[id].tsx',
    'components/GoalProgressCard.tsx',
];
const uiSource = UI_FILES.map(read).join('\n');

describe.each(NON_ENGLISH)('shared goal plan copy is translated in %s', (lang) => {
    const dict = SHARED_GOAL_PLAN_TRANSLATIONS[lang] ?? {};

    it.each(SHARED_GOAL_PLAN_UI_STRINGS)('%s', (src) => {
        const translated = dict[src];
        expect(typeof translated).toBe('string');
        expect(translated.trim().length).toBeGreaterThan(0);
        expect(translated).not.toBe(src);
        expect(tokens(translated)).toEqual(tokens(src));
        if (/\bAtlas\b/.test(src)) expect(translated).toContain('Atlas');
        // Reaches the app through the merged table, not just this module.
        expect(getAutoTranslations(lang)[src]).toBe(translated);
    });

    it('has no keys outside the source list', () => {
        const known = new Set<string>(SHARED_GOAL_PLAN_UI_STRINGS);
        expect(Object.keys(dict).filter((k) => !known.has(k))).toEqual([]);
    });
});

describe('the source list matches what the UI renders', () => {
    it('every source string appears in a shared goal plan UI file', () => {
        const unused = SHARED_GOAL_PLAN_UI_STRINGS.filter((s) => !uiSource.includes(s));
        expect(unused).toEqual([]);
    });

    it('is wired into autoStrings after the goal coach module', () => {
        const auto = read('constants/i18n/autoStrings.ts');
        expect(auto).toContain("import { SHARED_GOAL_PLAN_TRANSLATIONS } from './sharedGoalPlanStrings';");
        const coach = auto.indexOf('Object.assign(table, GOAL_COACH_TRANSLATIONS[code]);');
        const shared = auto.indexOf('Object.assign(table, SHARED_GOAL_PLAN_TRANSLATIONS[code]);');
        expect(coach).toBeGreaterThan(-1);
        expect(shared).toBeGreaterThan(coach);
    });

    it('the generic sources the shared plan UI reuses are translated everywhere', () => {
        const reused = ['You', 'Member', 'Back', 'Close', 'Review', 'Keep it', 'Your money', 'First one', 'No contribution recorded since {date}', '{amount} planned for today'];
        for (const lang of NON_ENGLISH) {
            const table = getAutoTranslations(lang);
            expect({ lang, missing: reused.filter((s) => !table[s]?.trim()) }).toEqual({ lang, missing: [] });
        }
    });
});

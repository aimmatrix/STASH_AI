// How the plan surfaces are wired into the app (2026-10-01). The sheets and the hero line
// each have their own behaviour tests; this pins the seams that no render test of one file
// can see: where the sheets are mounted, what a tap on the hero line opens, that the
// comeback is closed only AFTER its morning, and the check-in's hand-off to Quick Expense.
// Source scans, like heroSurfaceWiring.test.ts.

import fs from 'fs';
import path from 'path';

const read = (rel: string) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');
/** Drop block and line comments (leaving `://` in URLs alone). */
const code = (rel: string) => read(rel).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

describe('the two sheets are mounted once, inside the vault gate', () => {
    const layout = code('app/_layout.tsx');

    it('PlanDaySheet and ComebackSheet render in VaultGatedEntryModals, suspended while the vault is locked', () => {
        const gated = layout.slice(layout.indexOf('export function VaultGatedEntryModals'), layout.indexOf('function RootLayoutNav'));
        expect(gated).toMatch(/<PlanDaySheet suspended=\{!unlocked\} \/>/);
        expect(gated).toMatch(/<ComebackSheet suspended=\{!unlocked\} \/>/);
    });

    it('and nowhere else in the layout', () => {
        expect((layout.match(/<PlanDaySheet\b/g) ?? []).length).toBe(1);
        expect((layout.match(/<ComebackSheet\b/g) ?? []).length).toBe(1);
    });
});

describe('the hero line on the dashboard', () => {
    const index = code('app/(tabs)/index.tsx');

    it('is built by heroPlanLine from the dashboard data, and never under a runway hero', () => {
        expect(index).toMatch(/heroPlanLine\(\{[\s\S]*?planDetail: data\.planDetail,[\s\S]*?activeComeback: data\.activeComeback,[\s\S]*?yesterdayBigDay: data\.yesterdayBigDay,/);
        expect(index).toMatch(/!data \|\| activeRunwayState \|\| runwayUnavailable\s*\?\s*null/);
        expect(index).toMatch(/planLine=\{planFigure \|\| allowanceUnavailable \? null : planLine\}/);
        expect(index).toMatch(/onPlanLinePress=\{handlePlanLinePress\}/);
    });

    it('a tap opens the right sheet: comeback (with its view), plan (with its id) or the check-in', () => {
        const handler = index.slice(index.indexOf('const handlePlanLinePress'), index.indexOf('const closedComebacksRef'));
        expect(handler).toMatch(/line\.target === 'comeback'[\s\S]*?requestComebackSheet\(\{ source: 'hero', view: line\.view \}\)/);
        expect(handler).toMatch(/line\.target === 'plan'[\s\S]*?requestPlanDaySheet\(\{ source: 'hero', planId: line\.planId \}\)/);
        expect(handler).toMatch(/line\.target === 'checkin'/);
    });

    it('the check-in opens Quick Expense on YESTERDAY with the plan label as the note, and counts the open', () => {
        const handler = index.slice(index.indexOf('const handlePlanLinePress'), index.indexOf('const closedComebacksRef'));
        expect(handler).toMatch(/Analytics\.planDayCheckinOpened\(\)/);
        expect(handler).toMatch(/setQuickExpensePrefill\(\{ yesterday: true, \.\.\.\(line\.label \? \{ description: line\.label \} : \{\}\) \}\)/);
        expect(handler).toMatch(/requestQuickExpenseOpen\(\{ entry: 'plan_checkin' \}\)/);
    });

    it('closes a finished comeback only AFTER its morning, once per comeback, never from a stale snapshot', () => {
        const start = index.indexOf('const closedComebacksRef');
        const block = index.slice(start, index.indexOf('const [whySheetOpen', start));
        expect(block).toMatch(/finishedProgress\.finished\s*&&\s*!finishedProgress\.finishedYesterday\s*&&\s*!data\?\.heroStale/);
        expect(block).toMatch(/closedComebacksRef\.current\.has\(finishedComeback\.id\)/);
        // The tally rides along only when it was really counted (a replay without the comeback's
        // earlier days withholds it: no made-up "0 of 13" in analytics).
        expect(block).toMatch(/markSpendPlanDone\(\s*finishedComeback\.id,\s*finishedProgress\.tallyKnown === false \? undefined : \{ kept: finishedProgress\.kept, total: finishedProgress\.totalDays \}/);
    });

    it('offers "Plan a bigger day" in the Why-this-number sheet only where plans are supported', () => {
        expect(index).toMatch(/plansSupported=\{!!data\?\.planDetail\?\.supported && !activeRunwayState && !runwayUnavailable/);
    });
});

describe('what the hero line is allowed to say', () => {
    it('heroPlanLine stays free of the safe-to-spend engine (BalanceHeader\'s tests must not need it)', () => {
        const hero = code('lib/heroPlanLine.ts');
        expect(hero).not.toMatch(/from '\.\/safeToSpend'/);
        // Types only from spendPlans: no runtime import of the engine through it either.
        expect(code('lib/heroPlanLine.ts')).toMatch(/import type \{[^}]*\} from '\.\/spendPlans'/);
        expect(code('lib/heroPlanLine.ts')).not.toMatch(/^import \{[^}]*\} from '\.\/spendPlans'/m);
        expect(code('components/BalanceHeader.tsx')).toMatch(/import type \{ HeroPlanLine \} from '\.\.\/lib\/heroPlanLine'/);
    });

    it('the plan surfaces reach the engine only through the shared loader, never by name', () => {
        for (const file of ['components/PlanDaySheet.tsx', 'components/ComebackSheet.tsx', 'components/ExpenseLoggedToast.tsx', 'lib/planSheetState.ts', 'lib/heroPlanLine.ts', 'lib/planCopy.ts']) {
            expect(code(file)).not.toMatch(/\bderiveSafeToSpend\b/);
        }
        expect(code('lib/planSheetState.ts')).toMatch(/\bloadSafeToSpendInputs\(/);
        expect(code('lib/planSheetState.ts')).toMatch(/\bcomputeSafeToSpend\(/);
    });
});

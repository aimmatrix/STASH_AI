// __tests__/goalPriority.test.ts
//
// Priority is only worth having if it changes behaviour, so these tests pin the
// four consequences: resolution (owned column vs per-viewer pref), ordering,
// spare-money routing, and the nudge cadence + deadline-risk gate.

import {
    assessGoalPace,
    coerceGoalPriority,
    compareGoalsByPriority,
    compareGoalsForDisplay,
    goalNudgeIntervalDays,
    pickSpareMoneyGoal,
    priorityStorageFor,
    resolveGoalPriority,
    shouldNudgeGoal,
    sortGoalsByPriority,
    sortGoalsForDisplay,
    type GoalPriority,
} from '../lib/goalPriority';

const DAY = 24 * 60 * 60 * 1000;

function goal(overrides: Partial<{
    id: string;
    priority: string | null;
    is_shared: boolean;
    target_amount: number;
    current_amount: number;
    target_date: string | null;
}> = {}) {
    return {
        id: 'g1',
        priority: 'medium' as string | null,
        is_shared: false,
        target_amount: 100,
        current_amount: 0,
        target_date: null as string | null,
        ...overrides,
    };
}

describe('resolveGoalPriority', () => {
    it('reads the column for owned, non-shared goals', () => {
        expect(resolveGoalPriority(goal({ priority: 'high' }))).toBe('high');
    });

    it('prefers the viewer pref for shared goals', () => {
        const prefs = new Map<string, GoalPriority>([['g1', 'low']]);
        expect(resolveGoalPriority(goal({ is_shared: true, priority: 'high' }), prefs)).toBe('low');
    });

    it('ignores the viewer pref for a goal that is NOT shared', () => {
        // A pref row left behind after a goal was converted back to personal
        // must not silently override the owner's own column.
        const prefs = new Map<string, GoalPriority>([['g1', 'low']]);
        expect(resolveGoalPriority(goal({ is_shared: false, priority: 'high' }), prefs)).toBe('high');
    });

    it('falls back to the shared row when the viewer has no pref yet', () => {
        expect(resolveGoalPriority(goal({ is_shared: true, priority: 'high' }), new Map())).toBe('high');
    });

    it('degrades anything unrecognised to medium', () => {
        expect(resolveGoalPriority(goal({ priority: null }))).toBe('medium');
        expect(resolveGoalPriority(goal({ priority: 'urgent' }))).toBe('medium');
        expect(coerceGoalPriority(undefined)).toBe('medium');
    });

    it('routes writes to the right table', () => {
        expect(priorityStorageFor(goal({ is_shared: true }))).toBe('member_prefs');
        expect(priorityStorageFor(goal({ is_shared: false }))).toBe('goal_row');
    });
});

describe('ordering', () => {
    it('sorts high → medium → low', () => {
        expect(compareGoalsByPriority('high', 'low')).toBeLessThan(0);
        expect(compareGoalsByPriority('low', 'medium')).toBeGreaterThan(0);
        expect(compareGoalsByPriority('medium', 'medium')).toBe(0);
    });

    it('preserves the incoming order inside a band (stable)', () => {
        const sorted = sortGoalsByPriority([
            goal({ id: 'm1', priority: 'medium' }),
            goal({ id: 'l1', priority: 'low' }),
            goal({ id: 'm2', priority: 'medium' }),
            goal({ id: 'h1', priority: 'high' }),
            goal({ id: 'm3', priority: 'medium' }),
        ]);
        expect(sorted.map((g) => g.id)).toEqual(['h1', 'm1', 'm2', 'm3', 'l1']);
    });
});

describe('compareGoalsForDisplay — the one display order', () => {
    const ids = (list: (ReturnType<typeof goal> & { is_top_goal?: boolean })[]) => sortGoalsForDisplay(list).map((g) => g.id);

    it('orders by band first, then nearest date, dated before undated', () => {
        expect(ids([
            goal({ id: 'low-soon', priority: 'low', target_date: '2026-10-01' }),
            goal({ id: 'med-later', priority: 'medium', target_date: '2027-03-01' }),
            goal({ id: 'med-undated', priority: 'medium' }),
            goal({ id: 'med-soon', priority: 'medium', target_date: '2026-10-05' }),
            goal({ id: 'high-undated', priority: 'high' }),
            goal({ id: 'high-dated', priority: 'high', target_date: '2026-12-01' }),
        ])).toEqual(['high-dated', 'high-undated', 'med-soon', 'med-later', 'med-undated', 'low-soon']);
    });

    it('regression: an undated HIGH goal beats a MEDIUM goal due next week', () => {
        const mediumNextWeek = goal({ id: 'medium-next-week', priority: 'medium', target_date: '2026-10-06' });
        const highUndated = goal({ id: 'high-undated', priority: 'high' });
        expect(ids([mediumNextWeek, highUndated])).toEqual(['high-undated', 'medium-next-week']);
        expect(ids([highUndated, mediumNextWeek])).toEqual(['high-undated', 'medium-next-week']);
    });

    it('the list and the dashboard pick agree (both take the head of the same order)', () => {
        const goals = [
            goal({ id: 'medium-next-week', priority: 'medium', target_date: '2026-10-06' }),
            goal({ id: 'high-undated', priority: 'high' }),
            goal({ id: 'low', priority: 'low', target_date: '2026-10-01' }),
        ];
        const listHead = [...goals].sort((a, b) => compareGoalsForDisplay(a, b))[0];
        const dashboardHead = goals.filter((g) => g.id !== 'low').sort((a, b) => compareGoalsForDisplay(a, b))[0];
        expect(dashboardHead.id).toBe(listHead.id);
        expect(listHead.id).toBe('high-undated');
    });

    it('uses the star only after band and date, and never lets it jump a band', () => {
        expect(ids([
            goal({ id: 'plain', priority: 'medium' }),
            { ...goal({ id: 'starred', priority: 'medium' }), is_top_goal: true },
        ])).toEqual(['starred', 'plain']);
        expect(ids([
            { ...goal({ id: 'starred-medium', priority: 'medium' }), is_top_goal: true },
            goal({ id: 'high', priority: 'high' }),
        ])).toEqual(['high', 'starred-medium']);
        // Same band, different dates: the date wins over the star.
        expect(ids([
            { ...goal({ id: 'starred-later', priority: 'medium', target_date: '2027-01-01' }), is_top_goal: true },
            goal({ id: 'sooner', priority: 'medium', target_date: '2026-10-01' }),
        ])).toEqual(['sooner', 'starred-later']);
    });

    it('is stable: full ties keep the incoming order', () => {
        expect(ids([
            goal({ id: 'a' }), goal({ id: 'b' }), goal({ id: 'c' }),
        ])).toEqual(['a', 'b', 'c']);
    });

    it('reads a shared goal from the viewer prefs', () => {
        const prefs = new Map<string, GoalPriority>([['s', 'high']]);
        const shared = goal({ id: 's', is_shared: true, priority: 'low' });
        const own = goal({ id: 'o', priority: 'medium' });
        expect(sortGoalsForDisplay([own, shared], prefs).map((g) => g.id)).toEqual(['s', 'o']);
    });

    it('orders a context payload that carries no ids (already-resolved priority)', () => {
        const rows = [
            { name: 'later', priority: 'medium', target_date: '2027-01-01' },
            { name: 'sooner', priority: 'medium', target_date: '2026-10-01' },
            { name: 'high', priority: 'high' },
        ];
        expect(sortGoalsForDisplay(rows).map((r) => r.name)).toEqual(['high', 'sooner', 'later']);
    });
});

describe('pickSpareMoneyGoal', () => {
    it('picks the HIGH goal even when a lower-priority goal is due sooner', () => {
        const soon = goal({ id: 'medium-soon', priority: 'medium', target_date: '2026-08-01' });
        const high = goal({ id: 'high-later', priority: 'high', target_date: '2027-01-01' });

        expect(pickSpareMoneyGoal([soon, high])?.id).toBe('high-later');
    });

    it('breaks a HIGH tie on the nearest deadline', () => {
        const later = goal({ id: 'later', priority: 'high', target_date: '2027-01-01' });
        const sooner = goal({ id: 'sooner', priority: 'high', target_date: '2026-09-01' });

        expect(pickSpareMoneyGoal([later, sooner])?.id).toBe('sooner');
    });

    it('prefers a dated HIGH goal over an undated one', () => {
        const undated = goal({ id: 'undated', priority: 'high' });
        const dated = goal({ id: 'dated', priority: 'high', target_date: '2027-01-01' });

        expect(pickSpareMoneyGoal([undated, dated])?.id).toBe('dated');
    });

    it('falls back to the goal closest to done when neither is dated', () => {
        const far = goal({ id: 'far', priority: 'high', target_amount: 500, current_amount: 10 });
        const near = goal({ id: 'near', priority: 'high', target_amount: 500, current_amount: 480 });

        expect(pickSpareMoneyGoal([far, near])?.id).toBe('near');
    });

    it('skips fully funded goals and returns null when nothing is underfunded', () => {
        const funded = goal({ id: 'funded', priority: 'high', target_amount: 100, current_amount: 100 });
        const open = goal({ id: 'open', priority: 'low', target_amount: 100, current_amount: 5 });

        expect(pickSpareMoneyGoal([funded, open])?.id).toBe('open');
        expect(pickSpareMoneyGoal([funded])).toBeNull();
        expect(pickSpareMoneyGoal([])).toBeNull();
    });

    it('resolves shared-goal priority through the viewer prefs', () => {
        const prefs = new Map<string, GoalPriority>([['shared', 'high']]);
        const shared = goal({ id: 'shared', is_shared: true, priority: 'low', current_amount: 1 });
        const owned = goal({ id: 'owned', priority: 'medium', current_amount: 1 });

        expect(pickSpareMoneyGoal([owned, shared], prefs)?.id).toBe('shared');
    });
});

describe('nudge cadence', () => {
    const now = new Date('2026-07-28T12:00:00Z');

    it('encodes weekly / monthly / never', () => {
        expect(goalNudgeIntervalDays('high')).toBe(7);
        expect(goalNudgeIntervalDays('medium')).toBe(30);
        expect(goalNudgeIntervalDays('low')).toBeNull();
    });

    it('never prompts about a LOW goal, even if it has never been nudged', () => {
        expect(shouldNudgeGoal({ priority: 'low', lastNudgedAt: null, now })).toBe(false);
    });

    it('allows a HIGH goal weekly but not sooner', () => {
        const sixDaysAgo = new Date(now.getTime() - 6 * DAY).toISOString();
        const eightDaysAgo = new Date(now.getTime() - 8 * DAY).toISOString();

        expect(shouldNudgeGoal({ priority: 'high', lastNudgedAt: sixDaysAgo, now })).toBe(false);
        expect(shouldNudgeGoal({ priority: 'high', lastNudgedAt: eightDaysAgo, now })).toBe(true);
    });

    it('holds a MEDIUM goal to monthly', () => {
        const tenDaysAgo = new Date(now.getTime() - 10 * DAY).toISOString();
        const fortyDaysAgo = new Date(now.getTime() - 40 * DAY).toISOString();

        expect(shouldNudgeGoal({ priority: 'medium', lastNudgedAt: tenDaysAgo, now })).toBe(false);
        expect(shouldNudgeGoal({ priority: 'medium', lastNudgedAt: fortyDaysAgo, now })).toBe(true);
    });

    it('treats a never-nudged or unparseable stamp as eligible', () => {
        expect(shouldNudgeGoal({ priority: 'high', lastNudgedAt: null, now })).toBe(true);
        expect(shouldNudgeGoal({ priority: 'high', lastNudgedAt: 'not-a-date', now })).toBe(true);
    });
});

describe('assessGoalPace', () => {
    const now = new Date('2026-07-28T12:00:00Z');
    // 10 weeks out, £500 still to save → £50/week needed.
    const tenWeeksOut = new Date(now.getTime() + 70 * DAY).toISOString();

    const paceGoal = (over: Partial<{ priority: string; recentWeeklyRate: number; target_date: string | null }> = {}) => ({
        ...goal({ priority: 'high', target_amount: 500, current_amount: 0, target_date: tenWeeksOut }),
        recentWeeklyRate: 25,
        ...over,
    });

    it('flags a HIGH goal that will land late and quantifies the gap', () => {
        // £25/week against £50/week needed → 20 weeks to finish, 10 late.
        const risk = assessGoalPace(paceGoal(), undefined, now);
        expect(risk).not.toBeNull();
        expect(risk!.weeksLate).toBe(10);
        expect(risk!.requiredPerWeek).toBeCloseTo(50);
        expect(risk!.shortfallPerWeek).toBeCloseTo(25);
    });

    it('stays silent for medium and low goals no matter how far behind', () => {
        expect(assessGoalPace(paceGoal({ priority: 'medium' }), undefined, now)).toBeNull();
        expect(assessGoalPace(paceGoal({ priority: 'low' }), undefined, now)).toBeNull();
    });

    it('stays silent when the current pace is enough', () => {
        expect(assessGoalPace(paceGoal({ recentWeeklyRate: 60 }), undefined, now)).toBeNull();
    });

    it('stays silent without a deadline, a pace, or when already overdue', () => {
        expect(assessGoalPace(paceGoal({ target_date: null }), undefined, now)).toBeNull();
        expect(assessGoalPace(paceGoal({ recentWeeklyRate: 0 }), undefined, now)).toBeNull();
        expect(assessGoalPace(
            paceGoal({ target_date: new Date(now.getTime() - 7 * DAY).toISOString() }),
            undefined,
            now,
        )).toBeNull();
    });

    it('stays silent for a funded goal', () => {
        const funded = { ...paceGoal(), current_amount: 500 };
        expect(assessGoalPace(funded, undefined, now)).toBeNull();
    });
});

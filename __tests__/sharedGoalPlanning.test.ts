/**
 * lib/sharedGoalPlan/planning.ts — the shared goal plan is arithmetic, not a
 * model's guess. Covers the fulfilment rule (partial / extra / early / late /
 * withdrawn / revised), mixed cadences, month-ends, leap days, DST, rosters,
 * undated and completed goals, and the equal-split example staying an example.
 */
import {
    buildGroupPlan,
    dedupeRoster,
    equalSplitExample,
    memberProgress,
    withViewerCommitment,
    type GroupPlanInput,
    type SharedCommitment,
} from '../lib/sharedGoalPlan/planning';

const TODAY = '2026-10-09'; // a Friday

const roster3 = dedupeRoster([
    { user_id: 'a', is_creator: true },
    { user_id: 'b' },
    { user_id: 'c' },
]);

function weekly(userId: string, amount: number, first = TODAY, acceptedAt = '2026-10-08T12:00:00Z'): SharedCommitment {
    return { userId, amount, currency: 'GBP', cadence: 'weekly', firstDueDate: first, revision: 1, acceptedAt };
}

function input(over: Partial<GroupPlanInput> = {}): GroupPlanInput {
    return {
        goal: { target_amount: 600, current_amount: 360, target_date: '2026-11-13', currency: 'GBP' },
        roster: roster3,
        commitments: [],
        activity: [],
        todayKey: TODAY,
        ...over,
    };
}

describe('the synthetic example from the brief', () => {
    // £240 left, six weekly dates left (9 Oct … 13 Nov), £30 a week agreed.
    const plan = buildGroupPlan(input({ commitments: [weekly('a', 10), weekly('b', 10), weekly('c', 10)] }));

    it('projects £180 by the date and a £60 gap', () => {
        expect(plan.remainingMinor).toBe(24000);
        expect(plan.roundsByDeadline).toBe(6);
        expect(plan.projectedByDeadlineMinor).toBe(18000);
        expect(plan.gapMinor).toBe(6000);
        expect(plan.status).toBe('gap');
    });

    it('takes eight weekly contributions to fund the rest, finishing on a real date', () => {
        expect(plan.roundsToFinish).toBe(8);
        expect(plan.completionKey).toBe('2026-11-27');
        expect(plan.uniformCadence).toBe('weekly');
        expect(plan.perCadence).toEqual([{ cadence: 'weekly', minor: 3000 }]);
    });

    it('never adds a promise to the saved balance', () => {
        expect(plan.savedMinor).toBe(36000);
    });
});

describe('unequal and mixed-cadence commitments', () => {
    it('combines weekly, fortnightly and monthly on their actual dates', () => {
        const plan = buildGroupPlan(input({
            goal: { target_amount: 1000, current_amount: 0, target_date: '2026-12-31', currency: 'GBP' },
            commitments: [
                weekly('a', 25),
                { userId: 'b', amount: 40, currency: 'GBP', cadence: 'fortnightly', firstDueDate: '2026-10-16', revision: 1, acceptedAt: '2026-10-08T00:00:00Z' },
                { userId: 'c', amount: 100, currency: 'GBP', cadence: 'monthly', firstDueDate: '2026-10-31', revision: 1, acceptedAt: '2026-10-08T00:00:00Z' },
            ],
        }));
        // weekly 9 Oct..25 Dec = 12 × 25 = 300; fortnightly 16 Oct..25 Dec = 6 × 40 = 240;
        // monthly 31 Oct, 30 Nov, 31 Dec = 3 × 100 = 300. Total 840 → gap 160.
        expect(plan.projectedByDeadlineMinor).toBe(84000);
        expect(plan.gapMinor).toBe(16000);
        expect(plan.uniformCadence).toBeNull();
        expect(plan.roundsToFinish).toBeNull(); // mixed schedules: only a date is honest
        expect(plan.completionKey).not.toBeNull();
        expect(plan.perCadence.map((p) => p.cadence)).toEqual(['weekly', 'fortnightly', 'monthly']);
    });

    it('a month is not four weeks: 31 Jan → 28 Feb → 31 Mar, and 29 Feb in a leap year', () => {
        const c: SharedCommitment = { userId: 'a', amount: 50, currency: 'GBP', cadence: 'monthly', firstDueDate: '2027-01-31', revision: 1, acceptedAt: '2026-10-08T00:00:00Z' };
        const plan = buildGroupPlan(input({
            todayKey: '2027-01-01',
            goal: { target_amount: 150, current_amount: 0, target_date: '2027-03-31', currency: 'GBP' },
            roster: dedupeRoster([{ user_id: 'a', is_creator: true }]),
            commitments: [c],
        }));
        expect(plan.completionKey).toBe('2027-03-31');
        expect(plan.gapMinor).toBe(0);
        const leap = buildGroupPlan(input({
            todayKey: '2028-01-01',
            goal: { target_amount: 100, current_amount: 0, target_date: null, currency: 'GBP' },
            roster: dedupeRoster([{ user_id: 'a', is_creator: true }]),
            commitments: [{ ...c, firstDueDate: '2028-01-31' }],
        }));
        expect(leap.completionKey).toBe('2028-02-29');
        expect(leap.status).toBe('undated');
    });

    it('keeps exact minor units for OMR (3 decimals)', () => {
        const plan = buildGroupPlan(input({
            goal: { target_amount: 1.5, current_amount: 0, target_date: null, currency: 'OMR' },
            roster: dedupeRoster([{ user_id: 'a', is_creator: true }]),
            commitments: [{ ...weekly('a', 0.333), currency: 'OMR' }],
        }));
        expect(plan.remainingMinor).toBe(1500);
        expect(plan.roundsToFinish).toBe(5); // 4 × 0.333 = 1.332, the 5th finishes it
    });
});

describe('fulfilment: recorded contributions cover planned dates, never twice', () => {
    const c = weekly('a', 20, '2026-10-02', '2026-10-01T09:00:00Z'); // dates 2, 9, 16 Oct …

    it('a missed past date is "no contribution recorded", not debt, and is not projected', () => {
        const p = memberProgress(c, [], TODAY);
        expect(p.status).toEqual({ kind: 'not_recorded', sinceKey: '2026-10-02', dueMinor: 2000, nextFutureKey: '2026-10-09' });
        const plan = buildGroupPlan(input({ commitments: [c], goal: { target_amount: 100, current_amount: 0, target_date: '2026-10-16', currency: 'GBP' } }));
        // 9 Oct and 16 Oct only — the missed 2 Oct is not assumed to happen.
        expect(plan.projectedByDeadlineMinor).toBe(4000);
    });

    it('a recorded contribution covers its date and is not projected again', () => {
        const activity = [{ userId: 'a', amount: 20, createdAt: '2026-10-03T10:00:00Z' }];
        const p = memberProgress(c, activity, TODAY);
        expect(p.coveredCount).toBe(1);
        expect(p.status).toEqual({ kind: 'due_today', dueKey: '2026-10-09', dueMinor: 2000 });
    });

    it('partial: covers part of the open date, the rest stays open', () => {
        const p = memberProgress(c, [{ userId: 'a', amount: 25, createdAt: '2026-10-03T10:00:00Z' }], TODAY);
        expect(p.coveredCount).toBe(1);
        expect(p.partialMinor).toBe(500);
        expect(p.status).toMatchObject({ kind: 'due_today', dueMinor: 1500 });
        const plan = buildGroupPlan(input({
            commitments: [c],
            activity: [{ userId: 'a', amount: 25, createdAt: '2026-10-03T10:00:00Z' }],
            goal: { target_amount: 100, current_amount: 25, target_date: '2026-10-16', currency: 'GBP' },
        }));
        expect(plan.projectedByDeadlineMinor).toBe(1500 + 2000);
    });

    it('extra / early: moves the next date on only because money was recorded', () => {
        const p = memberProgress(c, [{ userId: 'a', amount: 60, createdAt: '2026-10-01T10:00:00Z' }], TODAY);
        expect(p.coveredCount).toBe(3);
        expect(p.status).toEqual({ kind: 'upcoming', nextKey: '2026-10-23', nextMinor: 2000 });
        // Opening the screen again (same inputs) changes nothing.
        expect(memberProgress(c, [{ userId: 'a', amount: 60, createdAt: '2026-10-01T10:00:00Z' }], TODAY)).toEqual(p);
    });

    it('a withdrawal reduces the pool and can reopen a covered date', () => {
        const p = memberProgress(c, [
            { userId: 'a', amount: 40, createdAt: '2026-10-02T10:00:00Z' },
            { userId: 'a', amount: -30, createdAt: '2026-10-05T10:00:00Z' },
        ], TODAY);
        expect(p.recordedMinor).toBe(1000);
        expect(p.coveredCount).toBe(0);
        expect(p.status).toMatchObject({ kind: 'not_recorded', sinceKey: '2026-10-02', dueMinor: 1000 });
    });

    it('ignores contributions before acceptance and other members\' contributions', () => {
        const p = memberProgress(c, [
            { userId: 'a', amount: 20, createdAt: '2026-09-30T10:00:00Z' },
            { userId: 'b', amount: 20, createdAt: '2026-10-03T10:00:00Z' },
        ], TODAY);
        expect(p.coveredCount).toBe(0);
    });

    it('a revision restarts counting from the revision (history stays on the goal)', () => {
        const revised = { ...c, revision: 2, acceptedAt: '2026-10-08T00:00:00Z', firstDueDate: '2026-10-16' };
        const p = memberProgress(revised, [{ userId: 'a', amount: 40, createdAt: '2026-10-03T10:00:00Z' }], TODAY);
        expect(p.coveredCount).toBe(0);
        expect(p.status).toEqual({ kind: 'upcoming', nextKey: '2026-10-16', nextMinor: 2000 });
    });

    it('"Not this time" hides the prompt for the viewer only and moves no dates', () => {
        const p = memberProgress(c, [], TODAY, { snoozedThroughKey: '2026-10-15' });
        expect(p.status).toEqual({ kind: 'upcoming', nextKey: '2026-10-16', nextMinor: 2000 });
        expect(p.coveredCount).toBe(0);
    });

    it('"when money comes in" has no dates and no projection', () => {
        const flex: SharedCommitment = { ...c, cadence: 'when_paid', firstDueDate: null };
        expect(memberProgress(flex, [], TODAY).status).toEqual({ kind: 'when_paid' });
        const plan = buildGroupPlan(input({ commitments: [flex] }));
        expect(plan.status).toBe('flexible_only');
        expect(plan.completionKey).toBeNull();
        expect(plan.projectedByDeadlineMinor).toBe(0);
    });

    it('invalid data is shown, never projected', () => {
        const bad = { ...c, firstDueDate: 'not-a-date' };
        expect(memberProgress(bad, [], TODAY).status).toEqual({ kind: 'invalid' });
    });
});

describe('dates across the clock change', () => {
    const OLD_TZ = process.env.TZ;
    beforeAll(() => { process.env.TZ = 'Europe/London'; });
    afterAll(() => { process.env.TZ = OLD_TZ; });

    it('weekly dates stay on the same weekday across 25 Oct (BST → GMT)', () => {
        const plan = buildGroupPlan(input({
            todayKey: '2026-10-20',
            goal: { target_amount: 100, current_amount: 0, target_date: '2026-11-03T00:00:00Z', currency: 'GBP' },
            roster: dedupeRoster([{ user_id: 'a', is_creator: true }]),
            commitments: [weekly('a', 25, '2026-10-20')],
        }));
        // 20 Oct, 27 Oct, 3 Nov → three dates; the deadline is a timestamptz.
        expect(plan.deadlineKey).toBe('2026-11-03');
        expect(plan.projectedByDeadlineMinor).toBe(7500);
        expect(plan.completionKey).toBe('2026-11-10');
    });
});

describe('roster and statuses', () => {
    it('dedupes the owner listed twice and never counts chat speakers', () => {
        const r = dedupeRoster([{ user_id: 'a', is_creator: true }, { user_id: 'b' }, { user_id: 'a', is_creator: false }]);
        expect(r).toEqual([{ userId: 'a', isOwner: true }, { userId: 'b', isOwner: false }]);
    });

    it('no commitments: says so without implying anyone declined', () => {
        const plan = buildGroupPlan(input());
        expect(plan.status).toBe('no_commitments');
        expect(plan.committedCount).toBe(0);
        expect(plan.memberCount).toBe(3);
    });

    it('some members uncommitted: only the committed ones are projected', () => {
        const plan = buildGroupPlan(input({ commitments: [weekly('a', 10)] }));
        expect(plan.committedCount).toBe(1);
        expect(plan.memberCount).toBe(3);
        expect(plan.projectedByDeadlineMinor).toBe(6000);
    });

    it('a member who left stops being projected', () => {
        const plan = buildGroupPlan(input({ commitments: [weekly('a', 10), weekly('gone', 50)] }));
        expect(plan.excluded).toEqual([{ userId: 'gone', reason: 'not_a_member' }]);
        expect(plan.projectedByDeadlineMinor).toBe(6000);
    });

    it('a commitment in another currency fails explicitly instead of being converted', () => {
        const plan = buildGroupPlan(input({ commitments: [{ ...weekly('a', 10), currency: 'EUR' }] }));
        expect(plan.excluded).toEqual([{ userId: 'a', reason: 'currency_mismatch' }]);
        expect(plan.status).toBe('no_commitments');
    });

    it('one-member group works', () => {
        const plan = buildGroupPlan(input({ roster: dedupeRoster([{ user_id: 'a', is_creator: true }]), commitments: [weekly('a', 40)] }));
        expect(plan.status).toBe('on_track');
        expect(plan.gapMinor).toBe(0);
    });

    it('completed goals project nothing', () => {
        const plan = buildGroupPlan(input({ goal: { target_amount: 600, current_amount: 650, target_date: '2026-11-13', currency: 'GBP' }, commitments: [weekly('a', 10)] }));
        expect(plan.status).toBe('funded');
        expect(plan.remainingMinor).toBe(0);
        expect(plan.completionKey).toBeNull();
    });

    it('undated goals get a finish date from agreed amounts, never a required weekly figure', () => {
        const plan = buildGroupPlan(input({ goal: { target_amount: 100, current_amount: 0, target_date: null, currency: 'GBP' }, commitments: [weekly('a', 30)] }));
        expect(plan.status).toBe('undated');
        expect(plan.gapMinor).toBeNull();
        expect(plan.completionKey).toBe('2026-10-30');
        expect(equalSplitExample({ remainingMinor: 10000, deadlineKey: null, todayKey: TODAY, memberCount: 3 })).toBeNull();
    });

    it('a passed date is its own state', () => {
        const plan = buildGroupPlan(input({ goal: { target_amount: 100, current_amount: 0, target_date: '2026-10-01', currency: 'GBP' }, commitments: [weekly('a', 30)] }));
        expect(plan.status).toBe('date_passed');
        expect(plan.deadlinePassed).toBe(true);
    });
});

describe('equal split stays an example, revisions never redistribute', () => {
    it('rounds per member up, from real weekly dates', () => {
        const ex = equalSplitExample({ remainingMinor: 24000, deadlineKey: '2026-11-13', todayKey: TODAY, memberCount: 3 });
        expect(ex).toEqual({ perGroupMinor: 4000, perMemberMinor: 1334, weeks: 6, memberCount: 3 });
        expect(equalSplitExample({ remainingMinor: 24000, deadlineKey: '2026-11-13', todayKey: TODAY, memberCount: 1 })).toBeNull();
    });

    it('reducing my commitment widens the gap; nobody else is asked to cover it', () => {
        const base = input({ commitments: [weekly('a', 10), weekly('b', 10), weekly('c', 10)] });
        const after = withViewerCommitment(base, 'a', { ...weekly('a', 5), revision: 2 });
        expect(after.gapMinor).toBe(6000 + 6 * 500);
        const b = after.members.find((m) => m.commitment.userId === 'b');
        expect(b?.amountMinor).toBe(1000);
        const ended = withViewerCommitment(base, 'a', null);
        expect(ended.committedCount).toBe(2);
    });
});

/**
 * lib/goalCoach/coach.ts — one state, one useful line, one dominant action.
 * Copy fixtures below are synthetic, not live user data.
 */
import { estimateCapacity, type Capacity, type CapacityInputs } from '../lib/goalCoach/capacity';
import { coachActivityFrom, deriveCoachView, planSummaryLine, snoozeUntilKey, suggestCheckpoint, type CoachInput } from '../lib/goalCoach/coach';
import type { GoalPlan } from '../lib/goalCoach/types';

const fmtDay = (k: string) => k;
const TODAY = '2026-10-08';
const UNKNOWN: Capacity = { status: 'unknown', reason: 'not_enough_history' };

const capInputs: CapacityInputs = {
    homeCurrency: 'GBP', goalCurrency: 'GBP', dataAvailable: true, isStretchMode: false,
    payCadence: 'monthly', monthlyIncome: 2000, monthlyBudget: null, cycleDaysTotal: 30,
    daysRemaining: 16, billsThisCycle: 800, upcomingBillsReserve: 200, cycleSpent: 1020,
    todaySpending: 0, pacingMode: 'normal', startOfDayLiquid: 1500, otherGoalHoldsThisCycle: 0,
};
// £100 spare this cycle → £20/week affordable
const KNOWN = estimateCapacity(capInputs);
const NO_ROOM = estimateCapacity({ ...capInputs, monthlyIncome: 1800 });

const goal = (over: Partial<CoachInput['goal']> = {}): CoachInput['goal'] => ({
    id: 'g1', target_amount: 300, current_amount: 20, target_date: null, currency: 'GBP', ...over,
});

const plan = (over: Partial<GoalPlan> = {}): GoalPlan => ({
    id: 'p1', goalId: 'g1', userId: 'u1', amount: 20, currency: 'GBP', cadence: 'weekly',
    firstDueDate: '2026-10-08', checkpointAmount: null, reason: null, constraintNote: null,
    reminders: 'in_app', snoozedUntil: null, revision: 1,
    acceptedAt: '2026-10-01T10:00:00Z', updatedAt: '2026-10-01T10:00:00Z', ...over,
});

const run = (over: Partial<CoachInput>) => deriveCoachView({
    goal: goal(), plan: null, capacity: KNOWN, todayKey: TODAY, activity: [], formatDay: fmtDay, ...over,
});

describe('no plan yet', () => {
    it('proposes the affordable amount with one Review plan action', () => {
        const v = run({});
        expect(v.state).toBe('no_plan_ready');
        expect(v.headline).toBe('£20.00 a week fits your money');
        expect(v.primary?.id).toBe('review_plan');
        expect(v.facts.affordableMinor).toBe(2000);
    });

    it('presents the smaller plan when the requested date needs more than fits', () => {
        // £280 left by 22 Oct = 3 weekly opportunities → £93.34/week
        const v = run({ goal: goal({ target_date: '2026-10-22' }) });
        expect(v.state).toBe('no_plan_ready');
        expect(v.headline).toContain('That date needs £93.34 a week; your money has room for £20.00');
        expect(v.detail).toBe('At £20.00 a week, that’s 14 contributions.');
        expect(v.facts.requiredMinor).toBe(9334);
    });

    it('asks for an amount when affordability is unknown, without claiming it fits', () => {
        const v = run({ capacity: UNKNOWN });
        expect(v.state).toBe('no_plan_unknown');
        expect(v.detail).toContain('I need up-to-date bills and income');
        expect(v.primary?.id).toBe('set_amount');
        expect(`${v.headline} ${v.detail}`).not.toMatch(/fits your money|affordable|room for/i);
    });

    it('offers to update money details only when income and budget are missing', () => {
        const v = run({ capacity: { status: 'unknown', reason: 'no_income_or_budget' } });
        expect(v.secondary.map(a => a.id)).toEqual(['update_money']);
    });

    it('protects essentials at zero capacity and never suggests a token deposit', () => {
        const v = run({ capacity: NO_ROOM });
        expect(v.state).toBe('no_plan_no_room');
        expect(v.primary).toBeNull();
        expect(v.detail).toContain('Keep essentials covered');
    });
});

describe('with a plan', () => {
    it('is due today when nothing is recorded since today’s date', () => {
        const v = run({ plan: plan() });
        expect(v.state).toBe('plan_due');
        expect(v.headline).toBe('£20.00 planned for today');
        expect(v.primary?.id).toBe('review_contribution');
        expect(v.secondary.map(a => a.id)).toEqual(['adjust_plan', 'snooze']);
    });

    it('says "No contribution recorded", never blame, after a missed date', () => {
        const v = run({ plan: plan({ firstDueDate: '2026-10-05' }) });
        expect(v.state).toBe('plan_not_recorded');
        expect(v.headline).toBe('No contribution recorded since 2026-10-05');
        expect(`${v.headline} ${v.detail}`).not.toMatch(/didn.t save|failed|missed/i);
    });

    it('is on track with the normal Add savings once a contribution is recorded', () => {
        const v = run({ plan: plan(), activity: [{ amount: 20, created_at: '2026-10-08T09:00:00' }] });
        expect(v.state).toBe('plan_on_track');
        expect(v.primary?.id).toBe('add_savings');
        expect(v.detail).toContain('Next: 2026-10-15');
    });

    it('does not show a due prompt when reminders are off or snoozed', () => {
        expect(run({ plan: plan({ reminders: 'off' }) }).state).toBe('plan_on_track');
        expect(run({ plan: plan({ snoozedUntil: '2026-10-14' }) }).state).toBe('plan_on_track');
    });

    it('after "Not this time" the next date is the one after the skip, not today', () => {
        const snoozed = plan({ snoozedUntil: snoozeUntilKey(plan(), TODAY) });
        const v = run({ plan: snoozed });
        expect(v.detail).toContain('Next: 2026-10-15');
        expect(v.detail).not.toContain(`Next: ${TODAY}`);
        const line = planSummaryLine(snoozed, { id: 'g', target_amount: 300, current_amount: 100, currency: 'GBP' }, TODAY, (k) => k);
        expect(line).toContain('next 2026-10-15');
        // A snooze that has run out no longer moves anything.
        expect(planSummaryLine(plan({ snoozedUntil: '2026-10-01' }), { id: 'g', target_amount: 300, current_amount: 100, currency: 'GBP' }, TODAY, (k) => k)).toContain(`next ${TODAY}`);
    });

    it('does not claim "due" when the activity read failed', () => {
        expect(run({ plan: plan(), activity: null }).state).toBe('plan_on_track');
    });

    it('does not count a date from before the plan was accepted', () => {
        const v = run({ plan: plan({ firstDueDate: '2026-10-03', acceptedAt: '2026-10-05T10:00:00Z' }) });
        expect(v.state).toBe('plan_on_track');
    });

    it('lets hardship override upbeat copy and offers a smaller plan', () => {
        const v = run({ plan: plan({ amount: 60 }) });
        expect(v.state).toBe('plan_tight');
        expect(v.primary?.id).toBe('adjust_plan');
        const none = run({ plan: plan(), capacity: NO_ROOM });
        expect(none.detail).toContain('Keep essentials covered');
    });

    it('treats an irregular-income trigger as no schedule and no finish date', () => {
        const v = run({ plan: plan({ cadence: 'when_paid', firstDueDate: null }) });
        expect(v.state).toBe('plan_when_paid');
        expect(v.facts.plan?.finishKey).toBeNull();
    });
});

describe('after a contribution', () => {
    it('acknowledges the confirmed amount and asks for nothing', () => {
        const v = run({
            goal: goal({ current_amount: 120 }),
            plan: plan({ amount: 15 }),
            justRecorded: { amount: 15, previousTotal: 105 },
        });
        expect(v.state).toBe('just_recorded');
        expect(v.headline).toBe('£15.00 recorded. You’re at £120.00 of £300.00.');
        expect(v.primary).toBeNull();
        expect(v.secondary).toEqual([]);
    });

    it('celebrates a checkpoint once, not again after undo and redeposit', () => {
        const input = {
            goal: goal({ current_amount: 100 }),
            plan: plan({ checkpointAmount: 100 }),
            justRecorded: { amount: 20, previousTotal: 80 },
        };
        expect(run(input).checkpointReached).toBe(100);
        expect(run({ ...input, celebratedCheckpoint: 100 }).checkpointReached).toBeNull();
    });

    it('only claims an earlier finish when the same schedule moved the date', () => {
        // Scheduled-amount contribution: finish date is unchanged → no "earlier" claim.
        const v = run({ goal: goal({ current_amount: 40 }), plan: plan(), justRecorded: { amount: 20, previousTotal: 20 } });
        expect(v.detail).not.toContain('moves your finish');
        expect(v.detail).toBe('13 planned contributions to go.');
    });

    it('a just-recorded saving already in the refreshed activity is counted once', () => {
        // The screen refreshes contributions before markRecorded, so the new row
        // is in activity too. It must not read as "paid twice today" and claim
        // the finish moved.
        const v = run({
            goal: goal({ current_amount: 40 }),
            plan: plan(),
            activity: [{ id: 'c1', amount: 20, created_at: new Date(2026, 9, 8, 12).toISOString() }],
            justRecorded: { amount: 20, previousTotal: 20, contributionId: 'c1' },
        });
        expect(v.detail).not.toContain('moves your finish');
        expect(v.detail).toBe('13 planned contributions to go.');
    });

    it('an undone saving does not count as paid: the due prompt stays', () => {
        const activity = coachActivityFrom([
            { id: 'c1', amount: 20, withdrawn_amount: 20, fully_withdrawn_at: '2026-10-08T12:05:00Z', created_at: '2026-10-08T12:00:00Z' },
        ]);
        expect(activity).toEqual([]);
        expect(run({ plan: plan(), activity }).state).toBe('plan_due');
        // A partial withdrawal leaves the net amount.
        expect(coachActivityFrom([{ amount: 20, withdrawn_amount: 5, created_at: '2026-10-08T12:00:00Z' }])[0].amount).toBe(15);
    });
});

describe('terminal states', () => {
    it('keeps savings visible after the date passes and offers a revision', () => {
        const v = run({ goal: goal({ target_date: '2026-10-01' }) });
        expect(v.state).toBe('deadline_passed');
        expect(v.headline).toContain('£20.00 is still saved');
        expect(v.primary?.id).toBe('review_goal');
    });

    it('shows completion and no ask', () => {
        const v = run({ goal: goal({ current_amount: 300 }), plan: plan() });
        expect(v.state).toBe('completed');
        expect(v.primary).toBeNull();
    });
});

describe('helpers', () => {
    it('suggests a round checkpoint about two contributions away, never past the target', () => {
        expect(suggestCheckpoint({ savedMinor: 2000, targetMinor: 30000, amountMinor: 1000, currency: 'GBP' })).toBe(4000);
        expect(suggestCheckpoint({ savedMinor: 28000, targetMinor: 30000, amountMinor: 1000, currency: 'GBP' })).toBeNull();
    });

    it('snoozes until the day before the next contribution', () => {
        expect(snoozeUntilKey(plan(), TODAY)).toBe('2026-10-14');
    });

    it('summarises a plan in one row for the list card', () => {
        expect(planSummaryLine(plan(), goal(), '2026-10-09', fmtDay)).toBe('Plan: £20.00 a week · next 2026-10-15');
        expect(planSummaryLine(null, goal(), TODAY, fmtDay)).toBeNull();
        // A due day that already has its saving moves on; any other day is unchanged.
        expect(planSummaryLine(plan(), goal(), '2026-10-15', fmtDay)).toBe('Plan: £20.00 a week · next 2026-10-15');
        expect(planSummaryLine(plan(), goal(), '2026-10-15', fmtDay, true)).toBe('Plan: £20.00 a week · next 2026-10-22');
        expect(planSummaryLine(plan(), goal(), '2026-10-09', fmtDay, true)).toBe('Plan: £20.00 a week · next 2026-10-15');
    });
});

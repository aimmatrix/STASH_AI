/**
 * lib/sharedGoalPlan/view.ts + client.ts — what the shared goal screen says
 * and which ONE action is primary, per state; and that reads keep "failed",
 * "not migrated" and "nobody committed" apart.
 */
import { buildGroupPlan, dedupeRoster, type SharedCommitment } from '../lib/sharedGoalPlan/planning';
import { deriveSharedPlanView, equalSplitLine } from '../lib/sharedGoalPlan/view';
import { parseSharedPlanPayload } from '../lib/sharedGoalPlan/client';
import { privateSharedContributionAsk, sharedGoalPlanReviewAsk } from '../lib/goalPlanRoute';

jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
}));

const TODAY = '2026-10-09';
const fmt = (k: string) => k; // dates as keys keep assertions exact
const roster = dedupeRoster([{ user_id: 'me', is_creator: true }, { user_id: 'b' }, { user_id: 'c' }]);
const weekly = (userId: string, amount: number, first = TODAY): SharedCommitment => ({
    userId, amount, currency: 'GBP', cadence: 'weekly', firstDueDate: first, revision: 1, acceptedAt: '2026-10-08T00:00:00Z',
});
const goal = { target_amount: 600, current_amount: 360, target_date: '2026-11-13', currency: 'GBP' };
const view = (commitments: SharedCommitment[], over: Partial<Parameters<typeof buildGroupPlan>[0]> = {}) => deriveSharedPlanView({
    plan: buildGroupPlan({ goal, roster, commitments, activity: [], todayKey: TODAY, ...over }),
    viewerId: 'me',
    availability: 'ready',
    todayKey: TODAY,
    formatDay: fmt,
});

describe('one primary action per state', () => {
    it('no personal commitment → "Choose my contribution", manual contribution stays as a quiet option', () => {
        const v = view([weekly('b', 10)]);
        expect(v.primary).toEqual({ id: 'choose_contribution', label: 'Choose my contribution' });
        expect(v.secondary).toEqual({ id: 'add_contribution', label: 'Add a contribution without a plan' });
        expect(v.mine).toBe('You haven’t chosen a contribution.');
        expect(v.commitments).toContain('1 of 3 members have chosen a contribution so far.');
        expect(v.commitments).not.toMatch(/declined|refused|haven’t paid/);
    });

    it('a contribution due today → "Review contribution", prefilled with that date\'s amount', () => {
        const v = view([weekly('me', 12.5), weekly('b', 10)]);
        expect(v.primary).toEqual({ id: 'review_contribution', label: 'Review contribution' });
        expect(v.prefillAmount).toBe(12.5);
        expect(v.mine).toBe('You: £12.50 planned for today');
    });

    it('a missed date says "No contribution recorded", never debt', () => {
        const v = view([weekly('me', 10, '2026-10-02')]);
        expect(v.primary?.id).toBe('review_contribution');
        expect(v.mine).toBe('No contribution recorded since 2026-10-02');
        expect(`${v.mine} ${v.outcome}`).not.toMatch(/owe|overdue|late|debt/i);
        expect(v.prefillAmount).toBe(10); // one date's amount, not piled up
    });

    it('commitment with nothing due → "Add contribution" and the next date, without urgency', () => {
        const v = view([weekly('me', 10, '2026-10-16')]);
        expect(v.primary).toEqual({ id: 'add_contribution', label: 'Add contribution' });
        expect(v.mine).toBe('You: £10.00 a week · next 2026-10-16');
    });

    it('a gap explains itself and flags a review without naming anyone', () => {
        const v = view([weekly('me', 10), weekly('b', 10), weekly('c', 10)]);
        expect(v.needsRevision).toBe(true);
        expect(v.outcome).toBe('At the agreed amounts, £180.00 would be added by 2026-11-13, leaving £60.00. Funding the remaining £240.00 would take 8 weekly contributions, finishing 2026-11-27.');
        expect(v.conditionalNote).toBe('Projections assume each planned contribution is recorded.');
    });

    it('completed → celebrate and stop asking', () => {
        const v = view([weekly('me', 10)], { goal: { ...goal, current_amount: 600 } });
        expect(v.primary).toBeNull();
        expect(v.headline).toBe('Goal reached: £600.00 saved together.');
        expect(v.prefillAmount).toBeNull();
    });

    it('undated goal: a finish date from agreed amounts, no invented weekly requirement', () => {
        const v = view([weekly('me', 60)], { goal: { ...goal, target_date: null } });
        expect(v.headline).toBe('£240.00 left to save.');
        expect(v.outcome).toBe('Funding the remaining £240.00 would take 4 weekly contributions, finishing 2026-10-30.');
        expect(v.needsRevision).toBe(false);
        const none = view([], { goal: { ...goal, target_date: null } });
        expect(none.outcome).toBe('No date set. Choose a contribution to see when you’d finish.');
    });

    it('unavailable / failed plan → manual contributions stay usable and the failure is named', () => {
        for (const availability of ['unavailable', 'error'] as const) {
            const v = deriveSharedPlanView({ plan: null, viewerId: 'me', availability, todayKey: TODAY });
            expect(v.primary).toEqual({ id: 'add_contribution', label: 'Add contribution' });
            expect(v.notice).toMatch(/You can still add contributions\./);
            expect(v.commitments).toBeNull(); // never "no one has chosen" on a failed read
        }
        expect(deriveSharedPlanView({ plan: null, viewerId: 'me', availability: 'loading', todayKey: TODAY }).notice).toBeNull();
        const stalePlan = buildGroupPlan({ goal, roster, commitments: [], activity: [], todayKey: TODAY });
        expect(deriveSharedPlanView({ plan: stalePlan, viewerId: 'me', availability: 'ready', stale: true, todayKey: TODAY }).notice)
            .toBe('Showing the last saved plan. Couldn’t refresh it just now.');
    });

    it('everyone committed / when-money-comes-in are described honestly', () => {
        const all = view([weekly('me', 10), weekly('b', 10), weekly('c', 10)]);
        expect(all.commitments).toContain('Everyone has chosen a contribution. Together: £30.00 a week');
        const flex = view([{ ...weekly('me', 10), cadence: 'when_paid', firstDueDate: null }]);
        expect(flex.outcome).toBe('Contributions are added when money comes in, so there’s no finish date yet.');
        expect(flex.mine).toBe('You: £10.00 when money comes in');
        expect(flex.primary?.id).toBe('add_contribution');
    });
});

describe('the equal split is an example, not advice', () => {
    it('is labelled and says each person chooses', () => {
        const plan = buildGroupPlan({ goal, roster, commitments: [], activity: [], todayKey: TODAY });
        const line = equalSplitLine(plan, TODAY) ?? '';
        expect(line.startsWith('Example only:')).toBe(true);
        expect(line).toContain('£13.34 a week each for 6 weeks');
        expect(line).toContain('Each person chooses their own amount.');
        expect(line).not.toMatch(/afford|should|must|owe/i);
    });
});

describe('plan reads', () => {
    const payload = {
        goal: { id: 'g', user_id: 'me', target_amount: 600, current_amount: 360, target_date: null, currency_code: 'gbp' },
        members: [{ user_id: 'b', is_owner: false }, { user_id: 'me', is_owner: true }, { user_id: 'b', is_owner: false }],
        commitments: [
            { user_id: 'b', amount: '10', currency_code: 'GBP', cadence: 'weekly', first_due_date: TODAY, revision: 2, accepted_at: '2026-10-08T00:00:00Z', recorded_net_since_accept: '15' },
            { user_id: 'x', amount: 0, currency_code: 'GBP', cadence: 'weekly', first_due_date: TODAY, revision: 1, accepted_at: '2026-10-08T00:00:00Z' },
            { user_id: 'y', amount: 5, currency_code: 'GBP', cadence: 'yearly', first_due_date: TODAY, revision: 1, accepted_at: '2026-10-08T00:00:00Z' },
        ],
        activity: { window_days: 30, added: 40, contributions_count: 2, withdrawn: 5, withdrawals_count: 1, last_contribution_at: null },
        caller_id: 'me',
    };

    it('dedupes the roster owner-first and drops malformed commitments', () => {
        const r = parseSharedPlanPayload(payload, 'me');
        if (r.status !== 'ok') throw new Error(r.status);
        expect(r.data.roster).toEqual([{ userId: 'me', isOwner: true }, { userId: 'b', isOwner: false }]);
        expect(r.data.commitments.map((c) => c.userId)).toEqual(['b']);
        expect(r.data.activity).toEqual([{ userId: 'b', amount: 15, createdAt: '2026-10-08T00:00:00Z' }]);
        expect(r.data.goal.currency).toBe('GBP');
        expect(r.data.summary?.withdrawn).toBe(5);
    });

    it('an account switch mid-read never shows another user\'s view', () => {
        expect(parseSharedPlanPayload(payload, 'someone-else').status).toBe('error');
    });

    it('revoked membership is its own state, and a bad payload is an error, not "empty"', () => {
        expect(parseSharedPlanPayload({ error: 'not_a_member' }, 'me').status).toBe('not_a_member');
        expect(parseSharedPlanPayload(null, 'me').status).toBe('error');
    });
});

describe('asks', () => {
    it('the private help ask carries shared goal facts only, and asks to keep it private', () => {
        const ask = privateSharedContributionAsk({ goalName: 'Trip', currency: 'GBP', remaining: 240, targetDate: '2026-11-13T00:00:00+00:00' });
        expect(ask).toContain('£240.00');
        expect(ask).toContain("don't share anything with the group");
        expect(ask).not.toMatch(/T00:00/);
    });

    it('the group draft carries no figures that could go stale', () => {
        expect(sharedGoalPlanReviewAsk('Trip')).not.toMatch(/\d/);
        expect(sharedGoalPlanReviewAsk('Trip').startsWith('@atlas ')).toBe(true);
    });
});

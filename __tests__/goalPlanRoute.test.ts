/**
 * lib/goalPlanRoute.ts — where a goal card's "Let's plan" tap goes.
 *
 * The bug this guards: a SHARED goal's plan used to open the 1:1 Atlas chat,
 * so Atlas planned against one member's solo finances and nobody else saw it.
 * A shared goal must land in its group chat as an @atlas summon, in "we".
 */
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
}));

import { goalPlanRoute, personalGoalPlanAsk, sharedGoalChatDraftRoute, sharedGoalPlanAsk } from '../lib/goalPlanRoute';

const base = {
    id: 'goal-1',
    name: 'Trip to Tokyo',
    target_amount: 3000,
    current_amount: 1200,
    target_date: '2026-12-20',
};

describe('goalPlanRoute', () => {
    it('sends a personal goal to the 1:1 Atlas chat with a first-person ask', () => {
        const route = goalPlanRoute({ goal: { ...base, is_shared: false }, currency: 'GBP', perWeek: 150 });
        expect(route.pathname).toBe('/assistant/atlas');
        if (route.pathname !== '/assistant/atlas') throw new Error('unreachable');
        expect(route.params.ask).toContain('my goal Trip to Tokyo');
        expect(route.params.ask).toContain('£150.00 per week');
        expect('id' in route.params).toBe(false);
    });

    it('opens a shared goal\'s own group plan — navigation never posts to the group', () => {
        const route = goalPlanRoute({ goal: { ...base, is_shared: true }, currency: 'GBP', perWeek: 150 });
        expect(route).toEqual({ pathname: '/(tabs)/goals/[id]', params: { id: 'goal-1', plan: '1' } });
        expect(JSON.stringify(route)).not.toContain('@atlas');
    });

    it('the group-chat ask is only ever a draft param, written in "we" with the split as an example', () => {
        const ask = sharedGoalPlanAsk({ goal: { ...base, is_shared: true }, currency: 'GBP', perWeek: 150 });
        const route = sharedGoalChatDraftRoute('goal-1', ask);
        expect(route).toEqual({ pathname: '/goal-chat/[id]', params: { id: 'goal-1', draft: ask } });
        expect('ask' in route.params).toBe(false);
        expect(ask.startsWith('@atlas ')).toBe(true);
        expect(ask).toContain('each of us');
        expect(ask).toContain('£1,200.00 of £3,000.00');
    });

    it('treats a missing is_shared as personal', () => {
        expect(goalPlanRoute({ goal: base, currency: 'GBP', perWeek: 10 }).pathname).toBe('/assistant/atlas');
    });

    it('never puts one member\'s private finances into the group ask', () => {
        const ask = sharedGoalPlanAsk({ goal: { ...base, is_shared: true }, currency: 'GBP', perWeek: 150, shortfallPerWeek: 40 });
        expect(ask).not.toMatch(/\bmy\b|\bI\b|bills|income|allowance/);
        expect(ask).toContain('short by £40.00 a week');
    });

    it('asks for a new date, not a weekly number, once the date has passed', () => {
        const shared = sharedGoalPlanAsk({ goal: { ...base, is_shared: true }, currency: 'GBP', perWeek: 0, passed: true });
        expect(shared).toContain('The date has passed');
        expect(shared).not.toContain('per week from here');
        const personal = personalGoalPlanAsk({ goal: base, currency: 'GBP', perWeek: 0, passed: true, shortfallPerWeek: 40 });
        expect(personal).toContain('The date has passed');
        expect(personal).not.toContain('short by');
    });

    // Caught on a live device, not here: goals.target_date is a timestamptz, so
    // a real goal hands over a full ISO string. The old fixtures used a bare
    // '2026-12-20', which reads fine, so the raw interpolation looked correct
    // in tests while posting "due 2026-12-01T00:00:00+00:00" into a group chat
    // every member reads.
    const isoGoal = { ...base, target_date: '2026-12-01T00:00:00+00:00', is_shared: true };

    it('renders a real timestamptz target_date as a human date, not an ISO string', () => {
        const ask = sharedGoalPlanAsk({ goal: isoGoal, currency: 'GBP', perWeek: 20 });
        expect(ask).toContain('due 1 Dec 2026');
        expect(ask).not.toContain('T00:00:00');
        expect(ask).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    });

    it('formats the same way on the personal 1:1 path', () => {
        const ask = personalGoalPlanAsk({ goal: { ...isoGoal, is_shared: false }, currency: 'GBP', perWeek: 20 });
        expect(ask).toContain('with target date 1 Dec 2026');
        expect(ask).not.toContain('T00:00:00');
    });

    it('keeps a bare YYYY-MM-DD on its own calendar day', () => {
        // Parsed as local midnight, so it can't slide to 19 Dec in a
        // behind-UTC timezone.
        const ask = sharedGoalPlanAsk({ goal: { ...base, target_date: '2026-12-20', is_shared: true }, currency: 'GBP', perWeek: 20 });
        expect(ask).toContain('due 20 Dec 2026');
    });

    it('omits the date clause entirely when there is no target date or it is unparseable', () => {
        const none = sharedGoalPlanAsk({ goal: { ...base, target_date: null, is_shared: true }, currency: 'GBP', perWeek: 20 });
        expect(none).not.toContain('due');
        expect(none).toContain('We have saved £1,200.00 of £3,000.00.');

        const junk = sharedGoalPlanAsk({ goal: { ...base, target_date: 'not-a-date', is_shared: true }, currency: 'GBP', perWeek: 20 });
        expect(junk).not.toContain('not-a-date');
        expect(junk).not.toContain('Invalid Date');
    });
});

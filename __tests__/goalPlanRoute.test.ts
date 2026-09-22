/**
 * lib/goalPlanRoute.ts — where a goal card's "Let's plan" tap goes.
 *
 * The bug this guards: a SHARED goal's plan used to open the 1:1 Atlas chat,
 * so Atlas planned against one member's solo finances and nobody else saw it.
 * A shared goal must land in its group chat as an @atlas summon, in "we".
 */
import { goalPlanRoute, personalGoalPlanAsk, sharedGoalPlanAsk } from '../lib/goalPlanRoute';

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
        expect(route.params.ask).toContain('my goal Trip to Tokyo');
        expect(route.params.ask).toContain('£150.00 per week');
        expect('id' in route.params).toBe(false);
    });

    it('sends a shared goal to its group chat as an @atlas summon for everyone', () => {
        const route = goalPlanRoute({ goal: { ...base, is_shared: true }, currency: 'GBP', perWeek: 150 });
        expect(route.pathname).toBe('/goal-chat/[id]');
        if (route.pathname !== '/goal-chat/[id]') throw new Error('unreachable');
        expect(route.params.id).toBe('goal-1');
        expect(route.params.ask.startsWith('@atlas ')).toBe(true);
        expect(route.params.ask).toContain('each of us');
        expect(route.params.ask).toContain('£1,200.00 of £3,000.00');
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
});

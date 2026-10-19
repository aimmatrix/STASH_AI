import { dailyGoalFor, parseGoals, weekGoalsFor } from '../lib/stashPet/goals';

describe('Stash Bot goals', () => {
    it('the phone picks the same goals as the server (scripts/audit/stash-pet-goals-smoke.mjs)', () => {
        // stash_pet_daily_goal for 10–14 Oct 2026, as the PGlite smoke test printed them
        expect(['10', '11', '12', '13', '14'].map((d) => dailyGoalFor(`2026-10-${d}`, 'kid'))).toEqual(['gym', 'goal', 'pat', 'log', 'dress']);
        expect(dailyGoalFor('2026-01-05', 'kid')).toBe('pat');
        expect(dailyGoalFor('2026-01-01', 'kid')).toBe('log');
        expect(dailyGoalFor('2026-10-10', 'baby')).toBe('pat'); // no arms for the gym yet
        expect(['2026-10-12', '2026-10-19', '2026-10-26'].map((w) => weekGoalsFor(w, 'kid')[1])).toEqual(['gym3', 'goal1', 'log3']);
        expect(weekGoalsFor('2026-10-12', 'baby')).toEqual(['daily4', 'log3']);
    });

    it('a different goal every day, and spending is the goal only some days', () => {
        const days = Array.from({ length: 20 }, (_, i) => dailyGoalFor(new Date(Date.UTC(2026, 9, 1 + i)).toISOString().slice(0, 10), 'teen'));
        days.forEach((g, i) => { if (i) expect(g).not.toBe(days[i - 1]); });
        expect(days.filter((g) => g === 'log').length).toBe(4);
    });

    it('reads what the server sends and refuses junk', () => {
        const g = parseGoals({
            ok: true, earned: 15, events: [{ reason: 'daily_goal', points: 15, goal: 'pat' }, { reason: 'hack', points: 9e9 }],
            today: { day: '2026-10-19', goal: 'pat', points: 15, done: true },
            week: { start: '2026-10-19', goals: [{ goal: 'daily4', progress: 9, target: 4, points: 40, done: true }, { goal: 'nope', progress: 1, target: 1 }] },
        });
        expect(g).toEqual({
            today: { day: '2026-10-19', goal: 'pat', points: 15, done: true },
            week: { start: '2026-10-19', goals: [{ goal: 'daily4', progress: 4, target: 4, points: 40, done: true }] },
            earned: 15,
            events: [{ reason: 'daily_goal', points: 15, goal: 'pat' }],
        });
        expect(parseGoals({ ok: false, error: 'shut_down' })).toBeNull();
        expect(parseGoals({ ok: true, today: { goal: 'rob a bank' } })).toBeNull();
        expect(parseGoals(null)).toBeNull();
    });
});

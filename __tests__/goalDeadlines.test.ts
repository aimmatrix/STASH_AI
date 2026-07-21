/**
 * __tests__/goalDeadlines.test.ts
 *
 * Coverage for lib/goalDeadlines.ts — the ranking and per-week maths behind the
 * Goal Deadlines dashboard widget.
 *
 * `perWeek` is the number a user acts on ("save £75/w to hit this"), so the
 * arithmetic and the guards around it (overdue goals, already-funded goals,
 * goals with no deadline) are pinned here rather than left to the UI.
 */

// goalDeadlines reaches paydayLogic for date parsing, which imports
// expo-calendar and blows up loading expo-modules-core under jest.
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { buildDeadlineRows, type DeadlineGoalInput } from '../lib/goalDeadlines';

/** A goal with only the fields under test varied. */
function goal(over: Partial<DeadlineGoalInput> & { id: string }): DeadlineGoalInput {
    return {
        name: 'Goal',
        emoji: '🎯',
        target_amount: 1000,
        current_amount: 0,
        percentage: 0,
        target_date: null,
        ...over,
    };
}

const NOW = new Date(2026, 6, 20); // Monday 20 July 2026

describe('buildDeadlineRows', () => {
    it('excludes goals with no target date', () => {
        const rows = buildDeadlineRows(
            [
                goal({ id: 'dated', target_date: '2026-08-31' }),
                goal({ id: 'undated', target_date: null }),
            ],
            'GBP',
            NOW,
        );

        expect(rows.map((r) => r.id)).toEqual(['dated']);
    });

    it('excludes goals that are already fully funded', () => {
        const rows = buildDeadlineRows(
            [
                goal({ id: 'done', target_date: '2026-08-31', percentage: 100 }),
                goal({ id: 'open', target_date: '2026-09-30', percentage: 99.9 }),
            ],
            'GBP',
            NOW,
        );

        expect(rows.map((r) => r.id)).toEqual(['open']);
    });

    it('ranks the soonest deadline first regardless of input order', () => {
        const rows = buildDeadlineRows(
            [
                goal({ id: 'far', target_date: '2027-06-30' }),
                goal({ id: 'near', target_date: '2026-08-01' }),
                goal({ id: 'mid', target_date: '2026-12-31' }),
            ],
            'GBP',
            NOW,
        );

        expect(rows.map((r) => r.id)).toEqual(['near', 'mid', 'far']);
    });

    it('divides the shortfall across the weeks remaining', () => {
        // 10 weeks out, £1000 target with £500 saved => £50/week.
        const target = new Date(NOW.getTime() + 70 * 24 * 60 * 60 * 1000);
        const iso = `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`;

        const [row] = buildDeadlineRows(
            [goal({ id: 'g', target_date: iso, target_amount: 1000, current_amount: 500 })],
            'GBP',
            NOW,
        );

        expect(row.weeksLeft).toBe(10);
        expect(row.perWeek).toBeCloseTo(50, 5);
    });

    it('reports no weekly figure for an overdue goal', () => {
        // Dividing a shortfall by negative weeks would print a nonsense figure.
        const [row] = buildDeadlineRows(
            [goal({ id: 'late', target_date: '2026-01-31', current_amount: 100 })],
            'GBP',
            NOW,
        );

        expect(row.weeksLeft).toBeLessThanOrEqual(0);
        expect(row.perWeek).toBe(0);
    });

    it('reports no weekly figure when the goal is already over-funded', () => {
        const [row] = buildDeadlineRows(
            [
                goal({
                    id: 'over',
                    target_date: '2026-12-31',
                    target_amount: 1000,
                    current_amount: 1200,
                    percentage: 99,
                }),
            ],
            'GBP',
            NOW,
        );

        expect(row.perWeek).toBe(0);
    });

    it('returns every dated goal — the calendar screen scrolls', () => {
        const many = Array.from({ length: 9 }, (_, i) =>
            goal({ id: `g${i}`, target_date: `2026-0${(i % 9) + 1}-15` }),
        );

        expect(buildDeadlineRows(many, 'GBP', NOW)).toHaveLength(9);
    });

    it("keeps a goal's own currency and falls back to the app's otherwise", () => {
        const rows = buildDeadlineRows(
            [
                goal({ id: 'usd', target_date: '2026-08-01', currency_code: 'USD' }),
                goal({ id: 'default', target_date: '2026-08-02', currency_code: null }),
            ],
            'GBP',
            NOW,
        );

        expect(rows.find((r) => r.id === 'usd')?.currency).toBe('USD');
        expect(rows.find((r) => r.id === 'default')?.currency).toBe('GBP');
    });

    it('substitutes a default emoji when the goal has none', () => {
        const [row] = buildDeadlineRows(
            [goal({ id: 'g', target_date: '2026-08-01', emoji: '' })],
            'GBP',
            NOW,
        );

        expect(row.emoji).toBe('🎯');
    });

    it('formats the deadline for display', () => {
        const [row] = buildDeadlineRows(
            [goal({ id: 'g', target_date: '2026-11-30' })],
            'GBP',
            NOW,
        );

        expect(row.dateLabel).toBe('Nov 30, 2026');
    });
});

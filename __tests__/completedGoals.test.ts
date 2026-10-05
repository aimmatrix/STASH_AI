/**
 * Reached goals are hidden from the Goals tab behind a "Completed (N)" toggle.
 * Pins the rule, the list filter, and that the new copy is translated.
 */
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { filterGoalsForList, isGoalCompleted } from '../lib/goalDeadlines';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { COMPLETED_GOALS_TRANSLATIONS, COMPLETED_GOALS_UI_STRINGS } from '../constants/i18n/completedGoalsStrings';

describe('isGoalCompleted', () => {
    it('is false with no target', () => expect(isGoalCompleted({ target_amount: 0, current_amount: 50 })).toBe(false));
    it('is false below target', () => expect(isGoalCompleted({ target_amount: 100, current_amount: 99.99 })).toBe(false));
    it('is true at target', () => expect(isGoalCompleted({ target_amount: 100, current_amount: 100 })).toBe(true));
    it('is true above target', () => expect(isGoalCompleted({ target_amount: 100, current_amount: 120 })).toBe(true));
});

describe('filterGoalsForList', () => {
    const active = { id: 'a', target_amount: 100, current_amount: 10, target_date: null };
    const done = { id: 'd', target_amount: 100, current_amount: 100, target_date: null };
    const past = { id: 'p', target_amount: 100, current_amount: 10, target_date: '2020-01-01' };
    const doneLate = { id: 'dl', target_amount: 100, current_amount: 100, target_date: '2020-01-01' };
    const all = [active, done, past, doneLate];
    const ids = (r: { id: string }[]) => r.map(g => g.id);

    it('hides completed goals by default', () => {
        expect(ids(filterGoalsForList(all, { showPast: false, showCompleted: false }))).toEqual(['a']);
    });
    it('reveals completed goals with the toggle', () => {
        expect(ids(filterGoalsForList(all, { showPast: false, showCompleted: true }))).toEqual(['a', 'd', 'dl']);
    });
    it('reveals past-dated goals independently', () => {
        expect(ids(filterGoalsForList(all, { showPast: true, showCompleted: false }))).toEqual(['a', 'p']);
    });
    it('is empty when every goal is reached (drives the "Every goal reached" state)', () => {
        expect(filterGoalsForList([done, doneLate], { showPast: false, showCompleted: false })).toEqual([]);
    });
});

describe('Goals tab wiring and copy', () => {
    const screen = readFileSync(join(__dirname, '..', 'app/(tabs)/goals/index.tsx'), 'utf8');

    it('no longer shows the fully-funded banner', () => {
        expect(screen).not.toContain('is fully funded');
    });
    it('renders every new source string verbatim', () => {
        for (const src of COMPLETED_GOALS_UI_STRINGS) {
            if (src === 'Hide completed') expect(screen).toContain("translateUiString('Hide completed')");
            else expect({ src, used: screen.includes(src) }).toEqual({ src, used: true });
        }
    });
    it('translates every new string into all non-English languages', () => {
        for (const code of SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en')) {
            const dict = COMPLETED_GOALS_TRANSLATIONS[code] ?? {};
            for (const src of COMPLETED_GOALS_UI_STRINGS) {
                expect({ code, src, ok: !!dict[src] && dict[src] !== src }).toEqual({ code, src, ok: true });
            }
        }
    });
});

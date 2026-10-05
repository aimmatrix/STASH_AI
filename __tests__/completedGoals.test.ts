/**
 * The Goals tab splits goals into Active · Date passed · Reached tabs.
 * Pins which tab a goal lands in, the Reached total, and that the copy is translated.
 */
jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { goalListTab, isGoalCompleted, reachedGoalsTotal } from '../lib/goalDeadlines';
import { SUPPORTED_LANGUAGE_CODES } from '../constants/i18n/languages';
import { COMPLETED_GOALS_TRANSLATIONS, COMPLETED_GOALS_UI_STRINGS } from '../constants/i18n/completedGoalsStrings';

describe('isGoalCompleted', () => {
    it('is false with no target', () => expect(isGoalCompleted({ target_amount: 0, current_amount: 50 })).toBe(false));
    it('is false below target', () => expect(isGoalCompleted({ target_amount: 100, current_amount: 99.99 })).toBe(false));
    it('is true at target', () => expect(isGoalCompleted({ target_amount: 100, current_amount: 100 })).toBe(true));
    it('is true above target', () => expect(isGoalCompleted({ target_amount: 100, current_amount: 120 })).toBe(true));
});

describe('goalListTab', () => {
    const now = new Date(2026, 9, 5, 12);
    const active = { target_amount: 100, current_amount: 10, target_date: null };
    const dated = { target_amount: 100, current_amount: 10, target_date: '2026-12-01' };
    const today = { target_amount: 100, current_amount: 10, target_date: '2026-10-05' };
    const done = { target_amount: 100, current_amount: 100, target_date: null };
    const past = { target_amount: 100, current_amount: 10, target_date: '2020-01-01' };
    const doneLate = { target_amount: 100, current_amount: 100, target_date: '2020-01-01' };

    it('puts current goals in Active', () => {
        expect(goalListTab(active, now)).toBe('active');
        expect(goalListTab(dated, now)).toBe('active');
    });
    it('keeps a goal due today in Active until the day is over', () => expect(goalListTab(today, now)).toBe('active'));
    it('puts an unfunded goal whose day has gone in Date passed', () => expect(goalListTab(past, now)).toBe('passed'));
    it('puts a funded goal in Reached', () => expect(goalListTab(done, now)).toBe('reached'));
    it('lets Reached win over a passed date (funded late is still reached)', () => expect(goalListTab(doneLate, now)).toBe('reached'));
});

describe('reachedGoalsTotal', () => {
    it('is null with nothing reached', () => expect(reachedGoalsTotal([], 'GBP')).toBeNull());
    it('adds up one currency, falling back to the display currency', () => {
        expect(reachedGoalsTotal([
            { current_amount: 179, currency_code: 'GBP' },
            { current_amount: 240.1, currency_code: null },
            { current_amount: 400.2 },
        ], 'GBP')).toEqual({ amount: 819.3, currency: 'GBP' });
    });
    it('refuses to add up different currencies', () => {
        expect(reachedGoalsTotal([
            { current_amount: 179, currency_code: 'GBP' },
            { current_amount: 50, currency_code: 'EUR' },
        ], 'GBP')).toBeNull();
    });
});

describe('Goals tab wiring and copy', () => {
    const read = (rel: string) => readFileSync(join(__dirname, '..', rel), 'utf8');
    const screen = read('app/(tabs)/goals/index.tsx');
    const rendered = [
        screen,
        read('components/GoalListTabs.tsx'),
        read('components/GoalProgressCard.tsx'),
        read('components/GoalNewDateSheet.tsx'),
        read('components/ReachedGoalRow.tsx'),
    ].join('\n');

    it('no longer shows the fully-funded banner', () => {
        expect(screen).not.toContain('is fully funded');
    });
    it('drops the old text toggles for tabs', () => {
        expect(screen).not.toContain('Past dates (');
        expect(screen).not.toContain('Hide completed');
        expect(screen).toContain('<GoalListTabs');
    });
    it('renders every new source string verbatim', () => {
        for (const src of COMPLETED_GOALS_UI_STRINGS) {
            expect({ src, used: rendered.includes(`'${src}'`) || rendered.includes(`>${src}<`) || rendered.includes(`"${src}"`) })
                .toEqual({ src, used: true });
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
    it('keeps the {amount} slot in every translation of "{amount} saved"', () => {
        for (const code of SUPPORTED_LANGUAGE_CODES.filter(c => c !== 'en')) {
            expect(COMPLETED_GOALS_TRANSLATIONS[code]?.['{amount} saved']).toContain('{amount}');
        }
    });
});

/**
 * payday-autosave sweeps money from the wallet into a pot on payday. For an
 * IRREGULAR earner (a stretch user) profiles.next_payday is an expected date, not
 * received money, so it must never count as payday. The gate is pure
 * (supabase/functions/_shared/paydayGate.ts) so it is testable here.
 *
 * Nothing else covered this function's gate: cronAuthAudit and
 * cronHttpOutcomesMigration only pin its auth and cron outcome rows.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { isIrregularFrequency } from '../utils/paydayLogic';
import {
    cadenceStepDaysFor,
    isIrregularPayFrequency,
    isPaydayToday,
} from '../supabase/functions/_shared/paydayGate';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(),
    getCalendarsAsync: jest.fn(),
    getEventsAsync: jest.fn(),
    EntityTypes: { EVENT: 'event' },
}));

const TODAY = '2026-11-18';

describe('irregular earners are never paid today', () => {
    it.each(['irregular', 'Irregular', 'ondemand', 'on_demand', 'on-demand', ' IRREGULAR '])(
        '%s with next_payday == today does not fire',
        (freq) => {
            expect(isPaydayToday({ next_payday: TODAY, pay_day: 18, pay_frequency: freq }, TODAY)).toBe(false);
        },
    );

    it('an irregular profile with only a pay_day equal to today does not fire either', () => {
        expect(isPaydayToday({ next_payday: null, pay_day: 18, pay_frequency: 'irregular' }, TODAY)).toBe(false);
    });

    it('uses the same irregular test as the app (utils/paydayLogic) for every spelling', () => {
        for (const f of ['irregular', 'ondemand', 'on_demand', 'on-demand', 'On Demand', 'monthly', 'weekly', 'bi_weekly', '', null, undefined]) {
            expect(isIrregularPayFrequency(f as string | null | undefined)).toBe(isIrregularFrequency(f as string | null | undefined));
        }
    });
});

describe('everyone else is unchanged', () => {
    it('monthly: next_payday == today fires, pay_day == today fires, otherwise not', () => {
        expect(isPaydayToday({ next_payday: TODAY, pay_day: null, pay_frequency: 'monthly' }, TODAY)).toBe(true);
        expect(isPaydayToday({ next_payday: '2026-10-01', pay_day: 18, pay_frequency: 'monthly' }, TODAY)).toBe(true);
        expect(isPaydayToday({ next_payday: '2026-11-25', pay_day: 25, pay_frequency: 'monthly' }, TODAY)).toBe(false);
    });

    it('clamps pay_day 31 to the last day of a short month', () => {
        expect(isPaydayToday({ next_payday: null, pay_day: 31, pay_frequency: 'monthly' }, '2026-11-30')).toBe(true);
    });

    it('weekly and bi-weekly follow the anchor modulo 7 / 14', () => {
        expect(cadenceStepDaysFor('weekly')).toBe(7);
        expect(cadenceStepDaysFor('Bi-Weekly')).toBe(14);
        expect(cadenceStepDaysFor('monthly')).toBeNull();
        expect(isPaydayToday({ next_payday: '2026-11-04', pay_day: null, pay_frequency: 'weekly' }, TODAY)).toBe(true);
        expect(isPaydayToday({ next_payday: '2026-11-05', pay_day: null, pay_frequency: 'weekly' }, TODAY)).toBe(false);
        expect(isPaydayToday({ next_payday: '2026-11-04', pay_day: null, pay_frequency: 'bi_weekly' }, TODAY)).toBe(true);
    });

    it('no profile is never payday', () => {
        expect(isPaydayToday(null, TODAY)).toBe(false);
        expect(isPaydayToday(undefined, TODAY)).toBe(false);
    });
});

it('payday-autosave gates through the shared function and does not re-inline the old check', () => {
    const src = readFileSync(join(__dirname, '..', 'supabase/functions/payday-autosave/index.ts'), 'utf8');
    expect(src).toContain("from '../_shared/paydayGate.ts'");
    expect(src).toContain('isPaydayToday(profile, todayUtc)');
    expect(src).not.toContain('nextPaydayIsToday');
});

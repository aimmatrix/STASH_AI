/**
 * profiles.stretch_horizon_days has a live CHECK BETWEEN 1 AND 365, and an unchanged income save
 * must not shrink the rolling fallback. (Review findings on the income screen.)
 */
process.env.TZ = 'Europe/London';

jest.mock('expo-calendar', () => ({
    requestCalendarPermissionsAsync: jest.fn(), getCalendarsAsync: jest.fn(), getEventsAsync: jest.fn(), EntityTypes: { EVENT: 'event' },
}));

import fs from 'fs';
import path from 'path';
import {
    DEFAULT_STRETCH_HORIZON_DAYS,
    MAX_STRETCH_HORIZON_DAYS,
    clampStretchHorizonDays,
    resolveStretchEnd,
    stretchHorizonToShow,
    stretchNextPaydayForSave,
    stretchSavePayload,
} from '../lib/stretchHorizon';

const NOW = new Date(2026, 10, 5, 12);

describe('clampStretchHorizonDays', () => {
    it('keeps the column\'s 1..365 range', () => {
        expect(MAX_STRETCH_HORIZON_DAYS).toBe(365);
        expect(clampStretchHorizonDays(400)).toBe(365);
        expect(clampStretchHorizonDays(365)).toBe(365);
        expect(clampStretchHorizonDays(0)).toBe(DEFAULT_STRETCH_HORIZON_DAYS);
        expect(clampStretchHorizonDays(-5)).toBe(DEFAULT_STRETCH_HORIZON_DAYS);
        expect(clampStretchHorizonDays(14.6)).toBe(15);
        expect(clampStretchHorizonDays(Number.NaN)).toBe(30);
    });
});

describe('stretchHorizonToShow', () => {
    const end = (next_payday: string | null, stored = 30) => resolveStretchEnd({ next_payday, stretch_horizon_days: stored }, NOW);

    it('shows the days left to a saved date', () => {
        expect(stretchHorizonToShow({ irregular: true, end: end('2026-11-19'), storedHorizonDays: 30 })).toBe(14);
    });
    it('a date more than 365 days out shows the stored horizon instead (never a figure the column refuses)', () => {
        const far = end('2028-01-01');
        expect(far.daysLeft).toBeGreaterThan(365);
        expect(stretchHorizonToShow({ irregular: true, end: far, storedHorizonDays: 45 })).toBe(45);
    });
    it('exactly 365 days is still shown', () => {
        expect(stretchHorizonToShow({ irregular: true, end: end('2027-11-05'), storedHorizonDays: 30 })).toBe(365);
    });
    it('no date, or a pay-cycle user, shows the stored horizon', () => {
        expect(stretchHorizonToShow({ irregular: true, end: end(null, 21), storedHorizonDays: 21 })).toBe(21);
        expect(stretchHorizonToShow({ irregular: false, end: end('2026-11-19'), storedHorizonDays: 30 })).toBe(30);
    });
});

describe('stretchSavePayload', () => {
    const base = { income_amount: 0, stretch_horizon_days: 14, pay_frequency: 'irregular' };

    it('a kept date leaves the horizon out, so an unchanged save cannot shrink the fallback', () => {
        // The field showed the 14 days LEFT to the saved date; it must not be written back over the stored 30.
        const kept = stretchNextPaydayForSave({ hasIncomeEstimate: false, wasIrregular: true, horizonDays: 14, loadedHorizonDays: 14, now: NOW });
        expect(kept).toBeUndefined();
        const out = stretchSavePayload(base, kept);
        expect(out).not.toHaveProperty('stretch_horizon_days');
        expect(out).not.toHaveProperty('next_payday');
        expect(out.income_amount).toBe(0);
    });
    it('a changed horizon writes the new date AND the horizon', () => {
        const date = stretchNextPaydayForSave({ hasIncomeEstimate: false, wasIrregular: true, horizonDays: 21, loadedHorizonDays: 14, now: NOW });
        expect(date).toBe('2026-11-26');
        expect(stretchSavePayload({ ...base, stretch_horizon_days: 21 }, date)).toMatchObject({ next_payday: '2026-11-26', stretch_horizon_days: 21 });
    });
    it('a cleared date still writes a horizon inside 1..365', () => {
        expect(stretchSavePayload({ ...base, stretch_horizon_days: 900 }, null)).toMatchObject({ next_payday: null, stretch_horizon_days: 365 });
    });
    it('does not mutate its input', () => {
        const input = { ...base };
        stretchSavePayload(input, undefined);
        expect(input).toEqual(base);
    });
});

describe('the income screen', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'app/profile/income.tsx'), 'utf8');
    it('clamps the horizon it writes and goes through stretchSavePayload / stretchHorizonToShow', () => {
        expect(src).toContain('stretch_horizon_days: clampStretchHorizonDays(stretchHorizonDays)');
        expect(src).toContain('stretchSavePayload(payload, stretchDate)');
        expect(src).toContain('stretchHorizonToShow({');
    });
});

describe('an irregular earner\'s date is an expectation, not pay landing', () => {
    it('the audit payday banner reads pay_frequency before treating next_payday as today\'s pay', () => {
        const src = fs.readFileSync(path.join(__dirname, '../app/(tabs)/audit.tsx'), 'utf8');
        expect(src).toMatch(/PAYDAY_BANNER_COLUMNS = '[^']*pay_frequency/);
        expect(src).toMatch(/pay_frequency !== 'irregular' && isSameDay\(profile\?\.next_payday\)/);
    });
});

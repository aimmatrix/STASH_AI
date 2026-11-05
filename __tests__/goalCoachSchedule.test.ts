/**
 * lib/goalCoach/schedule.ts — exact contribution schedules in minor units.
 */
import {
    contributionDates,
    contributionDatesInWindow,
    nextDueAfter,
    nextDueOnOrAfter,
    projectFinish,
    requiredPace,
    storedDateToKey,
    toMinor,
} from '../lib/goalCoach/schedule';

describe('contributionDates', () => {
    it('counts weekly opportunities on or before the deadline, inclusive', () => {
        expect(contributionDates('2026-10-08', 'weekly', '2026-10-29')).toEqual([
            '2026-10-08', '2026-10-15', '2026-10-22', '2026-10-29',
        ]);
        expect(contributionDates('2026-10-08', 'weekly', '2026-10-28')).toHaveLength(3);
    });

    it('steps fortnightly by 14 calendar days across the October clock change', () => {
        // UK clocks go back on 25 Oct 2026; a 25-hour day must not shift a date.
        expect(contributionDates('2026-10-20', 'fortnightly', '2026-11-30')).toEqual([
            '2026-10-20', '2026-11-03', '2026-11-17',
        ]);
    });

    it('keeps the monthly anchor day and clamps to month end (a month is not four weeks)', () => {
        expect(contributionDates('2027-01-31', 'monthly', '2027-05-31')).toEqual([
            '2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2027-05-31',
        ]);
    });

    it('handles leap years', () => {
        expect(contributionDates('2028-01-29', 'monthly', '2028-03-31')).toEqual([
            '2028-01-29', '2028-02-29', '2028-03-29',
        ]);
    });

    it('has no dates for a when-paid trigger or an invalid key', () => {
        expect(contributionDates('2026-10-08', 'when_paid', '2027-01-01')).toEqual([]);
        expect(contributionDates('2026-02-30', 'weekly', '2027-01-01')).toEqual([]);
    });

    it('filters a half-open window', () => {
        expect(contributionDatesInWindow('2026-10-01', 'weekly', '2026-10-08', '2026-10-22')).toEqual([
            '2026-10-08', '2026-10-15',
        ]);
    });
});

describe('requiredPace', () => {
    it('divides the REMAINING amount by real opportunities, rounding up to a minor unit', () => {
        const pace = requiredPace({ remainingMinor: toMinor(100, 'GBP'), firstDueKey: '2026-10-08', cadence: 'weekly', deadlineKey: '2026-10-22' });
        expect(pace).toEqual({ opportunities: 3, perContributionMinor: 3334, deadlinePassed: false });
    });

    it('treats a deadline of today as one opportunity and a past deadline as passed', () => {
        expect(requiredPace({ remainingMinor: 5000, firstDueKey: '2026-10-08', cadence: 'weekly', deadlineKey: '2026-10-08' })?.opportunities).toBe(1);
        expect(requiredPace({ remainingMinor: 5000, firstDueKey: '2026-10-08', cadence: 'weekly', deadlineKey: '2026-10-07' })?.deadlinePassed).toBe(true);
    });

    it('respects 3-decimal currencies', () => {
        const pace = requiredPace({ remainingMinor: toMinor(10, 'OMR'), firstDueKey: '2026-10-08', cadence: 'weekly', deadlineKey: '2026-10-22' });
        expect(pace?.perContributionMinor).toBe(3334); // 3.334 OMR
    });
});

describe('projectFinish', () => {
    it('ends with a smaller final contribution on the right date', () => {
        expect(projectFinish({ remainingMinor: 36000, amountMinor: 3000, firstDueKey: '2026-10-08', cadence: 'weekly' }))
            .toEqual({ contributions: 12, finalContributionMinor: 3000, finishKey: '2026-12-24' });
        expect(projectFinish({ remainingMinor: 10000, amountMinor: 3000, firstDueKey: '2026-10-08', cadence: 'weekly' }))
            .toEqual({ contributions: 4, finalContributionMinor: 1000, finishKey: '2026-10-29' });
    });

    it('returns null when there is no schedule or nothing left', () => {
        expect(projectFinish({ remainingMinor: 1000, amountMinor: 500, firstDueKey: null, cadence: 'weekly' })).toBeNull();
        expect(projectFinish({ remainingMinor: 1000, amountMinor: 500, firstDueKey: '2026-10-08', cadence: 'when_paid' })).toBeNull();
        expect(projectFinish({ remainingMinor: 0, amountMinor: 500, firstDueKey: '2026-10-08', cadence: 'weekly' })).toBeNull();
    });
});

describe('dates', () => {
    it('reads a stored timestamptz as the local calendar day and keeps bare keys', () => {
        expect(storedDateToKey('2026-12-01')).toBe('2026-12-01');
        expect(storedDateToKey('2026-02-30')).toBeNull();
        expect(storedDateToKey(null)).toBeNull();
    });

    it('finds the next due date on or after today', () => {
        expect(nextDueOnOrAfter('2026-10-01', 'weekly', '2026-10-08')).toBe('2026-10-08');
        expect(nextDueOnOrAfter('2026-10-01', 'weekly', '2026-10-09')).toBe('2026-10-15');
        expect(nextDueOnOrAfter(null, 'weekly', '2026-10-09')).toBeNull();
        // The next date a phone reminder can arrive is never today.
        expect(nextDueAfter('2026-10-08', 'weekly', '2026-10-08')).toBe('2026-10-15');
        expect(nextDueAfter('2026-10-20', 'weekly', '2026-10-08')).toBe('2026-10-20');
        expect(nextDueAfter(null, 'weekly', '2026-10-08')).toBeNull();
    });
});

// __tests__/summerDisplay.test.ts
//
// The Summer Challenge display helpers do calendar-date maths on bare
// 'YYYY-MM-DD' day keys. Parsing those at midnight UTC and formatting them in
// any westward zone lands on the previous day, which is exactly how a "19 days
// left" countdown quietly becomes 18. These lock the anchoring down.

jest.mock('expo-file-system/legacy', () => ({
    readAsStringAsync: jest.fn(),
    EncodingType: { Base64: 'base64' },
}));
jest.mock('../lib/supabase', () => ({ supabase: {} }));

import { formatShortDate, formatWeekRange, seasonDaysLeft } from '../lib/summerChallenge';

describe('formatWeekRange', () => {
    it('states the month once when the week sits inside one month', () => {
        // Mon 10 Aug 2026 → Sun 16 Aug 2026.
        expect(formatWeekRange('2026-08-10')).toBe('Mon 10 – Sun 16 Aug');
    });

    it('states both months when the week straddles a boundary', () => {
        // Mon 31 Aug 2026 → Sun 6 Sep 2026. en-GB abbreviates September to
        // "Sept", not "Sep" — the locale's call, not ours to override.
        expect(formatWeekRange('2026-08-31')).toBe('Mon 31 Aug – Sun 6 Sept');
    });

    it('starts on the day the key names, never the day before', () => {
        expect(formatWeekRange('2026-08-10').startsWith('Mon 10')).toBe(true);
        expect(formatWeekRange('2026-09-07').startsWith('Mon 7')).toBe(true);
    });

    it('falls back to the raw key rather than throwing on junk', () => {
        expect(formatWeekRange('not-a-date')).toBe('not-a-date');
    });
});

describe('seasonDaysLeft', () => {
    it('counts whole days to the season end, inclusive of today', () => {
        const now = new Date('2026-08-15T09:00:00Z');
        expect(seasonDaysLeft('2026-09-03', now)).toBe(19);
    });

    it('is zero on the final day, not negative', () => {
        expect(seasonDaysLeft('2026-08-15', new Date('2026-08-15T09:00:00Z'))).toBe(0);
    });

    it('clamps to zero once the season has ended', () => {
        expect(seasonDaysLeft('2026-08-01', new Date('2026-08-15T09:00:00Z'))).toBe(0);
    });

    it('does not lose a day late in the London evening', () => {
        // 23:30 London on 15 Aug (BST) is 22:30 UTC — still the 15th locally.
        expect(seasonDaysLeft('2026-09-03', new Date('2026-08-15T22:30:00Z'))).toBe(19);
    });

    it('returns null when the season bounds are absent', () => {
        expect(seasonDaysLeft(undefined)).toBeNull();
    });
});

describe('formatShortDate', () => {
    it('renders a paid-on date as day + short month', () => {
        expect(formatShortDate('2026-08-04T10:00:00Z')).toBe('4 Aug');
    });

    it('returns an empty string rather than throwing on junk', () => {
        expect(formatShortDate('nonsense')).toBe('');
    });
});

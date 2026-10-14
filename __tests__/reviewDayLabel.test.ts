/**
 * __tests__/reviewDayLabel.test.ts — the scan review's day label.
 * Runs in a DST zone so the 26 Oct clock change is really crossed.
 */
process.env.TZ = 'Europe/London';
import { reviewDayLabel } from '../lib/scanBalanceMatch';

const words = { today: 'Today', yesterday: 'Yesterday' };

describe('reviewDayLabel', () => {
    it('says Today and Yesterday', () => {
        expect(reviewDayLabel('2026-10-14', '2026-10-14', 'en', words)).toBe('Today');
        expect(reviewDayLabel('2026-10-13', '2026-10-14', 'en', words)).toBe('Yesterday');
    });

    it('older days read weekday, day, month', () => {
        expect(reviewDayLabel('2026-10-10', '2026-10-14', 'en', words)).toBe('Sat 10 Oct');
    });

    it('stays Yesterday across the October clock change', () => {
        expect(reviewDayLabel('2026-10-25', '2026-10-26', 'en', words)).toBe('Yesterday');
    });

    it('falls back to the raw text for a non-date', () => {
        expect(reviewDayLabel('soon', '2026-10-14', 'en', words)).toBe('soon');
    });
});

import {
    computeDaysSaving,
    computeGoalsCrushed,
    formatMemberSince,
} from '../lib/shareCardStats';

describe('computeGoalsCrushed', () => {
    it('counts goals where current >= a positive target', () => {
        const goals = [
            { current_amount: 100, target_amount: 100 }, // exactly met
            { current_amount: 150, target_amount: 100 }, // exceeded
            { current_amount: 50, target_amount: 100 }, // under
        ];
        expect(computeGoalsCrushed(goals)).toBe(2);
    });

    it('ignores null and zero targets', () => {
        const goals = [
            { current_amount: 100, target_amount: null },
            { current_amount: 100, target_amount: 0 },
            { current_amount: 0, target_amount: 0 },
        ];
        expect(computeGoalsCrushed(goals)).toBe(0);
    });

    it('ignores null current amounts', () => {
        const goals = [{ current_amount: null, target_amount: 100 }];
        expect(computeGoalsCrushed(goals)).toBe(0);
    });

    it('returns 0 for an empty list', () => {
        expect(computeGoalsCrushed([])).toBe(0);
    });
});

describe('computeDaysSaving', () => {
    const now = new Date('2026-06-12T12:00:00.000Z');

    it('counts whole days since creation', () => {
        expect(computeDaysSaving('2026-06-02T12:00:00.000Z', now)).toBe(10);
    });

    it('clamps to a minimum of 1 for same-day creation', () => {
        expect(computeDaysSaving('2026-06-12T06:00:00.000Z', now)).toBe(1);
    });

    it('clamps future dates to 1', () => {
        expect(computeDaysSaving('2026-07-01T00:00:00.000Z', now)).toBe(1);
    });

    it('returns 1 for null/undefined/invalid input', () => {
        expect(computeDaysSaving(null, now)).toBe(1);
        expect(computeDaysSaving(undefined, now)).toBe(1);
        expect(computeDaysSaving('not-a-date', now)).toBe(1);
    });
});

describe('formatMemberSince', () => {
    it('formats month + year in en-US', () => {
        expect(formatMemberSince('2026-03-15T00:00:00.000Z', 'en-US')).toBe('Mar 2026');
    });

    it('returns empty string for null/undefined/invalid input', () => {
        expect(formatMemberSince(null, 'en-US')).toBe('');
        expect(formatMemberSince(undefined, 'en-US')).toBe('');
        expect(formatMemberSince('not-a-date', 'en-US')).toBe('');
    });
});

import { graduationYearOptions, minGraduationYear } from '../lib/studentGraduationYear';

describe('graduation year window', () => {
    it('keeps the current year until the academic year ends on 1 September', () => {
        expect(minGraduationYear(new Date('2026-08-31T23:59:59Z'))).toBe(2026);
        expect(minGraduationYear(new Date('2026-09-01T00:00:00Z'))).toBe(2027);
        expect(minGraduationYear(new Date('2027-01-15T12:00:00Z'))).toBe(2027);
    });
    it('offers eight years starting from the earliest valid one, matching the server range', () => {
        const years = graduationYearOptions(new Date('2026-09-14T12:00:00Z'));
        expect(years).toEqual([2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034]);
    });
});

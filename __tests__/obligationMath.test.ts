import {
    defaultDueDateForFrequency,
    obligationMonthlyNeeded,
} from '../lib/obligationMath';

describe('obligationMonthlyNeeded', () => {
    const today = new Date('2026-05-23T12:00:00');

    it('monthly £240 stays £240/mo even when due date is 12 months out', () => {
        expect(
            obligationMonthlyNeeded(240, 'monthly', '2027-05-23', today),
        ).toBe(240);
    });

    it('yearly £600 due in 10 months sinks at £60/mo', () => {
        expect(
            obligationMonthlyNeeded(600, 'yearly', '2027-03-23', today),
        ).toBe(60);
    });

    it('quarterly £300 averages £100/mo', () => {
        expect(
            obligationMonthlyNeeded(300, 'quarterly', '2027-05-23', today),
        ).toBe(100);
    });

    it('weekly £50 ≈ £216.67/mo', () => {
        expect(
            obligationMonthlyNeeded(50, 'weekly', '2027-05-23', today),
        ).toBe(216.67);
    });
});

describe('defaultDueDateForFrequency', () => {
    const from = new Date('2026-05-23T12:00:00');

    it('monthly defaults to ~1 month ahead', () => {
        const d = defaultDueDateForFrequency('monthly', from);
        expect(d.getFullYear()).toBe(2026);
        expect(d.getMonth()).toBe(5); // June (0-indexed)
    });
});

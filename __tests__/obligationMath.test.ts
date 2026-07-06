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

    it('OMR (3dp / baisa): yearly 60.5 rial due in 10 months sinks preserving the 3rd decimal', () => {
        expect(
            obligationMonthlyNeeded(60.5, 'yearly', '2027-03-23', today, 'OMR'),
        ).toBe(6.05);
    });

    it('OMR (3dp / baisa): monthly 12.3456 rial stays at 3dp precision, not truncated to 2dp', () => {
        expect(
            obligationMonthlyNeeded(12.3456, 'monthly', '2027-05-23', today, 'OMR'),
        ).toBe(12.346);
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

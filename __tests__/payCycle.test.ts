import { calculateDailySafeToSpend, daysUntilPayday, getPayCycle } from '../utils/payCycle';

describe('pay cycle helpers', () => {
    it('uses next_payday rather than the calendar month end', () => {
        const cycle = getPayCycle(
            { next_payday: '2026-05-25', pay_day: 25, working_days_only: false },
            new Date(2026, 3, 30),
        );

        expect(cycle.cycleStart).toEqual(new Date(2026, 3, 25));
        expect(cycle.nextPayday).toEqual(new Date(2026, 4, 25));
        expect(cycle.daysRemaining).toBe(25);
    });

    it('rolls a stale next_payday forward using pay_day', () => {
        const cycle = getPayCycle(
            { next_payday: '2026-04-25', pay_day: 25, working_days_only: false },
            new Date(2026, 3, 30),
        );

        expect(cycle.cycleStart).toEqual(new Date(2026, 3, 25));
        expect(cycle.nextPayday).toEqual(new Date(2026, 4, 25));
        expect(cycle.daysRemaining).toBe(25);
    });

    it('falls back to the calendar month when payday is not configured', () => {
        const cycle = getPayCycle(null, new Date(2026, 3, 30));

        expect(cycle.cycleStart).toEqual(new Date(2026, 3, 1));
        expect(cycle.nextPayday).toEqual(new Date(2026, 4, 1));
        expect(cycle.daysRemaining).toBe(1);
    });

    it('keeps the payday date exclusive when counting spendable days', () => {
        expect(daysUntilPayday(new Date(2026, 3, 30), new Date(2026, 4, 25))).toBe(25);
    });

    it('spreads the remaining daily allowance across the pay cycle', () => {
        const safe = calculateDailySafeToSpend(640, 18.44, 0, 25);

        expect(safe).toBeCloseTo(24.8624);
    });
});

/**
 * __tests__/debtProjection.test.ts
 *
 * Coverage for lib/debtProjection.ts — the "debt-free by <Month Year>" figure
 * on the dashboard debt tile.
 *
 * This is a deliberate port of `runSimulation` in
 * supabase/functions/calculate-debt-payoff/index.ts at zero extra payment. The
 * tile and the (Pro) payoff plan inside DebtsAllModal must name the SAME month
 * or the app contradicts itself, so the behaviours that make them agree are
 * pinned here: the strategy tie-breaks, the freed-minimum rollover, the
 * last-payoff-month (not loop-exit-month) date, and the null-not-a-guess
 * result when debts never amortise.
 */

import { projectDebtFree, type ProjectionDebt } from '../lib/debtProjection';

const JAN_2026 = new Date(2026, 0, 15);

function debt(over: Partial<ProjectionDebt> & { id: string }): ProjectionDebt {
    return {
        balance: 1000,
        interestRate: 0,
        minimumPayment: 100,
        ...over,
    };
}

describe('projectDebtFree', () => {
    it('returns nothing for an empty debt list', () => {
        expect(projectDebtFree([], 'avalanche', JAN_2026)).toEqual({
            debtFreeLabel: null,
            monthsToDebtFree: null,
        });
    });

    it('clears a single interest-free debt in balance / minimum months', () => {
        const result = projectDebtFree(
            [debt({ id: 'a', balance: 1200, minimumPayment: 100 })],
            'avalanche',
            JAN_2026,
        );
        expect(result.monthsToDebtFree).toBe(12);
        // Month 0 is January, so the 12th payment lands in December of the same year.
        expect(result.debtFreeLabel).toBe('Dec 2026');
    });

    it('rolls the freed minimum of a cleared debt into the next one', () => {
        // A clears in month 0, releasing £100/mo. B owes £300 and pays £100 of
        // its own: without the rollover it would take 3 months, with it, 2.
        const result = projectDebtFree(
            [
                debt({ id: 'a', balance: 100, minimumPayment: 100 }),
                debt({ id: 'b', balance: 300, minimumPayment: 100 }),
            ],
            'avalanche',
            JAN_2026,
        );
        expect(result.monthsToDebtFree).toBe(2);
        expect(result.debtFreeLabel).toBe('Feb 2026');
    });

    it('dates from the month the LAST debt cleared, not the loop exit', () => {
        // Regression guard: the server had this exact bug — the headline said
        // one month later than the final row of its own payoff schedule.
        const result = projectDebtFree(
            [debt({ id: 'a', balance: 100, minimumPayment: 100 })],
            'avalanche',
            JAN_2026,
        );
        expect(result.monthsToDebtFree).toBe(1);
        expect(result.debtFreeLabel).toBe('Jan 2026');
    });

    it('rolls the year over correctly past December', () => {
        const result = projectDebtFree(
            [debt({ id: 'a', balance: 1500, minimumPayment: 100 })],
            'avalanche',
            new Date(2026, 10, 3), // November 2026
        );
        expect(result.monthsToDebtFree).toBe(15);
        expect(result.debtFreeLabel).toBe('Jan 2028');
    });

    it('returns null rather than a fictional date when the minimum is zero', () => {
        expect(
            projectDebtFree(
                [debt({ id: 'a', balance: 500, minimumPayment: 0 })],
                'avalanche',
                JAN_2026,
            ),
        ).toEqual({ debtFreeLabel: null, monthsToDebtFree: null });
    });

    it('returns null when the minimum never covers the monthly interest', () => {
        // £5,000 at 24% APR accrues £100/mo; a £50 minimum grows the balance.
        expect(
            projectDebtFree(
                [debt({ id: 'a', balance: 5000, interestRate: 24, minimumPayment: 50 })],
                'avalanche',
                JAN_2026,
            ),
        ).toEqual({ debtFreeLabel: null, monthsToDebtFree: null });
    });

    it('returns null when only ONE of several debts never amortises', () => {
        // Partial success is not a debt-free date. The server reports the
        // stalled debt in `unresolved_debts` and nulls the headline; the tile
        // has no room for that nuance, so it shows nothing at all.
        //
        // The stuck debt accrues ~£5,000/mo of interest against a £5 minimum,
        // so even the £100/mo freed by the first debt clearing never catches up.
        const result = projectDebtFree(
            [
                debt({ id: 'ok', balance: 200, minimumPayment: 100 }),
                debt({ id: 'stuck', balance: 200_000, interestRate: 30, minimumPayment: 5 }),
            ],
            'avalanche',
            JAN_2026,
        );
        expect(result.debtFreeLabel).toBeNull();
        expect(result.monthsToDebtFree).toBeNull();
    });

    it('still reports a date for a debt that takes decades but does clear', () => {
        // The 600-month cap is a safety net, not a "too far away" filter — a
        // genuine 19-year payoff is a real answer and must not read as null.
        const result = projectDebtFree(
            [
                debt({ id: 'ok', balance: 200, minimumPayment: 100 }),
                debt({ id: 'slow', balance: 5000, interestRate: 24, minimumPayment: 5 }),
            ],
            'avalanche',
            JAN_2026,
        );
        expect(result.debtFreeLabel).toBe('Feb 2045');
    });

    it('orders avalanche by APR and snowball by balance', () => {
        // Two debts, one £500 pot of cash freed per month between them. The
        // strategies target different debts first, so the total interest — and
        // therefore the finish month — differs.
        const debts = [
            debt({ id: 'big-cheap', balance: 4000, interestRate: 5, minimumPayment: 100 }),
            debt({ id: 'small-dear', balance: 800, interestRate: 30, minimumPayment: 100 }),
        ];
        const avalanche = projectDebtFree(debts, 'avalanche', JAN_2026);
        const snowball = projectDebtFree(debts, 'snowball', JAN_2026);

        // Both finish, and avalanche (highest APR first) is never slower.
        expect(avalanche.monthsToDebtFree).not.toBeNull();
        expect(snowball.monthsToDebtFree).not.toBeNull();
        expect(avalanche.monthsToDebtFree!).toBeLessThanOrEqual(snowball.monthsToDebtFree!);
    });

    it('does not mutate the debts it is given', () => {
        const debts = [debt({ id: 'a', balance: 1200, minimumPayment: 100 })];
        const snapshot = JSON.parse(JSON.stringify(debts));
        projectDebtFree(debts, 'avalanche', JAN_2026);
        expect(debts).toEqual(snapshot);
    });

    it('breaks equal-APR ties deterministically', () => {
        // Every 0% debt ties with every other under avalanche. Without an
        // explicit tie-break the result would depend on row order from Postgres,
        // so the same inputs could produce different dates on different loads.
        const a = debt({ id: 'a', balance: 300, minimumPayment: 100 });
        const b = debt({ id: 'b', balance: 900, minimumPayment: 100 });
        expect(projectDebtFree([a, b], 'avalanche', JAN_2026)).toEqual(
            projectDebtFree([b, a], 'avalanche', JAN_2026),
        );
    });
});

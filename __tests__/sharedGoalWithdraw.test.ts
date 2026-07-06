import {
    computeSharedRefundCredit,
    contributionAmountLabel,
    sharedWithdrawAvailable,
} from '../lib/sharedGoalWithdraw';

describe('shared goal withdraw helpers', () => {
    it('computes a member net withdrawable amount from their own rows only', () => {
        expect(sharedWithdrawAvailable([
            { amount: 100, withdrawn_amount: 25, contributor_id: 'member-a' },
            { amount: 50, withdrawn_amount: 0, contributor_id: 'member-b' },
            { amount: 10, withdrawn_amount: 10, contributor_id: 'member-a' },
        ], 'member-a')).toBe(75);
    });

    it('labels positive and negative contribution history rows clearly', () => {
        expect(contributionAmountLabel(20, '£20.00')).toBe('+£20.00 deposited');
        expect(contributionAmountLabel(-15, '£15.00')).toBe('−£15.00 withdrawn');
    });
});

describe('computeSharedRefundCredit', () => {
    // Regression for the cross-currency shared-withdraw wallet credit bug:
    // the RPC's `refunded_source_amount` is denominated in the CONTRIBUTION's
    // source currency (e.g. the 100 USD the contributor typed), not the
    // viewer's profile currency. Crediting that raw value directly credits
    // the wrong magnitude whenever those two currencies differ. The correct
    // credit is `withdrawn` (goal-currency) converted goal -> profile.
    it('uses the goal-currency amount (withdrawn), not the raw source amount, when goal === profile currency', () => {
        // Goal GBP, contribution source 100 USD @ exchange_rate 0.8 (goal per
        // source) => contribution equivalent to 80 GBP in the goal. Viewer
        // profile is also GBP, so no conversion needed — credit is 80, not 100.
        const credit = computeSharedRefundCredit(80, 'GBP', 'GBP', 1);
        expect(credit).toBe(80);
    });

    it('converts the goal-currency amount to the viewer profile currency when they differ', () => {
        // Same 80 GBP goal-currency withdrawal, but viewer profile is EUR with
        // a GBP -> EUR rate of 1.15 => credit should be 92 EUR.
        const credit = computeSharedRefundCredit(80, 'GBP', 'EUR', 1.15);
        expect(credit).toBe(92);
    });

    it('falls back to the unconverted goal-currency amount when no rate is available', () => {
        const credit = computeSharedRefundCredit(80, 'GBP', 'EUR', null);
        expect(credit).toBe(80);
    });

    it('returns 0 for a non-finite withdrawn amount', () => {
        expect(computeSharedRefundCredit(NaN, 'GBP', 'GBP', 1)).toBe(0);
    });
});

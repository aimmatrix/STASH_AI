import {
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

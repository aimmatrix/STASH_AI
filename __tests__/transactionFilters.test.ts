import {
    isCountableSpend,
    isCountableIncome,
    isInternalTransfer,
    isForeignLinkedTxn,
    isLinkedCreditCardRepayment,
} from '../lib/transactionFilters';

describe('isCountableSpend', () => {
    it('counts a normal negative expense', () => {
        expect(isCountableSpend({ amount: -12.5, category: 'Food' })).toBe(true);
    });

    it('ignores positive amounts (income / refunds)', () => {
        expect(isCountableSpend({ amount: 6, category: 'Split bill' })).toBe(false);
        expect(isCountableSpend({ amount: 0, category: 'Food' })).toBe(false);
    });

    it('excludes internal transfers (pot / goal moves)', () => {
        expect(isCountableSpend({ amount: -99.98, category: 'Manual Stash' })).toBe(false);
        expect(isCountableSpend({ amount: -335, category: 'Goal' })).toBe(false);
    });

    it('excludes linked credit-card repayments already represented by card purchases', () => {
        const repayment = {
            amount: -500,
            category: 'Credit Card Payment',
            bank_account_id: 'linked-current-account',
        };
        expect(isLinkedCreditCardRepayment(repayment)).toBe(true);
        expect(isCountableSpend(repayment)).toBe(false);
        expect(isCountableSpend({ ...repayment, bank_account_id: null })).toBe(true);
    });

    // Regression: a downward "Manual Balance Adjustment" (a balance reset) must
    // NOT count as spend, or it inflates cycle/monthly spend and zeroes
    // safe-to-spend. Symmetric with isCountableIncome.
    it('excludes manual balance Adjustment rows', () => {
        expect(isCountableSpend({ amount: -5908.54, category: 'Adjustment' })).toBe(false);
    });

    it('handles string and nullish amounts safely', () => {
        expect(isCountableSpend({ amount: '-10.00', category: 'Food' })).toBe(true);
        expect(isCountableSpend({ amount: null, category: 'Food' })).toBe(false);
        expect(isCountableSpend({ amount: undefined, category: 'Food' })).toBe(false);
    });
});

describe('isCountableIncome', () => {
    it('counts a normal positive income row', () => {
        expect(isCountableIncome({ amount: 800, category: 'Income' })).toBe(true);
    });

    it('excludes Adjustment and internal transfers', () => {
        expect(isCountableIncome({ amount: 5908.54, category: 'Adjustment' })).toBe(false);
        expect(isCountableIncome({ amount: 99.98, category: 'Manual Stash' })).toBe(false);
        expect(isCountableIncome({ amount: 335, category: 'Goal' })).toBe(false);
    });

    it('does not count a linked credit-card repayment credit as income', () => {
        expect(isCountableIncome({
            amount: 500,
            description: 'Payment to my credit card',
            bank_account_id: 'linked-card',
        })).toBe(false);
    });

    it('ignores negative amounts', () => {
        expect(isCountableIncome({ amount: -10, category: 'Food' })).toBe(false);
    });
});

describe('isInternalTransfer', () => {
    it('flags Manual Stash and Goal only', () => {
        expect(isInternalTransfer('Manual Stash')).toBe(true);
        expect(isInternalTransfer('Goal')).toBe(true);
        expect(isInternalTransfer('Adjustment')).toBe(false);
        expect(isInternalTransfer('Food')).toBe(false);
        expect(isInternalTransfer(null)).toBe(false);
    });
});

describe('isForeignLinkedTxn', () => {
    it('flags a foreign-currency LINKED-account row', () => {
        expect(isForeignLinkedTxn({ currency_code: 'EUR', bank_account_id: 'acc-1' }, 'GBP')).toBe(true);
    });

    it('is case-insensitive on the currency comparison', () => {
        expect(isForeignLinkedTxn({ currency_code: 'eur', bank_account_id: 'acc-1' }, 'gbp')).toBe(true);
        expect(isForeignLinkedTxn({ currency_code: 'gbp', bank_account_id: 'acc-1' }, 'GBP')).toBe(false);
    });

    it('never flags a manual row (no bank_account_id), even on a currency mismatch', () => {
        expect(isForeignLinkedTxn({ currency_code: 'EUR', bank_account_id: null }, 'GBP')).toBe(false);
        expect(isForeignLinkedTxn({ currency_code: 'GBP', bank_account_id: undefined }, 'EUR')).toBe(false);
    });

    it('does not flag a home-currency linked row', () => {
        expect(isForeignLinkedTxn({ currency_code: 'GBP', bank_account_id: 'acc-1' }, 'GBP')).toBe(false);
    });

    it('excludes nothing when home currency or row currency is unknown (legacy-safe)', () => {
        expect(isForeignLinkedTxn({ currency_code: 'EUR', bank_account_id: 'acc-1' }, null)).toBe(false);
        expect(isForeignLinkedTxn({ currency_code: 'EUR', bank_account_id: 'acc-1' }, undefined)).toBe(false);
        expect(isForeignLinkedTxn({ currency_code: null, bank_account_id: 'acc-1' }, 'GBP')).toBe(false);
    });
});

describe('exclude_from_budget (visible but not counted — 20260824210000)', () => {
    test('an excluded expense stops counting as spend', () => {
        expect(isCountableSpend({ amount: -20, category: 'Food', exclude_from_budget: true })).toBe(false);
        expect(isCountableSpend({ amount: -20, category: 'Food', exclude_from_budget: false })).toBe(true);
    });

    test('an excluded credit stops counting as income', () => {
        expect(isCountableIncome({ amount: 50, category: 'Other', exclude_from_budget: true })).toBe(false);
        expect(isCountableIncome({ amount: 50, category: 'Other', exclude_from_budget: false })).toBe(true);
    });

    test('a missing or null flag keeps today\'s behaviour (counted)', () => {
        expect(isCountableSpend({ amount: -20, category: 'Food' })).toBe(true);
        expect(isCountableSpend({ amount: -20, category: 'Food', exclude_from_budget: null })).toBe(true);
        expect(isCountableIncome({ amount: 50, category: 'Other', exclude_from_budget: null })).toBe(true);
    });
});

import {
    computeSharedRefundCredit,
    contributionAmountLabel,
    mergeHistoryNewestFirst,
    parseSharedGoalWithdrawals,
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

describe('parseSharedGoalWithdrawals', () => {
    const good = {
        id: 'w1',
        withdrawer_id: 'u1',
        display_name: 'Sam',
        is_creator: false,
        amount: '200',
        created_at: '2026-10-06T16:17:14.177678+00:00',
    };

    it('keeps well-formed rows and coerces the numeric string Postgres returns', () => {
        expect(parseSharedGoalWithdrawals([good])).toEqual([
            { ...good, amount: 200, is_creator: false },
        ]);
    });

    it('returns an empty list for null, an error object, or a non-array payload', () => {
        expect(parseSharedGoalWithdrawals(null)).toEqual([]);
        expect(parseSharedGoalWithdrawals({ message: 'function does not exist' })).toEqual([]);
        expect(parseSharedGoalWithdrawals('nope')).toEqual([]);
    });

    it('drops rows that would render a nonsense line instead of showing them', () => {
        const rows = [
            { ...good, id: 'zero', amount: 0 },
            { ...good, id: 'nan', amount: 'abc' },
            { ...good, id: 'no-time', created_at: 'not a date' },
            { ...good, withdrawer_id: undefined },
            null,
            good,
        ];
        expect(parseSharedGoalWithdrawals(rows).map((r) => r.id)).toEqual(['w1']);
    });

    it('treats a negative amount as its magnitude and tolerates a missing name', () => {
        const [row] = parseSharedGoalWithdrawals([{ ...good, amount: -15, display_name: null }]);
        expect(row.amount).toBe(15);
        expect(row.display_name).toBe('');
    });
});

describe('mergeHistoryNewestFirst', () => {
    const dep = (id: string, at: string) => ({ id, created_at: at });

    it('interleaves withdrawals with deposits, newest first', () => {
        const merged = mergeHistoryNewestFirst(
            [dep('d2', '2026-10-05T10:00:00Z'), dep('d1', '2026-10-01T10:00:00Z')],
            [dep('w1', '2026-10-03T10:00:00Z'), dep('w2', '2026-10-06T10:00:00Z')],
        );
        expect(merged.map((r) => r.id)).toEqual(['w2', 'd2', 'w1', 'd1']);
    });

    it('puts a deposit above a withdrawal made at the same instant', () => {
        const merged = mergeHistoryNewestFirst(
            [dep('d', '2026-10-05T10:00:00Z')],
            [dep('w', '2026-10-05T10:00:00Z')],
        );
        expect(merged.map((r) => r.id)).toEqual(['d', 'w']);
    });

    it('returns the deposits untouched when nobody has withdrawn', () => {
        const deposits = [dep('d2', '2026-10-05T10:00:00Z'), dep('d1', '2026-10-01T10:00:00Z')];
        expect(mergeHistoryNewestFirst(deposits, [])).toEqual(deposits);
    });
});

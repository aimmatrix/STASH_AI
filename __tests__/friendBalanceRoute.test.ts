import { friendBalanceRoute } from '../lib/friendBalanceRoute';
import type { DebtLeg } from '../hooks/useSplitBills';

const leg = (billId: string): DebtLeg => ({
    billId,
    billTitle: 'Dinner',
    minor: 1250,
    currency: 'GBP',
    sign: 1,
});

describe('friendBalanceRoute', () => {
    it('opens the bill itself when they owe you and there is only one', () => {
        expect(friendBalanceRoute({ owesYou: true, soleLeg: leg('bill-1') }))
            .toBe('/split-bill/bill-1');
    });

    it('deep-links into the settle sheet when you owe them on a single bill', () => {
        // ?settle=1 is latched once per mount by app/split-bill/[id].tsx.
        expect(friendBalanceRoute({ owesYou: false, soleLeg: leg('bill-2') }))
            .toBe('/split-bill/bill-2?settle=1');
    });

    it('falls back to the per-person debts screen when the balance spans bills', () => {
        expect(friendBalanceRoute({ owesYou: true, soleLeg: null })).toBe('/split-bill/debts');
        expect(friendBalanceRoute({ owesYou: false, soleLeg: null })).toBe('/split-bill/debts');
    });

    it('never emits a settle deep link without a bill to settle', () => {
        // Guards the shape that would land the user on a screen with no target.
        expect(friendBalanceRoute({ owesYou: false, soleLeg: null })).not.toContain('settle=1');
    });
});

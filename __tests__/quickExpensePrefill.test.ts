import { setQuickExpensePrefill, takeQuickExpensePrefill } from '../lib/quickExpensePrefill';

beforeEach(() => {
    takeQuickExpensePrefill();
});

describe('quickExpensePrefill', () => {
    it('hands the prefill to the next open exactly once', () => {
        setQuickExpensePrefill({ amount: 3.5, description: 'Greggs', category: 'Food' }, 1_000);
        expect(takeQuickExpensePrefill(1_500)).toEqual({ amount: 3.5, description: 'Greggs', category: 'Food' });
        expect(takeQuickExpensePrefill(1_600)).toBeNull();
    });

    it('expires, so an unconsumed request never fills a later, unrelated open', () => {
        setQuickExpensePrefill({ description: 'Tesco' }, 1_000);
        expect(takeQuickExpensePrefill(1_000 + 10_001)).toBeNull();
    });

    it('treats null or an empty prefill as nothing to fill', () => {
        setQuickExpensePrefill({ description: 'Tesco' }, 1_000);
        setQuickExpensePrefill(null, 1_100);
        expect(takeQuickExpensePrefill(1_200)).toBeNull();
        setQuickExpensePrefill({}, 1_300);
        expect(takeQuickExpensePrefill(1_400)).toBeNull();
    });

    it('carries the plan check-in flag: yesterday, with or without a note', () => {
        setQuickExpensePrefill({ description: 'Night out', yesterday: true }, 1_000);
        expect(takeQuickExpensePrefill(1_100)).toEqual({ description: 'Night out', yesterday: true });
        // Yesterday alone is a real prefill, not "nothing to fill".
        setQuickExpensePrefill({ yesterday: true }, 2_000);
        expect(takeQuickExpensePrefill(2_100)).toEqual({ yesterday: true });
    });

    it('keeps its own copy of the prefill', () => {
        const prefill = { amount: 5 };
        setQuickExpensePrefill(prefill, 1_000);
        prefill.amount = 500;
        expect(takeQuickExpensePrefill(1_100)).toEqual({ amount: 5 });
    });
});

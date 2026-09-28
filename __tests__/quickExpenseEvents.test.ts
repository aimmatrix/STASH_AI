// __tests__/quickExpenseEvents.test.ts
//
// lib/quickExpenseEvents.ts: how the one expense form is told where an open
// came from (`entry`, and Home's `onAddMoney`) without every caller needing a
// prop/context path into the root-mounted sheet. Options are taken at most
// once and expire after 15s so a request the sheet never took can't leak into
// a later, unrelated open; `requestQuickExpenseOpen` additionally asks the
// sheet to open, for callers (a shake, a notification tap) that don't already
// have a mounted sheet to flip a `visible` prop on.

import {
    clearQuickExpenseOpenRequest,
    noteQuickExpenseOpen,
    requestQuickExpenseOpen,
    subscribeToQuickExpenseRequests,
    takeQuickExpenseOpenOptions,
} from '../lib/quickExpenseEvents';

afterEach(() => {
    clearQuickExpenseOpenRequest();
    takeQuickExpenseOpenOptions();
    jest.useRealTimers();
});

describe('quickExpenseEvents: taking options', () => {
    it('taking with nothing noted returns {}', () => {
        expect(takeQuickExpenseOpenOptions()).toEqual({});
    });

    it('is taken once: a second take gets nothing', () => {
        noteQuickExpenseOpen({ entry: 'home' });
        expect(takeQuickExpenseOpenOptions()).toEqual({ entry: 'home' });
        expect(takeQuickExpenseOpenOptions()).toEqual({});
    });

    it('is still fresh exactly at the 15s TTL, and gone just past it', () => {
        const t0 = 1_000_000;
        noteQuickExpenseOpen({ entry: 'plan_card' }, t0);
        expect(takeQuickExpenseOpenOptions(t0 + 15_000)).toEqual({ entry: 'plan_card' });

        noteQuickExpenseOpen({ entry: 'plan_card' }, t0);
        expect(takeQuickExpenseOpenOptions(t0 + 15_001)).toEqual({});
    });

    it('a later note replaces an earlier, untaken one', () => {
        noteQuickExpenseOpen({ entry: 'home' });
        noteQuickExpenseOpen({ entry: 'weekly_recap' });
        expect(takeQuickExpenseOpenOptions()).toEqual({ entry: 'weekly_recap' });
    });
});

describe('quickExpenseEvents: requesting an open', () => {
    it('notes the options for the next take', () => {
        requestQuickExpenseOpen({ entry: 'shake' });
        expect(takeQuickExpenseOpenOptions()).toEqual({ entry: 'shake' });
    });

    it('notifies every currently-subscribed listener, synchronously', () => {
        const a = jest.fn();
        const b = jest.fn();
        const unsubA = subscribeToQuickExpenseRequests(a);
        const unsubB = subscribeToQuickExpenseRequests(b);
        try {
            requestQuickExpenseOpen({ entry: 'push' });
            expect(a).toHaveBeenCalledTimes(1);
            expect(b).toHaveBeenCalledTimes(1);
        } finally {
            unsubA();
            unsubB();
        }
    });

    it('unsubscribing stops further notifications', () => {
        const listener = jest.fn();
        const unsubscribe = subscribeToQuickExpenseRequests(listener);
        unsubscribe();
        requestQuickExpenseOpen({ entry: 'siri_widget' });
        expect(listener).not.toHaveBeenCalled();
    });

    // A caller that subscribes AFTER the request (e.g. the root sheet mounts
    // slightly later than a cold-start notification tap that already called
    // requestQuickExpenseOpen) still gets caught up, asynchronously.
    it('a listener subscribing after a request still fires once (pending-open behaviour)', () => {
        jest.useFakeTimers();
        requestQuickExpenseOpen({ entry: 'weekly_recap' });
        const lateListener = jest.fn();
        const unsubscribe = subscribeToQuickExpenseRequests(lateListener);
        try {
            expect(lateListener).not.toHaveBeenCalled();
            jest.runOnlyPendingTimers();
            expect(lateListener).toHaveBeenCalledTimes(1);
        } finally {
            unsubscribe();
        }
    });

    it('clearQuickExpenseOpenRequest stops a later subscriber from being caught up', () => {
        jest.useFakeTimers();
        requestQuickExpenseOpen({ entry: 'check_in' });
        clearQuickExpenseOpenRequest();
        const lateListener = jest.fn();
        const unsubscribe = subscribeToQuickExpenseRequests(lateListener);
        try {
            jest.runOnlyPendingTimers();
            expect(lateListener).not.toHaveBeenCalled();
        } finally {
            unsubscribe();
        }
    });
});

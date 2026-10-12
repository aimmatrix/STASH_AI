// __tests__/quickExpenseEvents.test.ts
//
// lib/quickExpenseEvents.ts: how the one expense form is told where an open
// came from (`entry`, and Home's `onAddMoney`) without every caller needing a
// prop/context path into the root-mounted sheet. Options are taken at most
// once and expire after 15s so a request the sheet never took can't leak into
// a later, unrelated open; `requestQuickExpenseOpen` additionally asks the
// sheet to open, for callers (a shake, a notification tap) that don't already
// have a mounted sheet to flip a `visible` prop on.

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { render } from '@testing-library/react-native';
import {
    clearQuickExpenseOpenRequest,
    noteQuickExpenseOpen,
    noteQuickExpenseRouteEntryPoint,
    requestQuickExpenseOpen,
    subscribeToQuickExpenseRequests,
    takeQuickExpenseOpenOptions,
    takeQuickExpenseRouteEntryPoint,
} from '../lib/quickExpenseEvents';
import QuickExpenseShortcutRoute from '../app/quick-expense';

// The /quick-expense route (Siri, the widget, and the voice screen's "Type an expense").
// It reads no search params: the voice fallback's entry point travels in memory,
// so the route string and its params stay exactly what they were.
const mockReplace = jest.fn();
const mockRouter = { replace: mockReplace };
const mockUseLocalSearchParams = jest.fn(() => ({ from: 'voice' }));
jest.mock('expo-router', () => ({
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockUseLocalSearchParams(),
}));

afterEach(() => {
    clearQuickExpenseOpenRequest();
    takeQuickExpenseOpenOptions();
    takeQuickExpenseRouteEntryPoint();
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

    it('carries the analytics entry point (schema 2) alongside the legacy entry, unchanged', () => {
        noteQuickExpenseOpen({ entry: 'check_in', entryPoint: 'check_in_redirect' });
        expect(takeQuickExpenseOpenOptions()).toEqual({ entry: 'check_in', entryPoint: 'check_in_redirect' });
        requestQuickExpenseOpen({ entry: 'siri_widget', entryPoint: 'voice_fallback' });
        expect(takeQuickExpenseOpenOptions()).toEqual({ entry: 'siri_widget', entryPoint: 'voice_fallback' });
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

describe('quickExpenseEvents: the route entry point (analytics only)', () => {
    it('is taken once, and only while fresh (15 s)', () => {
        const t0 = 2_000_000;
        expect(takeQuickExpenseRouteEntryPoint(t0)).toBeUndefined();
        noteQuickExpenseRouteEntryPoint('voice_fallback', t0);
        expect(takeQuickExpenseRouteEntryPoint(t0 + 15_000)).toBe('voice_fallback');
        expect(takeQuickExpenseRouteEntryPoint(t0 + 15_000)).toBeUndefined();
        noteQuickExpenseRouteEntryPoint('voice_fallback', t0);
        expect(takeQuickExpenseRouteEntryPoint(t0 + 15_001)).toBeUndefined();
    });

    it('is separate from the open options: a request never consumes or overwrites it', () => {
        noteQuickExpenseRouteEntryPoint('voice_fallback');
        requestQuickExpenseOpen({ entry: 'home' });
        expect(takeQuickExpenseOpenOptions()).toEqual({ entry: 'home' });
        expect(takeQuickExpenseRouteEntryPoint()).toBe('voice_fallback');
    });
});

describe('/quick-expense route: where the open came from', () => {
    beforeEach(() => {
        mockReplace.mockClear();
        mockUseLocalSearchParams.mockClear();
    });

    it('a Siri or widget open is siri_widget, with no entry point of its own', () => {
        render(React.createElement(QuickExpenseShortcutRoute));
        expect(takeQuickExpenseOpenOptions()).toEqual({ entry: 'siri_widget' });
        expect(AsyncStorage.setItem).toHaveBeenCalledWith('pending_quick_expense_open', '1');
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
    });

    it('never reads the URL params (analytics adds nothing to the route)', () => {
        render(React.createElement(QuickExpenseShortcutRoute));
        expect(mockUseLocalSearchParams).not.toHaveBeenCalled();
        // Even a stray `?from=voice` is the plain Siri or widget open.
        expect(takeQuickExpenseOpenOptions()).toEqual({ entry: 'siri_widget' });
    });

    it('a voice_fallback noted right before navigating keeps the legacy entry and adds the entry point, once', () => {
        noteQuickExpenseRouteEntryPoint('voice_fallback');
        render(React.createElement(QuickExpenseShortcutRoute));
        expect(takeQuickExpenseOpenOptions()).toEqual({ entry: 'siri_widget', entryPoint: 'voice_fallback' });
        expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
        // Consumed: the next Siri or widget open is plain again.
        render(React.createElement(QuickExpenseShortcutRoute));
        expect(takeQuickExpenseOpenOptions()).toEqual({ entry: 'siri_widget' });
    });

    it('a stale note (over 15 s) is ignored', () => {
        noteQuickExpenseRouteEntryPoint('voice_fallback', Date.now() - 15_001);
        render(React.createElement(QuickExpenseShortcutRoute));
        expect(takeQuickExpenseOpenOptions()).toEqual({ entry: 'siri_widget' });
    });

    it('opens once per mount: a re-render with the same router does not open again', () => {
        const listener = jest.fn();
        const unsubscribe = subscribeToQuickExpenseRequests(listener);
        try {
            const view = render(React.createElement(QuickExpenseShortcutRoute));
            view.rerender(React.createElement(QuickExpenseShortcutRoute));
            expect(listener).toHaveBeenCalledTimes(1);
            expect(mockReplace).toHaveBeenCalledTimes(1);
        } finally {
            unsubscribe();
        }
    });
});

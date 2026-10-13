/**
 * __tests__/analyticsBus.test.ts
 *
 * Guards lib/analyticsBus.ts, the in-memory state analytics shares with product
 * code (final_design.md §B.3, §D.1, §E): the network cache behind `net`, the
 * ask/error registry the feedback prompt reads, event subscribers, busy
 * surfaces and the before-reset hooks. Nothing here may throw into a caller.
 */

import {
    ASK_EXPOSURE_EVENTS,
    __busySurfaceCountForTests,
    __resetAnalyticsBusForTests,
    getNetworkState,
    isAnyBusySurfaceVisible,
    lastAskAt,
    lastErrorAt,
    noteAnalyticsEvent,
    noteBusySurface,
    noteNetworkState,
    registerBeforeResetHook,
    runBeforeResetHooks,
    subscribeAnalyticsEvents,
} from '../lib/analyticsBus';

beforeEach(() => {
    __resetAnalyticsBusForTests();
    jest.restoreAllMocks();
});

describe('network cache', () => {
    it('starts unknown and follows the provider', () => {
        expect(getNetworkState()).toBe('unknown');
        noteNetworkState(true);
        expect(getNetworkState()).toBe('online');
        noteNetworkState(false);
        expect(getNetworkState()).toBe('offline');
        noteNetworkState(null);
        expect(getNetworkState()).toBe('unknown');
        noteNetworkState(true);
        noteNetworkState(undefined);
        expect(getNetworkState()).toBe('unknown');
    });
});

describe('ask registry', () => {
    it('lists exactly the ask-exposure events of the design', () => {
        expect([...ASK_EXPOSURE_EVENTS]).toEqual([
            'review_prompt_requested',
            'pmf_survey_shown',
            'notif_preprompt_shown',
            'paywall_viewed',
            'pro_welcome_shown',
            'feature_tour_shown',
            'whats_new_shown',
            'weekly_sts_intro_shown',
            'retention_save_shown',
            'atlas_memory_prompt_shown',
            'coach_style_prompt_shown',
            'roast_prompt_shown',
            'promo_offer_shown',
            'scan_subscription_prompt_shown',
            'checkin_gate_shown',
            'signup_prompt_viewed',
            'scan_gift_shown',
            'onboarding_offer',
        ]);
    });

    it('an ask-exposure event updates lastAskAt; any other event does not', () => {
        const now = jest.spyOn(Date, 'now');
        now.mockReturnValue(1_000);
        noteAnalyticsEvent('pot_created', {});
        expect(lastAskAt()).toBeNull();
        noteAnalyticsEvent('paywall_viewed', { trigger: 'upgrade' });
        expect(lastAskAt()).toBe(1_000);
        now.mockReturnValue(2_000);
        noteAnalyticsEvent('dashboard_viewed', {});
        expect(lastAskAt()).toBe(1_000);
        noteAnalyticsEvent('onboarding_offer', { action: 'shown' });
        expect(lastAskAt()).toBe(2_000);
        expect(lastErrorAt()).toBeNull();
    });
});

describe('error registry', () => {
    it('an error_code prop, a *_failed or a *_error name updates lastErrorAt', () => {
        const now = jest.spyOn(Date, 'now');
        now.mockReturnValue(10);
        noteAnalyticsEvent('expense_capture_result', { outcome: 'rows', error_code: '' });
        noteAnalyticsEvent('transaction_logged', { error_code: null });
        expect(lastErrorAt()).toBeNull();

        noteAnalyticsEvent('expense_capture_result', { outcome: 'error', error_code: 'timeout' });
        expect(lastErrorAt()).toBe(10);

        now.mockReturnValue(20);
        noteAnalyticsEvent('balance_checkin_failed', {});
        expect(lastErrorAt()).toBe(20);

        now.mockReturnValue(30);
        noteAnalyticsEvent('checkin_error', {});
        expect(lastErrorAt()).toBe(30);

        now.mockReturnValue(40);
        noteAnalyticsEvent('pot_created', { failed: true });
        expect(lastErrorAt()).toBe(30);
        expect(lastAskAt()).toBeNull();
    });
});

describe('subscribers', () => {
    it('every subscriber sees the event; a throwing one does not stop the others', () => {
        const seen: string[] = [];
        const unsubA = subscribeAnalyticsEvents((event) => seen.push(`a:${event}`));
        const unsubBad = subscribeAnalyticsEvents(() => {
            throw new Error('listener boom');
        });
        const unsubB = subscribeAnalyticsEvents((event, props) => seen.push(`b:${event}:${String(props.how)}`));

        expect(() => noteAnalyticsEvent('feedback_prompt_dismissed', { how: 'undo' })).not.toThrow();
        expect(seen).toEqual(['a:feedback_prompt_dismissed', 'b:feedback_prompt_dismissed:undo']);
        unsubA();
        unsubBad();
        unsubB();
    });

    it('subscribers get a frozen copy: one cannot change what the caller (or the next subscriber) sees', () => {
        const props: Record<string, unknown> = { how: 'undo', question_v: 1 };
        const seen: Readonly<Record<string, unknown>>[] = [];
        const unsubBad = subscribeAnalyticsEvents((_event, p) => {
            (p as Record<string, unknown>).x = 1;
        });
        const unsubDelete = subscribeAnalyticsEvents((_event, p) => {
            delete (p as Record<string, unknown>).how;
        });
        const unsubSpy = subscribeAnalyticsEvents((_event, p) => seen.push(p));

        expect(() => noteAnalyticsEvent('feedback_prompt_dismissed', props)).not.toThrow();
        // The caller's object goes on to posthog.capture untouched.
        expect(props).toEqual({ how: 'undo', question_v: 1 });
        expect(seen).toEqual([{ how: 'undo', question_v: 1 }]);
        expect(seen[0]).not.toBe(props);
        expect(Object.isFrozen(seen[0])).toBe(true);
        unsubBad();
        unsubDelete();
        unsubSpy();
    });

    it('unsubscribe stops delivery', () => {
        const fn = jest.fn();
        const unsubscribe = subscribeAnalyticsEvents(fn);
        noteAnalyticsEvent('a', {});
        unsubscribe();
        noteAnalyticsEvent('b', {});
        expect(fn).toHaveBeenCalledTimes(1);
        expect(fn).toHaveBeenCalledWith('a', {});
        unsubscribe(); // idempotent
    });

    it('a subscriber that unsubscribes itself mid-dispatch does not skip the next one', () => {
        const seen: string[] = [];
        const unsubFirst = subscribeAnalyticsEvents(() => {
            seen.push('first');
            unsubFirst();
        });
        const unsubSecond = subscribeAnalyticsEvents(() => seen.push('second'));
        noteAnalyticsEvent('x', {});
        noteAnalyticsEvent('y', {});
        expect(seen).toEqual(['first', 'second', 'second']);
        unsubSecond();
    });
});

describe('busy surfaces', () => {
    it('any visible surface makes the app busy until it is hidden', () => {
        expect(isAnyBusySurfaceVisible()).toBe(false);
        noteBusySurface('promo_banner', true);
        noteBusySurface('other_sheet', false);
        expect(isAnyBusySurfaceVisible()).toBe(true);
        noteBusySurface('other_sheet', true);
        noteBusySurface('promo_banner', false);
        expect(isAnyBusySurfaceVisible()).toBe(true);
        noteBusySurface('other_sheet', false);
        expect(isAnyBusySurfaceVisible()).toBe(false);
    });

    it('a hidden surface is removed, so per-mount names (ScreenOverlay useId) never accumulate', () => {
        for (let i = 0; i < 200; i += 1) {
            noteBusySurface(`screen_overlay:r${i}`, true);
            noteBusySurface(`screen_overlay:r${i}`, false);
        }
        noteBusySurface('promo_banner', false);
        expect(__busySurfaceCountForTests()).toBe(0);
        expect(isAnyBusySurfaceVisible()).toBe(false);

        noteBusySurface('promo_banner', true);
        noteBusySurface('promo_banner', true);
        expect(__busySurfaceCountForTests()).toBe(1);
        expect(isAnyBusySurfaceVisible()).toBe(true);
        noteBusySurface('promo_banner', false);
        expect(__busySurfaceCountForTests()).toBe(0);
    });
});

describe('before-reset hooks', () => {
    it('run in registration order; a throwing hook does not stop the next', () => {
        const order: string[] = [];
        const offA = registerBeforeResetHook(() => order.push('a'));
        const offBad = registerBeforeResetHook(() => {
            throw new Error('hook boom');
        });
        const offB = registerBeforeResetHook(() => order.push('b'));

        expect(() => runBeforeResetHooks()).not.toThrow();
        expect(order).toEqual(['a', 'b']);

        offA();
        runBeforeResetHooks();
        expect(order).toEqual(['a', 'b', 'b']);
        offBad();
        offB();
        runBeforeResetHooks();
        expect(order).toEqual(['a', 'b', 'b']);
    });
});

describe('__resetAnalyticsBusForTests', () => {
    it('clears network, ask/error, busy surfaces and subscribers; keeps before-reset hooks', () => {
        const listener = jest.fn();
        subscribeAnalyticsEvents(listener);
        const hook = jest.fn();
        const offHook = registerBeforeResetHook(hook);
        noteNetworkState(false);
        noteBusySurface('promo_banner', true);
        noteAnalyticsEvent('paywall_viewed', {});
        noteAnalyticsEvent('checkin_error', {});
        expect(listener).toHaveBeenCalledTimes(2);

        __resetAnalyticsBusForTests();

        expect(getNetworkState()).toBe('unknown');
        expect(lastAskAt()).toBeNull();
        expect(lastErrorAt()).toBeNull();
        expect(isAnyBusySurfaceVisible()).toBe(false);
        noteAnalyticsEvent('pot_created', {});
        expect(listener).toHaveBeenCalledTimes(2);

        // Hooks registered at module load (lib/expenseJourney.ts) must survive a test reset.
        runBeforeResetHooks();
        expect(hook).toHaveBeenCalledTimes(1);
        offHook();
    });
});

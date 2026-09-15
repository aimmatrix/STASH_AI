// The onboarding trap (fixed 2026-09-15).
//
// A user with a real account and has_completed_onboarding = false was replaced
// back to /(auth)/onboarding on EVERY navigation. Tapping "Log in" on the
// onboarding welcome screen replaced to /login and this rule replaced straight
// back in the same tick, so the screen never appeared to move. PostHog caught
// 43 of those round-trips across 5 users (13 on 2.2.5 alone) and 55 real
// accounts were sitting in that state.
//
// The first case below is the regression guard: it returned '/(auth)/onboarding'
// before the fix.

import { decideAuthRoute, isAlreadyAt, type AuthRouteState } from '../lib/authRoute';

const REAL = { isAnonymous: false };
const ANON = { isAnonymous: true };

const at = (path: string, over: Partial<AuthRouteState> = {}): AuthRouteState => ({
    segments: path.split('/').filter(Boolean),
    user: REAL,
    hasCompletedOnboarding: false,
    anonLanding: '/(auth)/onboarding',
    ...over,
});

describe('a user who has not finished onboarding', () => {
    it('may stand on the login screen they deliberately opened', () => {
        expect(decideAuthRoute(at('/(auth)/login'))).toBeNull();
    });

    it('may stand on login with only an anonymous statement-scan session', () => {
        expect(decideAuthRoute(at('/(auth)/login', { user: ANON }))).toBeNull();
    });

    it.each(['/(auth)/onboarding', '/(auth)/signup', '/(auth)/verify-email'])(
        'is left alone on %s',
        (path) => {
            expect(decideAuthRoute(at(path))).toBeNull();
        },
    );

    it('is still kept out of the app itself', () => {
        expect(decideAuthRoute(at('/(tabs)'))).toBe('/(auth)/onboarding');
        expect(decideAuthRoute(at('/(tabs)/index'))).toBe('/(auth)/onboarding');
        expect(decideAuthRoute(at('/assistant/123'))).toBe('/(auth)/onboarding');
    });

    it('is still handed off to onboarding from the confirm-email deep link', () => {
        // confirm-email establishes the session and gets out of the way; the
        // plan flow's session-landing effect carries them to the save screen.
        expect(decideAuthRoute(at('/(auth)/confirm-email'))).toBe('/(auth)/onboarding');
    });

    it('waits for the profile before routing a real account anywhere', () => {
        expect(decideAuthRoute(at('/(tabs)', { hasCompletedOnboarding: null }))).toBeNull();
    });

    it('routes an anonymous session immediately — it has no profile to wait for', () => {
        expect(decideAuthRoute(at('/(tabs)', { user: ANON, hasCompletedOnboarding: null })))
            .toBe('/(auth)/onboarding');
    });
});

describe('a signed-out visitor', () => {
    it('lands on the flow their device history points at', () => {
        expect(decideAuthRoute(at('/(tabs)', { user: null, anonLanding: '/(auth)/login' })))
            .toBe('/(auth)/login');
        expect(decideAuthRoute(at('/(tabs)', { user: null, anonLanding: '/(auth)/onboarding' })))
            .toBe('/(auth)/onboarding');
    });

    it('is not guessed at while the device history is still resolving', () => {
        expect(decideAuthRoute(at('/(tabs)', { user: null, anonLanding: null }))).toBeNull();
    });

    it('is left alone anywhere in the auth group', () => {
        for (const path of ['/(auth)/login', '/(auth)/onboarding', '/(auth)/signup']) {
            expect(decideAuthRoute(at(path, { user: null }))).toBeNull();
        }
    });
});

describe('a user who has finished onboarding', () => {
    const done = { hasCompletedOnboarding: true };

    it('is sent to the app when stranded in the auth group', () => {
        expect(decideAuthRoute(at('/(auth)/login', done))).toBe('/(tabs)');
    });

    it('is never pulled off the onboarding screen itself', () => {
        // The flow flips the flag with steps still to run; exit is owned by
        // its own onComplete, and this redirect used to race the celebration.
        expect(decideAuthRoute(at('/(auth)/onboarding', done))).toBeNull();
    });

    it('is left in the app', () => {
        expect(decideAuthRoute(at('/(tabs)/index', done))).toBeNull();
    });
});

describe('routes that manage their own session', () => {
    it.each([
        ['/(auth)/reset-password', true],
        ['/(auth)/forgot-password', true],
        ['/student-support', false],
        ['/siri-action', false],
    ])('leaves %s alone whatever the auth state', (path) => {
        for (const state of [
            { user: REAL, hasCompletedOnboarding: true },
            { user: REAL, hasCompletedOnboarding: false },
            { user: ANON, hasCompletedOnboarding: null },
            { user: null, hasCompletedOnboarding: null },
        ] as Partial<AuthRouteState>[]) {
            expect(decideAuthRoute(at(path, state))).toBeNull();
        }
    });
});

describe('isAlreadyAt', () => {
    it('matches a group destination against a route inside it', () => {
        expect(isAlreadyAt(['(tabs)', 'index'], '/(tabs)')).toBe(true);
        expect(isAlreadyAt(['(auth)', 'onboarding'], '/(auth)/onboarding')).toBe(true);
    });

    it('does not match a sibling route', () => {
        expect(isAlreadyAt(['(auth)', 'confirm-email'], '/(auth)/onboarding')).toBe(false);
        expect(isAlreadyAt(['(auth)', 'login'], '/(tabs)')).toBe(false);
    });
});

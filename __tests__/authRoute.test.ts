// The onboarding trap (fixed 2026-09-15).
//
// A user with a real account and has_completed_onboarding = false was replaced
// back to /(auth)/onboarding on EVERY navigation. Tapping "Log in" on the
// onboarding welcome screen replaced to /login and this rule replaced straight
// back in the same tick, so the screen never appeared to move. PostHog caught
// 43 of those round-trips across 5 users (13 on 2.2.5 alone) and 55 real
// accounts were sitting in that state.
//
// Two things had to change. The guard stopped being a nest of ifs (below), and
// the "Log in" affordance stopped leaving a stale session behind for the guard
// to trip over (last test in this file).

import { readFileSync } from 'fs';
import { join } from 'path';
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
    // The trap: they tap "Log in", handleLogIn drops the stale session, and
    // they arrive here as a stranger. Nothing may bounce them off it.
    it('may stand on the login screen once signed out to reach it', () => {
        expect(decideAuthRoute(at('/(auth)/login', { user: null }))).toBeNull();
    });

    it('may stand on login with only an anonymous statement-scan session', () => {
        expect(decideAuthRoute(at('/(auth)/login', { user: ANON }))).toBeNull();
    });

    it.each(['/(auth)/login', '/(auth)/signup', '/(auth)/verify-email'])(
        'is moved on from %s once a real sign-in lands, never stranded there',
        (path) => {
            // The login screen navigates nowhere itself, so leaving a real
            // session standing on a completed form is its own dead end.
            expect(decideAuthRoute(at(path))).toBe('/(auth)/onboarding');
        },
    );

    it('is left alone on the onboarding screen itself', () => {
        expect(decideAuthRoute(at('/(auth)/onboarding'))).toBeNull();
    });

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

// The fix that actually frees the trapped accounts. handleLogIn used to sign
// out only an anonymous statement-scan session, so a real half-onboarded
// session survived into /login and the guard threw it straight back. Reading
// the source keeps this honest without mounting the whole flow.
describe('the "Log in" affordance on the onboarding screen', () => {
    const source = readFileSync(
        join(__dirname, '../components/onboarding/plan/PlanOnboardingFlow.tsx'),
        'utf8',
    );
    const handleLogIn = source.slice(
        source.indexOf('const handleLogIn'),
        source.indexOf('const handleBeforeAuth'),
    );

    it('exists', () => {
        expect(handleLogIn).toContain("router.replace('/(auth)/login')");
    });

    it('drops the session unconditionally, not just an anonymous one', () => {
        expect(handleLogIn).toContain("signOut({ scope: 'local' })");
        expect(handleLogIn).not.toMatch(/if\s*\(\s*isAnonymous\s*\)/);
    });

    it('signs out before navigating, so the guard sees a stranger', () => {
        expect(handleLogIn.indexOf('signOut')).toBeLessThan(handleLogIn.indexOf('router.replace'));
    });
});

describe('the bank-link step’s fallback route (truelayer-callback)', () => {
    // BankLinkStep opens the bank's page in an auth session; if the redirect
    // lands on the fallback route instead, bouncing a not-yet-onboarded real
    // user to /(auth)/onboarding would REMOUNT onboarding at step one. The
    // route itself hands them back.
    it('lets a real, not-yet-onboarded user stand on it', () => {
        expect(decideAuthRoute(at('/truelayer-callback'))).toBeNull();
    });

    it('still sends an anonymous scan session away from it', () => {
        expect(decideAuthRoute(at('/truelayer-callback', { user: ANON }))).toBe('/(auth)/onboarding');
    });

    it('still waits for the profile before judging a real user', () => {
        expect(decideAuthRoute(at('/truelayer-callback', { hasCompletedOnboarding: null }))).toBeNull();
    });

    it('signed out: unchanged (to the landing screen)', () => {
        expect(decideAuthRoute(at('/truelayer-callback', { user: null }))).toBe('/(auth)/onboarding');
    });

    it('an onboarded user is left alone, as before', () => {
        expect(decideAuthRoute(at('/truelayer-callback', { hasCompletedOnboarding: true }))).toBeNull();
    });

    it('other app routes still bounce a not-yet-onboarded user', () => {
        expect(decideAuthRoute(at('/connected-accounts'))).toBe('/(auth)/onboarding');
    });
});

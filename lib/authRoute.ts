// lib/authRoute.ts
//
// Where the app should send someone, given who they are and where they are.
//
// This used to live as a nest of ifs inside useProtectedRoute, and that is
// exactly where the worst bug of the 2.2.5 build hid: a user who had an
// account but had never finished onboarding was force-replaced back to
// /(auth)/onboarding on EVERY navigation. Tapping "Log in" on the onboarding
// welcome screen replaced to /login, and the guard replaced straight back
// inside the same tick — so the screen never appeared to change and the user
// tapped, and tapped, and tapped. PostHog recorded 43 of those login→onboarding
// round-trips; 55 real accounts are sitting in that state right now.
//
// The rule that matters: not finishing onboarding keeps you OUT OF THE APP. It
// must never pin you to one screen. Every auth screen a person can deliberately
// walk to is still outside the app, so standing there is allowed.
//
// A pure function because a redirect loop is not something to discover from a
// bug report — every case here is enumerable in a test.

/**
 * Auth screens a not-yet-onboarded person is allowed to stand on — but only
 * while they are a stranger to us (signed out, or holding the throwaway
 * anonymous session the statement scanner creates).
 *
 * A REAL session on one of these means a sign-in has just landed, and the
 * login screen navigates nowhere itself: leaving them there would strand them
 * on a form they have already completed. Those get routed by onboarding status
 * like anyone else. The way someone reaches login deliberately is by being
 * signed out first — see handleLogIn in PlanOnboardingFlow.
 */
import { STASH_PET_DEMO } from './stashPet/demoServer';
import { devFixturePhase } from './access/devFixture';

const PRE_ONBOARDING_AUTH_ROUTES = new Set([
    'onboarding',
    'login',
    'signup',
    'verify-email',
]);

/**
 * Routes that own their own session handling and navigation. The guard keeps
 * its hands off them entirely.
 *
 * - reset-password / forgot-password establish a real recovery session, which
 *   would otherwise trip the "signed in + in auth group -> /(tabs)" rule and
 *   throw the user off before they can set a new password.
 * - student-support only links out to advice pages, so it needs no session and
 *   must not bounce a pre-sign-up student.
 * - siri-action answers a pending native request before leaving, and gates
 *   every action itself.
 */
const SELF_MANAGED_ROUTES = new Set(['student-support', 'siri-action', 'voice-expense']);
const SELF_MANAGED_AUTH_ROUTES = new Set(['reset-password', 'forgot-password']);

export type AnonLanding = '/(auth)/login' | '/(auth)/onboarding';

export interface AuthRouteState {
    /** expo-router segments for the current route. */
    segments: readonly string[];
    /** null when signed out. */
    user: { isAnonymous: boolean } | null;
    /** null while the profile is still loading. */
    hasCompletedOnboarding: boolean | null;
    /**
     * Where a session-less launch lands, resolved from durable device history.
     * null = still resolving, so don't guess.
     */
    anonLanding: AnonLanding | null;
    /**
     * A real account that has not finished onboarding, is older than
     * RETURNING_ACCOUNT_MIN_AGE_MS and has no plan in progress on this device
     * (isReturningAccount). Such a person lands on Home rather than the
     * stranger Welcome. null = still resolving (wait); absent = false.
     */
    returningAccount?: boolean | null;
}

/**
 * How old an un-onboarded account must be before it counts as returning.
 * A brand-new sign-up is always minutes old (sign-up sits at the END of the
 * plan flow, and the plan save sets has_completed_onboarding), so three days
 * only ever catches people coming back to an account they made and left.
 */
export const RETURNING_ACCOUNT_MIN_AGE_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Plan-draft screens that hold no answers yet. Opening /onboarding writes a
 * draft at 'welcome' straight away, so a person who was bounced there once and
 * left (case 627af587, 2 Nov 2026) has a draft that is not progress.
 */
const NO_PROGRESS_DRAFT_SCREENS = new Set(['welcome']);

/**
 * Is this un-onboarded real account someone COMING BACK, rather than someone
 * mid sign-up? True only when the account is at least
 * RETURNING_ACCOUNT_MIN_AGE_MS old AND this device holds no plan in progress
 * (no draft, or a draft still on Welcome). A draft past Welcome means they
 * were part-way through: onboarding resumes it, which is where they left off.
 * An unreadable creation date is never returning (keeps today's behaviour).
 */
export function isReturningAccount({
    createdAt,
    now,
    draftScreen,
}: {
    createdAt: string | null | undefined;
    now: number;
    draftScreen: string | null | undefined;
}): boolean {
    if (!createdAt) return false;
    const created = Date.parse(createdAt);
    if (!Number.isFinite(created)) return false;
    if (now - created < RETURNING_ACCOUNT_MIN_AGE_MS) return false;
    return !draftScreen || NO_PROGRESS_DRAFT_SCREENS.has(draftScreen);
}

/**
 * The route to `replace` to, or null to leave the user where they are.
 */
export function decideAuthRoute({
    segments,
    user,
    hasCompletedOnboarding,
    anonLanding,
    returningAccount = false,
}: AuthRouteState): string | null {
    const group = segments[0];
    const route = segments[1];

    const inAuthGroup = group === '(auth)';
    const inOnboarding = inAuthGroup && route === 'onboarding';

    if (SELF_MANAGED_ROUTES.has(group)) return null;
    // DEV ONLY: the Stash pet demo (EXPO_PUBLIC_STASH_PET_DEMO) shows the pet with no account.
    if (STASH_PET_DEMO && group === 'stash') return null;
    // DEV ONLY: the access pilot's fixture states (lib/access/devFixture) are reviewable with no account.
    if (group === 'access' && devFixturePhase() !== null) return null;
    if (inAuthGroup && SELF_MANAGED_AUTH_ROUTES.has(route)) return null;

    // An anonymous session (created by the plan flow's statement scan) is NOT a
    // logged-in user: it has no profile and must not reach the app.
    const isAnonymous = user?.isAnonymous === true;

    // Wait until the profile loads before routing a real account anywhere.
    if (user && !isAnonymous && hasCompletedOnboarding === null) return null;

    if (!user) {
        if (inAuthGroup) return null;
        // Fresh devices land on the question flow (signup sits at its end),
        // known devices on login. Wait for the flag rather than guessing.
        return anonLanding;
    }

    if (hasCompletedOnboarding === false && !isAnonymous) {
        // Not known yet whether this account is coming back: wait rather than
        // flash the stranger Welcome at someone who already has an account.
        if (returningAccount === null) return null;
        if (returningAccount === true) {
            // A returning account belongs on Home, where the start notice and
            // the runway's own "start one" setup live — not on a Welcome that
            // pitches sign-up to someone who has an account (627af587 left in
            // 10 s). If they walk into onboarding themselves (voice-expense's
            // "Finish setup"), they stay there until they finish or relaunch;
            // nothing pins them to it.
            if (inOnboarding) return null;
            if (inAuthGroup) return '/(tabs)';
            return null;
        }
    }

    if (hasCompletedOnboarding === false || isAnonymous) {
        // An anonymous scan session is not a login: that person is still a
        // stranger and is free to move around the auth group they walked into.
        // confirm-email is deliberately excluded — it establishes the session
        // and hands off to onboarding by design.
        if (isAnonymous && inAuthGroup && PRE_ONBOARDING_AUTH_ROUTES.has(route)) return null;
        if (inOnboarding) return null;
        // The bank-link step is mid-onboarding for a real account. If the bank's
        // redirect lands on the fallback route, bouncing to onboarding would
        // remount it at step one; the route itself hands back to onboarding.
        if (!isAnonymous && group === 'truelayer-callback') return null;
        return '/(auth)/onboarding';
    }

    if (hasCompletedOnboarding === true) {
        // Lost in the auth group with nothing left to do there. NEVER while
        // standing on onboarding itself: the flow flips the flag with steps
        // still to run, and this redirect used to race the celebration. Exit
        // from onboarding is owned by its own onComplete.
        if (inAuthGroup && !inOnboarding) return '/(tabs)';
    }

    return null;
}

/**
 * Is the user already standing at `destination`? A `replace` to the route you
 * are already on is invisible in the navigator but real to everything watching
 * it — and a redirect that fires on every tap is how a screen comes to look
 * frozen. Compared segment-wise so '/(tabs)' matches '/(tabs)/index'.
 */
export function isAlreadyAt(segments: readonly string[], destination: string): boolean {
    const target = destination.split('/').filter(Boolean);
    return target.every((segment, index) => segments[index] === segment);
}

export { PRE_ONBOARDING_AUTH_ROUTES };

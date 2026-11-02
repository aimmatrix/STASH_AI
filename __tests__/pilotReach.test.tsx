/**
 * Stream I (2 Nov 2026): make the 14-day clock reach people.
 *
 * Prod had 0 pilot members five days after switch-on. Two client causes are
 * fixed here and pinned by this file:
 *  1. A dormant account that never finished onboarding (627af587) was sent to
 *     the stranger Welcome and left in 10 s, so Home (where the notice opens)
 *     never ran. lib/authRoute isReturningAccount + decideAuthRoute now send
 *     such an account to Home.
 *  2. The notice only opened on Home. A launch that lands elsewhere now gets it
 *     too (hooks/useHomeAccessArrival useLandingAccessArrival), on calm
 *     read-only screens only (lib/access/accessLandingRoutes), and never under
 *     the legacy username form (lib/access/launchTakeoverHold), because opening
 *     the notice STARTS the 14 days.
 */

import { readFileSync } from 'fs';
import { join } from 'path';
import { AppState } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { decideAuthRoute, isReturningAccount, RETURNING_ACCOUNT_MIN_AGE_MS, type AuthRouteState } from '../lib/authRoute';
import { isCalmLandingRoute, isHomeRoute } from '../lib/access/accessLandingRoutes';
import { isLaunchTakeoverUp, setLaunchTakeoverUp } from '../lib/access/launchTakeoverHold';
import {
    arrivalStampKey,
    LANDING_ARRIVAL_DELAY_MS,
    resetHomeArrivalSession,
    useHomeAccessArrival,
    useLandingAccessArrival,
} from '../hooks/useHomeAccessArrival';

const NOW = Date.parse('2026-11-02T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const iso = (ms: number) => new Date(ms).toISOString();

describe('isReturningAccount', () => {
    it('is false for a sign-up made minutes ago (mid sign-up, onboarding keeps them)', () => {
        expect(isReturningAccount({ createdAt: iso(NOW - 10 * 60 * 1000), now: NOW, draftScreen: null })).toBe(false);
    });

    it('is false just under the threshold and true at it', () => {
        expect(isReturningAccount({ createdAt: iso(NOW - RETURNING_ACCOUNT_MIN_AGE_MS + 1), now: NOW, draftScreen: null })).toBe(false);
        expect(isReturningAccount({ createdAt: iso(NOW - RETURNING_ACCOUNT_MIN_AGE_MS), now: NOW, draftScreen: null })).toBe(true);
    });

    it('is true for a dormant May account with no draft (627af587)', () => {
        expect(isReturningAccount({ createdAt: '2026-05-14T09:00:00Z', now: NOW, draftScreen: null })).toBe(true);
    });

    it('treats a draft still on Welcome as no progress (opening onboarding writes one at once)', () => {
        expect(isReturningAccount({ createdAt: iso(NOW - 30 * DAY), now: NOW, draftScreen: 'welcome' })).toBe(true);
    });

    it('is false when this device holds a plan in progress: onboarding resumes it, which is where they left off', () => {
        expect(isReturningAccount({ createdAt: iso(NOW - 30 * DAY), now: NOW, draftScreen: 'income' })).toBe(false);
    });

    it.each([null, undefined, '', 'not a date'])('is false for an unreadable creation date (%p): keeps the old behaviour', (createdAt) => {
        expect(isReturningAccount({ createdAt, now: NOW, draftScreen: null })).toBe(false);
    });
});

describe('decideAuthRoute for an un-onboarded real account', () => {
    const at = (path: string, over: Partial<AuthRouteState> = {}): AuthRouteState => ({
        segments: path.split('/').filter(Boolean),
        user: { isAnonymous: false },
        hasCompletedOnboarding: false,
        anonLanding: '/(auth)/onboarding',
        ...over,
    });

    it('waits while it is not known whether the account is coming back (no Welcome flash)', () => {
        expect(decideAuthRoute(at('/', { returningAccount: null }))).toBeNull();
        expect(decideAuthRoute(at('/(tabs)', { returningAccount: null }))).toBeNull();
    });

    it('a returning account on the launch route or in the auth group goes to Home', () => {
        expect(decideAuthRoute(at('/(auth)/welcome', { returningAccount: true }))).toBe('/(tabs)');
        expect(decideAuthRoute(at('/(auth)/login', { returningAccount: true }))).toBe('/(tabs)');
    });

    it('a returning account already in the app is left where it is', () => {
        expect(decideAuthRoute(at('/(tabs)', { returningAccount: true }))).toBeNull();
        expect(decideAuthRoute(at('/(tabs)/spending', { returningAccount: true }))).toBeNull();
        expect(decideAuthRoute(at('/', { returningAccount: true }))).toBeNull();
    });

    it('a returning account that walks into onboarding is never bounced out of it', () => {
        expect(decideAuthRoute(at('/(auth)/onboarding', { returningAccount: true }))).toBeNull();
    });

    it('someone mid sign-up still goes to onboarding, exactly as before', () => {
        expect(decideAuthRoute(at('/(tabs)', { returningAccount: false }))).toBe('/(auth)/onboarding');
        // Callers that never pass the field get the old behaviour.
        expect(decideAuthRoute(at('/(tabs)'))).toBe('/(auth)/onboarding');
    });

    it('does not change anonymous sessions or onboarded accounts', () => {
        expect(decideAuthRoute(at('/(tabs)', { user: { isAnonymous: true }, returningAccount: true }))).toBe('/(auth)/onboarding');
        expect(decideAuthRoute(at('/(tabs)', { hasCompletedOnboarding: true, returningAccount: null }))).toBeNull();
        expect(decideAuthRoute(at('/(auth)/welcome', { hasCompletedOnboarding: true }))).toBe('/(tabs)');
    });
});

describe('isCalmLandingRoute', () => {
    const seg = (path: string) => path.split('/').filter(Boolean);

    it.each(['/(tabs)/spending', '/(tabs)/calendar', '/(tabs)/goals', '/(tabs)/goals/index', '/(tabs)/friends', '/(tabs)/profile', '/runway', '/net-worth', '/cashflow', '/money-plan', '/obligations', '/debts'])(
        'allows the read-only screen %s',
        (path) => { expect(isCalmLandingRoute(seg(path))).toBe(true); },
    );

    it.each([
        '/(tabs)', '/(tabs)/index', // Home runs its own arrival
        '/(tabs)/chat', '/(tabs)/import', '/(tabs)/goals/new', '/(tabs)/goals/abc123', // typing or editing
        '/(auth)/onboarding', '/(auth)/login', '/access/start', '/upgrade', '/scan-expenses', '/runway/extra', '/',
    ])('refuses %s', (path) => { expect(isCalmLandingRoute(seg(path))).toBe(false); });

    it('recognises Home', () => {
        expect(isHomeRoute(seg('/(tabs)'))).toBe(true);
        expect(isHomeRoute(seg('/(tabs)/index'))).toBe(true);
        expect(isHomeRoute(seg('/(tabs)/spending'))).toBe(false);
    });
});

describe('the off-Home start notice', () => {
    const openStart = jest.fn();
    type Props = { segments: string[]; busy: boolean; armed: boolean; userId?: string | null };
    const mount = (initial: Partial<Props> = {}) => renderHook(
        (p: Props) => useLandingAccessArrival({ userId: p.userId === undefined ? 'u1' : p.userId, access: { autoStartArmed: p.armed, openStart }, segments: p.segments, busy: p.busy }),
        { initialProps: { segments: ['(tabs)', 'spending'], busy: false, armed: true, ...initial } },
    );
    const settle = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
    const advance = async (ms: number) => { await settle(); await act(async () => { jest.advanceTimersByTime(ms); }); await settle(); };

    beforeEach(async () => {
        jest.clearAllMocks();
        jest.useFakeTimers();
        await AsyncStorage.clear();
        resetHomeArrivalSession();
        setLaunchTakeoverUp(false);
        Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    });
    afterEach(() => {
        setLaunchTakeoverUp(false);
        jest.useRealTimers();
    });

    it('opens once on a calm screen after the route has held still, labelled a first visit', async () => {
        mount();
        await advance(LANDING_ARRIVAL_DELAY_MS - 10);
        expect(openStart).not.toHaveBeenCalled();
        await advance(20);
        expect(openStart).toHaveBeenCalledTimes(1);
        expect(openStart).toHaveBeenCalledWith('landing_first_visit');
        await advance(LANDING_ARRIVAL_DELAY_MS * 5);
        expect(openStart).toHaveBeenCalledTimes(1);
    });

    it('never opens on a screen someone types into, or on Home (Home owns its own)', async () => {
        const { rerender } = mount({ segments: ['(tabs)', 'chat'] });
        await advance(LANDING_ARRIVAL_DELAY_MS * 3);
        rerender({ segments: ['(tabs)'], busy: false, armed: true });
        await advance(LANDING_ARRIVAL_DELAY_MS * 3);
        expect(openStart).not.toHaveBeenCalled();
    });

    it('restarts the wait on every navigation', async () => {
        const { rerender } = mount();
        await advance(LANDING_ARRIVAL_DELAY_MS - 100);
        rerender({ segments: ['runway'], busy: false, armed: true });
        await advance(LANDING_ARRIVAL_DELAY_MS - 100);
        expect(openStart).not.toHaveBeenCalled();
        await advance(200);
        expect(openStart).toHaveBeenCalledTimes(1);
    });

    it('waits while the root is busy (vault, splash, quick add) and opens after', async () => {
        const { rerender } = mount({ busy: true });
        await advance(LANDING_ARRIVAL_DELAY_MS * 3);
        expect(openStart).not.toHaveBeenCalled();
        rerender({ segments: ['(tabs)', 'spending'], busy: false, armed: true });
        await advance(LANDING_ARRIVAL_DELAY_MS);
        expect(openStart).toHaveBeenCalledTimes(1);
    });

    it('never starts a clock under the legacy username form', async () => {
        act(() => { setLaunchTakeoverUp(true); });
        mount();
        await advance(LANDING_ARRIVAL_DELAY_MS * 3);
        expect(openStart).not.toHaveBeenCalled();
        act(() => { setLaunchTakeoverUp(false); });
        expect(isLaunchTakeoverUp()).toBe(false);
        await advance(LANDING_ARRIVAL_DELAY_MS);
        expect(openStart).toHaveBeenCalledTimes(1);
    });

    it('does nothing when the start is not armed or there is no real account', async () => {
        mount({ armed: false });
        mount({ userId: null });
        await advance(LANDING_ARRIVAL_DELAY_MS * 3);
        expect(openStart).not.toHaveBeenCalled();
    });

    it('a later session after a terminal state is labelled a retry', async () => {
        await AsyncStorage.setItem(arrivalStampKey('u1'), String(NOW));
        mount();
        await advance(LANDING_ARRIVAL_DELAY_MS);
        expect(openStart).toHaveBeenCalledWith('landing_retry');
    });

    it('stamps the terminal state once the notice is no longer armed', async () => {
        const { rerender } = mount();
        await advance(LANDING_ARRIVAL_DELAY_MS);
        rerender({ segments: ['access', 'start'], busy: false, armed: false });
        await settle();
        expect(await AsyncStorage.getItem(arrivalStampKey('u1'))).not.toBeNull();
    });

    it('shares the one opening per session with Home: whichever gets there first', async () => {
        mount();
        await advance(LANDING_ARRIVAL_DELAY_MS);
        expect(openStart).toHaveBeenCalledTimes(1);
        // Then they open Home, still armed (the notice was swiped away): Home does not reopen it.
        renderHook(() => useHomeAccessArrival({
            userId: 'u1',
            access: { enabled: true, autoStartArmed: true, openStart, refresh: async () => {}, phase: 'eligible', startPending: false } as never,
            isFocused: true,
            hasBlockingModal: () => false,
            delayMs: 10,
        }));
        await advance(LANDING_ARRIVAL_DELAY_MS * 3);
        expect(openStart).toHaveBeenCalledTimes(1);
    });
});

describe('the next store build carries the pilot inside it', () => {
    // Store build 2.3.5 (154) was made on 26 Oct, before STASH_ACCESS_PILOT=1 and
    // STASH_BOT_ONBOARDING=1 were set in the EAS production environment, so its
    // embedded bundle had the pilot off and only the OTA (applied on a LATER cold
    // launch) could show it. Every one of the 4 eligible people launched once.
    // The store profile must read that same EAS environment that ota:prepare
    // reads, and must not pin the flags in eas.json, where they would drift from
    // the OTA (one source: the EAS production environment).
    const eas = JSON.parse(readFileSync(join(__dirname, '..', 'eas.json'), 'utf8'));

    it('builds the store profile from the EAS production environment, explicitly', () => {
        expect(eas.build.production.distribution).toBe('store');
        expect(eas.build.production.environment).toBe('production');
    });

    it('does not hard-code the pilot flags in the profile', () => {
        const env = eas.build.production.env ?? {};
        expect(env.STASH_ACCESS_PILOT).toBeUndefined();
        expect(env.STASH_BOT_ONBOARDING).toBeUndefined();
    });
});

describe('Home waits under the legacy username form too', () => {
    beforeEach(async () => {
        jest.useFakeTimers();
        await AsyncStorage.clear();
        resetHomeArrivalSession();
        setLaunchTakeoverUp(false);
        Object.defineProperty(AppState, 'currentState', { value: 'active', configurable: true });
    });
    afterEach(() => {
        setLaunchTakeoverUp(false);
        jest.useRealTimers();
    });

    it('does not open the notice (and start the 14 days) while the form covers Home, and opens once it is gone', async () => {
        const openStart = jest.fn();
        act(() => { setLaunchTakeoverUp(true); });
        renderHook(() => useHomeAccessArrival({
            userId: 'u1',
            access: { enabled: true, autoStartArmed: true, openStart, refresh: async () => {}, phase: 'eligible', startPending: false } as never,
            isFocused: true,
            hasBlockingModal: () => false,
            delayMs: 10,
        }));
        await act(async () => { await Promise.resolve(); jest.advanceTimersByTime(1000); await Promise.resolve(); });
        expect(openStart).not.toHaveBeenCalled();
        act(() => { setLaunchTakeoverUp(false); });
        await act(async () => { await Promise.resolve(); await Promise.resolve(); });
        await act(async () => { jest.advanceTimersByTime(50); await Promise.resolve(); });
        expect(openStart).toHaveBeenCalledTimes(1);
    });
});

describe('wiring (source level)', () => {
    const src = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

    it('the username form raises the hold while it is up or deciding', () => {
        expect(src('components/UsernameGateHost.tsx')).toMatch(/setLaunchTakeoverUp\(phase !== 'off'\)/);
    });

    it('the off-Home host is mounted at the root for real accounts only', () => {
        expect(src('app/_layout.tsx')).toMatch(/\{realUserId \? \(\s*<AccessLandingArrivalHost/);
    });

    it('the returning-account read is keyed on user?.id, never the user object', () => {
        const auth = src('context/AuthContext.tsx');
        expect(auth).toMatch(/\}, \[user\?\.id, user\?\.is_anonymous, authCreatedAt, hasCompletedOnboarding\]\);/);
    });

    it('future "Free is ending" sends no longer promise the 14 days start on the first open', () => {
        const email = src('supabase/functions/free-ending-email/index.ts');
        expect(email).not.toMatch(/Your 14 days start right away/);
        expect(email).toMatch(/close Stash and open it again/);
    });
});

/**
 * __tests__/trueLayerCallbackRoute.test.tsx
 *
 * The fallback route app/truelayer-callback.tsx:
 *   - when the in-app auth session owns the redirect code, the route must not
 *     run the callback edge function again (the code is single-use);
 *   - someone still in onboarding is returned to onboarding, popping the
 *     stack, not sent to Connected accounts with a replace (which would
 *     remount onboarding at step one);
 *   - completed users keep the old behaviour.
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';

const mockAuth: { hasCompletedOnboarding: boolean | null } = { hasCompletedOnboarding: false };
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
const mockReplace = jest.fn();
let mockParams: Record<string, string> = { code: 'C', state: 'S' };
jest.mock('expo-router', () => ({
    router: { replace: (...a: unknown[]) => mockReplace(...a) },
    useLocalSearchParams: () => mockParams,
}));
const mockSafeGoBack = jest.fn();
jest.mock('../lib/navigation', () => ({ safeGoBack: (...a: unknown[]) => mockSafeGoBack(...a) }));
let mockFeatureOn = true;
jest.mock('../lib/featureGates', () => ({ isFeatureAvailable: () => mockFeatureOn }));
jest.mock('../components/FeatureUnavailable', () => {
    const { Text } = jest.requireActual('react-native');
    return () => <Text>FEATURE_UNAVAILABLE</Text>;
});
const mockInvoke = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { functions: { invoke: (...a: unknown[]) => mockInvoke(...a) } } }));
let mockInFlight = false;
let mockHandled = false;
const mockHandledAsked: (string | undefined)[] = [];
const mockSync = jest.fn(async () => ({ synced: 1, failed: 0, errors: [] }));
jest.mock('../lib/banking/trueLayer', () => ({
    BankConnectError: class extends Error {},
    isTrueLayerConnectInFlight: () => mockInFlight,
    wasTrueLayerCallbackHandled: (state?: string) => { mockHandledAsked.push(state); return mockHandled; },
    syncBankConnections: (...a: unknown[]) => (mockSync as any)(...a),
}));

import TrueLayerCallbackScreen from '../app/truelayer-callback';

const flush = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };

beforeEach(() => {
    jest.clearAllMocks();
    mockInFlight = false;
    mockHandled = false;
    mockFeatureOn = true;
    mockHandledAsked.length = 0;
    mockParams = { code: 'C', state: 'S' };
    mockAuth.hasCompletedOnboarding = false;
    mockInvoke.mockResolvedValue({ data: { connectionId: 'c1', institutionName: 'Monzo', accountCount: 1 }, error: null });
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('the in-app session owns the code', () => {
    it.each([
        ['not onboarded', false, '/(auth)/onboarding'],
        ['onboarded', true, '/connected-accounts'],
    ])('does not invoke the callback edge function again (%s)', async (_l, done, fallback) => {
        mockInFlight = true;
        mockAuth.hasCompletedOnboarding = done;
        render(<TrueLayerCallbackScreen />);
        await flush();
        expect(mockInvoke).not.toHaveBeenCalled();
        expect(mockSync).not.toHaveBeenCalled();
        expect(Alert.alert).not.toHaveBeenCalled();
        expect(mockSafeGoBack).toHaveBeenCalledWith(fallback);
        expect(mockReplace).not.toHaveBeenCalled();
    });
});

describe('a redirect nobody else owns', () => {
    it('not onboarded: runs the callback once, then pops back to onboarding (no replace)', async () => {
        render(<TrueLayerCallbackScreen />);
        await flush();
        expect(mockInvoke).toHaveBeenCalledTimes(1);
        expect(mockInvoke).toHaveBeenCalledWith('truelayer-callback', { body: { code: 'C', state: 'S' } });
        expect(mockSafeGoBack).toHaveBeenCalledWith('/(auth)/onboarding');
        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('not onboarded: a failed callback also returns to onboarding', async () => {
        mockInvoke.mockResolvedValue({ data: null, error: { message: 'boom' } });
        render(<TrueLayerCallbackScreen />);
        await flush();
        expect(mockSafeGoBack).toHaveBeenCalledWith('/(auth)/onboarding');
        expect(mockReplace).not.toHaveBeenCalled();
    });

    it('not onboarded: a provider error in the URL returns to onboarding without calling the edge function', async () => {
        mockParams = { error: 'access_denied' };
        render(<TrueLayerCallbackScreen />);
        await flush();
        expect(mockInvoke).not.toHaveBeenCalled();
        expect(mockSafeGoBack).toHaveBeenCalledWith('/(auth)/onboarding');
    });

    it('completed users keep the old behaviour: replace to Connected accounts', async () => {
        mockAuth.hasCompletedOnboarding = true;
        render(<TrueLayerCallbackScreen />);
        await flush();
        expect(mockInvoke).toHaveBeenCalledTimes(1);
        expect(mockReplace).toHaveBeenCalledWith('/connected-accounts');
        expect(mockSafeGoBack).not.toHaveBeenCalled();
    });
});

describe('the in-app session already handled this redirect (Android: route mounts after the flow settled)', () => {
    it.each([
        ['not onboarded', false, '/(auth)/onboarding'],
        ['onboarded', true, '/connected-accounts'],
    ])('leaves quietly: no edge call, no Alert, no sync (%s)', async (_l, done, fallback) => {
        mockHandled = true; // the flow already rejected on this redirect and cleared its in-flight slot
        mockInFlight = false;
        mockAuth.hasCompletedOnboarding = done;
        render(<TrueLayerCallbackScreen />);
        await flush();
        expect(mockInvoke).not.toHaveBeenCalled();
        expect(mockSync).not.toHaveBeenCalled();
        expect(Alert.alert).not.toHaveBeenCalled();
        expect(mockSafeGoBack).toHaveBeenCalledWith(fallback);
        expect(mockHandledAsked).toEqual(['S']);
    });

    it('a handled provider-error redirect does not raise its own Alert either', async () => {
        mockHandled = true;
        mockParams = { error: 'access_denied', error_description: 'nope' };
        render(<TrueLayerCallbackScreen />);
        await flush();
        expect(Alert.alert).not.toHaveBeenCalled();
        expect(mockInvoke).not.toHaveBeenCalled();
    });

    it('a stray link nobody handled still runs as before', async () => {
        mockHandled = false;
        render(<TrueLayerCallbackScreen />);
        await flush();
        expect(mockInvoke).toHaveBeenCalledTimes(1);
    });
});

describe('openBanking off (production today)', () => {
    beforeEach(() => { mockFeatureOn = false; });

    it('a not-yet-onboarded person is sent back to onboarding, never shown the dead end', async () => {
        mockAuth.hasCompletedOnboarding = false;
        render(<TrueLayerCallbackScreen />);
        await flush();
        expect(mockSafeGoBack).toHaveBeenCalledWith('/(auth)/onboarding');
        expect(mockSafeGoBack).toHaveBeenCalledTimes(1);
        expect(screen.queryByText('FEATURE_UNAVAILABLE')).toBeNull();
        expect(mockInvoke).not.toHaveBeenCalled();
    });

    it('an onboarded person sees the usual unavailable screen and is not redirected', async () => {
        mockAuth.hasCompletedOnboarding = true;
        render(<TrueLayerCallbackScreen />);
        await flush();
        screen.getByText('FEATURE_UNAVAILABLE');
        expect(mockSafeGoBack).not.toHaveBeenCalled();
    });

    it('while the profile is still loading it shows the unavailable screen, then redirects once onboarding is known to be unfinished', async () => {
        mockAuth.hasCompletedOnboarding = null;
        const view = render(<TrueLayerCallbackScreen />);
        await flush();
        screen.getByText('FEATURE_UNAVAILABLE');
        expect(mockSafeGoBack).not.toHaveBeenCalled();
        mockAuth.hasCompletedOnboarding = false;
        view.rerender(<TrueLayerCallbackScreen />);
        await flush();
        expect(mockSafeGoBack).toHaveBeenCalledWith('/(auth)/onboarding');
    });
});

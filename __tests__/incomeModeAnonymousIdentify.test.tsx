/**
 * The onboarding spend scan signs in a throwaway anonymous session. The
 * root-mounted IncomeModeProvider refreshes on every SIGNED_IN, and it used to
 * identify that anonymous id to PostHog and set it as the AppsFlyer customer
 * user id. That bound the device's pre-sign-up events to a throwaway person
 * the real account's identify could never merge with.
 *
 * Since analytics schema 2 the provider never identifies anyone itself (AuthContext
 * owns identify). It only stamps `income_mode` on the person once the SDK is
 * already bound to that same real user.
 *
 * lib/analytics is real here; only the native-touching posthog module is mocked.
 */
import React from 'react';
import { render, act, waitFor } from '@testing-library/react-native';

let mockDistinctId = 'device-anon';
jest.mock('../lib/posthog', () => ({
    posthog: {
        capture: jest.fn(),
        identify: jest.fn(),
        reset: jest.fn(),
        ready: jest.fn(async () => undefined),
        getDistinctId: jest.fn(() => mockDistinctId),
        setPersonProperties: jest.fn(),
    },
}));

jest.mock('../lib/appsflyer', () => ({
    isAppsFlyerConfigured: () => true,
    logAppsFlyerEvent: jest.fn(),
    setAppsFlyerCustomerUserId: jest.fn(),
    initAppsFlyer: jest.fn(),
}));

type AuthCallback = (event: string) => void;
let mockAuthCallback: AuthCallback | null = null;
const mockGetSession = jest.fn();

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getSession: (...args: unknown[]) => mockGetSession(...args),
            onAuthStateChange: (cb: AuthCallback) => {
                mockAuthCallback = cb;
                return { data: { subscription: { unsubscribe: jest.fn() } } };
            },
        },
        from: () => ({
            select: () => ({
                eq: () => ({
                    single: () => Promise.resolve({ data: { income_mode: 'student', income_sources: ['student_loan'] }, error: null }),
                }),
            }),
        }),
    },
}));

import { IncomeModeProvider } from '../hooks/useIncomeMode';

const { posthog } = require('../lib/posthog') as {
    posthog: { identify: jest.Mock; capture: jest.Mock; setPersonProperties: jest.Mock };
};

function sessionFor(user: { id: string; is_anonymous: boolean } | null) {
    return { data: { session: user ? { user } : null } };
}

beforeEach(() => {
    jest.clearAllMocks();
    mockAuthCallback = null;
    mockDistinctId = 'device-anon';
});

describe('IncomeModeProvider and the anonymous onboarding session', () => {
    it('an anonymous SIGNED_IN identifies nobody to PostHog or AppsFlyer', async () => {
        mockGetSession.mockResolvedValue(sessionFor({ id: 'anon-1', is_anonymous: true }));
        render(<IncomeModeProvider><></></IncomeModeProvider>);
        await waitFor(() => expect(mockGetSession).toHaveBeenCalled());

        await act(async () => { mockAuthCallback?.('SIGNED_IN'); });
        await act(async () => { await Promise.resolve(); });

        expect(posthog.identify).not.toHaveBeenCalled();
        expect(posthog.setPersonProperties).not.toHaveBeenCalled();
        // No copy-register event for the throwaway session either.
        expect(posthog.capture).not.toHaveBeenCalledWith('copy_mode_active', expect.anything());
    });

    it('the real account that signs in afterwards gets income_mode on its own person', async () => {
        mockGetSession.mockResolvedValue(sessionFor({ id: 'anon-1', is_anonymous: true }));
        render(<IncomeModeProvider><></></IncomeModeProvider>);
        await waitFor(() => expect(mockGetSession).toHaveBeenCalled());

        // AuthContext has identified the real account by the time its SIGNED_IN lands.
        mockDistinctId = 'real-1';
        mockGetSession.mockResolvedValue(sessionFor({ id: 'real-1', is_anonymous: false }));
        await act(async () => { mockAuthCallback?.('SIGNED_IN'); });

        await waitFor(() => expect(posthog.setPersonProperties).toHaveBeenCalledWith(
            { income_mode: 'student' }, undefined,
        ));
        expect(posthog.identify).not.toHaveBeenCalled();
    });

    it('does not stamp income_mode while the SDK is still bound to another person', async () => {
        mockGetSession.mockResolvedValue(sessionFor({ id: 'real-1', is_anonymous: false }));
        render(<IncomeModeProvider><></></IncomeModeProvider>);
        await waitFor(() => expect(mockGetSession).toHaveBeenCalled());
        await act(async () => { await Promise.resolve(); });

        expect(posthog.setPersonProperties).not.toHaveBeenCalled();
        expect(posthog.identify).not.toHaveBeenCalled();
    });
});

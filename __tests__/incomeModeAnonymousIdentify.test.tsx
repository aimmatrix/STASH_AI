/**
 * The onboarding spend scan signs in a throwaway anonymous session. The
 * root-mounted IncomeModeProvider refreshes on every SIGNED_IN, and it used to
 * identify that anonymous id to PostHog and set it as the AppsFlyer customer
 * user id. That bound the device's pre-sign-up events to a throwaway person
 * the real account's identify could never merge with.
 *
 * lib/analytics is real here; only the native-touching posthog / appsflyer
 * modules are mocked.
 */
import React from 'react';
import { render, act, waitFor } from '@testing-library/react-native';

jest.mock('../lib/posthog', () => ({
    posthog: { capture: jest.fn(), identify: jest.fn(), reset: jest.fn() },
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

const { posthog } = require('../lib/posthog') as { posthog: { identify: jest.Mock; capture: jest.Mock } };
const { setAppsFlyerCustomerUserId } = require('../lib/appsflyer') as { setAppsFlyerCustomerUserId: jest.Mock };

function sessionFor(user: { id: string; is_anonymous: boolean } | null) {
    return { data: { session: user ? { user } : null } };
}

beforeEach(() => {
    jest.clearAllMocks();
    mockAuthCallback = null;
});

describe('IncomeModeProvider and the anonymous onboarding session', () => {
    it('an anonymous SIGNED_IN identifies nobody to PostHog or AppsFlyer', async () => {
        mockGetSession.mockResolvedValue(sessionFor({ id: 'anon-1', is_anonymous: true }));
        render(<IncomeModeProvider><></></IncomeModeProvider>);
        await waitFor(() => expect(mockGetSession).toHaveBeenCalled());

        await act(async () => { mockAuthCallback?.('SIGNED_IN'); });
        await act(async () => { await Promise.resolve(); });

        expect(posthog.identify).not.toHaveBeenCalled();
        expect(setAppsFlyerCustomerUserId).not.toHaveBeenCalled();
        // No copy-register event for the throwaway session either.
        expect(posthog.capture).not.toHaveBeenCalledWith('copy_mode_active', expect.anything());
    });

    it('the real account that signs in afterwards is identified', async () => {
        mockGetSession.mockResolvedValue(sessionFor({ id: 'anon-1', is_anonymous: true }));
        render(<IncomeModeProvider><></></IncomeModeProvider>);
        await waitFor(() => expect(mockGetSession).toHaveBeenCalled());

        mockGetSession.mockResolvedValue(sessionFor({ id: 'real-1', is_anonymous: false }));
        await act(async () => { mockAuthCallback?.('SIGNED_IN'); });

        await waitFor(() => expect(posthog.identify).toHaveBeenCalledWith('real-1', expect.anything()));
        expect(setAppsFlyerCustomerUserId).toHaveBeenCalledWith('real-1');
        expect(posthog.identify).not.toHaveBeenCalledWith('anon-1', expect.anything());
        expect(setAppsFlyerCustomerUserId).not.toHaveBeenCalledWith('anon-1');
    });
});

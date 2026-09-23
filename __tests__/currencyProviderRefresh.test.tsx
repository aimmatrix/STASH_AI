/**
 * Regression guard: CurrencyProvider (context/CurrencyContext.tsx) must follow
 * the account that is signed in now, not whoever was signed in at launch.
 *
 * The bug this locks down: the provider read profiles.currency_code once, at
 * mount, and never again. A brand-new user has no session at launch, so the
 * context sat at its £ default through sign-up, and the onboarding plan save
 * (lib/plan/planPersist.ts) then wrote the currency they picked without telling
 * it. An NGN student saw £ on every useCurrency() screen, and new goals and
 * money-plan rows were stamped GBP, until they restarted the app. Signing out
 * and in as someone else kept the first account's currency the same way. The
 * weekly-plan onboarding (2f4ced12) had dropped the old flow's
 * refreshCurrency() call, the only thing that ever read the profile again.
 */
import { act, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Text } from 'react-native';

type Session = { user: { id: string } } | null;
type AuthListener = (event: string, session: Session) => unknown;

/** profiles rows by user id. A read answers with the row as it was when the read began. */
const mockProfiles: Record<string, { currency_code: string | null; currency_symbol?: string | null }> = {};
const mockAuth: { session: Session } = { session: null };
const mockAuthListeners = new Set<AuthListener>();
/** The user id of every profiles read, in call order. */
const mockReads: string[] = [];
/** Reads for these user ids wait until the test releases them. */
const mockHeld = new Set<string>();
const mockPending: (() => void)[] = [];

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            getSession: jest.fn(async () => ({ data: { session: mockAuth.session } })),
            onAuthStateChange: jest.fn((listener: AuthListener) => {
                mockAuthListeners.add(listener);
                return { data: { subscription: { unsubscribe: () => mockAuthListeners.delete(listener) } } };
            }),
        },
        from: jest.fn(() => {
            let userId = '';
            const builder: any = {
                select: jest.fn(() => builder),
                eq: jest.fn((_column: string, value: string) => {
                    userId = value;
                    return builder;
                }),
                single: jest.fn(() => {
                    mockReads.push(userId);
                    const row = mockProfiles[userId];
                    const answer = row
                        ? { data: { ...row }, error: null }
                        : { data: null, error: { code: 'PGRST116', message: 'no rows' } };
                    if (!mockHeld.has(userId)) return Promise.resolve(answer);
                    return new Promise((resolve) => mockPending.push(() => resolve(answer)));
                }),
            };
            return builder;
        }),
    },
}));
jest.mock('../lib/exchangeRates', () => ({ getExchangeRate: jest.fn(async () => 1) }));
jest.mock('../lib/regionService', () => ({ resolveRegion: jest.fn(async () => undefined) }));

import { CurrencyProvider, useCurrency } from '../context/CurrencyContext';
import { notifyProfileChanged } from '../lib/profileEvents';
import { knownWalletCurrency } from '../lib/walletCurrency';

/** What every useCurrency() screen shows: the code and a formatted amount. */
const Probe = () => {
    const { currencyCode, formatMoney } = useCurrency();
    return <Text testID="price">{`${currencyCode} ${formatMoney(1234.5)}`}</Text>;
};

function mountProvider() {
    const ui = render(
        <CurrencyProvider>
            <Probe />
        </CurrencyProvider>,
    );
    const price = () => ui.getByTestId('price').props.children as string;
    return { ...ui, price };
}

/** What supabase-js does: move the session, then tell every listener. */
async function emit(event: string, session: Session) {
    mockAuth.session = session;
    await act(async () => {
        for (const listener of Array.from(mockAuthListeners)) listener(event, session);
    });
}

const signedIn = (id: string): Session => ({ user: { id } });

/** Let pending reads and the state updates they cause settle. */
const flush = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

beforeEach(() => {
    for (const id of Object.keys(mockProfiles)) delete mockProfiles[id];
    mockAuth.session = null;
    mockAuthListeners.clear();
    mockReads.length = 0;
    mockHeld.clear();
    mockPending.length = 0;
});

describe('CurrencyProvider follows the signed-in account', () => {
    it("shows an account's currency when it signs in after launch", async () => {
        mockProfiles['ng-user'] = { currency_code: 'NGN', currency_symbol: '₦' };
        const { price } = mountProvider();
        await flush();
        expect(price()).toBe('GBP £1,234.50');

        await emit('SIGNED_IN', signedIn('ng-user'));

        await waitFor(() => expect(price()).toBe('NGN ₦1,234.50'));
        // Transaction inserts stamp the same currency the screens show.
        expect(knownWalletCurrency('ng-user')).toBe('NGN');
    });

    it('shows the currency the onboarding plan save writes after sign-in', async () => {
        // At sign-up the new profile row still holds the column default.
        mockProfiles['new-user'] = { currency_code: 'GBP', currency_symbol: '£' };
        mockAuth.session = signedIn('new-user');
        const { price } = mountProvider();
        await waitFor(() => expect(mockReads).toEqual(['new-user']));
        expect(price()).toBe('GBP £1,234.50');

        // savePlan writes the currency picked during onboarding, then says so.
        mockProfiles['new-user'] = { currency_code: 'NGN', currency_symbol: '₦' };
        await act(async () => { notifyProfileChanged(); });

        await waitFor(() => expect(price()).toBe('NGN ₦1,234.50'));
    });

    it("drops to the default on sign-out and never keeps the last account's currency", async () => {
        mockProfiles['ng-user'] = { currency_code: 'NGN', currency_symbol: '₦' };
        mockProfiles['us-user'] = { currency_code: 'USD', currency_symbol: '$' };
        mockAuth.session = signedIn('ng-user');
        const { price } = mountProvider();
        await waitFor(() => expect(price()).toBe('NGN ₦1,234.50'));

        await emit('SIGNED_OUT', null);
        expect(price()).toBe('GBP £1,234.50');

        await emit('SIGNED_IN', signedIn('us-user'));
        await waitFor(() => expect(price()).toBe('USD $1,234.50'));
    });

    it('never lends an account without a usable currency the previous one', async () => {
        mockProfiles['ng-user'] = { currency_code: 'NGN', currency_symbol: '₦' };
        mockProfiles['blank-user'] = { currency_code: null, currency_symbol: null };
        mockAuth.session = signedIn('ng-user');
        const { price } = mountProvider();
        await waitFor(() => expect(price()).toBe('NGN ₦1,234.50'));

        // Signing in on top of a live session emits SIGNED_IN with no SIGNED_OUT.
        await emit('SIGNED_IN', signedIn('blank-user'));

        await waitFor(() => expect(mockReads).toEqual(['ng-user', 'blank-user']));
        await flush();
        expect(price()).toBe('GBP £1,234.50');
    });

    it("never shows someone signing in over a live session the last account's currency, even if their read fails", async () => {
        mockProfiles['ng-user'] = { currency_code: 'NGN', currency_symbol: '₦' };
        mockAuth.session = signedIn('ng-user');
        const { price } = mountProvider();
        await waitFor(() => expect(price()).toBe('NGN ₦1,234.50'));

        // No profile row yet (PGRST116): the read fails and keeps what's shown.
        await emit('SIGNED_IN', signedIn('rowless-user'));

        await waitFor(() => expect(mockReads).toEqual(['ng-user', 'rowless-user']));
        await flush();
        expect(price()).toBe('GBP £1,234.50');
    });

    it('retries a launch read that failed on the next token refresh, and only then', async () => {
        // Launch read fails (offline, or no row yet).
        mockAuth.session = signedIn('ng-user');
        const { price } = mountProvider();
        await waitFor(() => expect(mockReads).toEqual(['ng-user']));
        expect(price()).toBe('GBP £1,234.50');

        mockProfiles['ng-user'] = { currency_code: 'NGN', currency_symbol: '₦' };
        await emit('TOKEN_REFRESHED', signedIn('ng-user'));
        await waitFor(() => expect(price()).toBe('NGN ₦1,234.50'));

        await emit('TOKEN_REFRESHED', signedIn('ng-user'));
        await flush();
        expect(mockReads).toEqual(['ng-user', 'ng-user']);
    });

    it('does not re-read the profile on token refreshes or the initial-session echo', async () => {
        mockProfiles['ng-user'] = { currency_code: 'NGN', currency_symbol: '₦' };
        mockAuth.session = signedIn('ng-user');
        const { price, unmount } = mountProvider();
        await waitFor(() => expect(price()).toBe('NGN ₦1,234.50'));
        expect(mockReads).toEqual(['ng-user']);

        await emit('TOKEN_REFRESHED', signedIn('ng-user'));
        await emit('INITIAL_SESSION', signedIn('ng-user'));
        await flush();

        expect(mockReads).toEqual(['ng-user']);
        expect(price()).toBe('NGN ₦1,234.50');

        unmount();
        expect(mockAuthListeners.size).toBe(0);
    });
});

describe('CurrencyProvider ignores reads that were overtaken', () => {
    it('a read still in flight at sign-out cannot bring the old currency back', async () => {
        mockProfiles['ng-user'] = { currency_code: 'NGN', currency_symbol: '₦' };
        mockHeld.add('ng-user');
        const { price } = mountProvider();
        await flush();

        await emit('SIGNED_IN', signedIn('ng-user'));
        await waitFor(() => expect(mockPending).toHaveLength(1));
        await emit('SIGNED_OUT', null);

        await act(async () => { mockPending.forEach((release) => release()); });
        await flush();

        expect(price()).toBe('GBP £1,234.50');
    });

    it("a slow earlier read cannot overwrite the plan save's currency", async () => {
        // The sign-in read sees the column default and stalls on a bad network...
        mockProfiles['new-user'] = { currency_code: 'GBP', currency_symbol: '£' };
        mockHeld.add('new-user');
        mockAuth.session = signedIn('new-user');
        const { price } = mountProvider();
        await waitFor(() => expect(mockPending).toHaveLength(1));

        // ...while the plan save lands NGN and the refresh after it returns first.
        mockHeld.delete('new-user');
        mockProfiles['new-user'] = { currency_code: 'NGN', currency_symbol: '₦' };
        await act(async () => { notifyProfileChanged(); });
        await waitFor(() => expect(price()).toBe('NGN ₦1,234.50'));

        await act(async () => { mockPending.forEach((release) => release()); });
        await flush();

        expect(price()).toBe('NGN ₦1,234.50');
        // The late read can't un-remember it for transaction inserts either.
        expect(knownWalletCurrency('new-user')).toBe('NGN');
    });
});

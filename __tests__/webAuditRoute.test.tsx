/**
 * __tests__/webAuditRoute.test.tsx
 *
 * app/web-audit/[code].tsx: the landing route for the website money check.
 * A signed-in, onboarded account claims the audit and Money Scan replaces the
 * route; anyone else only has the code stored while routing carries on; a dead
 * end says what to do instead of spinning.
 */

import React from 'react';
import { render, waitFor, act, fireEvent } from '@testing-library/react-native';

const mockReplace = jest.fn();
let mockParams: { code?: string | string[] } = { code: 'ABCDE23456' };
let mockFocused = true;
jest.mock('expo-router', () => ({
    Stack: { Screen: () => null },
    useLocalSearchParams: () => mockParams,
    useNavigation: () => ({ isFocused: () => mockFocused }),
    useRouter: () => ({ replace: mockReplace, push: jest.fn(), canGoBack: () => false }),
}));

jest.mock('../lib/supabase', () => ({ supabase: { rpc: jest.fn(), auth: { getSession: jest.fn() } } }));
jest.mock('../lib/analytics', () => ({ Analytics: { webAudit: jest.fn() } }));

let mockAuth: Record<string, unknown> = {};
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));

const mockSetPending = jest.fn(async (_code: unknown) => true);
const mockConsume = jest.fn();
const mockClearPending = jest.fn(async (_only?: unknown) => undefined);
jest.mock('../lib/webAudit', () => ({
    ...jest.requireActual('../lib/webAudit'),
    setPendingWebAuditCode: (code: unknown) => mockSetPending(code),
    clearPendingWebAuditCode: (only?: unknown) => mockClearPending(only),
    consumePendingWebAudit: (deps: unknown) => mockConsume(deps),
}));

const mockOpen = jest.fn();
jest.mock('../lib/webAuditNavigation', () => ({ openWebAuditInMoneyScan: (...args: unknown[]) => mockOpen(...args) }));
jest.mock('../lib/navigation', () => ({ safeGoBack: jest.fn() }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('lucide-react-native', () => ({ ArrowLeft: () => null }));
jest.mock('react-native-safe-area-context', () => {
    const RN = require('react-native');
    return { SafeAreaView: ({ children }: { children: React.ReactNode }) => <RN.View>{children}</RN.View> };
});
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));

import WebAuditScreen from '../app/web-audit/[code]';
import { safeGoBack } from '../lib/navigation';

const CODE = 'ABCDE23456';
const onboarded = { user: { id: 'u1', is_anonymous: false }, isLoading: false, hasCompletedOnboarding: true };

beforeEach(() => {
    jest.clearAllMocks();
    mockParams = { code: CODE };
    mockFocused = true;
    mockAuth = { ...onboarded };
    mockSetPending.mockResolvedValue(true);
    mockConsume.mockResolvedValue({ kind: 'opened', code: CODE });
});

describe('a signed-in, onboarded account', () => {
    it('claims through the shared orchestrator and replaces this route with Money Scan', async () => {
        const ui = render(<WebAuditScreen />);
        expect(ui.getByText('Opening your money check…')).toBeTruthy();
        await waitFor(() => expect(mockConsume).toHaveBeenCalledTimes(1));
        expect(mockSetPending).toHaveBeenCalledWith(CODE);

        const { open } = mockConsume.mock.calls[0][0] as { open: (audit: unknown) => void };
        const audit = { code: CODE, payload: {}, expiresAt: null };
        open(audit);
        // replace, so Back from Money Scan never lands on this spinner.
        expect(mockOpen).toHaveBeenCalledWith(audit, 'replace');
    });

    it('normalises the code it was given (dashed, lower case, or an array param)', async () => {
        mockParams = { code: ['abcde-23456'] };
        render(<WebAuditScreen />);
        await waitFor(() => expect(mockConsume).toHaveBeenCalledTimes(1));
        expect(mockSetPending).toHaveBeenCalledWith(CODE);
    });

    it('says so when the code is expired or mistyped, with a way back', async () => {
        mockConsume.mockResolvedValue({ kind: 'not_found' });
        const ui = render(<WebAuditScreen />);
        await waitFor(() => expect(ui.getByText("We couldn't find that money check")).toBeTruthy());
        expect(ui.getByText(/Run it again at stashai\.co\.uk/)).toBeTruthy();
        fireEvent.press(ui.getByText('Go back'));
        expect(safeGoBack).toHaveBeenCalled();
    });

    it.each([['rate_limited'], ['error'], ['signed_out']])('a %s answer says to try again, not that the audit is gone', async (kind) => {
        mockConsume.mockResolvedValue({ kind });
        const ui = render(<WebAuditScreen />);
        await waitFor(() => expect(ui.getByText("We couldn't open it just now")).toBeTruthy());
        expect(ui.queryByText("We couldn't find that money check")).toBeNull();
    });

    it('says nothing when the claim was dropped because the account changed: the new account owns it', async () => {
        jest.useFakeTimers();
        try {
            mockConsume.mockResolvedValue({ kind: 'account_changed' });
            const ui = render(<WebAuditScreen />);
            await act(async () => { await Promise.resolve(); await Promise.resolve(); });
            await act(async () => { jest.advanceTimersByTime(5000); });
            // No false "couldn't open it" and no dead end over a claim that is
            // simply not this account's; it does not navigate either.
            expect(ui.queryByText("We couldn't open it just now")).toBeNull();
            expect(ui.queryByText("We couldn't find that money check")).toBeNull();
            expect(mockReplace).not.toHaveBeenCalled();
            expect(mockOpen).not.toHaveBeenCalled();
        } finally {
            jest.useRealTimers();
        }
    });

    it('claims again for the account that signs in next (the effect is keyed on the account id)', async () => {
        const ui = render(<WebAuditScreen />);
        await waitFor(() => expect(mockConsume).toHaveBeenCalledTimes(1));

        // Same account, re-issued user object (a token refresh): no second claim.
        mockAuth = { ...onboarded, user: { id: 'u1', is_anonymous: false, refreshed: true } };
        ui.rerender(<WebAuditScreen />);
        await act(async () => { await Promise.resolve(); });
        expect(mockConsume).toHaveBeenCalledTimes(1);

        // Another account straight away, with no signed-out render in between.
        mockAuth = { ...onboarded, user: { id: 'u2', is_anonymous: false } };
        ui.rerender(<WebAuditScreen />);
        await waitFor(() => expect(mockConsume).toHaveBeenCalledTimes(2));
    });

    it('does not spin forever when it could not even store the code', async () => {
        mockSetPending.mockResolvedValue(false);
        const ui = render(<WebAuditScreen />);
        await waitFor(() => expect(ui.getByText("We couldn't open it just now")).toBeTruthy());
        expect(mockConsume).not.toHaveBeenCalled();
    });

    it.each([
        ['busy', { kind: 'busy' }],
        ['none', { kind: 'none' }],
        // The code was already handed to Money Scan this session and is still
        // loading (or failed, to be retried next launch): not a dead end either.
        ['already_opened', { kind: 'already_opened', code: CODE }],
    ])('goes home if another claimer owns the navigation (%s) and nothing opened over it', async (_label, outcome) => {
        jest.useFakeTimers();
        try {
            mockConsume.mockResolvedValue(outcome);
            const ui = render(<WebAuditScreen />);
            await act(async () => { await Promise.resolve(); await Promise.resolve(); });
            expect(mockReplace).not.toHaveBeenCalled();
            await act(async () => { jest.advanceTimersByTime(2000); });
            expect(mockReplace).toHaveBeenCalledWith('/(tabs)');
            expect(ui.queryByText("We couldn't open it just now")).toBeNull();
            expect(ui.queryByText("We couldn't find that money check")).toBeNull();
        } finally {
            jest.useRealTimers();
        }
    });
});

describe('anyone else', () => {
    it.each([
        ['signed out', { user: null, isLoading: false, hasCompletedOnboarding: null }],
        ['on the anonymous onboarding session', { user: { id: 'a1', is_anonymous: true }, isLoading: false, hasCompletedOnboarding: false }],
        ['signed in but not onboarded', { user: { id: 'u2', is_anonymous: false }, isLoading: false, hasCompletedOnboarding: false }],
        ['still loading the profile', { user: { id: 'u3', is_anonymous: false }, isLoading: false, hasCompletedOnboarding: null }],
        ['while auth is loading', { user: null, isLoading: true, hasCompletedOnboarding: null }],
    ])('%s: only stores the code and never claims or navigates', async (_label, auth) => {
        mockAuth = auth;
        const ui = render(<WebAuditScreen />);
        await waitFor(() => expect(mockSetPending).toHaveBeenCalledWith(CODE));
        expect(mockConsume).not.toHaveBeenCalled();
        expect(mockOpen).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();
        // The auth guard redirects from here; meanwhile it reads as opening.
        expect(ui.getByText('Opening your money check…')).toBeTruthy();
    });
});

describe('a signed-in account whose onboarding status never arrives', () => {
    // A profile lookup that timed out on a device with no cached status leaves
    // hasCompletedOnboarding null, and the auth guard deliberately does not
    // redirect in that state: the screen must not spin forever.
    const unknown = { user: { id: 'u4', is_anonymous: false }, isLoading: false, hasCompletedOnboarding: null };

    beforeEach(() => { jest.useFakeTimers(); });
    afterEach(() => { jest.useRealTimers(); });

    const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

    it('gives up after a bounded wait with a way back, and keeps the pending code for later', async () => {
        mockAuth = { ...unknown };
        const ui = render(<WebAuditScreen />);
        await flush();
        expect(ui.getByText('Opening your money check…')).toBeTruthy();

        await act(async () => { jest.advanceTimersByTime(9_000); });
        expect(ui.getByText('Opening your money check…')).toBeTruthy();
        expect(ui.queryByText('Go back')).toBeNull();

        await act(async () => { jest.advanceTimersByTime(1_500); });
        expect(ui.getByText("We couldn't open it just now")).toBeTruthy();
        fireEvent.press(ui.getByText('Go back'));
        expect(safeGoBack).toHaveBeenCalled();

        // Stored (for the dashboard or the next launch), never claimed or cleared.
        expect(mockSetPending).toHaveBeenCalledWith(CODE);
        expect(mockClearPending).not.toHaveBeenCalled();
        expect(mockConsume).not.toHaveBeenCalled();
        expect(mockOpen).not.toHaveBeenCalled();
    });

    it('never shows the dead end when the account is ready before the timeout, and claims', async () => {
        mockAuth = { ...unknown };
        const ui = render(<WebAuditScreen />);
        await flush();
        await act(async () => { jest.advanceTimersByTime(5_000); });

        mockAuth = { ...onboarded, user: { id: 'u4', is_anonymous: false } };
        ui.rerender(<WebAuditScreen />);
        await flush();
        expect(mockConsume).toHaveBeenCalledTimes(1);

        // The wait timer was cleared with the account becoming ready.
        await act(async () => { jest.advanceTimersByTime(20_000); });
        expect(ui.queryByText("We couldn't open it just now")).toBeNull();
        expect(ui.queryByText('Go back')).toBeNull();
        expect(mockClearPending).not.toHaveBeenCalled();
    });

    it('still claims when the account only becomes ready after the dead end appeared', async () => {
        mockAuth = { ...unknown };
        const ui = render(<WebAuditScreen />);
        await flush();
        await act(async () => { jest.advanceTimersByTime(10_500); });
        expect(ui.getByText("We couldn't open it just now")).toBeTruthy();
        expect(mockConsume).not.toHaveBeenCalled();

        mockAuth = { ...onboarded, user: { id: 'u4', is_anonymous: false } };
        ui.rerender(<WebAuditScreen />);
        await flush();
        expect(mockConsume).toHaveBeenCalledTimes(1);
        expect(ui.queryByText("We couldn't open it just now")).toBeNull();
        expect(ui.getByText('Opening your money check…')).toBeTruthy();
    });

    it('does not replace a not-found dead end with the generic retry one', async () => {
        mockAuth = { ...onboarded };
        mockConsume.mockResolvedValue({ kind: 'not_found' });
        const ui = render(<WebAuditScreen />);
        await flush();
        expect(ui.getByText("We couldn't find that money check")).toBeTruthy();
        await act(async () => { jest.advanceTimersByTime(20_000); });
        expect(ui.getByText("We couldn't find that money check")).toBeTruthy();
        expect(ui.queryByText("We couldn't open it just now")).toBeNull();
    });
});

describe('a claim that stalls after the account is ready', () => {
    // The 10 s wait above only covers an account that is not ready. Once it is,
    // the session reads and the claim call have no deadline of their own, so the
    // screen bounds the whole wait itself (CLAIM_TIMEOUT_MS in the route: 15 s).
    const CLAIM_TIMEOUT = 15_000;
    const audit = { code: CODE, payload: {}, expiresAt: null, claimantId: 'u1' };

    beforeEach(() => { jest.useFakeTimers(); });
    afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });

    const flush = () => act(async () => { for (let i = 0; i < 6; i += 1) await Promise.resolve(); });

    /**
     * A claim that has not answered yet. `settle` answers it the way
     * consumePendingWebAudit does (lib/webAudit.ts): `open` is called first, a
     * throwing `open` becomes an `error` outcome and a returning one `opened`;
     * `settleWith` answers with any other outcome without calling `open`.
     */
    const stalledClaim = () => {
        let deps!: { open: (a: unknown) => void | Promise<void> };
        let resolve!: (outcome: { kind: string }) => void;
        mockConsume.mockImplementation((d: typeof deps) => new Promise((r) => { deps = d; resolve = r; }));
        return {
            settle: async () => {
                try {
                    await deps.open(audit);
                    resolve({ kind: 'opened' });
                } catch {
                    resolve({ kind: 'error' });
                }
            },
            settleWith: (outcome: { kind: string }) => resolve(outcome),
        };
    };

    it('gives up after CLAIM_TIMEOUT_MS with a way back, and keeps the pending code', async () => {
        stalledClaim();
        const ui = render(<WebAuditScreen />);
        await flush();
        expect(mockConsume).toHaveBeenCalledTimes(1);

        await act(async () => { jest.advanceTimersByTime(CLAIM_TIMEOUT - 1); });
        expect(ui.getByText('Opening your money check…')).toBeTruthy();
        expect(ui.queryByText('Go back')).toBeNull();

        await act(async () => { jest.advanceTimersByTime(1); });
        expect(ui.getByText("We couldn't open it just now")).toBeTruthy();
        expect(ui.queryByText('Opening your money check…')).toBeNull();
        fireEvent.press(ui.getByText('Go back'));
        expect(safeGoBack).toHaveBeenCalled();

        // Kept for the dashboard or the next launch: never cleared, never opened.
        expect(mockClearPending).not.toHaveBeenCalled();
        expect(mockOpen).not.toHaveBeenCalled();
    });

    it('still opens Money Scan if the claim lands late while the person is still on this screen', async () => {
        const claim = stalledClaim();
        const ui = render(<WebAuditScreen />);
        await flush();
        await act(async () => { jest.advanceTimersByTime(CLAIM_TIMEOUT + 1_000); });
        expect(ui.getByText("We couldn't open it just now")).toBeTruthy();

        await act(async () => { await claim.settle(); });
        // Mounted and focused: they are still waiting here, so open it (replace,
        // as in the normal path).
        expect(mockOpen).toHaveBeenCalledTimes(1);
        expect(mockOpen).toHaveBeenCalledWith(audit, 'replace');
        expect(mockClearPending).not.toHaveBeenCalled();
    });

    it('does not navigate if the claim lands late after the person went back (screen unmounted)', async () => {
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        const claim = stalledClaim();
        const ui = render(<WebAuditScreen />);
        await flush();
        await act(async () => { jest.advanceTimersByTime(CLAIM_TIMEOUT + 1_000); });
        ui.unmount();

        await act(async () => { await claim.settle(); });
        await act(async () => { jest.advanceTimersByTime(5_000); });
        expect(mockOpen).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();
        expect(mockClearPending).not.toHaveBeenCalled();
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('does not navigate if the claim lands late while another screen has focus', async () => {
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        const claim = stalledClaim();
        const ui = render(<WebAuditScreen />);
        await flush();
        await act(async () => { jest.advanceTimersByTime(CLAIM_TIMEOUT + 1_000); });
        mockFocused = false;

        await act(async () => { await claim.settle(); });
        await act(async () => { jest.advanceTimersByTime(5_000); });
        expect(mockOpen).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();
        expect(ui.getByText("We couldn't open it just now")).toBeTruthy();
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('does not navigate if the person leaves before the deadline and the claim lands afterwards', async () => {
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        const claim = stalledClaim();
        const ui = render(<WebAuditScreen />);
        await flush();
        await act(async () => { jest.advanceTimersByTime(5_000); });
        ui.unmount();

        // Whenever it lands (before or past the 15 s mark) they are not here.
        await act(async () => { jest.advanceTimersByTime(CLAIM_TIMEOUT); });
        await act(async () => { await claim.settle(); });
        await act(async () => { jest.advanceTimersByTime(5_000); });
        expect(mockOpen).not.toHaveBeenCalled();
        expect(mockReplace).not.toHaveBeenCalled();
        // The throw reads as a failed handoff: the code is kept for a retry.
        expect(mockClearPending).not.toHaveBeenCalled();
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('does not navigate if another screen has focus when a claim lands before the deadline', async () => {
        const claim = stalledClaim();
        const ui = render(<WebAuditScreen />);
        await flush();
        await act(async () => { jest.advanceTimersByTime(5_000); });
        expect(ui.getByText('Opening your money check…')).toBeTruthy();
        mockFocused = false;

        await act(async () => { await claim.settle(); });
        expect(mockOpen).not.toHaveBeenCalled();
        expect(mockClearPending).not.toHaveBeenCalled();
    });

    it('a late not-found answer after the screen is gone does not throw or warn', async () => {
        const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        const claim = stalledClaim();
        const ui = render(<WebAuditScreen />);
        await flush();
        await act(async () => { jest.advanceTimersByTime(CLAIM_TIMEOUT + 1_000); });
        ui.unmount();

        await act(async () => { claim.settleWith({ kind: 'not_found' }); });
        await flush();
        expect(mockOpen).not.toHaveBeenCalled();
        expect(errorSpy).not.toHaveBeenCalled();
    });

    it('a late not-found answer while the screen is still here replaces the generic dead end with the accurate one', async () => {
        const claim = stalledClaim();
        const ui = render(<WebAuditScreen />);
        await flush();
        await act(async () => { jest.advanceTimersByTime(CLAIM_TIMEOUT + 1_000); });
        expect(ui.getByText("We couldn't open it just now")).toBeTruthy();

        await act(async () => { claim.settleWith({ kind: 'not_found' }); });
        await flush();
        expect(ui.getByText("We couldn't find that money check")).toBeTruthy();
    });

    it('a normal fast claim opens Money Scan and never shows a dead end, even long after', async () => {
        const claim = stalledClaim();
        const ui = render(<WebAuditScreen />);
        await flush();
        await act(async () => { jest.advanceTimersByTime(2_000); });
        expect(ui.getByText('Opening your money check…')).toBeTruthy();

        await act(async () => { await claim.settle(); });
        expect(mockOpen).toHaveBeenCalledTimes(1);
        expect(mockOpen).toHaveBeenCalledWith(audit, 'replace');

        // The deadline was cleared with the outcome.
        await act(async () => { jest.advanceTimersByTime(CLAIM_TIMEOUT * 2); });
        expect(ui.queryByText("We couldn't open it just now")).toBeNull();
        expect(ui.queryByText('Go back')).toBeNull();
        expect(mockClearPending).not.toHaveBeenCalled();
    });

    it('does not time out a claim that has already failed with its own dead end', async () => {
        mockConsume.mockResolvedValue({ kind: 'not_found' });
        const ui = render(<WebAuditScreen />);
        await flush();
        expect(ui.getByText("We couldn't find that money check")).toBeTruthy();
        await act(async () => { jest.advanceTimersByTime(CLAIM_TIMEOUT * 2); });
        expect(ui.getByText("We couldn't find that money check")).toBeTruthy();
        expect(ui.queryByText("We couldn't open it just now")).toBeNull();
    });
});

describe('a link with no usable code', () => {
    it.each([[undefined], ['nope'], ['ABCD2345']])('%s is a dead end with a way back, stores nothing and claims nothing', (code) => {
        mockParams = { code: code as string | undefined };
        const ui = render(<WebAuditScreen />);
        expect(ui.getByText("We couldn't find that money check")).toBeTruthy();
        expect(mockSetPending).not.toHaveBeenCalled();
        expect(mockConsume).not.toHaveBeenCalled();
    });
});

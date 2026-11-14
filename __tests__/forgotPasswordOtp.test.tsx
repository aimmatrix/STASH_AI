/**
 * Covers the in-app 6-digit-code password reset wizard (2026-06-16).
 *
 * The old flow relied on a tappable `stashai://reset-password` magic link that
 * died whenever the redirect URL wasn't allow-listed / the email client
 * pre-fetched the one-time token. forgot-password.tsx now sends a CODE and the
 * user types it, so the whole deep-link failure class is gone.
 *
 * This guards the three-step contract:
 *   email    → resetPasswordForEmail(email, …)
 *   code     → verifyOtp({ email, token, type: 'recovery' })
 *   password → updateUser({ password }) → signOut → success state
 */
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

const mockResetPasswordForEmail = jest.fn(async (..._args: unknown[]) => ({ error: null }));
const mockVerifyOtp = jest.fn(async (..._args: unknown[]) => ({ data: {}, error: null }));
const mockUpdateUser = jest.fn(async (..._args: unknown[]) => ({ data: {}, error: null }));
const mockSignOut = jest.fn(async (..._args: unknown[]) => ({ error: null }));

const mockBeginRecovery = jest.fn();
const mockEndRecovery = jest.fn();

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockCanGoBack = jest.fn(() => true);
jest.mock('expo-router', () => ({
    useRouter: () => ({ back: mockBack, replace: mockReplace, canGoBack: mockCanGoBack }),
}));

// The screen now uses the shared login primitives (components/auth/AuthUI).
jest.mock('expo-apple-authentication', () => ({
    AppleAuthenticationButton: () => null,
    AppleAuthenticationButtonType: { CONTINUE: 'CONTINUE' },
    AppleAuthenticationButtonStyle: { WHITE: 'WHITE' },
}));

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

// The wizard must flag a password-recovery flow so AuthContext does NOT adopt
// the verifyOtp recovery session as an app login (which would remount the
// navigator and reset the wizard, and let "Log in" bypass the password). See
// lib/recoveryFlow.
jest.mock('../lib/recoveryFlow', () => {
    let inProgress = false;
    return {
        beginPasswordRecovery: (...args: unknown[]) => { inProgress = true; mockBeginRecovery(...args); },
        endPasswordRecovery: (...args: unknown[]) => { inProgress = false; mockEndRecovery(...args); },
        isPasswordRecoveryInProgress: () => inProgress,
    };
});

jest.mock('../lib/supabase', () => ({
    supabase: {
        auth: {
            resetPasswordForEmail: (...args: unknown[]) => mockResetPasswordForEmail(...args),
            verifyOtp: (...args: unknown[]) => mockVerifyOtp(...args),
            updateUser: (...args: unknown[]) => mockUpdateUser(...args),
            signOut: (...args: unknown[]) => mockSignOut(...args),
        },
    },
}));

import ForgotPasswordScreen from '../app/(auth)/forgot-password';

beforeEach(() => {
    jest.clearAllMocks();
});

describe('forgot-password code wizard', () => {
    it('walks email → code → password and never attaches an inputAccessoryViewID', async () => {
        const { getByLabelText, queryByLabelText, getByText } = render(<ForgotPasswordScreen />);

        // Step 1: email → send code
        const emailInput = getByLabelText('Email address');
        expect(emailInput.props.inputAccessoryViewID).toBeUndefined();
        fireEvent.changeText(emailInput, '  User@Example.com  ');
        fireEvent.press(getByText('Send reset code'));

        await waitFor(() =>
            expect(mockResetPasswordForEmail).toHaveBeenCalledWith(
                'User@Example.com',
                expect.objectContaining({ redirectTo: 'stashai://reset-password' }),
            ),
        );

        // Step 2: code → verifyOtp with the recovery type
        const codeInput = await waitFor(() => getByLabelText('Reset code'));
        expect(codeInput.props.inputAccessoryViewID).toBeUndefined();
        fireEvent.changeText(codeInput, '123456');
        fireEvent.press(getByText('Verify code'));

        await waitFor(() =>
            expect(mockVerifyOtp).toHaveBeenCalledWith({
                email: 'User@Example.com',
                token: '123456',
                type: 'recovery',
            }),
        );

        // Step 3: new password → updateUser → signOut → success
        const pwInput = await waitFor(() => getByLabelText('New password'));
        fireEvent.changeText(pwInput, 'newPassw0rd');
        fireEvent.changeText(getByLabelText('Confirm new password'), 'newPassw0rd');
        fireEvent.press(getByText('Update password'));

        await waitFor(() => expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'newPassw0rd' }));
        await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
        await waitFor(() => expect(getByText(/password has been updated/i)).toBeTruthy());
        expect(queryByLabelText('New password')).toBeNull();
    });

    it('accepts the full Supabase OTP range (8-digit code verifies)', async () => {
        // Regression: projects with "Email OTP Length" > 6 (e.g. 8) email a
        // longer code; the field must not truncate it to 6 or verifyOtp fails.
        const { getByLabelText, getByText } = render(<ForgotPasswordScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        fireEvent.press(getByText('Send reset code'));

        const codeInput = await waitFor(() => getByLabelText('Reset code'));
        fireEvent.changeText(codeInput, '42101000');
        expect(codeInput.props.value).toBe('42101000');
        fireEvent.press(getByText('Verify code'));

        await waitFor(() =>
            expect(mockVerifyOtp).toHaveBeenCalledWith({
                email: 'user@example.com',
                token: '42101000',
                type: 'recovery',
            }),
        );
    });

    it('strips non-digits from the code and caps it at ten characters', async () => {
        const { getByLabelText, getByText } = render(<ForgotPasswordScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        fireEvent.press(getByText('Send reset code'));

        const codeInput = await waitFor(() => getByLabelText('Reset code'));
        fireEvent.changeText(codeInput, '12ab-34 567890123');
        expect(codeInput.props.value).toBe('1234567890');
    });

    it('rejects a short code without calling verifyOtp', async () => {
        const { getByLabelText, getByText } = render(<ForgotPasswordScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        fireEvent.press(getByText('Send reset code'));

        const codeInput = await waitFor(() => getByLabelText('Reset code'));
        fireEvent.changeText(codeInput, '123');
        fireEvent.press(getByText('Verify code'));

        await waitFor(() => expect(getByText(/code from your email/i)).toBeTruthy());
        expect(mockVerifyOtp).not.toHaveBeenCalled();
    });

    it('surfaces an invalid-code error and does not advance to the password step', async () => {
        mockVerifyOtp.mockResolvedValueOnce({ data: {}, error: { message: 'Token has expired or is invalid' } } as never);
        const { getByLabelText, getByText, queryByLabelText } = render(<ForgotPasswordScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        fireEvent.press(getByText('Send reset code'));

        const codeInput = await waitFor(() => getByLabelText('Reset code'));
        fireEvent.changeText(codeInput, '000000');
        fireEvent.press(getByText('Verify code'));

        await waitFor(() => expect(getByText(/invalid or has expired/i)).toBeTruthy());
        expect(queryByLabelText('New password')).toBeNull();
    });

    it('blocks mismatched passwords before calling updateUser', async () => {
        const { getByLabelText, getByText } = render(<ForgotPasswordScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        fireEvent.press(getByText('Send reset code'));
        const codeInput = await waitFor(() => getByLabelText('Reset code'));
        fireEvent.changeText(codeInput, '123456');
        fireEvent.press(getByText('Verify code'));

        const pwInput = await waitFor(() => getByLabelText('New password'));
        fireEvent.changeText(pwInput, 'newPassw0rd');
        fireEvent.changeText(getByLabelText('Confirm new password'), 'different');
        fireEvent.press(getByText('Update password'));

        await waitFor(() => expect(getByText(/do not match/i)).toBeTruthy());
        expect(mockUpdateUser).not.toHaveBeenCalled();
    });

    it('new-password field exposes a Show/Hide toggle with a visible-password keyboard (the iOS typing fix)', async () => {
        // Regression for "can't type the new password": a bare secureTextEntry +
        // textContentType="newPassword" field gets hijacked by iOS Strong-Password
        // AutoFill. The Show toggle must flip secureTextEntry AND swap the keyboard
        // to 'visible-password' so the user can reliably type and see the value.
        const { getAllByLabelText, getByLabelText, getByText } = render(<ForgotPasswordScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        fireEvent.press(getByText('Send reset code'));
        const codeInput = await waitFor(() => getByLabelText('Reset code'));
        fireEvent.changeText(codeInput, '123456');
        fireEvent.press(getByText('Verify code'));

        const pwInput = await waitFor(() => getByLabelText('New password'));
        expect(pwInput.props.secureTextEntry).toBe(true);
        expect(pwInput.props.keyboardType ?? 'default').toBe('default');
        expect(pwInput.props.autoComplete).toBe('new-password');

        fireEvent.press(getAllByLabelText('Show password')[0]);
        const shown = getByLabelText('New password');
        expect(shown.props.secureTextEntry).toBe(false);
        expect(shown.props.keyboardType).toBe('visible-password');
    });

    it('routes back to request a new code if the recovery session expired during the password step', async () => {
        // Regression for the "stuck on password" failure mode: if updateUser fails
        // because the recovery session lapsed, send the user back to step 1 with a
        // clear message instead of stranding them on a step they can't complete.
        mockUpdateUser.mockResolvedValueOnce({ data: {}, error: { message: 'Auth session missing!', status: 401 } } as never);
        const { getByLabelText, getByText, queryByText } = render(<ForgotPasswordScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        fireEvent.press(getByText('Send reset code'));
        const codeInput = await waitFor(() => getByLabelText('Reset code'));
        fireEvent.changeText(codeInput, '123456');
        fireEvent.press(getByText('Verify code'));

        const pwInput = await waitFor(() => getByLabelText('New password'));
        fireEvent.changeText(pwInput, 'newPassw0rd');
        fireEvent.changeText(getByLabelText('Confirm new password'), 'newPassw0rd');
        fireEvent.press(getByText('Update password'));

        await waitFor(() => expect(getByText(/code expired/i)).toBeTruthy());
        // Back on the email step, not the success screen.
        expect(getByLabelText('Email address')).toBeTruthy();
        expect(queryByText(/password has been updated/i)).toBeNull();
    });

    it('lets the user go back and edit a mistyped email, then re-sends to the new address', async () => {
        // Regression for "it didn't let me edit the email": returning to step 1
        // must preserve the typed address, keep the field editable, and re-send to
        // whatever the user changes it to.
        const { getByLabelText, getByText } = render(<ForgotPasswordScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'wrong@example.com');
        fireEvent.press(getByText('Send reset code'));
        await waitFor(() => getByLabelText('Reset code'));

        fireEvent.press(getByText('Wrong email? Change it'));

        const emailAgain = await waitFor(() => getByLabelText('Email address'));
        expect(emailAgain.props.value).toBe('wrong@example.com');
        fireEvent.changeText(emailAgain, 'right@example.com');
        fireEvent.press(getByText('Send reset code'));

        await waitFor(() =>
            expect(mockResetPasswordForEmail).toHaveBeenLastCalledWith(
                'right@example.com',
                expect.objectContaining({ redirectTo: 'stashai://reset-password' }),
            ),
        );
    });

    it('flags the recovery flow BEFORE verifyOtp so the session is never adopted as a login', async () => {
        // Root-cause guard: verifyOtp establishes a real session that fires
        // onAuthStateChange. beginPasswordRecovery() must run first so AuthContext
        // skips adopting it — otherwise the navigator remounts (wizard snaps back
        // to the email step) and "Sign In" walks straight into the app.
        const { getByLabelText, getByText } = render(<ForgotPasswordScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        fireEvent.press(getByText('Send reset code'));
        const codeInput = await waitFor(() => getByLabelText('Reset code'));
        fireEvent.changeText(codeInput, '123456');
        fireEvent.press(getByText('Verify code'));

        await waitFor(() => expect(mockVerifyOtp).toHaveBeenCalled());
        expect(mockBeginRecovery).toHaveBeenCalled();
        // Ordered strictly before verifyOtp.
        expect(mockBeginRecovery.mock.invocationCallOrder[0])
            .toBeLessThan(mockVerifyOtp.mock.invocationCallOrder[0]);
    });

    it('ends the recovery flow after the password is updated (session no longer lingers)', async () => {
        const { getByLabelText, getByText } = render(<ForgotPasswordScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        fireEvent.press(getByText('Send reset code'));
        const codeInput = await waitFor(() => getByLabelText('Reset code'));
        fireEvent.changeText(codeInput, '123456');
        fireEvent.press(getByText('Verify code'));

        const pwInput = await waitFor(() => getByLabelText('New password'));
        fireEvent.changeText(pwInput, 'newPassw0rd');
        fireEvent.changeText(getByLabelText('Confirm new password'), 'newPassw0rd');
        fireEvent.press(getByText('Update password'));

        await waitFor(() => expect(mockUpdateUser).toHaveBeenCalled());
        await waitFor(() => expect(mockEndRecovery).toHaveBeenCalled());
        // The recovery session is dropped on success.
        await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
    });

    it('signs the recovery session out if the user abandons the wizard mid-flow', async () => {
        // If the user verifies the code but leaves before setting a password, the
        // dangling recovery session must be cleared on unmount so it can't be used
        // to enter the app.
        const { getByLabelText, getByText, unmount } = render(<ForgotPasswordScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        fireEvent.press(getByText('Send reset code'));
        const codeInput = await waitFor(() => getByLabelText('Reset code'));
        fireEvent.changeText(codeInput, '123456');
        fireEvent.press(getByText('Verify code'));
        await waitFor(() => getByLabelText('New password'));

        mockSignOut.mockClear();
        mockEndRecovery.mockClear();
        unmount();

        expect(mockEndRecovery).toHaveBeenCalled();
        expect(mockSignOut).toHaveBeenCalled();
    });
});

describe('forgot-password wording and way back (2.3.6)', () => {
    it('says "Log in" like the login screen, never "Sign In", and the footer goes back to login', () => {
        const { getByLabelText, queryByText } = render(<ForgotPasswordScreen />);
        expect(queryByText('Sign In')).toBeNull();
        expect(queryByText('Remember your password?')).toBeTruthy();
        fireEvent.press(getByLabelText('Log in'));
        expect(mockBack).toHaveBeenCalledTimes(1);
    });

    it('opened cold (nothing to go back to): the footer replaces to login', () => {
        mockCanGoBack.mockReturnValueOnce(false);
        const { getByLabelText } = render(<ForgotPasswordScreen />);
        fireEvent.press(getByLabelText('Log in'));
        expect(mockReplace).toHaveBeenCalledWith('/(auth)/login');
    });

    it('a send failure shows one plain line, not the server wording', async () => {
        mockResetPasswordForEmail.mockResolvedValueOnce({ error: { message: 'email rate limit exceeded', status: 429 } } as never);
        const { getByLabelText, getByText, queryByText } = render(<ForgotPasswordScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        fireEvent.press(getByText('Send reset code'));
        await waitFor(() => expect(getByText('Too many tries. Wait a minute, then try again.')).toBeTruthy());
        expect(queryByText(/rate limit exceeded/)).toBeNull();
    });
});

describe('forgot-password button state (2.3.6)', () => {
    it('is grey but tappable until the email is valid, and a tap says what is missing', () => {
        const { getByRole, getByText, getByLabelText } = render(<ForgotPasswordScreen />);
        const button = () => getByRole('button', { name: 'Send reset code' });
        expect(button().props.accessibilityState).toMatchObject({ disabled: false });
        fireEvent.press(button());
        expect(getByText('Enter your email address.')).toBeTruthy();
        expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
        const grey = JSON.stringify(button().props.style);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        expect(JSON.stringify(button().props.style)).not.toBe(grey);
    });
});

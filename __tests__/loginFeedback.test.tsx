/**
 * Login feedback (2.3.6): a grey "Log in" still answers a tap with what is
 * missing, and a failed sign-in never shows Supabase's raw wording
 * ("Invalid login credentials").
 */
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { friendlySignInError } from '../lib/authValidation';

const mockSignIn = jest.fn(async (..._args: unknown[]) => ({ error: null as unknown }));
const mockSocial = jest.fn(async () => ({ error: null }));

jest.mock('expo-router', () => ({
    useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
}));

jest.mock('expo-apple-authentication', () => ({
    AppleAuthenticationButton: () => null,
    AppleAuthenticationButtonType: { CONTINUE: 'CONTINUE' },
    AppleAuthenticationButtonStyle: { WHITE: 'WHITE' },
}));

jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({
        signIn: (...args: unknown[]) => mockSignIn(...args),
        signInWithGoogle: mockSocial,
        signInWithApple: mockSocial,
    }),
}));

import LoginScreen from '../app/(auth)/login';

beforeEach(() => {
    jest.clearAllMocks();
});

describe('login button feedback', () => {
    it('looks grey but stays tappable, and a tap with empty fields says what to fix', () => {
        const ui = render(<LoginScreen />);
        const button = ui.getByRole('button', { name: 'Log in' });
        expect(button.props.accessibilityState).toMatchObject({ disabled: false });
        fireEvent.press(button);
        expect(ui.getByText('Enter a valid email address.')).toBeTruthy();
        expect(mockSignIn).not.toHaveBeenCalled();
    });

    it('a valid email without a password asks for the password', () => {
        const ui = render(<LoginScreen />);
        fireEvent.changeText(ui.getByLabelText('Email'), 'user@example.com');
        fireEvent.press(ui.getByRole('button', { name: 'Log in' }));
        expect(ui.getByText('Enter your password to continue.')).toBeTruthy();
    });

    it('editing a field clears the old message', () => {
        const ui = render(<LoginScreen />);
        fireEvent.press(ui.getByRole('button', { name: 'Log in' }));
        expect(ui.queryByText('Enter a valid email address.')).toBeTruthy();
        fireEvent.changeText(ui.getByLabelText('Email'), 'u');
        expect(ui.queryByText('Enter a valid email address.')).toBeNull();
    });

    it('wrong credentials show a plain line, never "Invalid login credentials"', async () => {
        mockSignIn.mockResolvedValueOnce({ error: Object.assign(new Error('Invalid login credentials'), { code: 'invalid_credentials', status: 400 }) });
        const ui = render(<LoginScreen />);
        fireEvent.changeText(ui.getByLabelText('Email'), 'user@example.com');
        fireEvent.changeText(ui.getByLabelText('Password'), 'wrong');
        fireEvent.press(ui.getByRole('button', { name: 'Log in' }));
        await waitFor(() => expect(ui.getByText('That email and password don’t match. Check them, or tap Forgot password?')).toBeTruthy());
        expect(ui.queryByText('Invalid login credentials')).toBeNull();
    });

    it('a thrown network failure shows the connection line', async () => {
        mockSignIn.mockRejectedValueOnce(new TypeError('Network request failed'));
        const ui = render(<LoginScreen />);
        fireEvent.changeText(ui.getByLabelText('Email'), 'user@example.com');
        fireEvent.changeText(ui.getByLabelText('Password'), 'pw');
        fireEvent.press(ui.getByRole('button', { name: 'Log in' }));
        await waitFor(() => expect(ui.getByText('Couldn’t reach Stash. Check your connection and try again.')).toBeTruthy());
    });
});

describe('friendlySignInError', () => {
    it.each([
        [{ code: 'invalid_credentials', message: 'whatever' }, 'That email and password don’t match. Check them, or tap Forgot password?'],
        [new Error('Invalid login credentials'), 'That email and password don’t match. Check them, or tap Forgot password?'],
        [{ code: 'email_not_confirmed', message: 'Email not confirmed' }, 'Confirm your email first. Tap the link we sent you, then log in.'],
        [{ status: 429, message: 'x' }, 'Too many tries. Wait a minute, then try again.'],
        [{ name: 'AuthRetryableFetchError', message: '{}' }, 'Couldn’t reach Stash. Check your connection and try again.'],
        [new Error('Database error querying schema'), 'Something went wrong. Please try again.'],
        [null, 'Something went wrong. Please try again.'],
    ])('%p', (input, expected) => {
        expect(friendlySignInError(input)).toBe(expected);
    });
});

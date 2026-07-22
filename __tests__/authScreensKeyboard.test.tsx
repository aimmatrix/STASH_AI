/**
 * Regression guard for the auth-screen keyboard fix (2026-06-14).
 *
 * The sign-in / sign-up / forgot- / reset-password screens used to attach an
 * `inputAccessoryViewID` (the <KeyboardDoneBar/>) to every field. On RN 0.81
 * Fabric that made the native keyboard reload on every keystroke — the typing
 * felt jittery and the keyboard snapped back to the alphabetic plane whenever
 * the user switched to the numeric/symbols plane (see
 * textInputKeyboardPlanePatch.test.ts for the native root cause).
 *
 * The auth screens now drop `inputAccessoryViewID` entirely and dismiss the
 * keyboard via tap-outside + the return key, which avoids the reload path
 * regardless of whether the native patch is compiled into the running binary.
 *
 * This test fails if any auth input ever re-adds `inputAccessoryViewID`, and it
 * verifies the return-key submit wiring still triggers the auth action.
 */
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

const mockSignIn = jest.fn(async () => ({ error: null }));
const mockSignUp = jest.fn(async () => ({ error: null }));
const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
    Link: ({ children }: { children: React.ReactNode }) => children,
    useRouter: () => ({ replace: mockReplace }),
    // signup.tsx (onboarding v3 progress strip) reads `from` — default to a
    // plain (non-onboarding) signup so this suite's existing assertions,
    // which predate that param, stay unaffected.
    useLocalSearchParams: () => ({}),
}));

jest.mock('lucide-react-native', () => ({
    Check: () => null,
}));

jest.mock('../components/SocialAuthButtons', () => ({
    SocialAuthButtons: () => null,
}));

jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ signIn: mockSignIn, signUp: mockSignUp }),
}));

jest.mock('../lib/analytics', () => ({
    Analytics: { signUp: jest.fn() },
    markSignUpOnce: jest.fn(),
    trackSignUpIfNew: jest.fn(),
}));

import LoginScreen from '../app/(auth)/login';
import SignupScreen from '../app/(auth)/signup';

beforeEach(() => {
    jest.clearAllMocks();
});

describe('auth screens keyboard behaviour', () => {
    it('login inputs do not attach an inputAccessoryViewID', () => {
        const { getByLabelText } = render(<LoginScreen />);
        for (const label of ['Email address', 'Password']) {
            expect(getByLabelText(label).props.inputAccessoryViewID).toBeUndefined();
        }
    });

    it('login submits via the password return key', async () => {
        const { getByLabelText } = render(<LoginScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        fireEvent.changeText(getByLabelText('Password'), 'secret123');
        fireEvent(getByLabelText('Password'), 'submitEditing');
        await waitFor(() =>
            expect(mockSignIn).toHaveBeenCalledWith('user@example.com', 'secret123'),
        );
    });

    it('signup inputs do not attach an inputAccessoryViewID', () => {
        const { getByLabelText } = render(<SignupScreen />);
        for (const label of ['Email address', 'Password', 'Confirm password']) {
            expect(getByLabelText(label).props.inputAccessoryViewID).toBeUndefined();
        }
    });

    it('signup submits via the confirm-password return key', async () => {
        const { getByLabelText } = render(<SignupScreen />);
        fireEvent.changeText(getByLabelText('Email address'), 'user@example.com');
        fireEvent.changeText(getByLabelText('Password'), 'Passw0rd!');
        fireEvent.changeText(getByLabelText('Confirm password'), 'Passw0rd!');
        fireEvent.press(getByLabelText('Agree to Terms of Service and Privacy Policy'));
        fireEvent(getByLabelText('Confirm password'), 'submitEditing');
        await waitFor(() =>
            expect(mockSignUp).toHaveBeenCalledWith('user@example.com', 'Passw0rd!'),
        );
    });
});

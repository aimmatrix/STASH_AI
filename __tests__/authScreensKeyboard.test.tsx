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
 * verifies the return-key submit wiring still triggers the auth action. It also
 * covers the sign-up gate (valid email + password rules + consent) added with
 * the "Onboarding Batch 1" redesign: the primary button is disabled until all
 * three pass, and the return key has to respect the same gate.
 */
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';

const mockSignIn = jest.fn(async () => ({ error: null }));
const mockSignUp = jest.fn(async () => ({ error: null }));
const mockSocial = jest.fn(async () => ({ error: null }));
const mockReplace = jest.fn();
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
    Link: ({ children }: { children: React.ReactNode }) => children,
    useRouter: () => ({ replace: mockReplace, push: mockPush }),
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
        signIn: mockSignIn,
        signUp: mockSignUp,
        signInWithGoogle: mockSocial,
        signInWithApple: mockSocial,
    }),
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
        for (const label of ['Email', 'Password']) {
            expect(getByLabelText(label).props.inputAccessoryViewID).toBeUndefined();
        }
    });

    it('login submits via the password return key', async () => {
        const { getByLabelText } = render(<LoginScreen />);
        fireEvent.changeText(getByLabelText('Email'), 'user@example.com');
        fireEvent.changeText(getByLabelText('Password'), 'secret123');
        fireEvent(getByLabelText('Password'), 'submitEditing');
        await waitFor(() =>
            expect(mockSignIn).toHaveBeenCalledWith('user@example.com', 'secret123'),
        );
    });

    it('signup inputs do not attach an inputAccessoryViewID', () => {
        const { getByLabelText } = render(<SignupScreen />);
        for (const label of ['Email', 'Password']) {
            expect(getByLabelText(label).props.inputAccessoryViewID).toBeUndefined();
        }
    });

    it('signup submits via the password return key once the gate passes', async () => {
        const { getByLabelText } = render(<SignupScreen />);
        // A real, common-provider address on purpose: this test is about the
        // return-key submit wiring, not email deliverability, and
        // example.com is a reserved documentation domain the sign-up screen's
        // deliverability gate now blocks (see emailValidation.test.ts).
        fireEvent.changeText(getByLabelText('Email'), 'user@gmail.com');
        fireEvent.changeText(getByLabelText('Password'), 'Passw0rd!');
        fireEvent.press(getByLabelText('I agree to the Terms and Privacy Policy'));
        fireEvent(getByLabelText('Password'), 'submitEditing');
        await waitFor(() =>
            expect(mockSignUp).toHaveBeenCalledWith('user@gmail.com', 'Passw0rd!'),
        );
    });

    it('signup will not submit until email, password rules and consent all pass', async () => {
        const { getByLabelText } = render(<SignupScreen />);

        // Consent given, but the password fails the rules.
        fireEvent.changeText(getByLabelText('Email'), 'user@example.com');
        fireEvent.changeText(getByLabelText('Password'), 'short');
        fireEvent.press(getByLabelText('I agree to the Terms and Privacy Policy'));
        fireEvent(getByLabelText('Password'), 'submitEditing');

        // Password fixed, consent withdrawn.
        fireEvent.changeText(getByLabelText('Password'), 'Passw0rd!');
        fireEvent.press(getByLabelText('I agree to the Terms and Privacy Policy'));
        fireEvent(getByLabelText('Password'), 'submitEditing');

        await waitFor(() => expect(mockSignUp).not.toHaveBeenCalled());
    });
});

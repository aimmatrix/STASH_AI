import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { SavePlanScreen, type SavePlanScreenProps } from '../components/onboarding/plan/screens/SavePlanScreen';

jest.mock('../lib/referral', () => ({ getPendingReferralCode: async () => null, capturePendingReferralCode: jest.fn() }));
const mockSocial = jest.fn();
jest.mock('../lib/analytics', () => ({ Analytics: { signupMethodSelected: jest.fn() } }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { resend: jest.fn() } } }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ signUp: jest.fn(), signInWithApple: mockSocial, signInWithGoogle: mockSocial }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-apple-authentication', () => ({ AppleAuthenticationButton: () => null, AppleAuthenticationButtonType: { CONTINUE: 'CONTINUE' }, AppleAuthenticationButtonStyle: { WHITE: 'WHITE' } }));

const props = (over: Partial<SavePlanScreenProps> = {}): SavePlanScreenProps => ({
    dailyLabel: '£12.50', endShort: '5 October', signedIn: false, signedInEmail: null,
    awaitingConfirm: false, onAwaitingConfirmChange: jest.fn(), signupEmail: '',
    onSignupEmailChange: jest.fn(), saving: false, saveFailed: false, onRetrySave: jest.fn(),
    onSaveDirect: jest.fn(), onBeforeAuth: jest.fn(async () => {}), onBack: jest.fn(),
    onViewPlan: jest.fn(), onLogIn: jest.fn(), ...over,
});

beforeEach(async () => { jest.clearAllMocks(); await AsyncStorage.clear(); mockSocial.mockResolvedValue({ error: null }); });

describe('save screen: optional preferred name', () => {
    it('asks once, optionally, and starts empty', () => {
        const ui = render(<SavePlanScreen {...props()} />);
        const field = ui.getByLabelText('What should we call you?');
        expect(field.props.value).toBe('');
        expect(ui.getByText('Optional. Friends see this name too.')).toBeTruthy();
        expect(field.props.textContentType).toBe('nickname');
        expect(field.props.autoCapitalize).toBe('words');
    });

    it('is not prefilled from the sign-up email', () => {
        const ui = render(<SavePlanScreen {...props({ signupEmail: 'jane.doe@example.com' })} />);
        expect(ui.getByLabelText('What should we call you?').props.value).toBe('');
    });

    it('reports typing to the draft', () => {
        const onChangePreferredName = jest.fn();
        const ui = render(<SavePlanScreen {...props({ onChangePreferredName })} />);
        fireEvent.changeText(ui.getByLabelText('What should we call you?'), 'Zoë');
        expect(onChangePreferredName).toHaveBeenCalledWith('Zoë');
    });

    it('never delays auth when blank', async () => {
        const input = props();
        const ui = render(<SavePlanScreen {...input} />);
        fireEvent.press(ui.getByText('Continue with Google'));
        await waitFor(() => expect(mockSocial).toHaveBeenCalledTimes(1));
        expect(input.onBeforeAuth).toHaveBeenCalledTimes(1);
    });

    it('lets a valid name through', async () => {
        const ui = render(<SavePlanScreen {...props({ preferredName: '李伟' })} />);
        fireEvent.press(ui.getByText('Continue with Google'));
        await waitFor(() => expect(mockSocial).toHaveBeenCalledTimes(1));
        expect(ui.queryByText(/Use at least 2/)).toBeNull();
    });

    it('stops at a one-character name, says why, and never opens auth', async () => {
        const input = props({ preferredName: 'J' });
        const ui = render(<SavePlanScreen {...input} />);
        fireEvent.press(ui.getByText('Continue with Google'));
        await waitFor(() => expect(ui.getByText('Use at least 2 characters, or leave it blank.')).toBeTruthy());
        expect(input.onBeforeAuth).not.toHaveBeenCalled();
        expect(mockSocial).not.toHaveBeenCalled();
    });

    it('stops at a too-long name', async () => {
        const input = props({ preferredName: 'a'.repeat(31) });
        const ui = render(<SavePlanScreen {...input} />);
        fireEvent.press(ui.getByText('Continue with Google'));
        await waitFor(() => expect(ui.getByText('Use 30 characters or fewer.')).toBeTruthy());
        expect(mockSocial).not.toHaveBeenCalled();
    });

    it('validates on blur and clears the error as soon as it is edited', () => {
        const ui = render(<SavePlanScreen {...props({ preferredName: 'J' })} />);
        const field = ui.getByLabelText('What should we call you?');
        fireEvent(field, 'blur');
        expect(ui.getByText('Use at least 2 characters, or leave it blank.')).toBeTruthy();
        fireEvent.changeText(field, '');
        expect(ui.queryByText('Use at least 2 characters, or leave it blank.')).toBeNull();
    });

    it('blocks the email path too', async () => {
        const input = props({ preferredName: 'J' });
        const ui = render(<SavePlanScreen {...input} />);
        fireEvent.press(ui.getByText('Continue with email'));
        fireEvent.changeText(ui.getByLabelText('Email'), 'a@b.co');
        fireEvent.changeText(ui.getByLabelText('Password'), 'Str0ng!Passw0rd');
        fireEvent.press(ui.getByText('Create account'));
        await waitFor(() => expect(ui.getByText('Use at least 2 characters, or leave it blank.')).toBeTruthy());
        expect(input.onBeforeAuth).not.toHaveBeenCalled();
    });

    it('is not offered to a signed-in user or while waiting for the email link', () => {
        expect(render(<SavePlanScreen {...props({ signedIn: true })} />).queryByLabelText('What should we call you?')).toBeNull();
        expect(render(<SavePlanScreen {...props({ awaitingConfirm: true })} />).queryByLabelText('What should we call you?')).toBeNull();
    });

    it('labels no button Done', () => {
        const ui = render(<SavePlanScreen {...props()} />);
        expect(ui.queryAllByText('Done')).toHaveLength(0);
        expect(ui.queryAllByLabelText('Done')).toHaveLength(0);
    });
});

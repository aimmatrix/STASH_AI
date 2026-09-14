import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { readFileSync } from 'fs';
import { join } from 'path';

const mockPending = jest.fn(async () => null as string | null);
const mockCapture = jest.fn();
jest.mock('../lib/referral', () => ({ getPendingReferralCode: (...args: unknown[]) => mockPending(), capturePendingReferralCode: (...args: unknown[]) => mockCapture(...args) }));
const mockSocial = jest.fn();
const mockResend = jest.fn();
jest.mock('../lib/supabase', () => ({ supabase: { auth: { resend: (...args: unknown[]) => mockResend(...args) } } }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ signUp: jest.fn(), signInWithApple: mockSocial, signInWithGoogle: mockSocial }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-apple-authentication', () => ({ AppleAuthenticationButton: () => null, AppleAuthenticationButtonType: { CONTINUE: 'CONTINUE' }, AppleAuthenticationButtonStyle: { WHITE: 'WHITE' } }));

import { SavePlanScreen, type SavePlanScreenProps } from '../components/onboarding/plan/screens/SavePlanScreen';
const props = (): SavePlanScreenProps => ({
    weeklyLabel: '£130', endShort: '5 October', signedIn: false, signedInEmail: null,
    awaitingConfirm: false, onAwaitingConfirmChange: jest.fn(), signupEmail: 'student@example.com',
    onSignupEmailChange: jest.fn(), saving: false, saveFailed: false, onRetrySave: jest.fn(),
    onSaveDirect: jest.fn(), onBeforeAuth: jest.fn(async () => {}), onBack: jest.fn(),
    onViewPlan: jest.fn(), onLogIn: jest.fn(),
});

beforeEach(() => { jest.clearAllMocks(); });

test('signed-in user must redeem or explicitly skip their creator offer before saving', () => {
    const input = props();
    const ui = render(<SavePlanScreen {...input} signedIn creatorOfferNeedsAction />);
    fireEvent.press(ui.getByText('Redeem or skip your creator offer'));
    expect(input.onSaveDirect).not.toHaveBeenCalled();
    ui.rerender(<SavePlanScreen {...input} signedIn creatorOfferNeedsAction={false} />);
    fireEvent.press(ui.getByText('Save my plan'));
    expect(input.onSaveDirect).toHaveBeenCalledTimes(1);
});

test('resend errors do not claim another confirmation email was sent', async () => {
    mockResend.mockResolvedValue({ error: new Error('rate limited') });
    const ui = render(<SavePlanScreen {...props()} awaitingConfirm />);
    fireEvent.press(ui.getByText('Resend email'));
    await waitFor(() => expect(ui.getByText('Could not resend the confirmation email. Please try again.')).toBeTruthy());
    expect(ui.queryByText(/Sent again/)).toBeNull();
});

test('shortfall summary shows a shortfall instead of an empty weekly amount', () => {
    const ui = render(<SavePlanScreen {...props()} shortfall weeklyLabel="£280" />);
    expect(ui.getByText('short by 5 October')).toBeTruthy();
    expect(ui.queryByText('/ week until 5 October')).toBeNull();
});

test('skipped bills remain visible on the signup summary', () => {
    const ui = render(<SavePlanScreen {...props()} beforeBills />);
    expect(ui.getByText('Before rent and bills')).toBeTruthy();
});

test('a rejected Google request is caught and retries Google', async () => {
    mockSocial.mockRejectedValueOnce(new Error('network')).mockResolvedValue({ error: null });
    const ui = render(<SavePlanScreen {...props()} />);
    fireEvent.press(ui.getByText('Continue with Google'));
    await waitFor(() => expect(ui.getByText('Try Google again')).toBeTruthy());
    fireEvent.press(ui.getByText('Try Google again'));
    await waitFor(() => expect(mockSocial).toHaveBeenCalledTimes(2));
});

test('invalid typed invite code prevents signup without losing the plan', async () => {
    const ui = render(<SavePlanScreen {...props()} />);
    fireEvent.press(ui.getByText('Have an invite code?'));
    fireEvent.changeText(ui.getByLabelText('Invite code (optional)'), 'bad!');
    fireEvent.press(ui.getByText('Continue with Google'));
    await waitFor(() => expect(ui.getByText('Check your invite code, or leave it blank to continue.')).toBeTruthy());
    expect(mockSocial).not.toHaveBeenCalled();
});

test('a save blocked by the creator gate is visible, not a dead button', () => {
    const ui = render(<SavePlanScreen {...props()} signedIn creatorOfferNeedsAction creatorOfferBlockedSave />);
    expect(ui.getByText(/Your plan isn't saved yet/)).toBeTruthy();
    // Nothing is shown until a save is actually attempted and refused.
    const quiet = render(<SavePlanScreen {...props()} signedIn creatorOfferNeedsAction />);
    expect(quiet.queryByText(/Your plan isn't saved yet/)).toBeNull();
});

test('the auto-save latch is armed only AFTER the creator gate, never before it', () => {
    // A source guard, because the ordering is the whole bug: latching first and
    // then returning at the gate disarms the auto-save effect for good, so
    // nothing saves once the offer confirms. There is no cheap way to render the
    // whole flow, and the ordering is a one-line regression away.
    const source = readFileSync(join(__dirname, '../components/onboarding/plan/PlanOnboardingFlow.tsx'), 'utf8');
    const runSave = source.slice(source.indexOf('const runSave = useCallback'));
    const gate = runSave.indexOf('setCreatorGateBlocked(true)');
    const latch = runSave.indexOf('saveAttempted.current = true');
    expect(gate).toBeGreaterThan(-1);
    expect(latch).toBeGreaterThan(-1);
    expect(latch).toBeGreaterThan(gate);
});

test('the under-13 escape blocks sign-up and can be taken back', () => {
    const input = props();
    const ui = render(<SavePlanScreen {...input} />);

    // Continuing is the affirmation, so the buttons are live from the start.
    expect(ui.getByText('Continue with Google')).toBeTruthy();
    expect(ui.getByText(/By continuing you confirm you.re 13 or over/)).toBeTruthy();

    fireEvent.press(ui.getByText("I'm under 13"));
    expect(ui.getByText('Stash is for people aged 13 and over.')).toBeTruthy();
    expect(ui.queryByText('Continue with Google')).toBeNull();

    fireEvent.press(ui.getByText("I'm 13 or over after all"));
    expect(ui.getByText('Continue with Google')).toBeTruthy();
});

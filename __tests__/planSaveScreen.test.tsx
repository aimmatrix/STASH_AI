import React from 'react';
import { StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { readFileSync } from 'fs';
import { join } from 'path';

import { SavePlanScreen, type SavePlanScreenProps } from '../components/onboarding/plan/screens/SavePlanScreen';

const mockPending = jest.fn(async () => null as string | null);
const mockCapture = jest.fn();
jest.mock('../lib/referral', () => ({ getPendingReferralCode: (...args: unknown[]) => mockPending(), capturePendingReferralCode: (...args: unknown[]) => mockCapture(...args) }));
const mockSocial = jest.fn();
const mockResend = jest.fn();
const mockMethodSelected = jest.fn();
const mockMethodResult = jest.fn();
jest.mock('../lib/analytics', () => ({
    Analytics: {
        signupMethodSelected: (...args: unknown[]) => mockMethodSelected(...args),
        signupMethodResult: (...args: unknown[]) => mockMethodResult(...args),
    },
}));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { resend: (...args: unknown[]) => mockResend(...args) } } }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ signUp: jest.fn(), signInWithApple: mockSocial, signInWithGoogle: mockSocial }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-apple-authentication', () => ({ AppleAuthenticationButton: () => null, AppleAuthenticationButtonType: { CONTINUE: 'CONTINUE' }, AppleAuthenticationButtonStyle: { WHITE: 'WHITE' } }));
const props = (): SavePlanScreenProps => ({
    dailyLabel: '£12.50', endShort: '5 October', signedIn: false, signedInEmail: null,
    awaitingConfirm: false, onAwaitingConfirmChange: jest.fn(), signupEmail: 'student@example.com',
    onSignupEmailChange: jest.fn(), saving: false, saveFailed: false, onRetrySave: jest.fn(),
    onSaveDirect: jest.fn(), onBeforeAuth: jest.fn(async () => {}), onBack: jest.fn(),
    onViewPlan: jest.fn(), onLogIn: jest.fn(),
});

beforeEach(async () => { jest.clearAllMocks(); await AsyncStorage.clear(); });

test('the redeem-or-skip button is never dead: a tap reaches the flow, whose gate refuses the save out loud', () => {
    // The gate itself lives in PlanOnboardingFlow.runSave (swipeLiveContracts
    // covers it). A disabled button here looked tappable and did nothing.
    const input = props();
    const ui = render(<SavePlanScreen {...input} signedIn creatorOfferNeedsAction />);
    fireEvent.press(ui.getByText('Redeem or skip your creator offer'));
    expect(input.onSaveDirect).toHaveBeenCalledTimes(1);
    (input.onSaveDirect as jest.Mock).mockClear();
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

test('the summary reads as a daily number until the date', () => {
    const ui = render(<SavePlanScreen {...props()} />);
    expect(ui.getByText('£12.50')).toBeTruthy();
    expect(ui.getByText('a day until 5 October')).toBeTruthy();
    expect(ui.queryByText(/\/ week/)).toBeNull();
    // Until the server confirms, the summary says the plan is not saved.
    expect(ui.getByText('Not saved yet')).toBeTruthy();
    expect(ui.getByText('Save your plan.')).toBeTruthy();
    expect(ui.queryByText(/your week/)).toBeNull();
});

test('shortfall summary shows a shortfall instead of an empty daily amount', () => {
    const ui = render(<SavePlanScreen {...props()} shortfall dailyLabel="£280" />);
    expect(ui.getByText('short by 5 October')).toBeTruthy();
    expect(ui.queryByText('a day until 5 October')).toBeNull();
});

// Phase 0.5: which sign-up method a student picks, fired before sign-in opens
// (the wall is the last step, so this is the funnel's final pre-auth event).
test('the chosen sign-up method is tracked before sign-in opens', async () => {
    const order: string[] = [];
    mockMethodSelected.mockImplementation(() => { order.push('tracked'); });
    const input = { ...props(), onBeforeAuth: jest.fn(async () => { order.push('before_auth'); }) };
    mockSocial.mockResolvedValue({ error: null });
    const ui = render(<SavePlanScreen {...input} />);
    fireEvent.press(ui.getByText('Continue with Google'));
    await waitFor(() => expect(mockSocial).toHaveBeenCalledTimes(1));
    expect(mockMethodSelected).toHaveBeenCalledWith({ method: 'google' });
    expect(order).toEqual(['tracked', 'before_auth']);
});

// 2 Nov 2026 audit: a cancelled Apple/Google sheet showed nothing and left no
// event, so a device could reach the wall 13 times with no trace of why.
test('a cancelled sign-in says so, keeps the retry, and is recorded', async () => {
    mockSocial.mockResolvedValue({ error: null, cancelled: true });
    const ui = render(<SavePlanScreen {...props()} />);
    fireEvent.press(ui.getByText('Continue with Google'));
    await waitFor(() => expect(mockMethodResult).toHaveBeenCalledWith({ method: 'google', outcome: 'cancel' }));
    expect(ui.getByText(/Sign-in didn.t complete/)).toBeTruthy();
    expect(ui.getByText('Try Google again')).toBeTruthy();
});

test('a completed sign-in is recorded as ok and shows no failure line', async () => {
    mockSocial.mockResolvedValue({ error: null });
    const ui = render(<SavePlanScreen {...props()} />);
    fireEvent.press(ui.getByText('Continue with Google'));
    await waitFor(() => expect(mockMethodResult).toHaveBeenCalledWith({ method: 'google', outcome: 'ok' }));
    expect(ui.queryByText(/Sign-in didn.t complete/)).toBeNull();
});

test('a provider error is recorded as error', async () => {
    mockSocial.mockResolvedValue({ error: { message: 'provider down' } });
    const ui = render(<SavePlanScreen {...props()} />);
    fireEvent.press(ui.getByText('Continue with Google'));
    await waitFor(() => expect(mockMethodResult).toHaveBeenCalledWith({ method: 'google', outcome: 'error' }));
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

test('a code too short to be either kind stops signup without losing the plan', async () => {
    const ui = render(<SavePlanScreen {...props()} code="AB" />);
    fireEvent.press(ui.getByText('Continue with Google'));
    await waitFor(() => expect(ui.getByText(/Codes are at least 4 characters/)).toBeTruthy());
    expect(mockSocial).not.toHaveBeenCalled();
});

test('the code field is one collapsed row until it is opened', () => {
    const ui = render(<SavePlanScreen {...props()} />);
    // Both asks used to be on screen at once; now neither is until asked for.
    expect(ui.queryByLabelText('Friend or creator code')).toBeNull();
    expect(ui.queryByText('Have an invite code?')).toBeNull();

    fireEvent.press(ui.getByLabelText('Have a code?'));
    expect(ui.getByLabelText('Friend or creator code')).toBeTruthy();
    expect(ui.getByText('From a friend, a creator, or your stashai.co.uk money check.')).toBeTruthy();

    // Closing it keeps what was typed on the row instead of hiding it.
    fireEvent.press(ui.getByLabelText('Hide code'));
    expect(ui.queryByLabelText('Friend or creator code')).toBeNull();
    const typed = render(<SavePlanScreen {...props()} code="CREATOR01" />);
    expect(typed.getByText('CREATOR01')).toBeTruthy();
});

// The 2026-09-24 alignment fix: the code, email and password fields are the
// same box on the same grid, with no label above them at a third offset.
test('the code, email and password fields share one box and carry no label above them', () => {
    const ui = render(<SavePlanScreen {...props()} />);
    fireEvent.press(ui.getByText('Continue with email'));
    fireEvent.press(ui.getByLabelText('Have a code?'));

    type Node = { props: { style?: StyleProp<ViewStyle> }; parent: Node | null };
    // Walk up from the input to the bordered box that holds it.
    const box = (label: string) => {
        let node: Node | null = ui.getByLabelText(label) as unknown as Node;
        while (node && !(StyleSheet.flatten(node.props.style)?.borderWidth)) node = node.parent;
        const style = StyleSheet.flatten(node?.props.style) ?? {};
        return { height: style.height, paddingHorizontal: style.paddingHorizontal, gap: style.gap, borderRadius: style.borderRadius };
    };
    const code = box('Friend or creator code');
    expect(code.height).toBe(52);
    expect(box('Email')).toEqual(code);
    expect(box('Password')).toEqual(code);

    for (const label of ['Your code', 'Password', 'Email']) {
        expect(ui.queryByText(label)).toBeNull();
    }
    // One way back, and the account button is the footer's only primary action.
    expect(ui.getByText('Use Apple or Google instead')).toBeTruthy();
    expect(ui.getByText('Create account')).toBeTruthy();
    expect(ui.queryByText('Continue with Google')).toBeNull();
});

test('an invite-shaped code is kept as a referral and released by the creator gate', async () => {
    mockSocial.mockResolvedValue({ error: null });
    // getPendingReferralCode is read AFTER capture (a typed code always wins
    // over an earlier deep link, so nothing is checked beforehand).
    mockPending.mockResolvedValue('BRIGHT42');
    const onChangeCode = jest.fn();
    const ui = render(<SavePlanScreen {...props()} code="BRIGHT42" onChangeCode={onChangeCode} />);

    fireEvent.press(ui.getByText('Continue with Google'));
    await waitFor(() => expect(mockCapture).toHaveBeenCalledWith('BRIGHT42', 'typed'));
    // Cleared, so a student who typed a friend's code never meets a creator gate.
    await waitFor(() => expect(onChangeCode).toHaveBeenCalledWith(''));
});

test('a creator-shaped code is left for the creator card to verify', async () => {
    mockSocial.mockResolvedValue({ error: null });
    // The referral store refuses it (wrong alphabet), so nothing comes back.
    mockPending.mockResolvedValue(null);
    const onChangeCode = jest.fn();
    const ui = render(<SavePlanScreen {...props()} code="CREATOR01" onChangeCode={onChangeCode} />);

    fireEvent.press(ui.getByText('Continue with Google'));
    await waitFor(() => expect(mockSocial).toHaveBeenCalled());
    expect(onChangeCode).not.toHaveBeenCalledWith('');
});

// The website money check (lib/webAudit.ts): its 10-character code sits in the
// very alphabet the referral pattern accepts (6-16), so it is sorted FIRST.
describe('a website money-check code typed into "Have a code?"', () => {
    test.each([
        ['ABCDE23456'],
        ['abcde-23456'],
    ])('%s becomes the pending audit, clears the field, and never reaches the referral or creator paths', async (typed) => {
        mockSocial.mockResolvedValue({ error: null });
        const onChangeCode = jest.fn();
        const input = props();
        const ui = render(<SavePlanScreen {...input} code={typed} onChangeCode={onChangeCode} />);

        fireEvent.press(ui.getByText('Continue with Google'));
        await waitFor(() => expect(mockSocial).toHaveBeenCalledTimes(1));

        expect(await AsyncStorage.getItem('pending:web_audit_code')).toBe('ABCDE23456');
        expect(onChangeCode).toHaveBeenCalledWith('');
        expect(mockCapture).not.toHaveBeenCalled();
        expect(mockPending).not.toHaveBeenCalled();
        // Sign-up carried on, and the audit is held for the account it creates.
        expect(input.onBeforeAuth).toHaveBeenCalledTimes(1);
    });

    test('is checked before the referral path can swallow it (same alphabet, 6-16 characters)', async () => {
        // The referral store would accept this shape; the audit check must win.
        mockPending.mockResolvedValue('ABCDE23456');
        mockSocial.mockResolvedValue({ error: null });
        const ui = render(<SavePlanScreen {...props()} code="ABCDE23456" onChangeCode={jest.fn()} />);
        fireEvent.press(ui.getByText('Continue with Google'));
        await waitFor(() => expect(mockSocial).toHaveBeenCalled());
        expect(mockCapture).not.toHaveBeenCalledWith('ABCDE23456', 'typed');
    });

    test('an 8-character invite and a creator code are still routed as before', async () => {
        mockSocial.mockResolvedValue({ error: null });
        mockPending.mockResolvedValue('BRIGHT42');
        const ui = render(<SavePlanScreen {...props()} code="BRIGHT42" onChangeCode={jest.fn()} />);
        fireEvent.press(ui.getByText('Continue with Google'));
        await waitFor(() => expect(mockCapture).toHaveBeenCalledWith('BRIGHT42', 'typed'));
        expect(await AsyncStorage.getItem('pending:web_audit_code')).toBeNull();

        mockCapture.mockClear();
        const creator = render(<SavePlanScreen {...props()} code="STAYWITHSTASH" onChangeCode={jest.fn()} />);
        fireEvent.press(creator.getByText('Continue with Google'));
        await waitFor(() => expect(mockCapture).toHaveBeenCalledWith('STAYWITHSTASH', 'typed'));
        expect(await AsyncStorage.getItem('pending:web_audit_code')).toBeNull();
    });
});

test('the signed-in creator card is not rendered before there is an account', () => {
    const card = <Text testID="creator-card">creator</Text>;
    const out = render(<SavePlanScreen {...props()} creatorOffer={card} />);
    expect(out.queryByTestId('creator-card')).toBeNull();

    const inAccount = render(<SavePlanScreen {...props()} signedIn creatorOffer={card} />);
    expect(inAccount.getByTestId('creator-card')).toBeTruthy();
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

test('choosing Under 13 after a failed sign-in leaves no dead retry behind', async () => {
    mockSocial.mockResolvedValue({ error: { message: 'provider down' } });
    const ui = render(<SavePlanScreen {...props()} />);
    fireEvent.press(ui.getByText('Continue with Google'));
    await waitFor(() => expect(ui.getByText('Try Google again')).toBeTruthy());

    fireEvent.press(ui.getByText('Under 13?'));
    expect(ui.getByText('Stash is for people aged 13 and over.')).toBeTruthy();
    expect(ui.queryByText('Try Google again')).toBeNull();
    expect(ui.queryByText(/Sign-in didn.t complete/)).toBeNull();
});

test('the under-13 escape blocks sign-up and can be taken back', () => {
    const input = props();
    const ui = render(<SavePlanScreen {...input} />);

    // Continuing is the affirmation, so the buttons are live from the start.
    expect(ui.getByText('Continue with Google')).toBeTruthy();
    expect(ui.getByText(/By continuing you confirm you.re 13 or over/)).toBeTruthy();

    fireEvent.press(ui.getByText('Under 13?'));
    expect(ui.getByText('Stash is for people aged 13 and over.')).toBeTruthy();
    expect(ui.queryByText('Continue with Google')).toBeNull();

    fireEvent.press(ui.getByText("I'm 13 or over after all"));
    expect(ui.getByText('Continue with Google')).toBeTruthy();
});

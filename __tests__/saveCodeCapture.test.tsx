/**
 * Sign-up on the save screen sorts the "Have a code?" field (a website money-check
 * code or a referral code is claimed and the field is cleared) and then calls
 * onBeforeAuth, which persists the draft before sign-in opens. It used to persist
 * the draft its closure held, which still carried the code (React had not
 * re-rendered with the cleared field yet), so a flow remounted by the sign-in
 * resumed with the already-captured code in place and read it as a creator offer
 * that blocks the automatic save.
 *
 * Pinned here: the capture outcome is HANDED to onBeforeAuth, and the one awaited
 * write it makes already holds the cleared code (checked the instant sign-in begins,
 * before any later state-driven write can have run). A remount straight after
 * resumes with the code gone and the plan saves by itself. A creator code is kept
 * and still gates the save, exactly as before.
 */

import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: jest.requireActual('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-apple-authentication', () => ({ AppleAuthenticationButton: () => null, AppleAuthenticationButtonType: { CONTINUE: 'CONTINUE' }, AppleAuthenticationButtonStyle: { WHITE: 'WHITE' } }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({ EncodingType: { Base64: 'base64' }, readAsStringAsync: jest.fn() }));
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(() => Promise.resolve()), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('react-native-gesture-handler', () => {
    const builder: object = new Proxy({}, { get: () => () => builder });
    return { Gesture: { Pan: () => builder }, GestureDetector: ({ children }: { children: React.ReactNode }) => children };
});
jest.mock('../components/onboarding/plan/ui/useReducedMotion', () => ({ __esModule: true, useReducedMotion: () => true, default: () => true }));
jest.mock('../lib/featureFlags', () => ({ isSwipeOnboardingEnabled: () => true }));
jest.mock('../lib/supabase', () => ({
    supabase: {
        rpc: jest.fn(),
        from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { currency_code: null } }) }) }) }),
        auth: { getSession: jest.fn(), signOut: jest.fn(async () => ({ error: null })), signInAnonymously: jest.fn(), resend: jest.fn(async () => ({ error: null })) },
    },
}));
jest.mock('../lib/analytics', () => ({
    Analytics: new Proxy({}, { get: (_t, key: string) => (mockAnalytics[key] ??= jest.fn()) }),
    markActivatedOnce: jest.fn(async () => undefined),
    track: jest.fn(),
}));
const mockAnalytics: Record<string, jest.Mock> = {};
let mockSession: unknown = null;
const mockSignIn = jest.fn(async (): Promise<{ error: null }> => ({ error: null }));
const mockSignUp = jest.fn(async (..._args: unknown[]): Promise<{ error: null }> => ({ error: null }));
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({
        session: mockSession,
        signUp: (...args: unknown[]) => mockSignUp(...args),
        signInWithApple: () => mockSignIn(),
        signInWithGoogle: () => mockSignIn(),
    }),
}));
jest.mock('../context/ProStatusContext', () => ({ openGlobalPaywall: jest.fn() }));
jest.mock('../components/CreatorPromoCard', () => ({ CreatorPromoCard: () => null }));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn(async () => undefined) }));
const mockSavePlan = jest.fn(async (..._args: unknown[]) => true);
jest.mock('../lib/plan/planPersist', () => ({ savePlan: (...args: unknown[]) => mockSavePlan(...args) }));
const mockCapture = jest.fn(async (..._args: unknown[]) => undefined);
const mockPendingReferral = jest.fn(async () => null as string | null);
jest.mock('../lib/referral', () => ({
    getPendingReferralCode: () => mockPendingReferral(),
    capturePendingReferralCode: (...args: unknown[]) => mockCapture(...args),
}));
jest.mock('../lib/plan/spendScan', () => ({ pickSpendScreenshots: jest.fn(), prepareSpendScan: jest.fn(), scanSpendScreenshots: jest.fn() }));
jest.mock('../lib/scanTransactions', () => ({ deletePickerCacheCopies: jest.fn() }));
jest.mock('../lib/regionDetector', () => ({ detectDefaultCurrency: () => ({ code: 'GBP', symbol: '£' }) }));
jest.mock('../lib/webAudit', () => ({
    ...jest.requireActual('../lib/webAudit'),
    loadWebAuditForPrefill: jest.fn(async () => null),
}));

import { PlanOnboardingFlow, __resetPlanScreenTracking } from '../components/onboarding/plan/PlanOnboardingFlow';
import { SavePlanScreen, type SavePlanScreenProps } from '../components/onboarding/plan/screens/SavePlanScreen';
import type { PlanDraft } from '../components/onboarding/plan/types';
import { emptyDraft, readPlanDraft, writePlanDraft } from '../lib/plan/planDraft';
import { addDaysIso, todayIso } from '../lib/plan/planMath';
import { HABIT_CARDS } from '../lib/plan/swipeV3';

const TODAY = todayIso();
const NO_HABITS = Object.fromEntries(HABIT_CARDS.map((card) => [card.id, { yes: false }]));

/** A six-habit draft on the save screen with `code` sitting in the code field. */
async function seed(code: string) {
    await writePlanDraft({
        ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: TODAY }),
        variant: 'swipe', swipeVersion: 3, currencyConfirmed: true, swipeStartDate: TODAY,
        screen: 'save', balanceText: '2000', endDate: addDaysIso(TODAY, 28), dateMode: 'date', paymentsMode: 'added',
        swipeAnswers: NO_HABITS, creatorCode: code,
    } as PlanDraft);
}

beforeEach(async () => {
    jest.clearAllMocks();
    __resetPlanScreenTracking();
    await AsyncStorage.clear();
    mockSession = null;
    mockPendingReferral.mockResolvedValue(null);
    mockSignIn.mockImplementation(async () => ({ error: null }));
    mockSignUp.mockImplementation(async () => ({ error: null }));
});

/**
 * Press sign-in and read what is on disk the instant it begins: nothing after that
 * (a later state-driven write, the screen re-rendering) can have run yet. Returns
 * the draft as stored at that moment.
 */
async function storedWhenSignInBegins(press: (ui: ReturnType<typeof render>) => void, via: 'social' | 'email' = 'social') {
    let atSignIn: PlanDraft | null | undefined;
    const capture = async () => { atSignIn = await readPlanDraft(); return { error: null as null }; };
    if (via === 'social') mockSignIn.mockImplementation(capture); else mockSignUp.mockImplementation(capture);
    const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
    await waitFor(() => expect(ui.getByLabelText('Have a code?')).toBeTruthy());
    press(ui);
    await waitFor(() => expect(atSignIn).not.toBeUndefined());
    return { ui, atSignIn: atSignIn! };
}
const googleSignIn = (ui: ReturnType<typeof render>) => fireEvent.press(ui.getByText('Continue with Google'));
const emailSignUp = (ui: ReturnType<typeof render>) => {
    fireEvent.press(ui.getByText('Continue with email'));
    fireEvent.changeText(ui.getByLabelText('Email'), 'student@example.com');
    fireEvent.changeText(ui.getByLabelText('Password'), 'Str0ng-Passw0rd!');
    fireEvent.press(ui.getByText('Create account'));
};

/** The flow killed or remounted by sign-in, then resumed signed in (the session has landed). */
async function resumeSignedIn(first: ReturnType<typeof render>) {
    first.unmount();
    __resetPlanScreenTracking();
    mockSession = { user: { id: 'u1', is_anonymous: false, email: 'student@example.com' } };
    const onComplete = jest.fn();
    const ui = render(<PlanOnboardingFlow onComplete={onComplete} />);
    return { ui, onComplete };
}

describe('a website or referral code captured at sign-up is gone from the draft that sign-in persists', () => {
    it.each([
        ['website money-check code (10 characters)', 'ABCDE23456', null],
        ['referral code (8 characters)', 'BRIGHT42', 'BRIGHT42'],
    ])('%s, signing in with Google', async (_name, code, pendingReferral) => {
        mockPendingReferral.mockResolvedValue(pendingReferral);
        await seed(code);
        const { ui, atSignIn } = await storedWhenSignInBegins(googleSignIn);
        expect(atSignIn).toMatchObject({ creatorCode: '', screen: 'save', autoSaveOnSignIn: true, variant: 'swipe', swipeVersion: 3 });
        if (pendingReferral) expect(mockCapture).toHaveBeenCalledWith(code, 'typed');
        else expect(await AsyncStorage.getItem('pending:web_audit_code')).toBe(code);

        // The sign-in remounts the flow before anything else is written: it resumes with the
        // code gone, and the session landing saves the plan by itself.
        const { ui: resumed, onComplete } = await resumeSignedIn(ui);
        await waitFor(() => expect(onComplete).toHaveBeenCalledWith(true));
        expect(mockSavePlan).toHaveBeenCalledTimes(1);
        expect((mockSavePlan.mock.calls[0][1] as PlanDraft).creatorCode ?? '').toBe('');
        expect(resumed.queryByText(/Your plan isn't saved yet/)).toBeNull();
        expect(resumed.queryByText('Redeem or skip your creator offer')).toBeNull();
    });

    it('a website code with email sign-up', async () => {
        await seed('ABCDE23456');
        const { ui, atSignIn } = await storedWhenSignInBegins(emailSignUp, 'email');
        expect(atSignIn).toMatchObject({ creatorCode: '', screen: 'save', autoSaveOnSignIn: true });
        expect(await AsyncStorage.getItem('pending:web_audit_code')).toBe('ABCDE23456');
        const { onComplete } = await resumeSignedIn(ui);
        await waitFor(() => expect(onComplete).toHaveBeenCalledWith(true));
    });
});

describe('a creator code is kept and still gates the save', () => {
    it('is persisted as typed when sign-in begins, and a resumed flow refuses to save until it is redeemed or skipped', async () => {
        await seed('STAYWITHSTASH');
        const { ui, atSignIn } = await storedWhenSignInBegins(googleSignIn);
        expect(atSignIn).toMatchObject({ creatorCode: 'STAYWITHSTASH', screen: 'save', autoSaveOnSignIn: true });
        expect(mockCapture).toHaveBeenCalledWith('STAYWITHSTASH', 'typed');

        const { ui: resumed, onComplete } = await resumeSignedIn(ui);
        await waitFor(() => expect(resumed.getByText(/Your plan isn't saved yet/)).toBeTruthy());
        expect(mockSavePlan).not.toHaveBeenCalled();
        expect(onComplete).not.toHaveBeenCalled();
    });

    it('a signed-out draft with no code at all persists none and resumes straight into the save', async () => {
        await seed('');
        const { ui, atSignIn } = await storedWhenSignInBegins(googleSignIn);
        expect(atSignIn).toMatchObject({ creatorCode: '', autoSaveOnSignIn: true });
        expect(mockCapture).not.toHaveBeenCalled();
        const { onComplete } = await resumeSignedIn(ui);
        await waitFor(() => expect(onComplete).toHaveBeenCalledWith(true));
    });

    it('a code too short to be either kind stops sign-up before anything is persisted', async () => {
        await seed('AB');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByLabelText('Have a code?')).toBeTruthy());
        googleSignIn(ui);
        await waitFor(() => expect(ui.getByText(/Codes are at least 4 characters/)).toBeTruthy());
        expect(mockSignIn).not.toHaveBeenCalled();
        expect((await readPlanDraft())?.autoSaveOnSignIn).toBe(false);
    });
});

describe('SavePlanScreen hands the capture outcome to onBeforeAuth', () => {
    const props = (over: Partial<SavePlanScreenProps> = {}): SavePlanScreenProps => ({
        dailyLabel: '£12.50', endShort: '5 October', signedIn: false, signedInEmail: null,
        awaitingConfirm: false, onAwaitingConfirmChange: jest.fn(), signupEmail: '',
        onSignupEmailChange: jest.fn(), saving: false, saveFailed: false, onRetrySave: jest.fn(),
        onSaveDirect: jest.fn(), onBeforeAuth: jest.fn(async () => {}), onBack: jest.fn(),
        onViewPlan: jest.fn(), onLogIn: jest.fn(), onChangeCode: jest.fn(), ...over,
    });

    it.each([
        ['ABCDE23456', null, ''],
        ['abcde-23456', null, ''],
        ['BRIGHT42', 'BRIGHT42', ''],
        ['STAYWITHSTASH', null, 'STAYWITHSTASH'],
        ['', null, ''],
    ])('code %p (referral store holds %p) leaves the field as %p', async (code, pending, expected) => {
        mockPendingReferral.mockResolvedValue(pending);
        const input = props({ code });
        const ui = render(<SavePlanScreen {...input} />);
        fireEvent.press(ui.getByText('Continue with Google'));
        await waitFor(() => expect(input.onBeforeAuth).toHaveBeenCalledTimes(1));
        expect(input.onBeforeAuth).toHaveBeenCalledWith({ creatorCode: expected });
        // Sign-in only starts after the outcome has been handed over.
        await waitFor(() => expect(mockSignIn).toHaveBeenCalledTimes(1));
        await act(async () => { await Promise.resolve(); });
    });

    it('does not call onBeforeAuth for a refused code', async () => {
        const input = props({ code: 'AB' });
        const ui = render(<SavePlanScreen {...input} />);
        fireEvent.press(ui.getByText('Continue with Google'));
        await waitFor(() => expect(ui.getByText(/Codes are at least 4 characters/)).toBeTruthy());
        expect(input.onBeforeAuth).not.toHaveBeenCalled();
    });
});

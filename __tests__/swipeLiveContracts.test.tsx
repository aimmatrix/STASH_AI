/**
 * The default (swipe, six-habit) onboarding must keep the three contracts the
 * live Questions flow shipped with in 2.3.1 and the first two OTAs. The swipe
 * variant was written before they existed, so each is pinned here against the
 * swipe screens (the swipe flow shares the save screen, the offer step and the
 * route with Questions; it does not share the payments step):
 *
 *  (a) website money check: a pending audit is read before sign-up and offered
 *      as the ordinary statement review (on the plan screen, where the swipe
 *      flow has room for it); a 10-character audit code typed under "Have a
 *      code?" is routed before referral and creator codes.
 *  (b) referral and creator codes: typed under "Have a code?", held for the new
 *      account, a creator code gates the save, and completion goes through the
 *      one route that redeems the pending referral.
 *  (c) honest pricing: no swipe screen promises a trial, a price or Pro; the
 *      save screen says "Create an account to keep your plan."; the offer step
 *      (store-gated) follows for every variant.
 */

import React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

const mockRouterPush = jest.fn();
const mockRouterReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockRouterPush, replace: mockRouterReplace }) }));
// The Welcome (imported by the flow) paints a gradient; expo-linear-gradient cannot load in this harness.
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
// lib/featureFlags pulls expo-constants, which this harness cannot load. The flag only decides a
// FRESH draft's variant; its default is pinned in swipeOnboardingFlag.test.ts.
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
const mockSocial = jest.fn(async () => ({ error: null }));
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ session: mockSession, signUp: jest.fn(), signInWithApple: mockSocial, signInWithGoogle: mockSocial }),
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

const mockAudit = jest.fn();
jest.mock('../lib/webAudit', () => ({
    ...jest.requireActual('../lib/webAudit'),
    loadWebAuditForPrefill: (deps: unknown) => mockAudit(deps),
}));

import { PlanOnboardingFlow, __resetPlanScreenTracking } from '../components/onboarding/plan/PlanOnboardingFlow';
import type { PlanDraft, PlanScreen } from '../components/onboarding/plan/types';
import { formatMoney } from '../components/onboarding/plan/ui/format';
import { emptyDraft, readPlanDraft, writePlanDraft } from '../lib/plan/planDraft';
import { addDaysIso, computePlan, todayIso } from '../lib/plan/planMath';
import { HABIT_CARDS } from '../lib/plan/swipeV3';

const TODAY = todayIso();
const END = addDaysIso(TODAY, 28);
const soon = new Date();
soon.setDate(soon.getDate() + 7);
const DUE_DAY = soon.getDate();

/** An analyze-bank-statement analysis with a rent row and a subscription, both due inside the period. */
const auditFor = (currency: string | null = 'GBP', extra: object[] = []) => ({
    code: 'ABCDE23456',
    expiresAt: null,
    payload: {
        v: 1 as const,
        currency_code: currency,
        closing_balance: { amount: 412.5, date: TODAY },
        analysis: {
            subscriptions: [
                { name: 'Unite Students', amount: 650, frequency: 'monthly', next_due_date: null, last_transaction_date: null, billing_day: DUE_DAY },
                { name: 'Netflix', amount: 10.99, frequency: 'monthly', next_due_date: null, last_transaction_date: null, billing_day: DUE_DAY },
                ...extra,
            ],
        },
    },
});

const NO_HABITS = Object.fromEntries(HABIT_CARDS.map((card) => [card.id, { yes: false }]));

/** A six-habit (default flow) draft, as the flow stores it. */
async function seed(screen: PlanScreen, over: Partial<PlanDraft> = {}) {
    await writePlanDraft({
        ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: TODAY }),
        variant: 'swipe', swipeVersion: 3, currencyConfirmed: true, swipeStartDate: TODAY,
        screen, balanceText: '2000', endDate: END, dateMode: 'date', paymentsMode: 'added',
        swipeAnswers: NO_HABITS,
        ...over,
    });
}

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });

beforeEach(async () => {
    jest.clearAllMocks();
    __resetPlanScreenTracking();
    await AsyncStorage.clear();
    mockSession = null;
    mockAudit.mockResolvedValue(null);
    mockPendingReferral.mockResolvedValue(null);
});

/* ---------------------------------------------------------------------- (a) */

describe('(a) the website money check in the swipe flow', () => {
    it('the default flow reads the pending audit on the anonymous scan session, from its first screen', async () => {
        render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(mockAudit).toHaveBeenCalledTimes(1));
        expect(typeof (mockAudit.mock.calls[0][0] as { ensureSession: unknown }).ensureSession).toBe('function');
        // A fresh draft is the swipe variant: its own intro, not the Questions welcome.
        await waitFor(async () => expect((await readPlanDraft())?.swipeVersion).toBe(3));
    });

    it('does not ask on the save screen (the account is being made there)', async () => {
        await seed('save');
        render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await flush();
        expect(mockAudit).not.toHaveBeenCalled();
    });

    it('offers the audit on the plan screen as one row: nothing opens or is added by itself', async () => {
        mockAudit.mockResolvedValue(auditFor());
        await seed('reveal');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('We found 2 regular payments')).toBeTruthy());
        expect(ui.getByText('From your money check on stashai.co.uk')).toBeTruthy();
        expect(ui.getByText('Review')).toBeTruthy();
        // The review sheet is closed and the plan is untouched.
        expect(ui.queryByText('Add 2 payments')).toBeNull();
        expect(ui.queryByText('Use the closing balance as money today')).toBeNull();
        await flush();
        expect((await readPlanDraft())?.payments ?? []).toEqual([]);
        expect(mockAnalytics.webAudit).toHaveBeenCalledWith({ stage: 'prefill_offered' });
        // The one primary action is still the plan's own.
        expect(ui.getByText('Save my plan')).toBeTruthy();
    });

    it('Review opens the ordinary statement review; Add records the payments as from the statement and lowers the daily number', async () => {
        mockAudit.mockResolvedValue(auditFor());
        await seed('reveal');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Review')).toBeTruthy());
        const daily = (payments: PlanDraft['payments']) => computePlan({
            today: TODAY, balance: 2000, endDate: END, dateMode: 'date', payments, paymentsMode: 'added',
        }).daily as number;
        expect(ui.getByText(formatMoney(daily([]), '£'))).toBeTruthy();

        fireEvent.press(ui.getByText('Review'));
        await waitFor(() => expect(ui.getByText('Add 2 payments')).toBeTruthy());
        expect(ui.getByText('Unite Students')).toBeTruthy();
        // Offered, not applied: the closing balance is a switch the student flips.
        expect(ui.getByText('Use the closing balance as money today')).toBeTruthy();

        fireEvent.press(ui.getByText('Add 2 payments'));
        await waitFor(async () => expect((await readPlanDraft())?.payments.length).toBe(2), { timeout: 2000 });
        const draft = await readPlanDraft();
        expect(draft?.paymentsMode).toBe('added');
        expect(draft?.payments.every((p) => p.source === 'statement')).toBe(true);
        expect(draft?.statement).toEqual({ fileName: 'stashai.co.uk', fileCount: 1, addedCount: 2 });
        expect(draft?.balanceText).toBe('2000');
        expect(mockAnalytics.webAudit).toHaveBeenCalledWith({ stage: 'prefill_added' });
        // The number on the plan screen is the one the payments produce.
        const after = daily(draft!.payments);
        expect(after).toBeLessThan(daily([]));
        expect(ui.getByText(formatMoney(after, '£'))).toBeTruthy();
        expect(ui.getByText('2 regular payments added · stashai.co.uk')).toBeTruthy();
    });

    it('a statement rent row replaces that month\'s rent estimate instead of adding to it', async () => {
        mockAudit.mockResolvedValue(auditFor());
        await seed('reveal', { swipeAnswers: { ...NO_HABITS, rent: { yes: true } } });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Rent')).toBeTruthy());
        // Before: the estimate stands in for rent.
        expect((await readPlanDraft())?.payments.map((p) => p.id)).toEqual(['swipe-rent-0']);

        fireEvent.press(ui.getByText('Review'));
        await waitFor(() => expect(ui.getByText('Add 2 payments')).toBeTruthy());
        fireEvent.press(ui.getByText('Add 2 payments'));
        await waitFor(async () => expect((await readPlanDraft())?.statement?.addedCount).toBe(2), { timeout: 2000 });
        const draft = (await readPlanDraft())!;
        const rentRows = draft.payments.filter((p) => p.kind === 'rent');
        // The statement's own 650 stands; the 529 estimate for the same month is gone, not stacked.
        expect(rentRows.map((p) => [p.source, p.amount])).toEqual([['statement', 650]]);
        expect(draft.payments.some((p) => p.id.startsWith('swipe-rent'))).toBe(false);
        const due = draft.payments.reduce((sum, p) => sum + p.amount, 0);
        expect(due).toBeCloseTo(650 + 10.99, 2);
    });

    it('is never offered on the earlier screens, under another currency, or for an audit with nothing regular', async () => {
        mockAudit.mockResolvedValue(auditFor());
        for (const screen of ['swipe', 'currency', 'money', 'date'] as const) {
            await seed(screen);
            const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
            await waitFor(() => expect(mockAudit).toHaveBeenCalled());
            await flush();
            expect(ui.queryByText(/We found \d+ regular payments/)).toBeNull();
            ui.unmount();
            __resetPlanScreenTracking();
        }

        for (const [currency, symbol, audit] of [
            ['EUR', '€', auditFor('GBP')],
            ['EUR', '€', auditFor(null)],
            ['GBP', '£', auditFor('USD')],
        ] as const) {
            mockAudit.mockResolvedValue(audit);
            await seed('reveal', { currencyCode: currency, currencySymbol: symbol,
                swipeAnswers: Object.fromEntries(HABIT_CARDS.map((card) => [card.id, { yes: false }])) });
            const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
            await waitFor(() => expect(ui.getByText('Here’s your plan.')).toBeTruthy());
            await flush();
            expect(ui.queryByText(/We found \d+ regular payments/)).toBeNull();
            ui.unmount();
            __resetPlanScreenTracking();
        }

        mockAudit.mockResolvedValue({ ...auditFor(), payload: { ...auditFor().payload, analysis: { subscriptions: [] } } });
        await seed('reveal');
        const empty = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(empty.getByText('Here’s your plan.')).toBeTruthy());
        await flush();
        expect(empty.queryByText(/We found \d+ regular payments/)).toBeNull();
        expect(empty.queryByText('Review')).toBeNull();
    });

    it('closing the review adds nothing and the pending code survives for the bound claim after sign-up', async () => {
        await AsyncStorage.setItem('pending:web_audit_code', 'ABCDE23456');
        mockAudit.mockResolvedValue(auditFor());
        await seed('reveal');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Review')).toBeTruthy());
        fireEvent.press(ui.getByText('Review'));
        await waitFor(() => expect(ui.getByText('Add 2 payments')).toBeTruthy());
        fireEvent.press(ui.getByText('Cancel'));
        await waitFor(() => expect(ui.queryByText('Add 2 payments')).toBeNull());
        expect((await readPlanDraft())?.payments ?? []).toEqual([]);
        // Opening, closing and adding never spend the code: Money Scan needs it after sign-up.
        expect(await AsyncStorage.getItem('pending:web_audit_code')).toBe('ABCDE23456');
        // The row stays (it is a button, not a one-time sheet).
        expect(ui.getByText('We found 2 regular payments')).toBeTruthy();
    });

    it('a 10-character code typed under "Have a code?" on the swipe save screen is the pending audit, ahead of referral and creator paths', async () => {
        await seed('save');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByLabelText('Have a code?')).toBeTruthy());
        fireEvent.press(ui.getByLabelText('Have a code?'));
        fireEvent.changeText(ui.getByLabelText('Friend or creator code'), 'abcde-23456');
        fireEvent.press(ui.getByText('Continue with Google'));
        await waitFor(() => expect(mockSocial).toHaveBeenCalledTimes(1));
        expect(await AsyncStorage.getItem('pending:web_audit_code')).toBe('ABCDE23456');
        expect(mockCapture).not.toHaveBeenCalled();
        expect(mockAnalytics.webAudit).toHaveBeenCalledWith({ stage: 'captured', via: 'typed' });
        // The field is cleared, so no creator gate is raised for it.
        await waitFor(async () => expect((await readPlanDraft())?.creatorCode ?? '').toBe(''));
    });
});

/* ---------------------------------------------------------------------- (b) */

describe('(b) referral and creator codes in the swipe flow', () => {
    it('an invite-shaped code typed on the swipe save screen is captured as a typed referral and cleared from the creator field', async () => {
        mockPendingReferral.mockResolvedValue('BRIGHT42');
        await seed('save');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByLabelText('Have a code?')).toBeTruthy());
        fireEvent.press(ui.getByLabelText('Have a code?'));
        fireEvent.changeText(ui.getByLabelText('Friend or creator code'), 'bright42');
        fireEvent.press(ui.getByText('Continue with Google'));
        await waitFor(() => expect(mockCapture).toHaveBeenCalledWith('BRIGHT42', 'typed'));
        expect(await AsyncStorage.getItem('pending:web_audit_code')).toBeNull();
        await waitFor(async () => expect((await readPlanDraft())?.creatorCode ?? '').toBe(''));
        expect(mockSocial).toHaveBeenCalledTimes(1);
    });

    it('a creator-shaped code stays on the draft for the creator card and gates the save until it is redeemed or skipped', async () => {
        mockSession = { user: { id: 'u1', is_anonymous: false, email: 'a@example.com' } };
        // Just signed up: the session landing auto-saves, and the creator gate refuses it out loud.
        await seed('save', { creatorCode: 'STAYWITHSTASH', autoSaveOnSignIn: true });
        const onComplete = jest.fn();
        const ui = render(<PlanOnboardingFlow onComplete={onComplete} />);
        await waitFor(() => expect(ui.getByText(/Your plan isn't saved yet/)).toBeTruthy());
        // The only button is the gate's own: redeem or skip, never a quiet "Save".
        expect(ui.getByText('Redeem or skip your creator offer')).toBeTruthy();
        // Tapping it is answered, never ignored — and still does not save.
        fireEvent.press(ui.getByText('Redeem or skip your creator offer'));
        expect(ui.getByText(/Your plan isn't saved yet/)).toBeTruthy();
        expect(mockSavePlan).not.toHaveBeenCalled();
        expect(onComplete).not.toHaveBeenCalled();
        // Nothing swallowed the code on its way.
        expect((await readPlanDraft())?.creatorCode).toBe('STAYWITHSTASH');
    });

    it('Log in on the save screen drops the live session first, so the guard cannot bounce it back here', async () => {
        const { supabase } = jest.requireMock('../lib/supabase');
        mockSession = { user: { id: 'u1', is_anonymous: false, email: 'a@example.com' } };
        await seed('save', {});
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByRole('link')).toBeTruthy());
        supabase.auth.signOut.mockClear();
        fireEvent.press(ui.getByRole('link'));
        await waitFor(() => expect(mockRouterReplace).toHaveBeenCalledWith('/(auth)/login'));
        expect(supabase.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
        expect(mockRouterPush).not.toHaveBeenCalledWith('/(auth)/login');
    });

    it('a signed-in account with no creator offer saves the swipe plan and completes through the shared route', async () => {
        mockSession = { user: { id: 'u1', is_anonymous: false, email: 'a@example.com' } };
        await seed('save', { swipeAnswers: { ...NO_HABITS, rent: { yes: true } } });
        const onComplete = jest.fn();
        const ui = render(<PlanOnboardingFlow onComplete={onComplete} />);
        await waitFor(() => expect(ui.getByText('Save my plan')).toBeTruthy());
        fireEvent.press(ui.getByText('Save my plan'));
        await waitFor(() => expect(onComplete).toHaveBeenCalledWith(true));
        expect(mockSavePlan).toHaveBeenCalledTimes(1);
        const [userId, saved] = mockSavePlan.mock.calls[0] as [string, PlanDraft];
        expect(userId).toBe('u1');
        expect(saved).toMatchObject({ variant: 'swipe', swipeVersion: 3 });
        expect(mockAnalytics.onboardingCompleted).toHaveBeenCalledTimes(1);
    });

    it('both variants finish through the one route, which redeems the pending referral and then offers the store-gated Pro step', () => {
        const route = readFileSync(join(__dirname, '../app/(auth)/onboarding.tsx'), 'utf8');
        // One completion path: no variant is named, so swipe cannot skip what Questions does.
        expect(route).not.toMatch(/variant|swipe/i);
        expect(route).toMatch(/void redeemPendingReferral\(\)/);
        // The only way past the offer, bank and reminder steps is the flow's explicit 'home'
        // handoff (sent for vNext drafts alone): name and username, then handleComplete,
        // which redeems the referral and stamps What's New (owner's sim check, 27 Oct 2026).
        expect(route).toMatch(/if \(next === 'home'\) \{[\s\S]{0,200}if \(!saved\) \{ handleComplete\(\); return; \}[\s\S]{0,120}setHomeAfterUsername\(true\)/);
        expect(route).toMatch(/if \(homeAfterUsername\) handleComplete\(\); else setStep\('offer'\);/);
        expect(route.indexOf('<PlanOnboardingFlow')).toBeLessThan(route.indexOf('<OfferStep'));
        expect(route.indexOf('<OfferStep')).toBeLessThan(route.indexOf('<ReminderStep'));
        // The app root redeems it as soon as a real (non-anonymous) account exists, for any variant.
        const layout = readFileSync(join(__dirname, '../app/_layout.tsx'), 'utf8');
        expect(layout).toMatch(/referralUserId[\s\S]{0,200}redeemPendingReferral/);
    });
});

/* ---------------------------------------------------------------------- (c) */

describe('(c) honest pricing in the swipe flow', () => {
    // Words that make a promise about Pro, a trial or a price. "Subscriptions" (a habit card) and
    // "a month" (a typical bill) are ordinary words here, so they are not in the list.
    const PROMISE = /free|trial|7[ -]days?|14[ -]days?|\bPro\b|Stash Pro|premium|£\s?\d+(?:\.\d\d)?\s*(?:\/|per|then)|3\.99|6\.99|discount|offer/i;

    it.each(['swipe', 'currency', 'money', 'date', 'reveal'] as const)('the %s screen promises nothing', async (screen) => {
        await seed(screen, { swipeAnswers: screen === 'swipe' ? {} : NO_HABITS });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.toJSON()).not.toBeNull());
        await flush();
        expect(JSON.stringify(ui.toJSON())).not.toMatch(PROMISE);
    });

    it('the intro screen of a fresh default draft promises nothing', async () => {
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Let’s learn how you spend.')).toBeTruthy());
        expect(JSON.stringify(ui.toJSON())).not.toMatch(PROMISE);
    });

    it('the swipe save screen says only what happens: "Create an account to keep your plan."', async () => {
        await seed('save');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Create an account to keep your plan.')).toBeTruthy());
        const tree = JSON.stringify(ui.toJSON());
        expect(tree).not.toMatch(/then try pro|try pro free|7 days|free week|free trial|start free/i);
        expect(tree).not.toMatch(/\bPro\b/);
    });

    it('with the money-check row on the plan screen the swipe flow still promises nothing', async () => {
        mockAudit.mockResolvedValue(auditFor());
        await seed('reveal');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Review')).toBeTruthy());
        expect(JSON.stringify(ui.toJSON())).not.toMatch(PROMISE);
    });

    it('no swipe-owned source can promise Pro, a trial or a price, or read the store', () => {
        const PLAN = 'components/onboarding/plan';
        const files = [
            `${PLAN}/screens/SwipeV3Screens.tsx`, `${PLAN}/screens/SwipeCardsScreen.tsx`, `${PLAN}/screens/ExtrasScreen.tsx`,
            `${PLAN}/ui/SwipeDeck.tsx`, `${PLAN}/ui/HabitIllustration.tsx`, `${PLAN}/ui/StashBrand.tsx`,
            `${PLAN}/sheets/SwipeAmountSheet.tsx`, 'lib/plan/swipeCards.ts', 'lib/plan/swipeV3.ts',
            'constants/i18n/onboardingSwipeStrings.ts', 'constants/i18n/onboardingSwipeV3Strings.ts',
        ];
        for (const file of files) {
            const src = readFileSync(join(__dirname, '..', file), 'utf8');
            expect({ file, promise: /free trial|free week|free for|try pro|start free|7[ -]days? free|14[ -]days?|£3\.99|£6\.99|then £|purchases|introOffer|trialEligibility|onboardingOffer/i.test(src) })
                .toEqual({ file, promise: false });
        }
    });
});

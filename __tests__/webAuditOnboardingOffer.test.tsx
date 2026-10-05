/**
 * __tests__/webAuditOnboardingOffer.test.tsx
 *
 * Onboarding pre-fill from a website money check. The audit is read once the
 * flow is on a screen before sign-up and is OFFERED as the ordinary statement
 * review when the student opens "Add rent or bills" (PaymentsScreen): never
 * added silently, never over a sheet they opened, never under another currency.
 */

import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));
// The Welcome (imported by the flow) paints a gradient; expo-linear-gradient cannot load in this harness.
jest.mock('expo-linear-gradient', () => ({ LinearGradient: jest.requireActual('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-apple-authentication', () => ({ AppleAuthenticationButton: () => null, AppleAuthenticationButtonType: { CONTINUE: 'CONTINUE' }, AppleAuthenticationButtonStyle: { WHITE: 'WHITE' } }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system/legacy', () => ({ EncodingType: { Base64: 'base64' }, readAsStringAsync: jest.fn() }));
jest.mock('../lib/supabase', () => ({
    supabase: { rpc: jest.fn(), from: jest.fn(), auth: { getSession: jest.fn(), signOut: jest.fn(), signInAnonymously: jest.fn() } },
}));
jest.mock('../lib/analytics', () => ({
    Analytics: new Proxy({}, { get: () => jest.fn() }),
    markActivatedOnce: jest.fn(),
    track: jest.fn(),
}));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ session: null, signUp: jest.fn(), signInWithApple: jest.fn(), signInWithGoogle: jest.fn() }) }));
jest.mock('../context/ProStatusContext', () => ({ openGlobalPaywall: jest.fn() }));
jest.mock('../components/CreatorPromoCard', () => ({ CreatorPromoCard: () => null }));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn(async () => undefined) }));
jest.mock('../lib/plan/planPersist', () => ({ savePlan: jest.fn(async () => true) }));
jest.mock('../lib/referral', () => ({ getPendingReferralCode: jest.fn(async () => null), capturePendingReferralCode: jest.fn() }));
jest.mock('../lib/plan/spendScan', () => ({ pickSpendScreenshots: jest.fn(), prepareSpendScan: jest.fn(), scanSpendScreenshots: jest.fn() }));
jest.mock('../lib/scanTransactions', () => ({ deletePickerCacheCopies: jest.fn() }));
jest.mock('../lib/regionDetector', () => ({ detectDefaultCurrency: () => ({ code: 'GBP', symbol: '£' }) }));
// The flag only decides a FRESH draft's variant; these tests seed Questions drafts. Mocked because
// lib/featureFlags pulls expo-constants, which this harness cannot load.
jest.mock('../lib/featureFlags', () => ({ isSwipeOnboardingEnabled: () => false }));
// SwipeDeck (the swipe variant's screens, imported by the flow) needs these two native modules.
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(() => Promise.resolve()), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('react-native-gesture-handler', () => {
    const builder: object = new Proxy({}, { get: () => () => builder });
    return { Gesture: { Pan: () => builder }, GestureDetector: ({ children }: { children: React.ReactNode }) => children };
});

const mockAudit = jest.fn();
jest.mock('../lib/webAudit', () => ({
    ...jest.requireActual('../lib/webAudit'),
    loadWebAuditForPrefill: (deps: unknown) => mockAudit(deps),
}));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { PlanOnboardingFlow, __resetPlanScreenTracking } from '../components/onboarding/plan/PlanOnboardingFlow';
import { emptyDraft, readPlanDraft, writePlanDraft } from '../lib/plan/planDraft';
import { todayIso, targetEndDate } from '../lib/plan/planMath';
import type { PlanDraft, PlanScreen } from '../components/onboarding/plan/types';

const today = todayIso();
const end = targetEndDate(today);

// Charged on the day of the month that falls a week from now, so both rows are
// due inside the four-week period whatever day the suite runs on.
const soon = new Date();
soon.setDate(soon.getDate() + 7);
const DUE_DAY = soon.getDate();

/** An analyze-bank-statement analysis with one rent row and one subscription. */
const auditFor = (currency: string | null = 'GBP') => ({
    code: 'ABCDE23456',
    expiresAt: null,
    payload: {
        v: 1 as const,
        currency_code: currency,
        closing_balance: { amount: 412.5, date: today },
        analysis: {
            subscriptions: [
                { name: 'Unite Students', amount: 650, frequency: 'monthly', next_due_date: null, last_transaction_date: null, billing_day: DUE_DAY },
                { name: 'Netflix', amount: 10.99, frequency: 'monthly', next_due_date: null, last_transaction_date: null, billing_day: DUE_DAY },
            ],
        },
    },
});

async function seed(screen: PlanScreen, over: Partial<PlanDraft> = {}) {
    await writePlanDraft({
        ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today }),
        screen,
        balanceText: '400',
        paymentsMode: screen === 'payments' ? 'later' : null,
        ...over,
    });
}

beforeEach(async () => {
    jest.clearAllMocks();
    __resetPlanScreenTracking();
    await AsyncStorage.clear();
    mockAudit.mockResolvedValue(null);
});

describe('the pre-fill is read once the flow is on a screen before sign-up', () => {
    it('asks for the audit on the anonymous scan session', async () => {
        await seed('money');
        render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(mockAudit).toHaveBeenCalledTimes(1));
        expect(typeof (mockAudit.mock.calls[0][0] as { ensureSession: unknown }).ensureSession).toBe('function');
    });

    it('does not ask on the save screen (the account is being made there)', async () => {
        await seed('save');
        render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
        expect(mockAudit).not.toHaveBeenCalled();
    });
});

describe('the offer', () => {
    it('opens the statement review when the student is on the payments step', async () => {
        mockAudit.mockResolvedValue(auditFor());
        await seed('payments');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('We found 2 regular payments')).toBeTruthy());
        // Where it came from, in one quiet line.
        expect(ui.getByText('From your money check on stashai.co.uk')).toBeTruthy();
        expect(ui.getByText('Unite Students')).toBeTruthy();
        // Offered, not applied: the closing balance is a switch the student flips.
        expect(ui.getByText('Use the closing balance as money today')).toBeTruthy();
    });

    it('never opens on a screen before payments', async () => {
        mockAudit.mockResolvedValue(auditFor());
        await seed('reveal');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(mockAudit).toHaveBeenCalled());
        await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
        expect(ui.queryByText(/We found \d+ regular payments/)).toBeNull();
    });

    it('adds nothing until the student presses Add, then records the payments as from the statement', async () => {
        mockAudit.mockResolvedValue(auditFor());
        await seed('payments');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('We found 2 regular payments')).toBeTruthy());
        // Nothing has been written to the plan yet.
        expect((await readPlanDraft())?.payments ?? []).toEqual([]);

        fireEvent.press(ui.getByText('Add 2 payments'));
        await waitFor(async () => expect((await readPlanDraft())?.payments.length).toBe(2), { timeout: 2000 });
        const draft = await readPlanDraft();
        expect(draft?.paymentsMode).toBe('added');
        expect(draft?.payments.every((p) => p.source === 'statement')).toBe(true);
        expect(draft?.statement).toEqual({ fileName: 'stashai.co.uk', fileCount: 1, addedCount: 2 });
        // The closing balance was offered, never applied.
        expect(draft?.balanceText).toBe('400');
        expect(ui.getByText('Statement read')).toBeTruthy();
        expect(ui.getByText('2 regular payments added · stashai.co.uk')).toBeTruthy();
    });

    it('offers only once: closing it leaves the ordinary upload row', async () => {
        mockAudit.mockResolvedValue(auditFor());
        await seed('payments');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('We found 2 regular payments')).toBeTruthy());
        fireEvent.press(ui.getByText('Cancel'));
        await waitFor(() => expect(ui.queryByText('We found 2 regular payments')).toBeNull());
        expect(ui.getByText('Let a statement do it')).toBeTruthy();
        await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
        expect(ui.queryByText('We found 2 regular payments')).toBeNull();
    });

    it('does not show amounts under another currency', async () => {
        mockAudit.mockResolvedValue(auditFor('USD'));
        await seed('payments');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(mockAudit).toHaveBeenCalled());
        await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
        expect(ui.queryByText(/We found \d+ regular payments/)).toBeNull();
        expect(ui.getByText('Let a statement do it')).toBeTruthy();
    });

    it('does not offer an audit that names no currency under a plan in another currency', async () => {
        // A missing currency is GBP (the website only saves GBP), never "whatever
        // the plan uses": no payment or balance is shown under a euro plan.
        mockAudit.mockResolvedValue(auditFor(null));
        await seed('payments', { currencyCode: 'EUR', currencySymbol: '€' });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(mockAudit).toHaveBeenCalled());
        await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
        expect(ui.queryByText(/We found \d+ regular payments/)).toBeNull();
        expect(ui.queryByText('Use the closing balance as money today')).toBeNull();
        expect(ui.getByText('Let a statement do it')).toBeTruthy();
    });

    it('does not offer a GBP audit under a plan in another currency either', async () => {
        mockAudit.mockResolvedValue(auditFor('GBP'));
        await seed('payments', { currencyCode: 'USD', currencySymbol: '$' });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(mockAudit).toHaveBeenCalled());
        await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
        expect(ui.queryByText(/We found \d+ regular payments/)).toBeNull();
    });

    it('offers an audit that names no currency under a GBP plan', async () => {
        mockAudit.mockResolvedValue(auditFor(null));
        await seed('payments');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('We found 2 regular payments')).toBeTruthy());
    });

    it('offers a GBP audit under a GBP plan', async () => {
        mockAudit.mockResolvedValue(auditFor('GBP'));
        await seed('payments', { currencyCode: 'GBP', currencySymbol: '£' });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('We found 2 regular payments')).toBeTruthy());
    });

    it('does not replace a statement already read, or pile onto rows the student typed', async () => {
        mockAudit.mockResolvedValue(auditFor());
        await seed('payments', {
            paymentsMode: 'added',
            payments: [{ id: 'manual-1', name: 'Rent', amount: 500, due: end, kind: 'rent', source: 'manual' }],
        });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(mockAudit).toHaveBeenCalled());
        await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
        expect(ui.queryByText(/We found \d+ regular payments/)).toBeNull();
    });

    it('offers nothing for an audit with no regular payments', async () => {
        const empty = auditFor();
        empty.payload.analysis.subscriptions = [];
        mockAudit.mockResolvedValue(empty);
        await seed('payments');
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(mockAudit).toHaveBeenCalled());
        await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
        expect(ui.queryByText(/We found \d+ regular payments/)).toBeNull();
    });
});

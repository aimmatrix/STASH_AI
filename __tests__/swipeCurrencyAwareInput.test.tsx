/**
 * Update 3 made every plan-onboarding money field read its text in the plan's own
 * currency (parseMoneyInput(raw, currency)): on a comma-decimal keyboard "1,234" is
 * 1.234 rials for OMR (a 3-decimal currency) and 1234 for everything else. The
 * Questions screens were fixed there; the swipe (six-habit) screens had their own
 * fields, pinned here: the bank balance, the typed amount of a bill or a spend, the
 * amount sheet of the older five-card swipe, and the saved reveal number.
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
// The device's decimal key decides "1,234" for a 3-decimal currency; the real module will not load here.
let mockDecimalKey: string | null = '.';
jest.mock('expo-localization', () => ({ getLocales: () => [{ decimalSeparator: mockDecimalKey }] }));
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
jest.mock('../context/AuthContext', () => ({
    useAuth: () => ({ session: null, signUp: jest.fn(), signInWithApple: jest.fn(), signInWithGoogle: jest.fn() }),
}));
jest.mock('../context/ProStatusContext', () => ({ openGlobalPaywall: jest.fn() }));
jest.mock('../components/CreatorPromoCard', () => ({ CreatorPromoCard: () => null }));
jest.mock('../lib/loggingStreak', () => ({ bumpLoggingStreak: jest.fn(async () => undefined) }));
jest.mock('../lib/plan/planPersist', () => ({ savePlan: jest.fn(async () => true) }));
jest.mock('../lib/referral', () => ({ getPendingReferralCode: jest.fn(async () => null), capturePendingReferralCode: jest.fn() }));
jest.mock('../lib/plan/spendScan', () => ({ pickSpendScreenshots: jest.fn(), prepareSpendScan: jest.fn(), scanSpendScreenshots: jest.fn() }));
jest.mock('../lib/scanTransactions', () => ({ deletePickerCacheCopies: jest.fn() }));
jest.mock('../lib/regionDetector', () => ({ detectDefaultCurrency: () => ({ code: 'GBP', symbol: '£' }) }));
jest.mock('../lib/webAudit', () => ({ ...jest.requireActual('../lib/webAudit'), loadWebAuditForPrefill: jest.fn(async () => null) }));

import { PlanOnboardingFlow, __resetPlanScreenTracking } from '../components/onboarding/plan/PlanOnboardingFlow';
import type { PlanDraft, PlanScreen } from '../components/onboarding/plan/types';
import { formatMoney } from '../components/onboarding/plan/ui/format';
import { emptyDraft, readPlanDraft, writePlanDraft } from '../lib/plan/planDraft';
import { addDaysIso, computePlan, todayIso } from '../lib/plan/planMath';
import { HABIT_CARDS } from '../lib/plan/swipeV3';

const TODAY = todayIso();
const END = addDaysIso(TODAY, 28);
const NO_HABITS = Object.fromEntries(HABIT_CARDS.map((card) => [card.id, { yes: false }]));

async function seed(screen: PlanScreen, over: Partial<PlanDraft> = {}) {
    await writePlanDraft({
        ...emptyDraft({ currencyCode: 'OMR', currencySymbol: 'OMR', languageCode: 'en', today: TODAY }),
        variant: 'swipe', swipeVersion: 3, currencyConfirmed: true, swipeStartDate: TODAY,
        screen, balanceText: '', endDate: END, dateMode: 'date', paymentsMode: 'added',
        swipeAnswers: NO_HABITS,
        ...over,
    });
}
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });

beforeEach(async () => {
    jest.clearAllMocks();
    __resetPlanScreenTracking();
    await AsyncStorage.clear();
    mockDecimalKey = '.';
});

describe('the bank balance', () => {
    it('on a comma-decimal keyboard 10000,001 is 10000.001 rials, inside the 10,000,000 limit (read as 10000001 it would be refused)', async () => {
        mockDecimalKey = ',';
        await seed('money', { balanceText: '10000,001' });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByLabelText('Money in your bank')).toBeTruthy());
        expect(ui.getByLabelText('Choose my next payday').props.accessibilityState.disabled).toBe(false);
        expect(ui.queryByText('Enter an amount between 0 and 10,000,000.')).toBeNull();

        fireEvent.press(ui.getByText('Choose my next payday'));
        await flush();
        const stored = await readPlanDraft();
        expect(stored?.balanceText).toBe('10000,001');
    });

    it('the plan screen shows what 1.234 gives, not what 1234 would', async () => {
        mockDecimalKey = ',';
        await seed('reveal', { balanceText: '1,234' });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        const daily = (balance: number) => computePlan({ today: TODAY, balance, endDate: END, dateMode: 'date', payments: [], paymentsMode: 'added' }).daily as number;
        await waitFor(() => expect(ui.getByText(formatMoney(daily(1.234), 'OMR'))).toBeTruthy());
        expect(ui.queryByText(formatMoney(daily(1234), 'OMR'))).toBeNull();
    });

    it('on a dot-decimal device the same text is a thousands separator, as before', async () => {
        mockDecimalKey = '.';
        await seed('reveal', { balanceText: '1,234' });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        const daily = (balance: number) => computePlan({ today: TODAY, balance, endDate: END, dateMode: 'date', payments: [], paymentsMode: 'added' }).daily as number;
        await waitFor(() => expect(ui.getByText(formatMoney(daily(1234), 'OMR'))).toBeTruthy());
    });

    it('a 2-decimal currency never reads the comma as a decimal for three digits, on any device', async () => {
        mockDecimalKey = ',';
        await seed('reveal', { balanceText: '1,234', currencyCode: 'GBP', currencySymbol: '£' });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        const daily = computePlan({ today: TODAY, balance: 1234, endDate: END, dateMode: 'date', payments: [], paymentsMode: 'added' }).daily as number;
        await waitFor(() => expect(ui.getByText(formatMoney(daily, '£'))).toBeTruthy());
    });
});

describe('the typed amount of a bill or a spend on the plan screen', () => {
    const rentYes = { ...NO_HABITS, rent: { yes: true } };

    it.each([
        [',', '1,234', 1.234],
        ['.', '1,234', 1234],
        [',', '12,5', 12.5],
    ])('on a device whose decimal key is %p, "%s" is %p rials of rent', async (key, text, amount) => {
        mockDecimalKey = key;
        await seed('reveal', { balanceText: '5000', swipeAnswers: rentYes });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Rent')).toBeTruthy());
        fireEvent.press(ui.getByText('Rent'));
        const input = ui.getAllByLabelText('Rent each month').find((node) => node.props.onChangeText)!;
        fireEvent.changeText(input, text);
        await waitFor(async () => expect((await readPlanDraft())?.swipeAnswers?.rent?.amount).toBe(amount));
        expect(ui.queryByText(/Enter an amount from/)).toBeNull();
    });

    it('a three-digit comma amount is not refused as too small or garbled for a 2-decimal currency', async () => {
        mockDecimalKey = ',';
        await seed('reveal', { balanceText: '5000', currencyCode: 'EUR', currencySymbol: '€', swipeAnswers: { ...NO_HABITS, rent: { yes: true, amount: 100 } } });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Rent')).toBeTruthy());
        fireEvent.press(ui.getByText('Rent'));
        fireEvent.changeText(ui.getAllByLabelText('Rent each month').find((node) => node.props.onChangeText)!, '1,234');
        await waitFor(async () => expect((await readPlanDraft())?.swipeAnswers?.rent?.amount).toBe(1234));
    });
});

describe('the older five-card swipe amount sheet (existing drafts)', () => {
    it.each([['OMR', 1.234], ['GBP', 1234]])('in %s a typed 1,234 on a comma-decimal device saves %p', (code, amount) => {
        mockDecimalKey = ',';
        const onSave = jest.fn();
        const { SwipeAmountSheet } = jest.requireActual('../components/onboarding/plan/sheets/SwipeAmountSheet') as typeof import('../components/onboarding/plan/sheets/SwipeAmountSheet');
        const ui = render(<SwipeAmountSheet visible onClose={jest.fn()} currencySymbol="x" currencyCode={code} title="Food shopping" initialAmount={null} onSave={onSave} />);
        fireEvent.changeText(ui.getByLabelText('Amount'), '1,234');
        fireEvent.press(ui.getByText('Save'));
        expect(onSave).toHaveBeenCalledWith(amount);
    });
});

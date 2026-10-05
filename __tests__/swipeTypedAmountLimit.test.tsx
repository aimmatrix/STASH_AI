/**
 * The six-habit plan screen's typed amount: the slider keeps its three-times-typical
 * range (rent GBP 1,587, bills GBP 252 for a GBP plan), but what is TYPED is limited
 * only by the plan's own ceiling (10,000,000, the same cap the saved draft and
 * savePlan enforce), so a real rent above the slider's end can be entered, is never
 * clamped, and reaches the saved plan rows. Above the ceiling it is refused with the
 * existing message and the previous amount stays.
 */
import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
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
import Slider from '@react-native-community/slider';

const TODAY = todayIso();
const END = addDaysIso(TODAY, 28);
const NO_HABITS = Object.fromEntries(HABIT_CARDS.map((card) => [card.id, { yes: false }]));

async function seed(over: Partial<PlanDraft> = {}) {
    await writePlanDraft({
        ...emptyDraft({ currencyCode: 'GBP', currencySymbol: '£', languageCode: 'en', today: TODAY }),
        variant: 'swipe', swipeVersion: 3, currencyConfirmed: true, swipeStartDate: TODAY,
        screen: 'reveal' as PlanScreen, balanceText: '9000', endDate: END, dateMode: 'date', paymentsMode: 'added',
        swipeAnswers: { ...NO_HABITS, rent: { yes: true } }, ...over,
    });
}
const rentInput = (ui: ReturnType<typeof render>) => ui.getAllByLabelText('Rent each month').find((node) => node.props.onChangeText)!;

beforeEach(async () => {
    jest.clearAllMocks();
    __resetPlanScreenTracking();
    await AsyncStorage.clear();
    mockDecimalKey = '.';
});

describe('a typed amount above the slider range', () => {
    it('£2,400 rent is accepted, is not clamped to the slider end (£1,587), and reaches the plan rows and the number', async () => {
        await seed();
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Rent')).toBeTruthy());
        fireEvent.press(ui.getByText('Rent'));
        // The slider's own range is still three times the typical rent.
        const slider = ui.UNSAFE_getByType(Slider);
        expect(slider.props.maximumValue).toBe(529 * 3);

        fireEvent.changeText(rentInput(ui), '2400');
        await waitFor(async () => expect((await readPlanDraft())?.swipeAnswers?.rent?.amount).toBe(2400));
        expect(ui.queryByText(/Enter an amount from/)).toBeNull();
        const stored = (await readPlanDraft())!;
        // The reserve is the typed rent, not the slider's end.
        expect(stored.payments.filter((p) => p.id.startsWith('swipe-rent')).map((p) => p.amount)).toEqual([2400]);
        // The thumb stops at the slider's end; the typed value stands.
        expect(ui.UNSAFE_getByType(Slider).props.value).toBeLessThanOrEqual(529 * 3);
        expect(rentInput(ui).props.value).toBe('2400');
        const daily = computePlan({ today: TODAY, balance: 9000, endDate: END, dateMode: 'date', payments: stored.payments, paymentsMode: 'added' }).daily as number;
        expect(ui.getByText(formatMoney(daily, '£'))).toBeTruthy();
    });

    it('bills above 3x the typical (£252) can be typed too', async () => {
        await seed({ swipeAnswers: { ...NO_HABITS, bills: { yes: true } } });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Bills & phone')).toBeTruthy());
        fireEvent.press(ui.getByText('Bills & phone'));
        fireEvent.changeText(ui.getAllByLabelText('Bills & phone each month').find((node) => node.props.onChangeText)!, '400');
        await waitFor(async () => expect((await readPlanDraft())?.swipeAnswers?.bills?.amount).toBe(400));
    });

    it('the top of the range is the plan ceiling: 10,000,000 is accepted, 10,000,001 is refused with the existing message and the amount stays', async () => {
        await seed({ balanceText: '10000000' });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Rent')).toBeTruthy());
        fireEvent.press(ui.getByText('Rent'));
        fireEvent.changeText(rentInput(ui), '10000000');
        await waitFor(async () => expect((await readPlanDraft())?.swipeAnswers?.rent?.amount).toBe(10_000_000));
        expect(ui.queryByText(/Enter an amount from/)).toBeNull();

        fireEvent.changeText(rentInput(ui), '10000001');
        expect(ui.getByText(`Enter an amount from ${formatMoney(0, '£')} to ${formatMoney(10_000_000, '£')}.`)).toBeTruthy();
        // Refused: the saved amount is still the last accepted one, and Save is held.
        expect((await readPlanDraft())?.swipeAnswers?.rent?.amount).toBe(10_000_000);
        expect(ui.getByLabelText('Save my plan').props.accessibilityState.disabled).toBe(true);
    });

    it('in a currency with no typical cost (EUR) the typed range is the same ceiling, whatever was typed before', async () => {
        await seed({ currencyCode: 'EUR', currencySymbol: '€', swipeAnswers: { ...NO_HABITS, rent: { yes: true, amount: 100 } } });
        const ui = render(<PlanOnboardingFlow onComplete={jest.fn()} />);
        await waitFor(() => expect(ui.getByText('Rent')).toBeTruthy());
        fireEvent.press(ui.getByText('Rent'));
        for (const value of ['5', '50', '500', '2400']) fireEvent.changeText(rentInput(ui), value);
        await waitFor(async () => expect((await readPlanDraft())?.swipeAnswers?.rent?.amount).toBe(2400));
    });
});

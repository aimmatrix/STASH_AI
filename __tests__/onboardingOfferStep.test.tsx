/**
 * __tests__/onboardingOfferStep.test.tsx
 *
 * The onboarding Pro offer screen (components/onboarding/OfferStep.tsx):
 *   - never a dead end: it finishes at once, with nothing bought, when there
 *     is nothing to offer or the viewer should not see it;
 *   - sells exactly the plan it shows: a student buy goes through the uni
 *     email check unless already verified, and "Not a student?" moves the
 *     viewer to the regular plan;
 *   - hands the trial back so the reminder step can say "Pro is on".
 */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';

const mockAuth: { user: { id: string; is_anonymous?: boolean; email?: string } | null } = { user: null };
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth }));
const mockRefreshPro = jest.fn();
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ refreshProStatus: mockRefreshPro }) }));
jest.mock('react-native-safe-area-context', () => {
    const { View } = jest.requireActual('react-native');
    return { SafeAreaView: View, useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) };
});
jest.mock('../lib/analytics', () => ({
    Analytics: { onboardingOffer: jest.fn(), subscriptionStarted: jest.fn(), freeTrialStarted: jest.fn() },
}));
jest.mock('../lib/notificationService', () => ({ scheduleTrialEndingReminder: jest.fn(async () => undefined) }));
jest.mock('react-native-purchases', () => ({ __esModule: true, default: {} }));
jest.mock('../lib/trialEligibility', () => ({ eligibleTrialProducts: jest.fn(), freeTrialDays: jest.fn() }));
jest.mock('../lib/subscription', () => ({ getSubscriptionStatus: jest.fn(), purchasePackage: jest.fn() }));
jest.mock('../lib/onboardingOffer', () => ({
    ...jest.requireActual('../lib/onboardingOffer'),
    loadOnboardingOffer: jest.fn(),
}));
jest.mock('../lib/studentVerification', () => ({
    getStudentStatus: jest.fn(),
    studentVerificationAction: jest.fn(),
}));

import { OfferStep } from '../components/onboarding/OfferStep';
import { stripIsolates } from '../lib/currencyBidi';
import { Analytics } from '../lib/analytics';
import { scheduleTrialEndingReminder } from '../lib/notificationService';
import { loadOnboardingOffer, type LoadedOnboardingOffer, type OnboardingOffer } from '../lib/onboardingOffer';
import { getStudentStatus, studentVerificationAction, type StudentStatus } from '../lib/studentVerification';
import { getSubscriptionStatus, purchasePackage } from '../lib/subscription';

/** Prices are bidi-isolated on screen; compare the visible text. */
const N = { normalizer: (t: string) => stripIsolates(t).trim() };
const load = loadOnboardingOffer as jest.Mock;
const buy = purchasePackage as jest.Mock;
const track = Analytics.onboardingOffer as jest.Mock;

const offer = (kind: 'student' | 'regular', price: string, trialDays: number | null = 7): OnboardingOffer => ({
    kind,
    price,
    trialDays,
    pkg: { product: { identifier: kind === 'student' ? 'stash_ai_pro_student_monthly' : 'stash_ai_pro_monthly', price: 3.99, currencyCode: 'GBP', priceString: price } } as never,
});
const status = (over: Partial<StudentStatus> = {}): StudentStatus => ({
    eligible: false, pricingEnabled: true, email: null, validUntil: null, verifiedAt: null, needsReverification: false, ...over,
});
const catalogue = (over: Partial<LoadedOnboardingOffer> = {}): LoadedOnboardingOffer => ({
    student: offer('student', '£3.99'),
    regular: offer('regular', '£6.99'),
    status: status(),
    arm: 'default',
    ...over,
});

// A fixed trial end and a CLOCK FROZEN RELATIVE TO IT: the tests below expect a
// 7-day trial, which is only true while `endsAt` is 7 days ahead. With the real
// clock this passed on 28 Sep 2026 and failed every day after (audit 2026-09-29).
const TRIAL_ENDS_AT = '2026-10-05T10:00:00Z';
const DAY = 86_400_000;
// Only Date is faked: the timers the flows and RNTL's waitFor rely on stay real.
const KEEP_REAL = [
    'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate',
    'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame',
    'requestIdleCallback', 'cancelIdleCallback', 'performance', 'hrtime',
] as const;

beforeEach(() => {
    jest.useFakeTimers({
        now: new Date(Date.parse(TRIAL_ENDS_AT) - 7 * DAY + 60_000),
        doNotFake: [...KEEP_REAL],
    });
    jest.clearAllMocks();
    mockAuth.user = { id: 'u1', is_anonymous: false, email: 'sam@gmail.com' };
    (getSubscriptionStatus as jest.Mock).mockResolvedValue({ isPro: false });
    load.mockResolvedValue(catalogue());
    buy.mockResolvedValue({ success: true, isPro: true, isTrial: true, trialEndsAt: TRIAL_ENDS_AT });
});

afterEach(() => {
    jest.useRealTimers();
});

async function renderStep(planSaved = true) {
    const onFinish = jest.fn();
    const ui = render(<OfferStep planSaved={planSaved} onFinish={onFinish} />);
    return { ...ui, onFinish };
}

describe('OfferStep skips, never blocking sign-up', () => {
    it.each([
        ['an already-onboarded account', () => {}, false, 'already_onboarded'],
        ['a viewer who is already Pro', () => (getSubscriptionStatus as jest.Mock).mockResolvedValue({ isPro: true }), true, 'already_pro'],
        ['no catalogue', () => load.mockResolvedValue(null), true, 'unavailable'],
        ['an anonymous session', () => { mockAuth.user = { id: 'anon', is_anonymous: true }; }, true, 'no_account'],
    ])('finishes with nothing bought for %s', async (_label, arrange, planSaved, reason) => {
        arrange();
        const { onFinish } = await renderStep(planSaved as boolean);
        await waitFor(() => expect(onFinish).toHaveBeenCalledWith(null));
        expect(track).toHaveBeenCalledWith({ action: 'skipped', reason });
        expect(buy).not.toHaveBeenCalled();
    });
});

describe('OfferStep, student pricing on', () => {
    it('shows the £3.99 student plan with its free week', async () => {
        const { findByText, getByText } = await renderStep();
        await findByText('Try Pro free for 7 days.');
        getByText('Then £3.99 a month. That’s the student price.', N);
        getByText('£3.99 a month starts', N);
        getByText('Start my free week');
        expect(track).toHaveBeenCalledWith({ action: 'viewed', kind: 'student', trial_days: 7 });
    });

    it('checks an unverified viewer’s uni email before buying, then buys the student plan', async () => {
        (studentVerificationAction as jest.Mock)
            .mockResolvedValueOnce({ challengeId: 'c1', resendAfter: 60 })
            .mockResolvedValueOnce({ ok: true });
        (getStudentStatus as jest.Mock).mockResolvedValue(status({ eligible: true }));
        const { findByText, getByText, getByPlaceholderText, getAllByText, onFinish } = await renderStep();
        fireEvent.press(await findByText('Start my free week'));
        await findByText('Check you’re a student');
        expect(buy).not.toHaveBeenCalled();

        fireEvent.changeText(getByPlaceholderText('Uni email'), 'sam@kcl.ac.uk');
        fireEvent.press(getAllByText(/^\d{4}$/)[0]);
        await act(async () => { fireEvent.press(getByText('Send me a code')); });
        expect(studentVerificationAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'request', email: 'sam@kcl.ac.uk' }));

        await findByText('Enter your code');
        fireEvent.changeText(getByPlaceholderText('6-digit code'), '123456');
        const confirm = getAllByText('Start my free week');
        await act(async () => { fireEvent.press(confirm[confirm.length - 1]); });

        await waitFor(() => expect(buy).toHaveBeenCalledTimes(1));
        expect(buy.mock.calls[0][0].product.identifier).toBe('stash_ai_pro_student_monthly');
        await waitFor(() => expect(onFinish).toHaveBeenCalledWith({ trialDays: 7, endsAt: TRIAL_ENDS_AT }));
        expect(scheduleTrialEndingReminder).toHaveBeenCalledWith({ trialDays: 7 });
        expect(mockRefreshPro).toHaveBeenCalled();
    });

    it('lets a verified student go straight to the store', async () => {
        load.mockResolvedValue(catalogue({ status: status({ eligible: true }) }));
        const { findByText, queryByText, onFinish } = await renderStep();
        const start = await findByText('Start my free week');
        await act(async () => { fireEvent.press(start); });
        expect(queryByText('Check you’re a student')).toBeNull();
        expect(buy.mock.calls[0][0].product.identifier).toBe('stash_ai_pro_student_monthly');
        await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    });

    it('moves a non-student to the regular plan, which buys without a check', async () => {
        const { findByText, getByText, onFinish } = await renderStep();
        fireEvent.press(await findByText('Start my free week'));
        fireEvent.press(await findByText('Not a student? Pro is £6.99 a month', N));
        await findByText('Then £6.99 a month', N);
        await act(async () => { fireEvent.press(getByText('Start my free week')); });
        expect(buy.mock.calls[0][0].product.identifier).toBe('stash_ai_pro_monthly');
        await waitFor(() => expect(onFinish).toHaveBeenCalledTimes(1));
    });
});

describe('OfferStep, student pricing off', () => {
    beforeEach(() => load.mockResolvedValue(catalogue({ student: null, status: status({ pricingEnabled: false }) })));

    it('offers the regular monthly and buys it directly', async () => {
        const { findByText, getByText, queryByText } = await renderStep();
        await findByText('Then £6.99 a month', N);
        expect(queryByText(/student/i)).toBeNull();
        await act(async () => { fireEvent.press(getByText('Start my free week')); });
        expect(buy.mock.calls[0][0].product.identifier).toBe('stash_ai_pro_monthly');
    });

    it('sells the plan straight, with no trial copy, to a viewer the store gives no trial', async () => {
        load.mockResolvedValue(catalogue({ student: null, regular: offer('regular', '£6.99', null) }));
        const { findByText, queryByText } = await renderStep();
        await findByText('Get Stash Pro.');
        await findByText('Subscribe for £6.99 a month', N);
        expect(queryByText(/free|7 days/i)).toBeNull();
    });
});

describe('OfferStep, paid first month on the regular monthly', () => {
    const paid = { introPriceString: '£3.99', regularPriceString: '£6.99' };
    const withIntro = () => load.mockResolvedValue(catalogue({
        student: null,
        regular: { ...offer('regular', '£6.99', null), paidIntro: paid },
    }));

    it('shows what is charged today and what renews, on the button, under the title and beside the button', async () => {
        withIntro();
        const { findByText, findAllByText, queryByText } = await renderStep();
        await findByText('Start for £3.99', N);
        // Under the title and again beside the fixed button, so the renewal price never scrolls away from it.
        expect(await findAllByText('£3.99 for the first month, then £6.99 a month.', N)).toHaveLength(2);
        expect(queryByText('Subscribe for £6.99 a month', N)).toBeNull();
        expect(queryByText(/free|7 days/i)).toBeNull();
    });

    it('buys the monthly package from that button', async () => {
        withIntro();
        buy.mockResolvedValue({ success: true, isPro: true, isTrial: false });
        const { findByText, onFinish } = await renderStep();
        const start = await findByText('Start for £3.99', N);
        await act(async () => { fireEvent.press(start); });
        expect(buy.mock.calls[0][0].product.identifier).toBe('stash_ai_pro_monthly');
        await waitFor(() => expect(onFinish).toHaveBeenCalledWith({ trialDays: null, endsAt: null }));
        expect(scheduleTrialEndingReminder).not.toHaveBeenCalled();
        expect(Analytics.freeTrialStarted).not.toHaveBeenCalled();
    });

    // A monthly package priced at £6.99 with the £3.99 paid first month (the shared offer() fixture is priced at £3.99).
    const withRealIntroPackage = () => {
        const pkg = {
            product: {
                identifier: 'stash_ai_pro_monthly', price: 6.99, currencyCode: 'GBP', priceString: '£6.99',
                introPrice: { price: 3.99, priceString: '£3.99', cycles: 1, periodUnit: 'MONTH', periodNumberOfUnits: 1 },
            },
        } as never;
        load.mockResolvedValue(catalogue({
            student: null,
            regular: { ...offer('regular', '£6.99', null), pkg, paidIntro: paid },
        }));
    };

    it('logs the first charge: the £3.99 intro, not the regular price, when the store started the paid first month', async () => {
        withRealIntroPackage();
        buy.mockResolvedValue({ success: true, isPro: true, isTrial: false, isPaidIntro: true });
        const { findByText, onFinish } = await renderStep();
        const start = await findByText('Start for £3.99', N);
        await act(async () => { fireEvent.press(start); });
        await waitFor(() => expect(onFinish).toHaveBeenCalled());
        expect(Analytics.subscriptionStarted).toHaveBeenCalledWith(expect.objectContaining({ price: 3.99, paid_intro: true }));
    });

    it('logs the regular price when the store did not start it on a paid intro', async () => {
        withRealIntroPackage();
        buy.mockResolvedValue({ success: true, isPro: true, isTrial: false, isPaidIntro: false });
        const { findByText, onFinish } = await renderStep();
        const start = await findByText('Start for £3.99', N);
        await act(async () => { fireEvent.press(start); });
        await waitFor(() => expect(onFinish).toHaveBeenCalled());
        expect(Analytics.subscriptionStarted).toHaveBeenCalledWith(expect.objectContaining({ price: 6.99, paid_intro: false }));
    });

    it('shows the regular price while the catalogue is still loading, never the intro', async () => {
        load.mockReturnValue(new Promise(() => {}));
        const { queryByText } = await renderStep();
        expect(queryByText('Start for £3.99', N)).toBeNull();
        expect(queryByText('Subscribe for £6.99 a month', N)).toBeNull();
    });

    it('never applies to the student plan', async () => {
        load.mockResolvedValue(catalogue({ student: { ...offer('student', '£3.99', null), paidIntro: paid } }));
        const { findByText, queryByText } = await renderStep();
        await findByText('Subscribe for £3.99 a month', N);
        expect(queryByText('Start for £3.99', N)).toBeNull();
    });
});

describe('OfferStep outcomes', () => {
    it('Not now finishes with nothing bought', async () => {
        const { findByText, onFinish } = await renderStep();
        fireEvent.press(await findByText('Not now'));
        expect(onFinish).toHaveBeenCalledWith(null);
        expect(buy).not.toHaveBeenCalled();
    });

    it('stays on the screen when the store sheet is cancelled', async () => {
        load.mockResolvedValue(catalogue({ student: null }));
        buy.mockResolvedValue({ success: false, isPro: false, userCancelled: true });
        const { findByText, getByText, onFinish } = await renderStep();
        const start = await findByText('Start my free week');
        await act(async () => { fireEvent.press(start); });
        expect(onFinish).not.toHaveBeenCalled();
        getByText('Not now');
    });

    it('says a failed purchase failed and stays', async () => {
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        load.mockResolvedValue(catalogue({ student: null }));
        buy.mockResolvedValue({ success: false, isPro: false, error: 'Payment declined' });
        const { findByText, onFinish } = await renderStep();
        const start = await findByText('Start my free week');
        await act(async () => { fireEvent.press(start); });
        expect(alert).toHaveBeenCalledWith('Purchase failed', 'Payment declined');
        expect(onFinish).not.toHaveBeenCalled();
        alert.mockRestore();
    });
});

describe('OfferStep review fixes', () => {
    it('buys once when the button is tapped twice in one frame', async () => {
        load.mockResolvedValue(catalogue({ student: null }));
        let release: (v: unknown) => void = () => {};
        buy.mockImplementation(() => new Promise((resolve) => { release = resolve; }));
        const { findByText } = await renderStep();
        const start = await findByText('Start my free week');
        await act(async () => { fireEvent.press(start); fireEvent.press(start); });
        expect(buy).toHaveBeenCalledTimes(1);
        await act(async () => { release({ success: true, isPro: true, isTrial: true, trialEndsAt: null }); });
    });

    it('takes the trial length from the store when the eligibility read said none', async () => {
        load.mockResolvedValue(catalogue({ student: null, regular: offer('regular', '£6.99', null) }));
        const endsAt = new Date(Date.now() + 7 * 86_400_000 - 60_000).toISOString();
        buy.mockResolvedValue({ success: true, isPro: true, isTrial: true, trialEndsAt: endsAt });
        const { findByText, onFinish } = await renderStep();
        const subscribe = await findByText('Subscribe for £6.99 a month', N);
        await act(async () => { fireEvent.press(subscribe); });
        await waitFor(() => expect(onFinish).toHaveBeenCalledWith({ trialDays: 7, endsAt }));
        expect(scheduleTrialEndingReminder).toHaveBeenCalledWith({ trialDays: 7 });
    });

    it('moves on quietly when the purchase is pending (bought, not entitled yet)', async () => {
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        load.mockResolvedValue(catalogue({ student: null }));
        buy.mockResolvedValue({ success: true, isPro: false });
        const { findByText, onFinish } = await renderStep();
        const start = await findByText('Start my free week');
        await act(async () => { fireEvent.press(start); });
        await waitFor(() => expect(onFinish).toHaveBeenCalledWith(null));
        expect(alert).not.toHaveBeenCalled();
        alert.mockRestore();
    });

    it('switches to the regular plan, with no store error, when student pricing went away', async () => {
        const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
        load.mockResolvedValue(catalogue({ status: status({ eligible: true }) }));
        buy.mockResolvedValueOnce({ success: false, isPro: false, error: 'Student pricing requires current verification and an available student offer.' });
        (getStudentStatus as jest.Mock).mockResolvedValue(status({ eligible: true, pricingEnabled: false }));
        const { findByText } = await renderStep();
        const start = await findByText('Start my free week');
        await act(async () => { fireEvent.press(start); });
        await findByText('Then £6.99 a month', N);
        expect(alert).not.toHaveBeenCalled();
        alert.mockRestore();
    });

    it('sends the paywall experiment arm with the conversion', async () => {
        load.mockResolvedValue(catalogue({ student: null, arm: 'monthly_only' }));
        const { findByText, onFinish } = await renderStep();
        const start = await findByText('Start my free week');
        await act(async () => { fireEvent.press(start); });
        await waitFor(() => expect(onFinish).toHaveBeenCalled());
        expect(Analytics.subscriptionStarted).toHaveBeenCalledWith(expect.objectContaining({ arm: 'monthly_only', trigger: 'onboarding_offer' }));
    });
});

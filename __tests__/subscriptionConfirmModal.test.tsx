/**
 * SubscriptionConfirmModal — the "we spotted a recurring charge" card.
 *
 * Two things are worth locking down. The contract the dashboard depends on:
 * hidden (or with nothing detected) means nothing rendered, both dismiss paths
 * report a dismiss, and confirm saves the billing day and cycle the user
 * actually landed on rather than the ones it opened at. And the presentation:
 * this card auto-presents from detector state onto a screen that may still be
 * settling, which is exactly where a transparent native modal gets orphaned as
 * a tap-eating invisible window — so it must stay on components/ScreenOverlay,
 * and so must the billing-day picker that used to nest inside it.
 *
 * Nothing below touches the fade: it is timing-driven and would flake.
 */
process.env.TZ = 'UTC';
import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, render, within } from '@testing-library/react-native';

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
    fillTokens: (value: string, tokens: Record<string, string>) =>
        Object.entries(tokens).reduce((out, [k, v]) => out.split(k).join(v), value),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

// The overlay has its own suite; here it is a pass-through so the card's own
// behaviour is what the assertions see.
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
        visible ? <>{children}</> : null,
    useScreenOverlaySafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));

jest.mock('@react-native-community/datetimepicker', () => {
    const { View } = require('react-native');
    return { __esModule: true, default: View };
});

// The save itself talks to Supabase and schedules reminders; none of that is
// under test, only what the card hands it.
jest.mock('../lib/subscriptionDetector', () => ({
    confirmSubscription: jest.fn(() => Promise.resolve(true)),
}));

import { SubscriptionConfirmModal } from '../components/SubscriptionConfirmModal';
import { confirmSubscription } from '../lib/subscriptionDetector';
import { getNextBillingDate } from '../lib/nextBillingDate';
import { formatDayMonth } from '../lib/subscriptionPopup';
import type { DetectedSubscription } from '../lib/subscriptionDetector';

const SUB: DetectedSubscription = {
    merchant: 'Netflix',
    amount: 10.99,
    category: 'Entertainment',
    occurrences: 3,
    averageAmount: 10.99,
    lastSeen: '2026-09-01',
    estimatedBillingDay: 14,
    suggestedCycle: 'monthly',
};

type Overrides = Partial<{
    visible: boolean;
    subscription: DetectedSubscription | null;
    onConfirm: () => void;
    onDismiss: () => void;
}>;

function renderCard(overrides: Overrides = {}) {
    const props = {
        visible: true,
        subscription: SUB,
        currencySymbol: '£',
        currencyCode: 'GBP',
        onConfirm: jest.fn(),
        onDismiss: jest.fn(),
        ...overrides,
    };
    const utils = render(<SubscriptionConfirmModal {...props} />);
    return { ...utils, props };
}

describe('SubscriptionConfirmModal', () => {
    beforeEach(() => { jest.clearAllMocks(); });

    it('renders nothing while hidden', () => {
        const { queryByText, queryByTestId } = renderCard({ visible: false });
        expect(queryByText('Netflix')).toBeNull();
        expect(queryByTestId('subscription-confirm-submit')).toBeNull();
    });

    it('renders nothing when no subscription was detected', () => {
        const { queryByTestId } = renderCard({ subscription: null });
        expect(queryByTestId('subscription-confirm-submit')).toBeNull();
    });

    it('shows the detected charge: who, how much, how often, how many times', () => {
        const { getByText, queryByText } = renderCard();
        expect(getByText('Netflix')).toBeTruthy();
        expect(getByText('£10.99')).toBeTruthy();
        expect(getByText('every month')).toBeTruthy();
        expect(getByText('Paid 3 times in the last 2 months')).toBeTruthy();
        expect(getByText('Repeats')).toBeTruthy();
        expect(getByText('Monthly')).toBeTruthy();
        expect(getByText('Add to subscriptions')).toBeTruthy();
        // The old chrome is gone.
        expect(queryByText('Confirm Subscription')).toBeNull();
        expect(queryByText('Recurring charge detected')).toBeNull();
        expect(queryByText('Entertainment')).toBeNull();
    });

    it('on the billing day itself the sheet shows the date the save stores (next month)', () => {
        jest.useFakeTimers({
            now: new Date(2026, 9, 14, 10, 0),
            doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
        });
        try {
            const { getByTestId } = renderCard();
            const saved = getNextBillingDate(14, 'monthly'); // what confirmSubscription persists
            expect(saved.getMonth()).toBe(10);
            const row = getByTestId('subscription-confirm-day-trigger');
            expect(within(row).getByText(formatDayMonth(saved))).toBeTruthy();
            expect(within(row).getByText('14 Nov')).toBeTruthy();
        } finally {
            jest.useRealTimers();
        }
    });

    it('trial on saves the trial-end day as the billing day; trial off keeps the detected day', async () => {
        jest.useFakeTimers({
            now: new Date(2026, 8, 30, 10, 0), // trial defaults to +7 days = 7 Oct
            doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
        });
        try {
            const on = renderCard();
            fireEvent(on.getByTestId('subscription-confirm-trial-switch'), 'valueChange', true);
            await act(async () => { fireEvent.press(on.getByTestId('subscription-confirm-submit')); });
            const args = (confirmSubscription as jest.Mock).mock.calls[0];
            expect(args[3]).toBe(7);
            expect((args[5] as Date).getDate()).toBe(7);
            on.unmount();

            (confirmSubscription as jest.Mock).mockClear();
            const off = renderCard();
            await act(async () => { fireEvent.press(off.getByTestId('subscription-confirm-submit')); });
            expect((confirmSubscription as jest.Mock).mock.calls[0][3]).toBe(14);
        } finally {
            jest.useRealTimers();
        }
    });

    it('trial on hides the payment-day row entirely; off brings it back', () => {
        const { getByTestId, queryByTestId, queryByText } = renderCard();
        expect(queryByTestId('subscription-confirm-day-trigger')).toBeTruthy();
        fireEvent(getByTestId('subscription-confirm-trial-switch'), 'valueChange', true);
        expect(queryByTestId('subscription-confirm-day-trigger')).toBeNull();
        expect(queryByText('Next payment')).toBeNull();
        expect(queryByText('Payment day')).toBeNull();
        fireEvent(getByTestId('subscription-confirm-trial-switch'), 'valueChange', false);
        expect(queryByText('Next payment')).toBeTruthy();
    });

    it('monthly shows the next payment date, not an ordinal', () => {
        const { getByText, queryByText } = renderCard();
        expect(getByText('Next payment')).toBeTruthy();
        expect(queryByText('Payment day')).toBeNull();
        expect(queryByText('14th')).toBeNull();
    });

    it('dismisses on a backdrop tap', () => {
        const onDismiss = jest.fn();
        const { getByTestId } = renderCard({ onDismiss });
        fireEvent.press(getByTestId('subscription-confirm-backdrop'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('dismisses on "Not now", and saves nothing', () => {
        const onDismiss = jest.fn();
        const { getByTestId } = renderCard({ onDismiss });
        fireEvent.press(getByTestId('subscription-confirm-dismiss'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(confirmSubscription).not.toHaveBeenCalled();
    });

    it('confirms with the detected day and cycle when nothing is touched', async () => {
        const onConfirm = jest.fn();
        const { getByTestId } = renderCard({ onConfirm });
        await act(async () => { fireEvent.press(getByTestId('subscription-confirm-submit')); });
        expect(confirmSubscription).toHaveBeenCalledTimes(1);
        const [merchant, amount, category, day, cycle] =
            (confirmSubscription as jest.Mock).mock.calls[0];
        expect([merchant, amount, category, day, cycle])
            .toEqual(['Netflix', 10.99, 'Entertainment', 14, 'monthly']);
        expect(onConfirm).toHaveBeenCalledTimes(1);
    });

    it('keeps the cycle picker shut until it is asked for', () => {
        const { queryByTestId, getByTestId } = renderCard();
        expect(queryByTestId('subscription-cycle-option-yearly')).toBeNull();
        fireEvent.press(getByTestId('subscription-confirm-cycle-trigger'));
        expect(getByTestId('subscription-cycle-option-yearly')).toBeTruthy();
        expect(getByTestId('subscription-cycle-option-biweekly')).toBeTruthy();
    });

    it('confirms the cycle picked in the picker, not the detected one', async () => {
        const { getByTestId, queryByTestId, getByText } = renderCard();
        fireEvent.press(getByTestId('subscription-confirm-cycle-trigger'));
        fireEvent.press(getByTestId('subscription-cycle-option-yearly'));
        expect(queryByTestId('subscription-cycle-option-yearly')).toBeNull();
        expect(getByText('every year')).toBeTruthy();
        // Not monthly any more: the row reads "Payment day" with an ordinal.
        expect(getByText('Payment day')).toBeTruthy();
        expect(getByText('14th')).toBeTruthy();
        await act(async () => { fireEvent.press(getByTestId('subscription-confirm-submit')); });
        expect((confirmSubscription as jest.Mock).mock.calls[0][4]).toBe('yearly');
    });

    it('closes the cycle picker on its own backdrop without changing the cycle', async () => {
        const { getByTestId } = renderCard();
        fireEvent.press(getByTestId('subscription-confirm-cycle-trigger'));
        fireEvent.press(getByTestId('subscription-cycle-picker-backdrop'));
        await act(async () => { fireEvent.press(getByTestId('subscription-confirm-submit')); });
        expect((confirmSubscription as jest.Mock).mock.calls[0][4]).toBe('monthly');
    });

    it('free trial off: no Trial ends row; on: price reads Free and Trial ends appears', async () => {
        const { getByTestId, queryByText, getByText, queryByTestId } = renderCard();
        expect(queryByText('Trial ends')).toBeNull();
        expect(queryByText('Free')).toBeNull();
        fireEvent(getByTestId('subscription-confirm-trial-switch'), 'valueChange', true);
        expect(getByText('Free')).toBeTruthy();
        expect(queryByText('£10.99')).toBeNull();
        expect(getByText('Trial ends')).toBeTruthy();
        expect(getByText(/^until \d{1,2} \w{3}, then £10\.99 a month$/)).toBeTruthy();
        expect(getByTestId('subscription-confirm-trial-end-trigger')).toBeTruthy();
        await act(async () => { fireEvent.press(getByTestId('subscription-confirm-submit')); });
        const args = (confirmSubscription as jest.Mock).mock.calls[0];
        expect(args[5]).toBeInstanceOf(Date);
        expect(args[6]).toMatchObject({ isFreeTrial: true });
        // Switching back off drops the row again.
        fireEvent(getByTestId('subscription-confirm-trial-switch'), 'valueChange', false);
        expect(queryByTestId('subscription-confirm-trial-end-trigger')).toBeNull();
    });

    it('keeps the billing-day picker shut until it is asked for', () => {
        const { getByText, queryByText, getByTestId } = renderCard();
        expect(queryByText('Select Billing Day')).toBeNull();
        expect(queryByText('3rd')).toBeNull();
        fireEvent.press(getByTestId('subscription-confirm-day-trigger'));
        expect(getByText('Select Billing Day')).toBeTruthy();
        expect(getByTestId('subscription-day-option-3')).toBeTruthy();
    });

    it('confirms the billing day picked, and closes the picker on the pick', async () => {
        const { getByTestId, queryByText } = renderCard();
        fireEvent.press(getByTestId('subscription-confirm-day-trigger'));
        fireEvent.press(getByTestId('subscription-day-option-3'));
        expect(queryByText('Select Billing Day')).toBeNull();
        expect(getByTestId('subscription-confirm-day-trigger')).toBeTruthy();
        await act(async () => { fireEvent.press(getByTestId('subscription-confirm-submit')); });
        expect((confirmSubscription as jest.Mock).mock.calls[0][3]).toBe(3);
    });

    it('closes the picker on its own backdrop without changing the day', async () => {
        const { getByTestId } = renderCard();
        fireEvent.press(getByTestId('subscription-confirm-day-trigger'));
        fireEvent.press(getByTestId('subscription-day-picker-backdrop'));
        await act(async () => { fireEvent.press(getByTestId('subscription-confirm-submit')); });
        expect((confirmSubscription as jest.Mock).mock.calls[0][3]).toBe(14);
    });

    // Auto-presented from detector state onto a screen that may still be
    // settling — the exact window in which a transparent native modal is
    // orphaned as an invisible, tap-eating window.
    it('presents every surface (sheet and both pickers) through ScreenOverlay, never a transparent native modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'SubscriptionConfirmModal.tsx'),
            'utf8',
        );
        expect(src).not.toMatch(/<Modal\b/);
        expect(src.match(/<ScreenOverlay\b/g)).toHaveLength(3);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay double-pad.
        expect(src).not.toMatch(/useSafeAreaInsets/);
    });
});

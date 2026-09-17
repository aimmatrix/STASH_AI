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
import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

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
        expect(queryByText('Confirm Subscription')).toBeNull();
        expect(queryByTestId('subscription-confirm-submit')).toBeNull();
    });

    it('renders nothing when no subscription was detected', () => {
        const { queryByText } = renderCard({ subscription: null });
        expect(queryByText('Confirm Subscription')).toBeNull();
    });

    it('shows the detected charge: who, how much, how often it was seen', () => {
        const { getByText } = renderCard();
        expect(getByText('Confirm Subscription')).toBeTruthy();
        expect(getByText('Netflix')).toBeTruthy();
        expect(getByText('Entertainment')).toBeTruthy();
        expect(getByText('Seen 3× in the last 60 days')).toBeTruthy();
        // Seeded from the detector: 14th, monthly.
        expect(getByText('14th of each month')).toBeTruthy();
    });

    it('dismisses on a backdrop tap', () => {
        const onDismiss = jest.fn();
        const { getByTestId } = renderCard({ onDismiss });
        fireEvent.press(getByTestId('subscription-confirm-backdrop'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
    });

    it('dismisses on "Not Now", and saves nothing', () => {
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

    it('confirms the cycle the user switched to, not the detected one', async () => {
        const { getByTestId } = renderCard();
        fireEvent.press(getByTestId('subscription-confirm-cycle-yearly'));
        await act(async () => { fireEvent.press(getByTestId('subscription-confirm-submit')); });
        expect((confirmSubscription as jest.Mock).mock.calls[0][4]).toBe('yearly');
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
    it('presents both surfaces through ScreenOverlay, never a transparent native modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'SubscriptionConfirmModal.tsx'),
            'utf8',
        );
        expect(src).not.toMatch(/<Modal\b/);
        expect(src.match(/<ScreenOverlay\b/g)).toHaveLength(2);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay double-pad.
        expect(src).not.toMatch(/useSafeAreaInsets/);
    });
});

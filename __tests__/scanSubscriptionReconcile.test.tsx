/**
 * ScanSubscriptionReconcile — the one-at-a-time subscription prompt that stands
 * between a finished scan and the transactions actually being written.
 *
 * What is locked down is the contract the save step depends on, because every
 * path through this sheet ends in onComplete and the parent will not write the
 * scan until it fires: nothing to resolve renders nothing at all; each of the
 * two prompts offers its own decision; accepting one runs the matching action
 * and reports that merchant as handled so the save step skips its billing-date
 * auto-advance; declining reports nothing; and the ✕ cancels without saving.
 *
 * Also locked down is the presentation. This sheet appears on its own the
 * moment a 25-55s scan returns, i.e. possibly into a backgrounded app, which is
 * exactly where a transparent native modal becomes an invisible tap-eating
 * window. The entry fade is deliberately untested — it is timing-driven.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { TextInput as RNTextInput } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));
jest.mock('expo-haptics', () => ({ selectionAsync: jest.fn(() => Promise.resolve()) }));

// The overlay has its own suite; here it only has to be the thing being used.
jest.mock('../components/ScreenOverlay', () => {
    const { View } = jest.requireActual('react-native');
    return {
        ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
            visible ? <>{children}</> : null,
        OverlayKeyboardAvoidingView: View,
        useScreenOverlaySafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
    };
});

jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));

// No merchantHash: scan_subscription_* carry no merchant fingerprint (schema 2).
jest.mock('../lib/analytics', () => ({
    Analytics: {
        scanSubscriptionPromptShown: jest.fn(),
        scanSubscriptionAdded: jest.fn(),
        scanSubscriptionDateFixed: jest.fn(),
        scanSubscriptionDeclined: jest.fn(),
    },
}));

const mockAdd = jest.fn(async () => true);
const mockFix = jest.fn(async () => true);
jest.mock('../lib/scanSubscriptionActions', () => ({
    addSubscriptionFromScan: (...args: unknown[]) => mockAdd(...(args as [])),
    fixSubscriptionDate: (...args: unknown[]) => mockFix(...(args as [])),
}));

import { ScanSubscriptionReconcile, type ReconcileItem } from '../components/ScanSubscriptionReconcile';
import { Analytics } from '../lib/analytics';

const addItem = (over: Partial<ReconcileItem> = {}): ReconcileItem => ({
    key: 'r1',
    merchant: 'Netflix',
    amount: 10.99,
    category: 'Entertainment',
    dateISO: '2026-06-09',
    suggestedCycle: 'monthly',
    action: 'add',
    ...over,
});

const mismatchItem = (over: Partial<ReconcileItem> = {}): ReconcileItem => ({
    ...addItem({ key: 'r2', merchant: 'Spotify', amount: 11.99 }),
    action: 'mismatch',
    match: {
        id: 's1',
        merchant: 'Spotify',
        amount: 11.99,
        billing_day: 22,
        cycle: 'monthly',
        next_billing_date: '2026-07-22',
    },
    ...over,
});

function renderSheet(items: ReconcileItem[], over: { onComplete?: jest.Mock; onCancel?: jest.Mock } = {}) {
    const props = {
        items,
        currencySymbol: '£',
        onComplete: over.onComplete ?? jest.fn(),
        onCancel: over.onCancel ?? jest.fn(),
    };
    return { ...render(<ScanSubscriptionReconcile {...props} />), props };
}

/** The sheet awaits a promise before advancing; let it land inside act(). */
const settle = async () => { await act(async () => { await Promise.resolve(); }); };

describe('ScanSubscriptionReconcile', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockAdd.mockResolvedValue(true);
        mockFix.mockResolvedValue(true);
    });

    it('renders nothing when there is nothing to resolve', () => {
        renderSheet([]);
        expect(screen.queryByText('Add as subscription')).toBeNull();
        expect(screen.queryByText('Skip all')).toBeNull();
    });

    it('shows the charge and the add prompt for an untracked subscription', () => {
        renderSheet([addItem()]);
        expect(screen.getByText('Netflix')).toBeTruthy();
        expect(screen.getByText('−£10.99')).toBeTruthy();
        expect(screen.getByText('Charged 9 Jun')).toBeTruthy();
        expect(screen.getByText('Add as subscription')).toBeTruthy();
        // One item needs no counter, and no "skip the rest" escape hatch.
        expect(screen.queryByText('Skip all')).toBeNull();
    });

    it('cancels without completing when the ✕ is tapped', () => {
        const onCancel = jest.fn();
        const onComplete = jest.fn();
        renderSheet([addItem()], { onCancel, onComplete });
        fireEvent.press(screen.getByLabelText('Close subscription prompts'));
        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(onComplete).not.toHaveBeenCalled();
    });

    it('adds the subscription on the chosen cycle and reports it as handled', async () => {
        const onComplete = jest.fn();
        renderSheet([addItem()], { onComplete });
        fireEvent.press(screen.getByText('Yearly'));
        fireEvent.press(screen.getByText('Add as subscription'));
        await settle();
        expect(mockAdd).toHaveBeenCalledWith(
            expect.objectContaining({ merchant: 'Netflix', amount: 10.99, dateISO: '2026-06-09' }),
            undefined,
            'yearly',
        );
        expect(onComplete).toHaveBeenCalledWith(['netflix']);
    });

    it('declining leaves the merchant unhandled and touches nothing', async () => {
        const onComplete = jest.fn();
        renderSheet([addItem()], { onComplete });
        fireEvent.press(screen.getByText('Not a subscription'));
        await settle();
        expect(mockAdd).not.toHaveBeenCalled();
        expect(onComplete).toHaveBeenCalledWith([]);
    });

    it('walks each item in turn before completing', async () => {
        const onComplete = jest.fn();
        renderSheet([addItem(), addItem({ key: 'r9', merchant: 'Duolingo' })], { onComplete });
        expect(screen.getByText('1 of 2')).toBeTruthy();
        fireEvent.press(screen.getByText('Not a subscription'));
        await settle();
        expect(onComplete).not.toHaveBeenCalled();
        expect(screen.getByText('Duolingo')).toBeTruthy();
        expect(screen.getByText('2 of 2')).toBeTruthy();
    });

    it('skips the whole queue on "Skip all"', () => {
        const onComplete = jest.fn();
        renderSheet([addItem(), addItem({ key: 'r9', merchant: 'Duolingo' })], { onComplete });
        fireEvent.press(screen.getByText('Skip all'));
        expect(mockAdd).not.toHaveBeenCalled();
        expect(onComplete).toHaveBeenCalledWith([]);
    });

    it('offers the saved date against the scanned one on a mismatch, and fixes it', async () => {
        const onComplete = jest.fn();
        renderSheet([mismatchItem()], { onComplete });
        expect(screen.getByText(/billing on the 22nd/)).toBeTruthy();
        fireEvent.press(screen.getByText('Wrong date — fix it to 9 Jun'));
        await settle();
        expect(mockFix).toHaveBeenCalledWith(expect.objectContaining({ id: 's1' }), '2026-06-09');
        expect(onComplete).toHaveBeenCalledWith(['spotify']);
    });

    it('sends only the cycle and source on every scan_subscription_* event: no merchant, no hash', async () => {
        renderSheet([addItem(), mismatchItem()]);
        fireEvent.press(screen.getByText('Add as subscription'));
        await settle();
        fireEvent.press(screen.getByText('Wrong date — fix it to 9 Jun'));
        await settle();
        const calls = [
            ...jest.mocked(Analytics.scanSubscriptionPromptShown).mock.calls,
            ...jest.mocked(Analytics.scanSubscriptionAdded).mock.calls,
            ...jest.mocked(Analytics.scanSubscriptionDateFixed).mock.calls,
        ];
        expect(jest.mocked(Analytics.scanSubscriptionAdded)).toHaveBeenCalledWith({ cycle: 'monthly', source: 'scan' });
        expect(jest.mocked(Analytics.scanSubscriptionDateFixed)).toHaveBeenCalledTimes(1);
        expect(calls.length).toBeGreaterThanOrEqual(4);
        for (const [props] of calls) {
            expect(Object.keys(props as object).sort()).toEqual(['cycle', 'source']);
        }
        expect(JSON.stringify(calls)).not.toMatch(/Netflix|Spotify|hash/i);
    });

    it('adds a differently-named subscription when the charge is a different one', async () => {
        const onComplete = jest.fn();
        renderSheet([mismatchItem()], { onComplete });
        fireEvent.press(screen.getByText('It’s a different subscription'));
        const input = screen.UNSAFE_getAllByType(RNTextInput)[0];
        fireEvent.changeText(input, 'Spotify Family');
        fireEvent.press(screen.getByText('Add separate subscription'));
        await settle();
        expect(mockFix).not.toHaveBeenCalled();
        expect(mockAdd).toHaveBeenCalledWith(expect.anything(), 'Spotify Family', 'monthly');
        expect(onComplete).toHaveBeenCalledWith(['spotify']);
    });

    it('surfaces a name clash instead of completing', async () => {
        const onComplete = jest.fn();
        mockAdd.mockResolvedValue(false);
        renderSheet([mismatchItem()], { onComplete });
        fireEvent.press(screen.getByText('It’s a different subscription'));
        fireEvent.changeText(screen.UNSAFE_getAllByType(RNTextInput)[0], 'Spotify');
        fireEvent.press(screen.getByText('Add separate subscription'));
        await settle();
        expect(screen.getByText(/already track a subscription with that name/)).toBeTruthy();
        expect(onComplete).not.toHaveBeenCalled();
    });

    // It auto-presents the instant a long scan returns — possibly into a
    // backgrounded app, which is where a transparent native modal is orphaned
    // as a tap-eating invisible window.
    it('is presented through ScreenOverlay, never a transparent native Modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'ScanSubscriptionReconcile.tsx'),
            'utf8',
        );
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay double-pad the sheet.
        expect(src).not.toMatch(/useSafeAreaInsets/);
    });
});

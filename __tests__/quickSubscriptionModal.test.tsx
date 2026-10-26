/**
 * QuickSubscriptionModal — the root-mounted subscription / BNPL logger.
 *
 * What is locked down: hidden means nothing rendered (it sits mounted for the
 * whole session, so an idle render that leaves a full-size view behind is a
 * real freeze risk); the form refuses to save an entry that would land bad
 * data; a good entry is handed to confirmSubscription with the values the user
 * chose; and the sheet is presented through components/ScreenOverlay rather
 * than a transparent native Modal, which at its trigger points — a Siri App
 * Intent and the `stashai://quick-subscription` deep link, both able to fire
 * at cold start — is the invisible-window freeze class.
 *
 * The overlay is NOT stubbed: rendering through the real one is what proves
 * `visible={false}` leaves nothing mounted to swallow taps.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { Alert, TextInput as RNTextInput, Switch } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.mock('@react-native-community/datetimepicker', () => 'DateTimePicker');
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(() => Promise.resolve()),
    selectionAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));
jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));
jest.mock('../components/FeatureNudgeCard', () => ({ FeatureNudgeCard: () => null }));
jest.mock('../components/SiriShortcutSetupSheet', () => ({ SiriShortcutSetupSheet: () => null }));
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
jest.mock('../context/CurrencyContext', () => ({
    useCurrency: () => ({ currencySymbol: '£', currencyCode: 'GBP' }),
}));
jest.mock('../hooks/useFeatureNudge', () => ({
    useFeatureNudge: () => ({ visible: false, markActed: jest.fn(), dismiss: jest.fn() }),
}));
jest.mock('../lib/featureNudges', () => ({ NUDGE_KEYS: { siriQuickExpense: 'siri' } }));
jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/analytics', () => ({ Analytics: { bnplMarked: jest.fn() } }));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));
jest.mock('../lib/cache/persistentCache', () => ({
    invalidate: jest.fn(async () => {}),
    buildKey: (...parts: string[]) => parts.join(':'),
}));

const mockConfirmSubscription = jest.fn();
const mockNoteReturn = jest.fn();
jest.mock('../lib/access/accessNotes', () => ({ noteReturnAction: (...a: unknown[]) => mockNoteReturn(...a) }));
jest.mock('../lib/subscriptionDetector', () => ({
    confirmSubscription: (...args: unknown[]) => mockConfirmSubscription(...args),
}));

import { QuickSubscriptionModal } from '../components/QuickSubscriptionModal';
import { Analytics } from '../lib/analytics';

const nameInput = () => screen.UNSAFE_getAllByType(RNTextInput)[0];
const amountInput = () =>
    screen.UNSAFE_getAllByType(RNTextInput).find((i) => i.props.keyboardType === 'decimal-pad')!;
const save = () => screen.getByText('Add Subscription');

function renderSheet(overrides: Partial<React.ComponentProps<typeof QuickSubscriptionModal>> = {}) {
    const props = { visible: true, onClose: jest.fn(), ...overrides };
    return { ...render(<QuickSubscriptionModal {...props} />), props };
}

/** Press save and let the optimistic close + background write settle. */
async function pressSave() {
    await act(async () => {
        fireEvent.press(save());
        await Promise.resolve();
    });
}

beforeEach(() => {
    jest.clearAllMocks();
    mockConfirmSubscription.mockResolvedValue(true);
    jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});

afterEach(() => {
    jest.restoreAllMocks();
});

describe('QuickSubscriptionModal', () => {
    it('renders nothing while hidden — no overlay left to eat taps', () => {
        const { toJSON } = renderSheet({ visible: false });
        expect(toJSON()).toBeNull();
    });

    it('opens on an empty form', () => {
        renderSheet();
        expect(screen.getByText('Quick Subscription')).toBeTruthy();
        expect(nameInput().props.value).toBe('');
        expect(amountInput().props.value).toBe('');
    });

    it('refuses to save without a name', async () => {
        renderSheet();
        fireEvent.changeText(amountInput(), '9.99');
        await pressSave();
        expect(mockConfirmSubscription).not.toHaveBeenCalled();
        expect(Alert.alert).toHaveBeenCalledWith('Missing Name', expect.any(String));
    });

    it('refuses to save a zero or unparseable amount', async () => {
        renderSheet();
        fireEvent.changeText(nameInput(), 'Netflix');
        fireEvent.changeText(amountInput(), '0');
        await pressSave();
        expect(mockConfirmSubscription).not.toHaveBeenCalled();
        expect(Alert.alert).toHaveBeenCalledWith('Invalid Amount', expect.any(String));
    });

    it('saves the name, amount, category and cycle the user chose', async () => {
        const onClose = jest.fn();
        renderSheet({ onClose });
        fireEvent.changeText(nameInput(), '  Netflix  ');
        fireEvent.changeText(amountInput(), '9.99');
        fireEvent.press(screen.getByText('Yearly'));
        await pressSave();

        expect(mockConfirmSubscription).toHaveBeenCalledTimes(1);
        const [merchant, amount, category, , cycle] = mockConfirmSubscription.mock.calls[0];
        expect(merchant).toBe('Netflix'); // trimmed
        expect(amount).toBeCloseTo(9.99);
        expect(category).toBe('Subscriptions');
        expect(cycle).toBe('yearly');
        // Optimistic: the sheet closes before the write resolves.
        expect(onClose).toHaveBeenCalled();
        // A bill set up is the pilot's bill_reviewed return, noted after the write landed.
        expect(mockNoteReturn).toHaveBeenCalledWith('u1', 'bill_reviewed');
    });

    it('a bill that failed to save is not a meaningful return', async () => {
        mockConfirmSubscription.mockResolvedValue(false);
        renderSheet();
        fireEvent.changeText(nameInput(), 'Netflix');
        fireEvent.changeText(amountInput(), '9.99');
        await pressSave();
        expect(mockConfirmSubscription).toHaveBeenCalledTimes(1);
        expect(mockNoteReturn).not.toHaveBeenCalled();
    });

    it('refuses a BNPL plan with no installment count', async () => {
        renderSheet();
        fireEvent.changeText(nameInput(), 'Klarna sofa');
        fireEvent.changeText(amountInput(), '50');
        // Two switches on the form, in source order: free trial, then BNPL.
        const [, bnplSwitch] = screen.UNSAFE_getAllByType(Switch);
        fireEvent(bnplSwitch, 'valueChange', true);
        await pressSave();
        expect(mockConfirmSubscription).not.toHaveBeenCalled();
        expect(Alert.alert).toHaveBeenCalledWith('How many payments?', expect.any(String));
    });

    it('a saved BNPL plan reports whether a provider was named, never the name', async () => {
        renderSheet();
        fireEvent.changeText(nameInput(), 'Klarna sofa');
        fireEvent.changeText(amountInput(), '50');
        const [, bnplSwitch] = screen.UNSAFE_getAllByType(Switch);
        fireEvent(bnplSwitch, 'valueChange', true);
        fireEvent.changeText(screen.getByPlaceholderText('BNPL provider (optional)'), '  Klarna  ');
        fireEvent.changeText(screen.getByPlaceholderText('Number of payments (e.g. 4)'), '4');
        await pressSave();
        await act(async () => { await Promise.resolve(); });

        expect(mockConfirmSubscription).toHaveBeenCalledTimes(1);
        expect(Analytics.bnplMarked).toHaveBeenCalledWith({ has_provider: true });
        expect(JSON.stringify(jest.mocked(Analytics.bnplMarked).mock.calls)).not.toContain('Klarna');
        expect(Alert.alert).not.toHaveBeenCalled();
    });

    it('a BNPL plan with no provider sends has_provider: false', async () => {
        renderSheet();
        fireEvent.changeText(nameInput(), 'Sofa');
        fireEvent.changeText(amountInput(), '50');
        const [, bnplSwitch] = screen.UNSAFE_getAllByType(Switch);
        fireEvent(bnplSwitch, 'valueChange', true);
        fireEvent.changeText(screen.getByPlaceholderText('Number of payments (e.g. 4)'), '3');
        await pressSave();
        await act(async () => { await Promise.resolve(); });
        expect(Analytics.bnplMarked).toHaveBeenCalledWith({ has_provider: false });
    });

    it('clears the form when it is re-opened', async () => {
        const { rerender, props } = renderSheet();
        fireEvent.changeText(nameInput(), 'Spotify');
        rerender(<QuickSubscriptionModal {...props} visible={false} />);
        rerender(<QuickSubscriptionModal {...props} visible />);
        expect(nameInput().props.value).toBe('');
    });

    it('closes on the X without saving anything', () => {
        const onClose = jest.fn();
        renderSheet({ onClose });
        fireEvent.changeText(nameInput(), 'Spotify');
        fireEvent.press(screen.getByTestId('quick-subscription-close'));
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(mockConfirmSubscription).not.toHaveBeenCalled();
    });

    // Reached from a Siri App Intent and a `stashai://quick-subscription` deep
    // link, both of which can fire at cold start while the splash and the Face
    // ID gate are still up — exactly where a transparent native Modal gets
    // orphaned as a tap-eating invisible window.
    it('is presented through ScreenOverlay, never a transparent native Modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'QuickSubscriptionModal.tsx'),
            'utf8',
        );
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay double-pad the sheet.
        expect(src).not.toMatch(/useSafeAreaInsets/);
        // RN's KeyboardAvoidingView measures itself parent-relative; inside an
        // overlay it needs the overlay's own window offset added.
        expect(src).not.toMatch(/<KeyboardAvoidingView\b/);
    });
});

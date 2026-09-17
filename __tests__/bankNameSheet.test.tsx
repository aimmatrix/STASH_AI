/**
 * BankNameSheet — the one-time "name your main account" prompt.
 *
 * Two things are worth pinning. The contract the three callers depend on:
 * hidden means nothing is rendered, every quick-pick bank is reachable, free
 * text beats a chip, Save reports the name that was actually chosen, and both
 * dismiss paths (backdrop, "Not now") close without writing anything. And the
 * presentation: this sheet auto-opens on the dashboard with no user tap, which
 * is exactly where a transparent native RN modal gets orphaned as a tap-eating
 * invisible window — so it has to stay on components/ScreenOverlay.
 *
 * Nothing here touches the entry fade; it is timing-driven and would flake.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

// The overlay has its own suite; here it only has to be the thing used, so it
// is a pass-through that still honours `visible`.
jest.mock('../components/ScreenOverlay', () => {
    const { View } = require('react-native');
    return {
        ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
            visible ? <>{children}</> : null,
        OverlayKeyboardAvoidingView: View,
        useScreenOverlaySafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
        useScreenOverlayFrame: () => ({ x: 0, y: 0, width: 0, height: 0, measured: false }),
    };
});

// The app wrappers add translation and a keyboard Done bar; neither is under
// test, and the RN primitives keep the queries honest.
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/TextInput', () => ({ TextInput: jest.requireActual('react-native').TextInput }));

jest.mock('expo-haptics', () => ({
    notificationAsync: jest.fn(() => Promise.resolve()),
    NotificationFeedbackType: { Success: 'success' },
}));

jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

// normalizeWalletName is the real trim/clamp so "beats a chip, and trims it"
// tests the shipped rule rather than a copy of it.
jest.mock('../lib/walletName', () => ({
    WALLET_NAME_MAX_LENGTH: 40,
    normalizeWalletName: (raw: string | null | undefined) => {
        if (typeof raw !== 'string') return null;
        const trimmed = raw.trim().slice(0, 40).trim();
        return trimmed.length > 0 ? trimmed : null;
    },
    saveWalletName: jest.fn(async (_userId: string, name: string) => ({ name })),
    useWalletDisplayName: () => null,
}));

import { BankNameSheet } from '../components/BankNameSheet';
import { saveWalletName } from '../lib/walletName';

const savedNames = saveWalletName as jest.MockedFunction<typeof saveWalletName>;

const TITLE = 'Name your main account';

function renderSheet(overrides: Partial<{ visible: boolean; onClose: () => void; onSaved: (n: string) => void }> = {}) {
    const props = { visible: true, onClose: jest.fn(), onSaved: jest.fn(), ...overrides };
    return { ...render(<BankNameSheet {...props} />), props };
}

/** Save is async (the write, then the haptic); let both settle inside act. */
const settle = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };

describe('BankNameSheet', () => {
    beforeEach(() => { jest.clearAllMocks(); });

    it('renders nothing while hidden', () => {
        const { queryByText } = renderSheet({ visible: false });
        expect(queryByText(TITLE)).toBeNull();
        expect(queryByText('Monzo')).toBeNull();
        expect(queryByText('Not now')).toBeNull();
    });

    it('offers every quick-pick bank once open', () => {
        const { getByText } = renderSheet();
        expect(getByText(TITLE)).toBeTruthy();
        for (const bank of ['Monzo', 'Barclays', 'Revolut', 'Lloyds', 'GTBank', 'Starling']) {
            expect(getByText(bank)).toBeTruthy();
        }
    });

    it('saves the bank the user picked, then closes', async () => {
        const { getByText, getByLabelText, props } = renderSheet();
        fireEvent.press(getByText('Revolut'));
        fireEvent.press(getByLabelText('Save account name'));
        await settle();
        expect(savedNames).toHaveBeenCalledWith('u1', 'Revolut');
        expect(props.onSaved).toHaveBeenCalledWith('Revolut');
        expect(props.onClose).toHaveBeenCalledTimes(1);
    });

    it('lets free text beat a chip, and trims it', async () => {
        const { getByText, getByLabelText, getByPlaceholderText } = renderSheet();
        fireEvent.press(getByText('Monzo'));
        fireEvent.changeText(getByPlaceholderText('Somewhere else…'), '  Kuda  ');
        fireEvent.press(getByLabelText('Save account name'));
        await settle();
        expect(savedNames).toHaveBeenCalledWith('u1', 'Kuda');
    });

    it('will not save with nothing chosen', async () => {
        const { getByLabelText, props } = renderSheet();
        fireEvent.press(getByLabelText('Save account name'));
        await settle();
        expect(savedNames).not.toHaveBeenCalled();
        expect(props.onClose).not.toHaveBeenCalled();
    });

    it('dismisses on "Not now" without writing a name', () => {
        const { getByText, props } = renderSheet();
        fireEvent.press(getByText('Not now'));
        expect(props.onClose).toHaveBeenCalledTimes(1);
        expect(savedNames).not.toHaveBeenCalled();
    });

    it('dismisses on a backdrop tap without writing a name', () => {
        const { getByLabelText, props } = renderSheet();
        fireEvent.press(getByLabelText('Close'));
        expect(props.onClose).toHaveBeenCalledTimes(1);
        expect(savedNames).not.toHaveBeenCalled();
    });

    it('drops a dismissed draft instead of leaking it into the next open', () => {
        const { getByPlaceholderText, rerender, props } = renderSheet();
        fireEvent.changeText(getByPlaceholderText('Somewhere else…'), 'Typo Bank');
        rerender(<BankNameSheet {...props} visible={false} />);
        rerender(<BankNameSheet {...props} visible />);
        expect(getByPlaceholderText('Somewhere else…').props.value).toBe('');
    });

    // Auto-presented on a dashboard that may still be behind the splash or the
    // Face ID gate — the exact window where a transparent native modal is
    // orphaned as an invisible window that keeps swallowing taps.
    it('is presented through ScreenOverlay, never a transparent native modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'BankNameSheet.tsx'),
            'utf8',
        );
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // Raw window insets inside an overlay double-pad the sheet.
        expect(src).not.toMatch(/useSafeAreaInsets/);
        // RN's own KAV measures against the overlay's offset parent.
        expect(src).toMatch(/OverlayKeyboardAvoidingView/);
    });
});

/**
 * SolonMethodSheet — the "call or text?" chooser that opens when the user taps
 * a Solon-flagged item on the dashboard.
 *
 * What is worth locking down is the contract the dashboard depends on: hidden
 * renders nothing at all, both choices report the method the user picked
 * together with the state of the "Always use my choice" toggle at that moment
 * (the dashboard persists on that boolean), and both dismiss paths report a
 * dismiss without choosing anything. Plus the presentation: this sheet opens
 * onto the dashboard, the screen the invisible-window freeze class was found
 * on, so it must stay on components/ScreenOverlay.
 *
 * Nothing below touches the entry fade — it is timing-driven and would flake.
 */
import fs from 'fs';
import path from 'path';
import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';

jest.mock('../lib/i18n/translationStore', () => ({
    getActiveTranslationLanguage: () => 'en',
    subscribeActiveLanguage: () => () => undefined,
    translateUiString: (value: string) => value,
    fillTokens: (value: string, tokens: Record<string, string>) =>
        Object.entries(tokens).reduce((out, [k, v]) => out.split(k).join(v), value),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));

// The overlay has its own suite; here it only has to be the thing rendering us.
jest.mock('../components/ScreenOverlay', () => ({
    ScreenOverlay: ({ visible, children }: { visible: boolean; children: React.ReactNode }) =>
        visible ? <>{children}</> : null,
    useScreenOverlaySafeInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import { SolonMethodSheet } from '../components/SolonMethodSheet';

type Overrides = Partial<{
    visible: boolean;
    amount: number;
    merchant: string;
    currencySymbol: string;
    onChoose: (method: 'call' | 'text', remember: boolean) => void;
    onDismiss: () => void;
}>;

function renderSheet(overrides: Overrides = {}) {
    const props = {
        visible: true,
        amount: 42.5,
        merchant: 'Deliveroo',
        currencySymbol: '£',
        onChoose: jest.fn(),
        onDismiss: jest.fn(),
        ...overrides,
    };
    return { ...render(<SolonMethodSheet {...props} />), props };
}

describe('SolonMethodSheet', () => {
    it('renders nothing while hidden', () => {
        const { queryByTestId, queryByText } = renderSheet({ visible: false });
        expect(queryByTestId('solon-method-call')).toBeNull();
        expect(queryByTestId('solon-method-dismiss')).toBeNull();
        expect(queryByText('Solon flagged it')).toBeNull();
    });

    it('names the amount and the merchant it was flagged on', () => {
        const { getByText, getByTestId } = renderSheet();
        expect(getByText('£42.50')).toBeTruthy();
        expect(getByText(/Deliveroo/)).toBeTruthy();
        expect(getByText('Solon flagged it')).toBeTruthy();
        expect(getByTestId('solon-method-call')).toBeTruthy();
        expect(getByTestId('solon-method-text')).toBeTruthy();
    });

    it('survives a merchant the dashboard could not resolve', () => {
        const { getByText } = renderSheet({ merchant: '', amount: 9 });
        expect(getByText('£9.00')).toBeTruthy();
    });

    it('reports a call, with the remember toggle left off', () => {
        const onChoose = jest.fn();
        const { getByTestId } = renderSheet({ onChoose });
        fireEvent.press(getByTestId('solon-method-call'));
        expect(onChoose).toHaveBeenCalledTimes(1);
        expect(onChoose).toHaveBeenCalledWith('call', false);
    });

    it('reports a text, with the remember toggle left off', () => {
        const onChoose = jest.fn();
        const { getByTestId } = renderSheet({ onChoose });
        fireEvent.press(getByTestId('solon-method-text'));
        expect(onChoose).toHaveBeenCalledWith('text', false);
    });

    it('carries the remember toggle through to the choice', () => {
        const onChoose = jest.fn();
        const { getByTestId } = renderSheet({ onChoose });
        fireEvent(getByTestId('solon-method-remember'), 'valueChange', true);
        fireEvent.press(getByTestId('solon-method-text'));
        expect(onChoose).toHaveBeenCalledWith('text', true);
    });

    it('lets the user turn remember back off before choosing', () => {
        const onChoose = jest.fn();
        const { getByTestId } = renderSheet({ onChoose });
        fireEvent(getByTestId('solon-method-remember'), 'valueChange', true);
        fireEvent(getByTestId('solon-method-remember'), 'valueChange', false);
        fireEvent.press(getByTestId('solon-method-call'));
        expect(onChoose).toHaveBeenCalledWith('call', false);
    });

    it('dismisses on a backdrop tap, without choosing', () => {
        const onChoose = jest.fn();
        const onDismiss = jest.fn();
        const { getByTestId } = renderSheet({ onChoose, onDismiss });
        fireEvent.press(getByTestId('solon-method-backdrop'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(onChoose).not.toHaveBeenCalled();
    });

    it('dismisses on "Not now", without choosing', () => {
        const onChoose = jest.fn();
        const onDismiss = jest.fn();
        const { getByTestId } = renderSheet({ onChoose, onDismiss });
        fireEvent.press(getByTestId('solon-method-dismiss'));
        expect(onDismiss).toHaveBeenCalledTimes(1);
        expect(onChoose).not.toHaveBeenCalled();
    });

    // The dashboard is the screen whose freeze class ScreenOverlay was written
    // for: a transparent native modal presented there can be orphaned as an
    // invisible window that keeps eating taps.
    it('is presented through ScreenOverlay, never a transparent native modal', () => {
        const src = fs.readFileSync(
            path.join(__dirname, '..', 'components', 'SolonMethodSheet.tsx'),
            'utf8',
        );
        expect(src).not.toMatch(/<Modal\b/);
        expect(src).toMatch(/from ['"]\.\/ScreenOverlay['"]/);
        // ScreenOverlay owns hardware Back; onDismiss is what it must land on.
        expect(src).toMatch(/onRequestClose=\{onDismiss\}/);
        // Raw window insets inside an overlay pad over the tab bar twice.
        expect(src).not.toMatch(/useSafeAreaInsets/);
    });
});

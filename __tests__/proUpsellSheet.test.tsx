/**
 * The Pro sheet: the button opens the shared paywall with the feature's
 * trigger, the quiet link closes the sheet and runs the free way to finish
 * the job, and every sheet key has copy.
 */
import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';

const mockOpenPaywall = jest.fn();
jest.mock('../context/ProStatusContext', () => ({
    useProStatus: () => ({ viewerIsPro: false, proStatusLoading: false, openPaywall: mockOpenPaywall, refreshProStatus: jest.fn() }),
}));
jest.mock('../hooks/useProOffer', () => ({
    useProOffer: () => ({ price: '£44.99', period: 'year', trialDays: 7 }),
}));
jest.mock('../lib/analytics', () => ({ Analytics: { proGateViewed: jest.fn() } }));
jest.mock('lucide-react-native', () => {
    const { View } = require('react-native');
    return new Proxy({}, { get: () => View });
});
jest.mock('react-native-safe-area-context', () => ({
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import { useProUpsellSheet } from '../components/ProUpsellSheet';
import { PRO_UPSELL_SHEETS, type ProUpsellSheetKey } from '../lib/proUpsell';
import { Analytics } from '../lib/analytics';
import { PAYWALL_REASON_TRANSLATIONS } from '../constants/i18n/paywallReasonStrings';
import { PRO_UPSELL_TRANSLATIONS } from '../constants/i18n/proUpsellStrings';

let sheet: ReturnType<typeof useProUpsellSheet>;
function Host({ onUpgrade }: { onUpgrade?: (trigger: string) => void }) {
    sheet = useProUpsellSheet({ onUpgrade });
    return <>{<Text>screen</Text>}{sheet.element}</>;
}

beforeEach(() => jest.clearAllMocks());

it('renders nothing until opened', () => {
    const { queryByTestId } = render(<Host />);
    expect(queryByTestId('pro-upsell-sheet')).toBeNull();
});

it('opens the paywall with the feature trigger and closes itself', () => {
    const { getByTestId, getByText, queryByTestId } = render(<Host />);
    act(() => sheet.open('splitReceipt'));
    expect(getByText('Let the AI split the receipt')).toBeTruthy();
    expect(getByText('Try Pro free for 7 days')).toBeTruthy();
    expect(getByText('Then £44.99 a year. Cancel anytime.')).toBeTruthy();
    expect(Analytics.proGateViewed).toHaveBeenCalledWith({ gated_feature: 'scanReceipt' });
    fireEvent.press(getByTestId('pro-upsell-sheet-upgrade'));
    expect(mockOpenPaywall).toHaveBeenCalledWith('scanReceipt');
    expect(queryByTestId('pro-upsell-sheet')).toBeNull();
});

it('runs the free fallback from the quiet link, without the paywall', () => {
    const onFallback = jest.fn();
    const { getByTestId, getByText, queryByTestId } = render(<Host />);
    act(() => sheet.open('splitReceipt', { onFallback }));
    expect(getByText('Split it by hand')).toBeTruthy();
    fireEvent.press(getByTestId('pro-upsell-sheet-fallback'));
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(mockOpenPaywall).not.toHaveBeenCalled();
    expect(queryByTestId('pro-upsell-sheet')).toBeNull();
});

it("opens the screen's own paywall when it passes one", () => {
    const onUpgrade = jest.fn();
    const { getByTestId } = render(<Host onUpgrade={onUpgrade} />);
    act(() => sheet.open('statementScan'));
    expect(sheet.visible).toBe(true);
    fireEvent.press(getByTestId('pro-upsell-sheet-upgrade'));
    expect(onUpgrade).toHaveBeenCalledWith('statementScan');
    expect(mockOpenPaywall).not.toHaveBeenCalled();
});

it('closes on a backdrop tap', () => {
    const { getByTestId, queryByTestId } = render(<Host />);
    act(() => sheet.open('nearbyRecommendations'));
    fireEvent.press(getByTestId('pro-upsell-sheet-backdrop'));
    expect(queryByTestId('pro-upsell-sheet')).toBeNull();
});

it('has title, body and link copy for every key', () => {
    for (const key of Object.keys(PRO_UPSELL_SHEETS) as ProUpsellSheetKey[]) {
        const c = PRO_UPSELL_SHEETS[key];
        expect(c.title && c.body && c.fallbackLabel && c.trigger).toBeTruthy();
    }
});

// Review 2026-10-14: the neutral scan sheet (free-scan count unknown) reuses
// strings that are already translated, so it adds no new i18n source and never
// claims the scans were used.
it('scanReceiptsUnknown is neutral and fully translated in every language', () => {
    const c = PRO_UPSELL_SHEETS.scanReceiptsUnknown;
    expect(`${c.title} ${c.body}`).not.toMatch(/used/i);
    expect(c.trigger).toBe(PRO_UPSELL_SHEETS.scanReceipts.trigger);
    for (const code of ['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const) {
        expect(PAYWALL_REASON_TRANSLATIONS[code]?.[c.title]).toBeTruthy();
        expect(PRO_UPSELL_TRANSLATIONS[code]?.[c.body]).toBeTruthy();
        expect(PRO_UPSELL_TRANSLATIONS[code]?.[c.fallbackLabel]).toBeTruthy();
    }
});

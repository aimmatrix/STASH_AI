/**
 * The promo-end offer screen (app/promo-offer.tsx): shows the offer only to an
 * account it applies to, opens the App Store from its one button, and falls
 * back to the plain paywall for anyone else.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import PromoOfferScreen from '../app/promo-offer';
import { PROMO_ALL_PRO_END } from '../lib/promo';

const mockLoadPromoOffer = jest.fn();
const mockLoadEligibility = jest.fn();
const mockOpenPromoOffer = jest.fn();
const mockDismissModal = jest.fn();
const mockOpenPaywall = jest.fn();
const mockTrack = jest.fn();

jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({ source: 'banner' }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ openPaywall: mockOpenPaywall }) }));
jest.mock('../lib/analytics', () => ({ track: (...args: unknown[]) => mockTrack(...args) }));
jest.mock('../lib/navigation', () => ({ dismissModal: () => mockDismissModal() }));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    fillTokens: (t: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), t),
    getActiveTranslationLanguage: () => 'en',
}));
jest.mock('../lib/promoOffer', () => ({
    loadPromoOffer: () => mockLoadPromoOffer(),
    loadPromoOfferEligibility: () => mockLoadEligibility(),
    openPromoOffer: (...args: unknown[]) => mockOpenPromoOffer(...args),
}));

const D = 86_400_000;
const END = PROMO_ALL_PRO_END.getTime();
const OFFER = {
    code: 'STAYWITHSTASH',
    endsAt: new Date('2026-10-15T22:59:59Z'),
    priceString: '£3.99',
    renewalPriceString: '£6.99',
};
const PROMO_USER = {
    customerInfo: { entitlements: { active: {} } },
    accountCreatedAt: new Date(END - 60 * D),
    openEndedPro: false,
    grantedProUntil: null,
};

beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now: END + 2 * D, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    mockLoadPromoOffer.mockResolvedValue(OFFER);
    mockLoadEligibility.mockResolvedValue(PROMO_USER);
    mockOpenPromoOffer.mockResolvedValue(undefined);
});
afterEach(() => jest.useRealTimers());

async function renderScreen() {
    const screen = render(<PromoOfferScreen />);
    for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); });
    return screen;
}

it('shows the offer: headline, first-month price against the normal price, terms and end date', async () => {
    const screen = await renderScreen();
    expect(screen.getByText("We don't want to see you go")).toBeTruthy();
    expect(screen.getByText('Your offer · ends 15 October')).toBeTruthy();
    expect(screen.getByText('£3.99')).toBeTruthy();
    expect(screen.getByText('£6.99')).toBeTruthy();
    expect(screen.getByText('Then £6.99 a month. Cancel any time.')).toBeTruthy();
    expect(screen.getByText('Opens the App Store with your offer filled in. Renews at £6.99 a month until you cancel.')).toBeTruthy();
    expect(mockTrack).toHaveBeenCalledWith('promo_offer_shown', { surface: 'screen', source: 'banner' });
});

it('its one button opens the App Store with the code, then closes', async () => {
    const screen = await renderScreen();
    fireEvent.press(screen.getByTestId('promo-offer-keep-pro'));
    await act(async () => { await Promise.resolve(); });
    expect(mockOpenPromoOffer).toHaveBeenCalledWith(OFFER, 'screen', { source: 'banner' });
    expect(mockDismissModal).toHaveBeenCalled();
});

it('Not now closes without opening anything', async () => {
    const screen = await renderScreen();
    fireEvent.press(screen.getByTestId('promo-offer-not-now'));
    expect(mockDismissModal).toHaveBeenCalled();
    expect(mockOpenPromoOffer).not.toHaveBeenCalled();
    expect(mockTrack).toHaveBeenCalledWith('promo_offer_dismissed', { surface: 'screen', source: 'banner' });
});

it('falls back to the plain paywall when the offer is switched off', async () => {
    mockLoadPromoOffer.mockResolvedValue(null);
    const screen = await renderScreen();
    expect(screen.queryByText("We don't want to see you go")).toBeNull();
    expect(mockDismissModal).toHaveBeenCalled();
    expect(mockOpenPaywall).toHaveBeenCalledWith('promo_offer_unavailable');
});

it('a real subscriber who lands here sees neither the discount nor a paywall', async () => {
    mockLoadEligibility.mockResolvedValue({ ...PROMO_USER, customerInfo: { entitlements: { active: { stash_ai_pro: {} } } } });
    const screen = await renderScreen();
    expect(screen.queryByTestId('promo-offer-keep-pro')).toBeNull();
    expect(mockDismissModal).toHaveBeenCalled();
    expect(mockOpenPaywall).not.toHaveBeenCalled();
});

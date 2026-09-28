/**
 * The promo-end offer row on the paywall: shown only to accounts that had
 * free Pro while the offer is live, opens the App Store, then closes the
 * paywall.
 */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { PromoOfferRow } from '../components/PromoOfferRow';
import { PROMO_ALL_PRO_END } from '../lib/promo';

const mockLoadPromoOffer = jest.fn();
const mockLoadEligibility = jest.fn();
const mockOpenPromoOffer = jest.fn();
const mockTrack = jest.fn();

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    fillTokens: (t: string, vars: Record<string, string>) =>
        Object.entries(vars).reduce((acc, [k, v]) => acc.split(k).join(v), t),
    getActiveTranslationLanguage: () => 'en',
}));
jest.mock('../lib/analytics', () => ({ track: (...args: unknown[]) => mockTrack(...args) }));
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

async function renderRow(onOpened = jest.fn()) {
    const screen = render(<PromoOfferRow trigger="atlas_limit" onOpened={onOpened} />);
    for (let i = 0; i < 4; i += 1) await act(async () => { await Promise.resolve(); });
    return screen;
}

it('shows the first-month price, the renewal price and the end date to a promo user', async () => {
    const screen = await renderRow();
    expect(screen.getByText('Your offer: first month £3.99')).toBeTruthy();
    expect(screen.getByText('Then £6.99 a month. Offer ends 15 October.')).toBeTruthy();
    expect(mockTrack).toHaveBeenCalledWith('promo_offer_shown', { surface: 'paywall', trigger: 'atlas_limit' });
});

it('opens the App Store and then closes the paywall', async () => {
    const onOpened = jest.fn();
    const screen = await renderRow(onOpened);
    fireEvent.press(screen.getByTestId('promo-offer-row'));
    await act(async () => { await Promise.resolve(); });
    expect(mockOpenPromoOffer).toHaveBeenCalledWith(OFFER, 'paywall', { trigger: 'atlas_limit' });
    expect(onOpened).toHaveBeenCalled();
});

it('renders nothing when the offer is switched off', async () => {
    mockLoadPromoOffer.mockResolvedValue(null);
    const screen = await renderRow();
    expect(screen.queryByTestId('promo-offer-row')).toBeNull();
    expect(mockLoadEligibility).not.toHaveBeenCalled();
});

it('renders nothing for an account that never had the promo', async () => {
    mockLoadEligibility.mockResolvedValue({ ...PROMO_USER, accountCreatedAt: new Date(END + D) });
    const screen = await renderRow();
    expect(screen.queryByTestId('promo-offer-row')).toBeNull();
});

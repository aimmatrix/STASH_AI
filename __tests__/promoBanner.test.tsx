/**
 * PromoBanner phases. The real clock cannot be moved in the simulator, so the
 * countdown and expired states are verified here with a faked system time.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PromoBanner } from '../components/PromoBanner';
import { PROMO_ALL_PRO_END } from '../lib/promo';
import { __resetAnalyticsBusForTests, isAnyBusySurfaceVisible } from '../lib/analyticsBus';

const mockOpenPaywall = jest.fn();
const mockTrack = jest.fn();
const mockGetSubscriptionStatus = jest.fn();
const mockLoadPromoExpiryData = jest.fn();
const mockLoadPromoOffer = jest.fn();
const mockOpenPromoOffer = jest.fn();
const mockPush = jest.fn();
const mockNoteBusySurface = jest.fn();

jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args) } }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../lib/i18n/translationStore', () => ({
    translateUiString: (s: string) => s,
    getActiveTranslationLanguage: () => 'en',
}));
jest.mock('../lib/analytics', () => ({ track: (...args: unknown[]) => mockTrack(...args) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ openPaywall: mockOpenPaywall }) }));
jest.mock('../lib/subscription', () => ({ getSubscriptionStatus: () => mockGetSubscriptionStatus() }));
jest.mock('../lib/promoExpiryData', () => ({ loadPromoExpiryData: () => mockLoadPromoExpiryData() }));
jest.mock('../lib/promoOffer', () => ({
    loadPromoOffer: () => mockLoadPromoOffer(),
    openPromoOffer: (...args: unknown[]) => mockOpenPromoOffer(...args),
}));
// The real bus, with the busy-surface flag observed (the feedback prompt reads it).
jest.mock('../lib/analyticsBus', () => {
    const actual = jest.requireActual('../lib/analyticsBus');
    return {
        ...actual,
        noteBusySurface: (name: string, visible: boolean) => {
            mockNoteBusySurface(name, visible);
            actual.noteBusySurface(name, visible);
        },
    };
});

const D = 86_400_000;
const END = PROMO_ALL_PRO_END.getTime();
const NO_SUB = { customerInfo: { entitlements: { active: {} } } };
const REAL_SUB = { customerInfo: { entitlements: { active: { stash_ai_pro: {} } } } };
const OLD_ACCOUNT = new Date(END - 90 * D);

function setNow(ms: number) {
    jest.useFakeTimers({ now: ms, doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
}

beforeEach(async () => {
    jest.clearAllMocks();
    __resetAnalyticsBusForTests();
    await AsyncStorage.clear();
    mockGetSubscriptionStatus.mockResolvedValue(NO_SUB);
    mockLoadPromoOffer.mockResolvedValue(null);
    mockOpenPromoOffer.mockResolvedValue(undefined);
    mockLoadPromoExpiryData.mockResolvedValue({
        accountCreatedAt: OLD_ACCOUNT,
        openEndedPro: false,
        signals: { atlasChatsThisMonth: 0, importedTransactions: 0 },
        introPriceString: null,
    });
});
afterEach(() => jest.useRealTimers());

async function renderBanner() {
    const screen = render(<PromoBanner />);
    // Flush the async effect chain (AsyncStorage → subscription → data).
    for (let i = 0; i < 6; i += 1) await act(async () => { await Promise.resolve(); });
    return screen;
}

it('quiet phase: shows the announcement with no Keep Pro button and skips the data fetch', async () => {
    setNow(END - 20 * D);
    const screen = await renderBanner();
    await waitFor(() => expect(screen.getByText('All Pro features are free 🎉')).toBeTruthy());
    expect(screen.queryByTestId('promo-banner-keep-pro')).toBeNull();
    expect(mockLoadPromoExpiryData).not.toHaveBeenCalled();
});

it('countdown phase: shows the day count, the user\'s own numbers and opens the paywall on Keep Pro', async () => {
    setNow(END - 3 * D - 3_600_000);
    mockLoadPromoExpiryData.mockResolvedValue({
        accountCreatedAt: OLD_ACCOUNT,
        openEndedPro: false,
        signals: { atlasChatsThisMonth: 42, importedTransactions: 118 },
        introPriceString: '£2.99',
    });
    const screen = await renderBanner();
    await waitFor(() => expect(screen.getByText('Your free Pro ends in 4 days')).toBeTruthy());
    expect(screen.getByText('42 Atlas chats this month — free drops to 5 messages a day.')).toBeTruthy();
    expect(screen.getByText('118 transactions imported from screenshots — that stays Pro.')).toBeTruthy();
    expect(screen.getByText('Intro offer: £2.99 to start')).toBeTruthy();
    fireEvent.press(screen.getByTestId('promo-banner-keep-pro'));
    expect(mockOpenPaywall).toHaveBeenCalledWith('promo_expiry');
    expect(mockTrack).toHaveBeenCalledWith('promo_expiry_keep_pro_tapped', {
        phase: 'countdown',
        has_intro_price: true,
        has_offer: false,
    });
});

it('countdown phase: falls back to generic copy and a plain Keep Pro without personal numbers or an intro price', async () => {
    setNow(END - 2 * D);
    const screen = await renderBanner();
    await waitFor(() => expect(screen.getByText('Keep Pro')).toBeTruthy());
    expect(screen.getByText('Keep unlimited Atlas, screenshot scan, Solon calls and the cashflow forecast.')).toBeTruthy();
});

it('expired phase: shows the soft landing to an account that had the promo', async () => {
    setNow(END + 2 * D);
    const screen = await renderBanner();
    await waitFor(() => expect(screen.getByText('Your free Pro has ended')).toBeTruthy());
    expect(screen.getByTestId('promo-banner-keep-pro')).toBeTruthy();
});

it('expired phase: stays hidden for an account created after the promo ended', async () => {
    setNow(END + 2 * D);
    mockLoadPromoExpiryData.mockResolvedValue({
        accountCreatedAt: new Date(END + D),
        openEndedPro: false,
        signals: { atlasChatsThisMonth: 0, importedTransactions: 0 },
        introPriceString: null,
    });
    const screen = await renderBanner();
    // Positive control: the effect reached the decision (data was fetched) and chose to hide.
    expect(mockLoadPromoExpiryData).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('promo-banner')).toBeNull();
});

it('countdown phase: stays hidden for an open-ended comped account', async () => {
    setNow(END - 2 * D);
    mockLoadPromoExpiryData.mockResolvedValue({
        accountCreatedAt: OLD_ACCOUNT,
        openEndedPro: true,
        signals: { atlasChatsThisMonth: 9, importedTransactions: 3 },
        introPriceString: null,
    });
    const screen = await renderBanner();
    expect(mockLoadPromoExpiryData).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('promo-banner')).toBeNull();
});

it('stays hidden for a real RevenueCat subscriber during the countdown', async () => {
    setNow(END - 2 * D);
    mockGetSubscriptionStatus.mockResolvedValue(REAL_SUB);
    const screen = await renderBanner();
    // Positive control: the subscription was consulted, so the hide is a decision, not a swallowed throw.
    expect(mockGetSubscriptionStatus).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('promo-banner')).toBeNull();
});

it('dismissing the early countdown does not hide the final day', async () => {
    setNow(END - 5 * D);
    const first = await renderBanner();
    await waitFor(() => expect(first.getByTestId('promo-banner')).toBeTruthy());
    fireEvent.press(first.getByTestId('promo-banner-dismiss'));
    expect(await AsyncStorage.getItem('@stashai:promo_expiry_countdown_dismissed')).toBe('1');
    first.unmount();

    setNow(END - 6 * 3_600_000);
    const last = await renderBanner();
    await waitFor(() => expect(last.getByText('Your free Pro ends tomorrow')).toBeTruthy());
});

// ─── Promo-end offer (2026-09-28) ─────────────────────────────────────────────

const OFFER = {
    code: 'STAYWITHSTASH',
    endsAt: new Date('2026-10-15T22:59:59Z'),
    priceString: '£3.99',
    renewalPriceString: '£6.99',
};

it('countdown never carries the offer, even when it is live', async () => {
    setNow(END - 3 * D - 3_600_000);
    mockLoadPromoOffer.mockResolvedValue(OFFER);
    const screen = await renderBanner();
    await waitFor(() => expect(screen.getByText('Your free Pro ends in 4 days')).toBeTruthy());
    expect(screen.queryByText("We don't want to see you go")).toBeNull();
    expect(mockLoadPromoOffer).not.toHaveBeenCalled();
});

it('expired with a live offer: the card opens the offer screen, not the paywall', async () => {
    setNow(END + 2 * D);
    mockLoadPromoOffer.mockResolvedValue(OFFER);
    const screen = await renderBanner();
    await waitFor(() => expect(screen.getByTestId('promo-banner-keep-pro')).toBeTruthy());
    fireEvent.press(screen.getByTestId('promo-banner-keep-pro'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/promo-offer', params: { source: 'banner' } });
    expect(mockOpenPromoOffer).not.toHaveBeenCalled();
    expect(mockOpenPaywall).not.toHaveBeenCalled();
    expect(mockTrack).toHaveBeenCalledWith('promo_expiry_banner_shown', expect.objectContaining({ has_offer: true }));
});

it('closing the plain "free Pro has ended" banner does not hide the offer when it goes live later', async () => {
    setNow(END + 2 * D);
    await AsyncStorage.setItem('@stashai:promo_expiry_expired_dismissed', '1');
    mockLoadPromoOffer.mockResolvedValue(OFFER);
    const screen = await renderBanner();
    await waitFor(() => expect(screen.getByText("We don't want to see you go")).toBeTruthy());
});

it('closing the offer banner keeps it closed', async () => {
    setNow(END + 2 * D);
    await AsyncStorage.setItem('@stashai:promo_offer_expired_dismissed', '1');
    mockLoadPromoOffer.mockResolvedValue(OFFER);
    const screen = await renderBanner();
    expect(screen.queryByTestId('promo-banner')).toBeNull();
});

it('stays up for the whole of the offer\'s last day (15 October, UK time)', async () => {
    setNow(Date.parse('2026-10-15T20:00:00Z'));
    mockLoadPromoOffer.mockResolvedValue(OFFER);
    const screen = await renderBanner();
    await waitFor(() => expect(screen.getByText("We don't want to see you go")).toBeTruthy());
});

it('expired with a live offer: price badge, headline and the terms with the end date', async () => {
    setNow(END + 2 * D);
    mockLoadPromoOffer.mockResolvedValue(OFFER);
    const screen = await renderBanner();
    await waitFor(() => expect(screen.getByText("We don't want to see you go")).toBeTruthy());
    expect(screen.getByText('£3.99')).toBeTruthy();
    expect(screen.getByText('First month')).toBeTruthy();
    expect(screen.getByText('Then £6.99 a month. Offer ends 15 October.')).toBeTruthy();
});

it('a creator-gift holder sees neither the expiry banner nor the offer', async () => {
    setNow(END + 2 * D);
    mockLoadPromoOffer.mockResolvedValue(OFFER);
    mockLoadPromoExpiryData.mockResolvedValue({
        accountCreatedAt: OLD_ACCOUNT,
        openEndedPro: false,
        grantedProUntil: new Date(END + 31 * D),
        signals: { atlasChatsThisMonth: 0, importedTransactions: 0 },
        introPriceString: null,
    });
    const screen = await renderBanner();
    expect(screen.queryByTestId('promo-banner')).toBeNull();
});

// ─── Busy flag for the optional feedback prompt (2026-10-12) ────────────────
// The countdown, expired and offer cards are a conversion moment: while one is up,
// the feedback card (components/FeedbackPromptCard.tsx) stays away. Only a flag;
// the render, dismissal, copy and CTA assertions above are unchanged.

const busyCalls = () => mockNoteBusySurface.mock.calls.filter(([name]) => name === 'promo_banner');
const lastBusy = () => {
    const calls = busyCalls();
    return calls.length ? calls[calls.length - 1][1] : undefined;
};

it('countdown phase: marks the banner busy while it is up, and not busy on unmount', async () => {
    setNow(END - 2 * D);
    const screen = await renderBanner();
    await waitFor(() => expect(screen.getByText('Keep Pro')).toBeTruthy());
    expect(lastBusy()).toBe(true);
    expect(isAnyBusySurfaceVisible()).toBe(true);
    screen.unmount();
    expect(lastBusy()).toBe(false);
    expect(isAnyBusySurfaceVisible()).toBe(false);
});

it('expired phase (plain and offer): marks the banner busy', async () => {
    setNow(END + 2 * D);
    const plain = await renderBanner();
    await waitFor(() => expect(plain.getByText('Your free Pro has ended')).toBeTruthy());
    expect(lastBusy()).toBe(true);
    plain.unmount();
    expect(lastBusy()).toBe(false);

    mockNoteBusySurface.mockClear();
    mockLoadPromoOffer.mockResolvedValue(OFFER);
    const offer = await renderBanner();
    await waitFor(() => expect(offer.getByText("We don't want to see you go")).toBeTruthy());
    expect(lastBusy()).toBe(true);
    offer.unmount();
    expect(lastBusy()).toBe(false);
});

it('quiet phase: never marks the banner busy', async () => {
    setNow(END - 20 * D);
    const screen = await renderBanner();
    await waitFor(() => expect(screen.getByText('All Pro features are free 🎉')).toBeTruthy());
    expect(busyCalls().length).toBeGreaterThan(0);
    expect(busyCalls().every(([, visible]) => visible === false)).toBe(true);
    screen.unmount();
    expect(lastBusy()).toBe(false);
});

it('a hidden banner (real subscriber) is not busy', async () => {
    setNow(END - 2 * D);
    mockGetSubscriptionStatus.mockResolvedValue(REAL_SUB);
    const screen = await renderBanner();
    expect(mockGetSubscriptionStatus).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('promo-banner')).toBeNull();
    expect(busyCalls().every(([, visible]) => visible === false)).toBe(true);
    expect(isAnyBusySurfaceVisible()).toBe(false);
});

it('dismissing the countdown clears the busy flag', async () => {
    setNow(END - 5 * D);
    const screen = await renderBanner();
    await waitFor(() => expect(screen.getByTestId('promo-banner')).toBeTruthy());
    expect(lastBusy()).toBe(true);
    fireEvent.press(screen.getByTestId('promo-banner-dismiss'));
    await waitFor(() => expect(screen.queryByTestId('promo-banner')).toBeNull());
    expect(lastBusy()).toBe(false);
    expect(isAnyBusySurfaceVisible()).toBe(false);
});


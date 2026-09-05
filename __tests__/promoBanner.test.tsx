/**
 * PromoBanner phases. The real clock cannot be moved in the simulator, so the
 * countdown and expired states are verified here with a faked system time.
 */
import React from 'react';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { PromoBanner } from '../components/PromoBanner';
import { PROMO_ALL_PRO_END } from '../lib/promo';

const mockOpenPaywall = jest.fn();
const mockTrack = jest.fn();
const mockGetSubscriptionStatus = jest.fn();
const mockLoadPromoExpiryData = jest.fn();

jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../components/Text', () => ({ Text: jest.requireActual('react-native').Text }));
jest.mock('../components/Pressable', () => ({ Pressable: jest.requireActual('react-native').Pressable }));
jest.mock('../lib/i18n/translationStore', () => ({ translateUiString: (s: string) => s }));
jest.mock('../lib/analytics', () => ({ track: (...args: unknown[]) => mockTrack(...args) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ openPaywall: mockOpenPaywall }) }));
jest.mock('../lib/subscription', () => ({ getSubscriptionStatus: () => mockGetSubscriptionStatus() }));
jest.mock('../lib/promoExpiryData', () => ({ loadPromoExpiryData: () => mockLoadPromoExpiryData() }));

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
    await AsyncStorage.clear();
    mockGetSubscriptionStatus.mockResolvedValue(NO_SUB);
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
    expect(mockTrack).toHaveBeenCalledWith('promo_expiry_keep_pro_tapped', { phase: 'countdown', has_intro_price: true });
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

/**
 * lib/promoOffer.ts loadPromoOffer: reads the switch from the RevenueCat
 * offering named `default` (whichever arm is current), and only trusts a
 * renewal price taken from the product the offer code is attached to.
 */
import { loadPromoOffer } from '../lib/promoOffer';

const mockIsConfigured = jest.fn();
const mockGetOfferings = jest.fn();

jest.mock('react-native-purchases', () => ({
    __esModule: true,
    default: {
        isConfigured: () => mockIsConfigured(),
        getOfferings: () => mockGetOfferings(),
    },
}));
jest.mock('../lib/subscription', () => ({ isExpoGo: false, getSubscriptionStatus: jest.fn() }));
jest.mock('../lib/serverGrant', () => ({ readServerGrantedProWindow: jest.fn() }));
jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn() } } }));
jest.mock('../lib/analytics', () => ({ track: jest.fn() }));
jest.mock('../lib/subscriptionEvents', () => ({ notifySubscriptionsChanged: jest.fn() }));

const NOW = new Date('2026-10-02T09:00:00Z');
const META = {
    promo_offer: { code: 'STAYWITHSTASH', ends_at: '2026-10-15T23:59:59+01:00', prices: { GBP: '£3.99' } },
};

function offering(metadata: unknown, monthlyId = 'stash_ai_pro_monthly', price = '£6.99') {
    return {
        metadata,
        monthly: { product: { identifier: monthlyId, currencyCode: 'GBP', priceString: price } },
    };
}

beforeEach(() => {
    jest.clearAllMocks();
    mockIsConfigured.mockResolvedValue(true);
});

it('reads the offer from the `default` offering even when another arm is current', async () => {
    mockGetOfferings.mockResolvedValue({ all: { default: offering(META) }, current: offering({}) });
    await expect(loadPromoOffer(NOW)).resolves.toMatchObject({
        code: 'STAYWITHSTASH',
        priceString: '£3.99',
        renewalPriceString: '£6.99',
    });
});

it('refuses a renewal price from any product other than the one the code is on', async () => {
    mockGetOfferings.mockResolvedValue({ all: { default: offering(META, 'stash_ai_pro_student_monthly', '£3.99') } });
    await expect(loadPromoOffer(NOW)).resolves.toBeNull();
});

it('is off when RevenueCat is not configured or the lookup fails', async () => {
    mockIsConfigured.mockResolvedValue(false);
    await expect(loadPromoOffer(NOW)).resolves.toBeNull();
    mockIsConfigured.mockResolvedValue(true);
    mockGetOfferings.mockRejectedValue(new Error('offline'));
    await expect(loadPromoOffer(NOW)).resolves.toBeNull();
});

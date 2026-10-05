/**
 * The promo banner ("Keep Pro from £3.99" / "Intro offer: £3.99 to start") may only
 * advertise an intro price the store confirms THIS user is eligible for. Before, it
 * took the cheapest paid introPrice on the offering with no eligibility check, so a
 * user who had already used the intro was promised a price the paywall then refused.
 *
 * Covers the pure decision (lib/introOffer.confirmedPaidIntroPriceString) and the
 * loader that feeds the banner (lib/promoExpiryData.loadPromoExpiryData): eligible,
 * ineligible and unknown (the eligibility read failed or timed out).
 */

const mockEligibleTrialProducts = jest.fn<Promise<Set<string>>, [unknown[]]>();
jest.mock('../lib/trialEligibility', () => ({
    eligibleTrialProducts: (pkgs: unknown[]) => mockEligibleTrialProducts(pkgs),
}));

let mockOffering: { availablePackages: unknown[] } | null = null;
jest.mock('../lib/subscription', () => ({
    getCurrentOffering: async () => mockOffering,
}));
jest.mock('../lib/serverGrant', () => ({
    readServerGrantedProWindow: async () => ({ isPro: false, expiresAt: null }),
}));
jest.mock('../lib/supabase', () => {
    const query = () => {
        const q: Record<string, unknown> = {};
        for (const m of ['select', 'eq', 'gte', 'in']) q[m] = () => q;
        q.then = (resolve: (v: unknown) => unknown) => resolve({ count: 0 });
        return q;
    };
    return {
        supabase: {
            auth: { getUser: async () => ({ data: { user: { id: 'u1', created_at: '2026-06-01T00:00:00Z' } } }) },
            from: () => query(),
        },
    };
});
jest.mock('react-native-purchases', () => ({
    PACKAGE_TYPE: { MONTHLY: 'MONTHLY', ANNUAL: 'ANNUAL', WEEKLY: 'WEEKLY' },
}));

import { confirmedPaidIntroPriceString } from '../lib/introOffer';
import { loadPromoExpiryData } from '../lib/promoExpiryData';

const monthly = (over: { id?: string; intro?: Record<string, unknown> | null } = {}) => ({
    packageType: 'MONTHLY',
    product: {
        identifier: over.id ?? 'stash_monthly',
        price: 6.99,
        priceString: '£6.99',
        introPrice: over.intro === undefined
            ? { price: 3.99, priceString: '£3.99', cycles: 1, periodUnit: 'MONTH', periodNumberOfUnits: 1 }
            : over.intro,
        defaultOption: null,
    },
});

const annual = () => ({
    packageType: 'ANNUAL',
    product: {
        identifier: 'stash_annual',
        price: 44.99,
        priceString: '£44.99',
        // A paid intro that is NOT the configured first-month shape: never advertised.
        introPrice: { price: 29.99, priceString: '£29.99', cycles: 1, periodUnit: 'YEAR', periodNumberOfUnits: 1 },
        defaultOption: null,
    },
});

describe('confirmedPaidIntroPriceString', () => {
    it('advertises the price when the store confirms the user is eligible', () => {
        expect(confirmedPaidIntroPriceString([monthly()], new Set(['stash_monthly']))).toBe('£3.99');
    });

    it('advertises nothing when the user is ineligible (intro already used)', () => {
        expect(confirmedPaidIntroPriceString([monthly()], new Set())).toBeNull();
        expect(confirmedPaidIntroPriceString([monthly()], new Set(['some_other_product']))).toBeNull();
    });

    it('advertises nothing while eligibility is unknown', () => {
        expect(confirmedPaidIntroPriceString([monthly()], null)).toBeNull();
        expect(confirmedPaidIntroPriceString([monthly()], undefined)).toBeNull();
    });

    it('never advertises a free trial, a non-discount or a different intro shape, even when eligible', () => {
        const eligible = new Set(['stash_monthly', 'stash_annual']);
        expect(confirmedPaidIntroPriceString([monthly({ intro: { price: 0, priceString: '£0.00', cycles: 1, periodUnit: 'WEEK', periodNumberOfUnits: 1 } })], eligible)).toBeNull();
        expect(confirmedPaidIntroPriceString([monthly({ intro: { price: 6.99, priceString: '£6.99', cycles: 1, periodUnit: 'MONTH', periodNumberOfUnits: 1 } })], eligible)).toBeNull();
        expect(confirmedPaidIntroPriceString([annual()], eligible)).toBeNull();
        expect(confirmedPaidIntroPriceString([monthly({ intro: null })], eligible)).toBeNull();
    });

    it('returns null for no packages', () => {
        expect(confirmedPaidIntroPriceString(null, new Set(['x']))).toBeNull();
        expect(confirmedPaidIntroPriceString([], new Set(['x']))).toBeNull();
    });

    it('takes the cheapest of several confirmed monthly packages', () => {
        const cheaper = monthly({ id: 'stash_monthly_b', intro: { price: 2.99, priceString: '£2.99', cycles: 1, periodUnit: 'MONTH', periodNumberOfUnits: 1 } });
        expect(confirmedPaidIntroPriceString([monthly(), cheaper], new Set(['stash_monthly', 'stash_monthly_b']))).toBe('£2.99');
        // ...but only among the packages the user is eligible for.
        expect(confirmedPaidIntroPriceString([monthly(), cheaper], new Set(['stash_monthly']))).toBe('£3.99');
    });
});

describe('loadPromoExpiryData intro price', () => {
    beforeEach(() => {
        mockEligibleTrialProducts.mockReset();
        mockOffering = { availablePackages: [monthly(), annual()] };
    });

    it('carries the price when the store says the user is eligible', async () => {
        mockEligibleTrialProducts.mockResolvedValue(new Set(['stash_monthly']));
        expect((await loadPromoExpiryData()).introPriceString).toBe('£3.99');
        // Asked about the packages the paywall opens on (monthly + annual).
        expect(mockEligibleTrialProducts.mock.calls[0][0]).toHaveLength(2);
    });

    it('drops the price when the user is ineligible', async () => {
        mockEligibleTrialProducts.mockResolvedValue(new Set());
        expect((await loadPromoExpiryData()).introPriceString).toBeNull();
    });

    it('drops the price when eligibility is unknown (the read failed)', async () => {
        mockEligibleTrialProducts.mockRejectedValue(new Error('timeout'));
        expect((await loadPromoExpiryData()).introPriceString).toBeNull();
    });

    it('drops the price with no offering, and never asks the store anything', async () => {
        mockOffering = null;
        expect((await loadPromoExpiryData()).introPriceString).toBeNull();
        expect(mockEligibleTrialProducts).not.toHaveBeenCalled();
    });
});

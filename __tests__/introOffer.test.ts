import { firstChargePrice, paidFirstMonthIntro, playPaidFirstMonthIntro, PLAY_PAID_MONTH_INTRO_TAG, type IntroPackageLike } from '../lib/introOffer';
import { Platform } from 'react-native';
import type { SubscriptionOption } from 'react-native-purchases';
import { getAutoTranslations } from '../constants/i18n/autoStrings';

const base = (intro: Record<string, unknown> | null): IntroPackageLike => ({
    product: { identifier: 'monthly', price: 6.99, priceString: '£6.99', introPrice: intro as never },
});
const paid = { price: 3.99, priceString: '£3.99', cycles: 1, periodUnit: 'MONTH', periodNumberOfUnits: 1 };
const ok = new Set(['monthly']);

describe('paidFirstMonthIntro', () => {
    it('reads both prices from the store product', () => {
        expect(paidFirstMonthIntro(base(paid), ok)).toEqual({ introPriceString: '£3.99', regularPriceString: '£6.99' });
    });
    it('falls back (null) when there is no intro price', () => {
        expect(paidFirstMonthIntro(base(null), ok)).toBeNull();
        expect(paidFirstMonthIntro(null, ok)).toBeNull();
    });
    it('is null for a free trial (that path keeps its own copy)', () => {
        expect(paidFirstMonthIntro(base({ ...paid, price: 0, priceString: '£0.00', periodUnit: 'WEEK' }), ok)).toBeNull();
    });
    it('is null unless eligibility is confirmed', () => {
        expect(paidFirstMonthIntro(base(paid), new Set())).toBeNull();
    });
    it('only advertises a single paid month cheaper than the regular price', () => {
        expect(paidFirstMonthIntro(base({ ...paid, periodUnit: 'WEEK' }), ok)).toBeNull();
        expect(paidFirstMonthIntro(base({ ...paid, periodNumberOfUnits: 3 }), ok)).toBeNull();
        expect(paidFirstMonthIntro(base({ ...paid, cycles: 3 }), ok)).toBeNull();
        expect(paidFirstMonthIntro(base({ ...paid, price: 6.99 }), ok)).toBeNull();
        expect(paidFirstMonthIntro(base({ ...paid, cycles: undefined }), ok)).toBeNull();
        expect(paidFirstMonthIntro(base({ ...paid, price: NaN }), ok)).toBeNull();
    });
});

const playOption = {
    isBasePlan: false,
    tags: [PLAY_PAID_MONTH_INTRO_TAG],
    pricingPhases: [
        { billingPeriod: { unit: 'MONTH', value: 1 }, recurrenceMode: 2, billingCycleCount: 1,
            price: { amountMicros: 3990000, formatted: '£3.99', currencyCode: 'GBP' } },
        { billingPeriod: { unit: 'MONTH', value: 1 }, recurrenceMode: 1, billingCycleCount: null,
            price: { amountMicros: 6990000, formatted: '£6.99', currencyCode: 'GBP' } },
    ],
} as SubscriptionOption;

describe('Google Play paid first month', () => {
    const play = (option: SubscriptionOption | null): IntroPackageLike => ({
        product: { ...base(null).product, defaultOption: option },
    });
    it('reads the acquisition offer actually selected for purchase, without iOS introPrice', () => {
        jest.replaceProperty(Platform, 'OS', 'android');
        try {
            expect(paidFirstMonthIntro(play(playOption), ok)).toEqual({ introPriceString: '£3.99', regularPriceString: '£6.99' });
            expect(paidFirstMonthIntro(play(playOption), new Set())).toBeNull();
        } finally { jest.restoreAllMocks(); }
    });
    it.each([0, null])('accepts Play single-payment month with cycle count %s', (billingCycleCount) => {
        const option = { ...playOption, pricingPhases: [
            { ...playOption.pricingPhases[0], recurrenceMode: 3, billingCycleCount }, playOption.pricingPhases[1],
        ] } as SubscriptionOption;
        expect(playPaidFirstMonthIntro(play(option))).toEqual({ introPriceString: '£3.99', regularPriceString: '£6.99' });
    });
    it('does not advertise base plans, unrelated promos, missing options, or extra phases', () => {
        expect(playPaidFirstMonthIntro(play(null))).toBeNull();
        expect(playPaidFirstMonthIntro(play({ ...playOption, isBasePlan: true }))).toBeNull();
        expect(playPaidFirstMonthIntro(play({ ...playOption, tags: ['student'] }))).toBeNull();
        expect(playPaidFirstMonthIntro(play({ ...playOption, pricingPhases: [...playOption.pricingPhases, playOption.pricingPhases[0]] }))).toBeNull();
    });
    it.each([
        { billingCycleCount: 2 },
        { billingPeriod: { unit: 'WEEK', value: 1 } },
        { price: { amountMicros: 0, formatted: 'Free', currencyCode: 'GBP' } },
        { price: { amountMicros: 6990000, formatted: '£6.99', currencyCode: 'GBP' } },
    ])('rejects a different introductory payment schedule: %j', (changes) => {
        const option = { ...playOption, pricingPhases: [{ ...playOption.pricingPhases[0], ...changes }, playOption.pricingPhases[1]] } as SubscriptionOption;
        expect(playPaidFirstMonthIntro(play(option))).toBeNull();
    });
});

describe('paid intro i18n', () => {
    const KEYS = ['Start for {price}', '{price} for your first month', '{intro} for the first month, then {price} per month'];
    it.each(['ar', 'de', 'fr', 'es', 'it', 'nl', 'tr'] as const)('%s translates and keeps tokens', (lang) => {
        const t = getAutoTranslations(lang) ?? {};
        for (const k of KEYS) {
            expect(typeof t[k]).toBe('string');
            for (const tok of k.match(/\{\w+\}/g) ?? []) expect(t[k]).toContain(tok);
        }
    });
});

describe('firstChargePrice', () => {
    it('is the intro price when the store started the purchase on the paid first month', () => {
        expect(firstChargePrice(base(paid), true)).toBe(3.99);
    });
    it('is the regular price when the store did not start it on an intro', () => {
        expect(firstChargePrice(base(paid), false)).toBe(6.99);
        expect(firstChargePrice(base(null), false)).toBe(6.99);
    });
    it('falls back to the regular price when an intro is claimed but the product has none or an unexpected shape', () => {
        expect(firstChargePrice(base(null), true)).toBe(6.99);
        expect(firstChargePrice(base({ ...paid, periodNumberOfUnits: 3 }), true)).toBe(6.99);
        expect(firstChargePrice(base({ ...paid, price: 6.99 }), true)).toBe(6.99);
        expect(firstChargePrice(base({ ...paid, price: 0, priceString: '£0.00' }), true)).toBe(6.99);
    });
    it('reads the Play acquisition offer price on Android', () => {
        jest.replaceProperty(Platform, 'OS', 'android');
        try {
            const pkg: IntroPackageLike = { product: { ...base(null).product, defaultOption: playOption } };
            expect(firstChargePrice(pkg, true)).toBe(3.99);
            expect(firstChargePrice(pkg, false)).toBe(6.99);
            const untagged: IntroPackageLike = { product: { ...base(null).product, defaultOption: { ...playOption, tags: [] } as SubscriptionOption } };
            expect(firstChargePrice(untagged, true)).toBe(6.99);
        } finally { jest.restoreAllMocks(); }
    });
});

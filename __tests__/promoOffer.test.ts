/**
 * Promo-end offer rules (lib/promo.ts): the RevenueCat metadata switch, who
 * sees the offer, and the redemption link. Pure, fixed clocks.
 */
import {
    PROMO_ALL_PRO_END,
    parsePromoOffer,
    promoOfferEndLabel,
    promoOfferUrl,
    shouldShowPromoOffer,
    type PromoOffer,
} from '../lib/promo';

const D = 86_400_000;
const END = PROMO_ALL_PRO_END.getTime();
const BEFORE_END = new Date(END - 3 * D);
const AFTER_END = new Date(END + 2 * D);

const METADATA = {
    founding_ends_at: '2026-10-15T23:59:59+01:00',
    promo_offer: {
        code: 'STAYWITHSTASH',
        ends_at: '2026-10-15T23:59:59+01:00',
        prices: { GBP: '£3.99', USD: '$3.99' },
    },
};

function parse(overrides: Partial<Parameters<typeof parsePromoOffer>[0]> = {}) {
    return parsePromoOffer({
        metadata: METADATA,
        currencyCode: 'GBP',
        renewalPriceString: '£6.99',
        now: AFTER_END,
        ...overrides,
    });
}

describe('parsePromoOffer', () => {
    it('reads the code, end date, storefront price and renewal price', () => {
        const offer = parse();
        expect(offer).toEqual({
            code: 'STAYWITHSTASH',
            endsAt: new Date('2026-10-15T22:59:59Z'),
            priceString: '£3.99',
            renewalPriceString: '£6.99',
        });
    });

    it('matches the storefront currency case-insensitively', () => {
        expect(parse({ currencyCode: 'usd', renewalPriceString: '$6.99' })?.priceString).toBe('$3.99');
    });

    it('is off when the metadata key is missing (the default state)', () => {
        expect(parse({ metadata: { founding_ends_at: 'x' } })).toBeNull();
        expect(parse({ metadata: null })).toBeNull();
        expect(parse({ metadata: 'promo_offer' })).toBeNull();
    });

    it('is off for a storefront with no listed price rather than showing a vague line', () => {
        expect(parse({ currencyCode: 'EUR' })).toBeNull();
        expect(parse({ currencyCode: null })).toBeNull();
    });

    it('is off without a renewal price to disclose', () => {
        expect(parse({ renewalPriceString: '' })).toBeNull();
        expect(parse({ renewalPriceString: null })).toBeNull();
    });

    it('is off once the end date has passed, or when the date is unreadable', () => {
        expect(parse({ now: new Date('2026-10-16T00:00:00Z') })).toBeNull();
        expect(parse({ metadata: { promo_offer: { ...METADATA.promo_offer, ends_at: 'soon' } } })).toBeNull();
        expect(parse({ metadata: { promo_offer: { ...METADATA.promo_offer, ends_at: undefined } } })).toBeNull();
    });

    it('rejects a code the App Store would not accept', () => {
        for (const code of ['staywithstash', 'STAY WITH', 'ABC', 'STAY-STASH', 42]) {
            expect(parse({ metadata: { promo_offer: { ...METADATA.promo_offer, code } } })).toBeNull();
        }
    });

    it('rejects blank or oversized prices', () => {
        expect(parse({ metadata: { promo_offer: { ...METADATA.promo_offer, prices: { GBP: '  ' } } } })).toBeNull();
        expect(parse({ metadata: { promo_offer: { ...METADATA.promo_offer, prices: { GBP: '£3.99 then free forever' } } } })).toBeNull();
        expect(parse({ metadata: { promo_offer: { ...METADATA.promo_offer, prices: { GBP: 3.99 } } } })).toBeNull();
    });
});

describe('promoOfferUrl', () => {
    it('opens the App Store redemption page for this app with the code filled in', () => {
        expect(promoOfferUrl('STAYWITHSTASH')).toBe(
            'https://apps.apple.com/redeem?ctx=offercodes&id=6760971684&code=STAYWITHSTASH',
        );
    });
});

describe('shouldShowPromoOffer', () => {
    const offer = parse() as PromoOffer;
    const NO_SUB = { entitlements: { active: {} } };
    const promoUser = {
        offer,
        platformOS: 'ios',
        customerInfo: NO_SUB,
        accountCreatedAt: new Date(END - 60 * D),
        openEndedPro: false,
        grantedProUntil: PROMO_ALL_PRO_END,
    };

    it('shows to a promo user once free Pro has ended', () => {
        expect(shouldShowPromoOffer({ ...promoUser, now: AFTER_END, grantedProUntil: null })).toBe(true);
        expect(shouldShowPromoOffer({ ...promoUser, now: AFTER_END })).toBe(true);
        expect(shouldShowPromoOffer({ ...promoUser, now: PROMO_ALL_PRO_END })).toBe(true);
    });

    it('never shows during the countdown: redeeming then would start the paid month on top of free days', () => {
        expect(shouldShowPromoOffer({ ...promoUser, now: BEFORE_END })).toBe(false);
        expect(shouldShowPromoOffer({ ...promoUser, now: new Date(END - 1) })).toBe(false);
    });

    it('hides when the subscription state is unknown, so a payer is never offered it', () => {
        expect(shouldShowPromoOffer({ ...promoUser, now: AFTER_END, customerInfo: null })).toBe(false);
    });

    it('never shows without a live offer, off iOS, or after the offer ends', () => {
        expect(shouldShowPromoOffer({ ...promoUser, now: AFTER_END, offer: null })).toBe(false);
        expect(shouldShowPromoOffer({ ...promoUser, now: AFTER_END, platformOS: 'android' })).toBe(false);
        expect(shouldShowPromoOffer({ ...promoUser, now: new Date(offer.endsAt.getTime() + 1) })).toBe(false);
    });

    it('never shows to a real subscriber or an open-ended comped account', () => {
        expect(shouldShowPromoOffer({
            ...promoUser,
            now: AFTER_END,
            customerInfo: { entitlements: { active: { stash_ai_pro: {} } } },
        })).toBe(false);
        expect(shouldShowPromoOffer({ ...promoUser, now: AFTER_END, openEndedPro: true })).toBe(false);
    });

    it('waits while another grant is still running (creator gift, referral, win-back month)', () => {
        expect(shouldShowPromoOffer({ ...promoUser, now: AFTER_END, grantedProUntil: new Date(END + 31 * D) })).toBe(false);
        expect(shouldShowPromoOffer({ ...promoUser, now: AFTER_END, grantedProUntil: new Date(AFTER_END.getTime() + D) })).toBe(false);
    });

    it('is only for accounts that had the promo', () => {
        expect(shouldShowPromoOffer({ ...promoUser, now: AFTER_END, accountCreatedAt: new Date(END + D) })).toBe(false);
        expect(shouldShowPromoOffer({ ...promoUser, now: AFTER_END, accountCreatedAt: null })).toBe(false);
    });
});

describe('promoOfferEndLabel', () => {
    it('reads the end on the UK calendar', () => {
        const endsAt = new Date('2026-10-15T22:59:59Z');
        expect(promoOfferEndLabel(endsAt, 'en')).toBe('15 October');
        expect(promoOfferEndLabel(endsAt, 'fr')).toBe('15 octobre');
        expect(promoOfferEndLabel(endsAt, 'de')).toBe('15. Oktober');
    });
});

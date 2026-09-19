import {
    PROMO_ALL_PRO_END,
    PROMO_COUNTDOWN_DAYS,
    PROMO_EXPIRED_GRACE_DAYS,
    promoCountdownTitle,
    promoIntroPriceString,
    promoLossLines,
    promoPhase,
    shouldShowPromoExpiryBanner,
} from '../lib/promo';

const H = 3_600_000;
const D = 24 * H;
const END = PROMO_ALL_PRO_END.getTime();
const at = (offsetMs: number) => new Date(END + offsetMs);

describe('promoPhase', () => {
    it('is quiet while more than the countdown window remains', () => {
        expect(promoPhase(at(-(PROMO_COUNTDOWN_DAYS + 1) * D))).toBe('quiet');
        expect(promoPhase(at(-30 * D))).toBe('quiet');
    });

    it('enters the countdown at exactly the countdown window', () => {
        expect(promoPhase(at(-PROMO_COUNTDOWN_DAYS * D))).toBe('countdown');
        expect(promoPhase(at(-1 * H))).toBe('countdown');
    });

    it('is expired from the end instant through the grace window', () => {
        expect(promoPhase(at(0))).toBe('expired');
        expect(promoPhase(at(PROMO_EXPIRED_GRACE_DAYS * D - 1000))).toBe('expired');
    });

    it('is over once the grace window has passed', () => {
        expect(promoPhase(at(PROMO_EXPIRED_GRACE_DAYS * D))).toBe('over');
    });
});

describe('promoCountdownTitle', () => {
    it('counts days while more than a day remains', () => {
        expect(promoCountdownTitle(at(-3 * D - H))).toEqual({
            template: 'Your free Pro ends in {days} days',
            vars: { '{days}': '4' },
        });
    });

    it('says tomorrow for the whole final day — 00:00 UTC on 1 Oct is 01:00 BST, so it never says today', () => {
        expect(promoCountdownTitle(at(-20 * H)).template).toBe('Your free Pro ends tomorrow');
        expect(promoCountdownTitle(at(-1 * H)).template).toBe('Your free Pro ends tomorrow');
    });
});

describe('promoLossLines', () => {
    it('is empty when the user has nothing personal to lose', () => {
        expect(promoLossLines({ atlasChatsThisMonth: 0, importedTransactions: 0 })).toEqual([]);
    });

    it('does not cite a single Atlas chat', () => {
        expect(promoLossLines({ atlasChatsThisMonth: 1, importedTransactions: 0 })).toEqual([]);
    });

    it('cites both numbers when both make the point', () => {
        const lines = promoLossLines({ atlasChatsThisMonth: 42, importedTransactions: 118 });
        expect(lines.map(l => l.vars['{count}'])).toEqual(['42', '118']);
        expect(lines[0].template).toContain('Atlas');
        expect(lines[1].template).toContain('screenshots');
    });
});

describe('promoIntroPriceString', () => {
    const pkg = (price: number, intro?: { price: number; priceString: string } | null) => ({
        product: { price, introPrice: intro },
    });

    it('returns null with no packages or no intro price', () => {
        expect(promoIntroPriceString(null)).toBeNull();
        expect(promoIntroPriceString([pkg(6.99)])).toBeNull();
        expect(promoIntroPriceString([pkg(6.99, null)])).toBeNull();
    });

    it('ignores free trials and intro prices that are not a discount', () => {
        expect(promoIntroPriceString([pkg(6.99, { price: 0, priceString: '£0.00' })])).toBeNull();
        expect(promoIntroPriceString([pkg(6.99, { price: 6.99, priceString: '£6.99' })])).toBeNull();
    });

    it('returns the cheapest real intro price across packages', () => {
        expect(
            promoIntroPriceString([
                pkg(69.99, { price: 39.99, priceString: '£39.99' }),
                pkg(6.99, { price: 2.99, priceString: '£2.99' }),
            ]),
        ).toBe('£2.99');
    });
});

describe('shouldShowPromoExpiryBanner', () => {
    const noSub = { entitlements: { active: {} } };
    const realSub = { entitlements: { active: { stash_ai_pro: {} } } };
    const oldAccount = new Date(END - 60 * D);
    const newAccount = new Date(END + 2 * D);

    it('hides for real subscribers in every phase', () => {
        expect(shouldShowPromoExpiryBanner({ now: at(-2 * D), customerInfo: realSub, accountCreatedAt: oldAccount })).toBe(false);
        expect(shouldShowPromoExpiryBanner({ now: at(2 * D), customerInfo: realSub, accountCreatedAt: oldAccount })).toBe(false);
    });

    it('hides for open-ended comped accounts, which never had the promo', () => {
        expect(shouldShowPromoExpiryBanner({ now: at(-2 * D), customerInfo: noSub, accountCreatedAt: oldAccount, openEndedPro: true })).toBe(false);
        expect(shouldShowPromoExpiryBanner({ now: at(2 * D), customerInfo: noSub, accountCreatedAt: oldAccount, openEndedPro: true })).toBe(false);
    });

    it('hides for a creator gift, whose free month starts when the promo ends', () => {
        // JSMCC banked during the promotion: 1 Oct -> 1 Nov. Warning this user
        // that their free Pro stops on 1 October — seven days out, and again on
        // the morning it begins — contradicts what the creator card told them
        // and walks them into a paywall for something they already hold.
        const giftUntil = new Date(END + 31 * D);
        expect(shouldShowPromoExpiryBanner({ now: at(-7 * D), customerInfo: noSub, accountCreatedAt: oldAccount, grantedProUntil: giftUntil })).toBe(false);
        expect(shouldShowPromoExpiryBanner({ now: at(2 * D), customerInfo: noSub, accountCreatedAt: oldAccount, grantedProUntil: giftUntil })).toBe(false);
        // A plain promo grant ends exactly at the promo end and is not exempt.
        expect(shouldShowPromoExpiryBanner({ now: at(-7 * D), customerInfo: noSub, accountCreatedAt: oldAccount, grantedProUntil: new Date(END) })).toBe(true);
        // An unreadable grant fails open: the countdown still shows.
        expect(shouldShowPromoExpiryBanner({ now: at(-7 * D), customerInfo: noSub, accountCreatedAt: oldAccount, grantedProUntil: null })).toBe(true);
    });

    it('shows during the promo when RevenueCat is unavailable', () => {
        expect(shouldShowPromoExpiryBanner({ now: at(-2 * D), customerInfo: null, accountCreatedAt: null })).toBe(true);
    });

    it('after expiry only shows to accounts that had the promo', () => {
        expect(shouldShowPromoExpiryBanner({ now: at(2 * D), customerInfo: noSub, accountCreatedAt: oldAccount })).toBe(true);
        expect(shouldShowPromoExpiryBanner({ now: at(2 * D), customerInfo: noSub, accountCreatedAt: newAccount })).toBe(false);
        expect(shouldShowPromoExpiryBanner({ now: at(2 * D), customerInfo: noSub, accountCreatedAt: null })).toBe(false);
    });

    it('hides once the grace window has passed', () => {
        expect(shouldShowPromoExpiryBanner({ now: at(20 * D), customerInfo: noSub, accountCreatedAt: oldAccount })).toBe(false);
    });
});

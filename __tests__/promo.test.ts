import {
    PROMO_ALL_PRO_END,
    isPromoWindowActive,
    promoDaysLeft,
    shouldShowPromoBanner,
} from '../lib/promo';

describe('PROMO_ALL_PRO_END', () => {
    // Pinned because the server grant (referral_pro_until) is stamped with this
    // exact instant — see
    // supabase/migrations/20260807120000_promo_extend_all_pro_to_aug31.sql.
    // If one moves without the other, the banner and the entitlement disagree.
    it('matches the server-side promo end instant', () => {
        expect(PROMO_ALL_PRO_END.toISOString()).toBe('2026-10-01T00:00:00.000Z');
    });
});

describe('isPromoWindowActive', () => {
    it('is active the day before the promo ends', () => {
        const dayBefore = new Date(PROMO_ALL_PRO_END.getTime() - 24 * 60 * 60 * 1000);
        expect(isPromoWindowActive(dayBefore)).toBe(true);
    });

    it('is inactive at exactly the end instant', () => {
        expect(isPromoWindowActive(new Date(PROMO_ALL_PRO_END.getTime()))).toBe(false);
    });

    it('is inactive after the end instant', () => {
        const after = new Date(PROMO_ALL_PRO_END.getTime() + 1000);
        expect(isPromoWindowActive(after)).toBe(false);
    });
});

describe('promoDaysLeft', () => {
    it('returns 14 when exactly 14 days out', () => {
        const fourteenDaysOut = new Date(PROMO_ALL_PRO_END.getTime() - 14 * 24 * 60 * 60 * 1000);
        expect(promoDaysLeft(fourteenDaysOut)).toBe(14);
    });

    it('returns 1 when 12 hours out', () => {
        const twelveHoursOut = new Date(PROMO_ALL_PRO_END.getTime() - 12 * 60 * 60 * 1000);
        expect(promoDaysLeft(twelveHoursOut)).toBe(1);
    });

    it('returns 0 after the promo has ended', () => {
        const after = new Date(PROMO_ALL_PRO_END.getTime() + 24 * 60 * 60 * 1000);
        expect(promoDaysLeft(after)).toBe(0);
    });
});

describe('shouldShowPromoBanner', () => {
    const activeNow = new Date(PROMO_ALL_PRO_END.getTime() - 24 * 60 * 60 * 1000);
    const afterEnd = new Date(PROMO_ALL_PRO_END.getTime() + 1000);

    it('shows for a null customerInfo (RC unavailable) during an active window', () => {
        expect(
            shouldShowPromoBanner({ now: activeNow, customerInfo: null }),
        ).toBe(true);
    });

    it('hides for a real active stash_ai_pro entitlement', () => {
        expect(
            shouldShowPromoBanner({
                now: activeNow,
                customerInfo: { entitlements: { active: { stash_ai_pro: {} } } },
            }),
        ).toBe(false);
    });

    it('shows when the active entitlements map is empty', () => {
        expect(
            shouldShowPromoBanner({
                now: activeNow,
                customerInfo: { entitlements: { active: {} } },
            }),
        ).toBe(true);
    });

    it('hides an active entitlement once the promo window is over', () => {
        expect(
            shouldShowPromoBanner({
                now: afterEnd,
                customerInfo: { entitlements: { active: { stash_ai_pro: {} } } },
            }),
        ).toBe(false);
    });
});

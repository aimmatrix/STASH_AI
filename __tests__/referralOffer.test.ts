import {
    buildOfferCodeRedeemUrl,
    REFERRAL_OFFER_CODE,
    referralOfferEnabled,
} from '../lib/referralOffer';

describe('referral offer code', () => {
    it('builds the App Store redemption URL for the app id', () => {
        expect(REFERRAL_OFFER_CODE).toBe('STASHFRIENDWEEK');
        expect(buildOfferCodeRedeemUrl()).toBe(
            'https://apps.apple.com/redeem?ctx=offercodes&id=6760971684&code=STASHFRIENDWEEK',
        );
        expect(buildOfferCodeRedeemUrl('A B')).toContain('code=A%20B');
    });

    it('is off for an empty code and on Android', () => {
        expect(buildOfferCodeRedeemUrl('  ')).toBeNull();
        expect(referralOfferEnabled('ios', '')).toBe(false);
        expect(referralOfferEnabled('android')).toBe(false);
        expect(referralOfferEnabled('ios')).toBe(true);
    });
});

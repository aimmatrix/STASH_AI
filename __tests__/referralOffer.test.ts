import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../lib/supabase', () => ({ supabase: { auth: { getSession: jest.fn() }, from: jest.fn() } }));

import { supabase } from '../lib/supabase';
import {
    buildOfferCodeRedeemUrl,
    isReferredUser,
    REFERRAL_OFFER_CODE,
    REFERRED_FLAG_KEY,
    referralOfferEnabled,
} from '../lib/referralOffer';

const sb = supabase as unknown as { auth: { getSession: jest.Mock }; from: jest.Mock };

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

describe('isReferredUser', () => {
    beforeEach(async () => {
        await AsyncStorage.clear();
        jest.clearAllMocks();
    });

    it('trusts the local flag', async () => {
        await AsyncStorage.setItem(REFERRED_FLAG_KEY, '1');
        expect(await isReferredUser()).toBe(true);
        expect(sb.auth.getSession).not.toHaveBeenCalled();
    });

    it('falls back to profiles.referred_by and caches a yes', async () => {
        sb.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
        sb.from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { referred_by: 'r1' } }) }) }) });
        expect(await isReferredUser()).toBe(true);
        expect(await AsyncStorage.getItem(REFERRED_FLAG_KEY)).toBe('1');
    });

    it('is false for no referrer, anonymous sessions and read failures', async () => {
        sb.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
        sb.from.mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { referred_by: null } }) }) }) });
        expect(await isReferredUser()).toBe(false);
        sb.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'a', is_anonymous: true } } } });
        expect(await isReferredUser()).toBe(false);
        sb.auth.getSession.mockRejectedValue(new Error('x'));
        expect(await isReferredUser()).toBe(false);
    });
});

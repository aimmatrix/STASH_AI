import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Purchases from 'react-native-purchases';
import { act, render } from '@testing-library/react-native';
import { PendingReferralRedemptionHost } from '../components/referral/PendingReferralRedemptionHost';
import { savePendingRedemption } from '../lib/pendingReferralRedemption';
import { REDEEM_CHECK_SCHEDULE_MS } from '../lib/referralOfferRedeem';
import { getSubscriptionStatus } from '../lib/subscription';

// Cold-launch recovery runs the REAL bounded watch (lib/referralOfferRedeem.ts). It must
// never receipt-sync: on a shared Apple ID Purchases.syncPurchases() can move another Stash
// account's purchase onto this one (the rule lib/promoOffer.ts already follows).
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1', is_anonymous: false }, isLoading: false }) }));
jest.mock('../context/ProStatusContext', () => ({ useProStatus: () => ({ refreshProStatus: jest.fn() }) }));
jest.mock('../lib/supabase', () => ({ supabase: {
    auth: { getUser: jest.fn(), getSession: jest.fn() }, from: jest.fn(),
} }));
jest.mock('../lib/analytics', () => ({ Analytics: { freeTrialStarted: jest.fn(), referralOfferTrialDetected: jest.fn() } }));
jest.mock('../lib/notificationService', () => ({ scheduleTrialEndingReminder: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/proWelcome', () => ({ emitProWelcome: jest.fn().mockResolvedValue(undefined) }));
jest.mock('react-native-purchases', () => ({ __esModule: true, default: {
    getAppUserID: jest.fn().mockResolvedValue('u1'),
    syncPurchases: jest.fn().mockResolvedValue(undefined),
    invalidateCustomerInfoCache: jest.fn().mockResolvedValue(undefined),
} }));
jest.mock('../lib/subscription', () => ({ getSubscriptionStatus: jest.fn() }));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { supabase } = require('../lib/supabase');

it('cold-launch recovery polls with a cache refresh and a status read, and never calls syncPurchases', async () => {
    jest.useFakeTimers();
    try {
        jest.clearAllMocks();
        await AsyncStorage.clear();
        (supabase.auth.getUser as jest.Mock).mockResolvedValue({ data: { user: { id: 'u1' } } });
        (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
        (Purchases.getAppUserID as jest.Mock).mockResolvedValue('u1');
        (getSubscriptionStatus as jest.Mock).mockResolvedValue({ isPro: false });
        await savePendingRedemption('u1', false);

        render(<PendingReferralRedemptionHost />);
        await act(async () => { await jest.advanceTimersByTimeAsync(REDEEM_CHECK_SCHEDULE_MS[REDEEM_CHECK_SCHEDULE_MS.length - 1] + 1000); });

        expect(getSubscriptionStatus).toHaveBeenCalledTimes(REDEEM_CHECK_SCHEDULE_MS.length);
        expect(Purchases.invalidateCustomerInfoCache).toHaveBeenCalledTimes(REDEEM_CHECK_SCHEDULE_MS.length);
        expect(Purchases.syncPurchases).not.toHaveBeenCalled();
    } finally {
        jest.useRealTimers();
    }
});

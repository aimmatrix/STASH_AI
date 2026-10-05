import { readFileSync } from 'fs';
import { join } from 'path';
import { supabase } from '../lib/supabase';
import Purchases from 'react-native-purchases';

import { Analytics } from '../lib/analytics';
import { scheduleTrialEndingReminder } from '../lib/notificationService';
import { emitProWelcome } from '../lib/proWelcome';
import { getSubscriptionStatus } from '../lib/subscription';
import { finishOfferCodeRedemption, REDEEM_CHECK_SCHEDULE_MS, watchOfferCodeRedemption } from '../lib/referralOfferRedeem';
jest.mock('../lib/supabase', () => ({ supabase: {
    auth: { getUser: jest.fn(), getSession: jest.fn() }, from: jest.fn(),
} }));
jest.mock('../lib/analytics', () => ({ Analytics: { freeTrialStarted: jest.fn(), referralOfferTrialDetected: jest.fn() } }));
jest.mock('../lib/notificationService', () => ({ scheduleTrialEndingReminder: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../lib/proWelcome', () => ({ emitProWelcome: jest.fn().mockResolvedValue(undefined) }));
jest.mock('react-native-purchases', () => ({ __esModule: true, default: { getAppUserID: jest.fn().mockResolvedValue('u1'), syncPurchases: jest.fn().mockResolvedValue(undefined), invalidateCustomerInfoCache: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('../lib/subscription', () => ({ getSubscriptionStatus: jest.fn() }));

const status = getSubscriptionStatus as jest.Mock;
const none = { isPro: false };
const trial = () => ({
    isPro: true,
    customerInfo: { entitlements: { active: { stash_ai_pro: {
        periodType: 'TRIAL',
        expirationDate: new Date(Date.now() + 7 * 86400000).toISOString(),
    } } } },
});

async function advance(ms: number) {
    await jest.advanceTimersByTimeAsync(ms);
}

describe('watchOfferCodeRedemption', () => {
    beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks();
        (supabase.auth.getUser as jest.Mock).mockResolvedValue({ data: { user: { id: 'u1' } } });
        (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
        (Purchases.getAppUserID as jest.Mock).mockResolvedValue('u1');
        (Purchases.syncPurchases as jest.Mock).mockResolvedValue(undefined);
        (supabase.from as jest.Mock).mockReturnValue({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { referred_by: 'referrer' }, error: null }) }) }) });
    });
    afterEach(() => jest.useRealTimers());

    it('keeps retrying until the entitlement appears, then does the follow-ups once', async () => {
        status.mockResolvedValue(none);
        const found = jest.fn();
        watchOfferCodeRedemption(found);
        await advance(0);
        expect(status).toHaveBeenCalledTimes(1);
        // The poll drops RevenueCat's cache and re-reads status (like lib/promoOffer.ts);
        // it never receipt-syncs, which can move another account's purchase onto this one.
        expect(Purchases.invalidateCustomerInfoCache).toHaveBeenCalledTimes(1);
        expect((Purchases.invalidateCustomerInfoCache as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(status.mock.invocationCallOrder[0]);
        expect(Purchases.syncPurchases).not.toHaveBeenCalled();
        await advance(3000);
        expect(status).toHaveBeenCalledTimes(2);
        status.mockResolvedValue(trial());
        await advance(5000); // t = 8s
        expect(status).toHaveBeenCalledTimes(3);
        expect(found).toHaveBeenCalledTimes(1);
        expect(Analytics.freeTrialStarted).toHaveBeenCalledTimes(1);
        expect(scheduleTrialEndingReminder).toHaveBeenCalledTimes(1);
        expect(emitProWelcome).toHaveBeenCalledTimes(1);
        // Remaining checks are cancelled: nothing runs twice.
        await advance(120000);
        expect(status).toHaveBeenCalledTimes(3);
        expect(emitProWelcome).toHaveBeenCalledTimes(1);
        expect(Purchases.syncPurchases).not.toHaveBeenCalled();
    });

    it('never receipt-syncs on any poll of the full schedule, and refreshes the cache on each one', async () => {
        status.mockResolvedValue(none);
        watchOfferCodeRedemption(jest.fn(), 'u1', jest.fn());
        await advance(REDEEM_CHECK_SCHEDULE_MS[REDEEM_CHECK_SCHEDULE_MS.length - 1] + 1000);
        expect(status).toHaveBeenCalledTimes(REDEEM_CHECK_SCHEDULE_MS.length);
        expect(Purchases.invalidateCustomerInfoCache).toHaveBeenCalledTimes(REDEEM_CHECK_SCHEDULE_MS.length);
        expect(Purchases.syncPurchases).not.toHaveBeenCalled();
    });

    it('gives up at the end of the schedule without any follow-ups', async () => {
        status.mockResolvedValue(none);
        const found = jest.fn();
        const exhausted = jest.fn();
        watchOfferCodeRedemption(found, 'u1', exhausted);
        await advance(REDEEM_CHECK_SCHEDULE_MS[REDEEM_CHECK_SCHEDULE_MS.length - 1] + 1000);
        expect(status).toHaveBeenCalledTimes(REDEEM_CHECK_SCHEDULE_MS.length);
        await advance(300000);
        expect(exhausted).toHaveBeenCalledTimes(1);
        expect(status).toHaveBeenCalledTimes(REDEEM_CHECK_SCHEDULE_MS.length);
        expect(found).not.toHaveBeenCalled();
        expect(emitProWelcome).not.toHaveBeenCalled();
        expect(scheduleTrialEndingReminder).not.toHaveBeenCalled();
    });

    it('suppresses follow-ups when cancelled while status is in flight', async () => {
        let resolveStatus!: (value: unknown) => void;
        status.mockReturnValue(new Promise(resolve => { resolveStatus = resolve; }));
        const cancel = watchOfferCodeRedemption(jest.fn(), 'u1');
        await advance(0);
        cancel();
        resolveStatus(trial());
        await advance(1);
        expect(Analytics.referralOfferTrialDetected).not.toHaveBeenCalled();
        expect(emitProWelcome).not.toHaveBeenCalled();
    });

    it('stops when cancelled (unmount or a new redeem)', async () => {
        status.mockResolvedValue(none);
        const cancel = watchOfferCodeRedemption();
        await advance(0);
        cancel();
        await advance(300000);
        expect(status).toHaveBeenCalledTimes(1);
    });
});

describe('offer-code reconciliation', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        status.mockResolvedValue(trial());
        (supabase.auth.getUser as jest.Mock).mockResolvedValue({ data: { user: { id: 'u1' } } });
        (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
        (Purchases.getAppUserID as jest.Mock).mockResolvedValue('u1');
        (Purchases.syncPurchases as jest.Mock).mockResolvedValue(undefined);
    });
    it.each([
        [{ data: { referred_by: 'referrer' }, error: null }, true],
        [{ data: { referred_by: null }, error: null }, false],
        [{ data: null, error: { message: 'offline' } }, null],
        [{ data: null, error: null }, null],
    ])('reports linkage without the code, URL or referrer identity: %j', async (result, expected) => {
        const eq = jest.fn().mockReturnValue({ maybeSingle: async () => result });
        const select = jest.fn().mockReturnValue({ eq });
        (supabase.from as jest.Mock).mockReturnValue({ select });
        expect(await finishOfferCodeRedemption()).toBe(true);
        expect(select).toHaveBeenCalledWith('referred_by');
        expect(eq).toHaveBeenCalledWith('id', 'u1');
        expect(Analytics.referralOfferTrialDetected).toHaveBeenCalledWith({ referred_by_linked: expected });
    });
    it('does not report a paid or expired entitlement as an offer-code trial', async () => {
        const paid = trial();
        paid.customerInfo.entitlements.active.stash_ai_pro.periodType = 'NORMAL';
        status.mockResolvedValue(paid);
        expect(await finishOfferCodeRedemption()).toBe(false);
        expect(Analytics.referralOfferTrialDetected).not.toHaveBeenCalled();
    });
});

it('does not read into another RevenueCat identity', async () => {
    jest.clearAllMocks();
    (supabase.auth.getUser as jest.Mock).mockResolvedValue({ data: { user: { id: 'u1' } } });
    (Purchases.getAppUserID as jest.Mock).mockResolvedValue('u2');
    expect(await finishOfferCodeRedemption('u1')).toBe(false);
    expect(Purchases.syncPurchases).not.toHaveBeenCalled();
    expect(Purchases.invalidateCustomerInfoCache).not.toHaveBeenCalled();
    expect(status).not.toHaveBeenCalled();
});
it('does not celebrate after the signed-in account changes', async () => {
    jest.clearAllMocks();
    (supabase.auth.getUser as jest.Mock).mockResolvedValue({ data: { user: { id: 'u1' } } });
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { user: { id: 'u2' } } } });
    (Purchases.getAppUserID as jest.Mock).mockResolvedValue('u1');
    status.mockResolvedValue(trial());
    expect(await finishOfferCodeRedemption('u1')).toBe(false);
    expect(Analytics.referralOfferTrialDetected).not.toHaveBeenCalled();
    expect(emitProWelcome).not.toHaveBeenCalled();
});
it('a failed status read leaves the attempt retryable without false follow-ups', async () => {
    jest.clearAllMocks();
    (supabase.auth.getUser as jest.Mock).mockResolvedValue({ data: { user: { id: 'u1' } } });
    (Purchases.getAppUserID as jest.Mock).mockResolvedValue('u1');
    status.mockRejectedValueOnce(new Error('offline'));
    expect(await finishOfferCodeRedemption('u1')).toBe(false);
    expect(emitProWelcome).not.toHaveBeenCalled();
    expect(Purchases.syncPurchases).not.toHaveBeenCalled();
});
it('a failed cache invalidation is best-effort: the status read still decides', async () => {
    jest.clearAllMocks();
    (supabase.auth.getUser as jest.Mock).mockResolvedValue({ data: { user: { id: 'u1' } } });
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    (Purchases.getAppUserID as jest.Mock).mockResolvedValue('u1');
    (Purchases.invalidateCustomerInfoCache as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    status.mockResolvedValue(none);
    expect(await finishOfferCodeRedemption('u1')).toBe(false);
    expect(status).toHaveBeenCalledTimes(1);
    expect(Purchases.syncPurchases).not.toHaveBeenCalled();
});
it('the redeem watch source never calls syncPurchases (promoOffer.ts rule)', () => {
    const src = readFileSync(join(__dirname, '../lib/referralOfferRedeem.ts'), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(src).not.toMatch(/syncPurchases\s*\(/);
});

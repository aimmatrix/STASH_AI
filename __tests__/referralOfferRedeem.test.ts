jest.mock('../lib/analytics', () => ({ Analytics: { freeTrialStarted: jest.fn() } }));
jest.mock('../lib/notificationService', () => ({ scheduleTrialEndingReminder: jest.fn() }));
jest.mock('../lib/proWelcome', () => ({ emitProWelcome: jest.fn() }));
jest.mock('react-native-purchases', () => ({ __esModule: true, default: { invalidateCustomerInfoCache: jest.fn().mockResolvedValue(undefined) } }));
jest.mock('../lib/subscription', () => ({ getSubscriptionStatus: jest.fn() }));

import { Analytics } from '../lib/analytics';
import { scheduleTrialEndingReminder } from '../lib/notificationService';
import { emitProWelcome } from '../lib/proWelcome';
import { getSubscriptionStatus } from '../lib/subscription';
import { REDEEM_CHECK_SCHEDULE_MS, watchOfferCodeRedemption } from '../lib/referralOfferRedeem';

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
    beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); });
    afterEach(() => jest.useRealTimers());

    it('keeps retrying until the entitlement appears, then does the follow-ups once', async () => {
        status.mockResolvedValue(none);
        const found = jest.fn();
        watchOfferCodeRedemption(found);
        await advance(0);
        expect(status).toHaveBeenCalledTimes(1);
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
    });

    it('gives up at the end of the schedule without any follow-ups', async () => {
        status.mockResolvedValue(none);
        const found = jest.fn();
        watchOfferCodeRedemption(found);
        await advance(REDEEM_CHECK_SCHEDULE_MS[REDEEM_CHECK_SCHEDULE_MS.length - 1] + 1000);
        expect(status).toHaveBeenCalledTimes(REDEEM_CHECK_SCHEDULE_MS.length);
        await advance(300000);
        expect(status).toHaveBeenCalledTimes(REDEEM_CHECK_SCHEDULE_MS.length);
        expect(found).not.toHaveBeenCalled();
        expect(emitProWelcome).not.toHaveBeenCalled();
        expect(scheduleTrialEndingReminder).not.toHaveBeenCalled();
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

// lib/referralOfferRedeem.ts
//
// What happens after the user returns from the App Store offer-code sheet.
// Kept apart from lib/referralOffer.ts so lib/referral.ts stays light.

import { Analytics } from './analytics';
import { scheduleTrialEndingReminder } from './notificationService';
import { emitProWelcome } from './proWelcome';
import { getSubscriptionStatus } from './subscription';

/** RevenueCat entitlement id (same as lib/subscription.ts). */
const ENTITLEMENT_ID = 'stash_ai_pro';

/**
 * After the user comes back from the App Store redemption sheet: re-read the
 * subscription (forceSync also updates the profile) and, if a trial is now
 * running, do what a paywall purchase does: trial analytics, the day-2
 * trial-ending reminder, and the Pro welcome. Returns true once a running trial is seen (a Pro user who cancelled the sheet is not celebrated).
 */
export async function finishOfferCodeRedemption(): Promise<boolean> {
    try {
        const status = await getSubscriptionStatus({ forceSync: true });
        if (!status.isPro) return false;
        const ent = (status.customerInfo?.entitlements?.active as Record<string, { periodType?: string; expirationDate?: string | null }> | undefined)
            ?.[ENTITLEMENT_ID];
        const end = ent?.expirationDate ? Date.parse(ent.expirationDate) : NaN;
        const isTrial = ent?.periodType === 'TRIAL' && Number.isFinite(end) && end > Date.now();
        if (isTrial) {
            const days = Math.ceil((end - Date.now()) / 86400000);
            try { Analytics.freeTrialStarted({ trigger: 'referral_offer_code', trial_length: days }); } catch { /* best-effort */ }
            void scheduleTrialEndingReminder({ trialDays: days });
            void emitProWelcome({ trigger: 'purchase', plan: 'monthly' });
        }
        return isTrial;
    } catch {
        return false;
    }
}

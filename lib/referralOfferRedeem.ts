// lib/referralOfferRedeem.ts
//
// What happens after the user returns from the App Store offer-code sheet.
// Kept apart from lib/referralOffer.ts so lib/referral.ts stays light.

import { supabase } from './supabase';
import { withDeadline } from './withDeadline';
import Purchases from 'react-native-purchases';
import { Analytics } from './analytics';
import { scheduleTrialEndingReminder } from './notificationService';
import { emitProWelcome } from './proWelcome';
import { getSubscriptionStatus } from './subscription';

/** RevenueCat entitlement id (same as lib/subscription.ts). */
const ENTITLEMENT_ID = 'stash_ai_pro';

/**
 * After the user comes back from the App Store redemption sheet: re-read the
 * subscription (the cached customer info is dropped first; forceSync also
 * updates the profile) and, if a trial is now
 * running, do what a paywall purchase does: trial analytics, the day-2
 * trial-ending reminder, and the Pro welcome. Returns true once a running trial is seen (a Pro user who cancelled the sheet is not celebrated).
 */
export async function finishOfferCodeRedemption(
    expectedUserId?: string,
    isCurrent: () => boolean = () => true,
): Promise<boolean> {
    try {
        const { data: { user } } = await withDeadline(supabase.auth.getUser(), 4000);
        if (!user || user.is_anonymous || (expectedUserId && user.id !== expectedUserId) || !isCurrent()) return false;
        // Never read into an anonymous/different RevenueCat account.
        if (await withDeadline(Purchases.getAppUserID(), 4000) !== user.id || !isCurrent()) return false;
        // Redemption happens in the App Store app, outside ours; RevenueCat's own
        // transaction listener picks it up. Drop its cached customer info and read
        // the subscription again, exactly like lib/promoOffer.ts. Deliberately NOT
        // Purchases.syncPurchases(): on a shared Apple ID it can move another Stash
        // account's purchase onto this one, and this watch polls it up to six times
        // (and again on a cold-launch recovery).
        try { await withDeadline(Purchases.invalidateCustomerInfoCache(), 4000); } catch { /* best-effort */ }
        if (!isCurrent()) return false;
        const status = await withDeadline(getSubscriptionStatus({ forceSync: true }), 8000);
        if (!status.isPro || !isCurrent()) return false;
        const ent = (status.customerInfo?.entitlements?.active as Record<string, { periodType?: string; expirationDate?: string | null }> | undefined)
            ?.[ENTITLEMENT_ID];
        const end = ent?.expirationDate ? Date.parse(ent.expirationDate) : NaN;
        const isTrial = ent?.periodType === 'TRIAL' && Number.isFinite(end) && end > Date.now();
        if (isTrial) {
            // Reconciliation only: a shared App Store code is not proof of a
            // referral. Null distinguishes a failed profile read from unlinked.
            let linked: boolean | null = null;
            try {
                const { data, error } = await withDeadline(Promise.resolve(supabase
                    .from('profiles').select('referred_by').eq('id', user.id).maybeSingle()), 4000);
                if (!error && data) linked = !!data.referred_by;
            } catch { /* unknown is reported as null */ }
            const { data: { session } } = await withDeadline(supabase.auth.getSession(), 4000);
            if (session?.user.id !== user.id || !isCurrent()) return false;
            try { Analytics.referralOfferTrialDetected({ referred_by_linked: linked }); } catch { /* best-effort */ }
            const days = Math.ceil((end - Date.now()) / 86400000);
            try { Analytics.freeTrialStarted({ trigger: 'referral_offer_code', trial_length: days }); } catch { /* best-effort */ }
            void scheduleTrialEndingReminder({ trialDays: days }).catch(() => {});
            void emitProWelcome({ trigger: 'purchase', plan: 'monthly' }).catch(() => {});
        }
        return isTrial;
    } catch {
        return false;
    }
}

/** Milliseconds after the user returns from the sheet at which to re-check. */
export const REDEEM_CHECK_SCHEDULE_MS = [0, 3000, 8000, 15000, 30000, 60000];

/**
 * Apple can take a while to hand the new receipt to RevenueCat, so one or two
 * checks are not enough. Re-check on a bounded schedule until a running trial
 * is seen (follow-ups run exactly once, inside finishOfferCodeRedemption) or
 * the schedule ends. Returns a cancel function; call it on unmount or before
 * starting a new watch.
 */
export function watchOfferCodeRedemption(onFound?: () => void, userId?: string, onExhausted?: () => void): () => void {
    let stopped = false;
    let inFlight = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const stop = () => {
        stopped = true;
        timers.forEach(clearTimeout);
        timers.length = 0;
    };
    const attempt = async () => {
        if (stopped || inFlight) return;
        inFlight = true;
        try {
            const found = await finishOfferCodeRedemption(userId, () => !stopped);
            if (found && !stopped) {
                stop();
                onFound?.();
            }
        } finally {
            inFlight = false;
        }
    };
    timers.push(setTimeout(() => {
        if (stopped) return;
        stop();
        onExhausted?.();
    }, 75000));
    for (const ms of REDEEM_CHECK_SCHEDULE_MS) timers.push(setTimeout(() => { void attempt(); }, ms));
    return stop;
}

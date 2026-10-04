import { Platform } from 'react-native';
import Purchases, { INTRO_ELIGIBILITY_STATUS, type PurchasesPackage, type SubscriptionOption } from 'react-native-purchases';
import { withDeadline } from './withDeadline';
import { playPaidFirstMonthIntro } from './introOffer';

/**
 * Free days in a Google Play subscription option, or null when it has none.
 *
 * Play only lists the offers this account may use, so the option's own free
 * phase is both the eligibility and the length. An option that also has a
 * paid intro phase gets null: "Free for 7 days, then £44.99 a year." would
 * name the wrong price for the period after the trial.
 */
export function playFreeTrialDays(option: SubscriptionOption | null | undefined): number | null {
    const phase = option?.freePhase;
    if (!phase || phase.price?.amountMicros !== 0 || option.introPhase) return null;
    // ISO-8601, e.g. P7D, P1W, P1M.
    const match = /^P(?:(\d+)Y)?(?:(\d+)M)?(?:(\d+)W)?(?:(\d+)D)?$/.exec(phase.billingPeriod?.iso8601 ?? '');
    if (!match) return null;
    const [years, months, weeks, days] = match.slice(1).map(n => Number(n ?? 0));
    const perCycle = years * 365 + months * 30 + weeks * 7 + days;
    const cycles = phase.billingCycleCount ?? 1;
    if (!(perCycle > 0) || !Number.isInteger(cycles) || cycles <= 0) return null;
    return perCycle * cycles;
}

/** Unknown/ineligible purchasers see the normal price, as the SDK recommends. */
export async function eligibleTrialProducts(packages: PurchasesPackage[]): Promise<Set<string>> {
    // RevenueCat's eligibility check always answers UNKNOWN on Android, which
    // hid the Play trial from every Android buyer. Play has already filtered
    // the offers, so the default option (what purchasePackage buys) answers it.
    if (Platform.OS === 'android') {
        // The tagged paid-first-month offer is authorised the same way: only
        // the offer Play selected for this account counts.
        return new Set(packages
            .filter(p => playFreeTrialDays(p.product?.defaultOption) !== null || !!playPaidFirstMonthIntro(p))
            .map(p => p.product.identifier));
    }
    // Free trials AND paid introductory offers both need a confirmed-eligible user.
    const ids = packages.filter(p => !!p.product.introPrice).map(p => p.product.identifier);
    if (!ids.length) return new Set();
    try {
        const eligibility = await withDeadline(Purchases.checkTrialOrIntroductoryPriceEligibility(ids), 4000);
        return new Set(ids.filter(id => eligibility[id]?.status === INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE));
    } catch {
        return new Set();
    }
}

/**
 * Free-trial days for what the paywall's button buys, or null.
 *
 * `playOption` is a Play offer bought instead of the default one (the student
 * offer). Its own free phase counts and the default option's does not, since
 * the default option's trial is not what that purchase gets.
 */
export function freeTrialDays(
    pkg: PurchasesPackage | null,
    eligible: Set<string>,
    playOption?: SubscriptionOption | null,
): number | null {
    if (Platform.OS === 'android' && pkg && playOption) return playFreeTrialDays(playOption);
    if (!pkg || !eligible.has(pkg.product.identifier)) return null;
    if (Platform.OS === 'android') return playFreeTrialDays(pkg.product.defaultOption);
    const intro = pkg.product.introPrice;
    if (intro?.price !== 0 || !Number.isFinite(intro.periodNumberOfUnits) || intro.periodNumberOfUnits <= 0) return null;
    const multiplier = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 }[intro.periodUnit];
    return multiplier ? intro.periodNumberOfUnits * multiplier : null;
}

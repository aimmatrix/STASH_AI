import { Platform } from 'react-native';
import type { PurchasesPackage, SubscriptionOption } from 'react-native-purchases';

/**
 * Paid introductory offer on the monthly plan ("£3.99 for your first month").
 *
 * The price is NEVER hardcoded: it is read from the store product, so the app is
 * right both before the store change (free trial or nothing) and after it. We only
 * advertise the one shape we have configured: a single paid month, cheaper than the
 * regular price, that this user is confirmed eligible for. Anything else falls back
 * to the regular price (and the free-trial path in lib/trialEligibility.ts).
 */
export interface PaidMonthIntro {
    /** Store-formatted intro price, e.g. "£3.99". */
    introPriceString: string;
    /** Store-formatted regular price, e.g. "£6.99". */
    regularPriceString: string;
}

type IntroLike = {
    price?: number;
    priceString?: string;
    cycles?: number;
    periodUnit?: string;
    periodNumberOfUnits?: number;
};

export type IntroPackageLike = {
    product: {
        identifier: string;
        price: number;
        priceString: string;
        introPrice?: IntroLike | null;
        defaultOption?: SubscriptionOption | null;
    };
};

/** Tag on the Play new-customer acquisition offer, never on developer offers. */
export const PLAY_PAID_MONTH_INTRO_TAG = 'monthly-paid-intro';

/** Google filters acquisition offers by eligibility; purchasePackage buys defaultOption. */
export function playPaidFirstMonthIntro(pkg: IntroPackageLike | null | undefined): PaidMonthIntro | null {
    const option = pkg?.product.defaultOption;
    if (!option || option.isBasePlan || !option.tags?.includes(PLAY_PAID_MONTH_INTRO_TAG)) return null;
    const phases = option.pricingPhases;
    if (phases?.length !== 2) return null; // no preceding trial or additional discounted phases
    const [intro, regular] = phases;
    // Play requires Single payment for one discounted month (recurring
    // discounts require at least two periods). NON_RECURRING counts are 0/null.
    const singlePayment = intro.recurrenceMode === 3
        && (intro.billingCycleCount === 0 || intro.billingCycleCount === null);
    const oneCycle = intro.recurrenceMode === 2 && intro.billingCycleCount === 1;
    if ((!singlePayment && !oneCycle) || regular.recurrenceMode !== 1) return null;
    if (intro.billingPeriod.unit !== 'MONTH' || intro.billingPeriod.value !== 1
        || regular.billingPeriod.unit !== 'MONTH' || regular.billingPeriod.value !== 1) return null;
    const price = intro.price.amountMicros;
    const regularPrice = regular.price.amountMicros;
    if (!Number.isFinite(price) || !Number.isFinite(regularPrice) || price <= 0 || price >= regularPrice) return null;
    if (!intro.price.formatted || !regular.price.formatted || intro.price.currencyCode !== regular.price.currencyCode) return null;
    return { introPriceString: intro.price.formatted, regularPriceString: regular.price.formatted };
}

export function paidFirstMonthIntro(
    pkg: IntroPackageLike | PurchasesPackage | null | undefined,
    eligible: Set<string>,
): PaidMonthIntro | null {
    if (!pkg) return null;
    const product = (pkg as IntroPackageLike).product;
    if (!product || !eligible.has(product.identifier)) return null;
    if (Platform.OS === 'android') return playPaidFirstMonthIntro(pkg);
    const intro = product.introPrice;
    if (!intro || typeof intro.priceString !== 'string' || !intro.priceString) return null;
    if (!Number.isFinite(intro.price) || !(typeof intro.price === 'number' && intro.price > 0)) return null;
    if (!Number.isFinite(product.price) || !(product.price > 0) || intro.price >= product.price) return null;
    if (intro.periodUnit !== 'MONTH' || intro.periodNumberOfUnits !== 1) return null;
    if (intro.cycles !== 1) return null;
    if (!product.priceString) return null;
    return { introPriceString: intro.priceString, regularPriceString: product.priceString };
}

/**
 * The intro price a banner outside the paywall may advertise ("Keep Pro from £3.99").
 *
 * Only a paid first month this user is CONFIRMED eligible for counts: `eligible` is
 * the set lib/trialEligibility.eligibleTrialProducts built from the store's own answer
 * (on iOS the SDK's eligibility check, on Android the offer Play selected for this
 * account), and it is empty while that is unknown. A package with an intro price the
 * user already used, or whose eligibility could not be read, advertises nothing, so
 * the banner falls back to plain "Keep Pro" rather than promise a price the paywall
 * will not charge. Free trials are never a "price to start". With several confirmed
 * packages the cheapest wins (first one when a price is not comparable).
 */
export function confirmedPaidIntroPriceString(
    packages: ReadonlyArray<IntroPackageLike | PurchasesPackage> | null | undefined,
    eligible: ReadonlySet<string> | null | undefined,
): string | null {
    if (!packages?.length || !eligible || eligible.size === 0) return null;
    let best: { priceString: string; price: number } | null = null;
    for (const pkg of packages) {
        const intro = paidFirstMonthIntro(pkg, eligible as Set<string>);
        if (!intro) continue;
        const raw = (pkg as IntroPackageLike).product.introPrice?.price;
        const price = typeof raw === 'number' && Number.isFinite(raw) ? raw : Number.POSITIVE_INFINITY;
        if (!best || price < best.price) best = { priceString: intro.introPriceString, price };
    }
    return best?.priceString ?? null;
}

/**
 * What the FIRST charge of a purchase actually was, for revenue reporting
 * (the revenue figure in analytics). `startedOnPaidIntro` must come from the store's own
 * answer about what was bought (the entitlement's period type, see
 * lib/subscription.purchasePackage `isPaidIntro`), never from what the paywall
 * advertised: only then is the first charge the intro price ("£3.99") instead of
 * the regular one ("£6.99"). Anything unproven or of an unexpected shape reports
 * the regular price, as before. A free trial is not handled here (it was always
 * reported at the regular price and still is).
 */
export function firstChargePrice(
    pkg: IntroPackageLike | PurchasesPackage,
    startedOnPaidIntro: boolean,
): number {
    const product = (pkg as IntroPackageLike).product;
    const regular = product.price;
    if (!startedOnPaidIntro) return regular;
    // The shape check the paywall used to advertise it; eligibility is the store's
    // problem and is already settled, so treat this package as eligible.
    if (!paidFirstMonthIntro(pkg, new Set([product.identifier]))) return regular;
    if (Platform.OS === 'android') {
        const micros = product.defaultOption?.pricingPhases?.[0]?.price?.amountMicros;
        return typeof micros === 'number' && Number.isFinite(micros) && micros > 0 ? micros / 1_000_000 : regular;
    }
    const intro = product.introPrice?.price;
    return typeof intro === 'number' && Number.isFinite(intro) && intro > 0 && intro < regular ? intro : regular;
}

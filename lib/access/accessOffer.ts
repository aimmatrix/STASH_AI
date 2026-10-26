// lib/access/accessOffer.ts
//
// Which store package a pilot member is offered, and the exact terms to show
// for it (EXPERIMENT.md; ACCEPTANCE B02–B04, B11). The store's own product
// and eligibility answer are the only source of a price: nothing here is
// hard-coded, and a label is never hidden to make an arm look right.
//
// - One personal MONTHLY membership for both arms. No annual, student,
//   lifetime or code offer is shown to the cohort (E04: same menu).
// - Arm A buys the product configured for A (the monthly product with the
//   paid first month). Its intro is shown only when the store confirms this
//   account is eligible; otherwise the regular terms are shown (B04).
// - Arm B buys the product configured for B (monthly, no introductory
//   offer). If the store would still apply an intro to it, the true terms are
//   shown and the mismatch is reported as a configuration error (B03).
// - No experiment: the default monthly package with its true terms.
// - The arm's product is looked up in the current offering, then in the
//   other offerings (a RevenueCat paywall test may be serving a different
//   current offering). If it is still missing or is not monthly, the member
//   gets the default monthly package with ITS true terms and the mismatch is
//   reported (armMismatch): a configuration error must never leave an expired
//   member with no way to subscribe.

import type { PurchasesOffering, PurchasesPackage } from 'react-native-purchases';
import { paidFirstMonthIntro, type IntroPackageLike } from '../introOffer';
import type { AccessArm, AccessExperiment } from './accessPolicy';

export interface AccessOfferTerms {
    kind: 'intro' | 'regular';
    productId: string;
    /** What the first paid month costs, store-formatted ("£3.99"). */
    firstPriceString: string;
    /** What every later month costs ("£6.99"). */
    renewalPriceString: string;
    /** The same two prices as numbers (store product), for the hero amount (PlanAmount). Null when the store gave none. */
    firstAmount?: number | null;
    renewalAmount?: number | null;
    currencyCode: string | null;
    arm: AccessArm | null;
    /** The store would apply an intro the arm does not plan for (reported, never hidden). */
    armMismatch: boolean;
}

export type AccessOfferResolution =
    | { status: 'ready'; terms: AccessOfferTerms; pkg: PurchasesPackage }
    | { status: 'unavailable'; reason: 'no_offering' | 'product_missing' | 'not_monthly' };

type PackageLike = IntroPackageLike & {
    identifier?: string;
    packageType?: string;
    product: IntroPackageLike['product'] & { currencyCode?: string; subscriptionPeriod?: string | null };
};

const finitePositive = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

/** The intro price as a number: iOS introPrice.price, Android's first pricing phase. */
function introAmount(pkg: PackageLike): number | null {
    const product = pkg.product as PackageLike['product'] & {
        defaultOption?: { pricingPhases?: { price?: { amountMicros?: number } }[] } | null;
    };
    const ios = finitePositive(product.introPrice?.price);
    if (ios !== null) return ios;
    const micros = finitePositive(product.defaultOption?.pricingPhases?.[0]?.price?.amountMicros);
    return micros === null ? null : micros / 1_000_000;
}

function isMonthly(pkg: PackageLike): boolean {
    if (pkg.packageType === 'MONTHLY') return true;
    return pkg.product.subscriptionPeriod === 'P1M';
}

/** Android product ids from RevenueCat are "<product>:<base plan>"; match either form. */
export function productMatches(pkg: Pick<PackageLike, 'product'>, wanted: string): boolean {
    const id = pkg.product.identifier;
    if (wanted.includes(':')) return id === wanted;
    return id === wanted || id.split(':')[0] === wanted;
}

/** The product id an arm buys on this platform, if configured. */
export function armProductFor(experiment: AccessExperiment | null, platform: string): string | undefined {
    if (!experiment) return undefined;
    return platform === 'android' ? experiment.products.android : experiment.products.ios;
}

export function resolveAccessOffer(args: {
    offering: Pick<PurchasesOffering, 'availablePackages' | 'monthly'> | null;
    /** Packages of the other offerings, searched for the arm's product when the current one lacks it. */
    otherPackages?: readonly unknown[];
    experiment: AccessExperiment | null;
    platform: 'ios' | 'android' | string;
    /** Product ids the store confirmed this account is eligible for an intro on (trialEligibility.eligibleTrialProducts). */
    introEligible: ReadonlySet<string>;
}): AccessOfferResolution {
    const { offering, experiment, platform, introEligible } = args;
    if (!offering || !offering.availablePackages?.length) return { status: 'unavailable', reason: 'no_offering' };
    const packages = offering.availablePackages as unknown as PackageLike[];
    const others = (args.otherPackages ?? []) as PackageLike[];

    let pkg: PackageLike | undefined;
    let armUnavailable = false;
    if (experiment) {
        const wanted = armProductFor(experiment, platform);
        const found = wanted ? (packages.find(p => productMatches(p, wanted)) ?? others.find(p => productMatches(p, wanted))) : undefined;
        if (found && isMonthly(found)) pkg = found;
        else armUnavailable = true;
    }
    if (!pkg) pkg = (offering.monthly as unknown as PackageLike | null) ?? packages.find(isMonthly);
    if (!pkg) return { status: 'unavailable', reason: 'product_missing' };
    if (!isMonthly(pkg)) return { status: 'unavailable', reason: 'not_monthly' };

    const intro = paidFirstMonthIntro(pkg, introEligible as Set<string>);
    const regular = pkg.product.priceString;
    const terms: AccessOfferTerms = intro
        ? {
            kind: 'intro', productId: pkg.product.identifier,
            firstPriceString: intro.introPriceString, renewalPriceString: intro.regularPriceString,
            firstAmount: introAmount(pkg), renewalAmount: finitePositive(pkg.product.price),
            currencyCode: pkg.product.currencyCode ?? null, arm: experiment?.arm ?? null,
            armMismatch: armUnavailable || experiment?.arm === 'B',
        }
        : {
            kind: 'regular', productId: pkg.product.identifier,
            firstPriceString: regular, renewalPriceString: regular,
            firstAmount: finitePositive(pkg.product.price), renewalAmount: finitePositive(pkg.product.price),
            currencyCode: pkg.product.currencyCode ?? null, arm: experiment?.arm ?? null,
            armMismatch: armUnavailable,
        };
    return { status: 'ready', terms, pkg: pkg as unknown as PurchasesPackage };
}

/** Did anything the person is agreeing to change between what was shown and the store's answer now? (S08 revalidation) */
export function termsChanged(shown: AccessOfferTerms | null, now: AccessOfferTerms | null): boolean {
    if (!shown || !now) return shown !== now;
    return shown.productId !== now.productId
        || shown.kind !== now.kind
        || shown.firstPriceString !== now.firstPriceString
        || shown.renewalPriceString !== now.renewalPriceString;
}

/**
 * The full terms sentence, as a translatable template + vars. "Renews until
 * cancelled" is always present; the intro sentence only when the store
 * confirmed it for this account.
 */
export function accessTermsCopy(terms: AccessOfferTerms): { template: string; vars: Record<string, string> } {
    if (terms.kind === 'intro') {
        return {
            template: '{first} for your first month, then {renewal} a month. Renews monthly until you cancel.',
            vars: { '{first}': terms.firstPriceString, '{renewal}': terms.renewalPriceString },
        };
    }
    return {
        template: '{renewal} a month. Renews monthly until you cancel.',
        vars: { '{renewal}': terms.renewalPriceString },
    };
}

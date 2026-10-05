// lib/onboardingOffer.ts
//
// The onboarding Pro offer (design canvas "Stash onboarding, Pro offer",
// 28 Sep 2026): one plan, shown once, right after the new account saves its
// plan. Two shapes:
//   - 'student': the £3.99 student monthly, 7 days free. Only while student
//     pricing is switched on server-side (student_pricing_settings.enabled)
//     AND the catalogue carries a student monthly product. A viewer who is not
//     yet verified checks a uni email first.
//   - 'regular': the ordinary monthly with its free trial. Used whenever the
//     student plan is not available, so the screen always offers something
//     honest.
// Turning student pricing on (or off) needs no app update.
//
// Google Play's student pricing is a one-period offer that reverts to the full
// price, so "then £3.99 a month" would not be true there. Only a standalone
// student product (the App Store's) counts; Android gets the regular plan.
//
// The picker is pure so the rules are tested without RevenueCat.

import { Platform } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { paidFirstMonthIntro, type PaidMonthIntro } from './introOffer';
import { getStudentStatus, isStudentPackage, type StudentStatus } from './studentVerification';
import { getOfferingWithStudentPackages, isLifetimePackage } from './subscription';
import { eligibleTrialProducts, freeTrialDays } from './trialEligibility';

export type OnboardingOfferKind = 'student' | 'regular';

export interface OnboardingOffer {
    kind: OnboardingOfferKind;
    pkg: PurchasesPackage;
    /** What a month costs after any free trial, e.g. "£3.99". */
    price: string;
    /** Free days this viewer gets, or null when the store says none. */
    trialDays: number | null;
    /**
     * The store's paid first month ("£3.99 for the first month, then £6.99")
     * for a confirmed-eligible viewer on the REGULAR monthly plan with no free
     * trial. Never set for student plans. The screen must show it: what is
     * charged today and what renews.
     */
    paidIntro?: PaidMonthIntro | null;
}

/** Monthly by RevenueCat package type or by the store's own period. */
export function isMonthlyPackage(pkg: PurchasesPackage | null | undefined): boolean {
    if (!pkg) return false;
    return pkg.packageType === 'MONTHLY' || pkg.product?.subscriptionPeriod === 'P1M';
}

/**
 * The student and regular monthly packages in an offering. `studentPricingOn`
 * is the server switch: without it there is no student package at all,
 * whatever the catalogue holds.
 */
export function pickOfferPackages(
    packages: readonly PurchasesPackage[],
    studentPricingOn: boolean,
    platform: string = Platform.OS,
): { student: PurchasesPackage | null; regular: PurchasesPackage | null } {
    const monthly = packages.filter(p => isMonthlyPackage(p) && !isLifetimePackage(p) && !!p.product?.priceString);
    return {
        student: studentPricingOn && platform === 'ios' ? monthly.find(p => isStudentPackage(p)) ?? null : null,
        regular: monthly.find(p => !isStudentPackage(p)) ?? null,
    };
}

export interface LoadedOnboardingOffer {
    student: OnboardingOffer | null;
    regular: OnboardingOffer | null;
    /** null when the status read failed; treated as "not a verified student". */
    status: StudentStatus | null;
    /** The RevenueCat offering served (the paywall experiment arm). */
    arm: string | null;
}

/**
 * Everything the offer screen needs, or null when there is nothing to sell
 * (Expo Go, offline, an empty catalogue). Never throws.
 */
export async function loadOnboardingOffer(): Promise<LoadedOnboardingOffer | null> {
    try {
        const [offering, status] = await Promise.all([
            getOfferingWithStudentPackages(),
            getStudentStatus().catch(() => null),
        ]);
        if (!offering) return null;
        const picked = pickOfferPackages(offering.availablePackages, status?.pricingEnabled === true);
        const pkgs = [picked.student, picked.regular].filter((p): p is PurchasesPackage => !!p);
        if (pkgs.length === 0) return null;
        const eligible = await eligibleTrialProducts(pkgs).catch(() => new Set<string>());
        const offer = (kind: OnboardingOfferKind, pkg: PurchasesPackage | null): OnboardingOffer | null =>
            pkg ? {
                kind,
                pkg,
                price: pkg.product.priceString,
                trialDays: freeTrialDays(pkg, eligible),
                paidIntro: kind === 'regular' && freeTrialDays(pkg, eligible) === null
                    ? paidFirstMonthIntro(pkg, eligible) : null,
            } : null;
        return {
            student: offer('student', picked.student),
            regular: offer('regular', picked.regular),
            status,
            arm: offering.identifier ?? null,
        };
    } catch {
        return null;
    }
}

/** A student offer can be bought straight away only by a verified student. */
export function needsStudentCheck(offer: OnboardingOffer, status: StudentStatus | null): boolean {
    return offer.kind === 'student' && status?.eligible !== true;
}

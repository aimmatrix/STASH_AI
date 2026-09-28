/**
 * The Pro offer a free user is about to see, in one place.
 *
 * Every in-context upsell (the Atlas "out of free chats" panel, ProGate, the
 * Pro sheets on scan / voice / nearby taps) says what the paywall will offer
 * before the user gets there: "Try Pro free for 7 days" and "Then £44.99 a
 * year. Cancel anytime." That promise must match what the paywall preselects,
 * so the paywall and these surfaces share `pickDefaultPackage` from here.
 *
 * Pure. `loadProOffer` (lib/proOfferLoad.ts) reads RevenueCat with these.
 */
import { PACKAGE_TYPE, type PurchasesPackage } from 'react-native-purchases';
import { isLifetimePackage } from './subscription';

export type { ProOffer } from './proOfferCopy';

/**
 * Yearly-period check that also covers RevenueCat CUSTOM packages (the
 * normal way an extra product such as the student annual is added to an
 * existing offering): `packageType` is 'CUSTOM' there, so fall back to the
 * store product's ISO-8601 subscription period ("P1Y").
 */
export function isAnnualPeriod(pkg: PurchasesPackage | null | undefined): boolean {
    if (!pkg) return false;
    if (pkg.packageType === PACKAGE_TYPE.ANNUAL) return true;
    const period = (pkg.product as { subscriptionPeriod?: string | null }).subscriptionPeriod ?? '';
    return /^P\d+Y$/i.test(period);
}

/** Substring that marks a Student product/package id (e.g. `stash_ai_student_annual`). */
const STUDENT_PRODUCT_MARKER = 'student';

/** True when a RevenueCat package is the Student plan. Never throws. */
export function isStudentPackage(pkg: PurchasesPackage | null | undefined): boolean {
    if (!pkg) return false;
    const ids = [pkg.product?.identifier, pkg.identifier];
    return ids.some(v => typeof v === 'string' && v.toLowerCase().includes(STUDENT_PRODUCT_MARKER));
}

/**
 * The plan the paywall preselects. The student plan is never the default
 * (decision 2026-09-05). Among the rest, LIFETIME first (decision 2026-09-07),
 * then annual, then monthly. The `monthly_only` offering of the Q4 paywall
 * test has no annual, so it lands on monthly with no code change.
 */
export function pickDefaultPackage(pkgs: PurchasesPackage[]): PurchasesPackage | null {
    const regular = pkgs.filter(p => !isStudentPackage(p) && !isLifetimePackage(p));
    return pkgs.find(isLifetimePackage)
        ?? regular.find(isAnnualPeriod)
        ?? regular.find(p => p.packageType === PACKAGE_TYPE.MONTHLY)
        ?? regular[0]
        ?? pkgs[0]
        ?? null;
}

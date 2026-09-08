import Purchases, { INTRO_ELIGIBILITY_STATUS, type PurchasesPackage } from 'react-native-purchases';
import { withDeadline } from './withDeadline';

/** Unknown/ineligible purchasers see the normal price, as the SDK recommends. */
export async function eligibleTrialProducts(packages: PurchasesPackage[]): Promise<Set<string>> {
    const ids = packages.filter(p => p.product.introPrice?.price === 0).map(p => p.product.identifier);
    if (!ids.length) return new Set();
    try {
        const eligibility = await withDeadline(Purchases.checkTrialOrIntroductoryPriceEligibility(ids), 4000);
        return new Set(ids.filter(id => eligibility[id]?.status === INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE));
    } catch {
        return new Set();
    }
}

export function freeTrialDays(pkg: PurchasesPackage | null, eligible: Set<string>): number | null {
    if (!pkg || !eligible.has(pkg.product.identifier)) return null;
    const intro = pkg.product.introPrice;
    if (intro?.price !== 0 || !Number.isFinite(intro.periodNumberOfUnits) || intro.periodNumberOfUnits <= 0) return null;
    const multiplier = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 }[intro.periodUnit];
    return multiplier ? intro.periodNumberOfUnits * multiplier : null;
}

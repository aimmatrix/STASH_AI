/**
 * Read the Pro offer the paywall would preselect (see lib/proOffer.ts).
 * Lazy-imported by hooks/useProOffer so screens and tests that render an
 * upsell do not load RevenueCat, the promo offer and student status eagerly.
 */
import { Platform } from 'react-native';
import { getCurrentOffering, isExpoGo, isLifetimePackage } from './subscription';
import { eligibleTrialProducts, freeTrialDays } from './trialEligibility';
import { getStudentStatus } from './studentVerification';
import { shouldShowPromoOffer } from './promo';
import { loadPromoOffer, loadPromoOfferEligibility } from './promoOffer';
import { isAnnualPeriod, isStudentPackage, pickDefaultPackage } from './proOffer';
import type { ProOffer } from './proOfferCopy';

/**
 * The paywall leads with something other than the preselected plan's own
 * price: the Play student offer for a verified student, or the promo-end
 * offer row for accounts that had free Pro. The upsell must not quote a
 * headline the paywall then contradicts, so it quotes nothing.
 */
async function paywallLeadsWithAnotherOffer(): Promise<boolean> {
    const student = await getStudentStatus().catch(() => null);
    if (student?.eligible === true && student.pricingEnabled === true) return true;
    try {
        const now = new Date();
        const promo = await loadPromoOffer(now);
        if (!promo) return false;
        const facts = await loadPromoOfferEligibility();
        return shouldShowPromoOffer({ now, offer: promo, platformOS: Platform.OS, ...facts });
    } catch {
        return false;
    }
}

/**
 * Read the offer the paywall would preselect. Null when there is nothing to
 * quote (Expo Go, no offering, a store error, or the paywall leads with a
 * student or promo offer): callers then show "Go Pro" with no price line,
 * never a guessed one.
 */
export async function loadProOffer(): Promise<ProOffer | null> {
    if (isExpoGo) return null;
    try {
        const offering = await getCurrentOffering();
        if (!offering) return null;
        if (await paywallLeadsWithAnotherOffer()) return null;
        // Student packages only show to verified students on the paywall, and
        // are never preselected, so they are left out here entirely.
        const pkgs = offering.availablePackages.filter(p => !isStudentPackage(p));
        const pkg = pickDefaultPackage(pkgs);
        if (!pkg?.product?.priceString) return null;
        const period: ProOffer['period'] = isLifetimePackage(pkg) ? 'once' : isAnnualPeriod(pkg) ? 'year' : 'month';
        const trialDays = period === 'once' ? null : freeTrialDays(pkg, await eligibleTrialProducts([pkg]));
        return { price: pkg.product.priceString, period, trialDays };
    } catch {
        return null;
    }
}

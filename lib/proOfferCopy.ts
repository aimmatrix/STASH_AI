/**
 * Button label + price line for an in-context Pro upsell (see lib/proOffer.ts).
 * Pure and dependency-light on purpose: ProUpsellPanel renders on many screens
 * and must not pull RevenueCat's native module into each of them.
 */
import { fillTokens, translateUiString } from './i18n/translationStore';

export interface ProOffer {
    /** Store-formatted price of the preselected plan, e.g. "£44.99". */
    price: string;
    period: 'month' | 'year' | 'once';
    /** Free-trial days the viewer can get on that plan, or null. */
    trialDays: number | null;
}

/**
 * The button label and the line under it. Translated. The button always
 * leads to the paywall, where the store sheet is one more tap, so it names
 * the deal the user is choosing, not a purchase step.
 */
export function proOfferCopy(offer: ProOffer | null): { cta: string; priceLine: string | null } {
    if (!offer) return { cta: translateUiString('Go Pro'), priceLine: null };
    const vars = { '{price}': offer.price, '{days}': String(offer.trialDays ?? '') };
    if (offer.period === 'once') {
        return { cta: translateUiString('Go Pro'), priceLine: fillTokens(translateUiString('{price}, paid once.'), vars) };
    }
    if (offer.trialDays) {
        return {
            cta: fillTokens(translateUiString('Try Pro free for {days} days'), vars),
            priceLine: fillTokens(translateUiString(offer.period === 'year'
                ? 'Then {price} a year. Cancel anytime.'
                : 'Then {price} a month. Cancel anytime.'), vars),
        };
    }
    return {
        cta: translateUiString('Go Pro'),
        priceLine: fillTokens(translateUiString(offer.period === 'year'
            ? '{price} a year. Cancel anytime.'
            : '{price} a month. Cancel anytime.'), vars),
    };
}

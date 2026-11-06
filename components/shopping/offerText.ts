/**
 * Pure text builders for the product offer rows under the affordability card.
 *
 * Source-keyed i18n rules apply (constants/i18n/productOffersStrings.ts): every sentence is a
 * translated template with {tokens}, never a JS template literal, and every amount is a
 * bidi-isolated, currency-aware figure (offer.currency, never the card's symbol).
 */
import { currencyMinorUnitFactor, formatMoneyAnyCurrency, formatMoneyWholeAnyCurrency } from '../../constants/Currencies';
import { formatIsolatedAmount, isolateName } from '../../lib/currencyBidi';
import { fillTokens, translateUiString } from '../../lib/i18n/translationStore';
import type { ShoppingCardOffer, OfferImpactKind } from '../../lib/shoppingCardState';
import type { ShoppingRequestV1 } from '../../supabase/functions/_shared/shoppingContract';

/** Exact amount incl. pence ("£45.99"), isolated so Arabic-script symbols cannot reorder digits. */
export function formatMinor(minor: number, currency: string): string {
    const major = minor / currencyMinorUnitFactor(currency);
    return formatIsolatedAmount('', formatMoneyAnyCurrency(major, currency));
}

/** A limit the user typed ("£50"): no pence when it is a round number. */
export function formatLimit(minor: number, currency: string): string {
    const factor = currencyMinorUnitFactor(currency);
    const major = minor / factor;
    const text = minor % factor === 0
        ? formatMoneyWholeAnyCurrency(major, currency)
        : formatMoneyAnyCurrency(major, currency);
    return formatIsolatedAmount('', text);
}

const tpl = (source: string, vars: Record<string, string>): string => fillTokens(translateUiString(source), vars);

/** "Free delivery" only when the shop confirmed £0; null cost is NOT free. */
export function deliveryText(offer: ShoppingCardOffer): string {
    if (offer.deliveryMinor === null) return translateUiString('Delivery not confirmed');
    if (offer.deliveryMinor === 0) return translateUiString('Free delivery');
    return tpl('+{amount} delivery', { '{amount}': formatMinor(offer.deliveryMinor, offer.currency) });
}

/** Known mandatory fees; null when there are none to show. */
export function feesText(offer: ShoppingCardOffer): string | null {
    return offer.feesMinor > 0
        ? tpl('+{amount} fees', { '{amount}': formatMinor(offer.feesMinor, offer.currency) })
        : null;
}

/** The all-in total, shown only when it differs from the item price and every part is confirmed. */
export function totalText(offer: ShoppingCardOffer): string | null {
    const extras = (offer.deliveryMinor ?? 0) > 0 || offer.feesMinor > 0;
    if (!offer.totalComplete || offer.totalMinor === null || !extras) return null;
    return tpl('Total {amount}', { '{amount}': formatMinor(offer.totalMinor, offer.currency) });
}

/** Delivery is known but the total is not (a fee is unconfirmed): say so, instead of leaving the price looking final. */
export function totalNotConfirmedText(offer: ShoppingCardOffer): string | null {
    return offer.deliveryMinor !== null && !offer.totalComplete ? translateUiString('Total not confirmed') : null;
}

export interface ImpactLine {
    kind: Exclude<OfferImpactKind, 'unknown'>;
    text: string;
    /** The same claim sized for a compact row, which has no room for "until payday". */
    short: string;
}

/**
 * The money-impact line. `unknown` (or a missing figure) makes NO claim: returns null, so
 * nothing reassuring is ever shown without a computed number behind it. An offer whose total
 * is not fully confirmed (delivery or a fee missing) gets none either: no figure is "left".
 */
export function impactLine(offer: ShoppingCardOffer): ImpactLine | null {
    if (!offer.totalComplete) return null;
    const { kind, remainingAfter, scope } = offer.impact;
    if (kind === 'unknown') return null;
    if (kind === 'save_first') {
        const text = translateUiString('Save up first');
        return { kind, text, short: text };
    }
    if (remainingAfter === null || !Number.isFinite(remainingAfter)) return null;
    // A "safe"/"tight" label with nothing left after the purchase is not safe: say save first.
    if (remainingAfter < 0 || (kind === 'safe' && remainingAfter === 0)) {
        const text = translateUiString('Save up first');
        return { kind: 'save_first', text, short: text };
    }
    const amount = formatIsolatedAmount('', formatMoneyAnyCurrency(remainingAfter, offer.currency));
    if (kind === 'tight') {
        const text = tpl('Tight — leaves {amount}', { '{amount}': amount });
        return { kind, text, short: text };
    }
    // The figure is what is left OF the verdict's window: never "until payday" for a weekend or date.
    const source = scope === 'weekend'
        ? 'Leaves {amount} for the weekend'
        : scope === 'budget'
            ? 'Leaves {amount} of this budget'
            : 'Leaves {amount} to spend until payday';
    return { kind, text: tpl(source, { '{amount}': amount }), short: tpl('Leaves {amount}', { '{amount}': amount }) };
}

/**
 * The number a row leads with: what the shopper would pay in all, once every part of it is
 * confirmed. Until then it is the item price, and the detail line says what is missing.
 */
export function rowPriceMinor(offer: ShoppingCardOffer): number {
    const complete = offer.totalComplete && offer.deliveryMinor !== null && offer.totalMinor !== null;
    return complete ? offer.totalMinor as number : offer.itemPriceMinor;
}

/** What the row's price includes, or what is still unknown about it. */
export function rowCostParts(offer: ShoppingCardOffer): string[] {
    if (!offer.totalComplete || offer.deliveryMinor === null) {
        return [deliveryText(offer), feesText(offer), totalNotConfirmedText(offer)].filter((s): s is string => !!s);
    }
    const delivery = offer.deliveryMinor === 0
        ? translateUiString('Free delivery')
        : tpl('with {amount} delivery', { '{amount}': formatMinor(offer.deliveryMinor, offer.currency) });
    const fees = offer.feesMinor > 0
        ? tpl('with {amount} fees', { '{amount}': formatMinor(offer.feesMinor, offer.currency) })
        : null;
    return fees ? [delivery, fees] : [delivery];
}

/**
 * Freshness. Never "just now", never "verified" or "checked": the page was read once, at search
 * time, and the price can change. A price found on an earlier day (a card left open) says so.
 */
export function freshnessText(offer: ShoppingCardOffer, now: Date = new Date()): string {
    const found = new Date(offer.evidence?.retrievedAt ?? '');
    const sameDay = !Number.isNaN(found.getTime()) && found.toDateString() === now.toDateString();
    return translateUiString(sameDay ? 'Price found today' : 'Price found earlier');
}

/** Stock is only ever claimed when the page said so; anything else points to the shop. */
export function availabilityText(offer: ShoppingCardOffer): string {
    return translateUiString(offer.availability === 'in_stock' ? 'In stock' : 'Check stock on site');
}

export function conditionText(offer: ShoppingCardOffer): string | null {
    if (offer.condition === 'used') return translateUiString('Used item');
    if (offer.condition === 'refurbished') return translateUiString('Refurbished item');
    return null;
}

/** "Wireless headphones · under £50 · New only" - the constraints that were actually searched. */
export function constraintParts(request: ShoppingRequestV1): string[] {
    const parts: string[] = [];
    const query = request.query.trim();
    if (query) parts.push(query.charAt(0).toUpperCase() + query.slice(1));
    const { priceMin, priceMax, currency } = request;
    if (priceMin) {
        parts.push(tpl(priceMin.inclusive ? 'from {amount}' : 'over {amount}', { '{amount}': formatLimit(priceMin.minor, currency) }));
    }
    if (priceMax) {
        parts.push(tpl(priceMax.inclusive ? 'up to {amount}' : 'under {amount}', { '{amount}': formatLimit(priceMax.minor, currency) }));
    }
    if (request.condition === 'new') parts.push(translateUiString('New only'));
    else if (request.condition === 'refurbished_ok') parts.push(translateUiString('New or refurbished'));
    else if (request.condition === 'used_ok') parts.push(translateUiString('New or used'));
    if (request.quantity > 1) parts.push(tpl('{count} items', { '{count}': String(request.quantity) }));
    return parts;
}

/** The empty-state sentence: names the real cap when there is one, never says the product doesn't exist. */
export function emptyText(request: ShoppingRequestV1 | null): string {
    const max = request?.priceMax;
    if (!request || !max) return translateUiString("We couldn't confirm an option that matches.");
    return tpl(
        max.inclusive ? "We couldn't confirm an option up to {amount}." : "We couldn't confirm an option under {amount}.",
        { '{amount}': formatLimit(max.minor, request.currency) },
    );
}

/** A shown, computed impact that is not save-first. Everything else only offers a look. */
export function offerCanBuy(impact: ImpactLine | null): boolean {
    return !!impact && impact.kind !== 'save_first';
}

/**
 * The visible link on a row. Tapping opens the retailer's product page, where the shopper buys.
 * "Buy" needs a shown, computed impact that is not save-first; anything else (save first, unknown,
 * an unconfirmed total, money that has moved) only offers a look. Takes the impact LINE, not
 * offer.impact, so the wording can never claim more than the row does.
 */
export function offerLinkText(offer: ShoppingCardOffer, impact: ImpactLine | null): string {
    return tpl(offerCanBuy(impact) ? 'Buy at {merchant}' : 'View at {merchant}', { '{merchant}': isolateName(offer.merchant) });
}

/** Only what is unusual about one row: an older price, or stock the page did not confirm. */
export function rowNoteText(offer: ShoppingCardOffer, now: Date = new Date()): string | null {
    const fresh = freshnessText(offer, now);
    const notes = [
        fresh === translateUiString('Price found earlier') ? fresh : null,
        offer.availability === 'in_stock' ? null : availabilityText(offer),
    ].filter((s): s is string => !!s);
    return notes.length ? notes.join(' · ') : null;
}

/** Said once for the list, so no row has to repeat it. Null when no price on show is from today. */
export function listFreshnessText(offers: ShoppingCardOffer[], now: Date = new Date()): string | null {
    const today = translateUiString('Price found today');
    return offers.some((o) => freshnessText(o, now) === today) ? translateUiString('Prices found today') : null;
}

/** Screen-reader label: title, price, delivery, stock, impact, then the link or merchant - everything the row shows. */
export function offerA11yLabel(offer: ShoppingCardOffer, impact: ImpactLine | null, linkText?: string | null): string {
    return [
        offer.title,
        formatMinor(offer.itemPriceMinor, offer.currency),
        deliveryText(offer),
        feesText(offer),
        totalText(offer),
        totalNotConfirmedText(offer),
        availabilityText(offer),
        impact?.text ?? null,
        linkText ?? offer.merchant,
    ].filter((s): s is string => !!s).join(', ');
}

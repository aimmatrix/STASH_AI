// lib/subscriptionMath.ts
//
// Single source of truth for converting a subscription's billed amount into
// an average monthly cost, and for summing subscriptions safely across
// currencies. Store-billed rows (e.g. Stash Pro priced by the App Store
// storefront) carry their own currency_code; adding their raw number into a
// display-currency total is how ₦9,900 once inflated a GBP total by "£9,900".

export interface SubscriptionLike {
    amount: number | string | null;
    cycle?: string | null;
    currency_code?: string | null;
}

/** Average-month conversion (4.33 weeks/month, matching SubscriptionCarousel). */
export function monthlyAmountOf(sub: SubscriptionLike): number {
    const amt = Number(sub.amount) || 0;
    switch (sub.cycle) {
        case 'weekly': return amt * 4.33;
        case 'biweekly': return amt * 2.17;
        case 'yearly': return amt / 12;
        default: return amt; // monthly or unknown
    }
}

/** True when the row is priced in a currency other than the display currency. */
export function isForeignCurrencyRow(sub: SubscriptionLike, displayCurrency: string): boolean {
    return !!sub.currency_code && sub.currency_code.toUpperCase() !== displayCurrency.toUpperCase();
}

/**
 * Sum of average monthly costs for rows priced in the display currency.
 * Foreign-currency rows are excluded rather than fake-converted at rate 1.
 */
export function monthlyTotalInDisplayCurrency(subs: SubscriptionLike[], displayCurrency: string): number {
    return subs
        .filter(s => !isForeignCurrencyRow(s, displayCurrency))
        .reduce((sum, s) => sum + monthlyAmountOf(s), 0);
}

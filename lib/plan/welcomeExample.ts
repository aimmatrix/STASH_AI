/**
 * lib/plan/welcomeExample.ts
 *
 * The sample number Welcome shows, labelled "An example": a believable daily
 * figure in the currency the person is about to use, so the promise ("know what
 * you can spend") is a number they can see before they type anything. It is an
 * illustration, never computed from their answers.
 *
 * Pure. A currency with no minor unit (yen, won) gets a whole-unit figure and
 * `zeroDecimal`, so the example never draws pence the currency does not have.
 */

/** The example daily figure for every currency that has a minor unit. */
export const WELCOME_EXAMPLE_DAILY = 33.28;
/** The whole-unit equivalent for a currency without one. */
export const WELCOME_EXAMPLE_DAILY_WHOLE = 3300;

/** The currency's minor-unit digits, else 2 (the safe, app-wide assumption). */
function minorDigits(currencyCode: string): number {
    try {
        const digits = new Intl.NumberFormat('en', { style: 'currency', currency: currencyCode }).resolvedOptions().maximumFractionDigits;
        return typeof digits === 'number' && digits >= 0 && digits <= 4 ? digits : 2;
    } catch {
        return 2;
    }
}

export function welcomeExample(currencyCode: string): { amount: number; zeroDecimal: boolean } {
    return minorDigits(currencyCode) === 0
        ? { amount: WELCOME_EXAMPLE_DAILY_WHOLE, zeroDecimal: true }
        : { amount: WELCOME_EXAMPLE_DAILY, zeroDecimal: false };
}

// lib/moneyStretch/money.ts
//
// Minor-unit helpers shared by the Money Stretch modules. Pure.
//
// Every amount crossing the public API is in MAJOR units (what the rest of the
// app stores and formats), already rounded to the currency's minor unit. The
// maths inside is done on integer minor units so a £10.00 plan can never drift to
// £9.999999 or leak a fraction of a penny into a daily limit.

import { currencyMinorUnitFactor } from '../../constants/Currencies';

/**
 * Minor units per major unit. `override` exists because constants/Currencies only
 * models 2-decimal currencies and OMR (3); pass 1 for a zero-decimal currency
 * (JPY) or 1000 for another 3-decimal one (KWD) if the app ever supports it.
 */
export function minorFactorFor(currencyCode: string | null | undefined, override?: number): number {
    if (typeof override === 'number' && Number.isFinite(override) && override >= 1) return Math.round(override);
    return currencyMinorUnitFactor(String(currencyCode ?? '').trim().toUpperCase());
}

/** Major → integer minor units, rounded to nearest (inputs are already money, so this only removes float noise). */
export function toMinor(major: number, factor: number): number {
    if (!Number.isFinite(major)) return 0;
    const sign = major < 0 ? -1 : 1;
    return sign * Math.round((Math.abs(major) + Number.EPSILON) * factor);
}

/** Integer minor units → major units. */
export function fromMinor(minor: number, factor: number): number {
    return minor / factor;
}

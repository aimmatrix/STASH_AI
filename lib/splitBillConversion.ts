// lib/splitBillConversion.ts
//
// Helpers for converting split-bill amounts (stored in bill currency) into the
// signed-in user's display currency — join preview + dashboard aggregates.

import { convertAmount, getExchangeRate } from './exchangeRates';

/** Minor units ↔ major (always /100 scale, matches split-bill RPC + UI helpers). */
export function convertMinorAcrossCurrencies(minorBill: number, rate: number): number {
    if (!Number.isFinite(minorBill) || !Number.isFinite(rate)) return minorBill;
    return Math.round(minorBill * rate);
}

export async function convertMinorDebt(
    minorBill: number,
    fromCurrency: string,
    toCurrency: string,
): Promise<{ minorConverted: number; rate: number } | null> {
    const from = fromCurrency.trim().toUpperCase();
    const to = toCurrency.trim().toUpperCase();
    if (from === to) return { minorConverted: minorBill, rate: 1 };
    const rate = await getExchangeRate(from, to);
    if (rate === null) return null;
    return { minorConverted: convertMinorAcrossCurrencies(minorBill, rate), rate };
}

export async function convertMajorDebt(
    majorBill: number,
    fromCurrency: string,
    toCurrency: string,
): Promise<{ converted: number; rate: number } | null> {
    return convertAmount(majorBill, fromCurrency.trim().toUpperCase(), toCurrency.trim().toUpperCase());
}

/** Rates keyed by uppercase bill currency code → multiplier into `userCurrency`. */
export async function fetchRatesBillToUser(
    billCurrencies: string[],
    userCurrency: string,
): Promise<Record<string, number>> {
    const user = userCurrency.trim().toUpperCase();
    const unique = [...new Set((billCurrencies ?? []).map((c) => c.trim().toUpperCase()).filter(Boolean))];
    const out: Record<string, number> = {};
    await Promise.all(
        unique.map(async (from) => {
            if (from === user) out[from] = 1;
            else {
                let r = await getExchangeRate(from, user);
                if (r === null) {
                    const inv = await getExchangeRate(user, from);
                    if (inv != null && inv !== 0) r = 1 / inv;
                }
                if (r !== null) out[from] = r;
            }
        }),
    );
    return out;
}

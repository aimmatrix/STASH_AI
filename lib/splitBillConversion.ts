// lib/splitBillConversion.ts
//
// Helpers for converting split-bill amounts (stored in bill currency) into the
// signed-in user's display currency — join preview + dashboard aggregates.

import { currencyFractionDigits } from '../constants/Currencies';
import { convertAmount, getExchangeRate } from './exchangeRates';

/**
 * Minor units ↔ major. This operates entirely in minor units (multiplying by
 * an FX rate) and never divides/multiplies by a hardcoded 100, so it is
 * already currency-agnostic — correct for both 2-decimal currencies and OMR.
 */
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

/** 2-decimal rounding shared with the splitbill-* edge functions (round2). */
export function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

/**
 * Round a money amount to the correct number of decimal places for its
 * currency — 2 for almost everything, 3 for OMR (baisa). Use this instead of
 * `round2` for any amount that is denominated in a specific, caller-known
 * currency (e.g. a split-bill participant's locked local-currency amount);
 * `round2` stays a plain 2dp rounder for callers with no currency context.
 */
export function roundToCurrency(n: number, currency: string): number {
    const factor = 10 ** currencyFractionDigits(currency);
    return Math.round(n * factor) / factor;
}

/**
 * Recompute a participant's locked-local-currency snapshot from a (possibly
 * new) `amountOwed` in the bill's currency, given the participant's already-
 * locked `fxRateLocked` (defaults to 1 for brand-new / same-currency rows).
 *
 * Mirrors the semantics established by splitbill-create (seed at bill
 * currency, rate 1) and splitbill-respond (re-lock to the participant's own
 * currency + rate at accept time) — see migration
 * 20260522000000_split_bill_participant_local_currency.sql. The creator-side
 * edit screen never re-negotiates FX; it only has to keep amount_owed_local
 * consistent with whatever rate is already locked for that participant.
 *
 * `localCurrency` is the participant's locked currency_code (defaults to a
 * 2-decimal round for backward compatibility when the caller doesn't have it
 * — see call sites in app/split-bill/edit/[id].tsx which always pass GBP or
 * the same-currency case where 2 vs 3 decimals never applies).
 */
export function computeParticipantLocalAmounts(
    amountOwed: number,
    fxRateLocked: number = 1,
    localCurrency?: string,
): { amountOwedLocal: number; fxRateLocked: number } {
    const rate = Number.isFinite(fxRateLocked) && fxRateLocked > 0 ? fxRateLocked : 1;
    const owed = Number.isFinite(amountOwed) ? amountOwed : 0;
    const amountOwedLocal = localCurrency ? roundToCurrency(owed * rate, localCurrency) : round2(owed * rate);
    return { amountOwedLocal, fxRateLocked: rate };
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

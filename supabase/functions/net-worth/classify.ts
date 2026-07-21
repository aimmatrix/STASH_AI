/**
 * Pure account-classification helpers for the `net-worth` edge function.
 *
 * Kept free of Deno globals / imports so jest can exercise loan vs liquid
 * rules without booting the edge runtime (see __tests__/netWorthClassify.test.ts).
 */

/** Cash-like balances that contribute to liquidMinor. */
export const LIQUID_ACCOUNT_TYPES = new Set([
    'TRANSACTION',
    'SAVINGS',
    'DEBIT_CARD',
]);

/** Owed balances that contribute to debtMinor (never cash). */
export const LIABILITY_ACCOUNT_TYPES = new Set([
    'CREDIT_CARD',
    'LOAN',
]);

export type AccountClass = 'liquid' | 'liability' | 'excluded';

export function normalizeAccountType(type: string | null | undefined): string {
    return (type ?? '').trim().toUpperCase();
}

/**
 * Explicit classification. Unknown / unrecognised types are excluded from
 * totals so a LOAN (or future mortgage/investment type) can never inflate cash.
 */
export function classifyAccountType(type: string | null | undefined): AccountClass {
    const normalised = normalizeAccountType(type);
    if (LIQUID_ACCOUNT_TYPES.has(normalised)) return 'liquid';
    if (LIABILITY_ACCOUNT_TYPES.has(normalised)) return 'liability';
    return 'excluded';
}

export function isLiquidAccountType(type: string | null | undefined): boolean {
    return classifyAccountType(type) === 'liquid';
}

export function isLiabilityAccountType(type: string | null | undefined): boolean {
    return classifyAccountType(type) === 'liability';
}

/**
 * Liability balances are always a positive owed magnitude. Providers may
 * surface remaining principal as negative or positive; Math.abs normalises
 * both. Credit-card rows historically used Math.max(0, …); abs preserves the
 * positive owed amount when the raw value is already positive.
 */
export function liabilityOwedMinor(rawBalanceMinor: number): number {
    if (!Number.isFinite(rawBalanceMinor)) return 0;
    return Math.abs(Math.round(rawBalanceMinor));
}

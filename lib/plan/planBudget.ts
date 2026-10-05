import { parseMoneyInput } from '../parseMoneyInput';

/** A budget includes bills. Undefined preserves the full-balance legacy plan. */
export function parsePlanBudget(raw: string | undefined, balance: number | null, currency?: string): number | null {
    if (balance === null || !Number.isFinite(balance)) return null;
    if (raw === undefined) return balance;
    if (!raw.trim()) return null;
    const budget = parseMoneyInput(raw, currency);
    if (!Number.isFinite(budget) || budget < 0 || budget > Math.max(0, balance)) return null;
    return budget;
}

export function moneyKeptAside(balance: number, budget: number): number {
    return Math.max(0, Math.round(balance * 100) - Math.round(budget * 100)) / 100;
}

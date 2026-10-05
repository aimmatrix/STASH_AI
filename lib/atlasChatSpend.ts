// lib/atlasChatSpend.ts
//
// The Atlas text chat's "spent this month", with an honest "I don't know".
//
// app/assistant/[id].tsx reads its transactions through the shared
// safe-to-spend loader (lib/safeToSpendInputs.ts), which throws when ANY of its
// reads fails — including reads that have nothing to do with spending
// (bank_accounts, subscriptions, goals, profile). The screen swallows that
// throw and used to sum an empty list, so a failed bank_accounts read reached
// the model as "spent_this_month: £0.00" — a fact it then quoted to the user.
//
// The two helpers below make the failure explicit: `chatMonthSpend` reports
// whether the month is actually known, and `chatSpendForModel` turns an unknown
// month into `null` (getAtlasResponse omits the key) plus the field names the
// voice builder (lib/atlasContext.ts) already uses for the same failure.

import type { LoadedSafeToSpendInputs } from './safeToSpendInputs';
import { isCountableSpend, isForeignLinkedTxn } from './transactionFilters';

export interface ChatMonthSpend {
    /** Calendar-month spend in the home currency. A 0 here is only a placeholder when `known` is false. */
    spent: number;
    /** False when the loader gave no transactions at all (a read failed); true for a real month, even a £0 one. */
    known: boolean;
}

/**
 * Calendar-month spend from the shared loader's transactions. Internal transfers
 * (Manual Stash / Goal) and foreign-currency linked-account rows are excluded
 * exactly like the dashboard's month total and lib/atlasContext.ts, so "spent
 * this month" can't disagree between text Atlas, voice Solon and the hero.
 * `null` inputs = the loader threw: unknown, not zero.
 */
export function chatMonthSpend(
    inputs: Pick<LoadedSafeToSpendInputs, 'transactions'> | null,
    homeCurrencyCode: string | null | undefined,
    startOfMonth: Date,
): ChatMonthSpend {
    if (!inputs) return { spent: 0, known: false };
    const spent = inputs.transactions
        .filter(t => isCountableSpend(t) && !isForeignLinkedTxn(t, homeCurrencyCode))
        .filter(t => new Date(t.created_at) >= startOfMonth)
        .reduce((sum, t) => sum + Math.abs(Number(t.amount)), 0);
    return { spent, known: true };
}

export interface ChatSpendForModel {
    /** null = unknown: getAtlasResponse omits the key and lists it as missing. Never a 0 placeholder. */
    spent_this_month: number | null;
    /** Names lib/atlasContext.ts uses for the same failure ('transactions', 'safe_to_spend_today'). */
    data_incomplete_fields: string[];
}

/**
 * What the chat sends the model about spending. A context that predates the
 * flags (both undefined) reads as known — only an explicit `false` degrades.
 */
export function chatSpendForModel(ctx: {
    totalSpentThisMonth: number;
    spentThisMonthKnown?: boolean;
    safeToSpendKnown?: boolean;
}): ChatSpendForModel {
    const fields: string[] = [];
    if (ctx.spentThisMonthKnown === false) fields.push('transactions');
    // safe-to-spend rests on the same inputs; an active runway can keep it known
    // while the loader failed, so it is judged on its own flag.
    if (ctx.safeToSpendKnown === false) fields.push('safe_to_spend_today');
    return {
        spent_this_month: ctx.spentThisMonthKnown === false ? null : ctx.totalSpentThisMonth,
        data_incomplete_fields: fields,
    };
}

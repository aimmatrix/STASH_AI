// lib/roundupSweep.ts — shared round-up sweep, used by EVERY manual expense
// surface (Quick Expense, Add Transaction sheet, screenshot scanner).
//
// WHY a shared helper: the round-up hook used to live only inside
// QuickExpenseModal, which is mounted once at the app root and cached the rule
// at mount time — so (a) the other expense surfaces never rounded up, and
// (b) a rule created/edited mid-session stayed invisible until an app restart.
// This helper fetches the rule FRESH on every log (a single indexed query,
// run best-effort AFTER the expense is saved, so it never blocks the UI) and
// is called from all surfaces, so behaviour is identical everywhere.

import { DeviceEventEmitter } from 'react-native';
import { roundMoney } from '../constants/Currencies';
import { FEATURE_FLAGS } from '../constants/featureFlags';
import { Analytics } from './analytics';
import { getRoundupRule } from './autoSaveRules';
import { computeRoundup } from './roundup';
import { supabase } from './supabase';
import { INTERNAL_TRANSFER_CATEGORIES } from './transactionFilters';
import { moveMoneyToPot } from './wallet';

/** Emitted after a successful sweep so a global toast can surface the win. */
export const ROUNDUP_SWEPT_EVENT = 'roundup:swept';

export interface RoundupSweptEvent {
    /** Amount swept into the pot, major units. */
    amount: number;
    /** Destination pot display name. */
    potName: string;
}

export interface SweepOutcome {
    swept: number;
    potId: string;
    potName: string;
}

// The user's home currency drives the minor-unit precision of the roundup
// remainder (only OMR's 3dp differs from the 2dp default today). Best-effort:
// any failure falls back to GBP's 2dp, which was the previous hardcoded
// behavior for every currency.
async function fetchCurrencyCode(userId: string): Promise<string> {
    try {
        const { data } = await supabase
            .from('profiles')
            .select('currency_code')
            .eq('id', userId)
            .maybeSingle();
        return (data?.currency_code as string | undefined) || 'GBP';
    } catch {
        return 'GBP';
    }
}

async function fetchPotName(potId: string): Promise<string> {
    try {
        const { data } = await supabase
            .from('pots')
            .select('name')
            .eq('id', potId)
            .maybeSingle();
        return (data?.name as string | undefined) || 'your pot';
    } catch {
        return 'your pot';
    }
}

async function sweep(userId: string, amount: number, potId: string): Promise<SweepOutcome | null> {
    const potName = await fetchPotName(potId);
    // moveMoneyToPot pulls the spare change from the MANUAL WALLET into the pot
    // (atomic via transfer_to_pot) and logs a 'Manual Stash' audit row. It needs
    // the network, so callers must only invoke on an ONLINE success path.
    // NOTE: round-ups are wallet-funded — an expense paid from a linked bank
    // account still sweeps from the wallet, so it no-ops (best-effort) if the
    // wallet can't cover the spare change. That's intentional: pots are wallet-funded.
    const result = await moveMoneyToPot(userId, amount, potId, potName);
    if (!result.success) return null;

    Analytics.roundupSwept({ amount });
    DeviceEventEmitter.emit(ROUNDUP_SWEPT_EVENT, { amount, potName } as RoundupSweptEvent);
    return { swept: amount, potId, potName };
}

/**
 * Best-effort round-up for a single logged expense. Never throws — returns the
 * sweep outcome, or null when no sweep happened (flag off, no/disabled rule,
 * no pot, internal-transfer category, below-threshold, exact multiple, or a
 * failed transfer). Call AFTER a successful ONLINE expense insert.
 */
export async function maybeSweepRoundup(
    userId: string,
    expenseAmount: number,
    category: string,
): Promise<SweepOutcome | null> {
    try {
        if (!FEATURE_FLAGS.roundups) return null;
        if (!userId || !(expenseAmount > 0)) return null;
        if (INTERNAL_TRANSFER_CATEGORIES.has(category)) return null;

        const rule = await getRoundupRule();
        if (!rule?.enabled || !rule.destinationPotId) return null;

        const currency = await fetchCurrencyCode(userId);
        const { roundup } = computeRoundup(expenseAmount, rule.roundTo, rule.minExpense, currency);
        if (roundup <= 0) return null;

        return await sweep(userId, roundup, rule.destinationPotId);
    } catch {
        return null;
    }
}

/**
 * Batch round-up for the screenshot scanner: sums the spare change across every
 * expense row and sweeps the total into the pot in a single transfer (one audit
 * row instead of one per scanned line). Best-effort, never throws.
 */
export async function maybeSweepRoundupBatch(
    userId: string,
    expenses: { amount: number; category: string }[],
): Promise<SweepOutcome | null> {
    try {
        if (!FEATURE_FLAGS.roundups) return null;
        if (!userId || expenses.length === 0) return null;

        const rule = await getRoundupRule();
        if (!rule?.enabled || !rule.destinationPotId) return null;

        const currency = await fetchCurrencyCode(userId);
        let total = 0;
        for (const e of expenses) {
            if (!(e.amount > 0)) continue;
            if (INTERNAL_TRANSFER_CATEGORIES.has(e.category)) continue;
            const { roundup } = computeRoundup(e.amount, rule.roundTo, rule.minExpense, currency);
            if (roundup > 0) total += roundup;
        }
        total = roundMoney(total, currency);
        if (total <= 0) return null;

        return await sweep(userId, total, rule.destinationPotId);
    } catch {
        return null;
    }
}

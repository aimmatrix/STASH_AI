// lib/balanceCheckInSave.ts
//
// The balance check-in's two writes (see lib/balanceCheckIn.ts for the design):
// save the typed balance through the atomic RPC, and optionally turn the drop
// into real spending. Kept apart from lib/balanceCheckIn.ts so the Home plan
// hook can read check-ins without pulling in analytics and notifications.

import { supabase } from './supabase';
import { emitDashboardInvalidate } from './offlineEvents';
import { Analytics, markActivatedOnce } from './analytics';
import { amountBand, currencyIso, safeEmit } from './analyticsPolicy';
import { recordCatchUp } from './catchUp';
import { bumpLoggingStreak } from './loggingStreak';
import { cancelTodaysLoggingReminder } from './loggingReminder';
import { cancelDailyCheckInReminder } from './notificationService';
import { flushQueueSafe, getPendingCount } from './offlineQueue';
import {
    CHECK_IN_MERCHANT,
    checkInDirection,
    isValidCheckInBalance,
    rememberCheckIn,
    type CheckInCategory,
    type CheckInResult,
    type CheckInSource,
} from './balanceCheckIn';

/**
 * Spends typed while offline are still in the queue. The bank balance the user
 * types already includes them, and each one deducts the wallet again when it
 * flushes (adjust_wallet_balance), so the check-in waits for them.
 */
export class PendingSpendsError extends Error {
    constructor() {
        super('Some spends are still saving');
        this.name = 'PendingSpendsError';
    }
}

interface RpcResult {
    difference?: number | string | null;
    transaction_id?: string | null;
}

/**
 * The tracked balance as the RPC reads it (COALESCE(manual_wallet_balance,
 * wallet_balance, 0)), or null when it can't be read.
 */
async function readTrackedBalance(userId: string): Promise<number | null> {
    try {
        const { data, error } = await supabase
            .from('profiles')
            .select('manual_wallet_balance, wallet_balance')
            .eq('id', userId)
            .maybeSingle();
        if (error || !data) return null;
        const row = data as { manual_wallet_balance: number | string | null; wallet_balance: number | string | null };
        const value = Number(row.manual_wallet_balance ?? row.wallet_balance ?? 0);
        return Number.isFinite(value) ? value : null;
    } catch {
        return null;
    }
}

/**
 * Save the balance the user typed. Throws on any failure (network, RPC), with
 * nothing changed: the RPC is one database transaction.
 *
 * profiles.manual_wallet_balance is an unconstrained numeric, and some stored
 * balances carry more than two decimals, while transactions.amount is
 * numeric(12,2). Handing the RPC a balance that is "the same" to the penny
 * would still write a £0.00 adjustment row, so a sub-penny change is answered
 * here as "same as last time" without a write. If the read fails, the RPC runs
 * as usual.
 */
export async function saveBalanceCheckIn(
    userId: string,
    newBalance: number,
    source: CheckInSource,
    /** The wallet currency the balance was typed in: analytics only (the correction's band needs it). */
    currencyCode?: string | null,
): Promise<CheckInResult> {
    if (!isValidCheckInBalance(newBalance)) throw new Error('Enter your balance as a number, like 212.40');
    let queueFlushedFirst = false;
    if ((await getPendingCount().catch(() => 0)) > 0) {
        queueFlushedFirst = true;
        await flushQueueSafe(supabase, undefined, { trigger: 'balance_checkin' }).catch(() => undefined);
        if ((await getPendingCount().catch(() => 0)) > 0) throw new PendingSpendsError();
    }
    let result: CheckInResult;
    const tracked = await readTrackedBalance(userId);
    if (tracked !== null && Math.abs(newBalance - tracked) < 0.005) {
        result = { direction: 'same', amount: 0, transactionId: null };
    } else {
        const { data, error } = await supabase.rpc('set_manual_wallet_balance_with_adjustment', {
            p_user_id: userId,
            p_new_balance: newBalance,
            p_description: CHECK_IN_MERCHANT,
        });
        if (error) throw error;
        const row = (data ?? {}) as RpcResult;
        const difference = Number(row.difference ?? 0);
        const direction = checkInDirection(difference);
        result = {
            direction,
            // The row itself is stored to the penny (numeric(12,2)).
            amount: Math.round(Math.abs(difference) * 100) / 100,
            transactionId: direction === 'same' ? null : row.transaction_id ?? null,
        };
    }
    const { direction } = result;

    // Everything below is best-effort: the balance is already saved. The
    // device record goes first so the dashboard refetch below already sees it.
    await rememberCheckIn(userId);
    // Logging habit pilot (flag off = no-op): a balance observation, recorded apart from any spending catch-up.
    void recordCatchUp({ userId, kind: 'balance_checked' });
    emitDashboardInvalidate('balance-checkin');
    // A check-in is the daily habit, so it keeps the logging streak alive and
    // stands down tonight's reminders: the one-off "nothing logged" one and
    // today's daily one (the rest of the daily window stays).
    void bumpLoggingStreak(userId).catch(() => {});
    void markActivatedOnce('balance_checkin').catch(() => {});
    void cancelDailyCheckInReminder().catch(() => {});
    void cancelTodaysLoggingReminder(userId).catch(() => {});
    // The correction's size is how much went unlogged: a band, and only with its currency.
    const iso = currencyIso(currencyCode);
    const savedExtras = { queue_flushed_first: queueFlushedFirst, ...(iso ? { difference_band: amountBand(result.amount), currency_iso: iso } : {}) };
    safeEmit(() => Analytics.balanceCheckInSaved({ direction, source }, savedExtras));
    return result;
}

/**
 * "What was it on?": turn the check-in's audit row into real spending. Only a
 * check-in row that is still an unlabelled drop is touched, so a retry or a
 * stale id can never relabel anything else. Throws on failure.
 */
export async function labelCheckInSpend(
    userId: string,
    transactionId: string,
    category: CheckInCategory,
): Promise<void> {
    const { data, error } = await supabase
        .from('transactions')
        .update({ type: 'expense', category })
        .eq('id', transactionId)
        .eq('user_id', userId)
        .eq('merchant', CHECK_IN_MERCHANT)
        .eq('category', 'Adjustment')
        .lt('amount', 0)
        .select('id');
    if (error) throw error;
    // PostgREST answers an update that matched nothing with no error, so a
    // missing row (or a lost grant) would otherwise look like success.
    if (!Array.isArray(data) || data.length === 0) throw new Error('Check-in row not updated');
    emitDashboardInvalidate('balance-checkin-label');
    try { Analytics.balanceCheckInLabelled({ category }); } catch { /* best-effort */ }
}

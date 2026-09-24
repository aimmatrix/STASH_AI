import { supabase } from './supabase';
import { enqueue } from './offlineQueue';
import { emitDashboardInvalidate } from './offlineEvents';
// Pure derivation lives in lib/walletMath.ts (no supabase import) so pure
// consumers like lib/safeToSpend.ts can use it; re-exported here so every
// existing `from './wallet'` import keeps working. (Imported, not just
// re-exported — this module uses it below.)
import { manualWalletFromProfile } from './walletMath';
import { isDuplicateTxnInsertError, mintTxnExternalId } from './txnIdempotency';
import { currencyCodeField, resolveWalletCurrency } from './walletCurrency';
export { manualWalletFromProfile };

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface WalletOperationResult {
    success: boolean;
    error?: string;
    /** Updated manual_wallet_balance after the operation */
    newWalletBalance?: number;
    /** Updated pot amount_locked after the operation */
    newPotAmount?: number;
    /** True when the withdrawal was blocked by an active pot lock. */
    locked?: boolean;
    /** ISO timestamp of the active lock (present when locked=true). */
    lockUntil?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Fetch the current manual_wallet_balance for a user.
 * Falls back to wallet_balance if manual_wallet_balance hasn't been seeded yet.
 */
export async function getManualWalletBalance(userId: string): Promise<number> {
    const { data, error } = await supabase
        .from('profiles')
        .select('manual_wallet_balance, wallet_balance')
        .eq('id', userId)
        .single();

    if (error || !data) return 0;

    return manualWalletFromProfile(data);
}

/**
 * Persist both manual_wallet_balance AND legacy wallet_balance to keep them
 * in sync until wallet_balance is fully deprecated.
 */
async function setWalletBalance(userId: string, newBalance: number) {
    return supabase
        .from('profiles')
        .update({
            manual_wallet_balance: newBalance,
            wallet_balance: newBalance, // keep legacy column in sync
        })
        .eq('id', userId);
}

/**
 * Payload for the audit-trail `transactions` row logged after a pot transfer.
 * The balance move already happened via RPC — this insert only exists so the
 * row shows up in Recent Activity / history.
 */
interface AuditTransactionInsert {
    user_id: string;
    amount: number;
    merchant: string;
    category: string;
    is_one_off: boolean;
    created_at: string;
    type: 'income' | 'expense' | 'transfer';
    /** Wallet currency, resolved by the caller BEFORE the balance moved. */
    currency_code: string | null;
}

/**
 * **insertAuditTransactionWithFallback** — best-effort logging of the
 * post-transfer audit-trail `transactions` row.
 *
 * The wallet/pot balance has *already* moved by the time this runs (via the
 * atomic RPC), so a failure here must never flip the caller's result to
 * failure — it only means the row is temporarily missing from history.
 *
 * Strategy: try the insert once; on failure, retry once; if it still fails,
 * hand it to the offline queue for replay on reconnect (marked
 * skipWalletAdjust so the queue doesn't move the balance a second time).
 * If even the enqueue throws, fall back to a console.warn with full context
 * so the failure is at least visible in logs.
 *
 * All three of those writes (attempt, retry, queued replay) are the SAME
 * logical row, so they share ONE minted external_id: if any attempt actually
 * landed and only its response was lost, the next one hits the
 * (user_id, external_id) unique index and is treated as already-done instead of
 * writing a second copy of the transfer into history.
 */
async function insertAuditTransactionWithFallback(payload: AuditTransactionInsert): Promise<void> {
    const externalId = mintTxnExternalId();
    const { currency_code: walletCurrency, ...fields } = payload;
    const row = { ...fields, external_id: externalId, ...currencyCodeField(walletCurrency) };
    const attempt = () => supabase.from('transactions').insert(row);

    let { error } = await attempt();
    if (error) {
        // 23505 on the dedup index = attempt #1 inserted the row and we lost the
        // response. Nothing to retry, nothing to queue.
        if (isDuplicateTxnInsertError(error, { sentExternalId: true })) return;
        ({ error } = await attempt());
        if (error && isDuplicateTxnInsertError(error, { sentExternalId: true })) return;
    }
    if (!error) return;

    try {
        await enqueue({
            // Same idempotency key as both online attempts —
            // txnExternalIdForLocalId() is a no-op on an already-prefixed id, so
            // the flush sends exactly this external_id. A replay of a row that
            // secretly landed is then rejected by the index, not duplicated.
            localId: externalId,
            user_id: payload.user_id,
            amount: payload.amount,
            merchant: payload.merchant,
            category: payload.category,
            created_at: payload.created_at,
            queued_at: new Date().toISOString(),
            type: payload.type,
            currency_code: row.currency_code,
            skipWalletAdjust: true,
        });
        console.warn(
            '[Wallet] Audit-log insert failed twice; enqueued for offline replay:',
            { userId: payload.user_id, merchant: payload.merchant, amount: payload.amount, error: error.message },
        );
    } catch (enqueueErr) {
        console.warn(
            '[Wallet] Audit-log insert failed twice and enqueue also failed — row will be missing from history:',
            {
                userId: payload.user_id,
                merchant: payload.merchant,
                amount: payload.amount,
                insertError: error.message,
                enqueueError: enqueueErr instanceof Error ? enqueueErr.message : enqueueErr,
            },
        );
    }
}

// ---------------------------------------------------------------------------
// Core Operations
// ---------------------------------------------------------------------------

/**
 * **moveMoneyToPot** — Transfer funds from the user's manual wallet into a pot.
 *
 * 1. Validates sufficient funds in `manual_wallet_balance`.
 * 2. Subtracts `amount` from `manual_wallet_balance`.
 * 3. Adds `amount` to `pots.amount_locked`.
 * 4. Inserts a **'Manual Stash'** transaction for the audit trail.
 *
 * @param userId  Authenticated user's ID
 * @param amount  Positive number to transfer
 * @param potId   Target pot ID
 * @param potName Optional pot name for the transaction description
 */
export async function moveMoneyToPot(
    userId: string,
    amount: number,
    potId: string,
    potName?: string,
): Promise<WalletOperationResult> {
    try {
        // ── Validate ─────────────────────────────────────────────────
        if (amount <= 0) {
            return { success: false, error: 'Amount must be greater than zero' };
        }
        // Before the transfer, so a slow lookup never sits between the balance
        // move and its audit row.
        const walletCurrency = await resolveWalletCurrency(supabase, userId);

        // ── 1-3. Atomic balance check + transfer via RPC ─────────────
        // The SQL function locks both rows, checks funds, and updates
        // both wallet columns and the pot in a single transaction —
        // eliminating the read-then-write race condition.
        const { data: rpcData, error: rpcError } = await supabase.rpc('transfer_to_pot', {
            p_user_id: userId,
            p_pot_id: potId,
            p_amount: amount,
        });

        if (rpcError) {
            const msg = rpcError.message || '';
            if (msg.includes('Insufficient funds')) {
                return { success: false, error: 'Insufficient funds in wallet' };
            }
            if (msg.includes('Pot not found')) {
                return { success: false, error: 'Pot not found' };
            }
            return { success: false, error: `Transfer failed: ${msg}` };
        }

        const newWalletBalance = Number(rpcData.new_wallet_balance);
        const newPotAmount = Number(rpcData.new_pot_amount);

        // ── 4. Log "Manual Stash" transaction ────────────────────────
        const label = potName ? `Stashed to ${potName}` : 'Stashed to Pot';

        await insertAuditTransactionWithFallback({
            user_id: userId,
            amount: -amount, // negative = money left wallet
            merchant: label,
            category: 'Manual Stash',
            is_one_off: false,
            created_at: new Date().toISOString(),
            // 'transfer': pot moves are not spending/income — the balance
            // already moved via the RPC and analytics must exclude them.
            type: 'transfer',
            currency_code: walletCurrency,
        });

        // The home ring and balance move from this; realtime alone is not guaranteed.
        emitDashboardInvalidate('pot-stash');

        return {
            success: true,
            newWalletBalance,
            newPotAmount,
        };
    } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[Wallet] moveMoneyToPot failed:', message);
        return { success: false, error: message };
    }
}

/**
 * **withdrawFromPot** — Transfer funds from a pot back into the user's manual wallet.
 *
 * 1. Validates sufficient funds in the pot.
 * 2. Subtracts `amount` from `pots.amount_locked`.
 * 3. Adds `amount` to `manual_wallet_balance`.
 * 4. Inserts a **'Manual Stash'** reversal transaction for the audit trail.
 *
 * @param userId  Authenticated user's ID
 * @param amount  Positive number to transfer
 * @param potId   Source pot ID
 * @param potName Optional pot name for the transaction description
 * @param opts    Optional flags — pass { force: true } to override an active lock.
 */
export async function withdrawFromPot(
    userId: string,
    amount: number,
    potId: string,
    potName?: string,
    opts?: { force?: boolean },
): Promise<WalletOperationResult> {
    try {
        if (amount <= 0) {
            return { success: false, error: 'Amount must be greater than zero' };
        }

        // ── Lock guard ────────────────────────────────────────────────
        // Fetch the pot's lock_until; if it's in the future and the caller
        // hasn't passed { force: true }, return a typed non-throwing result
        // so the UI can prompt the user before retrying with force=true.
        if (!opts?.force) {
            const { data: potRow } = await supabase
                .from('pots')
                .select('lock_until')
                .eq('id', potId)
                .eq('user_id', userId)
                .maybeSingle();

            const lockUntil: string | null | undefined = potRow?.lock_until;
            if (lockUntil && new Date(lockUntil) > new Date()) {
                return { success: false, locked: true, lockUntil };
            }
        }

        // Before the transfer, so a slow lookup never sits between the balance
        // move and its audit row.
        const walletCurrency = await resolveWalletCurrency(supabase, userId);

        // ── 1-5. Atomic clamp + transfer via RPC ─────────────────────
        // The SQL function locks the pot row, clamps the withdrawal to
        // what's available, and updates both the pot and wallet columns
        // in a single transaction. actual_amount reflects the true
        // (clamped) amount moved, used for the audit log below.
        // Server-side lock enforcement (migration 20260718000000): the 4-arg
        // RPC rejects locked pots unless p_force is passed — the client-side
        // pre-check above is UX only; this is the real gate. Until that
        // migration is applied, prod only has the 3-arg signature and a named
        // p_force would fail schema-cache resolution — fall back to the legacy
        // call so withdrawals keep working either side of the migration.
        let { data: rpcData, error: rpcError } = await supabase.rpc('withdraw_from_pot', {
            p_user_id: userId,
            p_pot_id: potId,
            p_amount: amount,
            p_force: !!opts?.force,
        });
        if (rpcError && (rpcError.code === 'PGRST202' || /p_force|schema cache/i.test(rpcError.message || ''))) {
            ({ data: rpcData, error: rpcError } = await supabase.rpc('withdraw_from_pot', {
                p_user_id: userId,
                p_pot_id: potId,
                p_amount: amount,
            }));
        }

        if (rpcError) {
            const msg = rpcError.message || '';
            if (msg.includes('Pot is empty')) {
                return { success: false, error: 'Pot is empty' };
            }
            if (msg.includes('Pot not found')) {
                return { success: false, error: 'Pot not found' };
            }
            if (msg.includes('pot_locked')) {
                return { success: false, locked: true };
            }
            return { success: false, error: `Withdrawal failed: ${msg}` };
        }

        const newWalletBalance = Number(rpcData.new_wallet_balance);
        const newPotAmount = Number(rpcData.new_pot_amount);
        const actualWithdraw = Number(rpcData.actual_amount);

        // ── 4. Log transaction ───────────────────────────────────────
        const label = potName ? `Withdrawn from ${potName}` : 'Withdrawn from Pot';

        await insertAuditTransactionWithFallback({
            user_id: userId,
            amount: actualWithdraw, // positive = money returned to wallet
            merchant: label,
            category: 'Manual Stash',
            is_one_off: false,
            created_at: new Date().toISOString(),
            type: 'transfer',
            currency_code: walletCurrency,
        });

        emitDashboardInvalidate('pot-withdraw');

        return {
            success: true,
            newWalletBalance,
            newPotAmount,
        };
    } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[Wallet] withdrawFromPot failed:', message);
        return { success: false, error: message };
    }
}

/**
 * **returnPotFundsToWallet** — Return all remaining pot funds to the wallet
 * when a pot is deleted. Does NOT delete the pot itself.
 */
export async function returnPotFundsToWallet(
    userId: string,
    potAmount: number,
    potName?: string,
): Promise<WalletOperationResult> {
    try {
        if (potAmount <= 0) {
            return { success: true, newWalletBalance: await getManualWalletBalance(userId) };
        }

        // Before the wallet moves, so a slow lookup never sits between the
        // balance write and its audit row.
        const walletCurrency = await resolveWalletCurrency(supabase, userId);

        // Known gap: read-then-write (not the atomic RPC the other pot paths
        // use) — a concurrent wallet write can race this. Pot deletion is a
        // rare, user-initiated action; migrate to a row-locked RPC when next
        // touching wallet RPCs.
        const currentWallet = await getManualWalletBalance(userId);
        const newWalletBalance = currentWallet + potAmount;
        const { error: walletError } = await setWalletBalance(userId, newWalletBalance);

        if (walletError) {
            return { success: false, error: `Wallet update failed: ${walletError.message}` };
        }

        // Log the reversal
        const label = potName ? `Pot deleted: ${potName}` : 'Pot deleted — funds returned';

        await supabase.from('transactions').insert({
            user_id: userId,
            amount: potAmount,
            type: 'transfer',
            // Dedup key so a transport-level retry of this one-shot insert can't
            // double-log the returned funds. No retry logic here to change.
            external_id: mintTxnExternalId(),
            merchant: label,
            category: 'Manual Stash',
            is_one_off: false,
            created_at: new Date().toISOString(),
            ...currencyCodeField(walletCurrency),
        });

        emitDashboardInvalidate('pot-funds-returned');

        return { success: true, newWalletBalance };
    } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error';
        console.error('[Wallet] returnPotFundsToWallet failed:', message);
        return { success: false, error: message };
    }
}

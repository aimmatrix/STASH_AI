// Shared split-bill "mark participant paid" pipeline.
// Unifies deployed splitbill-mark-paid v14 ledger logic with repo-side
// amount_paid_local mirroring and settle_rail support.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
    buildSplitTransactions,
    filterTransactionsByDedup,
    type SplitBillDirection,
} from './splitLedgerPure.ts';

export type { SplitBillDirection, SplitTransactionRow } from './splitLedgerPure.ts';
export {
    buildSplitTransactions,
    filterTransactionsByDedup,
    isBillFullySettled,
    ocrAmountWithinTolerance,
    participantBlocksBillCompletion,
    transactionDedupKey,
} from './splitLedgerPure.ts';

export interface MarkParticipantPaidOpts {
    participantId: string;
    method: 'cash' | 'pis';
    paymentReference?: string | null;
    /** Rail used for settle-up (paypal, monzo, …). Written to settle_rail. */
    settleRail?: string | null;
    /** When set (e.g. OCR verify), updates proof_status alongside payment. */
    proofStatus?: 'verified' | null;
    /**
     * PARTIAL PAYMENTS. Amount to apply, denominated in the BILL's currency
     * (same unit as `amount_owed`). Omit / null to settle the whole remaining
     * balance — that is the legacy full-settle behaviour, so every existing
     * call site keeps working unchanged.
     *
     * The value is CLAMPED server-side to what is still outstanding
     * (LEAST(p_amount, owed - paid), the pay_debt_from_source pattern), so an
     * over-payment is impossible even under concurrent settles.
     */
    amount?: number | null;
    /** Free-text note attached to this one payment. */
    note?: string | null;
    /**
     * Optional dedup token. When supplied, replaying the same payment is a
     * no-op instead of a double-charge. Required for safety on partial
     * payments: the old `status === 'paid'` short-circuit no longer protects a
     * participant who still owes money.
     */
    idempotencyKey?: string | null;
    /** auth.users id credited as the author of the payment row. */
    createdBy?: string | null;
}

export interface MarkParticipantPaidResult {
    /** True when nothing moved: already fully settled, or an idempotent replay. */
    alreadyPaid: boolean;
    splitBillId: string;
    billCompleted: boolean;
    /** Amount actually applied after clamping, in the BILL currency. */
    appliedAmount: number;
    /** Same payment in the payer's currency. */
    appliedAmountLocal: number;
    /** Running total after this payment, in the BILL currency. */
    amountPaid: number;
    /** Still outstanding after this payment, in the BILL currency. */
    remainingAmount: number;
    /** True only when the share is now fully covered. */
    fullyPaid: boolean;
    /** split_payments row id, or null on a no-op. */
    paymentId: string | null;
}

interface ApplySplitPaymentRow {
    payment_id: string;
    duplicate: boolean;
    applied_amount: number | string;
    applied_amount_local: number | string;
    new_amount_paid: number | string;
    new_amount_paid_local: number | string;
    remaining_amount: number | string;
    fully_paid: boolean;
    /** OUT param is named bill_id (not split_bill_id) to keep plpgsql from
     *  resolving it against the same-named column on the tables it touches. */
    bill_id: string;
}

/**
 * Translate the RPC's raise-codes into the message shapes the edge functions
 * already string-match on (splitbill-mark-paid maps 'Participant not found' →
 * 404, /^Bill is / → 409, /^Update failed:/ → 500). Keep these strings stable.
 */
function translateRpcError(message: string): Error {
    const msg = message || 'unknown error';
    if (msg.includes('participant_not_found')) return new Error('Participant not found');
    const notOpen = /bill_not_open:(\w+)/.exec(msg);
    if (notOpen) return new Error(`Bill is ${notOpen[1]}`);
    if (msg.includes('amount_required')) {
        return new Error('Payment amount must be greater than zero');
    }
    return new Error(`Update failed: ${msg}`);
}

/**
 * Apply a payment against a participant's share.
 *
 * With `opts.amount` omitted this is the original "mark participant paid"
 * behaviour: settle the full remainder, write ledger txns + wallet bumps, and
 * auto-complete the bill when every countable participant is settled.
 *
 * With `opts.amount` set it applies a PARTIAL payment: the amount is clamped to
 * the outstanding balance, a `split_payments` row is appended, `amount_paid`
 * accumulates, and `status` only flips to 'paid' once the share is fully
 * covered. Ledger transactions are written for the amount actually applied, so
 * a share settled in three instalments produces three activity rows summing to
 * the share.
 */
export async function markParticipantPaid(
    serviceClient: SupabaseClient,
    opts: MarkParticipantPaidOpts,
): Promise<MarkParticipantPaidResult> {
    const {
        participantId,
        method,
        paymentReference,
        settleRail,
        proofStatus,
        amount,
        note,
        idempotencyKey,
        createdBy,
    } = opts;

    const { data: row, error: fetchErr } = await serviceClient
        .from('split_bill_participants')
        .select(
            'id, split_bill_id, user_id, contact_name, amount_owed, amount_owed_local, currency_code, status, is_self, split_bills!inner(id, title, currency, creator_id, status, direction, payee_contact_name)',
        )
        .eq('id', participantId)
        .maybeSingle();

    if (fetchErr || !row) {
        throw new Error('Participant not found');
    }

    const bill = (row as {
        split_bills: {
            id: string;
            title: string;
            currency: string;
            creator_id: string;
            status: string;
            direction: SplitBillDirection | null;
            payee_contact_name: string | null;
        };
    }).split_bills;

    if (bill.status !== 'open') {
        throw new Error(`Bill is ${bill.status}`);
    }

    const direction: SplitBillDirection = bill.direction ?? 'owed_to_me';

    if (row.status === 'paid') {
        const settledOwed = Number(row.amount_owed);
        return {
            alreadyPaid: true,
            splitBillId: row.split_bill_id,
            billCompleted: false,
            appliedAmount: 0,
            appliedAmountLocal: 0,
            amountPaid: settledOwed,
            remainingAmount: 0,
            fullyPaid: true,
            paymentId: null,
        };
    }

    // ── Apply the payment atomically (clamp + ledger row + accumulate) ──────
    // apply_split_payment holds a FOR UPDATE lock on the participant row, so
    // two concurrent settles can never both see the same outstanding balance
    // and over-pay. It is the ONLY writer of amount_paid / amount_paid_local.
    const { data: applyData, error: applyErr } = await serviceClient.rpc('apply_split_payment', {
        p_participant_id: participantId,
        p_amount: amount ?? null,
        p_method: method,
        p_settle_rail: settleRail ?? null,
        p_payment_reference: paymentReference ?? null,
        p_note: note ?? null,
        p_created_by: createdBy ?? (row.user_id as string | null) ?? null,
        p_idempotency_key: idempotencyKey ?? null,
    });

    if (applyErr) {
        console.error('[splitLedger] apply_split_payment failed:', applyErr);
        if ((applyErr.message || '').includes('already_settled')) {
            return {
                alreadyPaid: true,
                splitBillId: row.split_bill_id,
                billCompleted: false,
                appliedAmount: 0,
                appliedAmountLocal: 0,
                amountPaid: Number(row.amount_owed),
                remainingAmount: 0,
                fullyPaid: true,
                paymentId: null,
            };
        }
        throw translateRpcError(applyErr.message);
    }

    // Postgres OUT-parameter functions come back as either a single object or a
    // one-element array depending on the PostgREST shape — normalise both.
    const applied = (Array.isArray(applyData) ? applyData[0] : applyData) as
        | ApplySplitPaymentRow
        | null
        | undefined;
    if (!applied) {
        throw new Error('Update failed: apply_split_payment returned no rows');
    }

    const appliedAmount = Number(applied.applied_amount ?? 0);
    const appliedAmountLocal = Number(applied.applied_amount_local ?? 0);
    const amountPaid = Number(applied.new_amount_paid ?? 0);
    const remainingAmount = Number(applied.remaining_amount ?? 0);
    const fullyPaid = !!applied.fully_paid;
    const paymentId = applied.payment_id ?? null;

    // proof_status is not part of the money path, so it stays a plain update.
    if (proofStatus) {
        const { error: proofErr } = await serviceClient
            .from('split_bill_participants')
            .update({ proof_status: proofStatus })
            .eq('id', participantId);
        if (proofErr) console.error('[splitLedger] proof_status update failed:', proofErr);
    }

    // Idempotent replay: the money already moved on the original call, and its
    // ledger rows already exist. Writing them again would double-count.
    if (applied.duplicate) {
        return {
            alreadyPaid: true,
            splitBillId: row.split_bill_id,
            billCompleted: false,
            appliedAmount: 0,
            appliedAmountLocal: 0,
            amountPaid,
            remainingAmount,
            fullyPaid,
            paymentId,
        };
    }

    const { txns: txnsToInsert, walletDeltas } = buildSplitTransactions({
        participantId,
        // Ledger rows reflect the amount ACTUALLY moved by this payment, not
        // the whole share — three instalments produce three rows that sum to
        // the share.
        amountOwed: appliedAmount,
        amountOwedLocal: appliedAmountLocal,
        billTitle: bill.title,
        billCurrency: bill.currency,
        participantCurrency: (row as { currency_code?: string | null }).currency_code ?? null,
        direction,
        contactName: row.contact_name as string,
        payeeName: bill.payee_contact_name,
        participantUserId: row.user_id as string | null,
        billCreatorId: bill.creator_id,
        isSelf: !!(row as { is_self?: boolean }).is_self,
    });

    // buildSplitTransactions keys dedup on `split:${participantId}:{creator|payer}`,
    // which is unique per PARTICIPANT. Under partial payments a participant
    // produces one pair of rows per instalment, so without a per-payment
    // suffix filterTransactionsByDedup would silently swallow every payment
    // after the first. Scope the key to the split_payments row id.
    const scopedTxns = paymentId
        ? txnsToInsert.map((t) => ({ ...t, external_id: `${t.external_id}:${paymentId}` }))
        : txnsToInsert;

    if (scopedTxns.length > 0) {
        const externalIds = scopedTxns.map((t) => t.external_id);
        const { data: existing } = await serviceClient
            .from('transactions')
            .select('user_id, external_id')
            .in('external_id', externalIds);
        const toWrite = filterTransactionsByDedup(
            scopedTxns,
            (existing ?? []) as { user_id: string; external_id: string }[],
        );

        if (toWrite.length > 0) {
            const { error: txErr } = await serviceClient.from('transactions').insert(toWrite);
            if (txErr) {
                console.error('[splitLedger] activity insert failed:', txErr);
            } else {
                for (const [userId, delta] of walletDeltas) {
                    const wroteForUser = toWrite.some((t) => t.user_id === userId);
                    if (!wroteForUser) continue;
                    const { data: profile } = await serviceClient
                        .from('profiles')
                        .select('manual_wallet_balance, wallet_balance')
                        .eq('id', userId)
                        .maybeSingle();
                    const cur = Number(profile?.manual_wallet_balance ?? profile?.wallet_balance ?? 0);
                    const next = cur + delta;
                    await serviceClient
                        .from('profiles')
                        .update({ manual_wallet_balance: next, wallet_balance: next })
                        .eq('id', userId);
                }
            }
        }
    }

    // Auto-complete: pending = not paid/declined; exclude is_self for owed_to_me.
    // A partially-paid participant is still 'accepted', so it keeps blocking —
    // the bill can only complete once every countable share is fully covered.
    // Skip the round-trip entirely when this payment didn't finish a share.
    let billCompleted = false;
    if (fullyPaid) {
        let pendingQuery = serviceClient
            .from('split_bill_participants')
            .select('id', { count: 'exact', head: true })
            .eq('split_bill_id', row.split_bill_id)
            .not('status', 'in', '("paid","declined")');
        if (direction === 'owed_to_me') {
            pendingQuery = pendingQuery.eq('is_self', false);
        }
        const { count: pendingCount } = await pendingQuery;

        if (pendingCount === 0) {
            billCompleted = true;
            await serviceClient
                .from('split_bills')
                .update({ status: 'completed', completed_at: new Date().toISOString() })
                .eq('id', row.split_bill_id);
        }
    }

    return {
        alreadyPaid: false,
        splitBillId: row.split_bill_id,
        billCompleted,
        appliedAmount,
        appliedAmountLocal,
        amountPaid,
        remainingAmount,
        fullyPaid,
        paymentId,
    };
}

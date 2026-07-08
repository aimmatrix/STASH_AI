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
}

export interface MarkParticipantPaidResult {
    alreadyPaid: boolean;
    splitBillId: string;
    billCompleted: boolean;
}

/**
 * Mark a participant paid: update row, write ledger txns + wallet bumps,
 * auto-complete bill when all countable participants are settled.
 */
export async function markParticipantPaid(
    serviceClient: SupabaseClient,
    opts: MarkParticipantPaidOpts,
): Promise<MarkParticipantPaidResult> {
    const { participantId, method, paymentReference, settleRail, proofStatus } = opts;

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

    if (row.status === 'paid') {
        return { alreadyPaid: true, splitBillId: row.split_bill_id, billCompleted: false };
    }

    const amountOwed = Number(row.amount_owed);
    const localOwed = Number(
        (row as { amount_owed_local?: number | null }).amount_owed_local ?? row.amount_owed,
    );
    const paidAt = new Date().toISOString();
    const direction: SplitBillDirection = bill.direction ?? 'owed_to_me';

    const participantUpdate: Record<string, unknown> = {
        status: 'paid',
        amount_paid: amountOwed,
        amount_paid_local: localOwed,
        payment_method: method,
        payment_reference: paymentReference ?? null,
        paid_at: paidAt,
    };
    if (settleRail !== undefined) {
        participantUpdate.settle_rail = settleRail;
    }
    if (proofStatus) {
        participantUpdate.proof_status = proofStatus;
    }

    const { error: updateErr } = await serviceClient
        .from('split_bill_participants')
        .update(participantUpdate)
        .eq('id', participantId);

    if (updateErr) {
        console.error('[splitLedger] participant update failed:', updateErr);
        throw new Error(`Update failed: ${updateErr.message}`);
    }

    const { txns: txnsToInsert, walletDeltas } = buildSplitTransactions({
        participantId,
        amountOwed,
        amountOwedLocal: localOwed,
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

    if (txnsToInsert.length > 0) {
        const externalIds = txnsToInsert.map((t) => t.external_id);
        const { data: existing } = await serviceClient
            .from('transactions')
            .select('user_id, external_id')
            .in('external_id', externalIds);
        const toWrite = filterTransactionsByDedup(
            txnsToInsert,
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
    let pendingQuery = serviceClient
        .from('split_bill_participants')
        .select('id', { count: 'exact', head: true })
        .eq('split_bill_id', row.split_bill_id)
        .not('status', 'in', '("paid","declined")');
    if (direction === 'owed_to_me') {
        pendingQuery = pendingQuery.eq('is_self', false);
    }
    const { count: pendingCount } = await pendingQuery;

    let billCompleted = false;
    if (pendingCount === 0) {
        billCompleted = true;
        await serviceClient
            .from('split_bills')
            .update({ status: 'completed', completed_at: new Date().toISOString() })
            .eq('id', row.split_bill_id);
    }

    return { alreadyPaid: false, splitBillId: row.split_bill_id, billCompleted };
}

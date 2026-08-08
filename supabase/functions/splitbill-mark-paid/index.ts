// supabase/functions/splitbill-mark-paid/index.ts
//
// Marks a participant's share as paid (manual / cash / PIS confirm) or rejects
// a submitted proof (creator-only).
//
// Body (mark paid): { participantId: string, method: 'cash' | 'pis', paymentReference?: string }
// Body (reject proof): { participantId: string, action: 'reject_proof' }
//
// Either the bill creator or the participant themselves can mark paid.
// reject_proof is creator-only.

import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';
import { markParticipantPaid } from '../_shared/splitLedger.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const ctx = await requireAuthenticatedUser(req);
        const body = await req.json();
        const { participantId, method, paymentReference, action, amount, note, idempotencyKey } = body;

        if (!participantId || typeof participantId !== 'string') {
            throw new AuthError(400, 'participantId required');
        }

        const { data: row, error: fetchErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .select('id, split_bill_id, user_id, status, pending_amount, split_bills!inner(creator_id, status)')
            .eq('id', participantId)
            .maybeSingle();

        if (fetchErr || !row) throw new AuthError(404, 'Participant not found');

        const billCreatorId = (row as { split_bills: { creator_id: string; status: string } }).split_bills.creator_id;
        const billStatus = (row as { split_bills: { creator_id: string; status: string } }).split_bills.status;
        const isCreator = billCreatorId === ctx.user.id;
        const isParticipant = row.user_id === ctx.user.id;

        if (action === 'reject_proof') {
            if (!isCreator) throw new AuthError(403, 'Only the bill creator can reject proof');
            if (billStatus !== 'open') throw new AuthError(409, `Bill is ${billStatus}`);

            const { error: rejectErr } = await ctx.serviceClient
                .from('split_bill_participants')
                // Clear the declared amount too — a rejected proof must not
                // leave a pending figure behind for the next confirm to apply.
                .update({ proof_status: 'rejected', pending_amount: null, pending_amount_local: null })
                .eq('id', participantId);

            if (rejectErr) {
                console.error('[splitbill-mark-paid] reject_proof failed:', rejectErr);
                throw new AuthError(500, `Update failed: ${rejectErr.message}`);
            }

            return new Response(JSON.stringify({ ok: true, proofStatus: 'rejected' }), {
                status: 200,
                headers: { ...cors, 'Content-Type': 'application/json' },
            });
        }

        if (method !== 'cash' && method !== 'pis') {
            throw new AuthError(400, "method must be 'cash' or 'pis'");
        }

        if (billStatus !== 'open') throw new AuthError(409, `Bill is ${billStatus}`);
        if (!isCreator && !isParticipant) throw new AuthError(403, 'Not authorised');

        if (row.status === 'paid') {
            return new Response(JSON.stringify({ ok: true, alreadyPaid: true }), {
                status: 200,
                headers: { ...cors, 'Content-Type': 'application/json' },
            });
        }

        // PARTIAL PAYMENTS: `amount` is optional and denominated in the BILL
        // currency. Omit it to settle the whole remainder (legacy behaviour).
        // The clamp to the outstanding balance happens server-side in
        // apply_split_payment — we only reject values that aren't money.
        let partialAmount: number | null = null;
        if (amount !== undefined && amount !== null && amount !== '') {
            const n = Number(amount);
            if (!Number.isFinite(n) || n <= 0) {
                throw new AuthError(400, 'amount must be a positive number');
            }
            partialAmount = n;
        }

        // When the creditor confirms a settle the debtor DECLARED (the
        // no-screenshot handshake), honour the declared amount rather than
        // silently settling the whole share. pending_amount is NULL for a
        // plain full-settle, so this collapses to the legacy behaviour.
        if (partialAmount === null) {
            const declared = Number((row as { pending_amount?: number | null }).pending_amount ?? 0);
            if (Number.isFinite(declared) && declared > 0) partialAmount = declared;
        }

        const result = await markParticipantPaid(ctx.serviceClient, {
            participantId,
            method,
            paymentReference: paymentReference ?? null,
            amount: partialAmount,
            note: typeof note === 'string' && note.trim() ? note.trim().slice(0, 280) : null,
            idempotencyKey: typeof idempotencyKey === 'string' && idempotencyKey
                ? idempotencyKey.slice(0, 100)
                : null,
            createdBy: ctx.user.id,
        });

        if (result.alreadyPaid) {
            return new Response(
                JSON.stringify({
                    ok: true,
                    alreadyPaid: true,
                    amountPaid: result.amountPaid,
                    remainingAmount: result.remainingAmount,
                    fullyPaid: result.fullyPaid,
                }),
                { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        return new Response(
            JSON.stringify({
                ok: true,
                appliedAmount: result.appliedAmount,
                amountPaid: result.amountPaid,
                remainingAmount: result.remainingAmount,
                fullyPaid: result.fullyPaid,
                billCompleted: result.billCompleted,
                paymentId: result.paymentId,
            }),
            { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    } catch (err) {
        console.error('[splitbill-mark-paid] error:', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        const msg = err instanceof Error ? err.message : 'Internal error';
        if (msg === 'Participant not found') {
            return authErrorResponse(new AuthError(404, msg), cors);
        }
        if (msg.startsWith('Bill is ')) {
            return authErrorResponse(new AuthError(409, msg), cors);
        }
        if (msg.startsWith('Update failed:')) {
            return authErrorResponse(new AuthError(500, msg), cors);
        }
        return new Response(
            JSON.stringify({ error: msg }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});

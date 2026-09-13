// supabase/functions/splitbill-mark-paid/index.ts
//
// Marks a participant's share as paid (manual / cash / PIS confirm) or rejects
// a submitted proof (creator-only).
//
// Body (mark paid): { participantId: string, method: 'cash' | 'pis', paymentReference?: string }
// Body (reject proof): { participantId: string, action: 'reject_proof' }
//
// The bill owner or an IOU creditor can confirm receipt; only the owner rejects claims.
// Participants submit claims through splitbill-submit-proof.

import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';
import { deferPush, sendPushAndReconcile } from '../_shared/expoPush.ts';
import { markParticipantPaid } from '../_shared/splitLedger.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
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

// "£4.50 still to go" has to read like money. Intl throws on a currency code
// the runtime doesn't know — fall back rather than losing the notification.
function formatMoney(amount: number, currency: string): string {
    try {
        return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amount);
    } catch {
        return `${amount.toFixed(2)} ${currency}`;
    }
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
            .select('id, split_bill_id, user_id, status, pending_amount, contact_name, split_bills!inner(creator_id, status, title, currency, direction)')
            .eq('id', participantId)
            .maybeSingle();

        if (fetchErr || !row) throw new AuthError(404, 'Participant not found');

        type BillJoin = { direction?: 'owed_to_me' | 'owed_by_me'; creator_id: string; status: string; title: string | null; currency: string | null };
        const bill = (row as { split_bills: BillJoin }).split_bills;
        const billCreatorId = bill.creator_id;
        const billStatus = bill.status;
        const billTitle = String(bill.title ?? '').trim() || 'a bill';
        const billCurrency = String(bill.currency ?? 'GBP').trim().toUpperCase() || 'GBP';
        const isCreator = billCreatorId === ctx.user.id;
        // In an IOU the participant can be the creditor, not the debtor.
        const canConfirm = isCreator || (bill.direction === 'owed_by_me' && row.user_id === ctx.user.id);

        // ── Tell the debtor ─────────────────────────────────────────────────
        // Best-effort: a failed push must never change the HTTP response the
        // creditor's client sees. Skipped for contact-only participants (no
        // account to push) and when the caller is the debtor themselves.
        // Handed to `deferPush` at both call sites rather than awaited: the
        // profile + token lookups plus the exp.host round-trip would
        // otherwise delay the creditor's confirm response by the full push
        // latency. The closure keeps its own try/catch regardless.
        const notifyParticipant = async (body: string, type: string) => {
            const recipientId = row.user_id as string | null;
            if (!recipientId || recipientId === ctx.user.id) return;
            try {
                const { data: tokens } = await ctx.serviceClient
                    .from('push_tokens')
                    .select('token')
                    .eq('user_id', recipientId);
                if (!tokens || tokens.length === 0) return;
                const messages = (tokens as { token: string }[]).map((t) => ({
                    to: t.token,
                    sound: 'default' as const,
                    title: 'Split bill',
                    body,
                    data: { type, bill_id: row.split_bill_id },
                }));
                const result = await sendPushAndReconcile(ctx.serviceClient, messages, 'splitbill-mark-paid');
                if (result.okCount === 0) {
                    console.error(`[splitbill-mark-paid] no push ticket accepted (${result.deadTokens.length} dead token(s))`);
                }
            } catch (e) {
                console.error('[splitbill-mark-paid] participant push failed (non-blocking):', e instanceof Error ? e.message : e);
            }
        };

        // The creditor is the only caller who triggers either push, so their
        // profile is the name the debtor sees.
        const creatorDisplayName = async () => {
            try {
                const { data: profile } = await ctx.serviceClient
                    .from('profiles')
                    .select('username, full_name')
                    .eq('id', ctx.user.id)
                    .maybeSingle();
                return profile?.username
                    ? `@${profile.username}`
                    : (profile?.full_name?.split(' ')[0] || 'A friend');
            } catch {
                return 'A friend';
            }
        };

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
                throw new AuthError(500, 'Update failed: internal server error');
            }

            deferPush(async () => {
                const rejectName = await creatorDisplayName();
                await notifyParticipant(
                    `${rejectName} didn't receive your payment for "${billTitle}" — try again`,
                    'split_bill_proof_rejected',
                );
            }, 'splitbill-mark-paid');

            return new Response(JSON.stringify({ ok: true, proofStatus: 'rejected' }), {
                status: 200,
                headers: { ...cors, 'Content-Type': 'application/json' },
            });
        }

        if (method !== 'cash' && method !== 'pis') {
            throw new AuthError(400, "method must be 'cash' or 'pis'");
        }

        if (billStatus !== 'open') throw new AuthError(409, `Bill is ${billStatus}`);
        if (!canConfirm) throw new AuthError(403, 'Only the bill owner or creditor can confirm receipt. Submit a payment claim instead.');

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
            proofStatus: 'verified',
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

        // Only a creditor confirming someone else's payment is news to the
        // debtor — a debtor marking their own share paid already knows.
        if (isCreator) {
            const remaining = Number(result.remainingAmount ?? 0);
            const tail = Number.isFinite(remaining) && remaining > 0
                ? ` — ${formatMoney(remaining, billCurrency)} still to go`
                : '';
            deferPush(async () => {
                const confirmName = await creatorDisplayName();
                await notifyParticipant(
                    `${confirmName} confirmed your payment for "${billTitle}"${tail}`,
                    'split_bill_settled',
                );
            }, 'splitbill-mark-paid');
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
        console.error('[splitbill-mark-paid] error:', err);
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
            JSON.stringify({ error: 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});

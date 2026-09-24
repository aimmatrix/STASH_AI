// supabase/functions/splitbill-submit-proof/index.ts
// Debtor settles their share. Two shapes, both routed here (service-role) so a
// non-creator debtor isn't blocked by the creator-only UPDATE RLS policy:
//   * No screenshot → records settle_rail + reference, proof_status='submitted'
//     (optimistic "awaiting confirmation"; the creditor confirms later).
//   * With screenshot → validates the uploaded image and asks the creditor
//     to confirm receipt. Screenshots never apply ledger payments.
// Money never moves through STASH.
// Body: { participantId, reference?, settleRail?, proofPath? }
import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { deferPush, sendPushAndReconcile } from '../_shared/expoPush.ts';

const ALLOWED_ORIGINS = ['https://stashai.co.uk', 'https://www.stashai.co.uk', 'http://localhost:8081', 'http://localhost:19006'];
const PROOF_BUCKET = 'split-bill-proofs';

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return { 'Access-Control-Allow-Origin': allowedOrigin, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
}

const VALID_RAILS = new Set(['paypal', 'monzo', 'revolut', 'wise', 'cashapp', 'bank', 'cash']);

// Push bodies quote the money the debtor claims to have sent, so it has to
// read like money. Intl throws on a currency code the runtime doesn't know —
// fall back to "12.50 XYZ" rather than losing the notification.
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
        const { participantId, proofPath, settleRail, reference, amountLocal, note } = await req.json();
        if (!participantId || typeof participantId !== 'string') throw new AuthError(400, 'participantId required');
        // PARTIAL PAYMENTS: the settle sheet shows the debtor their share in
        // THEIR currency, so the amount arrives denominated in currency_code.
        // Converting to the bill currency stays server-side (fx_rate_locked is
        // the frozen accept-time rate) — the client never does money math.
        let declaredLocal: number | null = null;
        if (amountLocal !== undefined && amountLocal !== null && amountLocal !== '') {
            const n = Number(amountLocal);
            if (!Number.isFinite(n) || n <= 0) throw new AuthError(400, 'amountLocal must be a positive number');
            declaredLocal = n;
        }
        const trimmedNote = typeof note === 'string' && note.trim() ? note.trim().slice(0, 280) : null;
        const rail = settleRail && VALID_RAILS.has(settleRail) ? settleRail : 'bank';
        const ref = typeof reference === 'string' && reference.trim() ? reference.trim() : null;
        const haveProofPath = typeof proofPath === 'string' && !!proofPath.trim();

        const { data: row, error: fetchErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .select('id, split_bill_id, proof_status, user_id, amount_owed, amount_owed_local, amount_paid, amount_paid_local, fx_rate_locked, currency_code, status, payment_reference, contact_name, split_bills!inner(creator_id, status, currency, title)')
            .eq('id', participantId)
            .maybeSingle();
        if (fetchErr || !row) throw new AuthError(404, 'Participant not found');
        const bill = (row as {
            split_bills: { creator_id: string; status: string; currency: string; title: string | null };
        }).split_bills;
        const billCreatorId = bill.creator_id;
        const billStatus = bill.status;
        const billCurrency = String(bill.currency ?? 'GBP').trim().toUpperCase();
        const billTitle = String(bill.title ?? '').trim() || 'a bill';
        if (billStatus !== 'open') throw new AuthError(409, `Bill is ${billStatus}`);
        const isCreator = billCreatorId === ctx.user.id;
        const isParticipant = row.user_id === ctx.user.id;
        if (!isCreator && !isParticipant) throw new AuthError(403, 'Not authorised');

        if (haveProofPath) {
            const expectedPrefix = `${row.split_bill_id}/${participantId}/`;
            if (!proofPath.startsWith(expectedPrefix) || proofPath.slice(expectedPrefix.length).includes('/') || proofPath.includes('..')) {
                throw new AuthError(400, `proofPath must start with ${expectedPrefix}`);
            }
            const { data: proof, error: proofError } = await ctx.serviceClient.storage.from(PROOF_BUCKET).download(proofPath);
            if (proofError || !proof || proof.size > 10 * 1024 * 1024 || !proof.type.startsWith('image/')) {
                throw new AuthError(400, 'Upload a valid payment image (maximum 10 MB) first');
            }
        }

        if (row.status === 'paid') {
            return new Response(
                JSON.stringify({ ok: true, proofStatus: 'verified', paid: true, alreadyPaid: true }),
                { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }

        // ── Remaining balance + the declared (partial) amount ───────────────
        // Everything below works off what is STILL OUTSTANDING, not the full
        // share, so a debtor paying the second of three instalments is judged
        // against the right figure.
        const fxRate = Number((row as { fx_rate_locked?: number | null }).fx_rate_locked ?? 1) || 1;
        const owedTotalLocal = Number(
            (row as { amount_owed_local?: number | null }).amount_owed_local ?? row.amount_owed,
        );
        const paidSoFarLocal = Number((row as { amount_paid_local?: number | null }).amount_paid_local ?? 0);
        const remainingLocal = Math.max(0, owedTotalLocal - paidSoFarLocal);
        // Clamp the declaration to what is left — the RPC clamps again, this
        // is just so the OCR comparison and the stored pending amount agree.
        const declaredLocalClamped =
            declaredLocal !== null ? Math.min(declaredLocal, remainingLocal) : null;
        // A declaration that clamps to <= 0 means there is nothing left to pay
        // (e.g. the bill was edited down after an earlier instalment). Writing
        // 0 would violate CHECK (pending_amount > 0), so treat it exactly like
        // an already-settled share.
        if (declaredLocal !== null && !(declaredLocalClamped !== null && declaredLocalClamped > 0)) {
            return new Response(
                JSON.stringify({ ok: true, proofStatus: 'verified', paid: true, alreadyPaid: true }),
                { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
            );
        }
        const declaredBill =
            declaredLocalClamped !== null ? declaredLocalClamped / fxRate : null;
        // ── Tell the creditor ───────────────────────────────────────────────
        // Best-effort: a failed push must never change what the debtor's
        // client sees, so this only ever logs. Skipped when the creator is
        // settling their own share (they'd be pushing themselves).
        // Every call site hands this to `deferPush` rather than awaiting it:
        // two Supabase lookups plus the exp.host round-trip used to sit
        // between the DB write and the debtor's response for no benefit to
        // the debtor. The closure keeps its own try/catch regardless.
        const notifyCreator = async (kind: 'submitted' | 'verified') => {
            if (isCreator) return;
            try {
                const { data: senderProfile } = await ctx.serviceClient
                    .from('profiles')
                    .select('username, full_name')
                    .eq('id', ctx.user.id)
                    .maybeSingle();
                const senderName = senderProfile?.username
                    ? `@${senderProfile.username}`
                    : (senderProfile?.full_name?.split(' ')[0]
                        || (row as { contact_name?: string | null }).contact_name
                        || 'A friend');
                const { data: tokens } = await ctx.serviceClient
                    .from('push_tokens')
                    .select('token')
                    .eq('user_id', billCreatorId);
                if (!tokens || tokens.length === 0) return;
                // The creditor's in-app badge shows pending_amount in the BILL
                // currency; the push must quote the same leg, not the debtor's.
                const amountText = formatMoney(
                    declaredBill ?? remainingLocal / fxRate,
                    billCurrency,
                );
                const body = kind === 'verified'
                    ? `${senderName} paid ${amountText} for "${billTitle}"`
                    : `${senderName} says they paid ${amountText} for "${billTitle}" — tap to confirm`;
                const messages = (tokens as { token: string }[]).map((t) => ({
                    to: t.token,
                    sound: 'default' as const,
                    title: 'Split bill',
                    body,
                    data: {
                        type: 'split_bill_proof',
                        bill_id: row.split_bill_id,
                        participant_id: participantId,
                    },
                }));
                const result = await sendPushAndReconcile(ctx.serviceClient, messages, 'splitbill-submit-proof');
                if (result.okCount === 0) {
                    console.error(`[splitbill-submit-proof] no push ticket accepted (${result.deadTokens.length} dead token(s))`);
                }
            } catch (e) {
                console.error('[splitbill-submit-proof] creator push failed (non-blocking):', e instanceof Error ? e.message : e);
            }
        };

        const rec: Record<string, unknown> = { proof_status: 'submitted', settle_rail: rail };
        // ALWAYS written, like pending_amount below: a claim with no
        // screenshot must not inherit the last one (a rejected screenshot, or
        // an earlier instalment's), which the organiser's Confirm screen would
        // otherwise show as evidence for this claim.
        rec.proof_url = haveProofPath ? proofPath : null;
        if (ref && !(row as { payment_reference?: string | null }).payment_reference) {
            rec.payment_reference = ref;
        }
        // Carry the declared amount to the creditor's Confirm step. ALWAYS
        // written (null on a full settle) — leaving the columns untouched let a
        // stale declared amount from an earlier partial survive a later full
        // settle, and splitbill-mark-paid would then apply that smaller figure.
        rec.pending_amount = declaredBill;
        rec.pending_amount_local = declaredLocalClamped;
        const { data: updated, error: proofErr } = await ctx.serviceClient.from('split_bill_participants').update(rec).eq('id', participantId).eq('status', row.status).eq('amount_paid', row.amount_paid ?? 0).select('id');
        if (!proofErr && !updated?.length) throw new AuthError(409, 'Payment changed. Refresh before submitting again.');
        if (proofErr) {
            console.error('[splitbill-submit-proof] update failed:', proofErr);
            throw new AuthError(500, 'Could not record proof: internal server error');
        }

        // A screenshot cannot prove settlement, recipient, or authenticity.
        // Only the creditor confirmation endpoint may apply this to the ledger.
        deferPush(() => notifyCreator('submitted'), 'splitbill-submit-proof');
        return new Response(
            JSON.stringify({ ok: true, proofStatus: 'submitted', paid: false,
                declaredAmountLocal: declaredLocalClamped, remainingAmountLocal: remainingLocal }),
            { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        console.error('[splitbill-submit-proof] error:', err instanceof Error ? err.message : err);
        return new Response(JSON.stringify({ error: 'Internal error' }), { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } });
    }
});

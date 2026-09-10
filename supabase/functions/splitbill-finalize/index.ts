// supabase/functions/splitbill-finalize/index.ts
//
// The organizer closes a self-claim bill: this computes the AUTHORITATIVE owed
// amount per participant from the receipt line items + everyone's claims, using
// the EXACT same algorithm as the client's live preview (_shared/splitMath), and
// writes amount_owed / amount_owed_local onto each participant row.
//
// Body: { billId: string }
// Returns: { ok: true, billId, totals: [{ participantId, amountOwed }], unclaimedAmount, unclaimedTotal }
//
// SECURITY MODEL
//   * Creator-only: REQUIRE bill.creator_id === auth.uid(). A non-creator gets 403.
//   * All reads/writes go through the SERVICE-ROLE client.
//   * Participants can never write amount_owed themselves — only this function
//     (creator-gated) does. Self-claim only writes split_item_claims.
//   * The bill stays status='open' so participants can still pay/settle; it is
//     NOT set to 'completed' (that is reserved for the fully-paid state).

import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';
import {
    computeSplit,
    round2,
    roundMoney,
    SplitClaim,
    SplitLineItem,
    SplitParticipant,
} from '../_shared/splitMath.ts';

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

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const ctx = await requireAuthenticatedUser(req);

        let body: { billId?: unknown };
        try {
            body = await req.json();
        } catch {
            throw new AuthError(400, 'Request body must be valid JSON');
        }

        const billId = body.billId;
        if (!billId || typeof billId !== 'string') {
            throw new AuthError(400, 'billId required');
        }

        // 1) Load bill — creator only.
        const { data: bill, error: billErr } = await ctx.serviceClient
            .from('split_bills')
            .select('id, creator_id, status, total_amount, claim_mode, currency, finalized_at')
            .eq('id', billId)
            .maybeSingle();
        if (billErr || !bill) throw new AuthError(404, 'Bill not found');
        if (bill.creator_id !== ctx.user.id) {
            throw new AuthError(403, 'Only the bill creator can finalize');
        }
        if (bill.status !== 'open') throw new AuthError(409, `Bill is ${bill.status}`);

        const billCurrency = String((bill as { currency?: string }).currency ?? 'GBP')
            .trim()
            .toUpperCase();

        // 2) Load participants, line items, and claims.
        const [
            { data: participantRows, error: pErr },
            { data: lineItemRows, error: liErr },
        ] = await Promise.all([
            ctx.serviceClient
                .from('split_bill_participants')
                .select('id, is_self, currency_code, fx_rate_locked, contact_name, status, amount_owed')
                .eq('split_bill_id', bill.id),
            ctx.serviceClient
                .from('split_line_items')
                .select('id, name, quantity, unit_price, line_total, kind')
                .eq('split_bill_id', bill.id),
        ]);
        if (pErr) {
            console.error('[splitbill-finalize] participants lookup failed:', pErr);
            throw new AuthError(500, 'Could not load participants');
        }
        if (liErr) {
            console.error('[splitbill-finalize] line items lookup failed:', liErr);
            throw new AuthError(500, 'Could not load receipt items');
        }

        const participants = (participantRows ?? []) as {
            id: string;
            is_self: boolean;
            currency_code: string | null;
            fx_rate_locked: number | null;
            contact_name: string;
            status: string;
            amount_owed: number;
        }[];

        if (bill.finalized_at) {
            const anyPaid = participants.some((p) => p.status === 'paid');
            if (anyPaid) {
                throw new AuthError(409, 'Bill is already finalized and has paid participants');
            }
        }
        const lineItems = (lineItemRows ?? []) as {
            id: string;
            name: string;
            quantity: number;
            unit_price: number;
            line_total: number;
            kind: string;
        }[];

        const lineItemIds = lineItems.map((li) => li.id);
        let claimRows: { line_item_id: string; participant_id: string; claimed_qty: number }[] = [];
        if (lineItemIds.length > 0) {
            const { data: claimData, error: cErr } = await ctx.serviceClient
                .from('split_item_claims')
                .select('line_item_id, participant_id, claimed_qty')
                .in('line_item_id', lineItemIds);
            if (cErr) {
                console.error('[splitbill-finalize] claims lookup failed:', cErr);
                throw new AuthError(500, 'Could not load claims');
            }
            claimRows = (claimData ?? []) as typeof claimRows;
        }

        // 3) Compute authoritative shares with the same pure algorithm the client
        //    uses for the live preview. organizerId = the is_self participant
        //    (falls back to the first participant inside computeSplit if absent).
        const splitItems: SplitLineItem[] = lineItems.map((li) => ({
            id: li.id,
            name: li.name,
            quantity: Number(li.quantity),
            unitPrice: Number(li.unit_price),
            lineTotal: Number(li.line_total),
            kind: (li.kind as SplitLineItem['kind']),
        }));
        const splitClaims: SplitClaim[] = claimRows.map((c) => ({
            lineItemId: c.line_item_id,
            participantId: c.participant_id,
            claimedQty: Number(c.claimed_qty),
        }));
        const splitParticipants: SplitParticipant[] = participants.map((p) => ({
            id: p.id,
            name: p.contact_name,
        }));
        const organizer = participants.find((p) => p.is_self);
        const organizerId = organizer?.id ?? participants[0]?.id ?? '';

        const result = computeSplit(
            splitItems,
            splitClaims,
            splitParticipants,
            organizerId,
            Number(bill.total_amount),
            billCurrency,
        );

        const totalById = new Map<string, number>();
        for (const pt of result.participantTotals) {
            totalById.set(pt.participantId, pt.total);
        }

        // 4) Write amount_owed + amount_owed_local per participant, preserving
        //    each participant's locked currency_code / fx_rate_locked. Participants
        //    with no claims get amount_owed 0 (they owe nothing).
        // amount_owed rounds in the BILL currency (computeSplit's output currency);
        // amount_owed_local rounds in the PARTICIPANT's own locked currency_code —
        // fx_rate_locked converts bill→participant currency, so the converted value
        // must round to that participant currency's minor unit (e.g. 3dp for OMR),
        // not the bill's.
        const totals: { participantId: string; amountOwed: number }[] = [];
        for (const p of participants) {
            if (p.status === 'paid') {
                totals.push({ participantId: p.id, amountOwed: round2(Number(p.amount_owed), billCurrency) });
                continue;
            }
            // Clamp: an under-reconciled receipt can park a negative residue on
            // the organizer, and amount_owed has CHECK (>= 0).
            const amountOwed = Math.max(0, round2(totalById.get(p.id) ?? 0, billCurrency));
            const rate = Number.isFinite(Number(p.fx_rate_locked)) ? Number(p.fx_rate_locked) : 1;
            const participantCurrency = String(p.currency_code ?? billCurrency).trim().toUpperCase() || billCurrency;
            const amountOwedLocal = roundMoney(amountOwed * rate, participantCurrency);

            const { error: updErr } = await ctx.serviceClient
                .from('split_bill_participants')
                .update({ amount_owed: amountOwed, amount_owed_local: amountOwedLocal })
                .eq('id', p.id);
            if (updErr) {
                console.error('[splitbill-finalize] participant update failed:', updErr, p.id);
                throw new AuthError(500, 'Could not write owed amounts');
            }
            totals.push({ participantId: p.id, amountOwed });
        }

        const { error: finErr } = await ctx.serviceClient
            .from('split_bills')
            .update({ finalized_at: new Date().toISOString() })
            .eq('id', bill.id);
        if (finErr) {
            console.error('[splitbill-finalize] finalized_at update failed:', finErr);
            throw new AuthError(500, 'Could not finalize bill');
        }

        return new Response(
            JSON.stringify({
                ok: true,
                billId: bill.id,
                totals,
                unclaimedAmount: result.unclaimedAmount,
                // Items nobody claimed plus their share of tax/service — what the
                // organizer actually covers.
                unclaimedTotal: result.unclaimedTotal,
            }),
            { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    } catch (err) {
        console.error('[splitbill-finalize] error:', err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});

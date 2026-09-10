// supabase/functions/splitbill-assign/index.ts
//
// The ORGANISER re-assigns receipt items to participants AFTER the bill exists.
// Claims are otherwise only written at creation (splitbill-create) or by each
// participant for themselves (splitbill-self-claim); this replaces the bill's
// item claims WHOLESALE and recomputes every non-frozen participant's owed amount
// with the same shared math splitbill-finalize uses.
//
// Body: { billId: string, claims: Array<{ lineItemId, participantId, claimedQty }>,
//         expected?: Array<{ lineItemId, participantId, claimedQty }> }
// Returns: { ok: true, billId, totals: [{ participantId, amountOwed }], unclaimedAmount, unclaimedTotal }
//
// SECURITY MODEL
//   * Creator-only: REQUIRE bill.creator_id === auth.uid(). A non-creator gets 403.
//   * All reads/writes go through the SERVICE-ROLE client.
//   * The client NEVER sends money figures — only (item, participant, qty). Every
//     amount is computed server-side by _shared/splitMath.ts::computeSplit, the
//     exact algorithm splitbill-finalize and the client preview use.
//   * Anyone with MONEY IN FLIGHT is FROZEN — status='paid', a non-zero
//     amount_paid, or a proof_status='submitted' awaiting the organiser's
//     confirmation. Their claims are carried forward untouched, incoming claims
//     aimed at them are ignored, and their amount_owed is not rewritten
//     (finalize skips them the same way). Re-splitting a line under someone who
//     has already sent money is what makes a settled bill un-reconcilable.
//   * A FINALIZED bill is closed to re-assignment (409) — the shares are what
//     everyone has been asked to pay.
//   * `expected` is the non-frozen claim set the client loaded. If the bill has
//     moved since (a self-claim landed, a second organiser device saved), the
//     save is refused with a 409 rather than silently overwriting the newer
//     picks. Older clients omit it and skip the check.
//   * finalized_at is NOT touched — freezing the bill stays finalize's job.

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
// Pure validation/merge — dependency-free so jest can unit-test it.
import {
    AssignClaim,
    AssignLineItem,
    AssignParticipant,
    buildAssignedClaims,
    claimsSnapshotMatches,
    OVERCLAIM_EPSILON,
    overClaimMessage,
} from '../_shared/splitAssign.ts';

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

        let body: { billId?: unknown; claims?: unknown; expected?: unknown };
        try {
            body = await req.json();
        } catch {
            throw new AuthError(400, 'Request body must be valid JSON');
        }

        const billId = body.billId;
        if (!billId || typeof billId !== 'string') {
            throw new AuthError(400, 'billId required');
        }
        if (!Array.isArray(body.claims)) {
            throw new AuthError(400, 'claims must be an array');
        }

        // 1) Load bill — creator only, still open.
        const { data: bill, error: billErr } = await ctx.serviceClient
            .from('split_bills')
            .select('id, creator_id, status, total_amount, claim_mode, currency, finalized_at')
            .eq('id', billId)
            .maybeSingle();
        if (billErr || !bill) throw new AuthError(404, 'Bill not found');
        if (bill.creator_id !== ctx.user.id) {
            throw new AuthError(403, 'Only the bill creator can re-assign items');
        }
        if (bill.status !== 'open') throw new AuthError(409, `Bill is ${bill.status}`);
        // Finalize is the moment the shares became what everyone was asked to
        // pay — moving items after that silently changes what people owe.
        if (bill.finalized_at) {
            throw new AuthError(409, 'Shares are locked in — this bill has been finalized');
        }

        const billCurrency = String((bill as { currency?: string }).currency ?? 'GBP')
            .trim()
            .toUpperCase();

        // 2) Load participants and line items.
        const [
            { data: participantRows, error: pErr },
            { data: lineItemRows, error: liErr },
        ] = await Promise.all([
            ctx.serviceClient
                .from('split_bill_participants')
                .select('id, is_self, currency_code, fx_rate_locked, contact_name, status, amount_owed, amount_paid, proof_status')
                .eq('split_bill_id', bill.id),
            ctx.serviceClient
                .from('split_line_items')
                .select('id, name, quantity, unit_price, line_total, kind')
                .eq('split_bill_id', bill.id),
        ]);
        if (pErr) {
            console.error('[splitbill-assign] participants lookup failed:', pErr);
            throw new AuthError(500, 'Could not load participants');
        }
        if (liErr) {
            console.error('[splitbill-assign] line items lookup failed:', liErr);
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
            amount_paid: number | null;
            proof_status: string | null;
        }[];
        const lineItems = (lineItemRows ?? []) as {
            id: string;
            name: string;
            quantity: number;
            unit_price: number;
            line_total: number;
            kind: string;
        }[];

        if (!lineItems.some((li) => li.kind === 'item')) {
            throw new AuthError(400, 'This bill has no receipt items to assign');
        }

        /**
         * FROZEN = money is already in flight for this person: they are marked
         * paid, they have paid something (a part-payment), or they have filed
         * proof the organiser has not confirmed yet. status='paid' alone misses
         * the last two, and re-splitting their line is exactly what breaks a
         * half-settled bill.
         */
        const isFrozen = (p: (typeof participants)[number]): boolean =>
            p.status === 'paid' || Number(p.amount_paid ?? 0) > 0 || p.proof_status === 'submitted';
        const frozenIds = new Set(participants.filter(isFrozen).map((p) => p.id));

        const lineItemIds = lineItems.map((li) => li.id);
        const itemById = new Map<string, (typeof lineItems)[number]>();
        for (const li of lineItems) itemById.set(li.id, li);

        // 3) Load every claim currently on this bill (needed to carry the frozen
        //    rows forward and to cap each item).
        type ClaimRow = { line_item_id: string; participant_id: string; claimed_qty: number };
        const loadBillClaims = async (label: string): Promise<ClaimRow[]> => {
            if (lineItemIds.length === 0) return [];
            const { data, error } = await ctx.serviceClient
                .from('split_item_claims')
                .select('line_item_id, participant_id, claimed_qty')
                .in('line_item_id', lineItemIds);
            if (error) {
                console.error(`[splitbill-assign] ${label} claims lookup failed:`, error);
                throw new AuthError(500, 'Could not load current picks');
            }
            return (data ?? []) as ClaimRow[];
        };
        const existingRows = await loadBillClaims('existing');

        // 4) Validate + merge — pure, unit-tested in __tests__/splitAssign.test.ts.
        const assignItems: AssignLineItem[] = lineItems.map((li) => ({
            id: li.id,
            name: li.name,
            quantity: Number(li.quantity),
            kind: li.kind,
        }));
        const assignParticipants: AssignParticipant[] = participants.map((p) => ({
            id: p.id,
            // The validator only knows the word 'paid'; every frozen participant
            // maps onto it so their picks are carried forward untouched.
            status: isFrozen(p) ? 'paid' : p.status,
        }));
        const existingAssignClaims: AssignClaim[] = existingRows.map((c) => ({
            lineItemId: c.line_item_id,
            participantId: c.participant_id,
            claimedQty: Number(c.claimed_qty),
        }));

        // Optimistic concurrency: the client sends back the non-frozen set it
        // loaded. If someone else moved a pick in the meantime, the organiser is
        // editing a stale screen — refuse rather than overwrite their change.
        if (body.expected !== undefined) {
            const existingUnfrozen = existingAssignClaims.filter((c) => !frozenIds.has(c.participantId));
            if (!claimsSnapshotMatches(existingUnfrozen, body.expected as AssignClaim[])) {
                throw new AuthError(
                    409,
                    'Someone changed their picks while you were editing — reload and try again',
                );
            }
        }

        const assignResult = buildAssignedClaims(
            assignItems,
            assignParticipants,
            existingAssignClaims,
            body.claims,
        );
        if (assignResult.error) {
            throw new AuthError(assignResult.error.status, assignResult.error.message);
        }

        // 5) Replace the claims wholesale for every NON-FROZEN participant. Frozen
        //    rows are never deleted (and so are never re-inserted).
        const unfrozenIds = participants.filter((p) => !frozenIds.has(p.id)).map((p) => p.id);

        /** qty × unit price in the BILL currency — claims are always denominated in
         *  the bill's own line-item prices, never a participant's local one. */
        const claimedAmountFor = (lineItemId: string, qty: number): number => Math.max(
            0,
            round2(qty * Number(itemById.get(lineItemId)?.unit_price ?? 0), billCurrency),
        );

        if (lineItemIds.length > 0 && unfrozenIds.length > 0) {
            const { error: delErr } = await ctx.serviceClient
                .from('split_item_claims')
                .delete()
                .in('line_item_id', lineItemIds)
                .in('participant_id', unfrozenIds);
            if (delErr) {
                console.error('[splitbill-assign] clearing prior claims failed:', delErr);
                throw new AuthError(500, 'Could not update the assignments');
            }
        }

        const insertRows = assignResult.claims
            .filter((c) => !frozenIds.has(c.participantId))
            .map((c) => ({
                line_item_id: c.lineItemId,
                participant_id: c.participantId,
                claimed_qty: c.claimedQty,
                claimed_amount: claimedAmountFor(c.lineItemId, c.claimedQty),
            }));

        /**
         * Undo just the rows this request wrote, addressed by their
         * (line_item_id, participant_id) pair. Every pair belongs to a non-frozen
         * participant whose rows we deleted a moment ago, so the only thing that
         * can be removed here is our own write.
         */
        const removeInsertedRows = async (): Promise<void> => {
            for (const row of insertRows) {
                const { error } = await ctx.serviceClient
                    .from('split_item_claims')
                    .delete()
                    .eq('line_item_id', row.line_item_id)
                    .eq('participant_id', row.participant_id);
                if (error) console.error('[splitbill-assign] rollback delete failed:', error, row);
            }
        };

        if (insertRows.length > 0) {
            const { error: insErr } = await ctx.serviceClient
                .from('split_item_claims')
                .insert(insertRows);
            if (insErr) {
                console.error('[splitbill-assign] claim insert failed:', insErr);
                // The delete above already went through, so failing here would
                // leave the bill with NO unfrozen picks at all. Best effort: put
                // back exactly what was read, priced the same way.
                const restoreRows = existingRows
                    .filter((c) => !frozenIds.has(c.participant_id))
                    .map((c) => ({
                        line_item_id: c.line_item_id,
                        participant_id: c.participant_id,
                        claimed_qty: Number(c.claimed_qty),
                        claimed_amount: claimedAmountFor(c.line_item_id, Number(c.claimed_qty)),
                    }));
                let restoreErrMsg: string | null = null;
                if (restoreRows.length > 0) {
                    const { error: restoreErr } = await ctx.serviceClient
                        .from('split_item_claims')
                        .insert(restoreRows);
                    restoreErrMsg = restoreErr ? (restoreErr.message ?? 'unknown error') : null;
                }
                console.error('[splitbill-assign] restore after failed insert', {
                    rows: restoreRows.length,
                    restored: restoreErrMsg === null,
                    error: restoreErrMsg,
                });
                throw new AuthError(500, 'Could not save the assignments');
            }
        }

        // 6) Recompute the authoritative shares with the SAME pure algorithm
        //    splitbill-finalize uses. organizerId = the is_self participant (falls
        //    back to the first participant inside computeSplit if absent).
        const freshClaims = await loadBillClaims('post-assign');

        // The delete + insert is not one transaction: a self-claim that landed
        // between them can push a line past its own quantity even though the
        // pre-flight validator was happy. Re-check the bill as it now IS, and
        // take our own rows back out if it did.
        const freshQtyByItem = new Map<string, number>();
        for (const c of freshClaims) {
            freshQtyByItem.set(
                c.line_item_id,
                (freshQtyByItem.get(c.line_item_id) ?? 0) + Number(c.claimed_qty),
            );
        }
        for (const li of lineItems) {
            if (li.kind !== 'item') continue;
            const quantity = Number(li.quantity);
            const total = freshQtyByItem.get(li.id) ?? 0;
            if (total <= quantity + OVERCLAIM_EPSILON) continue;
            // What is left once our own rows are gone again.
            const oursForItem = insertRows
                .filter((r) => r.line_item_id === li.id)
                .reduce((s, r) => s + Number(r.claimed_qty), 0);
            const available = Math.max(0, quantity - (total - oursForItem));
            await removeInsertedRows();
            throw new AuthError(409, overClaimMessage(li.name, available));
        }

        const splitItems: SplitLineItem[] = lineItems.map((li) => ({
            id: li.id,
            name: li.name,
            quantity: Number(li.quantity),
            unitPrice: Number(li.unit_price),
            lineTotal: Number(li.line_total),
            kind: (li.kind as SplitLineItem['kind']),
        }));
        const splitClaims: SplitClaim[] = freshClaims.map((c) => ({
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

        // 7) Write amount_owed + amount_owed_local per participant, preserving each
        //    participant's locked currency_code / fx_rate_locked — byte-for-byte the
        //    same block splitbill-finalize step 4 runs.
        // amount_owed rounds in the BILL currency (computeSplit's output currency);
        // amount_owed_local rounds in the PARTICIPANT's own locked currency_code —
        // fx_rate_locked converts bill→participant currency, so the converted value
        // must round to that participant currency's minor unit (e.g. 3dp for OMR),
        // not the bill's.
        const totals: { participantId: string; amountOwed: number }[] = [];
        for (const p of participants) {
            // Frozen rows keep the amount they were asked for and are reported
            // with it — rewriting what a part-payer owes mid-settlement is the
            // same corruption the claim freeze exists to prevent.
            if (isFrozen(p)) {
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
                console.error('[splitbill-assign] participant update failed:', updErr, p.id);
                throw new AuthError(500, 'Could not write owed amounts');
            }
            totals.push({ participantId: p.id, amountOwed });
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
        console.error('[splitbill-assign] error:', err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});

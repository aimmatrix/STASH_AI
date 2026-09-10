// supabase/functions/splitbill-self-claim/index.ts
//
// A participant submits the receipt items THEY ordered on a self-claim bill.
//
// Body: {
//   inviteCode: string,
//   // identify the participant — EITHER an existing accepted slot the caller
//   // already owns, OR self-add as a brand-new participant:
//   participantId?: string,
//   addMeAsNew?: { contactName: string },
//   claims: Array<{ lineItemId: string, claimedQty: number }>,
// }
// Returns: { ok: true, participantId, billId, claimedCount,
//            amountOwed, amountOwedLocal, currencyCode }
//
// SECURITY MODEL
//   * All DB writes go through the SERVICE-ROLE client (bypasses RLS); the
//     participant RLS policies added in 20260621000002 are defence-in-depth.
//   * A caller may claim ONLY their own items: with `participantId` we REQUIRE
//     participant.user_id === auth.uid() AND participant.split_bill_id === bill.id
//     AND participant.status === 'accepted'. There is no way to pass another
//     person's participantId and have it accepted.
//   * `claimed_amount` is computed SERVER-side from split_line_items.unit_price —
//     the client never supplies an amount, so it cannot inflate/deflate a share.
//   * `amount_owed` / `amount_owed_local` ARE written here, but ONLY for the
//     claiming participant (participants now pay straight after claiming, so they
//     need a figure immediately). The value is computed SERVER-side by the same
//     `computeSplit` finalize uses — the client never supplies it — and a caller
//     can never move anyone else's row. A participant already marked 'paid' keeps
//     their frozen figures. splitbill-finalize (creator-gated) remains the only
//     writer of the authoritative totals for EVERY participant.
//   * Self-add cannot duplicate a participant row for the same user (returns the
//     existing one) and cannot impersonate the creator (creator self-claims via
//     their own is_self row, which they pass as participantId).

import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';
// Currency-aware rounding + the split algorithm come from the shared module the
// finalize function uses, so a provisional owed amount written here can never
// disagree with the authoritative one written there.
import {
    computeSplit,
    round2,
    roundMoney,
    SplitClaim,
    SplitLineItem,
    SplitParticipant,
} from '../_shared/splitMath.ts';

// Quantity comparisons tolerate float noise (NUMERIC columns come back as JS
// numbers, so 3 - 2 can land on 0.9999999999).
const QTY_EPSILON = 1e-9;
// Prints 2 as "2" and 1.5 as "1.5" — never "2.00" — for the 409 message.
const fmtQty = (n: number): string => String(Number(n.toFixed(3)));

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

interface ClaimInput {
    lineItemId: string;
    claimedQty: number;
}

Deno.serve(async (req: Request) => {
    const cors = getCorsHeaders(req);
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

    try {
        const ctx = await requireAuthenticatedUser(req);

        let body: {
            inviteCode?: unknown;
            participantId?: unknown;
            addMeAsNew?: unknown;
            claims?: unknown;
        };
        try {
            body = await req.json();
        } catch {
            throw new AuthError(400, 'Request body must be valid JSON');
        }

        const inviteCode = body.inviteCode;
        if (!inviteCode || typeof inviteCode !== 'string') {
            throw new AuthError(400, 'inviteCode required');
        }

        const participantId =
            typeof body.participantId === 'string' && body.participantId ? body.participantId : null;

        let addMeAsNewName: string | null = null;
        if (body.addMeAsNew && typeof body.addMeAsNew === 'object') {
            const cn = (body.addMeAsNew as { contactName?: unknown }).contactName;
            if (typeof cn === 'string' && cn.trim()) addMeAsNewName = cn.trim();
        }

        if (!participantId && !addMeAsNewName) {
            throw new AuthError(400, 'Provide participantId or addMeAsNew.contactName');
        }

        const rawClaims = Array.isArray(body.claims) ? (body.claims as unknown[]) : [];
        const claims: ClaimInput[] = [];
        for (const c of rawClaims) {
            if (!c || typeof c !== 'object') {
                throw new AuthError(400, 'Each claim must be an object');
            }
            const lineItemId = (c as { lineItemId?: unknown }).lineItemId;
            const claimedQty = (c as { claimedQty?: unknown }).claimedQty;
            if (typeof lineItemId !== 'string' || !lineItemId) {
                throw new AuthError(400, 'Each claim must reference a lineItemId');
            }
            if (typeof claimedQty !== 'number' || !Number.isFinite(claimedQty) || claimedQty < 0) {
                throw new AuthError(400, 'claimedQty must be a non-negative finite number');
            }
            claims.push({ lineItemId, claimedQty });
        }

        // 1) Look up the bill by invite code — must exist, be OPEN, and be a
        //    self-claim bill.
        const { data: bill, error: billErr } = await ctx.serviceClient
            .from('split_bills')
            .select('id, status, creator_id, currency, claim_mode, finalized_at, total_amount')
            .eq('invite_code', inviteCode.toUpperCase())
            .maybeSingle();

        if (billErr || !bill) throw new AuthError(404, 'Bill not found');
        if (bill.status !== 'open') throw new AuthError(409, `Bill is ${bill.status}`);
        if (bill.claim_mode !== 'self') {
            throw new AuthError(409, 'This bill is not in self-claim mode');
        }
        if (bill.finalized_at) {
            throw new AuthError(409, 'Bill is finalized — claims can no longer be changed');
        }

        const billCurrency = String((bill as { currency?: string }).currency ?? 'GBP')
            .trim()
            .toUpperCase();

        // 2) Resolve the participant the caller is claiming as.
        let resolvedParticipantId: string;

        if (participantId) {
            // Existing accepted slot the caller must OWN.
            const { data: p, error: pErr } = await ctx.serviceClient
                .from('split_bill_participants')
                .select('id, user_id, status, split_bill_id')
                .eq('id', participantId)
                .maybeSingle();
            if (pErr) {
                console.error('[splitbill-self-claim] participant lookup failed:', pErr);
                throw new AuthError(500, 'Could not load participant');
            }
            if (!p) throw new AuthError(404, 'Participant slot not found');
            // Defence in depth — ownership, bill membership, accepted status.
            if (p.split_bill_id !== bill.id) {
                throw new AuthError(403, 'Participant does not belong to this bill');
            }
            if (p.user_id !== ctx.user.id) {
                throw new AuthError(403, 'You can only claim items for your own slot');
            }
            if (p.status !== 'accepted') {
                throw new AuthError(403, 'Accept your slot before claiming items');
            }
            resolvedParticipantId = p.id;
        } else {
            // Self-add. Creators must use their own is_self slot, not self-add.
            if (bill.creator_id === ctx.user.id) {
                throw new AuthError(
                    400,
                    'Creators claim via their own slot — pass participantId, not addMeAsNew',
                );
            }

            // Never duplicate a participant row for the same user. If the caller
            // already has a row on this bill, reuse it (idempotent self-add).
            const { data: existing, error: existErr } = await ctx.serviceClient
                .from('split_bill_participants')
                .select('id, status')
                .eq('split_bill_id', bill.id)
                .eq('user_id', ctx.user.id)
                .maybeSingle();
            if (existErr) {
                console.error('[splitbill-self-claim] existing-participant lookup failed:', existErr);
                throw new AuthError(500, 'Could not load participant');
            }

            if (existing) {
                // Same gate as the participantId path — a 'paid' row must not be
                // able to take more items with amount_owed frozen, and a
                // 'declined' row must not silently re-enter. A 'pending' row is
                // a friend-picker invitee who never tapped Accept: self-add IS
                // the accept, so promote it rather than rejecting.
                if (existing.status === 'pending') {
                    const { error: accErr } = await ctx.serviceClient
                        .from('split_bill_participants')
                        .update({ status: 'accepted' })
                        .eq('id', existing.id);
                    if (accErr) {
                        console.error('[splitbill-self-claim] accept-on-self-add failed:', accErr);
                        throw new AuthError(500, 'Could not join this bill');
                    }
                } else if (existing.status !== 'accepted') {
                    throw new AuthError(
                        403,
                        existing.status === 'paid'
                            ? 'This share is already paid — ask the organizer to reopen it'
                            : 'Accept your slot before claiming items',
                    );
                }
                resolvedParticipantId = existing.id;
            } else {
                const { data: inserted, error: insErr } = await ctx.serviceClient
                    .from('split_bill_participants')
                    .insert({
                        split_bill_id: bill.id,
                        contact_name: addMeAsNewName,
                        user_id: ctx.user.id,
                        status: 'accepted',
                        amount_owed: 0,
                        amount_owed_local: 0,
                        currency_code: billCurrency,
                        fx_rate_locked: 1,
                        is_self: false,
                    })
                    .select('id')
                    .single();
                if (insErr || !inserted) {
                    console.error('[splitbill-self-claim] self-add insert failed:', insErr);
                    throw new AuthError(500, 'Could not add you to the bill');
                }
                resolvedParticipantId = inserted.id;
            }
        }

        // 3) Validate each claim against the bill's OWN line items.
        //    Load every line-item row for this bill once (the tax/service/discount
        //    rows are not claimable but ARE needed for the owed maths in step 5),
        //    then check membership + remaining quantity and compute the
        //    server-side claimed_amount.
        const { data: lineItems, error: liErr } = await ctx.serviceClient
            .from('split_line_items')
            .select('id, name, quantity, unit_price, line_total, kind')
            .eq('split_bill_id', bill.id);
        if (liErr) {
            console.error('[splitbill-self-claim] line-items lookup failed:', liErr);
            throw new AuthError(500, 'Could not load receipt items');
        }

        interface LineItemRow {
            id: string;
            name: string;
            quantity: number;
            unit_price: number;
            line_total: number;
            kind: string;
        }
        const lineItemRows = (lineItems ?? []) as LineItemRow[];
        const lineItemIds = lineItemRows.map((li) => li.id);
        const itemMap = new Map<string, LineItemRow>();
        for (const li of lineItemRows) {
            itemMap.set(li.id, li);
        }

        // 3a) Load EVERY claim already on this bill, once, so each incoming claim
        //     can be capped at what is actually left. The caller's OWN rows are
        //     excluded from the tally because this submit replaces them wholesale.
        type ClaimRow = { line_item_id: string; participant_id: string; claimed_qty: number };
        const loadBillClaims = async (label: string): Promise<ClaimRow[]> => {
            if (lineItemIds.length === 0) return [];
            const { data, error } = await ctx.serviceClient
                .from('split_item_claims')
                .select('line_item_id, participant_id, claimed_qty')
                .in('line_item_id', lineItemIds);
            if (error) {
                console.error(`[splitbill-self-claim] ${label} claims lookup failed:`, error);
                throw new AuthError(500, 'Could not load current picks');
            }
            return (data ?? []) as ClaimRow[];
        };

        const claimedByOthers = new Map<string, number>();
        for (const c of await loadBillClaims('existing')) {
            if (c.participant_id === resolvedParticipantId) continue;
            claimedByOthers.set(
                c.line_item_id,
                (claimedByOthers.get(c.line_item_id) ?? 0) + Number(c.claimed_qty),
            );
        }

        const claimRows: {
            line_item_id: string;
            participant_id: string;
            claimed_qty: number;
            claimed_amount: number;
        }[] = [];

        // (line_item_id, participant_id) is UNIQUE, and two rows for the same item
        // would each pass the remaining check independently — reject the duplicate
        // instead of letting it 23505 or double-count.
        const seenLineItemIds = new Set<string>();

        for (const c of claims) {
            const item = itemMap.get(c.lineItemId);
            if (!item) {
                throw new AuthError(400, `Claim references an item not on this bill: ${c.lineItemId}`);
            }
            if (item.kind !== 'item') {
                throw new AuthError(400, 'Only "item" rows can be claimed (not tax/service/discount)');
            }
            if (seenLineItemIds.has(item.id)) {
                throw new AuthError(400, `Duplicate claim for the same item: ${item.id}`);
            }
            seenLineItemIds.add(item.id);
            // Cap at what is LEFT: the line's own quantity minus every unit other
            // participants have already claimed on it. Two people can no longer
            // claim the same unit — participants pay straight after claiming, so an
            // over-claim would collect real money for an item nobody has. The
            // message is written to be shown to the claimer verbatim.
            const remaining = Math.max(
                0,
                Number(item.quantity) - (claimedByOthers.get(item.id) ?? 0),
            );
            if (c.claimedQty > remaining + QTY_EPSILON) {
                throw new AuthError(
                    409,
                    remaining <= QTY_EPSILON
                        ? `"${item.name}" is already fully claimed`
                        : `Only ${fmtQty(remaining)} of "${item.name}" left to claim`,
                );
            }
            // qty 0 → omit (lets a participant un-claim by submitting 0).
            if (c.claimedQty <= 0) continue;
            claimRows.push({
                line_item_id: item.id,
                participant_id: resolvedParticipantId,
                claimed_qty: c.claimedQty,
                // Rounds in the BILL currency — claims are always denominated in
                // the bill's own line-item prices, never a participant's local one.
                claimed_amount: round2(c.claimedQty * Number(item.unit_price), billCurrency),
            });
        }

        // 4) UPSERT this participant's claims: delete THEIR existing claims for
        //    this bill's items, then insert the new non-zero ones. Scoped to
        //    participant_id so we never touch anyone else's claims.
        const { error: delErr } = await ctx.serviceClient
            .from('split_item_claims')
            .delete()
            .eq('participant_id', resolvedParticipantId);
        if (delErr) {
            console.error('[splitbill-self-claim] clearing prior claims failed:', delErr);
            throw new AuthError(500, 'Could not update your picks');
        }

        if (claimRows.length > 0) {
            const { error: insClaimErr } = await ctx.serviceClient
                .from('split_item_claims')
                .insert(claimRows);
            if (insClaimErr) {
                console.error('[splitbill-self-claim] claim insert failed:', insClaimErr);
                throw new AuthError(500, 'Could not save your picks');
            }

            // The cap above is read-then-write; two people submitting the last
            // unit at the same moment both pass it. Re-read the totals AFTER the
            // insert and, if any item is now over-claimed, roll this
            // participant's rows back and 409 — the loser re-picks against live
            // counts instead of both being billed for one plate.
            const { data: afterRows, error: afterErr } = await ctx.serviceClient
                .from('split_item_claims')
                .select('line_item_id, claimed_qty')
                .in('line_item_id', claimRows.map((r) => r.line_item_id));
            if (afterErr) {
                console.error('[splitbill-self-claim] post-insert verify failed:', afterErr);
            } else {
                const totalByItem = new Map<string, number>();
                for (const r of (afterRows ?? []) as { line_item_id: string; claimed_qty: number }[]) {
                    totalByItem.set(r.line_item_id, (totalByItem.get(r.line_item_id) ?? 0) + Number(r.claimed_qty));
                }
                const over = claimRows.find((r) => {
                    const item = itemMap.get(r.line_item_id);
                    return !!item && (totalByItem.get(r.line_item_id) ?? 0) > Number(item.quantity) + QTY_EPSILON;
                });
                if (over) {
                    await ctx.serviceClient
                        .from('split_item_claims')
                        .delete()
                        .eq('participant_id', resolvedParticipantId);
                    const name = itemMap.get(over.line_item_id)?.name ?? 'That item';
                    throw new AuthError(409, `"${name}" was just claimed by someone else — pick again`);
                }
            }
        }

        // 5) PROVISIONAL OWED for the claimer. Participants pay straight after
        //    claiming, so they need a figure now rather than at finalize. Recompute
        //    the whole split with the SAME pure algorithm splitbill-finalize uses
        //    (identical row → computeSplit mapping, identical organizer resolution
        //    via is_self), then write ONLY this participant's row. Everyone else's
        //    amount_owed is left exactly as it was — finalize stays the single
        //    writer of the authoritative all-participant totals.
        const { data: participantRows, error: allPErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .select(
                'id, is_self, currency_code, fx_rate_locked, contact_name, status, amount_owed, amount_owed_local',
            )
            .eq('split_bill_id', bill.id);
        if (allPErr) {
            console.error('[splitbill-self-claim] participants lookup failed:', allPErr);
            throw new AuthError(500, 'Could not load participants');
        }
        const allParticipants = (participantRows ?? []) as {
            id: string;
            is_self: boolean;
            currency_code: string | null;
            fx_rate_locked: number | null;
            contact_name: string;
            status: string;
            amount_owed: number;
            amount_owed_local: number;
        }[];

        // Re-read claims AFTER the upsert so the maths sees this submit.
        const freshClaims = await loadBillClaims('post-upsert');

        const splitItems: SplitLineItem[] = lineItemRows.map((li) => ({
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
        const splitParticipants: SplitParticipant[] = allParticipants.map((p) => ({
            id: p.id,
            name: p.contact_name,
        }));
        const organizer = allParticipants.find((p) => p.is_self);
        const organizerId = organizer?.id ?? allParticipants[0]?.id ?? '';

        const result = computeSplit(
            splitItems,
            splitClaims,
            splitParticipants,
            organizerId,
            Number(bill.total_amount),
            billCurrency,
        );

        // amount_owed rounds in the BILL currency (computeSplit's output currency);
        // amount_owed_local rounds in the PARTICIPANT's own locked currency_code —
        // exactly as splitbill-finalize does.
        const me = allParticipants.find((p) => p.id === resolvedParticipantId);
        const participantCurrency =
            String(me?.currency_code ?? billCurrency).trim().toUpperCase() || billCurrency;
        let amountOwed = round2(Number(me?.amount_owed ?? 0), billCurrency);
        let amountOwedLocal = roundMoney(Number(me?.amount_owed_local ?? 0), participantCurrency);

        if (me && me.status !== 'paid') {
            const computed = result.participantTotals.find(
                (pt) => pt.participantId === resolvedParticipantId,
            );
            // Never below zero: an under-reconciled receipt (stated total lower
            // than items + extras) parks a NEGATIVE residue on the organizer, and
            // split_bill_participants.amount_owed has CHECK (>= 0).
            amountOwed = Math.max(0, round2(computed?.total ?? 0, billCurrency));
            const rate = Number.isFinite(Number(me.fx_rate_locked)) ? Number(me.fx_rate_locked) : 1;
            amountOwedLocal = roundMoney(amountOwed * rate, participantCurrency);

            const { error: owedErr } = await ctx.serviceClient
                .from('split_bill_participants')
                .update({ amount_owed: amountOwed, amount_owed_local: amountOwedLocal })
                .eq('id', resolvedParticipantId);
            if (owedErr) {
                console.error('[splitbill-self-claim] owed update failed:', owedErr, resolvedParticipantId);
                throw new AuthError(500, 'Could not save your share');
            }
        }

        return new Response(
            JSON.stringify({
                ok: true,
                participantId: resolvedParticipantId,
                billId: bill.id,
                claimedCount: claimRows.length,
                amountOwed,
                amountOwedLocal,
                currencyCode: participantCurrency,
            }),
            { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    } catch (err) {
        console.error('[splitbill-self-claim] error:', err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});

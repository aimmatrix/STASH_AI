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
// Returns: { ok: true, participantId, billId, claimedCount }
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
//   * `amount_owed` is NEVER written here. Only splitbill-finalize (creator-gated)
//     sets the authoritative owed amounts.
//   * Self-add cannot duplicate a participant row for the same user (returns the
//     existing one) and cannot impersonate the creator (creator self-claims via
//     their own is_self row, which they pass as participantId).

import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';

// Currency-aware rounding — mirrors constants/Currencies.ts::currencyFractionDigits
// / roundMoney (same Number.EPSILON usage). Every supported currency rounds to
// 2dp except OMR (Omani Rial), which rounds to 3dp (1 rial = 1000 baisa). Deno
// edge functions can't import constants/Currencies.ts (RN-client-only bundle),
// so this is re-declared locally identical to _shared/splitMath.ts.
const currencyFractionDigits = (code: string): number => (code === 'OMR' ? 3 : 2);
const round2 = (n: number, currency: string = 'GBP') => {
    const f = 10 ** currencyFractionDigits(currency);
    return Math.round((n + Number.EPSILON) * f) / f;
};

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
            .select('id, status, creator_id, currency, claim_mode, finalized_at')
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
                .select('id')
                .eq('split_bill_id', bill.id)
                .eq('user_id', ctx.user.id)
                .maybeSingle();
            if (existErr) {
                console.error('[splitbill-self-claim] existing-participant lookup failed:', existErr);
                throw new AuthError(500, 'Could not load participant');
            }

            if (existing) {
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
        //    Load all 'item' rows for this bill once, then check membership +
        //    bounds and compute the server-side claimed_amount.
        const { data: lineItems, error: liErr } = await ctx.serviceClient
            .from('split_line_items')
            .select('id, quantity, unit_price, kind')
            .eq('split_bill_id', bill.id);
        if (liErr) {
            console.error('[splitbill-self-claim] line-items lookup failed:', liErr);
            throw new AuthError(500, 'Could not load receipt items');
        }

        const itemMap = new Map<
            string,
            { id: string; quantity: number; unit_price: number; kind: string }
        >();
        for (const li of (lineItems ?? []) as {
            id: string;
            quantity: number;
            unit_price: number;
            kind: string;
        }[]) {
            itemMap.set(li.id, li);
        }

        const claimRows: {
            line_item_id: string;
            participant_id: string;
            claimed_qty: number;
            claimed_amount: number;
        }[] = [];

        for (const c of claims) {
            const item = itemMap.get(c.lineItemId);
            if (!item) {
                throw new AuthError(400, `Claim references an item not on this bill: ${c.lineItemId}`);
            }
            if (item.kind !== 'item') {
                throw new AuthError(400, 'Only "item" rows can be claimed (not tax/service/discount)');
            }
            // v1: allow up to the line quantity. Over-claiming across participants
            // is SURFACED in the live shares, not blocked here.
            if (c.claimedQty > Number(item.quantity)) {
                throw new AuthError(
                    400,
                    `claimedQty ${c.claimedQty} exceeds available quantity ${item.quantity}`,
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
        }

        return new Response(
            JSON.stringify({
                ok: true,
                participantId: resolvedParticipantId,
                billId: bill.id,
                claimedCount: claimRows.length,
            }),
            { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    } catch (err) {
        console.error(
            '[splitbill-self-claim] error:',
            err instanceof Error ? err.message : err,
        );
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});

// supabase/functions/splitbill-respond/index.ts
//
// Invitee accepts or declines a split-bill participant slot.
// Body: { inviteCode: string, response: 'accept' | 'decline', participantId?: string }
//
// If participantId omitted, claims the first unclaimed slot. The client
// usually shows the participant list pre-claim and lets the user pick which
// slot is theirs (matching by contact_name).

import {
    AuthError,
    authErrorResponse,
    requireAuthenticatedUser,
} from '../_shared/auth.ts';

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
        const { inviteCode, response, participantId } = await req.json();

        if (!inviteCode || typeof inviteCode !== 'string') {
            throw new AuthError(400, 'inviteCode required');
        }
        if (response !== 'accept' && response !== 'decline') {
            throw new AuthError(400, "response must be 'accept' or 'decline'");
        }

        const { data: bill, error: billErr } = await ctx.serviceClient
            .from('split_bills')
            .select('id, status, creator_id')
            .eq('invite_code', inviteCode.toUpperCase())
            .maybeSingle();

        if (billErr || !bill) throw new AuthError(404, 'Bill not found');
        if (bill.status !== 'open') throw new AuthError(409, `Bill is ${bill.status}`);
        if (bill.creator_id === ctx.user.id) {
            throw new AuthError(400, 'Creators are not invitees on their own bill');
        }

        // Find target participant slot
        let targetId: string | null = null;
        if (participantId) {
            const { data: p } = await ctx.serviceClient
                .from('split_bill_participants')
                .select('id, user_id, status')
                .eq('id', participantId)
                .eq('split_bill_id', bill.id)
                .maybeSingle();
            if (!p) throw new AuthError(404, 'Participant slot not found');
            if (p.user_id && p.user_id !== ctx.user.id) {
                throw new AuthError(409, 'That slot is already claimed');
            }
            targetId = p.id;
        } else {
            // Claim the first unclaimed pending slot
            const { data: first } = await ctx.serviceClient
                .from('split_bill_participants')
                .select('id')
                .eq('split_bill_id', bill.id)
                .is('user_id', null)
                .eq('status', 'pending')
                .order('created_at', { ascending: true })
                .limit(1)
                .maybeSingle();
            if (!first) throw new AuthError(409, 'No unclaimed slots remain');
            targetId = first.id;
        }

        const newStatus = response === 'accept' ? 'accepted' : 'declined';
        const { error: updateErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .update({
                user_id: ctx.user.id,
                status: newStatus,
            })
            .eq('id', targetId);

        if (updateErr) {
            console.error('[splitbill-respond] update failed:', updateErr);
            throw new AuthError(500, `Update failed: ${updateErr.message}`);
        }

        return new Response(JSON.stringify({
            ok: true,
            billId: bill.id,
            participantId: targetId,
            status: newStatus,
        }), { status: 200, headers: { ...cors, 'Content-Type': 'application/json' } });
    } catch (err) {
        console.error('[splitbill-respond] error:', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});

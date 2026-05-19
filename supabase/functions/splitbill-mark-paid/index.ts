// supabase/functions/splitbill-mark-paid/index.ts
//
// Marks a participant's share as paid (manual / cash). Either the bill
// creator or the participant themselves can call this.
//
// Body: { participantId: string, method: 'cash' | 'pis', paymentReference?: string }
//
// PIS path is normally driven by the truelayer-pis-webhook auto-updating the
// row, but exposing this lets the client poll/finalise too.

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
        const { participantId, method, paymentReference } = await req.json();

        if (!participantId || typeof participantId !== 'string') {
            throw new AuthError(400, 'participantId required');
        }
        if (method !== 'cash' && method !== 'pis') {
            throw new AuthError(400, "method must be 'cash' or 'pis'");
        }

        const { data: row, error: fetchErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .select('id, split_bill_id, user_id, amount_owed, amount_owed_local, status, split_bills!inner(creator_id, status)')
            .eq('id', participantId)
            .maybeSingle();

        if (fetchErr || !row) throw new AuthError(404, 'Participant not found');

        const billCreatorId = (row as any).split_bills.creator_id as string;
        const billStatus = (row as any).split_bills.status as string;

        if (billStatus !== 'open') throw new AuthError(409, `Bill is ${billStatus}`);

        // Auth: either bill creator or the participant themselves
        const isCreator = billCreatorId === ctx.user.id;
        const isParticipant = row.user_id === ctx.user.id;
        if (!isCreator && !isParticipant) throw new AuthError(403, 'Not authorised');

        if (row.status === 'paid') {
            return new Response(JSON.stringify({ ok: true, alreadyPaid: true }), {
                status: 200, headers: { ...cors, 'Content-Type': 'application/json' },
            });
        }

        // Mirror the participant's local-currency total too — that's the
        // amount they're effectively "charged" in their own currency at
        // the rate locked when they accepted. We fall back to amount_owed
        // for any pre-migration row that somehow lacks the local column.
        const localOwed = Number(
            (row as { amount_owed_local?: number | null }).amount_owed_local ?? row.amount_owed,
        );

        const { error: updateErr } = await ctx.serviceClient
            .from('split_bill_participants')
            .update({
                status: 'paid',
                amount_paid: row.amount_owed,
                amount_paid_local: localOwed,
                payment_method: method,
                payment_reference: paymentReference ?? null,
                paid_at: new Date().toISOString(),
            })
            .eq('id', participantId);

        if (updateErr) {
            console.error('[splitbill-mark-paid] update failed:', updateErr);
            throw new AuthError(500, `Update failed: ${updateErr.message}`);
        }

        // Auto-complete bill when every participant is paid or declined.
        // With `head: true`, `data` is always null and the row count lives on
        // the response's `count` field — the previous `data === null` check
        // fired on every call and incorrectly completed bills with pending
        // participants.
        const { count: pendingCount } = await ctx.serviceClient
            .from('split_bill_participants')
            .select('id', { count: 'exact', head: true })
            .eq('split_bill_id', row.split_bill_id)
            .not('status', 'in', '("paid","declined")');

        if (pendingCount === 0) {
            await ctx.serviceClient
                .from('split_bills')
                .update({ status: 'completed', completed_at: new Date().toISOString() })
                .eq('id', row.split_bill_id);
        }

        return new Response(JSON.stringify({ ok: true }), {
            status: 200, headers: { ...cors, 'Content-Type': 'application/json' },
        });
    } catch (err) {
        console.error('[splitbill-mark-paid] error:', err instanceof Error ? err.message : err);
        if (err instanceof AuthError) return authErrorResponse(err, cors);
        return new Response(
            JSON.stringify({ error: err instanceof Error ? err.message : 'Internal error' }),
            { status: 500, headers: { ...cors, 'Content-Type': 'application/json' } },
        );
    }
});

// supabase/functions/notify-split-bill-invite/index.ts
//
// Pushes a "X wants to split a bill with you" notification to every
// participant of a split bill who has a real user_id. Skips contact-only
// participants (no user account). Idempotent in spirit — repeat calls just
// re-send (rare; client only fires once after create).

import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { sendPushAndReconcile } from '../_shared/expoPush.ts';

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
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const ctx = await requireAuthenticatedUser(req);
        const { user, serviceClient } = ctx;

        const body = await req.json();
        const billId: string | undefined = body?.bill_id?.trim();
        if (!billId) return json({ error: 'Missing bill_id' }, 400, req);

        const { data: bill } = await serviceClient
            .from('split_bills')
            .select('id, title, creator_id, currency, total_amount, invite_code')
            .eq('id', billId)
            .maybeSingle();

        if (!bill) return json({ sent: 0 }, 200, req);
        if (bill.creator_id !== user.id) return json({ sent: 0 }, 200, req);

        // Participants tied to real user accounts (not contact-only entries).
        // NB: the FK column is `split_bill_id` (not `bill_id`) — querying the
        // wrong name returned zero rows, so split-bill invites never pushed.
        const { data: parts } = await serviceClient
            .from('split_bill_participants')
            .select('user_id, amount_owed')
            .eq('split_bill_id', billId)
            .not('user_id', 'is', null)
            .neq('user_id', user.id);

        const recipientIds = (parts ?? []).map((p: { user_id: string }) => p.user_id);
        if (recipientIds.length === 0) return json({ sent: 0 }, 200, req);

        const { data: senderProfile } = await serviceClient
            .from('profiles')
            .select('username, full_name')
            .eq('id', user.id)
            .maybeSingle();

        const senderName = senderProfile?.username
            ? `@${senderProfile.username}`
            : (senderProfile?.full_name?.split(' ')[0] || 'A friend');

        const { data: tokens } = await serviceClient
            .from('push_tokens')
            .select('user_id, token')
            .in('user_id', recipientIds);

        const messages = (tokens ?? []).map((t: { token: string; user_id: string }) => ({
            to: t.token,
            sound: 'default',
            title: 'Split bill',
            body: `${senderName} wants to split "${bill.title}" with you.`,
            data: {
                type: 'split_bill_invite',
                bill_id: bill.id,
                invite_code: bill.invite_code,
            },
        }));

        let sentCount = messages.length;
        if (messages.length > 0) {
            try {
                const result = await sendPushAndReconcile(serviceClient, messages, 'notify-split-bill-invite');
                sentCount = result.okCount;
                if (result.okCount === 0) {
                    console.error(`[notify-split-bill-invite] no push ticket accepted (${result.deadTokens.length} dead token(s))`);
                }
            } catch (err) {
                console.error('Expo push failed:', err instanceof Error ? err.message : String(err));
                sentCount = 0;
            }
        }

        return json({ sent: sentCount }, 200, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('notify-split-bill-invite error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});

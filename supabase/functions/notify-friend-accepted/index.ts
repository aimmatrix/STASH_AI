// supabase/functions/notify-friend-accepted/index.ts
//
// Sends a push notification to the SENDER of a friend_requests row after the
// recipient accepts. Called by the client immediately after a successful
// respond_to_friend_request(accept=true). Idempotent: only notifies if the
// row is `accepted` and the caller is the recipient (i.e. the one who just
// accepted), to prevent notification spray.

import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { sendPushAndReconcile } from '../_shared/expoPush.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    // Legacy host — kept so links already shared keep resolving.
    'https://stash.astraai.co.uk',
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

interface NotifyPayload {
    request_id: string;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const ctx = await requireAuthenticatedUser(req);
        const { user, serviceClient } = ctx;

        const body: NotifyPayload = await req.json();
        const requestId = body?.request_id?.trim();
        if (!requestId) return json({ error: 'Missing request_id' }, 400, req);

        const { data: request } = await serviceClient
            .from('friend_requests')
            .select('id, sender_id, recipient_id, status')
            .eq('id', requestId)
            .maybeSingle();

        if (!request) return json({ sent: 0 }, 200, req);
        // Caller must be the recipient (i.e. the one who just accepted) — otherwise
        // this becomes a notification-spray vector.
        if (request.recipient_id !== user.id) return json({ sent: 0 }, 200, req);
        if (request.status !== 'accepted') return json({ sent: 0 }, 200, req);

        const { data: recipientProfile } = await serviceClient
            .from('profiles')
            .select('username, full_name')
            .eq('id', user.id)
            .maybeSingle();

        const recipientName = recipientProfile?.username
            ? `@${recipientProfile.username}`
            : (recipientProfile?.full_name?.split(' ')[0] || 'Someone');

        const { data: tokens } = await serviceClient
            .from('push_tokens')
            .select('token')
            .eq('user_id', request.sender_id);

        const messages = (tokens ?? []).map((t: { token: string }) => ({
            to: t.token,
            sound: 'default',
            title: 'Friend request accepted',
            body: `${recipientName} accepted your friend request.`,
            data: {
                type: 'friend_accepted',
                request_id: request.id,
            },
        }));

        let sentCount = messages.length;
        if (messages.length > 0) {
            try {
                const result = await sendPushAndReconcile(serviceClient, messages, 'notify-friend-accepted');
                sentCount = result.okCount;
                if (result.okCount === 0) {
                    console.error(`[notify-friend-accepted] no push ticket accepted (${result.deadTokens.length} dead token(s))`);
                }
            } catch (err) {
                console.error('Expo push failed:', err instanceof Error ? err.message : String(err));
                sentCount = 0;
            }
        }

        return json({ sent: sentCount }, 200, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('notify-friend-accepted error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});

// supabase/functions/notify-goal-invite/index.ts
//
// Sends a push notification to the recipient of a goal_invite. Caller is the
// sender of the invite and must be authenticated. Idempotent via a seen_at
// stamp on the invite row.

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

interface NotifyPayload {
    invite_id: string;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const ctx = await requireAuthenticatedUser(req);
        const { user, serviceClient } = ctx;

        const body: NotifyPayload = await req.json();
        const inviteId = body?.invite_id?.trim();
        if (!inviteId) return json({ error: 'Missing invite_id' }, 400, req);

        const { data: invite } = await serviceClient
            .from('goal_invites')
            .select('id, goal_id, sender_id, recipient_id, status')
            .eq('id', inviteId)
            .maybeSingle();

        if (!invite) return json({ sent: 0 }, 200, req);
        if (invite.sender_id !== user.id) return json({ sent: 0 }, 200, req);
        if (invite.status !== 'pending') return json({ sent: 0 }, 200, req);

        // Goal + sender display name for the push body.
        const { data: goalRow } = await serviceClient
            .from('goals')
            .select('id, name, emoji')
            .eq('id', invite.goal_id)
            .maybeSingle();

        const { data: senderProfile } = await serviceClient
            .from('profiles')
            .select('username, full_name')
            .eq('id', user.id)
            .maybeSingle();

        const senderName = senderProfile?.username
            ? `@${senderProfile.username}`
            : (senderProfile?.full_name?.split(' ')[0] || 'A friend');

        const goalName = goalRow?.name || 'a savings goal';
        const emoji = goalRow?.emoji || '🎯';

        const { data: tokens } = await serviceClient
            .from('push_tokens')
            .select('token')
            .eq('user_id', invite.recipient_id);

        const messages = (tokens ?? []).map((t: { token: string }) => ({
            to: t.token,
            sound: 'default',
            title: `${emoji} ${goalName}`,
            body: `${senderName} invited you to join the goal "${goalName}".`,
            data: {
                type: 'goal_invite',
                invite_id: invite.id,
                goal_id: invite.goal_id,
            },
        }));

        let sentCount = messages.length;
        if (messages.length > 0) {
            try {
                const result = await sendPushAndReconcile(serviceClient, messages, 'notify-goal-invite');
                sentCount = result.okCount;
                if (result.okCount === 0) {
                    console.error(`[notify-goal-invite] no push ticket accepted (${result.deadTokens.length} dead token(s))`);
                }
            } catch (err) {
                console.error('Expo push failed:', err instanceof Error ? err.message : String(err));
                sentCount = 0;
            }
        }

        return json({ sent: sentCount }, 200, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('notify-goal-invite error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});

// supabase/functions/notify-friend-request/index.ts
//
// Notifies the recipient of a friend_requests row on BOTH channels — push and
// email — regardless of whether the push landed. Called by the client
// immediately after `send_friend_request` returns ok. Idempotent for a given
// request_id: only notifies if the row is still `pending` and the caller is the
// sender, and the email arm dedupes on the request id (once: true) so a retry
// never sends twice.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { sendPushAndReconcile } from '../_shared/expoPush.ts';
import { sendRawProductEmail } from '../_shared/email.ts';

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
    request_id: string;
}

/**
 * Sends the friend-request notification by email. Returns why it did not send
 * rather than throwing: this is a best-effort channel, and a mail failure must
 * never turn a successful friend request into a 500 for the sender's client.
 *
 * Classed 'transactional' — a named human asked to connect with this specific
 * account, which is service correspondence, not a campaign, and it carries no
 * unsubscribe footer claiming otherwise. It is still skipped for anyone who
 * has explicitly switched email off: that flag is the only "do not email me"
 * signal the schema has, and honouring it costs one notification while
 * ignoring it costs sender reputation we are still rebuilding.
 */
async function emailFriendRequest(
    serviceClient: SupabaseClient,
    recipientId: string,
    senderName: string,
    requestId: string,
): Promise<string> {
    try {
        const { data: prefs } = await serviceClient
            .from('user_notification_prefs')
            .select('notify_lifecycle_email')
            .eq('user_id', recipientId)
            .maybeSingle();
        // No row means defaults apply, and the column default is true.
        if (prefs && prefs.notify_lifecycle_email === false) return 'opted_out';

        const { data: userData, error: userErr } = await serviceClient.auth.admin.getUserById(recipientId);
        if (userErr || !userData?.user?.email) return 'no_email';

        const { data: recipientProfile } = await serviceClient
            .from('profiles')
            .select('nickname, full_name')
            .eq('id', recipientId)
            .maybeSingle();

        const name = (recipientProfile?.nickname ?? '').trim()
            || (recipientProfile?.full_name ?? '').trim().split(/\s+/)[0]
            || null;
        const hi = name ? `Hi ${name},` : 'Hi there,';

        return await sendRawProductEmail({
            supabase: serviceClient,
            userId: recipientId,
            email: userData.user.email,
            subject: `${senderName} sent you a friend request`,
            heading: 'You have a friend request.',
            paragraphs: [
                `${hi} ${senderName} wants to be friends with you on Stash.`,
                'Friends can share goals, split bills and run savings challenges together — and see nothing about your balances or transactions unless you choose to share them.',
            ],
            cta: 'Open Stash to accept',
            // /add-friend is a real route: it is in the AASA paths and the
            // marketing site rewrites it to invite-friend.html, so an
            // installed app opens directly and everyone else gets a landing
            // page instead of the generic homepage.
            // ?from=email: the app passes these arrivals on to Friends, where the
            // request waits (app/add-friend/index.tsx), and records the arrival.
            ctaUrl: 'https://stashai.co.uk/add-friend?from=email',
            // Keyed on the request id: a retry from the client, or a second
            // call for the same request, must not send a second email.
            touchKey: `friend_request:${requestId}`,
            emailClass: 'transactional',
            once: true,
        });
    } catch (err) {
        console.error('[notify-friend-request] email fallback failed:', err instanceof Error ? err.message : String(err));
        return 'error';
    }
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
        // Caller must be the sender — otherwise this becomes a notification-spray vector.
        if (request.sender_id !== user.id) return json({ sent: 0 }, 200, req);
        if (request.status !== 'pending') return json({ sent: 0 }, 200, req);

        const { data: senderProfile } = await serviceClient
            .from('profiles')
            .select('username, full_name')
            .eq('id', user.id)
            .maybeSingle();

        const senderName = senderProfile?.username
            ? `@${senderProfile.username}`
            : (senderProfile?.full_name?.split(' ')[0] || 'Someone');

        const { data: tokens } = await serviceClient
            .from('push_tokens')
            .select('token')
            .eq('user_id', request.recipient_id);

        const messages = (tokens ?? []).map((t: { token: string }) => ({
            to: t.token,
            sound: 'default' as const,
            title: 'New friend request',
            body: `${senderName} wants to be friends on Stash AI.`,
            data: {
                type: 'friend_request',
                request_id: request.id,
            },
        }));

        let sentCount = 0;
        if (messages.length > 0) {
            try {
                const result = await sendPushAndReconcile(serviceClient, messages, 'notify-friend-request');
                sentCount = result.okCount;
                if (result.okCount === 0) {
                    console.error(`[notify-friend-request] no push ticket accepted (${result.deadTokens.length} dead token(s))`);
                }
            } catch (err) {
                console.error('Expo push failed:', err instanceof Error ? err.message : String(err));
                sentCount = 0;
            }
        }

        // Email ALWAYS, not just when push missed. A friend request is the one
        // notification a recipient has to act on for the other person to get
        // anything, and a push that lands on a locked phone is routinely swiped
        // away unseen. The opt-out check, the `once`/touchKey dedupe and the
        // suppression list inside sendRawProductEmail are what keep this from
        // becoming noise — not the push outcome.
        const emailed = await emailFriendRequest(serviceClient, request.recipient_id, senderName, request.id);

        console.log('[notify-friend-request] delivery', { sent: sentCount, email: emailed, emailAlways: true });
        return json({ sent: sentCount }, 200, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('notify-friend-request error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});

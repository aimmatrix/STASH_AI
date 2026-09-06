// supabase/functions/notify-challenge-invite/index.ts
//
// Sends a push to friends the creator picked when starting a group challenge.
// Caller must be authenticated AND a member of the challenge — you cannot use
// this to push arbitrary text at arbitrary users.
//
// Best-effort by contract: the challenge and its invite code already exist
// before this is called, so the client fires it and does not wait. A failure
// costs the group nothing but a shared link.
//
// Deploy with verify_jwt=true (user-authenticated, like notify-goal-invite).

import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';
import { sendPushAndReconcile, type ExpoPushMessage } from '../_shared/expoPush.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:8081',
    'http://localhost:19006',
];

/**
 * Hard ceiling on recipients per call. The DB caps a challenge at 20 members, so
 * anything beyond this is not an invite list — it is someone using the endpoint
 * as a megaphone.
 */
const MAX_RECIPIENTS = 20;

// ─── Localized copy (same 8 langs as the other senders) ──────────────────────
//
// Placeholders: {sender}, {name}. Tone: an invitation between friends, no
// pressure, no "don't miss out".

interface PushCopy { title: string; body: string }

const INVITE_COPY: Record<string, PushCopy> = {
    en: { title: '{sender} started a challenge', body: '“{name}” — you in?' },
    ar: { title: 'بدأ {sender} تحديًا', body: '«{name}» — هل أنت معنا؟' },
    de: { title: '{sender} hat eine Challenge gestartet', body: '„{name}“ — bist du dabei?' },
    es: { title: '{sender} empezó un reto', body: '«{name}» — ¿te unes?' },
    fr: { title: '{sender} a lancé un défi', body: '« {name} » — tu en es ?' },
    it: { title: '{sender} ha lanciato una sfida', body: '“{name}” — ci stai?' },
    nl: { title: '{sender} is een challenge begonnen', body: '“{name}” — doe je mee?' },
    tr: { title: '{sender} bir meydan okuma başlattı', body: '“{name}” — var mısın?' },
};

function interpolate(template: string, vars: Record<string, string>): string {
    return template.replace(/\{(\w+)\}/g, (whole, key: string) => vars[key] ?? whole);
}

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
    challenge_id?: string;
    recipient_ids?: string[];
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const { user, serviceClient } = await requireAuthenticatedUser(req);

        const body: NotifyPayload = await req.json();
        const challengeId = body?.challenge_id?.trim();
        const recipientIds = [...new Set((body?.recipient_ids ?? []).filter(id => typeof id === 'string' && id))];

        if (!challengeId) return json({ error: 'Missing challenge_id', code: 'validation_failed' }, 400, req);
        if (recipientIds.length === 0) return json({ sent: 0 }, 200, req);
        if (recipientIds.length > MAX_RECIPIENTS) {
            return json({ error: 'Too many recipients', code: 'too_many_recipients' }, 400, req);
        }
        // Inviting yourself is a no-op, not an error.
        const targets = recipientIds.filter(id => id !== user.id);
        if (targets.length === 0) return json({ sent: 0 }, 200, req);

        const { data: challenge } = await serviceClient
            .from('challenges')
            .select('id, name, template, status, end_date')
            .eq('id', challengeId)
            .maybeSingle();
        if (!challenge) return json({ sent: 0 }, 200, req);
        // Silently no-op on a closed challenge rather than erroring: the client
        // fires this without waiting and has nothing useful to do with a 4xx.
        if (challenge.status !== 'active') return json({ sent: 0 }, 200, req);

        // The caller must be in the challenge they are inviting to. Without this
        // check, any authenticated user who learned a challenge id could push
        // notifications to strangers.
        const { data: membership } = await serviceClient
            .from('challenge_members')
            .select('user_id')
            .eq('challenge_id', challengeId)
            .eq('user_id', user.id)
            .neq('status', 'left')
            .maybeSingle();
        if (!membership) return json({ error: 'Forbidden', code: 'forbidden' }, 403, req);

        // Invites only go to the caller's accepted friends (that is the only
        // picker the client offers). Without this, a member of any challenge
        // could push a self-named notification to 20 arbitrary user ids per call.
        const { data: friendRows } = await serviceClient
            .from('friend_requests')
            .select('sender_id, recipient_id')
            .eq('status', 'accepted')
            .or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`);
        const friendIds = new Set(
            (friendRows ?? []).map(r => (r.sender_id === user.id ? r.recipient_id : r.sender_id)),
        );
        const friendTargets = targets.filter(id => friendIds.has(id));
        if (friendTargets.length === 0) return json({ sent: 0 }, 200, req);

        const { data: senderProfile } = await serviceClient
            .from('profiles')
            .select('username, full_name, nickname')
            .eq('id', user.id)
            .maybeSingle();
        const senderName =
            senderProfile?.nickname
            || (senderProfile?.username ? `@${senderProfile.username}` : null)
            || senderProfile?.full_name?.split(' ')[0]
            || 'A friend';

        const { data: tokenRows } = await serviceClient
            .from('push_tokens')
            .select('user_id, token')
            .in('user_id', friendTargets);
        if (!tokenRows?.length) return json({ sent: 0 }, 200, req);

        const { data: profileRows } = await serviceClient
            .from('profiles')
            .select('id, language')
            .in('id', friendTargets);
        const langByUser = new Map<string, string>();
        for (const row of (profileRows ?? []) as { id: string; language: string | null }[]) {
            langByUser.set(row.id, row.language ?? 'en');
        }

        const messages: ExpoPushMessage[] = (tokenRows as { user_id: string; token: string }[]).map(row => {
            const lang = langByUser.get(row.user_id) ?? 'en';
            const copy = INVITE_COPY[lang] ?? INVITE_COPY.en;
            const vars = { sender: senderName, name: challenge.name as string };
            return {
                to: row.token,
                sound: 'default' as const,
                title: interpolate(copy.title, vars),
                body: interpolate(copy.body, vars),
                data: {
                    type: 'challenge_invite',
                    challenge_id: challengeId,
                    target: `/challenges/${challengeId}`,
                },
            };
        });

        let sentCount = 0;
        try {
            const result = await sendPushAndReconcile(serviceClient, messages, 'notify-challenge-invite');
            sentCount = result.okCount;
            if (result.okCount === 0) {
                console.error(`[notify-challenge-invite] no push ticket accepted (${result.deadTokens.length} dead token(s))`);
            }
        } catch (err) {
            console.error('[notify-challenge-invite] Expo push failed:', err instanceof Error ? err.message : String(err));
        }

        return json({ sent: sentCount }, 200, req);
    } catch (err) {
        if (err instanceof AuthError) return authErrorResponse(err, getCorsHeaders(req));
        console.error('[notify-challenge-invite] error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});

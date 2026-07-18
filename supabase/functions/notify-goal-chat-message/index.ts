// supabase/functions/notify-goal-chat-message/index.ts
// Supabase Edge Function — Deno Runtime
//
// Trigger-callable function (deployed with verify_jwt: false). Caller MUST pass
// Authorization: Bearer ${SUPABASE_SERVICE_ROLE_KEY} or it's rejected as 401.
// Direct user invocation is intentionally disallowed — this is a system-mode
// fanout, not a user-facing endpoint.
//
// Two branches:
//   Branch A (trailing_dedup_id present): pg_cron sends "+N more messages"
//     follow-up after a burst that ended in silence.
//   Branch B (message_id present): AFTER INSERT trigger on goal_chat_messages
//     posts immediately; in-function dedup decides whether to fan out or just
//     bump message_count.
//
// Phase 02 D-19/D-20/D-22.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const BATCH_WINDOW_SECONDS = 30;

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

function requireEnv(name: string): string {
    const value = Deno.env.get(name);
    if (!value) throw new Error(`${name} env var not set`);
    return value;
}

function createServiceClient(): SupabaseClient {
    return createClient(
        requireEnv('SUPABASE_URL'),
        requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
        { auth: { persistSession: false, autoRefreshToken: false } },
    );
}

// The DB trigger authenticates with a dedicated secret generated inside the
// database (system_config_secrets.chat_notify_secret — see migration
// 20260610120000). We read it back via the service_role-only getter and
// cache it per isolate. The service-role key itself is still accepted for
// backward compatibility / manual ops.
let _cachedNotifySecret: string | null | undefined;
async function getDbNotifySecret(serviceClient: SupabaseClient): Promise<string | null> {
    if (_cachedNotifySecret !== undefined) return _cachedNotifySecret;
    const { data, error } = await serviceClient.rpc('get_system_secret', { p_name: 'chat_notify_secret' });
    _cachedNotifySecret = !error && typeof data === 'string' && data.length > 0 ? data : null;
    return _cachedNotifySecret;
}

async function assertSystemAuthorization(
    req: Request,
    serviceClient: SupabaseClient,
): Promise<Response | null> {
    const serviceKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
    const authHeader = req.headers.get('Authorization') ?? '';
    if (authHeader === `Bearer ${serviceKey}`) return null;

    const notifySecret = await getDbNotifySecret(serviceClient);
    if (notifySecret && authHeader === `Bearer ${notifySecret}`) return null;

    return json({ error: 'Unauthorized' }, 401, req);
}

interface NotifyPayload {
    message_id?: string;
    trailing_dedup_id?: string;
    extra_count?: number;
}

function truncate(s: string, n: number): string {
    if (!s) return '';
    return s.length <= n ? s : s.slice(0, n - 1) + '…';
}

async function deriveSenderFirstName(
    serviceClient: SupabaseClient,
    senderId: string,
): Promise<string> {
    const { data: rows } = await serviceClient.rpc('get_member_profiles', {
        p_user_ids: [senderId],
    });
    const prof = (rows as Array<{
        nickname?: string | null;
        username?: string | null;
        full_name?: string | null;
        email_prefix?: string | null;
    }> | null)?.[0];

    const tryFields: (string | null | undefined)[] = [
        prof?.nickname,
        prof?.username,
        prof?.full_name,
        prof?.email_prefix,
    ];
    for (const v of tryFields) {
        if (v && String(v).trim()) return String(v).trim().split(/\s+/)[0];
    }
    return 'Someone';
}

async function resolveOtherMembers(
    serviceClient: SupabaseClient,
    goalId: string,
    senderId: string,
): Promise<{ goalRow: { id: string; user_id: string; name: string; emoji: string | null } | null; userIds: string[] }> {
    const { data: goalRow } = await serviceClient
        .from('goals')
        .select('id, user_id, name, emoji')
        .eq('id', goalId)
        .maybeSingle();
    if (!goalRow) return { goalRow: null, userIds: [] };

    const { data: contributors } = await serviceClient
        .from('goal_contributors')
        .select('user_id')
        .eq('goal_id', goalId)
        .neq('user_id', senderId);

    const userIds = new Set<string>((contributors ?? []).map((c: { user_id: string }) => c.user_id));
    if (goalRow.user_id && goalRow.user_id !== senderId) userIds.add(goalRow.user_id);
    return { goalRow, userIds: Array.from(userIds) };
}

async function fanoutPush(
    serviceClient: SupabaseClient,
    userIds: string[],
    payload: { title: string; body: string; data: Record<string, unknown> },
): Promise<{ sent: number; reason?: string }> {
    if (userIds.length === 0) return { sent: 0, reason: 'no_other_members' };

    const { data: tokens } = await serviceClient
        .from('push_tokens')
        .select('token')
        .in('user_id', userIds);
    if (!tokens || tokens.length === 0) return { sent: 0, reason: 'no_tokens' };

    const messages = tokens.map((t: { token: string }) => ({
        to: t.token,
        sound: 'default',
        title: payload.title,
        body: payload.body,
        data: payload.data,
    }));

    const expoRes = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'Accept-Encoding': 'gzip, deflate',
        },
        body: JSON.stringify(messages),
    });
    if (!expoRes.ok) {
        const errText = await expoRes.text();
        console.error('Expo push failed:', errText);
        throw new Error(`Expo push API error: ${errText}`);
    }
    return { sent: messages.length };
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const serviceClient = createServiceClient();
        const unauthorized = await assertSystemAuthorization(req, serviceClient);
        if (unauthorized) return unauthorized;

        const payload: NotifyPayload = await req.json();

        // ── Branch A: trailing-summary call from pg_cron ─────────────────────
        if (payload.trailing_dedup_id) {
            const dedupId = payload.trailing_dedup_id;
            const extra = Math.max(1, Number(payload.extra_count ?? 1));

            const { data: dedupRow } = await serviceClient
                .from('goal_chat_notification_dedup')
                .select('goal_id, sender_id')
                .eq('id', dedupId)
                .maybeSingle();
            if (!dedupRow) return json({ sent: 0, reason: 'dedup_not_found' }, 200, req);

            const { goalRow, userIds } = await resolveOtherMembers(
                serviceClient,
                dedupRow.goal_id,
                dedupRow.sender_id,
            );
            if (!goalRow) return json({ sent: 0, reason: 'goal_not_found' }, 200, req);

            const senderName = await deriveSenderFirstName(serviceClient, dedupRow.sender_id);
            const goalTitle = `${goalRow.emoji ?? ''} ${goalRow.name}`.trim();
            const bodyText = `${senderName} sent ${extra} more message${extra === 1 ? '' : 's'} to ${goalRow.name}`;

            const result = await fanoutPush(serviceClient, userIds, {
                title: goalTitle,
                body: bodyText,
                data: { type: 'goal_chat_message', goal_id: goalRow.id },
            });
            return json({ ...result, reason: result.reason ?? 'trailing_summary', extra }, 200, req);
        }

        // ── Branch B: normal per-message call ────────────────────────────────
        const messageId = payload.message_id?.trim();
        if (!messageId) return json({ error: 'Missing message_id or trailing_dedup_id' }, 400, req);

        const { data: message, error: msgErr } = await serviceClient
            .from('goal_chat_messages')
            .select('id, goal_id, sender_id, body, created_at, attachments')
            .eq('id', messageId)
            .maybeSingle();
        if (msgErr) {
            console.error('Failed to fetch message:', msgErr);
            return json({ error: 'Failed to fetch message' }, 500, req);
        }
        if (!message) return json({ sent: 0, reason: 'message_not_found' }, 200, req);

        const { goal_id: goalId, sender_id: senderId } = message;
        const nowIso = new Date().toISOString();

        const { data: existing } = await serviceClient
            .from('goal_chat_notification_dedup')
            .select('id, window_started_at, last_notified_at, message_count, previously_pushed_count')
            .eq('goal_id', goalId)
            .eq('sender_id', senderId)
            .maybeSingle();

        let shouldNotify = true;
        let newMessageCount = 1;
        let dedupId: string | null = existing?.id ?? null;

        if (existing) {
            const lastNotifiedMs = existing.last_notified_at
                ? new Date(existing.last_notified_at).getTime()
                : 0;
            const ageSeconds = (Date.now() - lastNotifiedMs) / 1000;

            if (existing.last_notified_at && ageSeconds < BATCH_WINDOW_SECONDS) {
                shouldNotify = false;
                newMessageCount = (existing.message_count ?? 0) + 1;
                await serviceClient
                    .from('goal_chat_notification_dedup')
                    .update({ message_count: newMessageCount })
                    .eq('id', existing.id);
            } else {
                newMessageCount = 1;
                await serviceClient
                    .from('goal_chat_notification_dedup')
                    .update({
                        window_started_at: nowIso,
                        last_notified_at: nowIso,
                        message_count: 1,
                        previously_pushed_count: 1,
                    })
                    .eq('id', existing.id);
            }
        } else {
            const { data: inserted } = await serviceClient
                .from('goal_chat_notification_dedup')
                .insert({
                    goal_id: goalId,
                    sender_id: senderId,
                    window_started_at: nowIso,
                    last_notified_at: nowIso,
                    message_count: 1,
                    previously_pushed_count: 1,
                })
                .select('id')
                .single();
            dedupId = inserted?.id ?? null;
        }

        if (!shouldNotify) {
            return json({ sent: 0, reason: 'batched', dedup_id: dedupId, message_count: newMessageCount }, 200, req);
        }

        const { goalRow, userIds } = await resolveOtherMembers(serviceClient, goalId, senderId);
        if (!goalRow) return json({ error: 'Failed to fetch goal' }, 500, req);

        const senderName = await deriveSenderFirstName(serviceClient, senderId);
        const goalTitle = `${goalRow.emoji ?? ''} ${goalRow.name}`.trim();
        // Attachment-only messages have an empty body (allowed iff ≥1
        // attachment) — describe the attachment instead of "Alex: ".
        const trimmedBody = (message.body ?? '').trim();
        const attachments = Array.isArray((message as { attachments?: unknown }).attachments)
            ? (message as { attachments: Array<{ type?: string; mime?: string }> }).attachments
            : [];
        let bodyText: string;
        if (trimmedBody) {
            bodyText = `${senderName}: ${truncate(trimmedBody, 120)}`;
        } else if (attachments.length > 0) {
            const isImage = (a: { type?: string; mime?: string }) =>
                a.type === 'image' || (a.mime ?? '').startsWith('image/');
            const allImages = attachments.every(isImage);
            const noun = allImages
                ? (attachments.length === 1 ? 'a photo' : `${attachments.length} photos`)
                : (attachments.length === 1 ? 'a file' : `${attachments.length} files`);
            bodyText = `${senderName} sent ${noun}`;
        } else {
            bodyText = `${senderName} sent a message`;
        }

        const result = await fanoutPush(serviceClient, userIds, {
            title: goalTitle,
            body: bodyText,
            data: { type: 'goal_chat_message', goal_id: goalId },
        });
        return json({ ...result, reason: result.reason ?? 'leading' }, 200, req);
    } catch (err) {
        console.error('notify-goal-chat-message error:', err);
        return json({ error: 'Internal server error', detail: err instanceof Error ? err.message : String(err) }, 500, req);
    }
});

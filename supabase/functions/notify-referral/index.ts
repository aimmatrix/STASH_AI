// supabase/functions/notify-referral/index.ts
//
// Sends a push notification to the REFERRER when a referred user completes
// referral redemption (referral_reward_granted_at transitions NULL → NOT NULL).
// Called by the DB trigger via pg_net with service-role auth — not user-facing.

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendPushAndReconcile } from '../_shared/expoPush.ts';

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

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });

interface NotifyPayload {
    referrer_id: string;
    referee_display_name: string;
}

// The DB trigger authenticates with the dedicated low-privilege
// referral_notify_secret (system_config_secrets — same pattern as
// notify-goal-chat-message); the service-role key is also accepted for
// manual/ops calls. Deploy with --no-verify-jwt.
async function assertTrustedCaller(req: Request, serviceClient: SupabaseClient): Promise<Response | null> {
    const authHeader = req.headers.get('Authorization') ?? '';
    const serviceKey = requireEnv('SUPABASE_SERVICE_ROLE_KEY');
    if (authHeader === `Bearer ${serviceKey}`) return null;
    const { data: secret } = await serviceClient.rpc('get_system_secret', {
        p_name: 'referral_notify_secret',
    });
    if (secret && authHeader === `Bearer ${secret}`) return null;
    return json({ error: 'Unauthorized' }, 401);
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok');

    try {
        const serviceClient = createServiceClient();
        const authErr = await assertTrustedCaller(req, serviceClient);
        if (authErr) return authErr;

        const body: NotifyPayload = await req.json();
        const referrerId = body?.referrer_id?.trim();
        const refereeName = (body?.referee_display_name ?? 'A friend').trim() || 'A friend';

        if (!referrerId) return json({ error: 'Missing referrer_id' }, 400);

        const { data: tokens } = await serviceClient
            .from('push_tokens')
            .select('token')
            .eq('user_id', referrerId);

        const messages = (tokens ?? []).map((t: { token: string }) => ({
            to: t.token,
            sound: 'default',
            title: 'Your invite worked! 🎉',
            body: `${refereeName} just joined from your invite — you both get 14 days of Pro.`,
            data: {
                type: 'referral_reward',
                referrer_id: referrerId,
            },
        }));

        let sentCount = messages.length;
        if (messages.length > 0) {
            try {
                const result = await sendPushAndReconcile(serviceClient, messages, 'notify-referral');
                sentCount = result.okCount;
                if (result.okCount === 0) {
                    console.error(`[notify-referral] no push ticket accepted (${result.deadTokens.length} dead token(s))`);
                }
            } catch (err) {
                console.error('Expo push failed:', err instanceof Error ? err.message : String(err));
                sentCount = 0;
            }
        }

        return json({ sent: sentCount }, 200);
    } catch (err) {
        console.error('notify-referral error:', err);
        return json({ error: 'Internal server error' }, 500);
    }
});

// supabase/functions/notify-referral/index.ts
//
// Sends a push notification to the REFERRER when their reward lands — i.e.
// when the referee's first activation runs claim_referrer_reward() and
// profiles.referrer_rewarded_at transitions NULL → NOT NULL
// (20260917155206_referral_reward_at_signup.sql). Called by the DB trigger via
// pg_net with the referral_notify_secret — not user-facing.
//
// verify_jwt MUST be off for this function (supabase/config.toml): the trigger
// sends a shared secret, not a JWT, and with the gateway check on every call
// was rejected with 401 before this code ran (no referrer ever got the push
// between 2 Jul and 17 Sep 2026).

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
    /** Days claim_referrer_reward() actually awarded (0 = past the cap). */
    reward_days?: number;
}

function referralPushBody(refereeName: string, rewardDays: number): string {
    if (rewardDays <= 0) {
        return `${refereeName} just joined from your invite — they're on Pro for 14 days.`;
    }
    return `${refereeName} just joined from your invite — that's ${rewardDays} more days of Pro for you.`;
}

// The DB trigger authenticates with the dedicated low-privilege
// referral_notify_secret (system_config_secrets — same pattern as
// notify-goal-chat-message); the service-role key is also accepted for
// manual/ops calls.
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

        // The trigger passes the exact days the RPC awarded. A missing/invalid
        // value falls back to the reward-free copy rather than a promise the
        // server never made.
        const rawDays = Number(body?.reward_days);
        const rewardDays = Number.isFinite(rawDays) && rawDays > 0 ? Math.floor(rawDays) : 0;

        const { data: tokens } = await serviceClient
            .from('push_tokens')
            .select('token')
            .eq('user_id', referrerId);

        const messages = (tokens ?? []).map((t: { token: string }) => ({
            to: t.token,
            sound: 'default',
            title: 'Your invite worked! 🎉',
            body: referralPushBody(refereeName, rewardDays),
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

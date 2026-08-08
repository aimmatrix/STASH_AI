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

// Referrer reward tier — mirrors redeem_referral's 14/7/7 over three referrals
// (see 20260724120000_referral_three_friend_tiered_cap.sql) and
// REFERRAL_* in lib/referral.ts. Past the third referral the referrer earns
// nothing, so the push drops the reward line rather than promising days.
const MAX_REWARDED_REFERRALS = 3;
const FIRST_REFERRAL_DAYS = 14;
const EXTRA_REFERRAL_DAYS = 7;

function rewardDaysForNthReferral(n: number): number {
    if (n === 1) return FIRST_REFERRAL_DAYS;
    if (n > 1 && n <= MAX_REWARDED_REFERRALS) return EXTRA_REFERRAL_DAYS;
    return 0;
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

        // pg_net dispatches the trigger's POST after the referee's claim commits,
        // so this count already includes them — it is the referral's 1-based
        // position in the referrer's tier. A failed count falls back to 0 days,
        // which yields the reward-free copy rather than an inflated promise.
        const { count: referralCount } = await serviceClient
            .from('profiles')
            .select('id', { count: 'exact', head: true })
            .eq('referred_by', referrerId);
        const rewardDays = rewardDaysForNthReferral(referralCount ?? 0);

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

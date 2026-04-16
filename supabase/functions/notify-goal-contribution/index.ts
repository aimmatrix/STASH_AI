// supabase/functions/notify-goal-contribution/index.ts
// Supabase Edge Function — Deno Runtime
// Sends push notifications to all shared goal members when someone contributes.

import { createClient } from 'npm:@supabase/supabase-js@2';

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
    };
}

const json = (body: unknown, status = 200, req?: Request) =>
    new Response(JSON.stringify(body), {
        status,
        headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
    });

interface NotifyPayload {
    goal_id: string;
    contributor_id: string;
    contributor_name: string;
    amount: number;
    goal_name: string;
    goal_emoji: string;
    currency_symbol: string;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const supabaseUrl = Deno.env.get('SUPABASE_URL');
        const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

        if (!supabaseUrl || !serviceRoleKey) {
            return json({ error: 'Supabase env vars not configured' }, 500, req);
        }

        const admin = createClient(supabaseUrl, serviceRoleKey);

        const body: NotifyPayload = await req.json();
        const { goal_id, contributor_id, contributor_name, amount, goal_name, goal_emoji, currency_symbol } = body;

        if (!goal_id || !contributor_id) {
            return json({ error: 'Missing required fields' }, 400, req);
        }

        // Fetch push tokens for all goal members except the contributor
        const { data: contributors, error: contribErr } = await admin
            .from('goal_contributors')
            .select('user_id')
            .eq('goal_id', goal_id)
            .neq('user_id', contributor_id);

        if (contribErr) {
            console.error('Failed to fetch contributors:', contribErr);
            return json({ error: 'Failed to fetch contributors' }, 500, req);
        }

        // Also include the goal creator if they're not the contributor
        const { data: goalRow, error: goalErr } = await admin
            .from('goals')
            .select('user_id')
            .eq('id', goal_id)
            .single();

        if (goalErr) {
            console.error('Failed to fetch goal:', goalErr);
            return json({ error: 'Failed to fetch goal' }, 500, req);
        }

        // Collect all unique user IDs to notify (members + creator, excluding contributor)
        const userIds = new Set<string>(
            (contributors || []).map((c: { user_id: string }) => c.user_id)
        );
        if (goalRow?.user_id && goalRow.user_id !== contributor_id) {
            userIds.add(goalRow.user_id);
        }

        if (userIds.size === 0) {
            return json({ sent: 0 }, 200, req);
        }

        // Fetch push tokens for those users
        const { data: tokens, error: tokenErr } = await admin
            .from('push_tokens')
            .select('token')
            .in('user_id', Array.from(userIds));

        if (tokenErr) {
            console.error('Failed to fetch push tokens:', tokenErr);
            return json({ error: 'Failed to fetch push tokens' }, 500, req);
        }

        if (!tokens || tokens.length === 0) {
            return json({ sent: 0 }, 200, req);
        }

        // Format amount
        const formattedAmount = `${currency_symbol}${amount.toLocaleString('en-GB', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        })}`;

        // Build Expo push messages
        const messages = tokens.map((t: { token: string }) => ({
            to: t.token,
            sound: 'default',
            title: `${goal_emoji} ${goal_name}`,
            body: `${contributor_name} added ${formattedAmount} to the group goal!`,
            data: { goal_id, type: 'shared_goal_contribution' },
        }));

        // Send via Expo Push API
        const expoRes = await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'Accept-Encoding': 'gzip, deflate',
            },
            body: JSON.stringify(messages),
        });

        if (!expoRes.ok) {
            const errText = await expoRes.text();
            console.error('Expo push failed:', errText);
            return json({ error: 'Expo push API error' }, 500, req);
        }

        return json({ sent: messages.length }, 200, req);
    } catch (err) {
        console.error('notify-goal-contribution error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});

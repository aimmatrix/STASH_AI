// supabase/functions/notify-goal-contribution/index.ts
// Supabase Edge Function — Deno Runtime
// Sends push notifications to all shared goal members when someone contributes.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AuthError, authErrorResponse, requireAuthenticatedUser } from '../_shared/auth.ts';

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
    contribution_id: string;
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    let claimStamp: string | null = null;
    let claimedContributionId: string | null = null;
    let serviceClient: SupabaseClient | null = null;

    try {
        const authCtx = await requireAuthenticatedUser(req);
        const { user } = authCtx;
        serviceClient = authCtx.serviceClient;

        const body: NotifyPayload = await req.json();
        const contributionId = body?.contribution_id?.trim();

        if (!contributionId) {
            return json({ error: 'Missing contribution_id' }, 400, req);
        }

        const { data: contribution, error: contributionErr } = await serviceClient
            .from('goal_contributions')
            .select('id, goal_id, contributor_id, amount, sub_goal_id')
            .eq('id', contributionId)
            .eq('contributor_id', user.id)
            .maybeSingle();

        if (contributionErr) {
            console.error('Failed to fetch contribution:', contributionErr);
            return json({ error: 'Failed to fetch contribution' }, 500, req);
        }

        if (!contribution) {
            return json({ sent: 0 }, 200, req);
        }

        claimStamp = new Date().toISOString();
        claimedContributionId = contribution.id;

        const { data: claimedContribution, error: claimErr } = await serviceClient
            .from('goal_contributions')
            .update({ notification_sent_at: claimStamp })
            .eq('id', contribution.id)
            .eq('contributor_id', user.id)
            .is('notification_sent_at', null)
            .select('id')
            .maybeSingle();

        if (claimErr) {
            console.error('Failed to claim contribution notification:', claimErr);
            return json({ error: 'Failed to claim contribution notification' }, 500, req);
        }

        if (!claimedContribution) {
            return json({ sent: 0 }, 200, req);
        }

        const { data: goalRow, error: goalErr } = await serviceClient
            .from('goals')
            .select('id, user_id, name, emoji')
            .eq('id', contribution.goal_id)
            .single();

        if (goalErr || !goalRow) {
            console.error('Failed to fetch goal:', goalErr);
            throw new Error('Failed to fetch goal');
        }

        const { data: contributors, error: contribErr } = await serviceClient
            .from('goal_contributors')
            .select('user_id')
            .eq('goal_id', contribution.goal_id)
            .neq('user_id', user.id);

        if (contribErr) {
            console.error('Failed to fetch contributors:', contribErr);
            throw new Error('Failed to fetch contributors');
        }

        const { data: profile } = await serviceClient
            .from('profiles')
            .select('currency_symbol')
            .eq('id', user.id)
            .maybeSingle();

        const contributorName = (
            typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()
                ? user.user_metadata.full_name.trim()
                : typeof user.user_metadata?.name === 'string' && user.user_metadata.name.trim()
                    ? user.user_metadata.name.trim()
                    : (user.email?.split('@')[0] ?? 'Someone')
        ).split(' ')[0];

        const currencySymbol = profile?.currency_symbol || '£';

        const userIds = new Set<string>(
            (contributors || []).map((c: { user_id: string }) => c.user_id)
        );
        if (goalRow.user_id && goalRow.user_id !== user.id) {
            userIds.add(goalRow.user_id);
        }

        if (userIds.size === 0) {
            return json({ sent: 0 }, 200, req);
        }

        const { data: tokens, error: tokenErr } = await serviceClient
            .from('push_tokens')
            .select('token')
            .in('user_id', Array.from(userIds));

        if (tokenErr) {
            console.error('Failed to fetch push tokens:', tokenErr);
            throw new Error('Failed to fetch push tokens');
        }

        if (!tokens || tokens.length === 0) {
            return json({ sent: 0 }, 200, req);
        }

        const contributionAmount = Number(contribution.amount) || 0;
        const formattedAmount = `${currencySymbol}${contributionAmount.toLocaleString('en-GB', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        })}`;

        // Phase 02 D-21: when contribution is earmarked to a sub-goal,
        // include the sub-goal name in the notification body.
        let subGoalName: string | null = null;
        if (contribution.sub_goal_id) {
            const { data: subGoal } = await serviceClient
                .from('goals')
                .select('name')
                .eq('id', contribution.sub_goal_id)
                .maybeSingle();
            if (subGoal?.name && typeof subGoal.name === 'string') {
                subGoalName = subGoal.name.trim() || null;
            }
        }

        const messages = tokens.map((t: { token: string }) => ({
            to: t.token,
            sound: 'default',
            title: `${goalRow.emoji} ${goalRow.name}`,
            body: subGoalName
                ? `${contributorName} added ${formattedAmount} to ${subGoalName}`
                : `${contributorName} added ${formattedAmount} to the group goal!`,
            data: { goal_id: contribution.goal_id, type: 'shared_goal_contribution' },
        }));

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
            throw new Error('Expo push API error');
        }

        return json({ sent: messages.length }, 200, req);
    } catch (err) {
        if (!(err instanceof AuthError) && claimStamp && claimedContributionId && serviceClient) {
            await serviceClient
                .from('goal_contributions')
                .update({ notification_sent_at: null })
                .eq('id', claimedContributionId)
                .eq('notification_sent_at', claimStamp);
        }
        if (err instanceof AuthError) {
            return authErrorResponse(err, getCorsHeaders(req));
        }
        console.error('notify-goal-contribution error:', err);
        return json({ error: 'Internal server error' }, 500, req);
    }
});

// supabase/functions/invite-preview/index.ts
//
// PUBLIC, no-auth preview for an invite code — powers the "Sarah invited you to
// join the Tokyo Trip goal" / "…to split Dinner" context on the marketing-site
// landing pages (join.html, invite-goal.html, invite-friend.html). Those pages
// are static and unauthenticated, so this runs with verify_jwt = false and uses
// the service-role key to read across RLS, returning ONLY non-sensitive display
// fields (inviter nickname/username/avatar + goal name/progress or bill
// title/amount). Never returns ids, member lists, balances, or PII beyond a
// public display name the inviter already chose to share.
//
// Abuse guard: codes are short, so we validate the format and rate-limit per IP
// (public.rate_limit_hit). On any miss we return 404 {error:'not_found'} — the
// pages fall through to the App Store download funnel rather than dead-ending.
//
// Deploy: supabase functions deploy invite-preview --no-verify-jwt

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { AuthError } from '../_shared/auth.ts';
import { parseInvitePreviewQuery } from '../_shared/validation.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    // Inbound compatibility only: landing pages at the former host are embedded
    // in already-shared invites and must still be allowed to fetch a preview.
    // Do not use either legacy origin when producing new links.
    'https://stash.astraai.co.uk',
    'https://www.stash.astraai.co.uk',
    'http://localhost:3000',
    'http://localhost:8081',
];

const RATE_LIMIT_PER_MIN = 30;

function corsHeaders(origin: string | null): Record<string, string> {
    const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allow,
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
        'Vary': 'Origin',
    };
}

function json(body: unknown, status: number, origin: string | null): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            ...corsHeaders(origin),
            'Content-Type': 'application/json',
            // Cache successful previews briefly at the edge/CDN; invites are stable.
            'Cache-Control': status === 200 ? 'public, max-age=60' : 'no-store',
        },
    });
}

function requireEnv(name: string): string {
    const v = Deno.env.get(name);
    if (!v) throw new Error(`${name} not set`);
    return v;
}

function serviceClient(): SupabaseClient {
    return createClient(
        requireEnv('SUPABASE_URL'),
        requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
        { auth: { persistSession: false, autoRefreshToken: false } },
    );
}

// Supabase Edge Functions sit behind Cloudflare, which OVERWRITES
// cf-connecting-ip with the real peer address. x-forwarded-for's first hop is
// whatever the caller sent, so keying the limiter on it let one host mint a
// fresh bucket per request. Fallbacks take the LAST hop (appended by the proxy
// that actually saw the connection), never the first.
function clientIp(req: Request): string {
    const cf = req.headers.get('cf-connecting-ip')?.trim();
    if (cf) return cf;
    const real = req.headers.get('x-real-ip')?.trim();
    if (real && !real.includes(',')) return real;
    const xff = req.headers.get('x-forwarded-for');
    if (xff) {
        const hops = xff.split(',').map((h) => h.trim()).filter(Boolean);
        if (hops.length) return hops[hops.length - 1];
    }
    return 'unknown';
}

/** Look up the inviter's public display fields. Never throws. */
async function inviter(db: SupabaseClient, userId: string | null) {
    if (!userId) return { name: null, username: null, avatarUrl: null };
    const { data } = await db
        .from('profiles')
        .select('nickname, username, avatar_url')
        .eq('id', userId)
        .maybeSingle();
    return {
        name: data?.nickname ?? null,
        username: data?.username ?? null,
        avatarUrl: data?.avatar_url ?? null,
    };
}

Deno.serve(async (req: Request) => {
    const origin = req.headers.get('origin');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (req.method !== 'GET') return json({ error: 'method_not_allowed' }, 405, origin);

    const url = new URL(req.url);
    let code: string;
    let kind: 'goal' | 'split' | 'friend';
    try {
        ({ code, kind } = parseInvitePreviewQuery(url));
    } catch (e) {
        if (e instanceof AuthError && e.status === 400) {
            return json({ error: 'bad_request' }, 400, origin);
        }
        throw e;
    }

    let db: SupabaseClient;
    try {
        db = serviceClient();
    } catch {
        return json({ error: 'server_error' }, 500, origin);
    }

    // Rate limit by IP — fail-closed on limiter errors so a DB outage cannot be
    // abused to enumerate invite codes.
    try {
        const { data: allowed } = await db.rpc('rate_limit_hit', {
            p_bucket: 'invite_preview',
            p_ip: clientIp(req),
            p_limit: RATE_LIMIT_PER_MIN,
            p_window_secs: 60,
        });
        if (allowed === false) return json({ error: 'rate_limited' }, 429, origin);
    } catch (e) {
        console.error('[invite-preview] rate_limit_hit failed (fail-closed)', {
            message: e instanceof Error ? e.message : String(e),
        });
        return json({ error: 'rate_limit_unavailable' }, 503, origin);
    }

    try {
        if (kind === 'friend') {
            const { data } = await db
                .from('profiles')
                .select('id, nickname, username, avatar_url')
                .eq('referral_code', code)
                .maybeSingle();
            if (!data) return json({ error: 'not_found' }, 404, origin);
            return json({
                kind: 'friend',
                inviter: { name: data.nickname ?? null, username: data.username ?? null, avatarUrl: data.avatar_url ?? null },
            }, 200, origin);
        }

        if (kind === 'goal') {
            const { data } = await db
                .from('goals')
                .select('name, emoji, target_amount, current_amount, currency_code, user_id, is_shared')
                .eq('invite_code', code)
                .eq('is_shared', true)
                .maybeSingle();
            if (!data) return json({ error: 'not_found' }, 404, origin);
            const target = Number(data.target_amount) || 0;
            const current = Number(data.current_amount) || 0;
            const percent = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
            return json({
                kind: 'goal',
                inviter: await inviter(db, data.user_id),
                goal: { name: data.name, emoji: data.emoji ?? '🎯', percent, currencyCode: data.currency_code ?? null },
            }, 200, origin);
        }

        // kind === 'split'
        const { data } = await db
            .from('split_bills')
            .select('title, total_amount, currency, creator_id')
            .eq('invite_code', code)
            .maybeSingle();
        if (!data) return json({ error: 'not_found' }, 404, origin);
        return json({
            kind: 'split',
            inviter: await inviter(db, data.creator_id),
            bill: { title: data.title, amount: Number(data.total_amount) || 0, currency: data.currency ?? 'GBP' },
        }, 200, origin);
    } catch {
        return json({ error: 'server_error' }, 500, origin);
    }
});

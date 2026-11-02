// supabase/functions/business-waitlist/index.ts
//
// PUBLIC, no-auth signup for the "Stash for Business" waitlist
// (marketing-site/business.html). The page is static, so this runs with
// verify_jwt = false and writes with the service role into public.web_waitlist
// (feature = 'business'). That table has no anon INSERT policy on purpose —
// clients never write to it directly.
//
// Responses never reveal whether an address was already on the list: a repeat
// signup returns the same { ok: true } as a first one. Abuse guard: format
// check, honeypot, and a per-IP limit via public.rate_limit_hit (fail-closed).
//
// To count interested people:
//   select count(*) from web_waitlist where feature = 'business';
// By where they heard of it (the page's ?src= value):
//   select source, count(*) from web_waitlist where feature = 'business' group by 1;
//
// Deploy: supabase functions deploy business-waitlist --no-verify-jwt

import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { classifyEmailAddress } from '../_shared/emailValidation.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
    'http://localhost:3000',
    'http://localhost:8081',
];

const FEATURE = 'business';
const RATE_LIMIT_PER_10_MIN = 8;
const MAX_EMAIL_LENGTH = 254;

function corsHeaders(origin: string | null): Record<string, string> {
    const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allow,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
        'Vary': 'Origin',
    };
}

function json(body: unknown, status: number, origin: string | null): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { ...corsHeaders(origin), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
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

// Same rule as invite-preview: Cloudflare overwrites cf-connecting-ip; for the
// forwarded-for fallback take the LAST hop, never the caller-controlled first.
function clientIp(req: Request): string {
    const cf = req.headers.get('cf-connecting-ip')?.trim();
    if (cf) return cf;
    const real = req.headers.get('x-real-ip')?.trim();
    if (real && !real.includes(',')) return real;
    const hops = (req.headers.get('x-forwarded-for') ?? '').split(',').map((h) => h.trim()).filter(Boolean);
    return hops.length ? hops[hops.length - 1] : 'unknown';
}

/** Where the person heard of it (`/business?src=...`). Free text is never stored. */
function sourceTag(raw: unknown): string {
    const tag = typeof raw === 'string' ? raw.toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32) : '';
    return tag ? `business:${tag}` : 'business';
}

Deno.serve(async (req: Request) => {
    const origin = req.headers.get('origin');
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, origin);

    let body: Record<string, unknown>;
    try {
        const parsed = await req.json();
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad body');
        body = parsed as Record<string, unknown>;
    } catch {
        return json({ error: 'bad_request' }, 400, origin);
    }

    // Honeypot: real people never fill the hidden field. Pretend it worked.
    if (typeof body.website === 'string' && body.website.trim() !== '') {
        return json({ ok: true }, 200, origin);
    }

    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email || email.length > MAX_EMAIL_LENGTH) return json({ error: 'bad_email' }, 400, origin);

    const verdict = classifyEmailAddress(email);
    if (verdict.verdict === 'malformed' || verdict.verdict === 'reserved') {
        return json({ error: 'bad_email' }, 400, origin);
    }
    // A likely typo (gmial.com) is a lost lead, so ask once. The page re-sends
    // the same address with confirmed:true if the person meant it.
    if (verdict.verdict === 'likely_typo' && body.confirmed !== true) {
        return json({ error: 'likely_typo', suggestion: verdict.suggestion }, 422, origin);
    }

    let db: SupabaseClient;
    try {
        db = serviceClient();
    } catch {
        return json({ error: 'server_error' }, 500, origin);
    }

    try {
        const { data: allowed } = await db.rpc('rate_limit_hit', {
            p_bucket: 'business_waitlist',
            p_ip: clientIp(req),
            p_limit: RATE_LIMIT_PER_10_MIN,
            p_window_secs: 600,
        });
        if (allowed === false) return json({ error: 'rate_limited' }, 429, origin);
    } catch (e) {
        console.error('[business-waitlist] rate_limit_hit failed (fail-closed)', {
            message: e instanceof Error ? e.message : String(e),
        });
        return json({ error: 'rate_limit_unavailable' }, 503, origin);
    }

    const { error } = await db
        .from('web_waitlist')
        .upsert(
            { email, feature: FEATURE, source: sourceTag(body.src) },
            { onConflict: 'email,feature', ignoreDuplicates: true },
        );
    if (error) {
        console.error('[business-waitlist] insert failed', { code: error.code, message: error.message });
        return json({ error: 'server_error' }, 500, origin);
    }
    return json({ ok: true }, 200, origin);
});

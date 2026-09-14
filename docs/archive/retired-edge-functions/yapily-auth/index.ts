// supabase/functions/yapily-auth/index.ts
// Step 1 of Yapily bank linking:
//   - If called without institution_id → returns list of UK institutions for the bank picker
//   - If called with institution_id → creates/retrieves Yapily user, creates account auth request, returns authorisation URL

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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

const YAPILY_BASE = 'https://api.yapily.com';

function yapilyHeaders(appUuid: string, secret: string): Record<string, string> {
    const credentials = btoa(`${appUuid}:${secret}`);
    return {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/json',
    };
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: getCorsHeaders(req) });

    try {
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) {
            return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
                status: 401, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
            });
        }

        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
        const appUuid = Deno.env.get('YAPILY_APP_UUID');
        const secret = Deno.env.get('YAPILY_SECRET');
        const redirectUri = Deno.env.get('YAPILY_REDIRECT_URI');

        const missing: string[] = [];
        if (!appUuid) missing.push('YAPILY_APP_UUID');
        if (!secret) missing.push('YAPILY_SECRET');
        if (!redirectUri) missing.push('YAPILY_REDIRECT_URI');
        if (missing.length > 0) {
            return new Response(JSON.stringify({ error: `Server misconfigured: missing ${missing.join(', ')}` }), {
                status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
            });
        }

        // Validate Supabase session
        const userClient = createClient(supabaseUrl, supabaseAnonKey, {
            global: { headers: { Authorization: authHeader } },
        });
        const { data: { user }, error: authError } = await userClient.auth.getUser();
        if (authError || !user) {
            return new Response(JSON.stringify({ error: 'Invalid or expired session' }), {
                status: 401, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
            });
        }

        const body = await req.json().catch(() => ({}));
        const { institution_id, app_redirect_uri } = body;

        const yHeaders = yapilyHeaders(appUuid!, secret!);

        // ── No institution selected yet — return list of institutions ────────────
        if (!institution_id) {
            // Fetch ALL institutions first; sandbox test accounts may not tag
            // institutions with country codes, so filtering by GB would return empty.
            const instRes = await fetch(
                `${YAPILY_BASE}/institutions`,
                { headers: yHeaders },
            );
            if (!instRes.ok) {
                const errText = await instRes.text();
                console.error('Yapily /institutions error:', instRes.status, errText);
                throw new Error(`Yapily institutions fetch failed (${instRes.status}): ${errText}`);
            }
            const instData = await instRes.json();
            // Handle both array response and { data: [...] } wrapper
            const allInsts: any[] = Array.isArray(instData) ? instData : (instData.data ?? []);
            console.log('Yapily institutions raw count:', allInsts.length);
            console.log('Yapily response keys:', Object.keys(instData ?? {}).join(','));
            if (allInsts.length > 0) {
                console.log('First institution sample:', JSON.stringify(allInsts[0]).slice(0, 300));
            } else {
                console.log('WARNING: institutions array is empty. Full response:', JSON.stringify(instData).slice(0, 500));
            }
            const filtered = allInsts.filter((i: any) => {
                if (!i.countries || i.countries.length === 0) return true; // sandbox/untagged
                return i.countries.some((c: any) => {
                    const code = typeof c === 'string' ? c : c?.countryCode2Letter ?? c?.displayName;
                    return code === 'GB' || code === 'IE' || code === 'SANDBOX';
                });
            });

            // Fall back to all institutions if filter produces nothing (sandbox accounts)
            const institutions = (filtered.length > 0 ? filtered : allInsts).map((i: any) => ({
                id: i.id,
                name: i.name,
                logo: i.media?.find((m: any) => m.type === 'icon')?.source ?? null,
            }));

            console.log('Returning institution count:', institutions.length);

            // If the API returns no institutions (can happen in Direct sandbox environments),
            // fall back to only modelo-sandbox which is the only registered institution
            // with preconfigured credentials for this app.
            if (institutions.length === 0) {
                console.log('Falling back to modelo-sandbox (only registered institution)');
                return new Response(JSON.stringify({
                    institutions: [
                        { id: 'modelo-sandbox', name: 'Modelo Sandbox (Test Bank)', logo: null },
                    ],
                }), {
                    status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
                });
            }

            // Filter the live list to only show modelo-sandbox while other institutions
            // are pending registration with Yapily. Remove this filter once real bank
            // registrations (PKI/OBIE certificates) are complete.
            const registered = institutions.filter((i: any) => i.id === 'modelo-sandbox');
            const finalList = registered.length > 0 ? registered : institutions;

            return new Response(JSON.stringify({ institutions: finalList }), {
                status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
            });
        }

        // ── Create or retrieve Yapily application user ────────────────────────────
        const createUserRes = await fetch(`${YAPILY_BASE}/users`, {
            method: 'POST',
            headers: yHeaders,
            body: JSON.stringify({ applicationUserId: user.id }),
        });

        let yapilyUser: any;
        if (createUserRes.status === 409) {
            // User already exists — fetch by applicationUserId
            const existingRes = await fetch(
                `${YAPILY_BASE}/users/${encodeURIComponent(user.id)}`,
                { headers: yHeaders },
            );
            if (!existingRes.ok) {
                const err = await existingRes.text();
                throw new Error(`Yapily fetch user failed: ${err}`);
            }
            yapilyUser = await existingRes.json();
        } else if (!createUserRes.ok) {
            const err = await createUserRes.text();
            throw new Error(`Yapily create user failed: ${err}`);
        } else {
            yapilyUser = await createUserRes.json();
        }

        const applicationUserId = yapilyUser.applicationUserId ?? user.id;
        const yapilyUserUuid = yapilyUser.uuid ?? yapilyUser.id;

        // ── Create Account Authorisation Request ──────────────────────────────────
        // Encode app_redirect_uri in state so yapily-callback can redirect
        // back to the correct scheme (works for both Expo Go and production)
        const state = btoa(JSON.stringify({
            user_id: user.id,
            app_redirect_uri: app_redirect_uri ?? null,
        }));

        const authReqRes = await fetch(`${YAPILY_BASE}/account-auth-requests`, {
            method: 'POST',
            headers: yHeaders,
            body: JSON.stringify({
                userUuid: yapilyUserUuid,
                applicationUserId,
                institutionId: institution_id,
                callback: redirectUri,
                state,
            }),
        });

        if (!authReqRes.ok) {
            const err = await authReqRes.text();
            console.error(`Yapily auth request failed (${authReqRes.status}):`, err);
            // Return 200 with error field so client can display exact Yapily message
            return new Response(JSON.stringify({ error: `Yapily ${authReqRes.status}: ${err}` }), {
                status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
            });
        }

        const authReqData = await authReqRes.json();
        const authorisationUrl = authReqData.data?.authorisationUrl ?? authReqData.authorisationUrl;

        if (!authorisationUrl) {
            throw new Error('Yapily returned no authorisationUrl');
        }

        return new Response(JSON.stringify({
            url: authorisationUrl,
            yapilyUserUuid,
        }), {
            status: 200, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });

    } catch (err: any) {
        console.error('yapily-auth error:', err.message);
        return new Response(JSON.stringify({ error: err.message || 'Internal server error' }), {
            status: 500, headers: { ...getCorsHeaders(req), 'Content-Type': 'application/json' },
        });
    }
});

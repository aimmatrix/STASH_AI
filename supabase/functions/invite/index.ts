// recovered from production 2026-10-10, version 39 (edge function "invite"; body below this header is the deployed source, unchanged)
// supabase/functions/invite/index.ts
// Public, unauthenticated GET endpoint that 302-redirects shared-goal invite
// links to the static smart-link landing page.
//
// Why a redirect (not server-rendered HTML):
//   Supabase's edge gateway forces `Content-Type: text/plain` and
//   `Content-Security-Policy: default-src 'none'; sandbox` on every response
//   from `*.supabase.co` — even Storage public URLs. That means HTML returned
//   from this function never renders as a page in the browser; the smart-link
//   redirect/auto-store-fallback can't run.
//
// The smart-link HTML is therefore hosted on GitHub Pages (the `aimmatrix/
// stashai-invite` repo) which serves it with `Content-Type: text/html` and
// no CSP sandbox. This function just resolves the friendlier
// `https://[supabase-url]/functions/v1/invite/CODE` URL — the URL recipients
// see and tap from messages — and forwards them to the static page with the
// code attached.
//
// Routing: `/invite/CODE` or `/invite?code=CODE` are both supported.

const LANDING_PAGE_URL =
    Deno.env.get('STASH_INVITE_LANDING_URL') ??
    'https://aimmatrix.github.io/stashai-invite/';

function extractCode(req: Request): string | null {
    const url = new URL(req.url);

    // Path style: /functions/v1/invite/ABCDEF
    const segments = url.pathname.split('/').filter(Boolean);
    const last = segments[segments.length - 1] ?? '';
    if (last && last !== 'invite' && /^[A-Za-z0-9]{1,16}$/.test(last)) {
        return last.toUpperCase();
    }

    // Query style: /functions/v1/invite?code=ABCDEF (or ?c=ABCDEF)
    const qs = url.searchParams.get('code') ?? url.searchParams.get('c') ?? '';
    if (/^[A-Za-z0-9]{1,16}$/.test(qs)) return qs.toUpperCase();

    return null;
}

Deno.serve((req: Request) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        return new Response('Method Not Allowed', { status: 405 });
    }

    const code = extractCode(req);
    const target = new URL(LANDING_PAGE_URL);
    if (code) target.searchParams.set('c', code);

    return new Response(null, {
        status: 302,
        headers: {
            Location: target.toString(),
            'Cache-Control': 'public, max-age=60',
        },
    });
});

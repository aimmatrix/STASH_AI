// supabase/functions/plaid-redirect/index.ts
//
// Public bounce endpoint. Plaid's dashboard only accepts https redirect URIs —
// NOT custom app schemes like `stashai://`. So Hosted Link sends the browser
// here when the user finishes, and we 302 into the app's custom scheme, which
// expo-web-browser's auth session (or the app/plaid-callback route) intercepts.
//
// Identical in shape and intent to enablebanking-redirect — see that file for
// the fuller rationale.
//
// This endpoint is deliberately UNAUTHENTICATED (Plaid's browser has no JWT)
// and does NOTHING sensitive: it forwards only opaque, non-secret status params
// to the app deep link. No public_token or access_token ever passes through
// here — the app re-presents its link_token to plaid-exchange, which fetches
// the public_token server-side via /link/token/get.
//
// Deploy with:  supabase functions deploy plaid-redirect --no-verify-jwt

const APP_SCHEME_URL = 'stashai://plaid-callback';

// Forward only the params we expect, so nothing arbitrary is reflected into the
// app link. Plaid appends these on Hosted Link completion.
// `error_description` is included alongside `error_message` because the two
// sides of this handoff must agree — lib/banking/plaid.ts reads both.
const FORWARD_PARAMS = [
    'link_session_id',
    'oauth_state_id',
    'error',
    'error_code',
    'error_message',
    'error_description',
];

Deno.serve((req: Request) => {
    const src = new URL(req.url);
    const out = new URLSearchParams();
    for (const key of FORWARD_PARAMS) {
        const v = src.searchParams.get(key);
        if (v !== null) out.set(key, v);
    }
    const qs = out.toString();
    const location = qs ? `${APP_SCHEME_URL}?${qs}` : APP_SCHEME_URL;

    // 302 into the app scheme. Also emit a tiny HTML fallback with a tap link in
    // case the OS doesn't auto-follow a scheme redirect from a plain 302 (some
    // in-app browsers require a user gesture).
    const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`
        + `<title>Returning to Stash…</title>`
        + `<body style="font-family:-apple-system,system-ui,sans-serif;background:#0A0A0A;color:#F9FAFB;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;gap:16px">`
        + `<p>Returning to Stash…</p>`
        + `<a href="${location}" style="color:#10B981;font-weight:600">Tap to continue</a>`
        + `<script>location.replace(${JSON.stringify(location)})</script>`
        + `</body>`;

    return new Response(html, {
        status: 302,
        headers: {
            Location: location,
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
        },
    });
});

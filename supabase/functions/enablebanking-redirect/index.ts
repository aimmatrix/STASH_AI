// supabase/functions/enablebanking-redirect/index.ts
//
// Public bounce endpoint. Enable Banking's Control Panel only accepts http/https
// redirect URLs — NOT custom app schemes like `stashai://` (unlike TrueLayer).
// So the bank redirects the browser here (GET, with ?code&state), and we
// 302-redirect into the app's custom scheme, which expo-web-browser's auth
// session (or the app/enablebanking-callback route) then intercepts.
//
// This endpoint is deliberately UNAUTHENTICATED (the bank's browser has no JWT)
// and does NOTHING sensitive: it only forwards opaque code/state/error params
// from an https URL to the app deep link. The real, authenticated exchange
// (state HMAC verification + POST /sessions) happens in enablebanking-callback.
//
// Deploy with:  supabase functions deploy enablebanking-redirect --no-verify-jwt

const APP_SCHEME_URL = 'stashai://enablebanking-callback';

// Forward only the params we expect, so nothing arbitrary is reflected into the
// app link. `state` is HMAC-signed and re-verified server-side downstream.
const FORWARD_PARAMS = ['code', 'state', 'error', 'error_description'];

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

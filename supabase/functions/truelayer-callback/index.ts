// supabase/functions/truelayer-callback/index.ts
// Handles the OAuth redirect from TrueLayer.
// Exchanges the auth code for tokens, stores them, then triggers a sync.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// Response.redirect() doesn't work for custom URL schemes (stashai://).
// Return an HTML page that uses JavaScript to redirect instead.
function redirectToApp(appUrl: string): Response {
    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<title>Redirecting…</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
</head><body>
<p style="font-family:system-ui;text-align:center;margin-top:40vh">Redirecting to Stash AI…</p>
<script>window.location.href=${JSON.stringify(appUrl)};</script>
</body></html>`;
    return new Response(html, {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'text/html; charset=utf-8' },
    });
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

    try {
        const url = new URL(req.url);
        const code = url.searchParams.get('code');
        const state = url.searchParams.get('state');
        const error = url.searchParams.get('error');

        // User cancelled or TrueLayer returned an error
        if (error || !code || !state) {
            return redirectToApp(`stashai://bank-callback?error=${encodeURIComponent(error ?? 'cancelled')}`);
        }

        // Decode state to get user_id
        let userId: string;
        try {
            const decoded = JSON.parse(atob(state));
            userId = decoded.user_id;
            if (!userId) throw new Error('missing user_id');
        } catch {
            return new Response('Invalid state parameter', { status: 400 });
        }

        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
        const clientId = Deno.env.get('TRUELAYER_CLIENT_ID')!;
        const clientSecret = Deno.env.get('TRUELAYER_CLIENT_SECRET')!;
        const redirectUri = Deno.env.get('TRUELAYER_REDIRECT_URI')!;

        const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

        // Exchange code for tokens
        const tokenRes = await fetch('https://auth.truelayer-sandbox.com/connect/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                grant_type: 'authorization_code',
                client_id: clientId,
                client_secret: clientSecret,
                redirect_uri: redirectUri,
                code,
            }),
        });

        if (!tokenRes.ok) {
            const errText = await tokenRes.text();
            console.error('Token exchange failed:', errText);
            return redirectToApp('stashai://bank-callback?error=token_exchange_failed');
        }

        const tokenData = await tokenRes.json();
        const { access_token, refresh_token, expires_in } = tokenData;

        const expiresAt = new Date(Date.now() + expires_in * 1000).toISOString();

        // Store tokens (upsert so reconnects work)
        const { error: upsertError } = await serviceClient
            .from('truelayer_tokens')
            .upsert({
                user_id: userId,
                access_token,
                refresh_token,
                expires_at: expiresAt,
                updated_at: new Date().toISOString(),
            }, { onConflict: 'user_id' });

        if (upsertError) {
            console.error('Token storage failed:', upsertError.message);
            return redirectToApp('stashai://bank-callback?error=storage_failed');
        }

        // Mark bank as connected on profile
        await serviceClient
            .from('profiles')
            .update({ bank_connected: true, bank_connected_at: new Date().toISOString() })
            .eq('id', userId);

        // Trigger background sync (fire and forget — don't await)
        serviceClient.functions.invoke('truelayer-sync', {
            body: { user_id: userId },
        }).catch((e: any) => console.error('Background sync trigger failed:', e.message));

        // Redirect back to app
        return redirectToApp('stashai://bank-callback?success=true');

    } catch (err: any) {
        console.error('truelayer-callback error:', err.message);
        return redirectToApp('stashai://bank-callback?error=internal_error');
    }
});

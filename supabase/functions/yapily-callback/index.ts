// supabase/functions/yapily-callback/index.ts
// Handles the OAuth redirect from Yapily after the user authenticates with their bank.
// Yapily redirects here with: ?consent=<token>&application-user-id=<supabase_user_id>&user-uuid=<yapily_uuid>&institution=<id>

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// HTTP 302 redirect back to the app — required for ASWebAuthenticationSession
// (iOS expo-web-browser) to detect the custom-scheme URL and close the browser.
// JS-based redirects (window.location.href) are not reliably intercepted.
function redirectToApp(appUrl: string): Response {
    return new Response(null, {
        status: 302,
        headers: { 'Location': appUrl },
    });
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

    try {
        const url = new URL(req.url);

        // Yapily callback params
        const consentToken = url.searchParams.get('consent');
        const applicationUserId = url.searchParams.get('application-user-id');
        const yapilyUserUuid = url.searchParams.get('user-uuid');
        const institutionId = url.searchParams.get('institution');
        const stateParam = url.searchParams.get('state');
        const error = url.searchParams.get('error');

        // Decode state to get app_redirect_uri (supports Expo Go + production)
        let appRedirectUri = 'stashai://bank-callback';
        if (stateParam) {
            try {
                const decoded = JSON.parse(atob(stateParam));
                if (decoded.app_redirect_uri) appRedirectUri = decoded.app_redirect_uri;
            } catch {
                // fall back to default scheme
            }
        }

        if (error || !consentToken || !applicationUserId) {
            console.error('yapily-callback: missing params or error', { error, consentToken, applicationUserId });
            return redirectToApp(`${appRedirectUri}?error=${encodeURIComponent(error ?? 'cancelled')}`);
        }

        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
        const serviceClient = createClient(supabaseUrl, supabaseServiceKey);

        const userId = applicationUserId;

        // Store consent token (upsert so reconnects overwrite)
        const { error: upsertError } = await serviceClient
            .from('yapily_tokens')
            .upsert({
                user_id: userId,
                consent_token: consentToken,
                yapily_user_uuid: yapilyUserUuid ?? null,
                institution_id: institutionId ?? null,
                updated_at: new Date().toISOString(),
            }, { onConflict: 'user_id' });

        if (upsertError) {
            console.error('yapily-callback: token storage failed:', upsertError.message);
            return redirectToApp(`${appRedirectUri}?error=storage_failed`);
        }

        // Mark bank as connected on profile
        await serviceClient
            .from('profiles')
            .update({
                bank_connected: true,
                bank_connected_at: new Date().toISOString(),
            })
            .eq('id', userId);

        // Fire-and-forget background sync
        serviceClient.functions.invoke('yapily-sync', {
            body: { user_id: userId },
        }).catch((e: any) => console.error('yapily-callback: background sync trigger failed:', e.message));

        return redirectToApp(`${appRedirectUri}?success=true`);

    } catch (err: any) {
        console.error('yapily-callback error:', err.message);
        return redirectToApp('stashai://bank-callback?error=internal_error');
    }
});

// supabase/functions/saltedge-callback/index.ts
//
// Public Salt Edge Account Information API webhook endpoint. Deploy with
// --no-verify-jwt (config.toml already sets verify_jwt = false for this
// function) — Salt Edge's own servers call this directly, unauthenticated at
// the gateway level, so the ONLY thing standing between this endpoint and a
// forged request is the Signature check below. Never relax that check.
//
// This is one endpoint handling all six callback types configured on the
// Salt Edge dashboard (Settings → Applications → Callbacks): Success, Fail,
// Destroy, Notify, Provider changes, Consent changes. Salt Edge always POSTs
// the same { data, meta } envelope regardless of which configured URL fired,
// so `data.stage` / `data.api_stage` (not the URL path) is what distinguishes
// them — see webhookOutcome() below.
//
// IMPORTANT — current limitation, by design, not an oversight:
// There is no saltedge-connect-url function yet (it needs a Test-access API
// key, which does not exist until Salt Edge approves the pending Test-access
// request — see BANK_SYNCING_WALLETS_DOSSIER_2026-08-25.md). That function is
// what will eventually pre-create a 'pending' bank_connections row keyed to
// (user_id, provider='salt_edge') BEFORE the widget opens, the same way
// truelayer-auth-url signs a user-bound `state`. Until it exists, an incoming
// callback's connection_id will almost always match nothing in
// bank_connections — this function handles that by logging a warning and
// returning 200 (never 4xx/5xx for an unmatched-but-validly-signed callback;
// Salt Edge does not retry redirects, but per their docs it DOES treat non-2xx
// as a delivery failure and may retry, which would just repeat the same
// no-op). Once the issuer function lands, matching connections will start
// updating for real with zero changes needed here.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
    isSaltEdgeCallbackPayload,
    verifySaltEdgeCallbackSignature,
    type SaltEdgeCallbackData,
} from '../_shared/saltEdgeClient.ts';

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

function getServiceClient(): ReturnType<typeof createClient> {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !supabaseServiceKey) {
        throw new Error('Supabase service env not configured');
    }
    return createClient(supabaseUrl, supabaseServiceKey);
}

type WebhookOutcome = 'success' | 'error' | 'in_progress' | 'destroyed' | 'ignored';

// `stage`/`api_stage` values per https://docs.saltedge.com/v6/#callbacks
// (fetched 2026-08-31): stage is 'fetching' | 'success' | 'error'.
// duplicated_connection_id marks a duplicate-connection callback, which we
// treat as an error state (the original connection stays authoritative).
function webhookOutcome(data: SaltEdgeCallbackData): WebhookOutcome {
    if (data.duplicated_connection_id) return 'error';
    if (data.stage === 'success') return 'success';
    if (data.stage === 'error') return 'error';
    if (data.stage === 'fetching') return 'in_progress';
    return 'ignored';
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok');
    if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);

    const rawBody = await req.text();

    try {
        // The signed string is `${configured_callback_url}|${raw_body}` — the
        // exact URL Salt Edge was told to POST to, not just this request's
        // pathname. req.url is that exact URL for a direct POST (no proxy
        // rewriting the path), which matches what's entered on the dashboard.
        const callbackUrl = req.url;
        const signature = req.headers.get('Signature');
        const validSignature = await verifySaltEdgeCallbackSignature(signature, callbackUrl, rawBody);
        if (!validSignature) {
            console.error('[saltedge-callback] invalid or missing Signature header');
            return jsonResponse({ error: 'Invalid signature' }, 401);
        }

        let parsed: unknown;
        try {
            parsed = JSON.parse(rawBody);
        } catch {
            return jsonResponse({ error: 'Invalid JSON body' }, 400);
        }
        if (!isSaltEdgeCallbackPayload(parsed)) {
            return jsonResponse({ error: 'Missing data field' }, 400);
        }

        const { data } = parsed;
        const connectionId = data.connection_id ?? data.duplicated_connection_id ?? null;
        if (!connectionId) {
            // Some callback types (e.g. a bare provider-changes notice) may not
            // carry a connection_id at all. Log for visibility, ack anyway.
            console.warn('[saltedge-callback] payload with no connection_id:', JSON.stringify(data));
            return jsonResponse({ ok: true, ignored: 'no_connection_id' });
        }

        const outcome = webhookOutcome(data);
        const serviceClient = getServiceClient();

        const { data: existing, error: lookupErr } = await serviceClient
            .from('bank_connections')
            .select('id, status')
            .eq('provider', 'salt_edge')
            .eq('provider_connection_id', connectionId)
            .maybeSingle();

        if (lookupErr) {
            console.error('[saltedge-callback] connection lookup failed:', lookupErr);
            throw new Error(`Failed to look up connection: ${lookupErr.message}`);
        }

        if (!existing) {
            // Expected today — see the file-header note. Not an error: Salt
            // Edge did nothing wrong, we just have no matching row yet.
            console.warn(
                '[saltedge-callback] no bank_connections row for connection_id (expected until saltedge-connect-url exists):',
                connectionId,
            );
            return jsonResponse({ ok: true, ignored: 'unknown_connection_id' });
        }

        const updates: Record<string, unknown> = {
            provider_connection_id: connectionId,
        };

        if (outcome === 'success') {
            updates.status = 'active';
            updates.last_synced_at = new Date().toISOString();
            updates.last_error = null;
            updates.last_error_at = null;
        } else if (outcome === 'error') {
            updates.status = 'error';
            updates.last_error = data.error_class ?? 'unknown_error';
            updates.last_error_at = new Date().toISOString();
        }
        // 'in_progress' and 'ignored' outcomes leave status untouched — the
        // connection is still mid-fetch or this callback carries no state
        // change we act on (e.g. a bare provider/consent-changes notice).

        if (outcome === 'success' || outcome === 'error') {
            const { error: updateErr } = await serviceClient
                .from('bank_connections')
                .update(updates)
                .eq('id', existing.id);
            if (updateErr) {
                console.error('[saltedge-callback] connection update failed:', updateErr);
                throw new Error(`Failed to update connection: ${updateErr.message}`);
            }
        }

        // Account/transaction sync (pulling balances and transactions for this
        // connection) is deliberately NOT done here — it needs the Accounts and
        // Transactions API, which needs the same App-id/Secret API key this
        // whole integration is waiting on. Wire that into a saltedge-sync
        // function (mirroring truelayer-sync) once the key exists.

        return jsonResponse({ ok: true, outcome });
    } catch (err) {
        console.error('[saltedge-callback-failed]', err instanceof Error ? err.message : err);
        return jsonResponse({ error: 'Webhook processing failed' }, 500);
    }
});

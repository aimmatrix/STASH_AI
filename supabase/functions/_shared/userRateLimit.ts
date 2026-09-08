// Per-user burst limiting for endpoints that spend real money on every call.
//
// Entitlement answers "may this user call?", not "how often?". Pro users had an
// effectively unlimited Atlas quota (consume_atlas_message returns int4-max for
// Pro) and unlimited statement scans, so a single £6.99 subscriber could loop
// the server-held provider key — denial-of-wallet, not data theft.
//
// Backed by public.rate_limit_hit (service_role only). That RPC keys on
// (bucket, ip, window_start); we pass the user id in the ip slot, so a bucket
// name must say what it counts.
//
// Fails CLOSED (503) if the limiter itself errors, matching reserveVoiceUsage
// in tts-stream: a limiter we cannot evaluate must not become an open door on
// the one path that spends money.

export interface RateWindow {
    /** Bucket name — include the window, e.g. 'ai:gemini:min'. */
    bucket: string;
    limit: number;
    windowSecs: number;
}

interface MinimalClient {
    rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
}

/**
 * Records a hit in each window and returns a 429/503 Response if the caller
 * should be turned away, or null to proceed.
 */
export async function assertUserRateLimit(
    serviceClient: MinimalClient,
    userId: string,
    windows: RateWindow[],
    corsHeaders: Record<string, string> = {},
): Promise<Response | null> {
    for (const w of windows) {
        let allowed: unknown;
        try {
            const { data, error } = await serviceClient.rpc('rate_limit_hit', {
                p_bucket: w.bucket,
                p_ip: userId,
                p_limit: w.limit,
                p_window_secs: w.windowSecs,
            });
            if (error || typeof data !== 'boolean') {
                console.error('[rateLimit] limiter error — failing closed', { bucket: w.bucket, error });
                return new Response(
                    JSON.stringify({ error: 'Service temporarily unavailable', code: 'rate_limit_unavailable' }),
                    { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
                );
            }
            allowed = data;
        } catch (e) {
            console.error('[rateLimit] limiter threw — failing closed', { bucket: w.bucket, e });
            return new Response(
                JSON.stringify({ error: 'Service temporarily unavailable', code: 'rate_limit_unavailable' }),
                { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
            );
        }

        if (allowed === false) {
            console.warn('[rateLimit] user over limit', { bucket: w.bucket, userId, limit: w.limit });
            return new Response(
                JSON.stringify({
                    error: 'Too many requests — please wait a moment and try again.',
                    code: 'rate_limited',
                }),
                {
                    status: 429,
                    headers: {
                        ...corsHeaders,
                        'Content-Type': 'application/json',
                        'Retry-After': String(Math.min(w.windowSecs, 60)),
                    },
                },
            );
        }
    }
    return null;
}

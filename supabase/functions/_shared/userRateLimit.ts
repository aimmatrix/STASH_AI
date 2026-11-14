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

// ── Daily AI ceiling per account (2026-11-10) ───────────────────────────────
// The minute / hour / 30-day buckets bound how fast and how much in a month;
// nothing bounded one day, so one account could spend most of a month's fair
// use in an afternoon. One bucket per action group, per UTC day
// (rate_limit_hit floors the window to a fixed 86,400 s bucket, so it resets
// at 00:00 UTC rather than rolling).
//
// Defaults sit far above real use. Heaviest single account per UTC day over
// the 90 days to 2026-11-10 (ai_calls, first attempts only): chat 35,
// scans 8, statement model calls 10, everything else 14. Override per group
// with AI_DAILY_CAP_CHAT / AI_DAILY_CAP_VISION / AI_DAILY_CAP_STATEMENT /
// AI_DAILY_CAP_OTHER; 0 turns a group's cap off. analyze-bank-statement
// counts its requests in the 'statement' bucket (one request can make
// several model calls, so the default allows for that).

export type AiActionGroup = 'chat' | 'vision' | 'statement' | 'other';

export const DAILY_AI_CAP_DEFAULTS: Readonly<Record<AiActionGroup, number>> = {
    chat: 200,
    vision: 40,
    statement: 50,
    other: 150,
};

const DAILY_AI_CAP_ENV: Readonly<Record<AiActionGroup, string>> = {
    chat: 'AI_DAILY_CAP_CHAT',
    vision: 'AI_DAILY_CAP_VISION',
    statement: 'AI_DAILY_CAP_STATEMENT',
    other: 'AI_DAILY_CAP_OTHER',
};

const CHAT_ACTIONS = new Set(['atlas_chat', 'chat', 'group_chat', 'tax_chat']);
const VISION_ACTIONS = new Set(['scan_transactions', 'scan_receipt_items']);
/** The analyze-bank-statement function's requests (not a gemini-proxy action). */
export const STATEMENT_ACTION = 'analyze_bank_statement';
/** Actions that never call a model; they are not AI spend. */
const NO_MODEL_ACTIONS = new Set(['fetch_exchange_rate']);

export function aiActionGroup(action: string): AiActionGroup | null {
    if (NO_MODEL_ACTIONS.has(action)) return null;
    if (CHAT_ACTIONS.has(action)) return 'chat';
    if (VISION_ACTIONS.has(action)) return 'vision';
    if (action === STATEMENT_ACTION) return 'statement';
    return 'other';
}

type EnvLookup = (name: string) => string | undefined;

function denoEnvLookup(): EnvLookup {
    const d = (globalThis as { Deno?: { env?: { get(n: string): string | undefined } } }).Deno;
    return (name) => {
        try {
            return d?.env?.get(name);
        } catch {
            return undefined;
        }
    };
}

/** The day window for this action, or null when the action is not capped. */
export function dailyAiCapWindow(action: string, env: EnvLookup = denoEnvLookup()): RateWindow | null {
    const group = aiActionGroup(action);
    if (!group) return null;
    const raw = env(DAILY_AI_CAP_ENV[group])?.trim();
    const parsed = raw ? Number(raw) : NaN;
    const limit = Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : DAILY_AI_CAP_DEFAULTS[group];
    if (limit === 0) return null;
    return { bucket: `ai:day:${group}`, limit, windowSecs: 24 * 3600 };
}

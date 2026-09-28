// Shared auth + Pro-entitlement helpers for Stash edge functions.
//
// Why server-side Pro checks matter:
// Pro gates in the app are just UI. Anyone with the project's anon key (which
// ships in every client binary and is trivially extractable from a release
// .ipa/.apk) could hit these endpoints directly and rack up Gemini bills or
// CSV-processing compute unless we verify the user is actually authenticated
// AND has an active Pro entitlement server-side.
//
// `requireAuthenticatedUser` — returns the user or throws.
// `requireProUser`           — returns the user if their subscriptions row is
//                              active AND tier='pro', otherwise throws.

import { createClient, SupabaseClient, User } from 'https://esm.sh/@supabase/supabase-js@2';

export interface AuthContext {
    user: User;
    userClient: SupabaseClient; // RLS applied as the caller
    serviceClient: SupabaseClient; // Service role — bypasses RLS. Handle with care.
}

export class AuthError extends Error {
    constructor(public status: number, message: string) {
        super(message);
        this.name = 'AuthError';
    }
}

export async function requireAuthenticatedUser(req: Request): Promise<AuthContext> {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
        throw new AuthError(401, 'Missing Authorization header');
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
        throw new AuthError(500, 'Supabase env not configured');
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error } = await userClient.auth.getUser();
    if (error || !user) {
        throw new AuthError(401, `Unauthorized: ${error?.message ?? 'no user'}`);
    }

    const serviceClient = createClient(supabaseUrl, supabaseServiceKey);
    return { user, userClient, serviceClient };
}

/**
 * Gate a dev/benchmark endpoint to an explicit admin allowlist.
 *
 * The solon-bench-* functions run full STT→LLM→TTS pipelines against paid
 * third-party APIs on server-held keys, with no quota or Pro gate. Left open to
 * any authenticated user, they are a denial-of-wallet vector (extract the anon
 * key from the shipped app, make a free account, loop requests). These are
 * comparison tools reached only via a hidden dev deep link, never by real users.
 *
 * Fail-closed: if ADMIN_USER_IDS is unset/empty, NOBODY passes. Set it (comma-
 * separated Supabase user ids) in the environments where you actually run the
 * bench. Returns the AuthContext so callers can reuse the resolved user/clients.
 */
export async function requireBenchAdmin(req: Request): Promise<AuthContext> {
    const ctx = await requireAuthenticatedUser(req);
    const allow = (Deno.env.get('ADMIN_USER_IDS') ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    if (allow.length === 0 || !allow.includes(ctx.user.id)) {
        throw new AuthError(403, 'Forbidden: bench endpoints are admin-only');
    }
    return ctx;
}

// ─── Pro entitlement resolution ───────────────────────────────────────────────
//
// The RevenueCat entitlement identifier — must match ENTITLEMENT_ID in
// lib/subscription.ts. The RC `app_user_id` is the Supabase user id (the client
// configures Purchases with appUserID = the auth user id), so we can look a user
// up directly.
const RC_ENTITLEMENT_ID = 'stash_ai_pro';
// Hard ceiling for the RevenueCat REST lookup so a slow/unreachable RC never
// stalls a Pro-gated request. On timeout we fall back to "not Pro" (the DB
// already said so), which keeps the genuinely-free path unchanged.
const RC_API_TIMEOUT_MS = 4000;

/**
 * Reads whether the locally-persisted profile entitlement is currently valid.
 * This is the FAST path written by the RevenueCat webhook / nightly cron /
 * referral RPC. `subscription_current_period_end` guards against a stale
 * is_pro=true whose EXPIRATION webhook was missed (sandbox subs do this a lot).
 */
function profileEntitlementActive(profile: {
    is_pro?: boolean | null;
    subscription_status?: string | null;
    subscription_current_period_end?: string | null;
} | null | undefined): boolean {
    if (!profile) return false;
    const now = new Date();
    const periodEnd = profile.subscription_current_period_end
        ? new Date(profile.subscription_current_period_end)
        : null;
    const statusOk = !profile.subscription_status
        || profile.subscription_status === 'active'
        || profile.subscription_status === 'trialing'
        || profile.subscription_status === 'past_due'; // grace period — let them keep using it briefly
    return !!profile.is_pro && statusOk && (!periodEnd || periodEnd > now);
}

/**
 * Authoritative on-demand check against the RevenueCat REST API using the
 * server-held SECRET key (sk_…, never shipped to clients — so this cannot be
 * spoofed). RevenueCat is the real source of truth for entitlements; its
 * webhook is only eventually-consistent, so a user who JUST started a trial or
 * subscription — or whose INITIAL_PURCHASE webhook was delayed or dropped — is
 * Pro on-device but not yet reflected in profiles.is_pro. This closes that gap.
 *
 * Returns isPro=false (never throws) when the key is unset or RC is
 * unreachable, so the caller simply falls back to the DB verdict.
 */
let _warnedMissingRcKey = false;
async function revenueCatEntitlementActive(
    userId: string,
): Promise<{ isPro: boolean; expiresAt: string | null; productId: string | null }> {
    const apiKey = Deno.env.get('REVENUECAT_SECRET_API_KEY');
    if (!apiKey) {
        // Surface the misconfig once per instance — without this key the entire
        // RevenueCat fallback is a dead branch and the trial-Pro bug silently
        // reappears, with nothing in the logs to explain why.
        if (!_warnedMissingRcKey) {
            console.warn('[entitlement] REVENUECAT_SECRET_API_KEY is not set — RevenueCat fallback disabled; relying on profiles.is_pro only.');
            _warnedMissingRcKey = true;
        }
        return { isPro: false, expiresAt: null, productId: null };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), RC_API_TIMEOUT_MS);
    try {
        const res = await fetch(
            `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,
            { headers: { Authorization: `Bearer ${apiKey}` }, signal: controller.signal },
        );
        if (!res.ok) return { isPro: false, expiresAt: null, productId: null };
        const body = await res.json();
        const ent = body?.subscriber?.entitlements?.[RC_ENTITLEMENT_ID];
        if (!ent) return { isPro: false, expiresAt: null, productId: null };
        // The /subscribers map includes EXPIRED entitlements too, so we must
        // compare dates ourselves to decide "active" (matching the SDK's
        // entitlements.active that the client uses). Both are ISO 8601 strings.
        //   • expires_date — null for a lifetime entitlement; the trial end during
        //     a free trial (RC reports a trial as an active entitlement).
        //   • grace_period_expires_date — set during an App Store/Play billing
        //     grace period; access continues until then even though expires_date
        //     has passed. Honour it so a grace-period subscriber isn't denied.
        const now = Date.now();
        const expiresAt: string | null = ent.expires_date ?? null;
        const graceAt: string | null = ent.grace_period_expires_date ?? null;
        const expiryActive = !expiresAt || new Date(expiresAt).getTime() > now;
        const graceActive = !!graceAt && new Date(graceAt).getTime() > now;
        const isPro = expiryActive || graceActive;
        // Persist the LATER known end so the backfilled period_end never expires
        // access before RevenueCat actually does (null = lifetime).
        const effectiveEnd = !expiresAt
            ? null
            : (graceAt && new Date(graceAt).getTime() > new Date(expiresAt).getTime() ? graceAt : expiresAt);
        const productId: string | null = typeof ent.product_identifier === 'string' ? ent.product_identifier : null;
        return { isPro, expiresAt: effectiveEnd, productId };
    } catch {
        // Aborted (timeout) or network/JSON error → defer to the DB verdict.
        return { isPro: false, expiresAt: null, productId: null };
    } finally {
        clearTimeout(timer);
    }
}

/**
 * Resolve a user's Pro entitlement, healing the DB when RevenueCat is ahead of
 * our webhook. Returns true and (best-effort) backfills profiles.is_pro so that
 * the next call hits the fast path AND the SQL-level Pro gates (create_sub_goal,
 * goal_chat_fetch, …) — which read profiles.is_pro directly and can't reach
 * RevenueCat — also unlock. The backfill runs as service_role, which the
 * guard_profile_entitlement_columns trigger allows (it only no-ops
 * authenticated/anon writes).
 *
 * Exported so the `sync-entitlement` function — and any Pro-gated function that
 * builds its own service client instead of the shared AuthContext
 * (analyze-bank-statement, process-csv, and friends) — can reuse the
 * exact same resolution + RevenueCat fallback. Takes a SERVICE-ROLE client
 * (writes to the guarded entitlement columns must run as service_role) and the
 * authenticated user's id.
 */
export async function reconcileProEntitlement(
    serviceClient: SupabaseClient,
    userId: string,
): Promise<boolean> {
    const { data: profile } = await serviceClient
        .from('profiles')
        .select('is_pro, subscription_status, subscription_current_period_end')
        .eq('id', userId)
        .maybeSingle();

    // Fast path: trust the webhook/cron-maintained DB entitlement.
    if (profileEntitlementActive(profile)) return true;

    // Slow path: DB says not-Pro — ask RevenueCat directly.
    const rc = await revenueCatEntitlementActive(userId);
    if (!rc.isPro) return false;

    // RevenueCat confirms Pro but our DB is behind. Backfill so the rest of the
    // app (edge gates, SQL gates, the profile UI) agrees. Best-effort: if it
    // fails, the webhook/cron still reconciles eventually and the caller is
    // already allowed through for this request. supabase-js returns { error }
    // rather than throwing on a DB-level failure, so inspect it explicitly.
    try {
        // A Lifetime purchase (no expiry, product id carries 'lifetime') is
        // persisted with its plan marker so the protect triggers and the promo
        // tooling never turn its NULL period_end back into a dated one.
        const lifetime = !rc.expiresAt && !!rc.productId && rc.productId.toLowerCase().includes('lifetime');
        const { error } = await serviceClient
            .from('profiles')
            .update({
                is_pro: true,
                subscription_status: 'active',
                subscription_current_period_end: rc.expiresAt,
                ...(lifetime ? { pro_plan: 'lifetime', subscription_tier: 'pro' } : {}),
            })
            .eq('id', userId);
        if (error) {
            console.warn('[entitlement-backfill] update failed (request still allowed):', error.message);
        }
    } catch (e) {
        console.warn('[entitlement-backfill] threw (request still allowed):', e instanceof Error ? e.message : e);
    }
    return true;
}

/**
 * Throws AuthError(402) if the user is not on an active Pro plan. We use the
 * service client so we are not at the mercy of RLS (some rows are managed by
 * the RevenueCat webhook running under service role).
 *
 * Source of truth: profiles.is_pro (boolean) plus the subscription_status and
 * subscription_current_period_end columns that the webhooks write to — with a
 * RevenueCat REST fallback (see reconcileProEntitlement) so a freshly-started
 * trial or a dropped INITIAL_PURCHASE webhook doesn't lock an entitled user out
 * of every Pro endpoint. The previous implementation queried the `subscriptions`
 * table for tier/status columns that never existed there (that table tracks the
 * user's DETECTED recurring payments like Netflix/Spotify, not their Pro
 * entitlement), which made this gate reject every user — including active Pro
 * subscribers.
 */
export async function requireProUser(req: Request): Promise<AuthContext> {
    const ctx = await requireAuthenticatedUser(req);

    if (!(await reconcileProEntitlement(ctx.serviceClient, ctx.user.id))) {
        throw new AuthError(402, 'Pro subscription required');
    }
    return ctx;
}

// Solon free call — MUST match consume_solon_call (migration
// 20260928155900_solon_free_call_lifetime): one free call per account, at any
// account age (owner decision 2026-09-28; it used to be the first 7 days).
const SOLON_GRANT_WINDOW_MS = 30 * 60 * 1000; // the single in-progress call's turns

/**
 * Allow a Solon VOICE turn (STT/TTS) for a Pro user OR a free user who is within
 * their one-free-call allowance.
 *
 * Free-call consumption: the FIRST voice request from an eligible-but-unclaimed
 * user calls consume_solon_call() (idempotent within the grant) to start the
 * 30-min window. Subsequent turns during an active grant are read-only checks so
 * STT/TTS never double-consume.
 *
 * Only relaxed for requests that explicitly mark themselves as a voice call
 * (body voice_call:true, set by lib/solonCall.ts / playVoiceTtsChunked). Atlas
 * read-aloud and push-to-talk omit the flag and stay Pro-only.
 */
export async function requireSolonVoiceAccess(req: Request): Promise<AuthContext> {
    const ctx = await requireAuthenticatedUser(req);

    // Pro (incl. fresh-trial RevenueCat fallback) → always allowed.
    if (await reconcileProEntitlement(ctx.serviceClient, ctx.user.id)) return ctx;

    const { data: profile } = await ctx.serviceClient
        .from('profiles')
        .select('solon_free_call_used, solon_free_call_used_at')
        .eq('id', ctx.user.id)
        .maybeSingle();

    const now = Date.now();
    // No profiles row → no free call (consume_solon_call says 'no_profile' too).
    if (profile) {
        // Free call not yet claimed → consume on first voice request (starts grant).
        if (!profile.solon_free_call_used) {
            try {
                const { data, error } = await ctx.serviceClient
                    .rpc('consume_solon_call', { p_user_id: ctx.user.id });
                if (error) {
                    throw new AuthError(503, 'Unable to verify free call eligibility');
                }
                const grant = Array.isArray(data) ? data[0] : data;
                if (grant && grant.allowed === false) {
                    throw new AuthError(402, 'Pro subscription required');
                }
            } catch (e) {
                if (e instanceof AuthError) throw e;
                console.warn('[requireSolonVoiceAccess] consume_solon_call failed (fail-closed):',
                    e instanceof Error ? e.message : e);
                throw new AuthError(503, 'Unable to verify free call eligibility');
            }
            return ctx;
        }
        // Claimed → read-only: allow in-progress call turns for the bounded grant.
        const usedAt = profile.solon_free_call_used_at
            ? new Date(profile.solon_free_call_used_at).getTime()
            : null;
        if (usedAt !== null && usedAt > now - SOLON_GRANT_WINDOW_MS) return ctx;
    }

    throw new AuthError(402, 'Pro subscription required');
}

/**
 * UNUSED today (whisper-stt/tts-stream call requireSolonVoiceAccess, since the
 * clients now send voice_call:true). has_active_solon_grant deliberately KEEPS
 * its 7-day window (2026-09-28): without it, this helper would hand every free
 * account that never called unlimited STT/TTS. Revisit both before wiring it in.
 *
 * Like requireProUser, but also lets a free user through while they have an
 * active (or not-yet-claimed-but-eligible) free Solon call grant, per
 * has_active_solon_grant — a READ-ONLY mirror of consume_solon_call's
 * allow/block decision (migration add_has_active_solon_grant).
 *
 * Why this exists alongside requireSolonVoiceAccess: that helper only relaxes
 * the gate when the request body carries voice_call:true, but neither
 * lib/voice/whisper.ts nor lib/voice/tts.ts (the actual whisper-stt/tts-stream
 * callers, shared with push-to-talk dictation and Atlas read-aloud) ever set
 * that flag — so in practice every STT/TTS request hits reconcileProEntitlement
 * and free users are 402'd even mid-free-call. Fixing that properly needs a
 * client change (out of scope here — server/edge-function only). This helper
 * is the server-only stopgap: it does not require the voice_call flag, so it
 * necessarily also relaxes the Pro gate for a free user's non-Solon
 * whisper-stt/tts-stream usage during their 7-day eligibility window (bounded
 * by the daily caps in _shared/voiceUsage.ts) until they actually place one
 * real Solon call. That's a deliberate, bounded trade-off to unblock the
 * broken free-call launch blocker without a client release — replace with
 * requireSolonVoiceAccess exclusively once lib/voice/{whisper,tts}.ts are
 * updated to pass voice_call:true for Solon-call turns specifically.
 *
 * Fails CLOSED on any infra error checking the grant — a DB/RPC outage must not
 * grant free voice access. Only an explicit false (definitely free, no active
 * grant) blocks with 402.
 */
export async function requireProOrActiveSolonCall(req: Request): Promise<AuthContext> {
    let ctx: AuthContext;
    try {
        return await requireProUser(req);
    } catch (e) {
        if (!(e instanceof AuthError) || e.status !== 402) throw e;
        ctx = await requireAuthenticatedUser(req);
    }

    try {
        const { data, error } = await ctx.serviceClient.rpc('has_active_solon_grant', {
            p_user_id: ctx.user.id,
        });
        if (error) {
            throw new AuthError(503, 'Unable to verify subscription');
        }
        if (data === false) {
            throw new AuthError(402, 'Pro subscription required');
        }
    } catch (e) {
        if (e instanceof AuthError) throw e;
        console.error('[auth] has_active_solon_grant check failed (fail-closed)', {
            userId: ctx.user.id,
            message: e instanceof Error ? e.message : String(e),
        });
        throw new AuthError(503, 'Unable to verify subscription');
    }
    return ctx;
}

export function authErrorResponse(err: unknown, corsHeaders: Record<string, string>): Response {
    if (err instanceof AuthError) {
        return new Response(JSON.stringify({ error: err.message }), {
            status: err.status,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
}

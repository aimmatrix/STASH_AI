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
 * Throws AuthError(402) if the user is not on an active Pro plan. We use the
 * service client so we are not at the mercy of RLS (some rows are managed by
 * the RevenueCat / Stripe webhooks running under service role).
 *
 * Source of truth: profiles.is_pro (boolean) plus the subscription_status and
 * subscription_current_period_end columns that the webhooks write to. The
 * previous implementation queried the `subscriptions` table for tier/status
 * columns that never existed there (that table tracks the user's DETECTED
 * recurring payments like Netflix/Spotify, not their Pro entitlement), which
 * made this gate reject every user — including active Pro subscribers.
 */
export async function requireProUser(req: Request): Promise<AuthContext> {
    const ctx = await requireAuthenticatedUser(req);

    const { data: profile } = await ctx.serviceClient
        .from('profiles')
        .select('is_pro, subscription_status, subscription_current_period_end')
        .eq('id', ctx.user.id)
        .maybeSingle();

    const now = new Date();
    const periodEnd = profile?.subscription_current_period_end
        ? new Date(profile.subscription_current_period_end)
        : null;

    const statusOk = !profile?.subscription_status
        || profile.subscription_status === 'active'
        || profile.subscription_status === 'trialing'
        || profile.subscription_status === 'past_due'; // grace period — let them keep using it briefly

    const isPro = !!profile?.is_pro && statusOk && (!periodEnd || periodEnd > now);

    if (!isPro) {
        throw new AuthError(402, 'Pro subscription required');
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

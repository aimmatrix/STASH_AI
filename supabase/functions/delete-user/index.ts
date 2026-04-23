// supabase/functions/delete-user/index.ts
// Permanently deletes the authenticated caller's account.
//
// Flow:
//   1. Verify caller JWT and get user id.
//   2. Call `delete_user_account()` RPC as the user to atomically remove all
//      user-scoped rows across the public schema (goals, contributions,
//      contributors, pots, transactions, push tokens, etc.). The RPC also
//      deletes the auth.users row at the end.
//   3. If the RPC-driven auth.users delete did not complete (e.g. run under a
//      DB role that can't touch auth.users), fall back to the Admin REST API
//      so the auth row is always removed.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGINS = [
    'https://stashai.app',
    'https://www.stashai.app',
    'http://localhost:8081',
    'http://localhost:19006',
];

function getCorsHeaders(req?: Request) {
    const origin = req?.headers.get('Origin') ?? '';
    const allowedOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
    return {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    };
}

function jsonResponse(body: unknown, init: ResponseInit & { req?: Request }) {
    const { req, ...rest } = init as any;
    return new Response(JSON.stringify(body), {
        ...rest,
        headers: {
            ...getCorsHeaders(req),
            'Content-Type': 'application/json',
            ...(rest.headers ?? {}),
        },
    });
}

class FunctionHttpError extends Error {
    status: number;
    code: string;

    constructor(status: number, message: string, code: string) {
        super(message);
        this.name = 'FunctionHttpError';
        this.status = status;
        this.code = code;
    }
}

function errorResponse(
    req: Request,
    err: FunctionHttpError,
) {
    return jsonResponse(
        { error: err.message, code: err.code },
        { status: err.status, req },
    );
}

Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
        return new Response('ok', { headers: getCorsHeaders(req) });
    }

    try {
        const authHeader = req.headers.get('Authorization');
        if (!authHeader) {
            return errorResponse(req, new FunctionHttpError(401, 'Missing Authorization header.', 'MISSING_AUTH_HEADER'));
        }

        const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
        const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
        const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

        if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
            return errorResponse(
                req,
                new FunctionHttpError(
                    500,
                    'Edge function not configured correctly (missing env vars).',
                    'SERVER_CONFIG',
                ),
            );
        }

        const jwt = authHeader.replace('Bearer ', '');
        const serviceClient = createClient(supabaseUrl, supabaseServiceKey, {
            auth: { autoRefreshToken: false, persistSession: false },
        });
        const { data: { user }, error: authError } = await serviceClient.auth.getUser(jwt);
        if (authError || !user) {
            return errorResponse(
                req,
                new FunctionHttpError(
                    401,
                    'Invalid or expired session. Please sign out and sign back in.',
                    'INVALID_SESSION',
                ),
            );
        }

        const userId = user.id;
        const userClient = createClient(supabaseUrl, supabaseAnonKey, {
            global: { headers: { Authorization: authHeader } },
        });

        // 2. Call delete_user_account RPC to atomically purge user data.
        //    This runs as SECURITY DEFINER, so even though the caller has
        //    limited privileges, it can clean up every user-scoped table.
        const { error: rpcError } = await userClient.rpc('delete_user_account');
        if (rpcError) {
            // Log but continue — we still want to try the Admin API delete
            // so the auth row is removed even if the RPC failed (stale
            // migration, missing function, etc).
            console.error('delete_user_account RPC error:', rpcError);
        }

        // 3. Fall back to Admin REST API to ensure the auth.users row is gone.
        //    If the RPC already deleted the auth row (it does this at the end),
        //    this will return 404 which we treat as success.
        const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
            auth: { autoRefreshToken: false, persistSession: false },
        });

        const { error: adminError } = await adminClient.auth.admin.deleteUser(userId);

        // "User not found" means the RPC already removed it — that's fine.
        if (adminError && !/not[\s_-]*found/i.test(adminError.message)) {
            // If the RPC also failed, surface a clear error.
            if (rpcError) {
                return errorResponse(
                    req,
                    new FunctionHttpError(
                        500,
                        'Account deletion failed on the server. Please try again or contact support.',
                        'DELETE_FAILED',
                    ),
                );
            }
            // RPC succeeded (it deleted auth.users) but admin client thinks
            // the user still exists. Treat as success.
            console.warn('Admin deleteUser unexpected error (RPC succeeded):', adminError.message);
        }

        if (rpcError) {
            console.warn('Account deletion relied on Admin API fallback:', rpcError.message);
        }

        return jsonResponse(
            { success: true },
            { status: 200, req },
        );
    } catch (err: any) {
        if (err instanceof FunctionHttpError) {
            return errorResponse(req, err);
        }

        console.error('delete-user unexpected error:', err);
        return errorResponse(
            req,
            new FunctionHttpError(
                500,
                'Unexpected error while deleting account. Please try again.',
                'INTERNAL_ERROR',
            ),
        );
    }
});

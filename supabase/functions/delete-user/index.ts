// supabase/functions/delete-user/index.ts
// Permanently deletes the authenticated caller's account.
//
// Flow:
//   1. Verify caller JWT and get user id.
//   2. Delete the caller's own Storage objects (avatars/<uid>/*) while the JWT
//      (and thus RLS-scoped auth) is still valid. Best-effort: a storage
//      failure never blocks the row/auth deletion below, so retries remain
//      possible even if a prior storage delete partially failed. Then the
//      caller's other uploads (2b) and the exit-survey unlink (2c), same rule.
//   3. Call `delete_user_account()` RPC as the user to atomically remove all
//      user-scoped rows across the public schema (goals, contributions,
//      contributors, pots, transactions, push tokens, etc.). The RPC also
//      deletes the auth.users row at the end.
//   4. If the RPC-driven auth.users delete did not complete (e.g. run under a
//      DB role that can't touch auth.users), fall back to the Admin REST API
//      so the auth row is always removed.
//
// Idempotency: every step here tolerates being re-run after a prior partial
// failure (client 30s timeout, cold start, transient error). Storage removal
// no-ops on already-deleted objects; the RPC's per-table deletes are
// unconditional DELETE ... WHERE user_id = $1 (no-op if rows are already
// gone); and the Admin API delete treats "not found" as success. A retry of
// this function after any prior attempt — full or partial — is always safe.
//
// Other uploads (see ./storageErase.ts): the caller's own files in the
// personal proof buckets (split-bill payment proofs, chore and summer proofs)
// are erased. Goal attachments (`<goalId>/...`) in a SHARED goal are kept,
// because they are the remaining members' chat/journal history; the caller's
// uploads into a goal that is not shared are erased. The list comes from the
// service-role-only RPC account_storage_objects (storage.objects.owner), taken
// before any row is deleted. Exit-survey answers are kept for product
// learning but unlinked from the account (user_id set to null).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendProductEmail } from '../_shared/email.ts';
import { goalIdsToCheck, storagePathsToErase, type OwnedObject } from './storageErase.ts';

const ALLOWED_ORIGINS = [
    'https://stashai.co.uk',
    'https://www.stashai.co.uk',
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

        // Capture the address BEFORE anything is deleted — after the purge the
        // auth row is gone and there is nothing left to send a receipt to.
        const deletedUserEmail = user.email ?? null;
        const { data: profileForEmail } = await serviceClient
            .from('profiles').select('full_name').eq('id', userId).maybeSingle();
        const deletedUserName = profileForEmail?.full_name ?? null;

        const userClient = createClient(supabaseUrl, supabaseAnonKey, {
            global: { headers: { Authorization: authHeader } },
        });

        // 2. Delete the caller's own Storage objects before touching any
        //    database rows or the auth user. Best-effort and non-fatal: a
        //    storage error here must never prevent the account/data deletion
        //    from proceeding (a stray file is a much smaller privacy/harm
        //    issue than a user being stuck unable to delete their account).
        //    Uses the service client because storage access needs to survive
        //    even if the anon/user client's RLS setup changes; the path is
        //    always scoped to this caller's own uid, so no other user's
        //    objects can ever be touched.
        try {
            const storageClient = createClient(supabaseUrl, supabaseServiceKey, {
                auth: { autoRefreshToken: false, persistSession: false },
            });

            const { data: avatarFiles, error: listError } = await storageClient
                .storage
                .from('avatars')
                .list(userId);

            if (listError) {
                // "not found" / empty prefix is fine; log anything else but continue.
                console.warn('delete-user: avatar list error (continuing):', listError.message);
            } else if (avatarFiles && avatarFiles.length > 0) {
                const paths = avatarFiles.map((f) => `${userId}/${f.name}`);
                const { error: removeError } = await storageClient.storage.from('avatars').remove(paths);
                if (removeError) {
                    console.warn('delete-user: avatar remove error (continuing):', removeError.message);
                }
            }
        } catch (storageErr) {
            // Never let a storage hiccup block account deletion.
            console.warn('delete-user: unexpected storage cleanup error (continuing):', storageErr);
        }

        // 2b. The caller's other uploads (proofs; attachments in goals nobody
        //     else shares). Same best-effort rule as the avatars above.
        try {
            const { data: owned, error: ownedError } = await serviceClient
                .rpc('account_storage_objects', { p_user: userId });
            if (ownedError) {
                console.warn('delete-user: owned-object list error (continuing):', ownedError.message);
            } else {
                const objects = (owned ?? []) as OwnedObject[];
                const goalIds = goalIdsToCheck(objects);
                let shared = new Set<string>();
                if (goalIds.length > 0) {
                    const { data: goalRows, error: goalError } = await serviceClient
                        .from('goals').select('id, is_shared').in('id', goalIds);
                    if (goalError) {
                        // Unknown sharing state: keep every goal attachment rather than
                        // risk deleting other members' history.
                        console.warn('delete-user: goal lookup error, keeping goal attachments:', goalError.message);
                        shared = new Set(goalIds);
                    } else {
                        shared = new Set((goalRows ?? []).filter((g) => g.is_shared).map((g) => String(g.id).toLowerCase()));
                    }
                }
                for (const [bucket, paths] of storagePathsToErase(objects, shared)) {
                    const { error: removeError } = await serviceClient.storage.from(bucket).remove(paths);
                    if (removeError) {
                        console.warn(`delete-user: ${bucket} remove error (continuing):`, removeError.message);
                    }
                }
            }
        } catch (ownedErr) {
            console.warn('delete-user: unexpected owned-object cleanup error (continuing):', ownedErr);
        }

        // 2c. Exit-survey answers carry no foreign key, so the row cascade
        //     never reaches them. Keep the answers, drop the link to the account.
        try {
            const { error: surveyError } = await serviceClient
                .from('exit_surveys').update({ user_id: null }).eq('user_id', userId);
            if (surveyError) console.warn('delete-user: exit survey unlink error (continuing):', surveyError.message);
        } catch (surveyErr) {
            console.warn('delete-user: unexpected exit survey unlink error (continuing):', surveyErr);
        }

        // 3. Call delete_user_account RPC to atomically purge user data.
        //    This runs as SECURITY DEFINER, so even though the caller has
        //    limited privileges, it can clean up every user-scoped table.
        const { error: rpcError } = await userClient.rpc('delete_user_account');
        if (rpcError) {
            // Log but continue — we still want to try the Admin API delete
            // so the auth row is removed even if the RPC failed (stale
            // migration, missing function, etc).
            console.error('delete_user_account RPC error:', rpcError);
        }

        // 4. Fall back to Admin REST API to ensure the auth.users row is gone.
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

        // Best-effort receipt. Never let a mail failure turn a successful
        // deletion into an error — the account really is gone either way.
        try {
            await sendProductEmail({
                supabase: serviceClient,
                userId,
                email: deletedUserEmail,
                template: 'account_deleted',
                vars: { name: deletedUserName },
            });
        } catch (mailErr) {
            console.warn('delete-user: deletion receipt failed (account still deleted):', mailErr);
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

// lib/functionsErrorInfo.ts
//
// Extracts the HTTP status + server error code from whatever
// `supabase.functions.invoke()` returned as its error. supabase-js wraps
// non-2xx responses in FunctionsHttpError whose `context` is the raw
// Response, so the useful detail (status, `{ code }` in the JSON body) needs
// duck-typed unwrapping. Kept pure (no supabase import) so call sites and
// tests stay light.

export interface FunctionsErrorInfo {
    status?: number;
    code?: string;
}

export async function getFunctionsErrorInfo(error: unknown): Promise<FunctionsErrorInfo> {
    if (!error || typeof error !== 'object') return {};
    const errorLike = error as { status?: unknown; code?: unknown; context?: unknown };

    let status = typeof errorLike.status === 'number' ? errorLike.status : undefined;
    let code = typeof errorLike.code === 'string' ? errorLike.code : undefined;

    const response = errorLike.context as
        | { status?: unknown; clone?: () => { json: () => Promise<unknown> } }
        | undefined;
    if (typeof status !== 'number' && typeof response?.status === 'number') {
        status = response.status;
    }
    if (!code && typeof response?.clone === 'function') {
        try {
            const body = await response.clone().json();
            if (body && typeof body === 'object' && typeof (body as { code?: unknown }).code === 'string') {
                code = (body as { code: string }).code;
            }
        } catch {
            // Supabase may have already consumed the response body.
        }
    }

    return { status, code };
}

/**
 * True when the server rejected the call because the account lacks an active
 * Pro entitlement — HTTP 402 from requireProUser (_shared/auth.ts) or a
 * `pro_required` code in the body. For free accounts this is an expected
 * state, not a failure: callers should fall back / hide the Pro surface
 * quietly instead of logging an error.
 */
export async function isProRequiredError(error: unknown): Promise<boolean> {
    const { status, code } = await getFunctionsErrorInfo(error);
    return status === 402 || code === 'pro_required';
}

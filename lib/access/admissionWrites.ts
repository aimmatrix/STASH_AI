// lib/access/admissionWrites.ts
//
// The two pieces of the pilot that the offline queue needs, without pulling
// in the app's Supabase client: callers pass their own (flushQueue already
// receives one), which also keeps lib/offlineQueue.ts importable in tests.

type RpcError = { code?: string | null; message?: string | null } | null;
type RpcClient = { rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }> };

function isMissingFunction(error: RpcError): boolean {
    return !!error && (error.code === '42883' || error.code === 'PGRST202');
}

function isNetworkError(error: unknown): boolean {
    const msg = String((error as { message?: unknown })?.message ?? error ?? '');
    return /network request failed|fetch failed|timed? ?out|offline|Failed to fetch/i.test(msg);
}

/** True when a Supabase write/RPC was refused by the pilot (PT402 access_required / HTTP 402). */
export function isAccessRequiredError(error: unknown): boolean {
    if (!error || typeof error !== 'object') return false;
    const e = error as { code?: unknown; message?: unknown };
    if (e.code === 'PT402') return true;
    return typeof e.message === 'string' && e.message.includes('access_required');
}

export type RegisterResult = {
    status: 'ok' | 'exhausted' | 'expired' | 'bad_request' | 'unknown_admission' | 'not_deployed' | 'offline' | 'error';
    admitted: string[];
    refused: string[];
};

/** Bind idempotency keys to an admission BEFORE inserting (replays are free server-side). */
export async function registerAdmittedWrites(client: RpcClient, admissionId: string, externalIds: string[]): Promise<RegisterResult> {
    if (externalIds.length === 0) return { status: 'ok', admitted: [], refused: [] };
    try {
        const res = await client.rpc('register_admitted_writes', { p_admission: admissionId, p_external_ids: externalIds });
        const error = res.error as RpcError;
        if (error) {
            if (isMissingFunction(error)) return { status: 'not_deployed', admitted: [], refused: externalIds };
            return { status: isNetworkError(error) ? 'offline' : 'error', admitted: [], refused: externalIds };
        }
        const body = (res.data ?? {}) as { status?: string; admitted?: string[]; refused?: string[] };
        const known = ['ok', 'exhausted', 'expired', 'bad_request', 'unknown_admission'] as const;
        const status = known.find(k => k === body.status) ?? 'error';
        return { status, admitted: body.admitted ?? [], refused: body.refused ?? [] };
    } catch (e) {
        return { status: isNetworkError(e) ? 'offline' : 'error', admitted: [], refused: externalIds };
    }
}

import { supabase } from './supabase';
import { captureLanguageRequest, assertLanguageRequestCurrent, setLanguageAccount } from './languageService';
import { throwIfRequestCancelled } from './requestCancellation';

type InvokeOptions = Parameters<typeof supabase.functions.invoke>[1];

// Refresh the token if it expires within this many seconds. Gives the edge
// function enough headroom to finish validating without the token flipping
// to "expired" mid-call.
const EXPIRY_BUFFER_SECONDS = 60;
const AUTH_TIMEOUT_MS = 10000;

function withTimeout<T>(
    promise: PromiseLike<T>,
    timeoutMs: number,
    timeoutMessage: string,
): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    return Promise.race([
        Promise.resolve(promise),
        new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error(timeoutMessage)), timeoutMs);
        }),
    ]).finally(() => clearTimeout(timer));
}

export async function ensureFreshSession() {
    let { data: { session }, error } = await withTimeout(
        supabase.auth.getSession(),
        AUTH_TIMEOUT_MS,
        'AUTH_ERROR',
    );

    if (error) {
        throw error;
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const expiresAt = session?.expires_at ?? 0;
    const isExpiredOrExpiring =
        !session?.access_token || expiresAt - nowSec <= EXPIRY_BUFFER_SECONDS;

    // Proactively refresh: an expired JWT is still a non-null string, so a
    // truthiness check alone would let stale tokens through and the edge
    // function would return 401 → user sees "Session expired". Instead, check
    // the actual expiry and refresh before the call.
    if (isExpiredOrExpiring) {
        const refreshResult = await withTimeout(
            supabase.auth.refreshSession(),
            AUTH_TIMEOUT_MS,
            'AUTH_ERROR',
        );
        session = refreshResult.data.session;
        error = refreshResult.error ?? null;
    }

    if (error || !session?.access_token) {
        throw new Error('AUTH_ERROR');
    }

    return session;
}

export async function getFunctionAuthHeaders(): Promise<Record<string, string>> {
    const session = await ensureFreshSession();

    return {
        Authorization: `Bearer ${session.access_token}`,
    };
}

export async function invokeAuthedFunction<T = any>(
    name: string,
    options: InvokeOptions = {},
) {
    throwIfRequestCancelled(options.signal);
    const language = name === 'gemini-proxy' ? await captureLanguageRequest() : null;
    const session = await ensureFreshSession();
    if (language && (session.user?.id ?? null) !== language.accountId) {
        setLanguageAccount(session.user?.id ?? null);
        assertLanguageRequestCurrent(language); // abort before sending another account's context
    }
    const authHeaders = { Authorization: `Bearer ${session.access_token}` };
    if (language) assertLanguageRequestCurrent(language);
    throwIfRequestCancelled(options.signal);

    const requestBody = options.body as { action?: unknown; payload?: Record<string, unknown> } | undefined;
    const body = language && requestBody && typeof requestBody.action === 'string'
        ? { ...requestBody, payload: { ...requestBody.payload, language: language.code } }
        : options.body;
    try {
        const result = await supabase.functions.invoke<T>(name, {
            ...options,
            ...(language ? { body } : {}),
            headers: {
                ...authHeaders,
                ...(options.headers ?? {}),
            },
        });
        if (language) assertLanguageRequestCurrent(language);
        return result;
    } catch (error) {
        if (language) assertLanguageRequestCurrent(language);
        throw error;
    }
}

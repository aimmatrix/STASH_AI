// lib/edgeFunctions.ts
//
// Canonical wrapper around `supabase.functions.invoke()`. Extracts the real
// server error message + code from the JSON body so callers can route on
// `code` (via hooks/useEdgeFunctionError) instead of string-matching the
// generic "Edge Function returned a non-2xx status code" message that the
// supabase-js SDK surfaces by default.
//
// Server-side error contract: edge functions should return JSON like
//   { "error": "<plain message>", "code": "<slug>" }
// with an appropriate HTTP status. See supabase/functions/splitbill-create
// for the canonical shape.

import {
    FunctionsFetchError,
    FunctionsHttpError,
    FunctionsRelayError,
} from '@supabase/supabase-js';
import { supabase } from './supabase';

export class EdgeFunctionError extends Error {
    public readonly status?: number;
    public readonly code?: string;
    public readonly fn: string;
    public readonly body?: unknown;
    constructor(opts: { fn: string; message: string; status?: number; code?: string; body?: unknown }) {
        super(opts.message);
        this.name = 'EdgeFunctionError';
        this.fn = opts.fn;
        this.status = opts.status;
        this.code = opts.code;
        this.body = opts.body;
    }
}

function pickCodeFromBody(body: unknown): string | undefined {
    if (body && typeof body === 'object' && 'code' in body) {
        const c = (body as { code: unknown }).code;
        if (typeof c === 'string' && c) return c;
    }
    return undefined;
}

async function extractHttpErrorDetail(response: Response): Promise<{
    status: number;
    serverMsg: string | null;
    code: string | undefined;
    body: unknown;
}> {
    const status = response.status;
    const fallbackText = response.clone();
    let body: unknown;
    let serverMsg: string | null = null;

    try {
        body = await response.json();
        if (body && typeof body === 'object' && body !== null && 'error' in body) {
            const errField = (body as { error: unknown }).error;
            if (errField != null) {
                serverMsg = typeof errField === 'string' ? errField : JSON.stringify(errField);
            }
        }
    } catch {
        const text = await fallbackText.text();
        body = text;
        try {
            const parsed = JSON.parse(text) as unknown;
            body = parsed;
            if (parsed && typeof parsed === 'object' && parsed !== null && 'error' in parsed) {
                const errField = (parsed as { error: unknown }).error;
                if (errField != null) {
                    serverMsg = typeof errField === 'string' ? errField : JSON.stringify(errField);
                }
            }
        } catch {
            const trimmed = text.trim();
            if (trimmed) serverMsg = trimmed;
        }
    }

    return { status, serverMsg, code: pickCodeFromBody(body), body };
}

/**
 * Invoke an edge function and unwrap the server response. Throws
 * EdgeFunctionError on any failure so callers can use the central
 * `useEdgeFunctionError` hook to route on status/code.
 */
export async function invokeEdgeFunction<T>(fn: string, payload?: unknown): Promise<T> {
    const { data, error } = await supabase.functions.invoke<T>(fn, { body: payload ?? {} });
    if (error) {
        if (error instanceof FunctionsHttpError) {
            const res = error.context as Response;
            const statusFallback = res.status;
            let status = statusFallback;
            let code: string | undefined;
            let errorBody: unknown;
            let msg: string;
            try {
                const detail = await extractHttpErrorDetail(res);
                status = detail.status;
                code = detail.code;
                errorBody = detail.body;
                msg =
                    detail.serverMsg != null && detail.serverMsg !== ''
                        ? `${fn}: ${detail.serverMsg}`
                        : `${fn} failed (${detail.status}): ${error.message}`;
            } catch {
                errorBody = undefined;
                msg = `${fn} failed (${statusFallback}): ${error.message}`;
            }
            if (status === 402 || code === 'pro_required') {
                console.info('[edgeFunctions] invoke error', { fn, status, code, body: errorBody });
            } else {
                console.error('[edgeFunctions] invoke error', { fn, status, code, body: errorBody });
            }
            throw new EdgeFunctionError({ fn, message: msg, status, code, body: errorBody });
        }

        if (error instanceof FunctionsRelayError) {
            const res = error.context as Response | undefined;
            const status = res?.status;
            console.error('[edgeFunctions] invoke error', { fn, status, body: undefined });
            throw new EdgeFunctionError({ fn, message: `Network error reaching ${fn}`, status });
        }

        if (error instanceof FunctionsFetchError) {
            console.error('[edgeFunctions] invoke error', { fn, status: undefined, body: error.context });
            throw new EdgeFunctionError({ fn, message: `Could not reach ${fn} — check internet` });
        }

        console.error('[edgeFunctions] invoke error', { fn, status: undefined, body: undefined });
        throw new EdgeFunctionError({ fn, message: error.message || `${fn} failed` });
    }

    if (!data) throw new EdgeFunctionError({ fn, message: `${fn} returned empty body` });
    return data;
}

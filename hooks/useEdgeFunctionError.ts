// hooks/useEdgeFunctionError.ts
//
// Centralised mapping from edge-function error → user-facing action.
//
// Edge functions return JSON like `{ error: "<msg>", code: "<slug>" }`. The
// improved invoke helper (lib/splitBill.ts) bubbles the message up as the
// thrown Error.message and stashes the code (when present) on the error
// object as `(err as any).code`.
//
// This hook keeps the screens dumb — they just call `handle(err)` and the
// right thing happens (paywall, login redirect, retry toast, fallback alert).

import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { Alert } from 'react-native';

import { useAccess } from '@/context/accessValue';
import { normalizeUserFacingError } from '@/lib/userFacingError';

export interface EdgeFunctionErrorLike {
    message?: string;
    code?: string;
    status?: number;
}

export type EdgeFunctionErrorHandlerOptions = {
    /** Title for the fallback Alert. Defaults to "Something went wrong". */
    title?: string;
    /** Called after a paywall route is triggered, for analytics/cleanup. */
    onPaywallTriggered?: () => void;
    /** Override the default fallback alert (e.g. to show a toast instead). */
    onFallback?: (message: string) => void;
};

/**
 * Pull a useful code + message out of whatever the caller threw. We tolerate
 * loose shapes so screens don't need to type-narrow at every call site.
 */
function extract(err: unknown): { message: string; code?: string; status?: number } {
    if (!err) return { message: 'Unknown error' };
    if (typeof err === 'string') return { message: err };
    if (err instanceof Error) {
        const anyErr = err as any;
        return {
            message: err.message,
            code: typeof anyErr.code === 'string' ? anyErr.code : undefined,
            status: typeof anyErr.status === 'number' ? anyErr.status : undefined,
        };
    }
    if (typeof err === 'object') {
        const o = err as EdgeFunctionErrorLike;
        return {
            message: o.message ?? 'Unknown error',
            code: o.code,
            status: o.status,
        };
    }
    return { message: String(err) };
}

/**
 * Map a server error code (or HTTP status) to a user action.
 *
 * Codes are defined server-side in supabase/functions/_shared/auth.ts and
 * splitbill-create/index.ts (and friends). New features should reuse the
 * same vocabulary so this map keeps working without per-feature glue.
 */
export function useEdgeFunctionError() {
    const router = useRouter();
    const access = useAccess();

    return useCallback((err: unknown, opts: EdgeFunctionErrorHandlerOptions = {}) => {
        const { message, code, status } = extract(err);
        const title = opts.title ?? 'Something went wrong';
        const normalized = normalizeUserFacingError(
            { message, code, status },
            'edge',
        );

        // ── Free Pro (the 14-day pilot) refused new work ─────────────────
        // One shared handler: reconcile a payer, else open the start / subscribe screen.
        if (normalized.kind === 'access_required') {
            access.handleServerRefusal('server_refused');
            return;
        }

        // ── Pro paywall ─────────────────────────────────────────────────
        if (normalized.kind === 'pro_required' || code === 'pro_required' || status === 402) {
            // Confirm with the user that they understand it's a Pro feature
            // before yanking them to the paywall. This avoids paywall
            // pop-ups feeling like dark patterns.
            Alert.alert(
                'Pro feature',
                'This feature requires Stash Pro. Upgrade to continue?',
                [
                    { text: 'Not now', style: 'cancel' },
                    {
                        text: 'Upgrade',
                        style: 'default',
                        onPress: () => {
                            opts.onPaywallTriggered?.();
                            router.push('/upgrade');
                        },
                    },
                ],
            );
            return;
        }

        // ── Auth expired ────────────────────────────────────────────────
        if (normalized.kind === 'auth' || status === 401 || /unauthor/i.test(message)) {
            Alert.alert(
                'Please sign in again',
                normalized.message,
                [{ text: 'OK', onPress: () => router.replace('/(auth)/login' as any) }],
            );
            return;
        }

        // ── Service unavailable (fail-closed infra / 503) ───────────────
        // Never surface quota_check_unavailable, Voice usage check unavailable,
        // Unable to verify…, or raw 503 body text.
        if (normalized.kind === 'service_unavailable' || status === 503) {
            const safe = normalized.message;
            if (opts.onFallback) {
                opts.onFallback(safe);
            } else {
                Alert.alert('Temporarily unavailable', safe);
            }
            return;
        }

        // ── Rate limit ──────────────────────────────────────────────────
        if (normalized.kind === 'rate_limit' || status === 429) {
            if (opts.onFallback) {
                opts.onFallback(normalized.message);
            } else {
                Alert.alert('Please wait', normalized.message);
            }
            return;
        }

        // ── Validation ──────────────────────────────────────────────────
        if (code === 'validation_failed' || status === 400) {
            // Validation messages are written for humans server-side; still
            // avoid leaking machine slugs if one slipped through.
            const safe =
                normalized.kind === 'generic' && message && !/^[a-z0-9_]+$/i.test(message.trim())
                    ? message
                    : normalized.message;
            Alert.alert('Check the details', safe || 'Some fields are missing or invalid.');
            return;
        }

        // ── Network reachability ────────────────────────────────────────
        if (normalized.kind === 'network' || /network|fetch|reach|timeout/i.test(message)) {
            Alert.alert(
                'Connection problem',
                normalized.kind === 'network'
                    ? normalized.message
                    : 'We couldn\'t reach Stash AI servers. Check your internet and try again.',
            );
            return;
        }

        // ── Fallback — never pass raw infra/machine strings through ─────
        const safeFallback =
            normalized.kind === 'generic' &&
            message &&
            message !== 'Unknown error' &&
            !/quota_check_unavailable|rate_limit_unavailable|SERVICE_UNAVAILABLE|unable to verify|voice usage check unavailable/i.test(
                message,
            ) &&
            !/^[A-Z][A-Z0-9_]{2,}$/.test(message.trim())
                ? message
                : normalized.message;

        if (opts.onFallback) {
            opts.onFallback(safeFallback);
        } else {
            Alert.alert(title, safeFallback);
        }
    }, [router, access]);
}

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

    return useCallback((err: unknown, opts: EdgeFunctionErrorHandlerOptions = {}) => {
        const { message, code, status } = extract(err);
        const title = opts.title ?? 'Something went wrong';

        // ── Pro paywall ─────────────────────────────────────────────────
        if (code === 'pro_required' || status === 402) {
            // Confirm with the user that they understand it's a Pro feature
            // before yanking them to the paywall. This avoids paywall
            // pop-ups feeling like dark patterns.
            Alert.alert(
                'Pro feature',
                message || 'This feature requires Stash Pro. Upgrade to continue?',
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
        if (status === 401 || /unauthor/i.test(message)) {
            Alert.alert(
                'Please sign in again',
                'Your session has expired. Sign in to continue.',
                [{ text: 'OK', onPress: () => router.replace('/(auth)/login' as any) }],
            );
            return;
        }

        // ── Validation ──────────────────────────────────────────────────
        if (code === 'validation_failed' || status === 400) {
            Alert.alert('Check the details', message || 'Some fields are missing or invalid.');
            return;
        }

        // ── Network reachability ────────────────────────────────────────
        if (/network|fetch|reach|timeout/i.test(message)) {
            Alert.alert(
                'Connection problem',
                'We couldn\'t reach Stash AI servers. Check your internet and try again.',
            );
            return;
        }

        // ── Fallback ────────────────────────────────────────────────────
        if (opts.onFallback) {
            opts.onFallback(message);
        } else {
            Alert.alert(title, message);
        }
    }, [router]);
}

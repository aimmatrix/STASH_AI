// lib/signOutSession.ts
//
// Ends the Supabase session so the app can sign out even with no connection.
//
// The default (global) sign-out revokes the refresh token on the server first.
// supabase-js only drops the local session after that call comes back, so
// offline it returns an error and the user stays signed in (backlog B10).
// scope:'local' drops the stored session without touching the network. The
// server-side token then just expires on its own, which is the right trade for
// someone who tapped Sign out on a train.

import { supabase } from './supabase';

/** A global sign-out that has not answered by now is treated as offline. */
export const SIGN_OUT_NETWORK_TIMEOUT_MS = 8000;

export type SignOutResult = { error: Error | null };

const asError = (e: unknown): Error => (e instanceof Error ? e : new Error(String(e)));

export async function signOutWithLocalFallback(
    timeoutMs: number = SIGN_OUT_NETWORK_TIMEOUT_MS,
): Promise<SignOutResult> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        const timeout = new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('sign_out_timeout')), timeoutMs);
        });
        const { error } = await Promise.race([supabase.auth.signOut(), timeout]);
        if (!error) return { error: null };
    } catch {
        // Offline or stalled: fall through to the local sign-out.
    } finally {
        if (timer) clearTimeout(timer);
    }
    try {
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        return { error: error ?? null };
    } catch (e) {
        return { error: asError(e) };
    }
}

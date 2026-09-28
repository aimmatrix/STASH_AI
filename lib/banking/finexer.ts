// lib/banking/finexer.ts
//
// Client-side wrapper around the finexer-* Supabase Edge Functions. Sibling of
// ./enableBanking.ts, simpler because Finexer hosts the bank picker itself.
//
// Flow:
//   1. finexer-connect            → { consentId, consentUrl }
//   2. open consentUrl in an expo-web-browser auth session; the user picks a
//      bank and approves on Finexer's page / the bank's app
//   3. Finexer redirects to stashai://finexer-callback?fx_consent=bc_…
//      (or ?error=access_denied…) and the auth session hands us that URL
//   4. finexer-callback { consentId } → server proves the consent is ours and
//      persists the connection + accounts
//
// If the auth session misses the redirect (app backgrounded mid-flow), the
// deep link lands on app/finexer-callback.tsx, which runs step 4 itself.

import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../supabase';
import { BankConnectError, type SyncResult } from './trueLayer';

export interface FinexerConnectResult {
    connectionId: string;
    institutionName: string;
    accountCount: number;
}

async function readEdgeErrorMessage(err: unknown): Promise<string | null> {
    const ctx = (err as { context?: Response } | null)?.context;
    if (!ctx || typeof ctx.clone !== 'function') return null;
    try {
        const body = await ctx.clone().json().catch(() => null);
        if (body && typeof body.error === 'string') return body.error;
        const text = await ctx.clone().text().catch(() => null);
        return text ? text.slice(0, 400) : null;
    } catch {
        return null;
    }
}

async function invoke<T>(fn: string, body?: unknown): Promise<T> {
    const { data, error } = await supabase.functions.invoke<T>(fn, { body: body ?? {} });
    if (error) {
        const status = (error as { status?: number; context?: { status?: number } }).status
            ?? (error as { context?: { status?: number } }).context?.status;
        const serverMsg = await readEdgeErrorMessage(error);
        if (status === 402) throw new BankConnectError(serverMsg || 'Pro required', 'pro_required');
        if (status === 401) throw new BankConnectError(serverMsg || 'Auth failed', 'auth');
        const headline = serverMsg || error.message || `Edge fn ${fn} failed${status ? ` (status ${status})` : ''}`;
        if (__DEV__) console.warn(`[finexer] ${fn} failed: status=${status ?? '?'} msg=${headline}`);
        throw new BankConnectError(headline, 'unknown');
    }
    if (!data) throw new BankConnectError(`Edge fn ${fn} returned empty body`, 'unknown');
    return data;
}

const inFlightCompletions = new Map<string, Promise<FinexerConnectResult>>();

/**
 * Persist an authorised consent. Shared by the auth session and the deep-link
 * route — on Android both can fire for one consent, so concurrent calls for the
 * same consent share one request (the server is idempotent as well).
 */
export function completeFinexerConnection(consentId: string): Promise<FinexerConnectResult> {
    const pending = inFlightCompletions.get(consentId);
    if (pending) return pending;
    const p = invoke<FinexerConnectResult>('finexer-callback', { consentId }).finally(() => {
        inFlightCompletions.delete(consentId);
    });
    inFlightCompletions.set(consentId, p);
    return p;
}

/**
 * Pull the consent id (or the denial) out of a stashai://finexer-callback URL.
 * Exported for the deep-link route and tests.
 */
export function parseFinexerCallback(params: Record<string, unknown>):
    | { ok: true; consentId: string }
    | { ok: false; reason: 'denied' | 'missing'; message: string } {
    const error = typeof params.error === 'string' ? params.error : null;
    if (error) {
        const desc = typeof params.error_description === 'string' ? params.error_description : null;
        return { ok: false, reason: 'denied', message: desc || error };
    }
    const consentId = typeof params.fx_consent === 'string' ? params.fx_consent : null;
    if (!consentId) return { ok: false, reason: 'missing', message: 'The bank did not return a connection.' };
    return { ok: true, consentId };
}

/**
 * Runs the full Finexer connect flow and resolves with the new connection once
 * the callback function has persisted it.
 */
export async function connectFinexer(): Promise<FinexerConnectResult> {
    const { consentId, consentUrl } = await invoke<{ consentId: string; consentUrl: string }>('finexer-connect');

    // Must match the server's FINEXER_RETURN_URL (stashai://finexer-callback),
    // which is also registered in the Finexer dashboard's Return URLs.
    const returnUrl = Linking.createURL('finexer-callback');
    const result = await WebBrowser.openAuthSessionAsync(consentUrl, returnUrl);

    if (result.type === 'cancel' || result.type === 'dismiss') {
        throw new BankConnectError('Bank link cancelled before completion.', 'cancelled');
    }
    if (result.type !== 'success' || !result.url) {
        throw new BankConnectError(`Auth session ended without a callback URL (type=${result.type})`, 'invalid_callback');
    }

    const parsed = parseFinexerCallback(Linking.parse(result.url).queryParams ?? {});
    if (!parsed.ok) {
        throw new BankConnectError(parsed.message, parsed.reason === 'denied' ? 'cancelled' : 'invalid_callback');
    }
    if (parsed.consentId !== consentId) {
        throw new BankConnectError('The bank returned a different connection than the one started. Try again.', 'invalid_callback');
    }
    return completeFinexerConnection(consentId);
}

/** Refresh balances and import new transactions for Finexer connections. */
export function syncFinexer(connectionId?: string): Promise<SyncResult> {
    return invoke<SyncResult>('finexer-sync', connectionId ? { connectionId } : {});
}

/** Revoke the consent at Finexer and stop syncing. Works without Pro. */
export async function disconnectFinexer(connectionId: string): Promise<void> {
    await invoke<{ ok: boolean }>('finexer-disconnect', { connectionId });
}

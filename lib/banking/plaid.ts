// lib/banking/plaid.ts
//
// Client-side wrapper around the plaid-* Supabase Edge Functions and Plaid's
// Hosted Link flow. Sibling of ./trueLayer.ts and ./enableBanking.ts — same
// browser-handoff shape via expo-web-browser — but there's no OAuth code/state
// pair to relay back: plaid-link-token hands us a link token AND a plain
// https hostedLinkUrl to open, and once the hosted flow finishes we call
// plaid-exchange with that SAME link token — the server fetches the
// public_token itself via Plaid's /link/token/get. The public_token never
// touches the client.
//
// No native SDK (react-native-plaid-link-sdk) involved — Hosted Link is a
// plain https URL, so this is pure JS like TrueLayer/Enable Banking, rather
// than a provider whose bank picker arrives as a linked-in native sheet.
//
// Flow:
//   1. plaid-link-token {}           → { linkToken, hostedLinkUrl, expiration, env }
//   2. open hostedLinkUrl in expo-web-browser auth session
//   3. Plaid redirects to PLAID_REDIRECT_URI (stashai://plaid-callback) — no
//      public_token or code in the URL, just a bare terminator
//   4. plaid-exchange { linkToken }  → { ok: true, connectionId, institutionName, accounts }
//                                        | { ok: false, pending: true } if the
//                                          Link session never actually finished
//
// Reuses BankConnectError from ./trueLayer so callers handle every provider's
// failures through one error type (see app/connected-accounts.tsx's catch block).

import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../supabase';
import { BankConnectError } from './trueLayer';

export interface PlaidConnectResult {
    connectionId: string;
    institutionName: string | null;
    accountCount: number;
}

// Stashed across the browser handoff so app/plaid-callback.tsx (the fallback
// route for when openAuthSessionAsync doesn't consume the redirect itself —
// app backgrounded mid-flow, deep link opened from elsewhere) can still
// finish the exchange. Plaid's redirect carries no code/state/token of its
// own to recover it from, unlike TrueLayer/Enable Banking's OAuth callback.
const PENDING_LINK_TOKEN_KEY = 'plaid_pending_link_token';

async function setPendingLinkToken(linkToken: string | null): Promise<void> {
    try {
        if (linkToken) await AsyncStorage.setItem(PENDING_LINK_TOKEN_KEY, linkToken);
        else await AsyncStorage.removeItem(PENDING_LINK_TOKEN_KEY);
    } catch {
        // ignore — worst case the fallback callback route has nothing to exchange
    }
}

/**
 * Read back a link token stashed by connectPlaid() if the hosted flow's
 * redirect landed on app/plaid-callback.tsx instead of being consumed
 * in-place by openAuthSessionAsync.
 */
export async function getPendingPlaidLinkToken(): Promise<string | null> {
    try {
        return await AsyncStorage.getItem(PENDING_LINK_TOKEN_KEY);
    } catch {
        return null;
    }
}

async function readEdgeErrorMessage(err: unknown): Promise<string | null> {
    if (!err || typeof err !== 'object') return null;
    const ctx = (err as any).context;
    if (!ctx) return null;
    try {
        if (typeof ctx.json === 'function') {
            const body = await ctx.clone().json().catch(async () => {
                const t = await ctx.clone().text().catch(() => null);
                return t ? { error: t } : null;
            });
            if (body && typeof body === 'object' && typeof body.error === 'string') return body.error;
            if (typeof body === 'string' && body.length) return body;
        }
        if (typeof ctx.text === 'function') {
            const t = await ctx.text().catch(() => null);
            if (t) return t.slice(0, 400);
        }
    } catch {
        /* swallow — caller falls back to generic message */
    }
    return null;
}

async function invoke<T>(fn: string, body?: unknown): Promise<T> {
    const { data, error } = await supabase.functions.invoke<T>(fn, { body: body ?? {} });
    if (error) {
        const status = (error as any).status ?? (error as any).context?.status;
        const serverMsg = await readEdgeErrorMessage(error);
        if (status === 402) throw new BankConnectError(serverMsg || 'Pro required', 'pro_required');
        if (status === 401) throw new BankConnectError(serverMsg || 'Auth failed', 'auth');
        const headline = serverMsg || error.message || `Edge fn ${fn} failed${status ? ` (status ${status})` : ''}`;
        if (__DEV__) console.warn(`[plaid] ${fn} failed: status=${status ?? '?'} msg=${headline}`);
        throw new BankConnectError(headline, 'unknown');
    }
    if (!data) throw new BankConnectError(`Edge fn ${fn} returned empty body`, 'unknown');
    return data;
}

/**
 * Runs the full Plaid Hosted Link connect flow and resolves with the new
 * connection id once plaid-exchange has persisted everything.
 */
export async function connectPlaid(): Promise<PlaidConnectResult> {
    const { linkToken, hostedLinkUrl } = await invoke<{
        linkToken: string;
        hostedLinkUrl: string;
        expiration: string;
        env: 'sandbox' | 'production';
    }>('plaid-link-token');

    await setPendingLinkToken(linkToken);

    // NOTE: the server's PLAID_REDIRECT_URI is an **https** URL
    // (.../functions/v1/plaid-redirect), NOT this scheme — Plaid's dashboard
    // rejects custom schemes, so plaid-redirect is a bounce endpoint that 302s
    // into stashai://plaid-callback. Only the https URL is allow-listed in the
    // Plaid dashboard; this returnUrl is just what expo-web-browser watches for
    // as the auth-session terminator after that bounce.
    const returnUrl = Linking.createURL('plaid-callback');

    if (__DEV__) console.log('[plaid] opening hosted link', { hostedLinkUrl, returnUrl });

    const result = await WebBrowser.openAuthSessionAsync(hostedLinkUrl, returnUrl);

    if (__DEV__) console.log('[plaid] auth session result', { type: result.type, url: result.type === 'success' ? result.url : undefined });

    if (result.type === 'cancel' || result.type === 'dismiss') {
        await setPendingLinkToken(null);
        throw new BankConnectError('Bank link cancelled before completion.', 'cancelled');
    }
    if (result.type !== 'success' || !result.url) {
        throw new BankConnectError(`Auth session ended without a callback URL (type=${result.type})`, 'invalid_callback');
    }

    // Plaid's own hosted flow never puts a public_token or code in the
    // redirect URL, but OAuth-based institutions can still bounce back an
    // error in the query string — surface that instead of silently treating
    // it as "not finished yet".
    const parsed = Linking.parse(result.url);
    const params = parsed.queryParams ?? {};
    // plaid-redirect forwards `error_message`; OAuth institutions bouncing
    // through can instead use `error_description`. Read both or a real failure
    // silently degrades into the "not finished" path.
    const errCode = typeof params.error === 'string'
        ? params.error
        : (typeof params.error_code === 'string' ? params.error_code : null);
    const errDesc = typeof params.error_message === 'string'
        ? params.error_message
        : (typeof params.error_description === 'string' ? params.error_description : null);
    if (errCode || errDesc) {
        await setPendingLinkToken(null);
        throw new BankConnectError(
            `Plaid returned an error: ${errCode ?? 'unknown'}${errDesc ? ` — ${errDesc}` : ''}`,
            'invalid_callback',
        );
    }

    return exchangePlaidLinkToken(linkToken);
}

/**
 * Calls plaid-exchange with a link token from plaid-link-token. Split out
 * from connectPlaid() so app/plaid-callback.tsx (the fallback deep-link
 * route) can call it directly with a token recovered via
 * getPendingPlaidLinkToken(), without re-running the hosted flow.
 *
 * `{ ok: false, pending: true }` means the Link session hadn't finished when
 * we asked — same user-facing outcome as a cancel, so it maps to the
 * 'cancelled' error code rather than 'unknown'.
 */
export async function exchangePlaidLinkToken(linkToken: string): Promise<PlaidConnectResult> {
    const data = await invoke<{
        ok: boolean;
        pending?: boolean;
        connectionId?: string;
        institutionName?: string | null;
        accounts?: number;
    }>('plaid-exchange', { linkToken });

    await setPendingLinkToken(null);

    if (!data.ok) {
        throw new BankConnectError(
            'Bank link was not finished. If you completed the Plaid flow, try connecting again from Connected Accounts.',
            'cancelled',
        );
    }
    if (!data.connectionId) {
        throw new BankConnectError('plaid-exchange returned no connection id.', 'unknown');
    }

    return {
        connectionId: data.connectionId,
        institutionName: data.institutionName ?? null,
        accountCount: data.accounts ?? 0,
    };
}

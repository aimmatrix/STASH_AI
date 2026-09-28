// lib/banking/enableBanking.ts
//
// Client-side wrapper around the enablebanking-* Supabase Edge Functions.
// Sibling of ./trueLayer.ts — same browser-handoff shape via expo-web-browser,
// adapted to Enable Banking's "pick a bank first" model.
//
// Flow:
//   1. listAspsps(country)                 → user picks a bank
//   2. connectEnableBanking({ name, country })
//        a. enablebanking-auth-url { aspsp } → { authUrl, state }
//        b. open authUrl in expo-web-browser auth session
//        c. bank redirects to ENABLEBANKING_REDIRECT_URL?code=…&state=…
//        d. extract code+state, verify state, call enablebanking-callback
//   3. reuse syncBankConnections / disconnectBankConnection from ./trueLayer
//      once an enablebanking-sync function exists (not built yet).
//
// Reuses BankConnectError from ./trueLayer so callers handle both providers
// with one error type.

import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { supabase } from '../supabase';
import { BankConnectError, syncBankConnections, type SyncResult } from './trueLayer';
import { syncFinexer } from './finexer';

export interface EnableBankingAspsp {
    name: string;
    country: string;
    psu_types?: string[];
    logo?: string;
    maximum_consent_validity?: number;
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
        /* swallow */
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
        if (__DEV__) console.warn(`[enablebanking] ${fn} failed: status=${status ?? '?'} msg=${headline}`);
        throw new BankConnectError(headline, 'unknown');
    }
    if (!data) throw new BankConnectError(`Edge fn ${fn} returned empty body`, 'unknown');
    return data;
}

/** List banks (ASPSPs) available for a country so the user can pick one. */
export async function listAspsps(country: string): Promise<EnableBankingAspsp[]> {
    const { aspsps } = await invoke<{ aspsps: EnableBankingAspsp[] }>(
        'enablebanking-auth-url',
        { mode: 'aspsps', country },
    );
    return aspsps ?? [];
}

/**
 * Runs the full Enable Banking connect flow for a chosen bank and resolves with
 * the new connection id once the callback function has persisted everything.
 */
export async function connectEnableBanking(opts: {
    name: string;
    /** ISO alpha-2 country code (e.g. 'FI'). */
    country: string;
    psuType?: 'personal' | 'business';
}): Promise<{ connectionId: string; institutionName: string; accountCount: number }> {
    const { authUrl, state } = await invoke<{ authUrl: string; state: string }>(
        'enablebanking-auth-url',
        { aspsp: { name: opts.name, country: opts.country }, psuType: opts.psuType },
    );

    // Server's redirect_url is ENABLEBANKING_REDIRECT_URL (stashai://enablebanking-callback);
    // this returnUrl is what expo-web-browser watches to close the auth session.
    const returnUrl = Linking.createURL('enablebanking-callback');

    if (__DEV__) console.log('[enablebanking] opening auth flow', { authUrl, returnUrl });

    const result = await WebBrowser.openAuthSessionAsync(authUrl, returnUrl);

    if (result.type === 'cancel' || result.type === 'dismiss') {
        throw new BankConnectError(
            'Bank link cancelled before completion. If the bank page loaded and you finished, check that the server ENABLEBANKING_REDIRECT_URL is whitelisted in the Enable Banking Control Panel (stashai://enablebanking-callback).',
            'cancelled',
        );
    }
    if (result.type !== 'success' || !result.url) {
        throw new BankConnectError(`Auth session ended without a callback URL (type=${result.type})`, 'invalid_callback');
    }

    const parsed = Linking.parse(result.url);
    const params = parsed.queryParams ?? {};
    const errCode = typeof params.error === 'string' ? params.error : null;
    if (errCode) {
        const errDesc = typeof params.error_description === 'string' ? params.error_description : null;
        throw new BankConnectError(
            `Enable Banking returned an error: ${errCode}${errDesc ? ` — ${errDesc}` : ''}`,
            'invalid_callback',
        );
    }

    const code = params.code;
    const callbackState = params.state;
    if (typeof code !== 'string' || typeof callbackState !== 'string') {
        throw new BankConnectError(`Callback missing code/state. URL: ${result.url.slice(0, 200)}`, 'invalid_callback');
    }
    if (callbackState !== state) {
        throw new BankConnectError('Callback state mismatch — your link request expired or was tampered with. Try again.', 'invalid_callback');
    }

    return invoke<{ connectionId: string; institutionName: string; accountCount: number }>(
        'enablebanking-callback',
        { code, state: callbackState },
    );
}

/** Refresh balances (and last_transaction_at) for Enable Banking connections. */
export async function syncEnableBanking(connectionId?: string): Promise<SyncResult> {
    return invoke<SyncResult>('enablebanking-sync', connectionId ? { connectionId } : {});
}

/**
 * Sync every open-banking provider the user actually has connections with.
 * Each provider has its own sync edge function; checking providers first
 * avoids invoking functions (and burning Pro-gated quota checks) for
 * providers the user never linked. Failures are per-provider and merged —
 * one provider erroring must not block the other.
 */
export function syncAllBankProviders(): Promise<SyncResult> {
    // Single-flight. A provider sync takes 9–12s in practice, and the dashboard
    // fires one on every pull-to-refresh; without this, N rapid pulls stacked N
    // concurrent syncs, each writing rows that woke the realtime listener and
    // triggered yet more dashboard refetches. Overlapping callers now share the
    // one in-flight sync instead.
    if (inFlightProviderSync) return inFlightProviderSync;
    inFlightProviderSync = runSyncAllBankProviders().finally(() => {
        inFlightProviderSync = null;
    });
    return inFlightProviderSync;
}

/** Shared promise while a provider sync is running — see syncAllBankProviders. */
let inFlightProviderSync: Promise<SyncResult> | null = null;

async function runSyncAllBankProviders(): Promise<SyncResult> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return { synced: 0, failed: 0, errors: [], totals: { accounts: 0, transactions: 0 } };

    const { data: conns } = await supabase
        .from('bank_connections')
        .select('provider')
        .eq('user_id', user.id)
        .in('status', ['active', 'error']);
    const providers = new Set((conns ?? []).map(c => c.provider));

    const jobs: Promise<SyncResult>[] = [];
    if (providers.has('truelayer')) jobs.push(syncBankConnections());
    if (providers.has('enable_banking')) jobs.push(syncEnableBanking());
    if (providers.has('finexer')) jobs.push(syncFinexer());

    const settled = await Promise.allSettled(jobs);
    const totals = { accounts: 0, transactions: 0 };
    const merged: SyncResult = { synced: 0, failed: 0, errors: [], totals };
    for (const s of settled) {
        if (s.status === 'fulfilled') {
            merged.synced += s.value.synced;
            merged.failed += s.value.failed;
            merged.errors.push(...s.value.errors);
            totals.accounts += s.value.totals?.accounts ?? 0;
            totals.transactions += s.value.totals?.transactions ?? 0;
        } else {
            merged.failed += 1;
            merged.errors.push({
                connectionId: '',
                message: s.reason instanceof Error ? s.reason.message : String(s.reason),
            });
        }
    }
    return merged;
}

// lib/banking/stripeFC.ts
//
// Client-side wrapper around Stripe Financial Connections. Architecturally
// different from every other provider in this folder: TrueLayer, Enable
// Banking, and Salt Edge all hand the user off to a browser/webview and come
// back via a deep link. Financial Connections has no such redirect — Stripe's
// native SDK (@stripe/stripe-react-native, StripeProvider mounted in
// app/_layout.tsx) renders the whole bank-picker + consent flow as a native
// bottom sheet and resolves a promise directly. No callback screen needed.
//
// Flow:
//   1. Client calls stripe-bank-connect       → { clientSecret }
//   2. Client calls collectFinancialConnectionsAccounts(clientSecret), which
//      shows Stripe's native sheet and resolves with the accounts the user
//      picked (or an error/cancellation)
//   3. Client calls stripe-sync-transactions once per account id, which
//      pulls balances/transactions server-side and writes them straight into
//      the `transactions` table (NOT bank_connections/bank_accounts — this
//      provider predates that schema and was never migrated onto it; see
//      stripe-sync-transactions/index.ts for the exact write shape).
//
// Reuses BankConnectError from ./trueLayer, same as enableBanking.ts, so
// every provider's failures funnel through one error type callers already
// handle (see app/connected-accounts.tsx's catch block).

import { collectFinancialConnectionsAccounts } from '@stripe/stripe-react-native';
import { BankConnectError } from './trueLayer';
import { supabase } from '../supabase';

export interface StripeFcSyncOutcome {
    accountId: string;
    success: boolean;
    count: number;
    message: string;
}

export interface StripeFcConnectResult {
    accountCount: number;
    totalTransactionsImported: number;
    perAccount: StripeFcSyncOutcome[];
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
            if (body && typeof body === 'object' && typeof body.error === 'string') {
                return body.error;
            }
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
        // stripe-bank-connect / stripe-sync-transactions use 403 for their Pro
        // gate (reconcileProEntitlement check), NOT the 402 that
        // truelayer-auth-url/enablebanking-auth-url use — checked directly
        // against both edge functions' source before writing this.
        if (status === 403) {
            throw new BankConnectError(serverMsg || 'Pro required', 'pro_required');
        }
        if (status === 401) {
            throw new BankConnectError(serverMsg || 'Auth failed', 'auth');
        }
        const headline = serverMsg
            || error.message
            || `Edge fn ${fn} failed${status ? ` (status ${status})` : ''}`;
        if (__DEV__) {
            console.warn(`[stripeFC] ${fn} failed: status=${status ?? '?'} msg=${headline}`);
        }
        throw new BankConnectError(headline, 'unknown');
    }
    if (!data) throw new BankConnectError(`Edge fn ${fn} returned empty body`, 'unknown');
    return data;
}

/**
 * Runs the full Stripe Financial Connections flow: creates a session, shows
 * Stripe's native picker, then syncs transactions for every account the user
 * selected. Resolves once all per-account syncs have been attempted — a
 * failure on one account doesn't stop the others (see `perAccount` for which
 * succeeded).
 *
 * Requires isStripeFcEnabled() to be true AND the app to have been rebuilt
 * with @stripe/stripe-react-native's native module linked in — calling this
 * against a build that predates that rebuild will throw a native-module-not-
 * found error from the SDK itself, not from this function.
 */
export async function connectStripeFC(): Promise<StripeFcConnectResult> {
    const { clientSecret } = await invoke<{ clientSecret: string }>('stripe-bank-connect');

    if (__DEV__) {
        console.log('[stripeFC] opening Financial Connections sheet');
    }

    const result = await collectFinancialConnectionsAccounts(clientSecret);

    if (result.error) {
        if (__DEV__) {
            console.log('[stripeFC] sheet result', { code: result.error.code, message: result.error.message });
        }
        if (result.error.code === 'Canceled') {
            throw new BankConnectError('Bank link cancelled before completion.', 'cancelled');
        }
        throw new BankConnectError(
            result.error.message || 'Financial Connections failed.',
            'invalid_callback',
        );
    }

    const accounts = result.session.accounts;
    if (accounts.length === 0) {
        throw new BankConnectError('No bank account was selected.', 'cancelled');
    }

    const perAccount: StripeFcSyncOutcome[] = [];
    for (const account of accounts) {
        try {
            const syncResult = await invoke<{ success: boolean; count: number; message: string }>(
                'stripe-sync-transactions',
                { accountId: account.id },
            );
            perAccount.push({
                accountId: account.id,
                success: syncResult.success,
                count: syncResult.count,
                message: syncResult.message,
            });
        } catch (err) {
            const message = err instanceof BankConnectError ? err.message : String(err);
            console.error('[stripeFC] sync failed for account', account.id, message);
            perAccount.push({ accountId: account.id, success: false, count: 0, message });
        }
    }

    return {
        accountCount: accounts.length,
        totalTransactionsImported: perAccount.reduce((sum, a) => sum + (a.success ? a.count : 0), 0),
        perAccount,
    };
}

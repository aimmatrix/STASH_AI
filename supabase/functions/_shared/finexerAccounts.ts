// BEST-KNOWN SOURCE, NOT VERIFIED against production (2026-10-10): shared module of the Finexer v5 functions; see supabase/functions/finexer-connect/index.ts header.
// supabase/functions/_shared/finexerAccounts.ts
//
// Attaches a consent's Finexer bank accounts to a bank_connections row. Shared
// by finexer-callback (first link) and finexer-sync (re-discovery on every run,
// so accounts Finexer had not listed yet at callback time still appear).
//
// Re-linking the same bank: Finexer keeps ONE bank_account object (same ba_ id)
// per physical account and moves it to the newest consent. We mirror that by
// MOVING the user's existing bank_accounts row to the new connection instead
// of inserting a second row — transactions reference bank_accounts.id, so the
// account's history stays on the account screen across re-consents. A Finexer
// connection left with no accounts is marked revoked (Finexer auto-cancels
// that dormant consent on its side too).

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import type { FinexerBankAccount } from './finexerClient.ts';
import { describeFinexerAccount, fxCurrency, mapFinexerAccountType } from './finexerMapping.ts';

export async function attachConsentAccounts(
    serviceClient: SupabaseClient,
    userId: string,
    connectionId: string,
    accounts: FinexerBankAccount[],
): Promise<{ attached: number; newAccountIds: string[] }> {
    if (accounts.length === 0) return { attached: 0, newAccountIds: [] };

    // Only ever touch rows under this user's own Finexer connections.
    const { data: conns, error: connErr } = await serviceClient
        .from('bank_connections')
        .select('id')
        .eq('user_id', userId)
        .eq('provider', 'finexer');
    if (connErr) throw new Error(`finexer connections lookup failed: ${connErr.message}`);
    const finexerConnIds = ((conns ?? []) as Array<{ id: string }>).map((c) => c.id);

    const { data: existingRows, error: exErr } = await serviceClient
        .from('bank_accounts')
        .select('id, connection_id, external_account_id')
        .eq('user_id', userId)
        .in('connection_id', finexerConnIds)
        .in('external_account_id', accounts.map((a) => a.id));
    if (exErr) throw new Error(`bank_accounts lookup failed: ${exErr.message}`);
    const byBaId = new Map<string, { id: string; connection_id: string }>();
    for (const r of (existingRows ?? []) as Array<{ id: string; connection_id: string; external_account_id: string }>) {
        // Prefer a row already on this connection; otherwise any older one.
        const prev = byBaId.get(r.external_account_id);
        if (!prev || r.connection_id === connectionId) byBaId.set(r.external_account_id, r);
    }

    const movedFrom = new Set<string>();
    const newAccountIds: string[] = [];
    let attached = 0;
    for (const a of accounts) {
        const { accountName, last4, sortCodeLast2 } = describeFinexerAccount(a);
        const fields = {
            account_name: accountName,
            account_type: mapFinexerAccountType(a.class),
            currency: fxCurrency(a.currency),
            account_number_last4: last4,
            sort_code_last2: sortCodeLast2,
            is_hidden: false,
        };
        const existing = byBaId.get(a.id);
        if (existing) {
            if (existing.connection_id !== connectionId) movedFrom.add(existing.connection_id);
            const { error } = await serviceClient
                .from('bank_accounts')
                .update({ ...fields, connection_id: connectionId })
                .eq('id', existing.id)
                .eq('user_id', userId);
            if (error) {
                console.error('[finexerAccounts] move failed for', a.id, error.message);
                continue;
            }
        } else {
            const { data: inserted, error } = await serviceClient
                .from('bank_accounts')
                .upsert(
                    { ...fields, connection_id: connectionId, user_id: userId, external_account_id: a.id },
                    { onConflict: 'connection_id,external_account_id' },
                )
                .select('id')
                .single();
            if (error || !inserted) {
                console.error('[finexerAccounts] insert failed for', a.id, error?.message);
                continue;
            }
            newAccountIds.push(inserted.id as string);
        }
        attached += 1;
    }

    // Retire older connections the moves left empty.
    for (const oldId of movedFrom) {
        const { count } = await serviceClient
            .from('bank_accounts')
            .select('id', { count: 'exact', head: true })
            .eq('connection_id', oldId)
            .eq('is_hidden', false);
        if ((count ?? 0) === 0) {
            await serviceClient
                .from('bank_connections')
                .update({
                    status: 'revoked',
                    last_error: 'superseded_by_new_consent',
                    last_error_at: new Date().toISOString(),
                })
                .eq('id', oldId)
                .eq('user_id', userId)
                .eq('provider', 'finexer');
        }
    }

    return { attached, newAccountIds };
}

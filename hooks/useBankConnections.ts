// hooks/useBankConnections.ts
//
// Subscribes to the caller's bank_connections + bank_accounts via Supabase
// realtime so the Connected Accounts screen updates live as the sync
// progresses.

import { useCallback, useEffect, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { DASHBOARD_INVALIDATE_EVENT } from '../lib/offlineEvents';
import { useInstanceTopic } from '../lib/realtimeTopic';
import { supabase } from '../lib/supabase';
import {
    BankAccount,
    BankConnection,
} from '../lib/banking/trueLayer';

interface State {
    connections: BankConnection[];
    accounts: BankAccount[];
    loading: boolean;
    refreshing: boolean;
    error: string | null;
    /** The accounts query failed: `accounts` is empty because it is unknown, not because there are none. */
    accountsFailed: boolean;
}

export function useBankConnections() {
    const [state, setState] = useState<State>({
        connections: [],
        accounts: [],
        loading: true,
        refreshing: false,
        error: null,
        accountsFailed: false,
    });

    const fetchAll = useCallback(async (isRefresh = false) => {
        setState(s => ({
            ...s,
            loading: !isRefresh && s.connections.length === 0,
            refreshing: isRefresh,
            error: null,
        }));

        // getSession, not getUser: getUser is a network call that answers "no
        // user" on any fetch failure, which reset the screen to empty with no
        // error while offline. The queries below fail properly instead.
        const { data: { session } } = await supabase.auth.getSession();
        const user = session?.user;
        if (!user) {
            setState({ connections: [], accounts: [], loading: false, refreshing: false, error: null, accountsFailed: false });
            return;
        }

        const [connRes, accRes] = await Promise.all([
            supabase
                .from('bank_connections')
                .select('id, user_id, provider, institution_id, institution_name, institution_logo_url, status, last_error, last_error_at, last_synced_at, consent_expires_at, sync_in_progress, created_at, updated_at')
                .eq('user_id', user.id)
                .neq('status', 'revoked')
                .order('created_at', { ascending: false }),
            supabase
                .from('bank_accounts')
                .select('id, connection_id, user_id, external_account_id, account_name, account_type, currency, balance_minor, available_balance_minor, overdraft_minor, account_number_last4, sort_code_last2, last_balance_at, last_transaction_at, is_hidden, is_manual, credit_limit_minor, available_credit_minor, last_statement_balance_minor, last_statement_date, minimum_payment_minor, payment_due_date, apr, card_network, card_name')
                .eq('user_id', user.id),
        ]);

        if (connRes.error) {
            console.error('[useBankConnections] fetch connections failed:', connRes.error);
            setState(s => ({ ...s, loading: false, refreshing: false, error: connRes.error!.message }));
            return;
        }
        if (accRes.error) {
            console.error('[useBankConnections] fetch accounts failed:', accRes.error);
        }

        setState({
            connections: (connRes.data ?? []) as BankConnection[],
            accounts: (accRes.data ?? []) as BankAccount[],
            loading: false,
            refreshing: false,
            error: null,
            accountsFailed: !!accRes.error,
        });
    }, []);

    useEffect(() => {
        fetchAll();
    }, [fetchAll]);

    // Realtime: sync progress / balance updates. Per-instance topic: the
    // dashboard card and the connected-accounts screen are mounted together.
    const realtimeTopic = useInstanceTopic('bank_conn');
    useEffect(() => {
        let cancelled = false;
        let channel: ReturnType<typeof supabase.channel> | null = null;

        (async () => {
            // getSession reads the stored session; getUser is always a network
            // call and resolves to no user on any network error.
            const { data: { session } } = await supabase.auth.getSession();
            const user = session?.user;
            if (!user || cancelled) return;

            channel = supabase
                .channel(realtimeTopic)
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'bank_connections', filter: `user_id=eq.${user.id}` },
                    () => fetchAll(true),
                )
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: 'bank_accounts', filter: `user_id=eq.${user.id}` },
                    () => fetchAll(true),
                )
                .subscribe();
        })();

        return () => {
            cancelled = true;
            if (channel) supabase.removeChannel(channel);
        };
    }, [fetchAll, realtimeTopic]);

    // A DELETE never reaches the user_id-filtered channel above: without a full
    // replica identity the old row carries only its id. Screens that delete an
    // account say so through the dashboard invalidate event instead.
    useEffect(() => {
        const sub = DeviceEventEmitter.addListener(DASHBOARD_INVALIDATE_EVENT, () => { void fetchAll(true); });
        return () => sub.remove();
    }, [fetchAll]);

    return {
        ...state,
        refresh: () => fetchAll(true),
    };
}

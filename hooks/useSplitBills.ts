// hooks/useSplitBills.ts
//
// Lists split bills the user is creator of OR participant in. Supabase
// realtime keeps it fresh as participants accept/decline/pay.

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { SplitBill, SplitBillParticipant } from '../lib/splitBill';

interface State {
    bills: SplitBill[];
    participantsByBill: Record<string, SplitBillParticipant[]>;
    loading: boolean;
    refreshing: boolean;
    error: string | null;
}

export function useSplitBills() {
    const [state, setState] = useState<State>({
        bills: [],
        participantsByBill: {},
        loading: true,
        refreshing: false,
        error: null,
    });

    const fetchAll = useCallback(async (isRefresh = false) => {
        setState((s) => ({
            ...s,
            loading: !isRefresh && s.bills.length === 0,
            refreshing: isRefresh,
            error: null,
        }));

        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
            setState({ bills: [], participantsByBill: {}, loading: false, refreshing: false, error: null });
            return;
        }

        // Bills: creator OR participant. RLS handles the OR via two policies,
        // so a single SELECT * pulls both.
        const { data: bills, error: billsErr } = await supabase
            .from('split_bills')
            .select('id, creator_id, title, total_amount, currency, status, invite_code, payee_bank_account_id, created_at, completed_at')
            .order('created_at', { ascending: false });

        if (billsErr) {
            setState((s) => ({ ...s, loading: false, refreshing: false, error: billsErr.message }));
            return;
        }

        const billIds = (bills ?? []).map((b) => b.id);
        let participants: SplitBillParticipant[] = [];

        if (billIds.length > 0) {
            const { data: pData, error: pErr } = await supabase
                .from('split_bill_participants')
                .select('id, split_bill_id, user_id, contact_name, amount_owed, amount_paid, status, payment_method, payment_reference, paid_at, created_at')
                .in('split_bill_id', billIds);
            if (pErr) {
                console.error('[useSplitBills] participants fetch failed:', pErr);
            } else {
                participants = (pData ?? []) as SplitBillParticipant[];
            }
        }

        const grouped: Record<string, SplitBillParticipant[]> = {};
        for (const p of participants) {
            (grouped[p.split_bill_id] ??= []).push(p);
        }

        setState({
            bills: (bills ?? []) as SplitBill[],
            participantsByBill: grouped,
            loading: false,
            refreshing: false,
            error: null,
        });
    }, []);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    // Realtime: refresh on any change to bills/participants
    useEffect(() => {
        let cancelled = false;
        let channel: ReturnType<typeof supabase.channel> | null = null;

        (async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user || cancelled) return;

            channel = supabase
                .channel(`split_bills_${user.id}`)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'split_bills' }, () => fetchAll(true))
                .on('postgres_changes', { event: '*', schema: 'public', table: 'split_bill_participants' }, () => fetchAll(true))
                .subscribe();
        })();

        return () => {
            cancelled = true;
            if (channel) supabase.removeChannel(channel);
        };
    }, [fetchAll]);

    return { ...state, refresh: () => fetchAll(true) };
}

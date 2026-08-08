// hooks/useSplitBills.ts
//
// Lists split bills the user is creator of OR participant in. Supabase
// realtime keeps it fresh as participants accept/decline/pay.

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { SplitBill, SplitBillParticipant } from '../lib/splitBill';
import type { SplitClaim, SplitLineItem } from '../lib/splitMath';

/**
 * `split_bills.claim_mode` is added by the self-claim migration but isn't yet
 * on the shared `SplitBill` type (owned by lib/splitBill.ts). We surface it via
 * this augmented row so the detail screen can branch on it without reaching
 * into the lib type. Defaults to 'creator' for legacy rows.
 */
export type SplitBillWithMode = SplitBill & { claim_mode: 'creator' | 'self' };

interface State {
    bills: SplitBillWithMode[];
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
            .select('id, creator_id, title, total_amount, currency, status, direction, payee_contact_name, invite_code, payee_bank_account_id, created_at, completed_at, claim_mode, finalized_at')
            .order('created_at', { ascending: false });

        if (billsErr) {
            setState((s) => ({ ...s, loading: false, refreshing: false, error: billsErr.message }));
            return;
        }

        const billIds = (bills ?? []).map((b) => b.id);
        let participants: SplitBillParticipant[] = [];

        if (billIds.length > 0) {
            const LEGACY_PARTICIPANT_COLS = 'id, split_bill_id, user_id, contact_name, amount_owed, amount_paid, status, payment_method, payment_reference, paid_at, is_self, created_at, currency_code, amount_owed_local, amount_paid_local, fx_rate_locked, settle_rail, proof_url, proof_status';
            // pending_amount(_local) arrive with the split-partial-payments
            // migration. If this client ever runs against a DB that predates
            // it (42703 undefined column), fall back to the legacy column
            // list rather than losing the whole participants fetch.
            let { data: pData, error: pErr } = await supabase
                .from('split_bill_participants')
                .select(`${LEGACY_PARTICIPANT_COLS}, pending_amount, pending_amount_local`)
                .in('split_bill_id', billIds);
            if (pErr && (pErr.code === '42703' || /pending_amount/.test(pErr.message ?? ''))) {
                const fallback = await supabase
                    .from('split_bill_participants')
                    .select(LEGACY_PARTICIPANT_COLS)
                    .in('split_bill_id', billIds);
                // Legacy rows simply lack the two pending fields; the type on
                // SplitBillParticipant marks them optional for exactly this case.
                pData = (fallback.data ?? null) as typeof pData;
                pErr = fallback.error;
            }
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
            // claim_mode may be absent on rows created before the self-claim
            // migration; default to 'creator' so legacy bills behave unchanged.
            bills: (bills ?? []).map((b) => ({
                ...(b as SplitBill),
                claim_mode: ((b as { claim_mode?: string }).claim_mode ?? 'creator') as 'creator' | 'self',
                finalized_at: (b as { finalized_at?: string | null }).finalized_at ?? null,
            })),
            participantsByBill: grouped,
            loading: false,
            refreshing: false,
            error: null,
        });
    }, []);

    useEffect(() => { fetchAll(); }, [fetchAll]);

    // Realtime: refresh on any change to bills/participants. Debounced so a
    // bill create (1 split_bills INSERT + N split_bill_participants INSERTs in
    // the same transaction) collapses into one refetch.
    const refetchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const scheduleRefetch = useCallback(() => {
        if (refetchTimerRef.current) clearTimeout(refetchTimerRef.current);
        refetchTimerRef.current = setTimeout(() => {
            refetchTimerRef.current = null;
            fetchAll(true);
        }, 400);
    }, [fetchAll]);

    useEffect(() => {
        let cancelled = false;
        let channel: ReturnType<typeof supabase.channel> | null = null;

        (async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user || cancelled) return;

            channel = supabase
                .channel(`split_bills_${user.id}`)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'split_bills' }, scheduleRefetch)
                .on('postgres_changes', { event: '*', schema: 'public', table: 'split_bill_participants' }, scheduleRefetch)
                .subscribe();
        })();

        return () => {
            cancelled = true;
            if (refetchTimerRef.current) {
                clearTimeout(refetchTimerRef.current);
                refetchTimerRef.current = null;
            }
            if (channel) supabase.removeChannel(channel);
        };
    }, [scheduleRefetch]);

    const refresh = useCallback(() => fetchAll(true), [fetchAll]);
    return { ...state, refresh };
}

// ─────────────────────────────────────────────────────────────────────────────
// Self-claim: live line items + claims for ONE bill
// ─────────────────────────────────────────────────────────────────────────────

interface ClaimsState {
    items: SplitLineItem[];
    claims: SplitClaim[];
    loading: boolean;
    error: string | null;
}

/**
 * Loads the receipt line items + every participant's claims for a single
 * self-claim bill, and keeps them fresh via realtime so the detail screen's
 * per-person shares update the moment a friend taps an item.
 *
 * `split_item_claims` rows carry `line_item_id`/`participant_id` (not
 * `split_bill_id`), so realtime can't be server-filtered to this bill — we
 * subscribe unfiltered (RLS scopes visible rows to this user's bills) and
 * refetch on any change, debounced. `split_line_items` IS filterable by
 * `split_bill_id`.
 *
 * Pass `enabled=false` (e.g. for creator-assign bills) to skip all work.
 */
export function useSplitBillClaims(billId: string | undefined, enabled: boolean) {
    const [state, setState] = useState<ClaimsState>({
        items: [],
        claims: [],
        loading: enabled,
        error: null,
    });

    const fetchClaims = useCallback(async () => {
        if (!billId || !enabled) {
            setState({ items: [], claims: [], loading: false, error: null });
            return;
        }

        // Line items for this bill (RLS: creator + participants can SELECT).
        const { data: itemRows, error: itemsErr } = await supabase
            .from('split_line_items')
            .select('id, name, quantity, unit_price, line_total, kind')
            .eq('split_bill_id', billId);

        if (itemsErr) {
            setState((s) => ({ ...s, loading: false, error: itemsErr.message }));
            return;
        }

        const items: SplitLineItem[] = (itemRows ?? []).map((r: any) => ({
            id: r.id,
            name: r.name,
            quantity: Number(r.quantity),
            unitPrice: Number(r.unit_price),
            lineTotal: Number(r.line_total),
            kind: r.kind,
        }));

        // Claims for those line items. Scoped by line_item_id IN (...) so we
        // only pull this bill's claims (RLS already gates visibility too).
        let claims: SplitClaim[] = [];
        const itemIds = items.map((i) => i.id);
        if (itemIds.length > 0) {
            const { data: claimRows, error: claimsErr } = await supabase
                .from('split_item_claims')
                .select('line_item_id, participant_id, claimed_qty')
                .in('line_item_id', itemIds);
            if (claimsErr) {
                setState((s) => ({ ...s, loading: false, error: claimsErr.message }));
                return;
            }
            claims = (claimRows ?? []).map((r: any) => ({
                lineItemId: r.line_item_id,
                participantId: r.participant_id,
                claimedQty: Number(r.claimed_qty),
            }));
        }

        setState({ items, claims, loading: false, error: null });
    }, [billId, enabled]);

    useEffect(() => { fetchClaims(); }, [fetchClaims]);

    // Debounced realtime refetch (a single claim submit can delete+insert
    // several claim rows in one transaction → collapse into one refetch).
    const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const scheduleRefetch = useCallback(() => {
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
            timerRef.current = null;
            fetchClaims();
        }, 350);
    }, [fetchClaims]);

    useEffect(() => {
        if (!billId || !enabled) return;
        const channel = supabase
            .channel(`split_claims_${billId}`)
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'split_line_items', filter: `split_bill_id=eq.${billId}` },
                scheduleRefetch,
            )
            // Claims have no split_bill_id column → can't server-filter to this
            // bill. RLS limits the rows we receive; the refetch re-scopes by
            // line_item_id, so cross-bill noise just triggers a cheap no-op.
            .on(
                'postgres_changes',
                { event: '*', schema: 'public', table: 'split_item_claims' },
                scheduleRefetch,
            )
            .subscribe();

        return () => {
            if (timerRef.current) {
                clearTimeout(timerRef.current);
                timerRef.current = null;
            }
            supabase.removeChannel(channel);
        };
    }, [billId, enabled, scheduleRefetch]);

    return { ...state, refresh: fetchClaims };
}

// useObligations — CRUD + monthly-contribution math for recurring bills.
//
// Pairs with the obligations engine in supabase/migrations/create_obligations_engine.sql:
//   • Each obligation is a recurring bill (weekly → yearly).
//   • An AFTER-INSERT trigger auto-creates a Sinking Fund pot for any obligation
//     with a long cycle (quarterly / semi_annual / yearly) — the row's
//     `associated_pot_id` is filled in by the trigger, no client work needed.
//   • The `calculate_monthly_obligation_need(user_id)` RPC returns the
//     per-row monthly contribution + total — used by the dashboard tile + the
//     list screen to show "you need £X this month" without recomputing in JS.

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export type ObligationFrequency = 'weekly' | 'monthly' | 'quarterly' | 'semi_annual' | 'yearly';

export interface Obligation {
    id: string;
    user_id: string;
    name: string;
    total_amount: number;
    currency_code: string;
    frequency: ObligationFrequency;
    next_due_date: string;            // ISO YYYY-MM-DD
    is_active: boolean;
    associated_pot_id: string | null;
    created_at: string;
    // Joined on read:
    pot_name?: string | null;
    pot_amount_locked?: number | null;
}

export interface ObligationNeedRow {
    id: string;
    name: string;
    total_amount: number;
    currency_code: string;
    frequency: ObligationFrequency;
    next_due_date: string;
    associated_pot_id: string | null;
    months_until_due: number;
    monthly_needed: number;
    is_urgent: boolean;               // due within 30 days
}

export interface ObligationNeedSummary {
    total_monthly_needed: number;
    currency_code: string;
    calculated_at: string;
    obligations: ObligationNeedRow[];
}

export interface CreateObligationInput {
    name: string;
    total_amount: number;
    currency_code?: string;           // defaults to user's profile currency or GBP
    frequency: ObligationFrequency;
    next_due_date: string;            // ISO YYYY-MM-DD
    is_active?: boolean;
    associated_pot_id?: string | null;
}

export interface UpdateObligationInput {
    name?: string;
    total_amount?: number;
    currency_code?: string;
    frequency?: ObligationFrequency;
    next_due_date?: string;
    is_active?: boolean;
    associated_pot_id?: string | null;
}

interface UseObligationsResult {
    obligations: Obligation[];
    summary: ObligationNeedSummary | null;
    loading: boolean;
    refreshing: boolean;
    error: string | null;
    refetch: () => Promise<void>;
    createObligation: (input: CreateObligationInput) => Promise<Obligation | null>;
    updateObligation: (id: string, input: UpdateObligationInput) => Promise<boolean>;
    deleteObligation: (id: string) => Promise<boolean>;
}

export function useObligations(): UseObligationsResult {
    const [obligations, setObligations] = useState<Obligation[]>([]);
    const [summary, setSummary] = useState<ObligationNeedSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const fetchData = useCallback(async (isRefresh = false): Promise<void> => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        setError(null);

        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) {
                setObligations([]);
                setSummary(null);
                return;
            }

            // Two parallel reads — the list + the precomputed summary. The RPC
            // owns the months-until-due / monthly-needed math, so we never
            // duplicate it in JS (avoids drift across iOS / Android / web).
            const listPromise = supabase
                .from('obligations')
                .select(`
                    id, user_id, name, total_amount, currency_code, frequency,
                    next_due_date, is_active, associated_pot_id, created_at,
                    pots:associated_pot_id ( name, amount_locked )
                `)
                .eq('user_id', user.id)
                .order('next_due_date', { ascending: true });

            const summaryPromise = supabase.rpc('calculate_monthly_obligation_need', {
                p_user_id: user.id,
            });

            const [
                { data: rows, error: listErr },
                { data: sumData, error: rpcErr },
            ] = await Promise.all([listPromise, summaryPromise]);

            if (listErr) throw listErr;
            if (rpcErr) throw rpcErr;

            const flat: Obligation[] = (rows ?? []).map((r: any) => ({
                id: r.id,
                user_id: r.user_id,
                name: r.name,
                total_amount: Number(r.total_amount),
                currency_code: r.currency_code,
                frequency: r.frequency,
                next_due_date: r.next_due_date,
                is_active: r.is_active,
                associated_pot_id: r.associated_pot_id,
                created_at: r.created_at,
                pot_name: r.pots?.name ?? null,
                pot_amount_locked: r.pots?.amount_locked != null ? Number(r.pots.amount_locked) : null,
            }));
            setObligations(flat);

            if (sumData && typeof sumData === 'object') {
                // RPC returns a JSONB envelope; the typings on supabase-js
                // surface this as `any`. Cast through unknown for safety.
                setSummary(sumData as unknown as ObligationNeedSummary);
            } else {
                setSummary(null);
            }
        } catch (e: any) {
            const msg = e?.message ?? String(e);
            setError(msg);
            if (__DEV__) console.error('[useObligations] fetch failed:', msg);
        } finally {
            if (isRefresh) setRefreshing(false);
            else setLoading(false);
        }
    }, []);

    useEffect(() => {
        void fetchData();
    }, [fetchData]);

    const refetch = useCallback(() => fetchData(true), [fetchData]);

    const createObligation = useCallback(async (input: CreateObligationInput): Promise<Obligation | null> => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not signed in');

            const name = input.name.trim();
            if (!name) throw new Error('Name is required');
            if (!(input.total_amount > 0)) throw new Error('Amount must be > 0');

            const { data, error: insertErr } = await supabase
                .from('obligations')
                .insert({
                    user_id: user.id,
                    name,
                    total_amount: input.total_amount,
                    currency_code: input.currency_code ?? 'GBP',
                    frequency: input.frequency,
                    next_due_date: input.next_due_date,
                    is_active: input.is_active ?? true,
                    associated_pot_id: input.associated_pot_id ?? null,
                })
                .select('*')
                .single();
            if (insertErr) throw insertErr;

            // The AFTER-INSERT trigger may have populated associated_pot_id;
            // we re-fetch to pick up the linked pot + the refreshed summary.
            await fetchData(true);
            return data as Obligation;
        } catch (e: any) {
            const msg = e?.message ?? String(e);
            setError(msg);
            if (__DEV__) console.error('[useObligations] create failed:', msg);
            return null;
        }
    }, [fetchData]);

    const updateObligation = useCallback(async (id: string, input: UpdateObligationInput): Promise<boolean> => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not signed in');

            const patch: Record<string, any> = {};
            if (typeof input.name === 'string') patch.name = input.name.trim();
            if (typeof input.total_amount === 'number') patch.total_amount = input.total_amount;
            if (typeof input.currency_code === 'string') patch.currency_code = input.currency_code;
            if (typeof input.frequency === 'string') patch.frequency = input.frequency;
            if (typeof input.next_due_date === 'string') patch.next_due_date = input.next_due_date;
            if (typeof input.is_active === 'boolean') patch.is_active = input.is_active;
            if (input.associated_pot_id !== undefined) patch.associated_pot_id = input.associated_pot_id;

            const { error: updErr } = await supabase
                .from('obligations')
                .update(patch)
                .eq('id', id)
                .eq('user_id', user.id);
            if (updErr) throw updErr;

            await fetchData(true);
            return true;
        } catch (e: any) {
            const msg = e?.message ?? String(e);
            setError(msg);
            if (__DEV__) console.error('[useObligations] update failed:', msg);
            return false;
        }
    }, [fetchData]);

    const deleteObligation = useCallback(async (id: string): Promise<boolean> => {
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not signed in');

            // We intentionally do NOT delete the associated Sinking Fund pot —
            // users may have built up real value in it that they want to keep.
            // The FK is ON DELETE SET NULL on pots, so deleting the pot later
            // is also safe.
            const { error: delErr } = await supabase
                .from('obligations')
                .delete()
                .eq('id', id)
                .eq('user_id', user.id);
            if (delErr) throw delErr;

            await fetchData(true);
            return true;
        } catch (e: any) {
            const msg = e?.message ?? String(e);
            setError(msg);
            if (__DEV__) console.error('[useObligations] delete failed:', msg);
            return false;
        }
    }, [fetchData]);

    return {
        obligations,
        summary,
        loading,
        refreshing,
        error,
        refetch,
        createObligation,
        updateObligation,
        deleteObligation,
    };
}

// ─── Helpers (pure functions, exported for the screen + dashboard tile) ─────

const FREQ_LABELS: Record<ObligationFrequency, string> = {
    weekly: 'Weekly',
    monthly: 'Monthly',
    quarterly: 'Quarterly',
    semi_annual: 'Every 6 months',
    yearly: 'Yearly',
};

export function frequencyLabel(f: ObligationFrequency): string {
    return FREQ_LABELS[f];
}

export function daysUntil(dateIso: string): number {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const due = new Date(dateIso);
    due.setHours(0, 0, 0, 0);
    return Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

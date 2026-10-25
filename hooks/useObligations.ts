// useObligations — CRUD + monthly-contribution math for recurring bills.
//
// Pairs with the obligations engine in supabase/migrations/create_obligations_engine.sql:
//   • Each obligation is a recurring bill (weekly → yearly).
//   • An AFTER-INSERT trigger auto-creates a Sinking Fund pot for any obligation
//     with a long cycle (quarterly / semi_annual / yearly) — the row's
//     `associated_pot_id` is filled in by the trigger, no client work needed.
//   • The `calculate_monthly_obligation_need(user_id)` RPC (via
//     `obligation_monthly_needed`) returns per-row monthly contribution from
//     billing frequency + due date.

import { accessBlocks, openAccessFor } from '../lib/access/accessGateRegistry';
import { noteReturnAction } from '../lib/access/accessNotes';
import { useCallback, useEffect, useState } from 'react';
import {
    cancelObligationReminders,
    DEFAULT_OBLIGATION_LEAD_DAYS,
    normalizeLeadDays,
    scheduleObligationReminders,
} from '../lib/obligationNotifications';
import {
    isMissingObligationReminderColumnsError,
    mapObligationRow,
    markObligationReminderColumnsAvailable,
    obligationsRemindersPersisted,
    OBLIGATIONS_LIST_SELECT_BASE,
    OBLIGATIONS_LIST_SELECT_WITH_REMINDERS,
} from '../lib/obligationSchema';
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
    reminders_enabled: boolean;
    reminder_lead_days: number[];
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
    reminders_enabled?: boolean;
    reminder_lead_days?: number[];
    associated_pot_id?: string | null;
}

export interface UpdateObligationInput {
    name?: string;
    total_amount?: number;
    currency_code?: string;
    frequency?: ObligationFrequency;
    next_due_date?: string;
    is_active?: boolean;
    reminders_enabled?: boolean;
    reminder_lead_days?: number[];
    associated_pot_id?: string | null;
}

function toReminderInput(o: Obligation): Parameters<typeof scheduleObligationReminders>[0] {
    return {
        id: o.id,
        name: o.name,
        total_amount: o.total_amount,
        currency_code: o.currency_code,
        next_due_date: o.next_due_date,
        is_active: o.is_active,
        reminders_enabled: o.reminders_enabled,
        reminder_lead_days: o.reminder_lead_days,
    };
}

interface UseObligationsResult {
    obligations: Obligation[];
    summary: ObligationNeedSummary | null;
    loading: boolean;
    refreshing: boolean;
    error: string | null;
    /** False until Supabase migration adds reminder columns. Local reminders still work. */
    remindersPersisted: boolean;
    refetch: () => Promise<void>;
    createObligation: (input: CreateObligationInput) => Promise<Obligation | null>;
    updateObligation: (id: string, input: UpdateObligationInput) => Promise<boolean>;
    deleteObligation: (id: string) => Promise<boolean>;
}

async function fetchObligationList(userId: string) {
    const baseQuery = () => supabase
        .from('obligations')
        .select(OBLIGATIONS_LIST_SELECT_BASE)
        .eq('user_id', userId)
        .order('is_active', { ascending: false })
        .order('next_due_date', { ascending: true });

    if (obligationsRemindersPersisted() === false) {
        return baseQuery();
    }

    const withReminders = await supabase
        .from('obligations')
        .select(OBLIGATIONS_LIST_SELECT_WITH_REMINDERS)
        .eq('user_id', userId)
        .order('is_active', { ascending: false })
        .order('next_due_date', { ascending: true });

    if (withReminders.error && isMissingObligationReminderColumnsError(withReminders.error)) {
        markObligationReminderColumnsAvailable(false);
        if (__DEV__) {
            console.log('[useObligations] reminder columns missing — using defaults until migration runs');
        }
        return baseQuery();
    }

    if (!withReminders.error) {
        markObligationReminderColumnsAvailable(true);
    }
    return withReminders;
}

function appendReminderPatch(
    patch: Record<string, unknown>,
    input: Pick<CreateObligationInput, 'reminders_enabled' | 'reminder_lead_days'>,
): void {
    if (!obligationsRemindersPersisted()) return;
    if (typeof input.reminders_enabled === 'boolean') patch.reminders_enabled = input.reminders_enabled;
    if (input.reminder_lead_days !== undefined) {
        patch.reminder_lead_days = normalizeLeadDays(input.reminder_lead_days);
    }
}

export function useObligations(): UseObligationsResult {
    const [obligations, setObligations] = useState<Obligation[]>([]);
    const [summary, setSummary] = useState<ObligationNeedSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [remindersPersisted, setRemindersPersisted] = useState(true);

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
            const listPromise = fetchObligationList(user.id);

            const summaryPromise = supabase.rpc('calculate_monthly_obligation_need', {
                p_user_id: user.id,
            });

            const [
                { data: rows, error: listErr },
                { data: sumData, error: rpcErr },
            ] = await Promise.all([listPromise, summaryPromise]);

            if (listErr) throw listErr;
            if (rpcErr) throw rpcErr;

            const flat: Obligation[] = (rows ?? []).map((r: any) => mapObligationRow(r) as Obligation);
            setObligations(flat);
            setRemindersPersisted(obligationsRemindersPersisted());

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
        // Seven-day access pilot: new bills need access for members; the form keeps its values.
        if (accessBlocks('coreWrite')) {
            openAccessFor('obligation_create');
            return null;
        }
        try {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error('Not signed in');

            const name = input.name.trim();
            if (!name) throw new Error('Name is required');
            if (!(input.total_amount > 0)) throw new Error('Amount must be > 0');

            const insertPayload: Record<string, unknown> = {
                user_id: user.id,
                name,
                total_amount: input.total_amount,
                currency_code: input.currency_code ?? 'GBP',
                frequency: input.frequency,
                next_due_date: input.next_due_date,
                is_active: input.is_active ?? true,
                associated_pot_id: input.associated_pot_id ?? null,
            };
            appendReminderPatch(insertPayload, {
                reminders_enabled: input.reminders_enabled ?? true,
                reminder_lead_days: input.reminder_lead_days ?? [...DEFAULT_OBLIGATION_LEAD_DAYS],
            });

            const { data, error: insertErr } = await supabase
                .from('obligations')
                .insert(insertPayload)
                .select('*')
                .single();
            if (insertErr) throw insertErr;

            const created = mapObligationRow(data as Record<string, unknown>);
            const remindersEnabled = input.reminders_enabled ?? created.reminders_enabled;
            const reminderLeadDays = normalizeLeadDays(
                input.reminder_lead_days ?? created.reminder_lead_days,
            );
            await scheduleObligationReminders(toReminderInput({
                ...created,
                reminders_enabled: remindersEnabled,
                reminder_lead_days: reminderLeadDays,
            })).catch(err => {
                if (__DEV__) console.log('[useObligations] schedule reminders skipped:', err);
            });

            // A bill confirmed is a completed money action (meaningful return, EXPERIMENT.md).
            noteReturnAction(user.id, 'bill_reviewed');

            // The AFTER-INSERT trigger may have populated associated_pot_id;
            // we re-fetch to pick up the linked pot + the refreshed summary.
            await fetchData(true);
            return created;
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
            appendReminderPatch(patch, input);
            if (input.associated_pot_id !== undefined) patch.associated_pot_id = input.associated_pot_id;

            const { data: updated, error: updErr } = await supabase
                .from('obligations')
                .update(patch)
                .eq('id', id)
                .eq('user_id', user.id)
                .select('*')
                .single();
            if (updErr) throw updErr;

            if (updated) {
                const row = mapObligationRow(updated as Record<string, unknown>);
                const remindersEnabled = input.reminders_enabled ?? row.reminders_enabled;
                const reminderLeadDays = input.reminder_lead_days != null
                    ? normalizeLeadDays(input.reminder_lead_days)
                    : row.reminder_lead_days;
                await scheduleObligationReminders(toReminderInput({
                    ...row,
                    reminders_enabled: remindersEnabled,
                    reminder_lead_days: reminderLeadDays,
                })).catch(err => {
                    if (__DEV__) console.log('[useObligations] reschedule reminders skipped:', err);
                });
            }

            // A bill reviewed and saved is a completed money action (meaningful return, EXPERIMENT.md).
            noteReturnAction(user.id, 'bill_reviewed');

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
            await cancelObligationReminders(id).catch(() => {});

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
        remindersPersisted,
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

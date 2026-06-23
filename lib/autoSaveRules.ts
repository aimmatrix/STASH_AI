// lib/autoSaveRules.ts — client CRUD for auto_save_rules (roundup + payday sweep).

import { supabase } from './supabase';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface RoundupRule {
    id?: string;
    enabled: boolean;
    destinationPotId: string | null;
    roundTo: number;
    minExpense: number;
}

export interface PaydaySweepRule {
    id?: string;
    enabled: boolean;
    destinationPotId: string | null;
    sweepMode: 'fixed' | 'topup_to';
    sweepAmount: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function getCurrentUserId(): Promise<string> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.id) throw new Error('Not authenticated');
    return user.id;
}

// ─── Reads ────────────────────────────────────────────────────────────────────

export async function getRoundupRule(): Promise<RoundupRule | null> {
    const { data, error } = await supabase
        .from('auto_save_rules')
        .select('*')
        .eq('kind', 'roundup')
        .maybeSingle();

    if (error || !data) return null;

    return {
        id: data.id,
        enabled: data.enabled,
        destinationPotId: data.destination_pot_id ?? null,
        roundTo: Number(data.round_to) || 1,
        minExpense: Number(data.min_expense) || 0,
    };
}

export async function getPaydaySweepRule(): Promise<PaydaySweepRule | null> {
    const { data, error } = await supabase
        .from('auto_save_rules')
        .select('*')
        .eq('kind', 'payday_sweep')
        .maybeSingle();

    if (error || !data) return null;

    return {
        id: data.id,
        enabled: data.enabled,
        destinationPotId: data.destination_pot_id ?? null,
        sweepMode: (data.sweep_mode as 'fixed' | 'topup_to') || 'fixed',
        sweepAmount: Number(data.sweep_amount) || 0,
    };
}

// ─── Upserts ─────────────────────────────────────────────────────────────────

export async function upsertRoundupRule(r: RoundupRule): Promise<void> {
    const userId = await getCurrentUserId();

    const { error } = await supabase
        .from('auto_save_rules')
        .upsert(
            {
                user_id: userId,
                kind: 'roundup',
                enabled: r.enabled,
                destination_pot_id: r.destinationPotId,
                round_to: r.roundTo,
                min_expense: r.minExpense,
            },
            { onConflict: 'user_id,kind' },
        );

    if (error) throw new Error(`upsertRoundupRule failed: ${error.message}`);
}

export async function upsertPaydaySweepRule(r: PaydaySweepRule): Promise<void> {
    const userId = await getCurrentUserId();

    const { error } = await supabase
        .from('auto_save_rules')
        .upsert(
            {
                user_id: userId,
                kind: 'payday_sweep',
                enabled: r.enabled,
                destination_pot_id: r.destinationPotId,
                sweep_mode: r.sweepMode,
                sweep_amount: r.sweepAmount,
            },
            { onConflict: 'user_id,kind' },
        );

    if (error) throw new Error(`upsertPaydaySweepRule failed: ${error.message}`);
}

// lib/potLock.ts — client helpers for the pot lock_until field (Phase 2).
// The column `pots.lock_until timestamptz` is added by migration 20260623000001.
// RLS owner policy on `pots` allows authenticated users to update their own pots,
// so client writes go directly via the existing pots RLS.

import { supabase } from './supabase';

/**
 * Lock a pot until the given ISO timestamp.
 * @param potId    The pot's UUID.
 * @param untilISO ISO-8601 timestamp string (e.g. new Date(...).toISOString()).
 */
export async function lockPot(potId: string, untilISO: string): Promise<void> {
    const { error } = await supabase
        .from('pots')
        .update({ lock_until: untilISO })
        .eq('id', potId);

    if (error) throw new Error(`lockPot failed: ${error.message}`);
}

/**
 * Remove the lock from a pot (set lock_until to null).
 * @param potId The pot's UUID.
 */
export async function unlockPot(potId: string): Promise<void> {
    const { error } = await supabase
        .from('pots')
        .update({ lock_until: null })
        .eq('id', potId);

    if (error) throw new Error(`unlockPot failed: ${error.message}`);
}

/**
 * Returns true if `lockUntil` is in the future relative to `nowISO`.
 * Both arguments are ISO-8601 strings.
 */
export function isPotLocked(
    lockUntil: string | null | undefined,
    nowISO: string,
): boolean {
    if (!lockUntil) return false;
    return new Date(lockUntil) > new Date(nowISO);
}

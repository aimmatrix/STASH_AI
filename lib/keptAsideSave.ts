/**
 * Writing the kept-aside amount (lib/keptAside.ts explains the two homes). Kept apart
 * from the reader so the engine's loader never imports the plan-saving code.
 */

import { supabase } from './supabase';
import { withDeadline } from './withDeadline';
import { savePlanHomeToServer } from './plan/planRecovery';
import type { PlanHomeMarker } from './plan/planHome';
import { cleanKeptAside } from './keptAside';

/**
 * Save the amount to the account's own home. `planMarker` is the weekly plan when
 * the account has one (usePlanWeek's marker): its protected amount changes and the
 * plan is saved through the same path as onboarding. Otherwise the profile column,
 * with update().eq('id') — never an upsert (42501 against the column grants).
 * Throws on failure so the editor can keep the draft and say it didn't save.
 */
export async function saveKeptAside(opts: {
    userId: string;
    amount: number;
    planMarker?: PlanHomeMarker | null;
}): Promise<void> {
    const amount = cleanKeptAside(opts.amount);
    if (opts.planMarker && opts.planMarker.userId === opts.userId) {
        await savePlanHomeToServer({ ...opts.planMarker, protectedAmount: amount });
        return;
    }
    const { error } = await withDeadline(supabase
        .from('profiles')
        .update({ kept_aside_amount: amount })
        .eq('id', opts.userId));
    if (error) throw error;
}

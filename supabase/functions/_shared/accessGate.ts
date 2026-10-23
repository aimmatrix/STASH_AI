// Seven-day access pilot gate for edge functions (migration
// 20261023120000_seven_day_access_pilot, docs/implementation/stash-experience).
//
// A pilot member with no valid entitlement gets no legacy free tier: no free
// Atlas messages, scans, tries or calls, and no new shared projects. Everyone
// else (legacy accounts, payers, members inside their free week) is answered
// exactly as before.
//
// This is the friendly front door, not the guarantee. The database refuses the
// same writes itself (enforcement triggers raise PT402 'access_required' on
// free-quota consumption and core inserts), so an infra error here fails OPEN:
// the caller then meets the database refusal instead of a false paywall for a
// legacy user.

import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

export const ACCESS_REQUIRED = 'access_required';

/**
 * True only when the database says this account is an enforced pilot member
 * and, when `confirmPaid` is given, the store does not say otherwise. Callers
 * pass `reconcileProEntitlement` from auth.ts (which imports this module, so it
 * is handed in rather than imported here).
 */
export async function isCoreAccessEnforced(
    serviceClient: SupabaseClient,
    userId: string,
    confirmPaid?: (serviceClient: SupabaseClient, userId: string) => Promise<boolean>,
): Promise<boolean> {
    try {
        const { data, error } = await serviceClient.rpc('access_core_enforced', { p_user: userId });
        if (error) {
            // 42883 / PGRST202: migration not applied in this environment = no pilot.
            if (error.code !== '42883' && error.code !== 'PGRST202') {
                console.warn('[accessGate] check failed (open; the database still enforces):', error.code);
            }
            return false;
        }
        if (data !== true) return false;
        // Enforced by the database's view of entitlement. A purchase that has
        // not reached profiles yet (webhook delay) would be refused here, so
        // ask RevenueCat once before saying no (ACCEPTANCE B08: a payer is never
        // sent to pay again). A Pro answer also backfills profiles, so the
        // database triggers agree on the next write.
        return confirmPaid ? !(await confirmPaid(serviceClient, userId)) : true;
    } catch (e) {
        console.warn('[accessGate] check threw (open; the database still enforces):', e instanceof Error ? e.message : e);
        return false;
    }
}

/**
 * The subset of `userIds` that are enforced pilot members, for scheduled jobs
 * that run premium analysis. Errors return an empty set (the job behaves as
 * before for everyone): a job is not a write path the database guards, so the
 * failure is logged for follow-up.
 */
export async function enforcedUsers(serviceClient: SupabaseClient, userIds: string[]): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();
    try {
        const { data, error } = await serviceClient.rpc('access_enforced_users', { p_users: userIds });
        if (error) {
            if (error.code !== '42883' && error.code !== 'PGRST202') {
                console.warn('[accessGate] batch check failed; job runs unfiltered:', error.code);
            }
            return new Set();
        }
        return new Set((data as unknown[] ?? []).map(v => String(v)));
    } catch (e) {
        console.warn('[accessGate] batch check threw; job runs unfiltered:', e instanceof Error ? e.message : e);
        return new Set();
    }
}

/** True when a database write was refused by the pilot's enforcement triggers. */
export function isAccessRequiredDbError(error: { code?: string | null; message?: string | null } | null | undefined): boolean {
    return !!error && error.code === 'PT402' && (error.message ?? '').includes(ACCESS_REQUIRED);
}

export function accessRequiredResponse(corsHeaders: Record<string, string>): Response {
    return new Response(JSON.stringify({ error: ACCESS_REQUIRED }), {
        status: 402,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
}

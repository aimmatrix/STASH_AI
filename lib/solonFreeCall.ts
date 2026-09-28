// lib/solonFreeCall.ts
//
// READ-SIDE eligibility for the one free Solon voice call (growth plan #7).
// Does NOT consume — gemini-proxy calls consume_solon_call() authoritatively
// against profiles.solon_free_call_used. Keep in lockstep with that RPC.
//
// Since 2026-09-28 the free call is lifetime-once for an account of any age:
// the old 7-day signup window is gone on the server, so it is gone here too.

import { supabase } from './supabase';

export type SolonFreeCallEligibilityInput = {
  isPro: boolean;
  /** The user's profile row was read (the account exists). */
  accountExists: boolean;
  solonFreeCallUsed: boolean | null | undefined;
};

export type SolonFreeCallEligibility = {
  eligible: boolean;
};

/**
 * Pure eligibility check — free (not Pro), account exists, call not yet
 * consumed on the server (profiles.solon_free_call_used).
 */
export function evaluateSolonFreeCallEligibility(
  input: SolonFreeCallEligibilityInput,
): SolonFreeCallEligibility {
  const { isPro, accountExists, solonFreeCallUsed } = input;
  return { eligible: !isPro && accountExists && !solonFreeCallUsed };
}

/** Local session read — getUser() is a network call that returns null on any fetch failure. */
async function getCurrentUserId(): Promise<string | null> {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.user?.id ?? null;
}

/**
 * Async read-side check for UI surfaces (Coach card badge, etc.). Uses the same
 * Pro resolution as canUseSolonCall() without creating a static import cycle.
 */
export async function isSolonFreeCallEligible(): Promise<boolean> {
  const { getSubscriptionStatus } = await import('./subscription');
  const { isPro } = await getSubscriptionStatus();
  if (isPro) return false;

  const userId = await getCurrentUserId();
  if (!userId) return false;

  const { data: profile } = await supabase
    .from('profiles')
    .select('solon_free_call_used')
    .eq('id', userId)
    .single();

  return evaluateSolonFreeCallEligibility({
    isPro: false,
    accountExists: !!profile,
    solonFreeCallUsed: profile?.solon_free_call_used,
  }).eligible;
}

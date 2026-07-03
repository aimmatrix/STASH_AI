// lib/solonFreeCall.ts
//
// READ-SIDE eligibility for the one free Solon voice call (growth plan #7).
// Does NOT consume — gemini-proxy calls consume_solon_call() authoritatively
// against profiles.solon_free_call_used. Keep in lockstep with that RPC.

import { supabase } from './supabase';

/** Mirrors the server window in consume_solon_call / canUseSolonCall. */
export const SOLON_FREE_WINDOW_DAYS = 7;
export const SOLON_FREE_WINDOW_MS = SOLON_FREE_WINDOW_DAYS * 24 * 60 * 60 * 1000;

export type SolonFreeCallEligibilityInput = {
  isPro: boolean;
  createdAt: string | Date | null | undefined;
  solonFreeCallUsed: boolean | null | undefined;
  now?: Date;
};

export type SolonFreeCallEligibility = {
  eligible: boolean;
  windowEnd: Date | null;
};

/**
 * Pure eligibility check — free (not Pro), account younger than 7 days, call
 * not yet consumed on the server (profiles.solon_free_call_used).
 */
export function evaluateSolonFreeCallEligibility(
  input: SolonFreeCallEligibilityInput,
): SolonFreeCallEligibility {
  const { isPro, createdAt, solonFreeCallUsed, now = new Date() } = input;

  if (isPro || !createdAt) {
    return { eligible: false, windowEnd: null };
  }

  const windowEnd = new Date(new Date(createdAt).getTime() + SOLON_FREE_WINDOW_MS);
  const withinWindow = windowEnd.getTime() > now.getTime();
  const used = !!solonFreeCallUsed;

  if (withinWindow && !used) {
    return { eligible: true, windowEnd };
  }

  return { eligible: false, windowEnd: withinWindow ? windowEnd : null };
}

async function getCurrentUserId(): Promise<string | null> {
  const { data: { user } } = await supabase.auth.getUser();
  return user?.id ?? null;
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
    .select('created_at, solon_free_call_used')
    .eq('id', userId)
    .single();

  return evaluateSolonFreeCallEligibility({
    isPro: false,
    createdAt: profile?.created_at,
    solonFreeCallUsed: profile?.solon_free_call_used,
  }).eligible;
}

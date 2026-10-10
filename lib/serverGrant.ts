// lib/serverGrant.ts
//
// A "server-granted Pro window" lives ONLY in profiles (is_pro +
// subscription_current_period_end) and is written server-side by SECURITY
// DEFINER RPCs (e.g. redeem_referral) or the RevenueCat webhook. RevenueCat
// never sees these grants, so the client must honour them additively when
// computing entitlement (see lib/subscription.ts).
//
// This reader is deliberately kept in its own tiny module — with no
// react-native-purchases dependency — so referral code (lib/referral.ts) can
// invalidate the cache without pulling the native RevenueCat SDK.
//
// Guarded by the period end: a stale is_pro flag (period ended, EXPIRATION
// webhook missed) must NOT unlock Pro. The nightly reconcile-stale-pro cron
// clears those rows; until it runs, this period-end check keeps the client and
// edge functions in agreement.

import { supabase } from './supabase';
import { profileProActive } from './profileEntitlement';

export type ServerGrant = { isPro: boolean; expiresAt: Date | null };

// Cache the lookup briefly so the common free-user path doesn't add a profiles
// read to every entitlement check (getSubscriptionStatus is called a lot).
const TTL_MS = 60_000;
let _cache: { userId: string; value: ServerGrant; at: number } | null = null;

/** Drop the cached grant so the next read re-fetches (call after a redemption). */
export function invalidateServerGrantCache(userId?: string): void {
  if (!userId || _cache?.userId === userId) _cache = null;
}

/** Read the un-expired server-granted Pro window for a user, or {false,null}. */
export async function readServerGrantedProWindow(userId: string | null): Promise<ServerGrant> {
  if (!userId) return { isPro: false, expiresAt: null };

  const c = _cache;
  if (c && c.userId === userId && Date.now() - c.at < TTL_MS &&
      (!c.value.expiresAt || c.value.expiresAt.getTime() > Date.now())) return c.value;

  try {
    // Fall back to the pre-2026-10-08 columns if the gift-window columns are
    // not on the server yet (or were rolled back): a missing column must not
    // read every server grant as free.
    let { data, error } = await supabase
      .from('profiles')
      .select('is_pro, subscription_status, subscription_current_period_end, creator_pro_from, creator_pro_until')
      .eq('id', userId)
      .maybeSingle();
    if (error) {
      ({ data } = await supabase
        .from('profiles')
        .select('is_pro, subscription_status, subscription_current_period_end')
        .eq('id', userId)
        .maybeSingle() as unknown as { data: typeof data });
    }

    const now = Date.now();
    const periodEnd = data?.subscription_current_period_end
      ? new Date(data.subscription_current_period_end as string)
      : null;
    // Honour the period end AND the status (same rule as the edge Pro gate,
    // lib/profileEntitlement.ts) so a stale or inconsistent is_pro never unlocks Pro on its own.
    const profilePro = profileProActive(data as { is_pro?: boolean; subscription_status?: string | null; subscription_current_period_end?: string | null } | null, now);
    // A creator gift counts only inside [creator_pro_from, creator_pro_until):
    // a scheduled gift unlocks on its start, not before, and without waiting
    // for the server job that writes it into is_pro.
    const giftFrom = data?.creator_pro_from ? Date.parse(data.creator_pro_from as string) : -Infinity;
    const giftUntil = data?.creator_pro_until ? new Date(data.creator_pro_until as string) : null;
    const giftPro = !!giftUntil && giftFrom <= now && giftUntil.getTime() > now;
    const isPro = profilePro || giftPro;
    // Open-ended profile access stays open-ended; otherwise the later active end.
    let expiresAt = periodEnd;
    if (giftPro && !(profilePro && !periodEnd)) {
      expiresAt = profilePro && periodEnd && periodEnd.getTime() > giftUntil!.getTime() ? periodEnd : giftUntil;
    }

    const value: ServerGrant = { isPro, expiresAt };
    _cache = { userId, value, at: Date.now() };
    return value;
  } catch {
    return { isPro: false, expiresAt: null };
  }
}

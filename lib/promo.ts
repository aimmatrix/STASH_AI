// "All Pro features free" promo — 2026-07-31 to 2026-10-01 (extended twice:
// 2026-08-07 from the original 2026-08-15 end, then 2026-08-23 to run free
// through the end of September).
//
// Pure module: no React, no side effects, no imports from the rest of the
// app. Every user's profile got a server-granted Pro window for the promo
// (see lib/subscription.ts / lib/serverGrant.ts), so there's nothing for the
// client to opt into — this module only decides whether to ANNOUNCE it.
//
// Promo-granted Pro is tagged source 'profile' by lib/subscription.ts and
// never carries a RevenueCat entitlement, so the entitlement check below is
// the discriminator between "real subscriber" (hide the banner — they're not
// missing anything the promo would give them) and "promo user" (show it).

// Must stay in lockstep with the server grant
// (supabase/migrations/20260823120000_promo_extend_all_pro_to_sep30.sql).
export const PROMO_ALL_PRO_END = new Date('2026-10-01T00:00:00Z');

/** True strictly before the promo end instant. */
export function isPromoWindowActive(now: Date = new Date()): boolean {
  return now.getTime() < PROMO_ALL_PRO_END.getTime();
}

/** Whole days remaining until the promo ends, floored at 0. */
export function promoDaysLeft(now: Date = new Date()): number {
  const diffMs = PROMO_ALL_PRO_END.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diffMs / 86_400_000));
}

export function shouldShowPromoBanner(args: {
  now?: Date;
  customerInfo: { entitlements?: { active?: Record<string, unknown> } } | null;
}): boolean {
  if (!isPromoWindowActive(args.now)) return false;
  // A null customerInfo (RevenueCat unavailable / fallback path) counts as
  // "no real subscription" — show the promo rather than hide it.
  const hasRealEntitlement = !!args.customerInfo?.entitlements?.active?.['stash_ai_pro'];
  return !hasRealEntitlement;
}

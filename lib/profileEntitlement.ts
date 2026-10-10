// The client's reading of the profile's server-owned entitlement columns.
//
// MUST stay in step with profileEntitlementActive in
// supabase/functions/_shared/auth.ts (the edge Pro gate). They disagreed until
// 10 Oct 2026: the server also requires subscription_status to be active /
// trialing / past_due, the client only looked at is_pro + the period end. An
// account with is_pro=true, status 'inactive' and no period end (948d4f83c5)
// therefore read as Pro in the app and as free on every server gate, so its
// owner saw Pro features that answered 402. __tests__/profileEntitlementParity.test.ts
// runs both over the same matrix.

export type ProfileEntitlementColumns = {
  is_pro?: boolean | null;
  subscription_status?: string | null;
  subscription_current_period_end?: string | null;
};

/** Statuses that keep a Pro flag honoured. A missing status is honoured (older rows). */
export function profileStatusAllowsPro(status: string | null | undefined): boolean {
  return !status || status === 'active' || status === 'trialing' || status === 'past_due';
}

export function profileProActive(profile: ProfileEntitlementColumns | null | undefined, now = Date.now()): boolean {
  if (!profile) return false;
  const periodEnd = profile.subscription_current_period_end ? Date.parse(profile.subscription_current_period_end) : null;
  return !!profile.is_pro && profileStatusAllowsPro(profile.subscription_status) && (periodEnd === null || periodEnd > now);
}

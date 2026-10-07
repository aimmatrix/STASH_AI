// The length and renewal disclosure of a creator store trial. Pure (no store, network
// or React imports) so the card and its tests share the real definitions.

/** Source key for the renewal disclosure; the card fills {price}/{period} after translation. */
export const CREATOR_RENEWAL_TERMS_TEMPLATE =
  '1 month free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.';
/** The same disclosure for a code with its own trial length, e.g. 7 days. */
export const CREATOR_RENEWAL_TERMS_DAYS_TEMPLATE =
  '{days} days free, then {price} per {period}. Renews automatically until cancelled. Cancel in your store subscription settings before the trial ends to avoid a charge.';

/** The trial length a result promises in days, or null for the default month. Plural days only. */
export function creatorTrialDays(result: { trial_days?: number | null } | null | undefined): number | null {
  const days = result?.trial_days;
  return typeof days === 'number' && Number.isInteger(days) && days >= 2 ? days : null;
}

/** Source key of the renewal disclosure for a trial of this length (null = the month). */
export function creatorRenewalTemplate(trialDays: number | null): string {
  return trialDays === null ? CREATOR_RENEWAL_TERMS_TEMPLATE : CREATOR_RENEWAL_TERMS_DAYS_TEMPLATE;
}

export function renewalTerms(price: string, period: string, trialDays: number | null = null): string {
  return creatorRenewalTemplate(trialDays).replace('{days}', String(trialDays ?? '')).replace('{price}', price).replace('{period}', period);
}

/**
 * Marketing campaign ids, the one value an owner-made link may carry in
 * `utm_campaign` (or a Play `referrer`) that is not a server touch key.
 *
 * A market prefix, then 1–5 lowercase words: `uk_student_oct26`,
 * `ng_payday_oct26`. The shape is the privacy rule: no names, handles, emails
 * or ids belong in a campaign id, and nothing that does not match leaves the
 * device. Ids are created by the owner and listed in
 * docs/growth/campaign-links-2026-10.md.
 *
 * Pure (no native imports) and import-free so lib/deepLinkAttribution.ts and
 * lib/installAttribution.ts can both use it without a cycle.
 */

export const CAMPAIGN_ID_RE = /^(uk|ng|gl)_[a-z0-9]+(?:_[a-z0-9]+){0,4}$/;
export const CAMPAIGN_ID_MAX = 40;

/** A marketing campaign id, lower-cased, or null when the value is not one. */
export function cleanCampaignId(raw: unknown): string | null {
    if (typeof raw !== 'string') return null;
    const value = raw.trim().toLowerCase();
    if (value.length === 0 || value.length > CAMPAIGN_ID_MAX) return null;
    return CAMPAIGN_ID_RE.test(value) ? value : null;
}

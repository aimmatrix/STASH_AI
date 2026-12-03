// Run 9 task 21.2 (R5): warn before a TrueLayer consent ends. CONSENT_WARN_ENABLED=1 only (consentWarnOn): unset (or '0', 'true', ' 1',
// anything but exactly '1') TrueLayer is never asked for /data/v1/me, no record gains a consent date it would not have had, and the
// re-approval warning works exactly as before (BANK_REQUIRED=1 with a provider date, Plaid only).
//
// With the switch on:
//  - TrueLayer's /data/v1/me is read at link time and at each sync (bank/truelayer.ts readConsentEnd) and its consent_expires_at kept as
//    BankSync.consentExpiresAt (applyConsentEnd). A failed /me call never fails the link or the sync: there is just no provider date.
//  - No provider date: the end is ESTIMATED as linkedAt + CONSENT_DAYS, with consentEstimated: true, and the warning says "around" the
//    day. Only for the providers in ESTIMATE_PROVIDERS (the UK's 90-day re-approval rule; Mono and Plaid are not estimated).
//  - A bank with no linkedAt (linked before this run) gets no estimate, so no warning unless the provider gives a real date.
//  - The warning itself is the existing re-approval ask (brain/bankRequired.ts bankRequiredTick), REAPPROVE_WARN_DAYS before, once per
//    consent, per bank; with this switch it also works when BANK_REQUIRED is unset.
import type { BankProviderId, BankSync, IsoTime } from '../types';

type Env = Record<string, string | undefined>;

/** The UK's consent length: a consent with no provider end date is taken to end this many days after it was given. */
export const CONSENT_DAYS = 90;
/** The providers whose consent end is estimated when they give none (owner question in the run 9 report: only the UK's TrueLayer). */
export const ESTIMATE_PROVIDERS: readonly BankProviderId[] = ['truelayer'];
/** A provider date this much later than the stored one is a new consent (approved again at the bank): its warning may go again. */
const NEW_CONSENT_MS = 24 * 60 * 60 * 1000;

/**
 * 3 Dec 2026: the providers whose consent Stash renews itself once the person says yes (bank/types.ts BankProvider.renew): no re-link
 * link, no trip to the bank. Fena only (UK AIS, the FCA's 90-day reconfirmation).
 */
export function renewsInPlace(provider: BankProviderId): boolean {
  return provider === 'fena';
}
/** How many days before a renew-in-place consent ends Stash asks (Fena's own notices start at day 30; day 14 is one of them). */
export const RENEW_ASK_DAYS = 14;

/** True only when CONSENT_WARN_ENABLED is exactly '1'. */
export function consentWarnOn(env: Env = process.env): boolean {
  return env.CONSENT_WARN_ENABLED === '1';
}

const valid = (iso: string | undefined): iso is string => !!iso && Number.isFinite(Date.parse(iso));

/**
 * Keeps a bank record's consent end up to date (switch on only; with it unset nothing changes). `providerEnd` is the provider's own
 * end date when it gave one (TrueLayer /me consent_expires_at, Plaid consent_expiration_time). True when the record changed.
 *  - A real date replaces whatever was there (an estimate included). When it is later than a real date already kept, the consent was
 *    given again: the re-approval ask may go again for it (reapproveAskedAt cleared).
 *  - No real date and none kept: linkedAt + CONSENT_DAYS, estimated, for ESTIMATE_PROVIDERS only, and only when linkedAt is known.
 */
export function applyConsentEnd(bank: BankSync, providerEnd: string | undefined, env: Env = process.env): boolean {
  if (!consentWarnOn(env)) return false;
  if (valid(providerEnd)) {
    const iso = new Date(providerEnd).toISOString() as IsoTime;
    if (bank.consentExpiresAt === iso && !bank.consentEstimated) return false;
    const before = bank.consentExpiresAt && !bank.consentEstimated ? Date.parse(bank.consentExpiresAt) : NaN;
    if (Number.isFinite(before) && Date.parse(iso) - before > NEW_CONSENT_MS && bank.status === 'ok') delete bank.reapproveAskedAt;
    bank.consentExpiresAt = iso;
    delete bank.consentEstimated;
    return true;
  }
  if (valid(bank.consentExpiresAt)) return false;
  if (!ESTIMATE_PROVIDERS.includes(bank.provider) || !valid(bank.linkedAt)) return false;
  bank.consentExpiresAt = new Date(Date.parse(bank.linkedAt) + CONSENT_DAYS * 24 * 60 * 60 * 1000).toISOString() as IsoTime;
  bank.consentEstimated = true;
  return true;
}

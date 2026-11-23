// What the store keeps about a user's live bank link (BankSync, types.ts), made from a finished link.
// Kept apart from sync.ts and brain/linking.ts so both can use it without importing each other.
import type { BankSync, IsoDay, UserState } from '../types';
import { balanceOn, featureOn } from '../features';
import { accountBalance } from './balances';
import { newToken } from '../brain/identity';
import { maskUserId, safeText } from '../log';
import { VaultError, type Vault } from './vault';
import type { LinkedBank } from './types';
import { applyConsentEnd, consentWarnOn } from './consent';

/**
 * The sync state for a freshly linked bank, or null for the demo bank (its feed is the scheduler's persona replay).
 * The credential is sealed here and the clear value goes no further. Without a vault, or with no key outside the
 * simulator, no credential is stored: the link still works (it read their history), but nothing syncs afterwards.
 */
export function bankStateFrom(
  linked: LinkedBank, o: { vault?: Vault; userId: string; today: IsoDay; now: Date; log?: (line: string) => void },
): BankSync | null {
  if (linked.provider === 'demo') return null;
  let credential: string | undefined;
  if (linked.credential && o.vault) {
    try {
      credential = o.vault.seal(linked.credential, o.userId);
    } catch (err) {
      o.log?.(`bank link ${maskUserId(o.userId)} (${linked.provider}): ${err instanceof VaultError ? safeText(err.message) : 'the credential was not stored'}; live sync is off for this user`);
    }
  }
  const rec: BankSync = {
    provider: linked.provider,
    ...(credential ? { credential } : {}),
    // Mono's account id IS the credential (it is the key to the account's data), so it is kept only sealed above.
    // BALANCE_ENABLED=1 only (bank/balances.ts): each account's balance from the link's own answer. Unset, the record is as before.
    accounts: linked.accounts.filter((a) => a.used).map((a) => ({ id: linked.provider === 'mono' ? 'mono' : a.id, type: a.type, name: a.name, ...(a.issuer ? { issuer: a.issuer } : {}), ...(balanceOn() ? accountBalance(a) : {}) })),
    ownNames: linked.ownNames ?? [],
    ...(linked.ownMasks?.length ? { ownMasks: linked.ownMasks } : {}),
    status: 'ok',
    lastSyncDay: o.today,
    lastSyncAt: o.now.toISOString(),
    ...withPayeeOffer(linked, o),
    // Run 8 task 18.1: the provider's own end date for this consent, only with BANK_REQUIRED=1 (unset: the record is exactly as before).
    ...(featureOn(process.env, 'BANK_REQUIRED') && linked.consentExpiresAt && Number.isFinite(Date.parse(linked.consentExpiresAt))
      ? { consentExpiresAt: new Date(linked.consentExpiresAt).toISOString() } : {}),
  };
  if (balanceOn()) {
    rec.balanceAt = o.now.toISOString();
    // The bank's name for the answer ("Monzo, Current Account"); MULTI_BANK_ENABLED writes it too. Never overwrites one already set.
    if (!rec.institution && linked.institution) rec.institution = linked.institution;
  }
  // Run 9 task 21.2 (CONSENT_WARN_ENABLED=1 only; unset, the record is exactly as above): the link time and the consent's end, the
  // provider's own date or (none given) linkedAt + CONSENT_DAYS, estimated (bank/consent.ts).
  if (consentWarnOn()) {
    rec.linkedAt = o.now.toISOString();
    applyConsentEnd(rec, linked.consentExpiresAt);
  }
  return rec;
}

/**
 * Production readiness (review R6-2): the provider handed over a credential and none could be stored (no BANK_TOKEN_KEY, or a wrong one).
 * Such a link can never be read again or revoked, so its caller must not report it as done: end it at the provider and ask the person
 * to try again. (A live server refuses to start in this state, server/liveGuard.ts; this is the second lock.)
 */
export function credentialDropped(linked: LinkedBank, rec: BankSync | null): boolean {
  return linked.provider !== 'demo' && !!linked.credential && rec !== null && !rec.credential;
}

/** Task 11.2: the offer goes in only with SPLIT_ENABLED=1 and a vault; with the flag unset the record is exactly as before. */
function withPayeeOffer(linked: LinkedBank, o: { vault?: Vault; userId: string }): { payeeOffer?: NonNullable<BankSync['payeeOffer']> } {
  if (!featureOn(process.env, 'SPLIT_ENABLED') || !o.vault) return {};
  const payeeOffer = payeeOfferFrom(linked, o.vault, o.userId);
  return payeeOffer ? { payeeOffer } : {};
}

/**
 * Task 11.2: "Use your Monzo account ending 4821 for people to pay you back?". The first current account (not a card) whose provider
 * gave its own details (LinkedAccount.own). The offer keeps the bank's label and the last four in clear (all it shows) and the full
 * details ONLY sealed by the vault, bound to this user; brain/payeeTurn.ts opens them after a yes and moves them into UserState.payee.
 * Why the full number is kept at all: after the yes it must be on the person's own split page, and the provider gives it only at
 * link time. Null when there is nothing to offer, or the vault cannot seal (FAIL-SAFE: no offer, Stash asks for typed details).
 * Never logged. NOT VERIFIED against the real providers.
 */
export function payeeOfferFrom(linked: LinkedBank, vault: Vault, userId: string): NonNullable<BankSync['payeeOffer']> | null {
  const acct = linked.accounts.find((a) => a.used && a.own && !/CREDIT|CARD/i.test(a.type));
  const own = acct?.own;
  if (!own) return null;
  const label = linked.institution.replace(/\s+/g, ' ').trim().slice(0, 40) || 'your bank';
  try {
    if ('nuban' in own) {
      return { kind: 'ng_bank', label, last4: own.nuban.slice(-4), sealed: vault.seal(JSON.stringify({ bankName: own.bankName, nuban: own.nuban }), userId) };
    }
    return { kind: 'gb_bank', label, last4: own.accountNumber.slice(-4), sealed: vault.seal(JSON.stringify({ sortCode: own.sortCode, accountNumber: own.accountNumber }), userId) };
  } catch {
    return null;
  }
}

/**
 * A user who linked a real bank before live sync existed: their onboarding names the provider, but no credential was kept,
 * so their spending stopped at the link. They are owed ONE re-link text (through the daily rule, like a consent that ended),
 * and linking again (bank/sync.ts completeRelink) starts a working sync. True when the state was changed. Demo banks are left alone.
 */
export function adoptEarlyLink(state: UserState, now: Date): boolean {
  const ob = state.onboarding;
  // Run 9 task 21.1: a person who removed their last bank (bankRemovedAt, MULTI_BANK_ENABLED=1 only) is not an early link.
  if (state.bank || state.bankRemovedAt || !ob?.linkedAt || (ob.provider !== 'truelayer' && ob.provider !== 'mono')) return false;
  state.bank = {
    provider: ob.provider, accounts: [], ownNames: [], status: 'needs_relink',
    relinkToken: newToken(), relinkTokenAt: now.toISOString(), relinkOwed: true, relinkReason: 'upgrade',
  };
  return true;
}

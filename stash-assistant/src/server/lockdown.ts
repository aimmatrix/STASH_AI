// Security run S5.2: the emergency stop for a suspected break-in (`npm run lockdown -- <db>`, scripts/lockdown.ts).
//
// (test/lockdown.spec.ts is a different thing: Phase 3's "nobody can reach another person's data" route tests. Nothing in src/ was
// called lockdown before this file, so there was no emergency code to reuse; this reuses bank/banks.ts revokeRecord and the token
// fields each page already checks.)
//
// With --yes, for every person in the store:
//   1. every linked bank is ended at its provider (bank/banks.ts revokeRecord, with LOCKDOWN_REVOKE_TIMEOUT_MS per call) and its sealed
//      credential and sealed payee offer are cleared, whether the provider answered or not (a failure is counted by provider; the person
//      must link again either way). The bank record stays as a shell marked 'needs_relink' (the same shape bank/stopped.ts leaves), so
//      its stored payments keep their owner and a later link lands its history once.
//   2. every live token is ended: the link page (/link: a fresh, already-expired token; the next link text makes a working one), the
//      add-a-bank page, every re-link page, the pay and billing pages (/pay, /billing), every split request page (/s: the split gets a new
//      token nobody has; the person can send it again), every verify link (/verify) with any passkey challenge issued for one, and
//      (production readiness R5-10) every pay-request page (/r) and the pay profile (/p), ended as STOP ends them.
//   2b. (send money) every saved send payee and any send flow waiting for a YES is cleared: none is trusted after a break-in (the person
//      types the details again). A payment already at the bank is not touched.
//   3. counts only are returned: links ended, failures by provider, tokens ended by kind. Never a token, a person or a provider message.
// It sends no message. --notify (off by default) only QUEUES the existing "link your bank once more" text: each cleared bank gets a fresh
// re-link token and relinkOwed, so the scheduler sends the usual re-link text when the server is started again.
// Without --yes nothing is changed and no provider is called: planLockdown says what would happen, read-only.
//
// FAIL-SAFE: a provider that fails or does not answer never stops the rest; the credential is cleared anyway (a stolen store must not
// hold a working credential). Tokens are ended for everyone, linked or not.
import { newToken } from '../brain/identity';
import { banksOf, revokeRecord } from '../bank/banks';
import { endRequestPages } from '../request/token';
import type { Providers } from '../bank';
import type { Vault } from '../bank/vault';
import type { BankProviderId, BankSync, Deps, Store, UserState } from '../types';

/** Each provider call gets this long before it counts as failed. */
export const LOCKDOWN_REVOKE_TIMEOUT_MS = 15_000;
/** How many people are worked on at once (each person's banks one after another). */
export const LOCKDOWN_CONCURRENCY = 4;

export interface TokenCounts { link: number; addBank: number; relink: number; pay: number; split: number; verify: number }
export interface LockdownCounts {
  people: number;
  /** Banks holding a credential (the ones a provider is asked to end). */
  banks: number;
  ended: number;
  failed: number;
  /** Failures by provider: counts only. */
  failedBy: Partial<Record<BankProviderId, number>>;
  tokens: TokenCounts;
  /** Re-link texts queued (--notify only). Nothing is ever sent from here. */
  queued: number;
  /**
   * Security audit (16 Nov, send money): saved send payees cleared. After a suspected break-in a planted or altered payee is the classic
   * fraud (the next "send £50 to Mum" pays someone else, and the person approves it at their bank), so none is trusted: the person types
   * the details again. A payment already at the bank is not touched (its approval link lives at Plaid, which ends it itself).
   */
  sendPayees: number;
  /** Send flows waiting for a YES (or for the details) ended: nothing of them was at Plaid yet. */
  sendFlows: number;
}

const zeroTokens = (): TokenCounts => ({ link: 0, addBank: 0, relink: 0, pay: 0, split: 0, verify: 0 });

/** The tokens one record holds now (live or not: every one is ended, so every one is counted). */
function tokensOf(state: UserState): TokenCounts {
  const t = zeroTokens();
  if (state.onboarding?.linkToken) t.link += 1;
  if (state.addBank) t.addBank += 1;
  for (const b of banksOf(state)) if (b.relinkToken) t.relink += 1;
  if (state.profile.payToken) t.pay += 1;
  if (state.profile.billingToken) t.pay += 1; // D1: the billing link's own token counts with the pay link's
  // Production readiness R5-10: the pay-request pages (/r) and the pay profile (/p) count with the pay links too (no new count name).
  t.pay += (state.requests ?? []).filter((r) => r.status === 'open' || r.status === 'claimed').length;
  if (state.payProfile && !state.payProfile.endedAt) t.pay += 1;
  t.split += (state.splits ?? []).filter((s) => !!s.token).length;
  t.verify += (state.verifyLinks ?? []).length;
  return t;
}

const add = (a: TokenCounts, b: TokenCounts): void => { for (const k of Object.keys(a) as (keyof TokenCounts)[]) a[k] += b[k]; };

/** What --yes would do, from the records alone. Read-only: nothing is changed and nothing is called. */
export function planLockdown(users: readonly UserState[]): LockdownCounts {
  const tokens = zeroTokens();
  let banks = 0;
  let sendPayees = 0;
  let sendFlows = 0;
  for (const u of users) {
    banks += banksOf(u).filter((b) => !!b.credential).length;
    add(tokens, tokensOf(u));
    sendPayees += u.sendPayees?.length ?? 0;
    if (u.flow?.type === 'send_money') sendFlows += 1;
  }
  return { people: users.length, banks, ended: 0, failed: 0, failedBy: {}, tokens, queued: 0, sendPayees, sendFlows };
}

/** Clears the saved send payees and any send flow (see LockdownCounts.sendPayees). Mutates `state`. Counts what it cleared. */
function clearSendMoney(state: UserState, counts: LockdownCounts): void {
  if (state.sendPayees) { counts.sendPayees += state.sendPayees.length; delete state.sendPayees; }
  if (state.flow?.type === 'send_money') { counts.sendFlows += 1; state.flow = undefined; }
}

/** Ends every token on the record. Mutates `state` (the caller saves it). */
export function endTokens(state: UserState, now: Date = new Date()): void {
  const ob = state.onboarding;
  if (ob?.linkToken) {
    ob.linkToken = newToken(); // known to nobody, and already expired (no issue time): the next link text makes a working one
    ob.linkTokenAt = '';
    ob.linkMeta = undefined;
  }
  delete state.addBank;
  for (const b of banksOf(state)) {
    delete b.relinkToken;
    delete b.relinkTokenAt;
    delete b.relinkMeta;
  }
  delete state.profile.payToken;
  delete state.profile.payTokenAt;
  delete state.profile.billingToken;
  delete state.profile.billingTokenAt;
  for (const s of state.splits ?? []) if (s.token) s.token = newToken();
  delete state.verifyLinks;
  if (state.passkey?.challenge) delete state.passkey.challenge;
  // R5-10: every pay-request page (/r, 60 days) and the pay profile (/p, until STOP) end too: they show the person's sort code and account
  // number. The same ending as STOP (request/token.ts endRequestPages); the next ask makes new links.
  endRequestPages(state, now);
}

/** The bank record without its connection (as bank/stopped.ts dropConnection, without the stop's own marker). */
function clearBank(bank: BankSync, notify: boolean, now: Date): void {
  delete bank.credential;
  delete bank.payeeOffer;
  bank.status = 'needs_relink';
  for (const k of ['relinkToken', 'relinkTokenAt', 'relinkMeta', 'relinkSentAt', 'relinkReason', 'graceFrom', 'accountsGoneSince',
    'consentExpiresAt', 'consentEstimated', 'reapproveAskedAt'] as const) delete bank[k];
  if (notify) {
    // Queued only: the scheduler sends the usual re-link text (and makes the link) when the server runs again.
    bank.relinkToken = newToken();
    bank.relinkTokenAt = now.toISOString();
    bank.relinkOwed = true;
  } else {
    bank.relinkOwed = false;
  }
}

async function withTimeout<T>(p: Promise<T>, ms: number, onTimeout: T): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const late = new Promise<T>((resolve) => { timer = setTimeout(() => resolve(onTimeout), ms); });
  try { return await Promise.race([p, late]); } finally { clearTimeout(timer); }
}

export interface LockdownOptions {
  store: Store;
  providers: Providers;
  vault: Vault;
  now?: () => Date;
  notify?: boolean;
  revokeTimeoutMs?: number;
}

/** The emergency stop (--yes). Each person is saved once their banks and tokens are done. Resolves with counts only. */
export async function runLockdown(o: LockdownOptions): Promise<LockdownCounts> {
  const now = o.now ?? (() => new Date());
  const notify = o.notify === true;
  const timeoutMs = o.revokeTimeoutMs ?? LOCKDOWN_REVOKE_TIMEOUT_MS;
  // revokeRecord needs only the providers, the vault and a log; the log is silent here (counts are printed instead, never a user id).
  const deps = { bank: { providers: o.providers, vault: o.vault }, log: () => {} } as unknown as Deps;
  const counts: LockdownCounts = { people: 0, banks: 0, ended: 0, failed: 0, failedBy: {}, tokens: zeroTokens(), queued: 0, sendPayees: 0, sendFlows: 0 };
  const people = [...o.store.list()];
  counts.people = people.length;

  const one = async (state: UserState): Promise<void> => {
    // Tokens first (counted, then ended), so a re-link token queued below by --notify is the only one left.
    add(counts.tokens, tokensOf(state));
    endTokens(state, now());
    clearSendMoney(state, counts);
    for (const bank of banksOf(state)) {
      // Audit 16 Nov: a bank with no credential (already needing a re-link, or none was ever stored) can still hold a sealed payee offer
      // (the person's own sort code and account number): it goes too. No provider is asked: there is nothing to end there.
      if (!bank.credential) { delete bank.payeeOffer; continue; }
      counts.banks += 1;
      const r = await withTimeout(revokeRecord(deps, state.profile.userId, bank), timeoutMs, 'failed' as const);
      if (r === 'done') counts.ended += 1;
      else {
        counts.failed += 1;
        counts.failedBy[bank.provider] = (counts.failedBy[bank.provider] ?? 0) + 1;
      }
      clearBank(bank, notify, now());
      if (notify) counts.queued += 1;
    }
    o.store.put(state);
  };

  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < people.length) {
      const state = people[next];
      next += 1;
      await one(state);
    }
  };
  await Promise.all(Array.from({ length: Math.min(LOCKDOWN_CONCURRENCY, people.length) }, worker));
  return counts;
}

/** The next steps printed after a run (fixed words; the runbook has the detail). */
export const LOCKDOWN_NEXT_STEPS = [
  'Next steps (runbook: "Emergency stop"):',
  '1. Keep the server stopped until the cause is found and closed.',
  '2. Change every key: npm run rekey -- <db> with STORE_KEY_NEXT and BANK_TOKEN_KEY_NEXT, then rotate ADMIN_SECRET and the provider secrets.',
  '3. Revoke at the provider\'s own dashboard any bank link counted as failed above.',
  '4. Nobody has been told. The usual "link your bank once more" text is queued only by a run with --yes --notify (off by default); otherwise nothing is sent to anyone.',
] as const;

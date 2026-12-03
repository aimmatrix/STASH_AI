// Live bank data (task 2.1): spending stays current from the bank.
//
// syncBank(deps, userId, now, opts) is THE one function that reads a linked bank again. The scheduler calls it
// from its 13:00 bank-feed slot (the virtual clock and the real one alike) and the router calls it on demand
// ("what did I spend today"). It opens the sealed credential (bank/vault.ts), asks the provider for everything
// since the last good sync (plus SYNC_OVERLAP_DAYS of overlap, so late and changed payments are caught), and
// lands it with mergeFetched (pure, below):
//   - a payment already stored is never added twice (the provider's own id);
//   - a pending payment and its booked copy are one payment (same id, same provider reference, or the same
//     merchant within PENDING_MATCH_WINDOW_DAYS: the same amount once the hold has left the bank's full pending
//     list, or a fuel/hotel/car hire hold settled for another amount); a pending payment that vanished is dropped;
//   - a cash log ("I spent 12 on lunch") is merged into the bank payment of the same amount that arrives within
//     MANUAL_MERGE_WINDOW_DAYS of it (either side), when exactly one pairing is possible; with two candidates
//     both are kept, because Stash never assumes (the safe side: the spend is counted, never dropped). No count of
//     these is kept: nothing ever read it (task 4.4 removed BankSync.ambiguousMerges).
// Days before today land silently (no message about old days, as in Phase 1's catch-up); only a payment dated
// today goes through the usual reactive rules (over-budget alert, pay landed, a question).
//
// One account the bank cannot read never stops the others (the last good day then stays put, so it catches up later);
// "not found" for EVERY account on syncs ACCOUNTS_GONE_DAYS apart counts as a consent that has ended.
// A sync whose user record was removed or replaced while it was out at the bank saves nothing.
//
// When the bank says the consent has ended (TrueLayer invalid_grant / 401, Mono reauthorisation required) the
// user is marked 'needs_relink', syncing stops, and the re-link text is owed ONCE (BankSync.relinkOwed): the
// scheduler sends it through the daily rule (scheduler/proactive.ts), never repeats it, and linking again
// (brain/linking.ts completeRelink) starts syncing again without touching their cash logs.
//
// Tokens are never logged: this file logs a user id, a provider and a status, nothing else.
import { readPayWith } from '../request/payWith';
import { oneCopyAcrossAccounts } from './truelayer';
import { sandboxCopiesOn, withoutSandboxCopies } from './sandboxCopies';
import type { BankSync, Deps, IsoDay, OutboundMessage, Pence, Txn, UserState } from '../types';
import { addDays, diffDays, toLocalIsoDay } from '../clock';
import { categoriseWithLibrary } from '../engine/categoryLibrary';
import { merchantName, normaliseKey } from '../engine/normalise';
import { afterNewTxns } from '../brain/events';
import { noteSyncPayments } from '../brain/largePaymentTurn';
import { noteSyncCredits } from '../brain/moneyInNote';
import { newToken } from '../brain/identity';
import { revokeLinked, stillThere } from '../brain/stop';
import { maskUserId, safeText } from '../log';
import { countOp } from '../opsCounters';
import { timeZoneFor } from './countries';
import * as lc from '../copy/linking';
import * as bc from '../copy/banks';
import { bankStateFrom, credentialDropped } from './state';
import { syncBankPause } from '../billing/bankPause';
import { applyConsentEnd } from './consent';
import { applySyncBalances } from './balances';
import { balanceOn, sendMoneyOn } from '../features';
import { isDollar } from '../money';
import { passkeyOn } from '../lock/config';
import { NOTICE_NOT_YOU } from '../copy/security';
import * as smCopy from '../copy/sendMoney';
import { canSend } from '../brain/sendMoneyTurn';
import { detailsLike } from '../brain/payeeTurn';
import { bankRelinkedTemplate, deliveryNotSent } from '../transport/templates';
import { ConsentError, LinkError, SyncError, type LinkedBank, type SyncResult } from './types';
import { KEY_ENV, VaultError, type Vault } from './vault';
import {
  MAX_BANKS, asHolderMoves, bankById, banksOf, dropRecord, dropSameAccountCopies, ensureIds, sameBankIds, heldOf, landAs, multiBankOn, newBankId, openCredential, otherOwnNames, ownedBy,
  holderNames, rereadOwn, revokeRecord, sameBank, tagLegacy,
} from './banks';

/** A cash log and a bank payment of the same amount this many days apart (either way) are the same payment. Bank dates are often a day or three later (weekends). */
export const MANUAL_MERGE_WINDOW_DAYS = 3;
/** A pending payment that settles for a different amount (a fuel pre-authorisation, a tip) is still the same payment when the booked amount is between these shares of the hold. */
export const PRE_AUTH_MIN_RATIO = 0.2;
export const PRE_AUTH_MAX_RATIO = 1.3;
/** A pending payment still stored after this many days, which the bank does not list, is dropped even when its pending list could not be read in full. */
export const PENDING_MAX_DAYS = 7;
/** Each sync re-reads this many days before the last good sync, so a late or changed payment is not missed. */
export const SYNC_OVERLAP_DAYS = 7;
/** A pending payment and a booked one with different ids are the same payment when amount and wording match within this many days. */
export const PENDING_MATCH_WINDOW_DAYS = 5;
/** A sync never reads further back than this, however long an account has been failing (the last good day only moves on when every account was read). */
export const MAX_SYNC_WINDOW_DAYS = 90;
/** The bank answering "not found" (404) for EVERY account on syncs this many days apart means the link is gone: treated as a consent that has ended. */
export const ACCOUNTS_GONE_DAYS = 3;
/** "What did I spend today" reads the bank again, but not more often than this. */
export const ON_DEMAND_MIN_MINUTES = 10;
/** A whole sync (all the calls to the bank) is given up on after this long. The scheduler never waits longer, so a hung bank cannot stall the ticker. */
export const SYNC_DEADLINE_MS = 60_000;
/** A sync that has been "running" longer than this is treated as dead, so a user is never stuck behind one (it is longer than SYNC_DEADLINE_MS). */
export const SYNC_STALE_MS = 90_000;
/** "What did I spend today" answers from what Stash already has when the bank has not answered within this long. */
export const ON_DEMAND_WAIT_MS = 4_000;

export type SyncStatus = 'ok' | 'needs_relink' | 'failed' | 'skipped';

export interface SyncOptions {
  reason: 'daily' | 'on_demand';
  /** Land everything without a message (the ticker's first sight of a user, and the on-demand read, whose reply carries the figure). */
  silent?: boolean;
}

export interface SyncOutcome {
  status: SyncStatus;
  /** New payments landed. */
  added: number;
  /** Cash logs merged into a bank payment. */
  merged: number;
  /** Any message the reactive rules sent (an over-budget alert, a pay-landed note, a question). */
  messages: OutboundMessage[];
  /** Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): one of several banks' consent ended in this sync (its re-link part is owed now). */
  brokeNow?: boolean;
}

const NOTHING = (status: SyncStatus): SyncOutcome => ({ status, added: 0, merged: 0, messages: [] });

// ---------------------------------------------------------------------------
// Landing fetched payments (pure)
// ---------------------------------------------------------------------------

const words = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const isCash = (t: Txn) => t.type === 'cash_manual';
const within = (a: IsoDay, b: IsoDay, days: number) => Math.abs(diffDays(a, b)) <= days;

/**
 * Merchants whose card hold (a pre-authorisation) is routinely settled for another amount: fuel, hotels, car hire. Only for these
 * may a booked payment of a different amount stand in for a pending one. Everywhere else a different amount is a different payment.
 */
export const PRE_AUTH_MERCHANTS = [
  'shell', 'bp', 'esso', 'texaco', 'jet', 'gulf', 'murco', 'fuel', 'petrol', 'filling station', 'motorway services',
  'hotel', 'hilton', 'marriott', 'travelodge', 'premier inn', 'holiday inn', 'hyatt', 'ibis', 'radisson',
  'hertz', 'avis', 'enterprise', 'europcar', 'sixt', 'car hire', 'car rental', 'airbnb',
] as const;
const preAuthKind = (t: Txn): boolean => {
  const w = ` ${words(`${t.description} ${t.counterparty ?? ''}`)} `;
  return PRE_AUTH_MERCHANTS.some((m) => w.includes(` ${m} `));
};
/**
 * Is this the same merchant? The engine's merchant key groups some brands under one heading (Shell, BP, Esso and Texaco are
 * all 'PETROL'), so the first word of the merchant's own cleaned name must match as well: Shell and BP are two merchants.
 */
const brand = (t: Txn): string => merchantName(t).split(' ')[0] ?? '';
const sameMerchant = (p: Txn, b: Txn): boolean => normaliseKey(p) === normaliseKey(b) && brand(p) === brand(b);
const direction = (p: Txn, b: Txn) => Math.sign(p.amount) === Math.sign(b.amount);
const aroundTheSameTime = (p: Txn, b: Txn) => diffDays(p.date, b.date) >= -1 && diffDays(p.date, b.date) <= PENDING_MATCH_WINDOW_DAYS;

/**
 * A fuel, hotel or car hire hold that settled for less (or a bit more): same merchant, a booked amount in the range of a
 * hold being settled, in the days after it. The hold may well still be listed by the bank.
 */
function settlesPreAuth(p: Txn, b: Txn): boolean {
  if (!p.pending || b.pending || !direction(p, b) || p.amount === b.amount || !aroundTheSameTime(p, b)) return false;
  const ratio = Math.abs(b.amount) / Math.abs(p.amount);
  return ratio >= PRE_AUTH_MIN_RATIO && ratio <= PRE_AUTH_MAX_RATIO && preAuthKind(p) && preAuthKind(b) && sameMerchant(p, b);
}

/**
 * The same amount at the same merchant (sameMerchant: the engine's merchant key and the merchant's own name, not a shared word), after the hold has gone from the
 * bank's pending list: the hold became this payment. Not while the hold is still listed beside it: then they are two purchases.
 */
function settlesSameAmount(p: Txn, b: Txn): boolean {
  return p.pending === true && !b.pending && direction(p, b) && p.amount === b.amount && aroundTheSameTime(p, b) && sameMerchant(p, b);
}

export interface MergeOptions {
  /** The provider listed ALL of its pending payments, so a stored pending one that is missing from it is gone. */
  pendingComplete: boolean;
  /** The bank's currency is the user's: a cash log may be merged into a payment. */
  mergeCash: boolean;
  /**
   * Linking again: the provider may give the same payments new ids (a new connection), so a payment with the same day,
   * amount and wording as one already stored (counted one for one) is the same payment.
   */
  contentDedupe?: boolean;
  /** The user's local day. A stored pending payment older than PENDING_MAX_DAYS that the bank does not list is dropped even when the list was incomplete. */
  today?: IsoDay;
  /**
   * Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): the OTHER banks' payments, which are not in `existing` and are never matched, merged or
   * dropped here. They count only as candidates for a cash log, so a log that could be a payment at either bank is kept (never assumed).
   */
  others?: readonly Txn[];
  /** Run 9 task 21.1: with contentDedupe, only the stored payments this says yes to are matched by day, amount and wording (the one record replaced). */
  contentScope?: (t: Txn) => boolean;
}

export interface MergeResult {
  /** What the user's transactions are after the transitions, removals and merges, WITHOUT the new payments. */
  kept: Txn[];
  /** The new payments to add (a payment that replaced its pending copy is not new). */
  added: Txn[];
  /** Cash logs merged away. */
  merged: number;
}

export function mergeFetched(existing: readonly Txn[], fetched: readonly Txn[], o: MergeOptions): MergeResult {
  const list: Txn[] = [...existing];
  const added: Txn[] = [];
  const booked = fetched.filter((t) => !t.pending);
  const pending = fetched.filter((t) => t.pending);
  const seenPending = new Set<string>();
  /** The pending payments the bank lists in this very fetch. */
  const listed = new Set(pending.map((t) => t.id));
  const ids = () => new Set([...list.map((t) => t.id), ...added.map((t) => t.id)]);

  // How many booked payments of each day, amount and wording are already stored (for the relink de-duplication).
  const stored = new Map<string, number>();
  // By the day the bank booked it (a settled payment keeps its spend day in `date`; a new connection reports the booking day).
  const contentKey = (t: Txn) => `${t.bookedOn ?? t.date}|${t.amount}|${words(t.description)}`;
  if (o.contentDedupe) for (const t of existing) if (!isCash(t) && !t.pending && (!o.contentScope || o.contentScope(t))) stored.set(contentKey(t), (stored.get(contentKey(t)) ?? 0) + 1);

  /**
   * The stored pending payment this booked one settles, or -1. Never assumed: the bank's own link first (reference); then, only when
   * the bank's pending list was read in full, the same amount at the same merchant once the hold is gone from that list, or a
   * pre-authorisation settled for another amount. With an incomplete pending list there is no guessing: the 7-day expiry deals with it.
   */
  const pendingFor = (b: Txn): number => {
    if (b.ref !== undefined) {
      const byRef = list.findIndex((x) => x.pending && x.ref === b.ref);
      if (byRef >= 0) return byRef;
    }
    if (!o.pendingComplete) return -1;
    let best = -1;
    let bestGap = Infinity;
    list.forEach((x, i) => {
      if (!(settlesPreAuth(x, b) || (settlesSameAmount(x, b) && !listed.has(x.id)))) return;
      const gap = Math.abs(diffDays(x.date, b.date));
      if (gap < bestGap) { best = i; bestGap = gap; }
    });
    return best;
  };
  const settle = (at: number, b: Txn) => {
    const p = list[at];
    // It keeps its category, and a cash log already merged into the hold stays merged into the booked payment. It also keeps the
    // day it was spent (the hold's day): moved to the booking day it would count in two days, or two weeks.
    const bookedOn = b.bookedOn ?? b.date;
    list[at] = {
      ...b, date: p.date, ...(bookedOn !== p.date ? { bookedOn } : {}),
      ...(p.category ? { category: p.category } : {}), ...(p.cashMatched ? { cashMatched: true as const } : {}),
      supersedes: [...(p.supersedes ?? []), p.id],
    };
  };

  for (const b of booked) {
    const at = list.findIndex((x) => x.id === b.id);
    if (at >= 0) {
      // The same payment again. If we had it as pending it is booked now: keep its category, take the booked facts.
      if (list[at].pending) settle(at, b);
      continue;
    }
    if (added.some((x) => x.id === b.id)) continue;
    // Pending then booked with a different id (and perhaps other wording or amount): the pending copy is replaced, not counted twice.
    const pi = pendingFor(b);
    if (pi >= 0) { settle(pi, b); continue; }
    if (o.contentDedupe) {
      const n = stored.get(contentKey(b)) ?? 0;
      if (n > 0) { stored.set(contentKey(b), n - 1); continue; }
    }
    added.push(b);
  }

  for (const p of pending) {
    seenPending.add(p.id);
    if (ids().has(p.id)) continue;
    // It was booked already and the bank still lists the hold: never count it again.
    if (list.some((x) => x.supersedes?.includes(p.id))) continue;
    // It was booked in the meantime (already stored, or in this very batch).
    if (p.ref !== undefined && (list.some((x) => !x.pending && x.ref === p.ref) || booked.some((x) => x.ref === p.ref))) continue;
    if (o.pendingComplete && added.some((x) => !x.pending && settlesPreAuth(p, x))) continue;
    added.push(p);
  }

  // A pending payment the bank no longer lists was cancelled or booked under another id. When the bank's pending list could
  // not be read in full it cannot be told, so only a pending payment older than PENDING_MAX_DAYS is dropped.
  let kept = list.filter((t) => {
    if (!t.pending || seenPending.has(t.id)) return true;
    if (o.pendingComplete) return false;
    return !(o.today && diffDays(t.date, o.today) > PENDING_MAX_DAYS);
  });

  // Cash logs and bank payments: merge only when exactly one pairing is possible.
  let merged = 0;
  if (o.mergeCash) {
    const cash = kept.filter((t) => isCash(t) && t.amount < 0);
    const newIds = new Set(added.map((t) => t.id));
    const bank = [...kept.filter((t) => !isCash(t) && t.amount < 0 && !t.cashMatched), ...added.filter((t) => t.amount < 0),
      ...(o.others ?? []).filter((t) => !isCash(t) && t.amount < 0 && !t.cashMatched)]
      .filter((t) => t.type !== 'transfer_own');
    const fits = (c: Txn, n: Txn) => c.amount === n.amount && within(c.date, n.date, mergeWindowDays(c.amount));
    const gone = new Set<string>();
    for (const c of cash) {
      const hits = bank.filter((n) => fits(c, n));
      // Only a payment that arrived in this sync can be merged into a log; one already here is left alone.
      if (!hits.some((n) => newIds.has(n.id))) continue;
      const only = hits[0];
      // Two payments could be this log, or two logs could be this payment, or the payment was already here before the
      // log was made: not sure, so both are kept.
      if (hits.length > 1 || cash.filter((x) => fits(x, only)).length > 1) {
        continue;
      }
      gone.add(c.id);
      const at = added.findIndex((x) => x.id === only.id);
      added[at] = { ...added[at], cashMatched: true };
      merged += 1;
    }
    if (gone.size > 0) kept = kept.filter((t) => !(isCash(t) && gone.has(t.id)));
  }
  return { kept, added, merged };
}

/**
 * A cash log that has just been made, and the one bank payment already synced that it may be (same amount, within
 * MANUAL_MERGE_WINDOW_DAYS, not matched to a log already). Exactly one candidate or none: with several Stash cannot tell
 * which to ask about, so it does not ask. The caller asks the user (router: the "same_payment" yes/no).
 */
export function lookalikeFor(cash: Txn, txns: readonly Txn[]): Txn | undefined {
  const hits = txns.filter((t) => !isCash(t) && !t.cashMatched && !t.pending && t.type !== 'transfer_own'
    && t.amount === cash.amount && within(t.date, cash.date, mergeWindowDays(cash.amount)));
  return hits.length === 1 ? hits[0] : undefined;
}

/** Hardening C3 (MON-9): under this amount a cash log and a bank payment of the same amount are only the same within a day either side. */
export const SMALL_MERGE_UNDER: Pence = 3000;
/** Hardening C3 (MON-9): the merge window for this amount: a day either side under SMALL_MERGE_UNDER, else MANUAL_MERGE_WINDOW_DAYS. */
export function mergeWindowDays(amount: Pence): number {
  return Math.abs(amount) < SMALL_MERGE_UNDER ? 1 : MANUAL_MERGE_WINDOW_DAYS;
}

/**
 * Hardening C3 (MON-3): a cash log just made and the one CARD payment on the same day whose amount is close but not equal (within 50p or
 * 10%, whichever is more): "spent 4 on coffee" and the £4.20 Pret. Exactly one, or none. Never merged here: the caller asks.
 */
export function nearLookalikeFor(cash: Txn, txns: readonly Txn[]): Txn | undefined {
  const typed = Math.abs(cash.amount);
  const room = Math.max(50, Math.round(typed / 10));
  const hits = txns.filter((t) => !isCash(t) && !t.cashMatched && !t.pending && t.type === 'card' && t.amount < 0
    && t.date === cash.date && t.amount !== cash.amount && Math.abs(Math.abs(t.amount) - typed) <= room);
  return hits.length === 1 ? hits[0] : undefined;
}

// ---------------------------------------------------------------------------
// One sync
// ---------------------------------------------------------------------------

/** Users whose sync is running now, and since when: a tick and an on-demand read never overlap for one user, and a sync that never came back stops blocking after SYNC_STALE_MS. */
const inFlight = new Map<string, { at: number }>();

/** Per vault (so per process): has the key problem been reported, and which users are paused until it is fixed. */
const keyTrouble = new WeakMap<Vault, { reported: boolean; paused: Set<string> }>();

/** Runs `work` but gives up (rejects) after `ms`. The work itself is left to finish or fail on its own; its late result is ignored. */
function withDeadline<T>(work: Promise<T>, ms: number, what: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new SyncError(`${what} timed out`)), ms); });
  work.catch(() => {}); // a failure after the deadline is not an unhandled rejection
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

/** The bank ended the consent: stop syncing and owe the user ONE re-link text. */
export function consentEnded(state: UserState, now: Date, bank: BankSync | undefined = state.bank): void {
  if (!bank || bank.status === 'needs_relink') return;
  countOp('consentEnded'); // (Production readiness: once per break, on the owner's health view)
  bank.status = 'needs_relink';
  bank.relinkToken = newToken();
  bank.relinkTokenAt = now.toISOString();
  bank.relinkOwed = true;
  bank.relinkSentAt = undefined;
}

export async function syncBank(
  deps: Deps, userId: string, now: Date, o: SyncOptions = { reason: 'daily' },
): Promise<SyncOutcome> {
  // Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): every bank, each on its own. Unset: exactly as before.
  if (multiBankOn()) return syncEveryBank(deps, userId, now, o);
  const state = deps.store.get(userId);
  const bank = state?.bank;
  const kit = deps.bank;
  if (!state || !bank || !kit) return NOTHING('skipped');
  if (bank.status !== 'ok' || !bank.credential) return NOTHING('skipped');
  if (o.reason === 'on_demand' && bank.lastSyncAt && now.getTime() - new Date(bank.lastSyncAt).getTime() < ON_DEMAND_MIN_MINUTES * 60_000) return NOTHING('skipped');
  // A user whose stored credential cannot be opened (the key was lost or changed) is left alone until the key works.
  if (keyTrouble.get(kit.vault)?.paused.has(userId)) return NOTHING('skipped');
  // One sync at a time for a user; one that has been running for longer than it can have been is dead and no longer blocks.
  const running = inFlight.get(userId);
  if (running && Date.now() - running.at < SYNC_STALE_MS) return NOTHING('skipped');
  const mine = { at: Date.now() };
  inFlight.set(userId, mine);
  try {
    return await withDeadline(runSync(deps, userId, now, o, () => inFlight.get(userId) === mine, (s) => s?.bank), SYNC_DEADLINE_MS, 'bank sync');
  } catch (err) {
    // The bank did not answer in time (or something unexpected broke): the data stays as it was, the next sync tries again.
    deps.log?.(`bank sync ${maskUserId(userId)} (${bank.provider}): ${err instanceof SyncError ? safeText(err.message) : 'sync failed'}`);
    return NOTHING('failed');
  } finally {
    if (inFlight.get(userId) === mine) inFlight.delete(userId);
  }
}

/**
 * Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): THE sync with several banks. Each bank is read on its own, one after the other, each with
 * its own deadline: one bank failing (an outage, a consent that ended, a credential that cannot be opened) never stops another, and
 * each lands only its own payments (runSync with `multi`). One sync at a time for a user, as before. The outcome is 'ok' when any bank
 * was read; `brokeNow` says a bank's consent ended in this sync (the scheduler then sends the re-link part, as for one bank).
 */
async function syncEveryBank(deps: Deps, userId: string, now: Date, o: SyncOptions): Promise<SyncOutcome> {
  const state = deps.store.get(userId);
  const kit = deps.bank;
  if (!state || !kit || banksOf(state).length === 0) return NOTHING('skipped');
  if (ensureIds(state)) deps.store.put(state);
  if (keyTrouble.get(kit.vault)?.paused.has(userId)) return NOTHING('skipped');
  const running = inFlight.get(userId);
  if (running && Date.now() - running.at < SYNC_STALE_MS) return NOTHING('skipped');
  const mine = { at: Date.now() };
  inFlight.set(userId, mine);
  const outcomes: SyncOutcome[] = [];
  try {
    for (const id of banksOf(state).map((b) => b.id!)) {
      if (inFlight.get(userId) !== mine) break; // overtaken (cannot happen while this holds the lock, but never write after it)
      const live = deps.store.get(userId);
      const bank = bankById(live, id);
      if (!live || live !== state || !bank) continue;
      if (bank.status !== 'ok' || !bank.credential) continue;
      if (o.reason === 'on_demand' && bank.lastSyncAt && now.getTime() - new Date(bank.lastSyncAt).getTime() < ON_DEMAND_MIN_MINUTES * 60_000) continue;
      if (keyTrouble.get(kit.vault)?.paused.has(userId)) break;
      mine.at = Date.now(); // each bank has its own time: a slow first bank never makes the lock look dead while the next one runs
      const before = bank.status;
      try {
        const out = await withDeadline(runSync(deps, userId, now, o, () => inFlight.get(userId) === mine, (s) => bankById(s, id), true), SYNC_DEADLINE_MS, 'bank sync');
        outcomes.push(before === 'ok' && out.status === 'needs_relink' ? { ...out, brokeNow: true } : out);
      } catch (err) {
        deps.log?.(`bank sync ${maskUserId(userId)} (${bank.provider}): ${err instanceof SyncError ? safeText(err.message) : 'sync failed'}`);
        outcomes.push(NOTHING('failed'));
      }
    }
  } finally {
    if (inFlight.get(userId) === mine) inFlight.delete(userId);
  }
  if (outcomes.length === 0) return NOTHING('skipped');
  const status: SyncStatus = outcomes.some((x) => x.status === 'ok') ? 'ok'
    : outcomes.some((x) => x.status === 'needs_relink') ? 'needs_relink'
      : outcomes.some((x) => x.status === 'failed') ? 'failed' : 'skipped';
  return {
    status,
    added: outcomes.reduce((n, x) => n + x.added, 0),
    merged: outcomes.reduce((n, x) => n + x.merged, 0),
    messages: outcomes.flatMap((x) => x.messages),
    ...(outcomes.some((x) => x.brokeNow) ? { brokeNow: true } : {}),
  };
}

/**
 * `stillMine()` is false once this sync has been given up on (its deadline passed, perhaps a newer sync has started): from then on
 * it lands nothing and decides nothing. The one thing it may still do is keep a new credential the bank issued to it, and only when
 * the stored credential is still the one this sync holds (a newer one is never overwritten with an older one).
 */
async function runSync(
  deps: Deps, userId: string, now: Date, o: SyncOptions, stillMine: () => boolean,
  /** The bank record this sync reads, found again in a (possibly newer) state: state.bank, or (MULTI_BANK_ENABLED=1) the record by id. */
  pick: (s: UserState | undefined) => BankSync | undefined,
  /** Run 9 task 21.1: one bank of several. Only this record's payments are matched (bank/banks.ts ownedBy); nothing else is touched. */
  multi = false,
): Promise<SyncOutcome> {
  const state = deps.store.require(userId);
  const bank = pick(state)!;
  const kit = deps.bank!;
  const log = (line: string) => deps.log?.(`bank sync ${maskUserId(userId)} (${bank.provider}): ${line}`);
  /**
   * Is the store's record for this user still the one this sync read? A panel reset (store.remove) or a fresh sign-up for the
   * same id while the sync was out at the bank replaces it: then nothing this sync learned may be saved (it would bring the
   * removed user, and their sealed credential, back). The store hands out the live object, so this is an identity check.
   */
  // Run 9 task 21.1: with several banks the record must still be held too (removed while out at the bank: nothing is saved).
  const sameRecord = () => deps.store.get(userId) === state && (!multi || pick(state) === bank);
  const discarded = () => { log('the user record was removed or replaced during the sync; its result is dropped'); return NOTHING('failed'); };
  const tz = timeZoneFor(state.profile);
  const today = toLocalIsoDay(now, tz);
  let clear: string;
  try {
    clear = kit.vault.open(bank.credential!, userId);
  } catch {
    // The key is lost, changed or missing. One clear operator line for the whole process (never a text to a user, never per user per day),
    // and this user's sync waits until the key works (a restart with the right key starts it again).
    const t = keyTrouble.get(kit.vault) ?? { reported: false, paused: new Set<string>() };
    keyTrouble.set(kit.vault, t);
    // Review 25.1 finding 2 (MULTI_BANK_ENABLED=1): only THIS bank is skipped; the user's other banks keep syncing. Opening a sealed
    // credential is local (no provider call), so trying it again each sync costs nothing. One bank: the user waits, as before.
    if (!multi) t.paused.add(userId);
    if (!t.reported) {
      t.reported = true;
      deps.log?.(`OPERATOR: stored bank credentials cannot be opened with ${KEY_ENV} (it is missing, lost or changed). Live bank sync is paused for the users it affects until it is fixed and the server restarted. Nobody is messaged.`);
    }
    return NOTHING('failed');
  }

  /** The credential in the store right now, opened (undefined when there is none or it cannot be opened). */
  const stored = (): string | undefined => {
    const b = pick(deps.store.get(userId));
    try { return b?.credential ? kit.vault.open(b.credential, userId) : undefined; } catch { return undefined; }
  };
  /**
   * The credential this sync holds now: the one it began with, then each one the bank issued to it that it stored. A stored
   * credential that is not this one was put there by someone else (a newer sync, a re-link): this sync has been overtaken.
   */
  let held = clear;
  /** Keep a credential the bank has just issued, unless a newer sync (or a re-link) has moved the stored one on already. */
  const keep = (next: string) => {
    const live = deps.store.get(userId);
    const current = stored();
    const liveBank = pick(live);
    if (live !== state || !live || !liveBank || current !== held || next === current) return;
    try {
      liveBank.credential = kit.vault.seal(next, userId);
      deps.store.put(live);
      held = next;
    } catch (err) {
      log(err instanceof VaultError ? safeText(err.message) : 'the new credential was not stored');
    }
  };

  let res: SyncResult;
  try {
    const earliest = addDays(today, -MAX_SYNC_WINDOW_DAYS);
    const from = addDays(bank.lastSyncDay ?? today, -SYNC_OVERLAP_DAYS);
    res = await kit.providers[bank.provider].sync({
      credential: clear, accounts: bank.accounts, ownNames: bank.ownNames, ...(bank.ownMasks?.length ? { ownMasks: bank.ownMasks } : {}),
      from: from < earliest ? earliest : from, to: today, now, tz, onCredential: keep,
      ...(balanceOn() ? { balances: true as const } : {}), // BALANCE_ENABLED=1 only: the balances too (bank/balances.ts)
      ...(state.profile.currency && isDollar(state.profile.currency) ? { currency: state.profile.currency } : {}), // CA/US only
    });
  } catch (err) {
    if (err instanceof ConsentError) {
      // Only if this sync still holds the live credential (the one it began with, or the one the bank rotated to for it and it
      // stored): an older sync whose token was replaced by someone else would get "invalid" from the bank for that reason alone,
      // and the user must not be told to link again for it.
      if (!stillMine() || stored() !== held) {
        log('an older sync was refused because the credential has moved on; ignored');
        return NOTHING('failed');
      }
      if (!sameRecord()) return discarded();
      consentEnded(state, now, bank);
      deps.store.put(state);
      log('the bank consent has ended; waiting for the user to link again');
      return NOTHING('needs_relink');
    }
    log(err instanceof SyncError ? safeText(err.message) : 'sync failed');
    return NOTHING('failed');
  }

  if (res.credential) keep(res.credential);
  if (!stillMine()) return NOTHING('failed'); // given up on while it was waiting: a newer sync owns the data now
  if (!sameRecord()) return discarded();

  // Accounts the bank could not read this time. The others still land; the last good day only moves on when all were read.
  const failed = res.failedAccounts ?? [];
  const total = Math.max(1, bank.accounts.length);
  if (failed.length > 0) {
    const statuses = [...new Set(failed.map((st) => (st === undefined ? 'no answer' : String(st))))].join(', ');
    deps.log?.(`OPERATOR: bank sync ${maskUserId(userId)} (${bank.provider}): ${Math.min(failed.length, total)} of ${total} accounts could not be read (${statuses}${res.failedCodes?.length ? `: ${res.failedCodes.slice(0, 3).join(', ')}` : ''}).`);
  }
  if (failed.length >= total) {
    // Nothing was read. "Not found" for every account, day after day, means the link is gone (closed or unlinked at the bank).
    if (failed.every((st) => st === 404)) {
      bank.accountsGoneSince ??= today;
      if (diffDays(bank.accountsGoneSince, today) >= ACCOUNTS_GONE_DAYS) {
        consentEnded(state, now, bank);
        deps.store.put(state);
        log('every account has been "not found" for days; waiting for the user to link again');
        return NOTHING('needs_relink');
      }
    } else {
      bank.accountsGoneSince = undefined;
    }
    deps.store.put(state);
    return NOTHING('failed');
  }
  bank.accountsGoneSince = undefined;

  // Owner demo, 15 Nov 2026: copies of the sandbox mock bank's purchases stored before oneCopyAcrossAccounts are taken out (cash logs
  // and anything a split or receipt points at are kept).
  if (res.sandboxMock) {
    const keep = referencedIds(state);
    const one = new Set(oneCopyAcrossAccounts(state.txns.filter((t) => !isCash(t) && !t.pending)).map((t) => t.id));
    state.txns = state.txns.filter((t) => isCash(t) || t.pending || one.has(t.id) || keep.has(t.id));
  }
  let m: MergeResult;
  if (multi) {
    // Run 9 task 21.1: this bank's own payments (and the cash logs) only. Another bank's payment of the same day, amount and wording is
    // never matched, merged or dropped for it, and a pending payment of another bank is never "gone" because this bank does not list it.
    state.txns = dropSameAccountCopies(state, referencedIds(state));
    const mine = state.txns.filter((t) => isCash(t) || ownedBy(t, bank, state));
    const others = state.txns.filter((t) => !isCash(t) && !ownedBy(t, bank, state));
    const fetched = landAs(res.txns, bank, { otherNames: otherOwnNames(state, [bank]), heldIds: new Set(others.map((t) => t.id)), held: new Map(others.map((t) => [t.id, t])), sameBankIds: sameBankIds(state, bank) });
    m = mergeFetched(mine, fetched, { pendingComplete: res.pendingComplete, mergeCash: res.currency === state.profile.currency, today, others });
    state.txns = others.length > 0 ? [...others, ...m.kept] : m.kept;
  } else {
    m = mergeFetched(state.txns, res.txns, { pendingComplete: res.pendingComplete, mergeCash: res.currency === state.profile.currency, today });
    state.txns = m.kept;
  }
  // Owner demo, 17 Nov 2026: a sandbox copy of a payment already stored never lands again (bank/sandboxCopies.ts withoutSandboxCopies),
  // under the same switch as the router's clean-up, so the two always agree.
  let fresh = sandboxCopiesOn(state) ? withoutSandboxCopies(state.txns, m.added) : m.added;
  // Own-name follow-up (3 Dec 2026): a transfer to or from the person's own name is a move between their accounts, in what is stored
  // (read again: bank/banks.ts rereadOwn) and in what is new.
  fresh = ownNameMoves(state, fresh, [], log);
  if (deps.library && fresh.length > 0) {
    fresh = (await categoriseWithLibrary(fresh, { library: deps.library, llm: deps.llm, country: state.profile.country ?? 'GB', now, rules: state.rules })).txns;
  }
  if (!sameRecord()) return discarded();
  if (failed.length === 0) bank.lastSyncDay = today;
  bank.lastSyncAt = now.toISOString();
  // Run 9 task 21.2 (CONSENT_WARN_ENABLED=1 only; unset, nothing changes): the consent's end as the provider says it now (TrueLayer /me,
  // UNVERIFIED until Terra T-B4 sandbox check), else the estimate from linkedAt (bank/consent.ts).
  applyConsentEnd(bank, res.consentExpiresAt);
  if (balanceOn()) applySyncBalances(bank, res.balances, now); // BALANCE_ENABLED=1 only (bank/balances.ts); never logged
  noteSyncPayments(state, fresh, o, now); // run 9 task 23.1 (LARGE_PAYMENT_ENABLED=1 only; unset, nothing): the payments new in this sync
  noteSyncCredits(state, fresh, o); // NOTIFY_PREFS_ENABLED=1 and the person asked for it only: the payments in new in this sync (brain/moneyInNote.ts)
  deps.store.put(state);

  // Old days land silently; what is dated today goes through the reactive rules (unless the caller wants it quiet).
  const old = fresh.filter((t) => t.date < today);
  const current = fresh.filter((t) => t.date >= today);
  const messages: OutboundMessage[] = [];
  if (old.length > 0) await afterNewTxns(deps, userId, old, { source: 'bank', silent: true });
  if (current.length > 0) messages.push(...await afterNewTxns(deps, userId, current, { source: 'bank', ...(o.silent ? { silent: true } : {}) }));
  return { status: 'ok', added: fresh.length, merged: m.merged, messages };
}

/** The account names a connection that is landing brings (its holder's name may be one: bank/own.ts holderNamed). */
const linkedNames = (linked: LinkedBank): (string | undefined)[] => [...(linked.ownNames ?? []), ...linked.accounts.map((a) => a.name)];

/**
 * Own-name follow-up (3 Dec 2026): once a linked bank (or the sign-up name) gives the person's own name, a transfer to or from that
 * name is a move between their own accounts. The stored payments are read again (bank/banks.ts rereadOwn) and the new ones are marked
 * before they are categorised. `extra`: the names of a bank landing right now, which the state does not hold yet.
 */
function ownNameMoves(state: UserState, fresh: Txn[], extra: readonly (string | undefined)[], log?: (m: string) => void): Txn[] {
  const holders = holderNames(state, extra);
  const reread = rereadOwn(state, holders);
  if (reread > 0) log?.(`${reread} stored payment(s) read again now the person's own name is known`);
  return asHolderMoves(fresh, holders);
}

// ---------------------------------------------------------------------------
// Linking again
// ---------------------------------------------------------------------------

/**
 * Production readiness (R6-2, second lock): the bank gave a key that could not be stored, so this connection could never be read again or
 * ended. It is ended at the bank now and refused before anything is merged or kept: the link page says so, and the link page's own claim
 * is undone (server/linkRoutes.ts), so the link Stash texted works again.
 */
async function refuseDroppedCredential(deps: Deps, linked: LinkedBank, next: BankSync | null, userId: string): Promise<void> {
  if (!credentialDropped(linked, next)) return;
  await revokeLinked(deps, linked, userId);
  throw new LinkError(lc.LINK_NOT_KEPT);
}

/**
 * The user linked their bank again after the consent ended (the same bank or a new one). Their cash logs stay;
 * every payment already stored stays once (by id, and by day, amount and wording when the new connection gives
 * the same payments new ids); only what is new lands, silently (old days). Syncing starts again from today, and
 * the one re-link text is cleared so a later expiry can send its own. Throws LinkError when the account is in
 * another currency (the history in the store would stop adding up).
 */
export async function completeRelink(deps: Deps, state: UserState, linked: LinkedBank, recordId?: string): Promise<{ added: number; merged: number }> {
  // Run 9 task 21.1 (MULTI_BANK_ENABLED=1 only): the re-link replaces the one record whose reconnect link this was, whichever bank they pick.
  if (multiBankOn()) {
    const r = await landBank(deps, state, linked, { kind: 'relink', ...(recordId ? { id: recordId } : {}) });
    return { added: r.added, merged: r.merged };
  }
  // A user linked before live sync existed has no bank state yet: linking again is how they get one.
  if (linked.currency !== state.profile.currency) {
    throw new LinkError("That account isn't in the same currency as your Stash, so I can't use it. Pick an account in your usual currency.");
  }
  const userId = state.profile.userId;
  // Deleted (or replaced) while the bank page was open (task 5.1): nothing is saved or sent, and the new consent is ended at the provider.
  if (!stillThere(deps, state)) { await revokeLinked(deps, linked, userId); return { added: 0, merged: 0 }; }
  const now = deps.clock.now();
  const today = toLocalIsoDay(now, timeZoneFor(state.profile));
  const next = bankStateFrom(linked, { vault: deps.bank?.vault, userId, today, now, log: deps.log });
  await refuseDroppedCredential(deps, linked, next, userId);
  const m = mergeFetched(state.txns, linked.txns.filter((t) => t.date <= today), { pendingComplete: false, mergeCash: true, contentDedupe: true, today });
  state.txns = m.kept;
  let fresh = ownNameMoves(state, m.added, linkedNames(linked));
  if (deps.library && fresh.length > 0) {
    fresh = (await categoriseWithLibrary(fresh, { library: deps.library, llm: deps.llm, country: state.profile.country ?? 'GB', now, rules: state.rules })).txns;
    if (!stillThere(deps, state)) { await revokeLinked(deps, linked, userId); return { added: 0, merged: 0 }; }
  }
  if (next) state.bank = next;
  if (state.onboarding) {
    state.onboarding.provider = linked.provider;
    state.onboarding.institution = linked.institution;
    state.onboarding.accounts = linked.accounts.length;
  }
  deps.store.put(state);
  if (fresh.length > 0) await afterNewTxns(deps, userId, fresh, { source: 'bank', silent: true });
  if (!stillThere(deps, state)) { await revokeLinked(deps, linked, userId); return { added: 0, merged: 0 }; }
  // Possibly sent without a recent text from them (they finished the bank page from the re-link button): outside the WhatsApp window it
  // goes as its template (task 8.1). If it cannot go it is only logged: the syncing itself is what matters, and nothing else is owed.
  // Run 9 task 22.1 (BANK_REQUIRED=1 only; unset there is no bank-lock pause and this is null): the lock lifted, so a bank-lock pause is
  // resumed now and the confirmation says so in one line.
  const payments = lc.paymentsBackLine(await syncBankPause(deps, state, now, { immediate: true }));
  const done = await deps.send(userId, 'reply', lc.relinkDone(payments), { template: bankRelinkedTemplate() ?? undefined });
  if (deliveryNotSent(done)) deps.log?.(`relinked ${maskUserId(userId)}: the confirmation was not sent (${done.delivery?.status})`);
  if (stillThere(deps, state)) deps.store.put(state);
  return { added: fresh.length, merged: m.merged };
}

// ---------------------------------------------------------------------------
// Several banks (run 9 task 21.1, MULTI_BANK_ENABLED=1 only)
// ---------------------------------------------------------------------------

/** How a new connection came in: the reconnect link of one record (its id), or an "add a bank" link page. */
export type LandMode = { kind: 'relink'; id?: string } | { kind: 'add' };

export const CURRENCY_MISMATCH = "That account isn't in the same currency as your Stash, so I can't use it. Pick an account in your usual currency.";

/**
 * A new bank connection lands (MULTI_BANK_ENABLED=1 only; the switch-off path is completeRelink above, unchanged):
 *  - from a broken bank's reconnect link: it REPLACES that record, whichever bank they picked;
 *  - from an "add a bank" link: the same bank as a record already held (same provider and name, or an account id already held:
 *    bank/banks.ts sameBank) REPLACES that record; any other bank is ADDED (at most MAX_BANKS; past that it is refused and the new
 *    consent is ended at the provider, since nothing of it is kept).
 * A replaced record keeps its id, so its stored payments stay its own; another record that is the same bank as the new connection is
 * folded into it (its credential revoked, its payments now the replaced record's), so one bank never has two connections.
 * MONEY RULES:
 *  - only the replaced record's payments (and the cash logs) are matched: by the provider's id, and by day, amount and wording only
 *    inside the one record replaced (contentScope). Another bank's look-alike payment is never dropped or merged for it;
 *  - a bank removed earlier and linked again takes back its old id (removedBanks), so its stored payments are matched once, never
 *    counted twice;
 *  - each replaced credential is revoked at the provider AFTER the new one is stored, best effort (bank/banks.ts revokeRecord: logged
 *    without the token, never blocking), and never when it is the very credential the new connection uses (a Mono account id can be).
 * Throws LinkError when the account is in another currency (the history would stop adding up), as completeRelink does.
 */
export async function landBank(
  deps: Deps, state: UserState, linked: LinkedBank, mode: LandMode,
): Promise<{ added: number; merged: number; outcome: 'added' | 'replaced' | 'none' }> {
  if (linked.currency !== state.profile.currency) {
    // Adding: nothing of the new consent is kept, so it is ended at the provider (a re-link leaves it, as completeRelink does).
    if (mode.kind === 'add') await revokeLinked(deps, linked, state.profile.userId);
    throw new LinkError(CURRENCY_MISMATCH);
  }
  if (linked.provider === 'demo') throw new LinkError('The demo bank cannot be added here.', false);
  const userId = state.profile.userId;
  const none = { added: 0, merged: 0, outcome: 'none' as const };
  // Deleted (or replaced) while the bank page was open, or (adding) they texted STOP: nothing is saved and the new consent is ended.
  if (!stillThere(deps, state) || (mode.kind === 'add' && state.profile.stopped)) { await revokeLinked(deps, linked, userId); return none; }
  const now = deps.clock.now();
  const today = toLocalIsoDay(now, timeZoneFor(state.profile));
  const next = bankStateFrom(linked, { vault: deps.bank?.vault, userId, today, now, log: deps.log })!;
  await refuseDroppedCredential(deps, linked, next, userId);
  tagLegacy(state);
  ensureIds(state);
  const banks = banksOf(state);
  const matches = (b: BankSync) => sameBank(linked, heldOf(state, b));
  const target = (mode.kind === 'relink' ? (mode.id ? bankById(state, mode.id) : state.bank) : undefined) ?? banks.find(matches);
  const extras = banks.filter((b) => b !== target && matches(b));
  if (!target && banks.length >= MAX_BANKS) {
    await revokeLinked(deps, linked, userId);
    throw new LinkError(`You can link up to ${MAX_BANKS} banks. Remove one first: reply "my banks" in the chat to see them.`, false);
  }
  const tomb = target ? undefined : (state.removedBanks ?? []).find((r) => sameBank(linked, r));
  const id = target?.id ?? tomb?.id ?? newBankId();
  // A second record of the same bank is folded in: its payments become this record's (matched by the provider's id only, never by content).
  const extraIds = new Set(extras.map((b) => b.id!));
  const folded = new Set(state.txns.filter((t) => t.bankId && extraIds.has(t.bankId)).map((t) => t.id));
  if (folded.size > 0) state.txns = state.txns.map((t) => (folded.has(t.id) ? { ...t, bankId: id } : t));

  const mine = state.txns.filter((t) => isCash(t) || t.bankId === id);
  const others = state.txns.filter((t) => !isCash(t) && t.bankId !== id);
  const fetched = landAs(linked.txns.filter((t) => t.date <= today), { id } as BankSync, {
    otherNames: otherOwnNames(state, [...(target ? [target] : []), ...extras]), heldIds: new Set(others.map((t) => t.id)), held: new Map(others.map((t) => [t.id, t])),
  });
  // Matching by day, amount and wording is for the SAME bank's payments given new ids by a new consent. A reconnect link where they
  // picked another bank (a name on file that differs, no account in common) has nothing of the old bank's to match: nothing is matched
  // by content then. With no name on file it cannot be told, so the match stays (the base behaviour: never a double count).
  const targetHeld = target ? heldOf(state, target) : undefined;
  const sameAsTarget = !!targetHeld && (sameBank(linked, targetHeld) || !targetHeld.institution);
  const m = mergeFetched(mine, fetched, {
    // Review 25.1 finding 1: a folded record IS the same bank as the new connection (sameBank), so its payments are matched by day,
    // amount and wording too (a new consent gives new ids). The target's own payments only when it is the same bank (sameAsTarget).
    pendingComplete: false, mergeCash: true, contentDedupe: sameAsTarget || Boolean(tomb) || folded.size > 0,
    contentScope: (t) => t.bankId === id && (folded.has(t.id) || sameAsTarget || Boolean(tomb)), today, others,
  });
  state.txns = others.length > 0 ? [...others, ...m.kept] : m.kept;
  let fresh = ownNameMoves(state, m.added, linkedNames(linked));
  if (deps.library && fresh.length > 0) {
    fresh = (await categoriseWithLibrary(fresh, { library: deps.library, llm: deps.llm, country: state.profile.country ?? 'GB', now, rules: state.rules })).txns;
    if (!stillThere(deps, state)) { await revokeLinked(deps, linked, userId); return none; }
  }
  next.id = id;
  next.institution = linked.institution;
  next.linkedAt = now.toISOString();
  const replaced = [...(target ? [target] : []), ...extras];
  const kept = banksOf(state).filter((b) => !extras.includes(b)).map((b) => (b === target ? next : b));
  if (!target) kept.push(next);
  state.bank = kept[0];
  if (kept.length > 1) state.moreBanks = kept.slice(1);
  else delete state.moreBanks;
  if (tomb) {
    const rest = (state.removedBanks ?? []).filter((r) => r.id !== tomb.id);
    if (rest.length > 0) state.removedBanks = rest; else delete state.removedBanks;
  }
  if (state.bankRemoveAsk && !bankById(state, state.bankRemoveAsk.id)) delete state.bankRemoveAsk;
  delete state.bankRemovedAt;
  if (state.onboarding && state.bank === next) {
    state.onboarding.provider = linked.provider;
    state.onboarding.institution = linked.institution;
    state.onboarding.accounts = linked.accounts.length;
  }
  deps.store.put(state);
  // The replaced credentials are ended at the provider now the new one is stored: best effort, never the new one itself.
  for (const old of replaced) {
    const clear = openCredential(deps, userId, old);
    if (clear !== undefined && clear === linked.credential) continue;
    await revokeRecord(deps, userId, old);
  }
  if (fresh.length > 0) await afterNewTxns(deps, userId, fresh, { source: 'bank', silent: true });
  if (!stillThere(deps, state)) { await revokeLinked(deps, linked, userId); return none; }
  const label = linked.institution.replace(/\s+/g, ' ').trim().slice(0, 40) || 'your bank';
  // Run 9 task 22.1 (BANK_REQUIRED=1 only): if this lifted the lock, a bank-lock pause is resumed now, with one line in the confirmation.
  const payments = lc.paymentsBackLine(await syncBankPause(deps, state, now, { immediate: true }));
  const withPay = (t: string) => (payments ? `${t}\n${payments}` : t);
  const withNotice = (t: string) => (passkeyOn() ? `${t}\n${NOTICE_NOT_YOU}` : t);
  const done = mode.kind === 'relink'
    ? await deps.send(userId, 'reply', lc.relinkDone(payments), { template: bankRelinkedTemplate() ?? undefined })
    // Security S6.4 (PASSKEY_ENABLED=1 only): "Not you? Reply NOT ME." as its own line on this very confirmation (it already names the bank
    // that was linked): the answer to their own finished bank page, never a message of its own. Unset: exactly as before.
    : await deps.send(userId, 'bank_linked', withNotice(withPay(target ? bc.bankReplaced(label) : bc.bankAdded(label))));
  if (deliveryNotSent(done)) deps.log?.(`bank landed ${maskUserId(userId)}: the confirmation was not sent (${done.delivery?.status})`);
  // Intent push (20 Nov 2026): a send asked for in the last 30 minutes, before any bank could pay, is offered again now one can (a yes
  // runs it as typed: brain/offer.ts; the read-back and YES still come before anything is set up).
  const waiting = state.sendWaiting;
  delete state.sendWaiting;
  // Production readiness (R2-2): a waiting send kept before this fix with bank details in it is dropped, never texted back.
  // ("Pay with Stash", 24 Nov 2026: a pay page's message carries its link, never bank details: it is offered by its first line.)
  if (waiting && (!detailsLike(waiting.text) || (waiting.shown && readPayWith(waiting.text))) && mode.kind !== 'relink' && !deliveryNotSent(done) && now.getTime() - Date.parse(waiting.at) <= 30 * 60_000 && sendMoneyOn() && canSend(state, deps)) {
    const ask = await deps.send(userId, 'question', smCopy.carryOn(waiting.shown ?? waiting.text));
    if (ask?.id && !deliveryNotSent(ask)) state.offer = { command: waiting.text, at: now.toISOString(), outId: ask.id };
  }
  if (stillThere(deps, state)) deps.store.put(state);
  return { added: fresh.length, merged: m.merged, outcome: target ? 'replaced' : 'added' };
}

/**
 * Removes one bank (MULTI_BANK_ENABLED=1 only; brain/banksTurn.ts after a REMOVE): the credential is revoked at the provider (best effort),
 * then the record and its credential are dropped. Its payments already stored stay; nothing reads it again.
 */
export async function removeBank(
  deps: Deps, state: UserState, id: string, now: Date,
): Promise<{ rec: BankSync; revoked: 'none' | 'done' | 'failed' } | undefined> {
  const rec = bankById(state, id);
  if (!rec) return undefined;
  const revoked = await revokeRecord(deps, state.profile.userId, rec);
  const live = bankById(state, id);
  if (live) dropRecord(state, live, now);
  return { rec, revoked };
}

/** Payments something else points at (a split, a receipt): never removed as a copy. */
function referencedIds(state: UserState): Set<string> {
  const ids = new Set<string>();
  for (const sp of state.splits ?? []) if (sp.spendTxnId) ids.add(sp.spendTxnId);
  for (const b of state.baskets ?? []) if (b.txnId) ids.add(b.txnId);
  return ids;
}

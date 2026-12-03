// Run 9 task 21.1 (R2): more than one bank. MULTI_BANK_ENABLED=1 only (multiBankOn): unset (or '0', 'true', ' 1', anything but exactly
// '1') nothing here is called on a path that writes, state.moreBanks is never written, and every bank read is state.bank as before.
//
// The data is additive: state.bank stays the FIRST bank, the others are state.moreBanks, and banksOf(state) returns them all (at most
// MAX_BANKS). Each record has a short random `id` (written only with the switch on), and each payment a bank lands with the switch on
// carries that id (Txn.bankId). A payment with no bankId belongs to the first bank (state.bank): every payment stored before the switch.
// Before anything changes which record is first (a bank added, removed or replaced) tagLegacy stamps those with the first bank's id, so
// a payment never changes owner.
//
// What the money rules need from this file (bank/sync.ts uses it):
//  - ownedBy: which stored payments a bank's sync, re-link or removal may touch. Another bank's payments are never matched, merged or
//    dropped because of a payment with the same day, amount and wording (each bank syncs on its own).
//  - sameBank: is a new connection the same bank as a record already held (same provider and bank name, or an account id already held)?
//    Then it REPLACES that record (and the old credential is revoked), never sits beside it.
//  - revokeRecord: ends a credential being replaced or removed at the provider, best effort. A failure is logged with no token and never
//    blocks anything.
// Tokens are never logged: this file logs a masked user id and a provider, nothing else.
import { randomBytes } from 'node:crypto';
import type { BankProviderId, BankSync, Deps, Txn, UserState } from '../types';
import { maskUserId } from '../log';
import type { LinkedBank } from './types';
import { holderNamed, isHolder, namesOwn, partyNamesOwn, saysOwnMove, someoneElse, wholeNamesIn } from './own';
import { namesInstitution } from '../engine/moves';

type Env = Record<string, string | undefined>;

/** The most banks one person can link (owner default; question in the run 9 report). */
export const MAX_BANKS = 4;
/** How long "Reply REMOVE to disconnect Monzo" stays open (the same window as DELETE, brain/stop.ts DELETE_CONFIRM_WINDOW_MS). */
export const BANK_REMOVE_CONFIRM_MS = 10 * 60 * 1000;
/** How many removed banks are remembered (bank/banks.ts removedBanks), so linking one again lands its history once. */
export const REMOVED_BANKS_KEPT = 8;

/** True only when MULTI_BANK_ENABLED is exactly '1'. */
export function multiBankOn(env: Env = process.env): boolean {
  return env.MULTI_BANK_ENABLED === '1';
}

/** Every linked bank, the first (state.bank) first. With the switch unset there is never more than state.bank. */
export function banksOf(state: UserState): BankSync[] {
  return [...(state.bank ? [state.bank] : []), ...(state.moreBanks ?? [])];
}

/** A short random id for a bank record. */
export function newBankId(): string {
  return `b${randomBytes(4).toString('hex')}`;
}

/** Gives every record an id (switch on only: the caller checks). True when the state changed. */
export function ensureIds(state: UserState): boolean {
  let changed = false;
  for (const b of banksOf(state)) if (!b.id) { b.id = newBankId(); changed = true; }
  return changed;
}

/** The record with this id, or undefined. */
export function bankById(state: UserState | undefined, id: string | undefined): BankSync | undefined {
  if (!state || !id) return undefined;
  return banksOf(state).find((b) => b.id === id);
}

const isCash = (t: Txn) => t.type === 'cash_manual';

/** Is this stored payment one of this bank record's? Cash logs are nobody's bank. An untagged payment is the first bank's. */
export function ownedBy(t: Txn, rec: BankSync, state: UserState): boolean {
  if (isCash(t)) return false;
  return t.bankId ? t.bankId === rec.id : rec === state.bank;
}

/**
 * Stamps every untagged bank payment with the first bank's id, so it keeps its owner when the first bank changes. With no first bank
 * (a demo history) they are stamped 'none': no bank record ever owns them. Switch on only (the caller checks). True when changed.
 */
export function tagLegacy(state: UserState): boolean {
  if (state.bank) ensureIds(state);
  const id = state.bank?.id ?? 'none';
  let changed = false;
  state.txns = state.txns.map((t) => {
    if (isCash(t) || t.bankId) return t;
    changed = true;
    return { ...t, bankId: id };
  });
  return changed;
}

/** The bank's name for a message: the record's own, the first link's (onboarding), else "your bank". */
export function bankLabel(state: UserState, rec: BankSync): string {
  const name = rec.institution ?? (rec === state.bank ? state.onboarding?.institution : undefined);
  const clean = (name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return clean || 'your bank';
}

const norm = (s: string | undefined): string => (s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
/** Words a provider may or may not add to a bank's name ('Monzo Bank Ltd' is 'Monzo'). */
const NAME_FILLER = new Set(['bank', 'plc', 'ltd', 'limited', 'uk', 'the', 'co', 'gb', 'nigeria']);
const bankName = (s: string | undefined): string => norm(s).split(' ').filter((w) => w && !NAME_FILLER.has(w)).join(' ');

/**
 * The account ids a record holds that name a real account. Mono's stored account id is the placeholder 'mono' (the real one is the
 * credential, kept sealed), so it never counts: two Mono banks are told apart by their names alone.
 */
function realIds(ids: readonly string[]): string[] {
  return ids.filter((id) => id && id !== 'mono');
}

/** The used accounts' ids of a new connection, as bank/state.ts would store them. */
export function linkedAccountIds(linked: LinkedBank): string[] {
  return realIds(linked.provider === 'mono' ? [] : linked.accounts.filter((a) => a.used).map((a) => a.id));
}

/**
 * Is this new connection the same bank as this record (or removed record)? The same provider and the same bank name (ignoring words such
 * as 'Bank' and 'Ltd'), or any account id already held. FAIL-SAFE: a record with no name on file (linked before the switch) matches only by account id or, for the first bank,
 * the first link's name: never "same" on a guess, so at worst a second record is added (and its payments, from another connection, have
 * other ids), never a working bank's credential revoked by mistake.
 */
export function sameBank(
  linked: LinkedBank, held: { provider: BankProviderId; institution?: string; accountIds: readonly string[] },
): boolean {
  const ids = new Set(realIds(held.accountIds));
  if (linkedAccountIds(linked).some((id) => ids.has(id))) return true;
  return held.provider === linked.provider && !!bankName(held.institution) && bankName(held.institution) === bankName(linked.institution);
}

/** A record as sameBank reads it. */
export function heldOf(state: UserState, rec: BankSync): { provider: BankProviderId; institution?: string; accountIds: string[] } {
  const institution = rec.institution ?? (rec === state.bank ? state.onboarding?.institution : undefined);
  return { provider: rec.provider, ...(institution ? { institution } : {}), accountIds: rec.accounts.map((a) => a.id) };
}

/**
 * Names that are too plain to say "this is my own account" when they come from ANOTHER bank: 'Account', 'Current Account', 'Card'.
 * FAIL-SAFE (a bank's description): a name made only of these words never marks a payment as a move between own accounts, so the
 * payment is counted or asked about (the safe side), never hidden.
 */
const PLAIN_NAME_WORDS = new Set(['account', 'accounts', 'current', 'card', 'cards', 'credit', 'debit', 'main', 'personal', 'joint', 'business',
  'bank', 'my', 'the', 'premier', 'classic', 'standard', 'everyday', 'basic', 'club', 'reward', 'rewards', 'plus', 'gold', 'select', 'cashback']);
export function distinctive(name: string): boolean {
  const ws = norm(name).split(' ').filter(Boolean);
  return ws.some((w) => !PLAIN_NAME_WORDS.has(w) && !/^\d+$/.test(w));
}

/** The own account names of every bank but those in `exclude` (distinctive ones only), for moves between two linked banks. */
export function otherOwnNames(state: UserState, exclude: readonly BankSync[]): string[] {
  const out = new Set<string>();
  for (const b of banksOf(state)) {
    if (exclude.includes(b)) continue;
    for (const n of [...b.ownNames, ...b.accounts.map((a) => a.name)]) if (n && n.trim().length > 3 && distinctive(n)) out.add(n.trim());
  }
  return [...out];
}

/**
 * Bugbot on #284 (high): does this transfer go to one of the person's accounts at another linked bank? The account's name must stand as
 * whole words; a name that is only a bank's ("Monzo", "Barclays") never counts, since anyone can bank there; and the payee, with that
 * name taken out, must not be someone else (a person, a shop, a company: "J SMITH MONZO"). FAIL-SAFE: unsure, it stays a transfer,
 * counted and asked about by the usual rules, never hidden.
 */
function namesOtherOwn(t: Pick<Txn, 'description' | 'counterparty'>, otherNames: readonly string[]): boolean {
  const text = `${t.description} ${t.counterparty ?? ''}`;
  const hits = wholeNamesIn(text, otherNames).filter((n) => !onlyABank(n));
  if (hits.length === 0) return false;
  // The payee, in the description AND the counterparty, with the account names taken out, must not be someone else (Bugbot round 2:
  // a counterparty "JAMIE SMITH EASY SAVER" holds the name and a person).
  const without = (s: string): string => hits.reduce((r, n) => r.replace(new RegExp(n.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'ig'), ' '), s);
  return !someoneElse(without(t.description)) && !(t.counterparty && someoneElse(without(t.counterparty)));
}

/** A name that is just a bank's ("Monzo", "Barclays Bank"): every word is the bank's name or bank filler. */
const onlyABank = (n: string): boolean => namesInstitution(n) && n.trim().split(/\s+/).length <= 2 && !/\b(?:saver|savings|isa|pot|account|current|joint|bills|flex|reserve|vault)\b/i.test(n);

/** Payment types a move between two banks arrives as (never a card purchase, a refund or cash). */
const MOVE_TYPES = new Set(['faster_payment', 'bacs', 'standing_order', 'transfer_own']);

/**
 * Own-name follow-up (3 Dec 2026): the person's own name, as any linked bank names an account after its holder (bank/own.ts
 * holderNamed) and as they gave it at sign-up when that is a full name. `extra`: the names of a bank that is landing right now.
 */
export function holderNames(state: UserState, extra: readonly (string | undefined)[] = []): string[] {
  const all = [state.profile.name, ...extra, ...banksOf(state).flatMap((b) => [...b.ownNames, ...b.accounts.map((a) => a.name)])];
  return [...new Set(all.map((n) => String(n ?? '').trim()).filter(holderNamed))];
}

const PARTY_WORDING = /^(?:faster payment\s+)?(?:to|from)\s+/i;
/**
 * A payment to or from the person's own name: a transfer (or, Fena's bare name, a card payment the bank did not prove), never one on a
 * card account, whose party is the holder (bank/own.ts isHolder: whole words, first and last name; an initial or another name is not).
 */
function toOwnName(t: Txn, holders: readonly string[]): boolean {
  if (holders.length === 0 || isCash(t) || t.onCard || t.type === 'transfer_own') return false;
  if (!MOVE_TYPES.has(t.type) && !(t.type === 'card' && t.cardProven === false)) return false;
  return isHolder(t.counterparty ?? '', holders) || isHolder(t.description.trim().replace(PARTY_WORDING, ''), holders);
}
function ownMove(t: Txn): Txn {
  const { cardProven: _unproven, ...rest } = t;
  return { ...rest, type: 'transfer_own' };
}

/** Payments about to land: one to or from the person's own name is a move between their own accounts. Pure. */
export function asHolderMoves(txns: readonly Txn[], holders: readonly string[]): Txn[] {
  return holders.length === 0 ? [...txns] : txns.map((t) => (toOwnName(t, holders) ? ownMove(t) : t));
}

/**
 * Own-name follow-up (3 Dec 2026): a stored payment keeps the kind it was first given, so what was learnt later never reached it.
 * Once the person's own name is known (holderNames), the payments already stored are read again, both ways:
 *   - a transfer to or from their own name is a move between their accounts (the bank that knows their name may have been linked
 *     after the payment landed, as the owner's Monzo was after Chase);
 *   - a Lunch Flow or Fena transfer stored as their own ONLY because an account's nickname sat inside a longer word of someone's name
 *     ("Ammad" in "To Mohammad Ali": the rule the new-user review corrected, bank/own.ts partyNamesOwn) is a payment to that person
 *     again, unless it names their own name, an account of theirs at another bank, or says it is a move.
 * With no known name nothing is changed: a nickname inside a name may be their own formal name ("Alex" in "Alexander Smith"), so it
 * cannot be told. Never a cash log, a card account's payment or a removed bank's. Returns how many changed.
 */
export function rereadOwn(state: UserState, holders: readonly string[] = holderNames(state)): number {
  if (holders.length === 0) return 0;
  const banks = banksOf(state);
  let changed = 0;
  state.txns = state.txns.map((t) => {
    if (isCash(t)) return t;
    if (toOwnName(t, holders)) { changed += 1; return ownMove(t); }
    const who = t.counterparty?.trim();
    if (t.type !== 'transfer_own' || !who || !/^(?:lfp?|fnp?)_/.test(t.id) || !PARTY_WORDING.test(t.description.trim())) return t;
    const rec = banks.find((b) => ownedBy(t, b, state));
    if (!rec || (rec.provider !== 'lunchflow' && rec.provider !== 'fena')) return t;
    if (!namesOwn(who, rec.ownNames) || partyNamesOwn(who, rec.ownNames) || isHolder(who, holders)) return t;
    if (namesOtherOwn(t, otherOwnNames(state, [rec])) || saysOwnMove(t.description, who)) return t;
    changed += 1;
    return { ...t, type: 'faster_payment' as const };
  });
  return changed;
}

/**
 * Before a bank's payments land (switch on): each is tagged with the record's id, given an account when the provider gave none (Mono),
 * so a transfer between two linked banks can be paired as one move (engine/moves.ts OWN_PAIR_RULE needs two different accounts), and a
 * transfer whose wording names one of the person's accounts at ANOTHER linked bank is a move between own accounts ('transfer_own'), the
 * same rule the adapters use for their own bank (bank/own.ts namesOwn). Only transfer types are re-read: a card purchase never is.
 * An id that another bank's payment already holds is made this bank's own (`<id>~<record id>`), so neither is ever dropped as "the same".
 */
export function landAs(txns: readonly Txn[], rec: BankSync, o: { otherNames: readonly string[]; heldIds: ReadonlySet<string>; held?: ReadonlyMap<string, Txn>; sameBankIds?: ReadonlySet<string> }): Txn[] {
  const id = rec.id!;
  // Owner demo, 15 Nov 2026: the SAME account linked a second time (as "another bank") brings the very same payments, with the provider's
  // own ids. One whose id, day, amount and wording all match the payment another record already holds is that payment: not landed again
  // (it was landed as `<id>~<record>` and counted twice: ASDA £32 five times). An id held by a payment that differs in any of those is
  // still made this bank's own, as before.
  // Only the same account (same account id) or the same bank (same provider and bank name, sameBankIds): two different banks whose
  // payments happen to share an id are both kept, as before.
  const kept = o.held ? txns.filter((t) => {
    const h = o.held!.get(t.id);
    return !(h && sameFacts(h, t) && ((!!h.account && h.account === t.account) || (!!h.bankId && !!o.sameBankIds?.has(h.bankId))));
  }) : txns;
  return kept.map((t) => {
    const own = MOVE_TYPES.has(t.type) && t.type !== 'transfer_own' && namesOtherOwn(t, o.otherNames);
    return {
      ...t,
      ...(o.heldIds.has(t.id) ? { id: `${t.id}~${id}` } : {}),
      ...(own ? { type: 'transfer_own' as const } : {}),
      ...(t.account === undefined ? { account: `bank_${id}` } : {}),
      bankId: id,
    };
  });
}

/**
 * Ends one record's credential at the provider, best effort: a credential being replaced or removed, never any other. Logged without
 * the token or the error text (it could carry a URL). Resolves 'none' (nothing to revoke), 'done' or 'failed'; never throws.
 */
export async function revokeRecord(deps: Deps, userId: string, rec: Pick<BankSync, 'provider' | 'credential'>): Promise<'none' | 'done' | 'failed'> {
  if (!rec.credential) return 'none';
  try {
    const provider = deps.bank?.providers[rec.provider];
    if (!provider?.revoke || !deps.bank) throw new Error('no way to revoke');
    await provider.revoke(deps.bank.vault.open(rec.credential, userId));
    return 'done';
  } catch {
    deps.log?.(`bank revoke for ${maskUserId(userId)} (${rec.provider}) did not work`);
    return 'failed';
  }
}

/** The clear credential of a record, or undefined (none, or it cannot be opened). */
export function openCredential(deps: Deps, userId: string, rec: Pick<BankSync, 'credential'>): string | undefined {
  try { return rec.credential && deps.bank ? deps.bank.vault.open(rec.credential, userId) : undefined; } catch { return undefined; }
}

/**
 * Takes a record out (switch on): the first bank's place goes to the next one. Its payments stay (tagLegacy first, so they keep their
 * owner), and it is remembered in removedBanks so linking the same bank again lands its history once. No credential is touched here.
 */
export function dropRecord(state: UserState, rec: BankSync, now: Date): void {
  tagLegacy(state);
  const held = heldOf(state, rec);
  const rest = banksOf(state).filter((b) => b !== rec);
  if (rest.length > 0) state.bank = rest[0];
  else delete state.bank;
  if (rest.length > 1) state.moreBanks = rest.slice(1);
  else delete state.moreBanks;
  if (rec.id) state.removedBanks = [...(state.removedBanks ?? []).filter((r) => r.id !== rec.id), { id: rec.id, ...held }].slice(-REMOVED_BANKS_KEPT);
  if (state.bankRemoveAsk?.id === rec.id) delete state.bankRemoveAsk;
  if (rest.length === 0) state.bankRemovedAt = now.toISOString();
}

const sameFacts = (a: Txn, b: Txn): boolean => a.date === b.date && a.amount === b.amount && a.description === b.description;

/** The other records that are the same bank as `rec` (same provider and bank name, or an account in common). */
export function sameBankIds(state: UserState, rec: BankSync): Set<string> {
  const out = new Set<string>();
  const name = bankName(rec.institution);
  const mine = new Set(realIds(rec.accounts.map((a) => a.id)));
  for (const other of banksOf(state)) {
    if (!other.id || other.id === rec.id) continue;
    const sameName = other.provider === rec.provider && !!name && bankName(other.institution) === name;
    if (sameName || realIds(other.accounts.map((a) => a.id)).some((id) => mine.has(id))) out.add(other.id);
  }
  return out;
}

/**
 * Owner demo, 15 Nov 2026: copies made before landAs dropped them (`<id>~<record>` with the same day, amount and wording as `<id>`, from
 * the same account or the same bank) are taken out. A copy a split or a receipt points at is kept.
 */
export function dropSameAccountCopies(state: UserState, keepIds: ReadonlySet<string>): Txn[] {
  const txns = state.txns;
  const byId = new Map(txns.map((t) => [t.id, t] as const));
  const recs = new Map(banksOf(state).filter((b) => b.id).map((b) => [b.id!, b] as const));
  return txns.filter((t) => {
    const at = t.id.indexOf('~');
    if (at <= 0 || keepIds.has(t.id)) return true;
    const base = byId.get(t.id.slice(0, at));
    if (!base || !sameFacts(base, t)) return true;
    const rec = t.bankId ? recs.get(t.bankId) : undefined;
    const same = (!!base.account && base.account === t.account) || (!!rec && !!base.bankId && sameBankIds(state, rec).has(base.bankId));
    return !same;
  });
}

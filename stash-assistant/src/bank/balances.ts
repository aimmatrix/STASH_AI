// "What's my balance" (BALANCE_ENABLED=1 only, features.ts balanceOn). Stash used to keep no bank balance at all: the providers gave one
// at the link (LinkedAccount.balance) and it was dropped. With the switch on it is kept on the bank record, per account that feeds the
// budget (BankSync.accounts[].balance, .currency, and BankSync.balanceAt), and refreshed at every sync that reads one:
//   - at the link (bank/state.ts bankStateFrom): from the provider's own answer, no extra call;
//   - at each sync (bank/sync.ts): SyncInput.balances asks the provider for them too (Plaid /accounts/get: the cached balances that come
//     free with Transactions, NEVER /accounts/balance/get, which Plaid bills per call in production; TrueLayer the same
//     /data/v1/{accounts|cards}/{id}/balance call the link makes). Mono's sync reads only transactions, so a Mono balance is the link's.
// FAIL-SAFE: a balance that cannot be read never fails a sync and never wipes the one held (a new null replaces an old figure only when
// the provider answered for that account and said nothing). Balances are money figures about a person: never logged, anywhere.
// Unset: nothing here is called on a path that writes, so the stored record is exactly as before.
import { fenaHolderNamed } from './fena';
import type { BankSync, Pence, UserState } from '../types';
import type { LinkedAccount, SyncResult } from './types';
import { bankLabel, banksOf } from './banks';

/** A card or other credit account (its balance is what is owed). */
export const isCardType = (type: string): boolean => /CREDIT|CARD/i.test(type);

/** The balance fields for one stored account from the link's own answer (bank/state.ts, switch on only). */
export function accountBalance(a: Pick<LinkedAccount, 'balance' | 'currency'>): { balance: Pence | null; currency: string } {
  return { balance: typeof a.balance === 'number' && Number.isFinite(a.balance) ? Math.round(a.balance) : null, currency: String(a.currency || 'GBP') };
}

/**
 * Puts a sync's balances on the record (switch on only: the caller checks). Only accounts the record already holds are touched; an
 * account the provider did not answer for keeps what it had. `balanceAt` moves on only when at least one account was answered for.
 * True when anything changed.
 */
export function applySyncBalances(rec: BankSync, balances: SyncResult['balances'], now: Date): boolean {
  if (!balances || balances.length === 0) return false;
  let touched = false;
  for (const b of balances) {
    const acct = rec.accounts.find((a) => a.id === b.id);
    if (!acct) continue;
    acct.balance = typeof b.balance === 'number' && Number.isFinite(b.balance) ? Math.round(b.balance) : null;
    acct.currency = b.currency;
    touched = true;
  }
  if (touched) rec.balanceAt = now.toISOString();
  return touched;
}

export interface BalanceRow {
  /** 'Monzo' (the bank's name as the provider gave it, or 'your bank'). */
  bank: string;
  /** The account's own name ('Current Account', 'Amex Gold'). */
  account: string;
  /** Minor units; a card's is negative when owed, positive when in credit. */
  balance: Pence;
  currency: string;
  card: boolean;
  /** The account's type as the bank gave it ('SAVINGS', 'TRANSACTION', 'CREDIT_CARD'), for "what's in my pot" (review fix, finding 8c). */
  type?: string;
  /** When this row's bank last gave its balances (ISO), so an answer about one bank says that bank's own time, not the oldest bank's. */
  at?: string;
}

export interface Balances {
  rows: BalanceRow[];
  /** The OLDEST read among the banks shown (the honest "as of"); undefined when none says. */
  oldestAt?: string;
  /** True when a bank is linked and working but has no balance yet (an old record, or the bank never said). */
  missing: boolean;
  /** The names of those banks (owner phone test, 17 Nov 2026: the accounts reply says which). */
  missingBanks?: string[];
  /** True when at least one bank record exists. */
  linked: boolean;
}

/** Every known balance across the person's banks, first bank first, for the answer and for the open-chat facts. */
export function balancesOf(state: UserState): Balances {
  const banks = banksOf(state);
  const rows: BalanceRow[] = [];
  let oldest: number | undefined;
  let missing = false;
  const missingBanks: string[] = [];
  for (const rec of banks) {
    const known = rec.accounts.filter((a) => typeof a.balance === 'number');
    const label = bankLabel(state, rec);
    if (known.length === 0) { missing = true; missingBanks.push(label); continue; }
    for (const a of known) {
      // Chase UK via Lunch Flow names the account after its holder ("Ammad"): "Current account" reads better than their own name.
      // Fena names it after the holder in full when the bank has no nickname (Monzo: their legal name; bank/fena.ts fenaHolderNamed).
      const holder = (!!a.name && !!state.profile.name && a.name.trim().toLowerCase() === state.profile.name.trim().split(/\s+/)[0]!.toLowerCase())
        || (rec.provider === 'fena' && fenaHolderNamed(a.name));
      rows.push({ bank: label, account: (holder ? undefined : a.name) || (isCardType(a.type) ? 'Card' : a.type === 'SAVINGS' ? 'Savings' : 'Current account'), balance: a.balance as Pence, currency: a.currency ?? state.profile.currency ?? 'GBP', card: isCardType(a.type), type: a.type, ...(rec.balanceAt ? { at: rec.balanceAt } : {}) });
    }
    const at = rec.balanceAt ? Date.parse(rec.balanceAt) : NaN;
    if (Number.isFinite(at)) oldest = oldest === undefined ? at : Math.min(oldest, at);
  }
  return { rows, ...(oldest !== undefined ? { oldestAt: new Date(oldest).toISOString() } : {}), missing, ...(missingBanks.length ? { missingBanks } : {}), linked: banks.length > 0 };
}

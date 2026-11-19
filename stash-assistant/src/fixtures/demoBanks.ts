// The demo account's named banks (scripts/seed-demo-persona.ts): a persona person on the demo server, with banks that "show me my accounts"
// can list. Made-up names on purpose (no real bank is named or imitated), all GBP, provider 'demo' and NO credential, so nothing ever
// tries to sync them (bank/sync.ts skips a bank with no credential) and no provider is ever called for them.
//
// What keeps them alive on a server without SIMULATOR (scheduler/scheduler.ts bankFeed and catchUpFeeds): while EVERY bank a person
// has is one of these (demoBanksOnly), the persona's daily feed keeps landing as it does for a persona with no bank, the current
// account's balance moves by each fed day's net (applyDemoFeed), and every bank's "as of" time moves to the feed. A person with any
// other bank (plaid, truelayer, mono) takes exactly the old path: their bank is read for real and no persona day ever lands.
import type { BankSync, IsoDay, Pence, Txn, UserState } from '../types';
import { banksOf } from '../bank/banks';
import { isCardType } from '../bank/balances';
import { addDays } from '../clock';

/** The fixture's bank record ids (the seed script's "already seeded" check reads them). */
export const DEMO_PERSONA_BANK_IDS = ['bdemo_oak', 'bdemo_fern'] as const;
/** The account the persona's pay lands in and its rent leaves: the one the feed moves. */
export const DEMO_CURRENT_ACCOUNT_ID = 'acc_oak_current';

/** What was in the current account just before the last pay landed. */
const CARRIED: Pence = 35_000;
/** Never seeded below this (a persona with no regular pay and a dear month). */
const FLOOR: Pence = 12_000;

/**
 * Every bank this person has is a demo one with no credential (and there is at least one). Only then does the persona feed run beside
 * a bank. FAIL-SAFE: any other provider, or a demo record that somehow holds a credential, is false, so a real bank keeps its own path.
 */
export function demoBanksOnly(state: UserState): boolean {
  const banks = banksOf(state);
  return banks.length > 0 && banks.every((b) => b.provider === 'demo' && !b.credential);
}

/** A plausible current-account balance for the persona's history: what was carried, plus every payment since the last pay (or the last 30 days). */
export function currentBalanceFor(txns: Txn[], today: IsoDay): Pence {
  const bank = txns.filter((t) => t.type !== 'cash_manual' && t.date < today);
  const from = addDays(today, -35);
  const pay = bank.filter((t) => t.amount >= 50_000 && t.date >= from).map((t) => t.date).sort().pop() ?? addDays(today, -30);
  const net = bank.filter((t) => t.date >= pay).reduce((s, t) => s + t.amount, 0);
  return Math.max(FLOOR, CARRIED + net);
}

/** The two banks: a current account and an easy saver at one, a credit card at the other. Balances read now. */
export function demoPersonaBanks(txns: Txn[], today: IsoDay, now: Date): { bank: BankSync; moreBanks: BankSync[] } {
  const at = now.toISOString();
  const linkedAt = new Date(now.getTime() - 60 * 86_400_000).toISOString();
  const bank: BankSync = {
    provider: 'demo', id: DEMO_PERSONA_BANK_IDS[0], institution: 'Oakbridge Bank', status: 'ok', ownNames: [], linkedAt, balanceAt: at,
    accounts: [
      { id: DEMO_CURRENT_ACCOUNT_ID, type: 'TRANSACTION', name: 'Current Account', balance: currentBalanceFor(txns, today), currency: 'GBP' },
      { id: 'acc_oak_saver', type: 'SAVINGS', name: 'Easy Saver', balance: 240_000, currency: 'GBP' },
    ],
  };
  const card: BankSync = {
    provider: 'demo', id: DEMO_PERSONA_BANK_IDS[1], institution: 'Fernway Card', status: 'ok', ownNames: [], linkedAt, balanceAt: at,
    accounts: [{ id: 'acc_fern_card', type: 'CREDIT_CARD', name: 'Fernway Credit Card', balance: -14_250, currency: 'GBP' }],
  };
  return { bank, moreBanks: [card] };
}

/**
 * A persona day landed for a person whose banks are all demo ones: the current account moves by the day's net (bank payments only:
 * cash logged by hand never touches a bank), and every bank's "as of" becomes the feed time, so a balance is never shown as older than
 * the last feed. The current account is the first bank's first account that is not a card or savings. Does nothing for anyone else.
 * True when the state changed.
 */
export function applyDemoFeed(state: UserState, txns: Txn[], at: Date): boolean {
  if (!demoBanksOnly(state)) return false;
  const iso = at.toISOString();
  let changed = false;
  const current = state.bank?.accounts.find((a) => !isCardType(a.type) && !/SAVING/i.test(a.type) && typeof a.balance === 'number');
  const net = txns.filter((t) => t.type !== 'cash_manual').reduce((s, t) => s + t.amount, 0);
  if (current && net !== 0) { current.balance = (current.balance as Pence) + net; changed = true; }
  for (const b of banksOf(state)) {
    if (!b.balanceAt || Date.parse(b.balanceAt) < at.getTime()) { b.balanceAt = iso; changed = true; }
  }
  return changed;
}

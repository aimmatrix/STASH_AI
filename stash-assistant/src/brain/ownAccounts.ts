// Intent push (20 Nov 2026, owner on the demo): "Transfer £30 from current of oakbridge to frenway" got 'To pay Frenway, say "send £30
// to Frenway"', and then "Send £39 to frenway" got "Sending money needs a linked UK bank first". Fernway is the person's OWN credit card
// (and "frenway" a typo of it). Stash now knows its own accounts when it sees them, typos included, and says plainly what it can do.
//
// Reads only. FAIL-SAFE: a name that is not plainly one of their banks or accounts is left alone (a person to pay, as before).
import { fenaHolderNamed } from '../bank/fena';
import type { BankSync, Pence, UserState } from '../types';
import { bankLabel, banksOf } from '../bank/banks';

/** Words every bank or account name shares: never enough on their own to say which one. */
const SHARED = new Set(['bank', 'banks', 'royal', 'of', 'the', 'and', 'account', 'accounts', 'building', 'society', 'mutual', 'national', 'card',
  'cards', 'credit', 'debit', 'current', 'checking', 'savings', 'saving', 'saver', 'easy', 'access', 'plc', 'ltd', 'uk', 'my', 'joint', 'personal',
  'business', 'isa', 'cash', 'reward', 'rewards', 'plus', 'classic', 'select', 'premier', 'student', 'graduate', 'everyday', 'instant', 'club']);

/** Optimal string alignment distance (one swap of two letters next to each other counts as one: "frenway" / "fernway"). */
export function editDistance(a: string, b: string): number {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** The same word, or a typo of it: one slip in a word of 4 to 6 letters, two in a longer one. Short words must match exactly. */
export function nearWord(typed: string, word: string): boolean {
  if (typed === word) return true;
  if (typed.length < 4 || word.length < 4 || typed[0] !== word[0] && typed[0] !== word[1]) return false;
  const most = word.length >= 7 ? 2 : 1;
  return Math.abs(typed.length - word.length) <= most && editDistance(typed, word) <= most;
}

const words = (s: string): string[] => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
const distinct = (s: string): string[] => words(s).filter((w) => w.length >= 3 && !SHARED.has(w));

export interface OwnAccount {
  /** The bank's name as they see it ("Fernway Card"). */
  bank: string;
  /** The account named, when one is plainly meant. */
  account?: BankSync['accounts'][number];
  /** A credit card (the account, or a bank whose only accounts are cards). */
  card: boolean;
  /** What they owe on that card, when it is one. */
  owed?: Pence;
}

/**
 * One of their own banks or accounts named in `phrase` ("frenway", "my oakbridge current", "the fernway card"), or null. A bank named
 * only by words every bank shares ("current account", "my card") is not enough here.
 */
export function ownAccountNamed(state: UserState, phrase: string): OwnAccount | null {
  const typed = words(phrase).filter((w) => w.length >= 4 && !SHARED.has(w));
  if (typed.length === 0) return null;
  const hits = (name: string) => distinct(name).some((w) => typed.some((t) => nearWord(t, w)));
  for (const rec of banksOf(state)) {
    const label = bankLabel(state, rec);
    // (Live retest, 3 Dec 2026: a Fena account is named after its holder, "Muhammad Tukur Musa Usman", so "pay Abba Usman £5" read as a
    // move to their own Monzo. A holder's name is not an account's name: a person who shares a surname is never their own account.)
    const byAccount = rec.accounts.find((a) => !(rec.provider === 'fena' && fenaHolderNamed(a.name)) && hits(a.name || ''));
    if (!byAccount && !hits(label)) continue;
    const said = words(phrase);
    const cards = rec.accounts.filter((a) => a.type === 'CREDIT_CARD');
    const account = byAccount
      ?? (said.includes('card') || said.includes('credit') ? cards[0] : undefined)
      ?? (rec.accounts.length === 1 ? rec.accounts[0] : cards.length === rec.accounts.length ? cards[0] : undefined);
    const card = account ? account.type === 'CREDIT_CARD' : rec.accounts.length > 0 && cards.length === rec.accounts.length;
    const owed = card && account && typeof account.balance === 'number' && account.balance < 0 ? -account.balance : undefined;
    return { bank: label, ...(account ? { account } : {}), card, ...(owed ? { owed } : {}) };
  }
  return null;
}

/** Another of their banks with an everyday account (to pay a card from), or undefined. */
export function payFromBank(state: UserState, not: string): string | undefined {
  for (const rec of banksOf(state)) {
    const label = bankLabel(state, rec);
    if (label === not || label === 'your bank') continue;
    if (rec.accounts.some((a) => a.type === 'TRANSACTION')) return label;
  }
  return undefined;
}

/** "pay my credit card", "pay off my fernway card", "can you clear my card balance": paying off one of their own cards. */
const PAY_CARD = /^(?:(?:can|could|will|would) (?:you|u) (?:please |pls )?|please |pls )?(?:pay|pay off|clear|settle)\s+(?:off\s+)?(?:my |the )?([\p{L}' ]{0,40}?)\s*(?:credit card|card)(?: bill| balance| debt)?(?: off)?(?: (?:please|pls|for me|now))*[?.!]*$/u;

/**
 * Intent push (20 Nov 2026): "pay my credit card" got the can't-advise line (a credit card is a money product to that check). Paying
 * off their OWN card is no advice: the card it is, when Stash can tell (named, or their only card), or null.
 */
export function payOwnCard(state: UserState, raw: string): OwnAccount | null {
  const m = PAY_CARD.exec(String(raw ?? '').toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim());
  if (!m) return null;
  const named = m[1].trim();
  if (named) return ownAccountNamed(state, `${named} card`);
  const cards: OwnAccount[] = [];
  for (const rec of banksOf(state)) {
    for (const a of rec.accounts) {
      if (a.type !== 'CREDIT_CARD') continue;
      const owed = typeof a.balance === 'number' && a.balance < 0 ? -a.balance : undefined;
      cards.push({ bank: bankLabel(state, rec), account: a, card: true, ...(owed ? { owed } : {}) });
    }
  }
  return cards.length === 1 ? cards[0] : null;
}

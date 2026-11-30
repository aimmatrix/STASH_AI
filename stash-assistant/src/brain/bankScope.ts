// Owner, 30 Nov 2026 (Lunch Flow test with Chase UK beside other banks): "what are my Chase transactions" listed other banks' payments
// and "what are my subscriptions on my Chase bank" went to the model, which could not answer. A question that names one of the person's
// linked banks is about that bank only. This finds the bank named and the question without it, so the usual answer can run, filtered.
import type { BankSync, Txn, UserState } from '../types';
import { bankLabel, banksOf } from '../bank/banks';

/** Words a bank's name carries that say nothing about which bank it is. */
const FILLER = new Set(['bank', 'banking', 'plc', 'ltd', 'limited', 'uk', 'the', 'co', 'gb', 'online', 'personal', 'business', 'of', 'and', 'nigeria', 'via', 'lunch', 'flow', 'plaid']);

/** The words that name this bank: "Chase Bank" -> ['chase'], "Barclays - Online Banking: Personal (UK)" -> ['barclays']. */
export function bankNameWords(name: string): string[] {
  return name.toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !FILLER.has(w));
}

export interface BankScope {
  bank: BankSync;
  /** The bank's name as messages say it ("Chase Bank"). */
  label: string;
  /** The question with the bank taken out: "what are my subscriptions on my chase bank" -> "what are my subscriptions". */
  rest: string;
}

/**
 * The linked bank the text names, or null (none named, or the name fits more than one linked bank). The first word of the bank's name
 * is what people type ("chase", "monzo", "barclays"). With the bank's preposition and "my"/"bank"/"account" around it removed.
 */
export function namedBank(raw: string, state: UserState): BankScope | null {
  const banks = banksOf(state);
  if (banks.length === 0) return null;
  const t = ` ${raw.toLowerCase().replace(/[’']/g, "'")} `;
  const hits: { bank: BankSync; label: string; word: string }[] = [];
  for (const bank of banks) {
    const label = bankLabel(state, bank);
    const word = bankNameWords(label)[0];
    if (word && new RegExp(`[^a-z0-9]${word}(?:'s)?[^a-z0-9]`).test(t)) hits.push({ bank, label, word });
  }
  if (hits.length !== 1) return null;
  const { bank, label, word } = hits[0]!;
  const rest = t
    .replace(new RegExp(`\\s(?:(?:on|in|from|with|at|for|of|through|via|out of)\\s+)?(?:(?:my|the)\\s+)?${word}(?:'s)?(?:\\s+(?:uk|bank|account|accounts|card|current account))*(?=[^a-z0-9])`), (m) => (/^\s(?:my|the)\s/.test(m) ? ' my ' : ' '))
    .replace(/\s+/g, ' ')
    .trim();
  return { bank, label, rest };
}

/** Is this payment from that bank? A payment with no bank id is the first bank's (bank/banks.ts ownedBy); cash logs are no bank's. */
export function inBank(state: UserState, bank: BankSync): (x: Txn) => boolean {
  const stored = new Map(state.txns.map((t) => [t.id, t.bankId]));
  return (x) => {
    if (x.type === 'cash_manual') return false;
    const id = x.bankId ?? stored.get(x.id);
    return id ? id === bank.id : bank === state.bank;
  };
}

// "What's my balance" (BALANCE_ENABLED=1 only, brain/balanceTurn.ts). Short, plain, British English. The figures are the bank's own,
// as last read (bank/balances.ts); nothing here works one out beyond adding up the current accounts.
import { formatExact } from '../money';

export interface BalanceLine {
  bank: string;
  account: string;
  /** Minor units; a card's is negative (owed). */
  balance: number;
  /** True when it is in the person's own currency (only those are added up). */
  own: boolean;
  currency: string;
  card: boolean;
}

const amount = (l: BalanceLine): string => (l.own ? formatExact(l.balance) : `${l.currency} ${(Math.abs(l.balance) / 100).toFixed(2)}`);

function line(l: BalanceLine, oneBank: boolean): string {
  const name = oneBank ? l.account : `${l.bank}, ${l.account}`;
  if (l.card) return l.balance === 0 ? `• ${name}: nothing owed` : `• ${name}: ${amount({ ...l, balance: Math.abs(l.balance) })} owed`;
  const sign = l.balance < 0 ? '-' : '';
  return `• ${name}: ${sign}${amount({ ...l, balance: Math.abs(l.balance) })}`;
}

/**
 * The balances, one line each, then the total of the current accounts (cards are shown as owed and never added in). `asOf` is a
 * short "9:14am Fri 14 Nov" when the figures are over an hour old; `missing` says one bank has none yet.
 */
export function balances(lines: BalanceLine[], o: { asOf?: string; missing?: boolean } = {}): string {
  const banks = new Set(lines.map((l) => l.bank));
  const oneBank = banks.size === 1;
  const head = !oneBank ? 'Your balances:' : lines[0].bank === 'your bank' ? 'Your balance:' : `Your balance at ${lines[0].bank}:`;
  const accounts = lines.filter((l) => !l.card && l.own);
  const total = accounts.reduce((s, l) => s + l.balance, 0);
  // Terra 16 Nov: "£153 across your accounts" beside a USD account read as wrong. Say what the total leaves out.
  const foreign = [...new Set(lines.filter((l) => !l.card && !l.own).map((l) => l.currency))];
  const sum = accounts.length > 1 ? `\nThat's ${total < 0 ? '-' : ''}${formatExact(Math.abs(total))} across your accounts${foreign.length ? ` (not counting your ${foreign.join(' and ')} account${lines.filter((l) => !l.card && !l.own).length > 1 ? 's' : ''})` : ''}.` : '';
  const when = o.asOf ? `\nAs of ${o.asOf}, from your bank's last update.` : '';
  const gap = o.missing ? "\nI don't have a balance from your other bank yet. It'll show after its next update." : '';
  return `${head}\n${lines.map((l) => line(l, oneBank)).join('\n')}${sum}${when}${gap}`;
}

/** A bank is linked but no balance has come through yet (linked before balances were kept, or the bank didn't give one). */
export function balanceNotYet(): string {
  return "I don't have your balance yet. It'll show here after your bank's next update.";
}

/** No bank linked. */
export function balanceNoBank(): string {
  return "I can't see a balance without a linked bank. Once it's linked, ask me again.";
}

/** Hardening C5 (MON-4): the day's or week's figure was lowered to the money in their current accounts. */
export function balanceCapLine(cap: number): string {
  return `Your current accounts have ${formatExact(cap)}, so I've kept to that.`;
}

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

/** An account's name never shows a full account number: a run of 6 or more digits keeps only its last 4 ("Account …5678"). */
export function safeAccountName(name: string): string {
  return String(name ?? '').replace(/\d(?:[ -]?\d){5,}/g, (run) => `…${run.replace(/\D/g, '').slice(-4)}`).replace(/\s+/g, ' ').trim().slice(0, 40) || 'Account';
}

/** Always to the penny ("£90.00", never "£90"): a balance is the bank's own exact figure. */
const pence = (p: number): string => {
  const whole = formatExact(Math.abs(p));
  return /[.]\d{2}$/.test(whole) || /₦/.test(whole) ? whole : `${whole}.00`;
};
const exactAmount = (l: BalanceLine): string => (l.own ? pence(l.balance) : `${l.currency} ${(Math.abs(l.balance) / 100).toFixed(2)}`);
/** An account's balance as the accounts list says it (own currency to the penny, another as "USD 1000.00"), no sign. Review fix 1 (finding 3). */
export const accountAmount = (l: Pick<BalanceLine, 'balance' | 'own' | 'currency'>): string => exactAmount(l as BalanceLine);

// Review fix (17 Nov 2026, finding 8a). The sign convention, from the bank code: a card's balance is stored NEGATIVE when owed
// (bank/truelayer.ts and bank/plaid.ts plaidBalance turn the provider's positive "owed" figure into a negative one), so a POSITIVE
// card balance is money the card company owes them (in credit). Shown as credit, never as owed.
function accountLine(l: BalanceLine): string {
  const name = safeAccountName(l.account);
  if (l.card) return l.balance === 0 ? `• ${name}: nothing owed` : l.balance > 0 ? `• ${name}: ${exactAmount(l)} in credit` : `• ${name}: ${exactAmount(l)} owed`;
  return `• ${name}: ${l.balance < 0 ? '-' : ''}${exactAmount(l)}`;
}

/**
 * Owner phone test, 17 Nov 2026 ("Your accounts show £18, £54, £90, £500 balances" was a model's line with no names): every account
 * named under its bank, to the penny, one per line; then the total of the money they have (cards are owed, never added in, and said on
 * their own line); then when the bank last gave the figures. `asOf` is "5:50pm" (today) or "9:14am Fri 14 Nov". `missing`: banks linked
 * with no balance yet. A person glances once and is done.
 */
export function balances(lines: BalanceLine[], o: { asOf?: string; missing?: boolean; missingBanks?: string[] } = {}): string {
  const p = balanceParts(lines, o);
  return [p.head, ...p.blocks, p.foot].filter(Boolean).join('\n\n');
}

/** The accounts list's pieces: the head line, one block per bank, and the foot (total, card owed, as of, a bank with no balance). */
function balanceParts(lines: BalanceLine[], o: { asOf?: string; missing?: boolean; missingBanks?: string[] }): { head: string; blocks: string[]; foot: string } {
  const banks = [...new Set(lines.map((l) => l.bank))];
  const blocks = banks.map((b) => `${b === 'your bank' ? 'Your bank' : b}\n${lines.filter((l) => l.bank === b).map(accountLine).join('\n')}`);
  const accounts = lines.filter((l) => !l.card && l.own);
  const total = accounts.reduce((s, l) => s + l.balance, 0);
  const foreign = [...new Set(lines.filter((l) => !l.card && !l.own).map((l) => l.currency))];
  const owed = lines.filter((l) => l.card && l.own && l.balance < 0).reduce((s, l) => s - l.balance, 0);
  const cards = lines.filter((l) => l.card && l.own && l.balance < 0).length;
  const when = o.asOf ? `, as of ${o.asOf}` : '';
  const foot: string[] = [];
  if (accounts.length > 0) {
    const notCounting = foreign.length ? ` (not counting your ${foreign.join(' and ')} account${lines.filter((l) => !l.card && !l.own).length > 1 ? 's' : ''})` : '';
    foot.push(`${total < 0 ? '-' : ''}${pence(total)} in total${notCounting}${when}.`);
  } else if (o.asOf) foot.push(`As of ${o.asOf}.`);
  if (owed > 0) foot.push(`You owe ${pence(owed)} on your card${cards > 1 ? 's' : ''}. That isn't taken off the total.`);
  const gap = o.missingBanks?.length
    ? `I don't have a balance from ${o.missingBanks.join(' or ')} yet. It'll show after its next update.`
    : o.missing ? "I don't have a balance from your other bank yet. It'll show after its next update." : '';
  return { head: 'Your accounts:', blocks, foot: [foot.join('\n'), gap].filter(Boolean).join('\n') };
}

/** Review fix (17 Nov 2026, finding 8d): the accounts list's own limit for one message. Each bubble is a 'reply' (copy/format.ts limitFor). */
export const ACCOUNTS_LIMIT = 600;

/**
 * The accounts list as the messages to send: one message when it fits ACCOUNTS_LIMIT; otherwise one bubble per bank ("Your accounts:"
 * leading the first, the total and "as of" ending the last, or a bubble of their own when they do not fit), never cut and never
 * refused. A bank with more lines than fit in one bubble goes on in the next, under its name again.
 */
export function balanceBubbles(lines: BalanceLine[], o: { asOf?: string; missing?: boolean; missingBanks?: string[] } = {}, limit = ACCOUNTS_LIMIT): string[] {
  const whole = balances(lines, o);
  if (whole.length <= limit) return [whole];
  const { head, blocks, foot } = balanceParts(lines, o);
  const out: string[] = [];
  for (const block of blocks) {
    const [bank, ...rows] = block.split('\n');
    let cur = bank;
    for (const row of rows) {
      if (`${cur}\n${row}`.length > limit) { out.push(cur); cur = `${bank}\n${row}`; } else cur = `${cur}\n${row}`;
    }
    out.push(cur);
  }
  if (out.length > 0 && `${head}\n\n${out[0]}`.length <= limit) out[0] = `${head}\n\n${out[0]}`; else out.unshift(head);
  if (foot) {
    if (`${out[out.length - 1]}\n\n${foot}`.length <= limit) out[out.length - 1] = `${out[out.length - 1]}\n\n${foot}`; else out.push(foot);
  }
  return out;
}

/**
 * "how much is in my savings", "my Chase", "what do I owe on my card": only the accounts asked about. One account is one line; more
 * are the list above.
 */
export function someBalances(lines: BalanceLine[], o: { asOf?: string } = {}): string {
  const when = o.asOf ? ` (as of ${o.asOf})` : '';
  if (lines.length === 1) {
    const l = lines[0];
    // "Chase Saver"; an account whose name already carries the bank's name stays as it is ("Plaid Credit Card", not "Royal Bank of Plaid Plaid Credit Card").
    const bankWords = new Set(l.bank.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3));
    const named = safeAccountName(l.account);
    const where = l.bank === 'your bank' || named.toLowerCase().split(/[^a-z0-9]+/).some((w) => bankWords.has(w)) ? named : `${l.bank} ${named}`;
    if (l.card) return l.balance === 0 ? `Nothing owed on your ${where}${when}.` : l.balance > 0 ? `Your ${where} is ${exactAmount(l)} in credit${when}.` : `You owe ${exactAmount(l)} on your ${where}${when}.`;
    return `Your ${where} has ${l.balance < 0 ? '-' : ''}${exactAmount(l)}${when}.`;
  }
  return balances(lines, o);
}

/**
 * Owner, 1 Dec 2026: "how much do I have" with one account linked: one sentence, the figure first. `asOf` as in the list.
 */
export function oneBalance(l: BalanceLine, o: { asOf?: string } = {}): string {
  const when = o.asOf ? ` (as of ${o.asOf})` : '';
  const bankWords = new Set(l.bank.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3));
  const named = safeAccountName(l.account);
  const where = l.bank === 'your bank' || named.toLowerCase().split(/[^a-z0-9]+/).some((w) => bankWords.has(w)) ? named : `${l.bank} ${named}`;
  return `You have ${l.balance < 0 ? '-' : ''}${exactAmount(l)} in your ${where}${when}.`;
}

// The next thing people say after a balance (brain/balanceTurn.ts balanceFollowReply; owner, 1 Dec 2026).

/** "is that up to date?", "when was that from?" */
export function balanceFresh(bank: string, asOf?: string): string {
  return `${asOf ? `That's what ${bank} gave me at ${asOf}.` : `That's the last figure ${bank} gave me.`} I check again whenever you ask, and card payments still pending might not be in it yet.`;
}

/** "that's wrong", "I have more than that". */
export function balanceLooksWrong(bank: string, asOf?: string): string {
  return `${asOf ? `That's what ${bank} gave me at ${asOf}` : `That's the last figure ${bank} gave me`}, so it can run behind your banking app: payments still pending aren't always in it. Ask me again in a bit and I'll check it again.`;
}

/** "refresh it" when the bank was read again just now. Followed by the balance. */
export const JUST_CHECKED = 'Just checked.';
/** "refresh it" when the bank was read moments ago and cannot be asked again yet. Followed by the balance. */
export function balanceAsFreshAsItGets(bank: string, asOf?: string): string {
  return asOf ? `That's what ${bank} gave me at ${asOf}, the newest it has.` : `That's the newest ${bank} has given me.`;
}

/** "which bank is that?" after one account's balance. */
export function thatIs(bank: string, account: string): string {
  const named = safeAccountName(account);
  return `That's your ${bank === 'your bank' ? named : `${bank} ${named}`}.`;
}
/** "which bank is that?" after a list. */
export function thatIsAll(banks: string[], accounts: number): string {
  const list = banks.length <= 1 ? banks.join('') : `${banks.slice(0, -1).join(', ')} and ${banks.at(-1)}`;
  return `That's ${accounts === 1 ? 'your one account' : `your ${accounts} accounts added up`}${list ? `, at ${list}` : ''}. Cards aren't counted in the total.`;
}
/** "and my savings?" with no savings account linked. */
export function noSuchAccount(kind: 'savings' | 'current'): string {
  return `I can't see a ${kind} account in your linked banks.`;
}

/** "what do I owe on my card" with no card linked. */
export function noCards(): string {
  return "I can't see a credit card in your linked banks.";
}

/** A bank is linked but no balance has come through yet (linked before balances were kept, or the bank didn't give one). */
export function balanceNotYet(): string {
  return "I don't have your balance yet. It'll show here after your bank's next update.";
}

/** No bank linked. */
export function balanceNoBank(addBank = false): string {
  return addBank
    ? 'You haven\'t linked a bank yet, so I can\'t see any accounts. Text "add a bank" to link one.'
    : "I can't see a balance without a linked bank. Once it's linked, ask me again.";
}

/** A message Stash sends first (no balance figure in it): the figures were lowered to the money in their current accounts. */
export const BY_BALANCE = "I'm going by what's in your account right now.";

/** Hardening C5 (MON-4): the day's or week's figure was lowered to the money in their current accounts. */
export function balanceCapLine(cap: number): string {
  return `Your current accounts have ${formatExact(cap)}, so I've kept to that.`;
}

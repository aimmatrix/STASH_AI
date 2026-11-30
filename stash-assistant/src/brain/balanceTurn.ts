// "What's my balance?" / "show me my accounts" in the chat (BALANCE_ENABLED=1 only, features.ts balanceOn). Rules and stored figures
// only, no model: the answer names each linked account under its bank with the balance as the bank last gave it (bank/balances.ts),
// to the penny, cards as owed (never added in), the total of the money they have, and when it was read.
// The router asks this after an open flow has had its go and before the rules, so a waiting question still gets its answer first.
//
// Owner phone test, 17 Nov 2026: "Show me my accounts" reached the model ("Your accounts show £18, £54, £90, £500 balances": no names,
// rounded). Now every everyday way of asking for the accounts reaches this fixed reply ("my accounts", "what accounts do I have", "can
// you show my bank accounts", "what's in my accounts", "balances pls"), and a question naming one account or bank gets just that one
// ("how much is in my savings", "my Chase", "what do I owe on my credit card").
//
// FAIL-SAFE (a user's sentence): only a QUESTION about the accounts is taken. Anything with a figure in it ("my balance is £300", "I've
// got £20 in my account") is a statement of money they have and goes where it always went (brain/rules.ts BALANCE_BEFORE, a not-spend);
// "how much have I got left" / "how much can I spend" stay the week's and today's figures (they are about the budget, not the bank). A
// question naming something that is none of their accounts ("how much is in my wallet") is not taken.
// Unset: balanceTurn returns null before reading anything, so a bare "balance" is the week's status as before. With BALANCE_ENABLED unset
// and MULTI_BANK_ENABLED=1, "my accounts" is the banks list (brain/banksTurn.ts), which names no figure.
import type { UserState } from '../types';
import { balanceOn } from '../features';
import { balancesOf, type BalanceRow } from '../bank/balances';
import { multiBankOn } from '../bank/banks';
import { formatDayShort, localParts, toLocalIsoDay } from '../clock';
import { timeZoneFor } from '../bank/countries';
import * as copy from '../copy/balance';

/** Older than this, the answer says the day too, not only the time. (Kept for callers; the time is now always said.) */
export const BALANCE_STALE_MS = 60 * 60 * 1000;

const BUDGET_WORDS = /\b(?:left|spend|spent|spending|remaining|spare|budget|allowance|afford|today|tonight|week|month|save|saved|saving|owe)\b/;
const BANK_WORDS = /\b(?:balances?|account|accounts|bank|banks|current account)\b/;
/** Words a question about the accounts may end with ("my accounts atm", "balances pls"). */
const TAIL = /(?:\s+(?:atm|rn|right now|now|currently|at the moment|at the min|please|pls|plz|thanks|ta|mate|again|then|lol|today|for me|exactly|roughly))+$/;
const LEAD = /^(?:(?:hey|hi|yo|oi|ok|okay|so|and|stash|please|pls|quick one|right|um|erm)\s+)+/;

/** Lower case, no punctuation, no filler at either end. */
function tidy(raw: string): string {
  return raw.toLowerCase().replace(/[’']/g, "'").replace(/[^\p{L}\p{N}'£₦$€\s]/gu, ' ').replace(/\s+/g, ' ').trim()
    .replace(LEAD, '').replace(TAIL, '').trim();
}

/** The everyday ways of asking to see every account (owner phone test, 17 Nov 2026). Matched against the tidied text. */
const ALL_SHAPES: RegExp[] = [
  /^(?:my |all my |all of my )?(?:bank )?accounts?(?: and (?:their |the )?balances?)?$/,
  /^(?:(?:can|could|will|would) (?:you|u) |can i |could i |i want to |i wanna |let me )?(?:show|list|see|check|give|tell|view|pull up|send)(?: me| us)?(?: all| all of| both)? (?:(?:my|the|me my) (?:bank )?accounts?|(?:my|me my) (?:bank )?balances?)(?: and (?:their |the |my )?balances?)?$/,
  /^(?:what|which|wat|wot) (?:bank )?accounts? (?:do i have|have i got|i have|i got|have i|are (?:linked|connected|there)|r linked|do i have linked)$/,
  /^(?:what'?s|whats|what is|wats) in (?:my|the) (?:bank |bank accounts|accounts?|banks?)(?: accounts?)?$/,
  /^(?:what'?s|whats|what is|wats|how'?s|hows|how is) my money(?: looking(?: like)?| at| doing)?$/,
  /^where(?:'s| is|s|) (?:all )?my (?:money|dosh|cash|funds)(?: at| kept)?$/,
  /^how much (?:money )?(?:have i got|do i have|i have|i got|is there|have i)(?: got)? (?:in total|altogether|overall|across (?:my|all my) accounts|in all my accounts|in (?:my|the) (?:bank|banks|accounts))$/,
  /^(?:all )?(?:my )?balances$/,
];

export type AccountsAsk = { scope: 'all' } | { scope: 'some'; words: string[]; /** "my chase": only a bank's or account's own name. */ bare?: true } | { scope: 'cards' };

/** Words that say which account, as they say it ("savings", "chase", "current account"). */
const FILLER_WORD = new Set(['my', 'the', 'a', 'in', 'on', 'of', 'account', 'accounts', 'acct', 'acc', 'balance', 'balances', 'bank', 'money', 'all', 'and', 'with', 'at']);

/** "how much is in my savings", "what's in my chase", "my saver balance", "balance of my current account". */
const SOME_SHAPES: RegExp[] = [
  /^how much(?: money)?(?: is| is there| have i got| do i have| i have| i got| have i| is left| have i got left| do i have left)(?: got)? (?:in|on) (?:my|the|me) (.+)$/,
  /^(?:what'?s|whats|what is|wats) (?:in|on) (?:my|the) (.+)$/,
  /^(?:what'?s |whats |what is |show me |check )?(?:my |the )?(.+?) balance$/,
  /^(?:what'?s |whats |what is |show me |check )?(?:the )?balance (?:of|on|in|for) (?:my|the) (.+)$/,
];

const CARD_SHAPES: RegExp[] = [
  /^(?:what|how much)(?: do| have)? i (?:owe|got owing|owed?) on (?:my|the) (?:credit )?cards?$/,
  /^(?:what'?s|whats|what is|how much is) (?:on|owed on|owing on) (?:my|the) (?:credit )?cards?$/,
  /^(?:my )?(?:credit )?card balances?$/,
];

/** Is this text a question about their bank balances or accounts? Pure; exported for tests. */
export function isBalanceQuestion(raw: string): boolean {
  return accountsAsk(raw) !== null;
}

/** What the text asks to see of their accounts, or null when it is not such a question. Pure; exported for tests. */
export function accountsAsk(raw: string): AccountsAsk | null {
  const t = tidy(String(raw ?? ''));
  if (!t || t.length > 80) return null;
  if (/\d/.test(t)) return null; // a figure: a statement of money they have, never this question
  if (/\b(?:your|you have|u have|my mate|my mum|my dad|my friend|my partner|someone|people)\b/.test(t)) return null;
  if (CARD_SHAPES.some((re) => re.test(t))) return { scope: 'cards' };
  if (/^(?:my |bank |account |current |the )?balances?$/.test(t) || /^(?:my )?(?:bank|account) balances?$/.test(t)) return { scope: 'all' };
  if (ALL_SHAPES.some((re) => re.test(t))) return { scope: 'all' };
  // Review fix (finding 8e): "my chase", "my saver": one or two words after "my" and nothing else. Read only when the words name one of
  // their linked banks or accounts by its own name (balanceTurn: bare), never a kind of account and never a goal of theirs.
  const bare = /^my ([a-z][a-z&'-]*(?: [a-z][a-z&'-]*)?)$/.exec(t);
  if (bare && !BUDGET_WORDS.test(bare[1])) return { scope: 'some', words: bare[1].split(' '), bare: true };
  // Review fix 2 (finding 8): the short forms, "how much in chase", "how much is in plaid exactly", "what's in chase", "money in monzo":
  // read only when the words name one of their linked banks or accounts by its own name (bare), exactly as "my chase".
  const loose = /^(?:how much(?: money)?(?: is| is there| have i got| do i have| have i| do i have left| is left| left)?(?: got)? in|(?:what'?s|whats|what is) in|money in) ([a-z][a-z&'-]*(?: [a-z][a-z&'-]*)?)$/.exec(t);
  if (loose && !BUDGET_WORDS.test(loose[1]) && !/\b(?:total|all|it|there|them|that|this|the|my|it's)\b/.test(loose[1])) return { scope: 'some', words: loose[1].split(' '), bare: true };
  for (const re of SOME_SHAPES) {
    const m = re.exec(t);
    if (!m) continue;
    const words = m[1].split(' ').filter((w) => w && !FILLER_WORD.has(w));
    if (words.some((w) => /^(?:check|show|tell|give|see|what|whats|what's|is|of|power|nature|trade|payments|life|work)$/.test(w))) return null;
    // ("check the balance": nothing says whose, or of what: not this question.)
    if (words.length === 0) return /\b(?:my|bank|banks|account|accounts|money)\b/.test(m[0]) ? { scope: 'all' } : null;
    if (words.length <= 3 && !words.some((w) => BUDGET_WORDS.test(w))) return { scope: 'some', words };
  }
  // Review fix (17 Nov 2026, finding 8b): "balance" only as THEIR balance, said last: "what's my balance", "tell me my bank balance".
  // Never "what is the balance of power", "check the balance" (of what?), "balance of trade".
  if (/\bbalances?\b/.test(t)) {
    const asks = /^(?:what|whats|what's|how|show|check|tell|give|can|could|do|is|any|and|so|ok|okay|hey|hi|please|stash)\b/.test(t) || /\?\s*$/.test(raw.trim());
    return asks && /\b(?:my|bank|account|accounts|current account) balances?$/.test(t) ? { scope: 'all' } : null;
  }
  // No "balance" word: only the plain "how much is in my account" / "how much money do I have" shapes, never a budget question.
  if (BUDGET_WORDS.test(t)) return null;
  if (/^how much(?: money)? (?:is|have i got|do i have|i have|is there|have i)(?: got)? (?:in|on) (?:my|the|all my)? ?(?:accounts?|bank|banks|current account)\b/.test(t)) return { scope: 'all' };
  if (/^how much money (?:do i have|have i got|i have|i got)(?: in total| altogether| overall)?$/.test(t)) return { scope: 'all' };
  if (/^how much (?:is|have i got|do i have) in (?:my|the) (?:account|bank)$/.test(t)) return { scope: 'all' };
  return BANK_WORDS.test(t) && /^what'?s in my (?:account|bank|accounts|banks)$/.test(t) ? { scope: 'all' } : null;
}

const stem = (w: string): string => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
const wordsOf = (s: string): string[] => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(stem);

/**
 * The kinds of account a word can mean, beside the names the bank gave. Review fix (17 Nov 2026, finding 8c): by the account's TYPE
 * when the bank gave one ("SAVINGS", "TRANSACTION"), its name only when the type says nothing, so "what's in my pot" is never a current
 * account that happens to be called "Bills pot".
 */
const SAVINGS_TYPE = /SAV|ISA|POT|DEPOSIT/i;
const CURRENT_TYPE = /TRANSACTION|CURRENT|CHECKING/i;
/** R4-10: an account's name says savings by whole words ("Easy Saver", "Cash ISA", "Holiday pot"), never by letters inside a name ("Louisa", "Isabel"). */
const SAVINGS_NAME = /\b(?:savings?|saver|isa|lisa|pots?|reserve)\b/i;
const KIND_WORDS: [RegExp, (r: BalanceRow) => boolean][] = [
  [/^(?:saving|saver|isa|save|pot)$/, (r) => !r.card && (SAVINGS_TYPE.test(r.type ?? '') || (!CURRENT_TYPE.test(r.type ?? '') && SAVINGS_NAME.test(r.account)))],
  [/^(?:current|checking|everyday|main|spending|daily)$/, (r) => !r.card && (CURRENT_TYPE.test(r.type ?? '') || (!SAVINGS_TYPE.test(r.type ?? '') && /current|checking|everyday|main|spending/i.test(r.account)))],
  [/^(?:card|credit|creditcard|amex|visa|mastercard)$/, (r) => r.card],
];

/**
 * The rows a few words point at: each word is the bank's name, the account's name, or the kind of account. A word that is a kind of
 * account and the only word typed ("pot", "savings") is read as the kind alone (finding 8c). `bare` ("my chase"): names only.
 */
function rowsNamed(rows: BalanceRow[], words: string[], bare = false): BalanceRow[] {
  const want = words.map(stem);
  const kindOnly = want.length === 1 && KIND_WORDS.some(([re]) => re.test(want[0]));
  // ("pot" with a savings account called "Holiday pot": that one, not every savings account. A pot is one kind of savings.)
  const named = kindOnly && want[0] === 'pot' && rows.some((r) => KIND_WORDS.some(([re, fits]) => re.test(want[0]) && fits(r)) && new Set([...wordsOf(r.bank), ...wordsOf(r.account)]).has(want[0]));
  return rows.filter((r) => {
    const have = new Set([...wordsOf(r.bank), ...wordsOf(r.account)]);
    if (bare) return want.every((w) => have.has(w));
    if (kindOnly) return KIND_WORDS.some(([re, fits]) => re.test(want[0]) && fits(r)) && (!named || have.has(want[0]));
    return want.every((w) => have.has(w) || KIND_WORDS.some(([re, fits]) => re.test(w) && fits(r)));
  });
}

/** "5:50pm" today, "9:14am Fri 14 Nov" another day, in their time zone. */
export function whenRead(at: Date, now: Date, tz: string): string {
  const p = localParts(at, tz);
  const h12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  const time = `${h12}:${String(p.minute).padStart(2, '0')}${p.hour < 12 ? 'am' : 'pm'}`;
  const day = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
  return day === toLocalIsoDay(now, tz) ? time : `${time} ${formatDayShort(day)}`;
}

/**
 * Review fix 1 (finding 3): when the bank last gave the balances, said exactly as the accounts reply says it ("5:50pm", "9:14am Fri 14
 * Nov"), for another reply that states a balance (brain/askAnswers.ts accountCompareReply). Undefined when no bank says.
 */
export function balancesAsOf(state: UserState, now: Date): string | undefined {
  const at = balancesOf(state).oldestAt;
  return at ? whenRead(new Date(at), now, timeZoneFor(state.profile)) : undefined;
}

/** The reply as one text (the bubbles of a long list joined), or null. Kept for callers and tests; the router sends accountsReply's bubbles. */
export function balanceTurn(state: UserState, raw: string, o: { now: Date }): string | null {
  return accountsReply(state, raw, o)?.join('\n\n') ?? null;
}

/**
 * The reply's messages, or null when the switch is off or the text is not an accounts question. Reads only; nothing is written. A long
 * list is one bubble per bank (copy/balance.ts balanceBubbles, review fix finding 8d), each within its limit.
 */
export function accountsReply(state: UserState, raw: string, o: { now: Date }): string[] | null {
  if (!balanceOn()) return null;
  const ask = accountsAsk(raw);
  if (!ask) return null;
  const b = balancesOf(state);
  if (ask.scope === 'some' && ask.bare) {
    // "my chase": only when it names a linked bank or account, and no goal of theirs has that name (a better reading).
    const goalWords = new Set(state.goals.flatMap((g) => wordsOf(g.name)));
    if (ask.words.some((w) => goalWords.has(stem(w))) || rowsNamed(b.rows, ask.words, true).length === 0) return null;
  }
  if (!b.linked) return [copy.balanceNoBank(multiBankOn())];
  if (b.rows.length === 0) return [copy.balanceNotYet()];
  const own = state.profile.currency ?? 'GBP';
  const tz = timeZoneFor(state.profile);
  // Owner, 30 Nov 2026 (Lunch Flow test): "what about my Chase" said "as of 19 Nov" because ANOTHER bank (a sandbox one) was last read
  // then. The time said is that of the banks in the answer: the oldest of THOSE rows. When the banks listed were read at clearly
  // different times (over two hours apart), each bank's heading carries its own time instead of one old time for all.
  const oldestOf = (rows: BalanceRow[]): string | undefined => {
    const ts = rows.map((r) => (r.at ? Date.parse(r.at) : NaN)).filter(Number.isFinite);
    return ts.length ? whenRead(new Date(Math.min(...ts)), o.now, tz) : undefined;
  };
  const spread = (rows: BalanceRow[]): boolean => {
    const ts = rows.map((r) => (r.at ? Date.parse(r.at) : NaN)).filter(Number.isFinite);
    return ts.length > 1 && Math.max(...ts) - Math.min(...ts) > 2 * 3_600_000;
  };
  const lines = (rows: BalanceRow[], perBank = false) => rows.map((r) => ({
    bank: perBank && r.at ? `${r.bank} (as of ${whenRead(new Date(r.at), o.now, tz)})` : r.bank,
    account: r.account, balance: r.balance, own: r.currency === own, currency: r.currency, card: r.card,
  }));
  const timed = (rows: BalanceRow[]): { asOf?: string } => {
    if (spread(rows)) return {};
    const asOf = oldestOf(rows);
    return asOf ? { asOf } : {};
  };
  const some = (rows: BalanceRow[]): string[] => (rows.length === 1
    ? [copy.someBalances(lines(rows), timed(rows))]
    : copy.balanceBubbles(lines(rows, spread(rows)), timed(rows)));
  if (ask.scope === 'cards') {
    const cards = b.rows.filter((r) => r.card);
    if (cards.length === 0) return [copy.noCards()];
    return some(cards);
  }
  if (ask.scope === 'some') {
    const rows = rowsNamed(b.rows, ask.words, ask.bare === true);
    if (rows.length === 0) return null; // none of their accounts: not this question ("how much is in my wallet")
    return some(rows);
  }
  return copy.balanceBubbles(lines(b.rows, spread(b.rows)), { ...timed(b.rows), missing: b.missing, ...(b.missingBanks ? { missingBanks: b.missingBanks } : {}) });
}

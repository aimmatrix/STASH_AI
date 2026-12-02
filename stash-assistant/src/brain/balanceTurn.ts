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
const TAIL = /(?:\s+(?:atm|rn|right now|now|currently|at the moment|at the min|please|pls|plz|thanks|ta|mate|again|then|lol|today|for me|exactly|roughly|looking like|looking|altogether))+$/;
const LEAD = /^(?:(?:hey|hi|yo|oi|ok|okay|so|and|stash|please|pls|quick one|right|um|erm)\s+)+/;

/**
 * Owner, 1 Dec 2026 ("make asking how much I have smoother"): slips of the thumb in the few words these questions are made of ("hw much
 * do i hve", "how much is in my acount", "whats my balence"). Whole words only, and only words that are no other word.
 */
const TYPOS: [RegExp, string][] = [
  [/\b(?:hw|hwo|hoe|ow)(?= (?:much|mcuh|muhc|muc)\b)/g, 'how'], [/\b(?:mcuh|muhc|muc|mutch)\b/g, 'much'],
  [/\b(?:hve|hav|hvae|ahve)\b/g, 'have'], [/\b(?:mony|moeny|monye|mney|monney)\b/g, 'money'],
  [/\b(?:acount|accont|accout|acconut|acccount|accoutn)\b/g, 'account'], [/\b(?:acounts|acconts|accouts)\b/g, 'accounts'],
  [/\b(?:balence|ballance|balanse|balnce|blance|balace|balanc|balane)\b/g, 'balance'], [/\b(?:bnak|bamk|bnk)\b/g, 'bank'],
];

/** Lower case, no punctuation, no filler at either end. `keepLead`: the lead words stay ("and my savings" keeps its "and"). */
function tidy(raw: string, keepLead = false): string {
  let t = raw.toLowerCase().replace(/[’']/g, "'").replace(/[^\p{L}\p{N}'£₦$€\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  for (const [re, to] of TYPOS) t = t.replace(re, to);
  t = (keepLead ? t : t.replace(LEAD, '')).replace(TAIL, '').trim();
  // "how much you have in the bank", "how much do we have in our account": said to Stash about their own money (owner, 1 Dec 2026).
  return t.replace(/^how much (money )?(?:(?:do|have) )?(?:you|u|we)(?: have| got| have got)? (?=in (?:the|my|our) (?:bank|banks|accounts?)\b)/, (_m, money: string | undefined) => `how much ${money ?? ''}do i have `)
    .replace(/\bin our (?=(?:bank|banks|accounts?)\b)/, 'in my ');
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

/**
 * Owner, 1 Dec 2026: "how much do I have" answered with the week's spending money ("Your week is £0 for now…"), and "how much you have
 * in the bank", "do I have any money", "bal" got a menu or "I'm not sure". With a bank linked these all mean the bank. Whole text only;
 * a budget word ("left", "to spend", "this week") is never here (BUDGET_WORDS is asked first).
 */
const SOFT_SHAPES: RegExp[] = [
  /^how much (?:money |cash |dosh |dough |funds |£ )?(?:have i got|do i have|i have|i got|i've got|ive got|have i|do i got|i have got)(?: (?:in total|overall|available|to my name|in there))?$/,
  /^(?:(?:can|could) (?:you|u) |pls |please )?(?:check|tell me|show me|see|let me know|let me see) how much (?:money |cash )?(?:i have|i've got|ive got|i got|i have got|ive)(?: got)?$/,
  /^(?:do i have|have i got|i got|got|do i got|have i) (?:any |much |a lot of )?(?:money|cash|funds|dosh)(?: at all| in (?:my|the) (?:bank|account))?$/,
  /^am i (?:broke|skint|rich|poor|minted|loaded|overdrawn|in the red|in my overdraft|in the black)$/,
  /^how (?:rich|broke|skint|poor|loaded) am i$/,
  /^what am i working with$/,
  /^what (?:do i have|have i got|i got|i have|is there|have i) in (?:my|the) (?:bank|banks|accounts?)$/,
  // (Never a bare "money" or "cash": each is also an answer to a question, "how did you pay?" "cash".)
  /^(?:bal|balance check|(?:whats |what's |what is )?(?:my )?available (?:balance|funds|money)|(?:my )?funds|my money|my cash|my dosh)$/,
];

/**
 * `soft` (owner, 1 Dec 2026): everyday words that mean the bank when one is linked ("how much do I have", "am I broke", "funds") and
 * were never an accounts question before. With no bank or no balance yet they are not taken, so that person's reply is as it was.
 */
export type AccountsAsk = { scope: 'all'; soft?: true } | { scope: 'some'; words: string[]; /** "my chase": only a bank's or account's own name. */ bare?: true } | { scope: 'cards' };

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
  // (Before "my chase" and "<name> balance" below, which would read "my money" and "available balance" as an account's name.)
  if (!BUDGET_WORDS.test(t) && SOFT_SHAPES.some((re) => re.test(t))) return { scope: 'all', soft: true };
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
  if (SOFT_SHAPES.some((re) => re.test(t))) return { scope: 'all', soft: true };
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
  if (ask.scope === 'all' && ask.soft && b.rows.length === 0) return null; // no balance to say: read as it always was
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
    if (rows.length === 0) {
      // Money talk (1 Dec 2026): "how much is in my savings" with no savings account linked says so (it got "I can't work that one
      // out"). Only a kind of account said on its own, and never when they have a goal (their "savings" may be that).
      const kind = !ask.bare && ask.words.length === 1 && state.goals.length === 0 ? stem(ask.words[0]) : '';
      if (/^(?:saving|saver|isa)$/.test(kind)) return [copy.noSuchAccount('savings')];
      if (/^(?:card|credit|creditcard)$/.test(kind)) return [copy.noCards()];
      return null; // none of their accounts: not this question ("how much is in my wallet")
    }
    return some(rows);
  }
  // Owner, 1 Dec 2026: one account and nothing else to say is one plain sentence ("You have £1,000.00 in your Monzo Current Account"),
  // never a list of one with a total under it.
  // The same with a card beside it: the money first, then what is owed on the card (never taken off it).
  const money = b.rows.filter((r) => !r.card);
  if (money.length === 1 && !b.missing && b.rows.length <= 3) {
    const cards = b.rows.filter((r) => r.card);
    return [[copy.oneBalance(lines(money)[0], timed(b.rows)), ...cards.map((r) => copy.someBalances(lines([r])))].join('\n')];
  }
  return copy.balanceBubbles(lines(b.rows, spread(b.rows)), { ...timed(b.rows), missing: b.missing, ...(b.missingBanks ? { missingBanks: b.missingBanks } : {}) });
}

/**
 * The money in their accounts as the bank last gave it: cards left out, their own currency only. `most`: the fullest single account (a
 * payment comes out of one account). Null when no balance is known. For "do I have enough to send Jay £20" and the read-back's heads-up.
 */
export function moneyOnHand(state: UserState): { total: number; most: number; accounts: number } | null {
  const own = state.profile.currency ?? 'GBP';
  const rows = balancesOf(state).rows.filter((r) => !r.card && r.currency === own);
  if (rows.length === 0) return null;
  return { total: rows.reduce((sum, r) => sum + r.balance, 0), most: Math.max(...rows.map((r) => r.balance)), accounts: rows.length };
}

// ---------------------------------------------------------------------------
// The next thing people say after a balance (owner, 1 Dec 2026)
// ---------------------------------------------------------------------------

/** How long after a balance reply a short follow-up ("is that up to date?", "and my savings?") is read as about it. */
export const BALANCE_FOLLOW_MS = 10 * 60 * 1000;

/** Stash's last message was a balance reply, and recent. Read from the outbox (the reply's own words), nothing extra is stored. */
export function balanceJustTold(state: Pick<UserState, 'outbox'>, now: Date): boolean {
  // (The last message, or the one before it when a short line of the same turn followed the balance.)
  return state.outbox.slice(-2).some((m) => now.getTime() - Date.parse(m.at) <= BALANCE_FOLLOW_MS && balanceText(m.text));
}
function balanceText(text: string): boolean {
  return /^(?:Your accounts:|You have -?£[\d,.]+ in your |Your [^\n]{1,60} has -?£|You owe £[\d,.]+ on your |That's what [^\n]{1,40} gave me at |Just checked[:.] |I can't see a (?:savings|current|credit card) )/.test(text) || /\bin total(?: \(not counting[^)]*\))?, as of \d/.test(text);
}

export type BalanceFollow =
  | { kind: 'fresh' } | { kind: 'refresh' } | { kind: 'wrong' } | { kind: 'which' }
  | { kind: 'other'; words: string[] };

const FRESH = /^(?:(?:is|was) (?:that|this|it) (?:up to date|uptodate|live|current|right|correct|accurate|recent|the latest|latest|real ?time|as of now|from now|from today|todays|today's)|(?:when|what time) (?:was|is) (?:that|this|it)(?: from| updated| last updated| checked| read| as of)?|when did you (?:last )?(?:check|update|read)(?: it| that| my bank)?|how (?:old|recent|fresh|up to date) is (?:that|this|it)|(?:are you|you|u) sure|is that right|as of when|since when)$/;
const REFRESH = /^(?:(?:can|could) (?:you|u) |please |pls )?(?:refresh|update|reload|re-?check|check again|check it again|check that again|get the latest|sync|resync|double check|look again)(?: it| that| my balance| the balance| my accounts?| my bank| again| now| please| pls| for me)*$/;
const WRONG = /^(?:no )?(?:(?:that'?s|thats|that is|it'?s|its|this is|that looks|that seems|looks|seems) (?:wrong|not right|incorrect|off|old|out of date|outdated|not correct|not my balance|way off|a bit off|not up to date)|(?:it|that) (?:isn'?t|isnt|is not|cant be|can'?t be|cannot be) (?:right|correct)|that (?:doesn'?t|doesnt|does not) (?:look|seem|sound) right|i (?:have|ve got|have got|should have|thought i had|'ve got) (?:more|less) than that|thats? not what my (?:bank|app|banking app) says)$/;
const WHICH = /^(?:(?:which|what) (?:bank|account|one)(?: is (?:that|this|it))?|where is that|whats that in|what's that in|which bank is that in|is that (?:all )?(?:my )?(?:accounts?|banks?)(?: added up| together)?)$/;
const OTHER = /^(?:and|what about|how about|and what about|and how about|what's in|whats in|and in|and on)\s+(?:in |on )?(?:my |the )?([a-z][a-z&'-]*(?: [a-z][a-z&'-]*){0,2})$/;

/** What a short text right after a balance reply asks about it, or null. Pure; exported for tests. */
export function balanceFollow(raw: string): BalanceFollow | null {
  const t = tidy(String(raw ?? ''));
  if (!t || t.length > 60 || /\d/.test(t)) return null;
  if (FRESH.test(t)) return { kind: 'fresh' };
  if (REFRESH.test(t)) return { kind: 'refresh' };
  if (WRONG.test(t)) return { kind: 'wrong' };
  if (WHICH.test(t)) return { kind: 'which' };
  const o = OTHER.exec(tidy(String(raw ?? ''), true));
  if (o) {
    const words = o[1].split(' ').filter((w) => w && !FILLER_WORD.has(w));
    if (words.length > 0 && words.length <= 3 && !words.some((w) => BUDGET_WORDS.test(w))) return { kind: 'other', words };
  }
  return null;
}

/**
 * The reply to a follow-up right after a balance (balanceJustTold), or null when the text is not one. `refreshed`: the bank was read
 * again just now for this turn (the router's on-demand read). Reads only.
 */
/**
 * Lunch Flow review, 2 Dec 2026: "is my balance up to date?" asked on its own (no balance just told) went to the model, which said "as
 * last read. I update your records whenever your bank provides new information": no time, no day. Asked on its own, about the balance,
 * the bank or the payments, it is answered here: when the bank was last read, and the day of the newest payment Stash holds.
 */
const FRESH_ALONE = /^(?:(?:is|are) (?:my |the )?(?:bank |account |chase |monzo )?(?:balances?|accounts?|bank|money|transactions|payments|data|records|info(?:rmation)?) (?:all )?(?:up to date|uptodate|live|current|recent|fresh|the latest|latest|real ?time|stale|old|out of date)|when (?:did you|did u) (?:last )?(?:check|update|read|sync|look at)(?: my| the)? (?:bank|balances?|accounts?|transactions|payments)|when (?:was|were) (?:my |the )?(?:bank|balances?|accounts?|transactions|payments) (?:last )?(?:checked|updated|read|synced)|how (?:up to date|fresh|recent|old|current) (?:is|are) (?:my |the |your )?(?:balances?|bank|accounts?|transactions|payments|data|records|info(?:rmation)?))$/;
export function freshnessReply(state: UserState, raw: string, o: { now: Date }): string | null {
  if (!balanceOn()) return null;
  const t = tidy(String(raw ?? ''));
  if (!t || t.length > 70 || !FRESH_ALONE.test(t)) return null;
  const b = balancesOf(state);
  if (b.rows.length === 0) return null;
  const tz = timeZoneFor(state.profile);
  const banks = [...new Set(b.rows.map((r) => r.bank))];
  const bank = banks.length === 1 && banks[0] !== 'your bank' ? banks[0]! : banks.length === 1 ? 'your bank' : 'your banks';
  const asOf = b.oldestAt ? whenRead(new Date(b.oldestAt), o.now, tz) : undefined;
  const today = toLocalIsoDay(o.now, tz);
  const newest = state.txns.filter((x) => x.type !== 'cash_manual' && x.date <= today).reduce<string>((d, x) => (x.date > d ? x.date : d), '');
  const read = asOf ? `I last read ${bank} at ${asOf}.` : `I read ${bank} whenever you ask.`;
  const pay = newest ? ` The newest payment I can see is from ${formatDayShort(newest as never)}${newest < today ? '; banks can take a day to show new ones' : ''}.` : '';
  return `${read}${pay} Say "refresh" after asking for your balance and I'll read it again.`;
}

export function balanceFollowReply(state: UserState, raw: string, o: { now: Date; refreshed?: boolean }): string[] | null {
  if (!balanceOn() || !balanceJustTold(state, o.now)) return null;
  const ask = balanceFollow(raw);
  if (!ask) return null;
  const b = balancesOf(state);
  if (b.rows.length === 0) return null;
  const tz = timeZoneFor(state.profile);
  const banks = [...new Set(b.rows.map((r) => r.bank))];
  const bank = banks.length === 1 && banks[0] !== 'your bank' ? banks[0] : banks.length === 1 ? 'your bank' : 'your banks';
  const asOf = b.oldestAt ? whenRead(new Date(b.oldestAt), o.now, tz) : undefined;
  if (ask.kind === 'fresh') return [copy.balanceFresh(bank, asOf)];
  if (ask.kind === 'wrong') return [copy.balanceLooksWrong(bank, asOf)];
  if (ask.kind === 'refresh') {
    const again = accountsReply(state, 'my accounts', o) ?? [];
    return [[o.refreshed ? copy.JUST_CHECKED : copy.balanceAsFreshAsItGets(bank, asOf), ...again].join('\n\n')];
  }
  if (ask.kind === 'which') {
    // The one account the last answer named ("You owe £409.50 on your Monzo Credit Card"), in its own words.
    const told = state.outbox.slice(-2).map((m) => m.text).reverse().find(balanceText) ?? '';
    const named = /^(?:You have -?£[\d,.]+ in your |You owe £[\d,.]+ on your |Your )([^\n(]{1,60}?)(?: has -?£[\d,.]+)?(?: \(as of [^)]*\))?\.(?:\n|$)/.exec(told);
    if (named && !told.includes('\n')) return [`That's your ${named[1].trim()}.`];
    const money = b.rows.filter((r) => !r.card);
    if (b.rows.length === 1 || money.length === 1) { const r = money[0] ?? b.rows[0]; return [copy.thatIs(r.bank, r.account)]; }
    return [copy.thatIsAll(banks.filter((x) => x !== 'your bank'), money.length)];
  }
  const rows = rowsNamed(b.rows, ask.words);
  if (rows.length > 0) return accountsReply(state, `my ${ask.words.join(' ')} balance`, o);
  const kind = ask.words.length === 1 ? KIND_WORDS.find(([re]) => re.test(stem(ask.words[0]))) : undefined;
  if (!kind) return null;
  return [/^(?:card|credit|creditcard|amex|visa|mastercard)$/.test(stem(ask.words[0])) ? copy.noCards() : copy.noSuchAccount(stem(ask.words[0]) === 'saving' || /^(?:saver|isa|save|pot)$/.test(stem(ask.words[0])) ? 'savings' : 'current')];
}

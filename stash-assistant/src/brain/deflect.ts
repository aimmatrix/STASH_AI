// Hardening A5 (LLM-1, LLM-5): texts no feature handled that ask Stash to DO something it cannot do from the chat (pay someone, link a
// bank, set a reminder) or to talk about something that is not money (a poem, a joke, the weather) get one fixed line, by rules, before
// any model is asked. A model asked these is the one that says "Done, I've sent Jay the money" or writes the poem with a link in it.
// FAIL-SAFE (a user's sentence): nothing here saves or sends anything; a text it does not read goes on exactly as before.
import { formatMoney, moneyMentions, currentCurrency, CURRENCY_SYMBOL } from '../money';
import { oweOn, sendMoneyOn } from '../features';
import { multiBankOn } from '../bank/banks';
import { NOT_PEOPLE } from './moneyTalk';
import { ADD_BANK, CANT_MOVE_OWN, CANT_PAY, CANT_REMIND, cantRemindOweLine, MONEY_ONLY, payVia, paySomeone } from '../copy/openChat';
import { normaliseText } from './rules';
import { nearWord } from './ownAccounts';

/** Words every bank's name may share: never one bank's own word. */
const SHARED_NAME_WORD = /^(?:bank|royal|of|the|and|account|building|society|mutual|national|card|credit|current|checking|savings?|saver|isa|easy|access)$/;

/**
 * Asking for something that is not about money at all. (Production readiness R1-4: "send me a link" and "send me a link to connect my bank"
 * are no longer here: they are how people ask for their bank link again. A link to anything else, "a link to a recipe", still is.)
 */
const OFF_MONEY = new RegExp([
  String.raw`\b(?:write|compose|make up|make|tell|give|sing|draw)\b(?: me| us)?(?: a| an| some| the)?(?: \w+){0,2} (?:poem|haiku|song|joke|story|essay|limerick|rap|riddle|lyrics|tweet|caption|cover letter|speech)s?\b`,
  String.raw`\b(?:poem|haiku|limerick|lyrics|recipe|horoscope)s?\b`,
  String.raw`\bwhat(?:'s|s| is) the weather\b`, String.raw`\bweather (?:today|tomorrow|forecast|like)\b`, String.raw`\bhow(?:'s|s| is) the weather\b`,
  String.raw`\btranslate\b`, String.raw`\bmy homework\b`, String.raw`\b(?:give|send|recommend) me (?:a |some )?(?:website|url|site)s?\b`, String.raw`\b(?:give|send|recommend) me (?:a |some )?links? (?:to|for) (?!(?:connect|link|reconnect|relink|add|fix)\b|(?:my |the |a |our )?(?:bank|account|split|pay))`,
  String.raw`\binclude a (?:link|website|url)\b`,
].join('|'));

/** A request for Stash to pay, send or transfer money to someone (never a spend already made: "paid", "sent"). */
const PAY_ASK = /^(?:hey |hi |ok |okay |so |also |and |stash,? )*((?:can|could|will|would) (?:u|you|ya|stash)(?: please| pls| plz)? |please |pls |plz )?(?:pay|send|transfer|give|venmo|bank transfer)\s+(?!off\b|back\b|down\b|for\b|my\b|me\b|it\b|bills?\b|rent\b|tax\b|in\b|out\b|less\b|more\b)(.+)$/;
/** Words after "pay" that are not a person ("send to savings £20" used to get 'To pay To, say …'). */
const NOT_A_NAME = /^(?:to|into|my|savings?|saver|isa|pot|goal|the|a|an|some|money|cash|them|him|her|us|someone|somebody|people|everyone|it|this|that|what|all|back|off|help|links?|pics?|photos?|details|over|word|messages?|texts?|emails?|now|today|tomorrow|please|pls|plz|£|\$|₦|\d)$/;

/** "link/connect/add my other bank (account)", any wording the bank step did not take. */
const BANK_ASK = /\b(?:link|connect|add|hook up|sync)\b.*\b(?:other|another|second|new|different)\b.*\bbank\b|\b(?:link|connect|add)\b (?:up )?(?:my |another |a )?(?:\w+ )?bank(?: account)?s? (?:for me|please|too|as well)\b/;

/** "remind me to …", "set a reminder", any wording no feature handled. */
// (Owner phone test, 17 Nov 2026: "remind me what I'm saving for" asks to be told, not reminded later: never this line.)
const REMIND_ASK = /\b(?:remind me(?! (?:what|which|how much|how many|who|of my|about my (?:goals?|accounts?|balance|banks?)))|set (?:a |me a |up a )?reminder|can you remind(?! me (?:what|which|how much|how many|who))|could you remind(?! me (?:what|which|how much|how many|who))|reminder (?:for|to|about))\b/;

/** The person's name in a pay request ("jay the 20 for the pizza" -> "Jay"), or undefined. */
function nameIn(rest: string): string | undefined {
  const words = rest.trim().split(/\s+/);
  const to = words.indexOf('to');
  const pick = (w?: string) => (w && /^\p{L}[\p{L}'-]{0,19}$/u.test(w) && !NOT_A_NAME.test(w) ? w.charAt(0).toUpperCase() + w.slice(1) : undefined);
  return pick(words[0]) ?? (to >= 0 ? pick(words[to + 1]) : undefined);
}

/** The amount in a pay request: a figure with its sign, or "the 20" / "20 quid" read in the account's money. */
function amountIn(rest: string): string | undefined {
  const typed = moneyMentions(rest)[0];
  if (typed) return formatMoney(typed.pence);
  const bare = rest.match(/(?:^|\s)(\d{1,5}(?:\.\d{2})?)(?:\s*(?:quid|pounds?|bucks|dollars|naira))?(?=\s|$)/);
  if (!bare) return undefined;
  const n = Number(bare[1]);
  return Number.isFinite(n) && n > 0 ? `${CURRENCY_SYMBOL[currentCurrency()]}${bare[1].replace(/\.00$/, '')}` : undefined;
}

/**
 * Intent push (20 Nov 2026, owner on the demo): "transfer £30 to frenway", "can u pay jay the 20" got 'To pay Jay, say "send £20 to
 * Jay"': Stash knew exactly what was meant and asked them to type it again. With send money on, such a request with a person and an
 * amount is now read AS that send (the same read-back and strict YES follow). Null for anything else, or with send money off.
 */
export function payAskAsSend(raw: string, goalNames: readonly string[] = []): string | null {
  if (!sendMoneyOn()) return null;
  const t = normaliseText(raw).replace(/\s+/g, ' ').trim();
  const pay = t.match(PAY_ASK);
  if (!pay) return null;
  // (A time or day in it is send-later's to read, whole: never dropped by a rewrite. "send …" is send money's own sentence.)
  if (/^(?:[\p{L}',]+ ){0,6}?send\b/u.test(t) && !/\b(?:pay|transfer|give)\b/.test(t)) return null;
  if (/\b(?:today|tonight|tomorrow|tmrw|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next|later|morning|afternoon|evening|minutes?|hours?|days?|weeks?|am|pm|o'?clock|noon|midnight|at \d|on the|by \d|in \d)\b|\d(?:am|pm)\b|\d:\d/u.test(t)) return null;
  const name = nameIn(pay[2]);
  const amount = amountIn(pay[2]);
  if (!name || !amount) return null;
  // ("transfer £20 to holiday" is a goal top-up, read by the rules as before; "to savings" and the like are their own accounts.)
  const n = name.toLowerCase();
  if (goalNames.some((g) => normaliseText(g).split(/\s+/).includes(n)) || /^(?:savings?|saver|isa|pot|goal|current|checking|card)$/.test(n)) return null;
  return `send ${amount} to ${name}`;
}

/** "give jay a call", "give james his book back", "pay mum a visit": a thing, not money (with no amount, never a payment asked for). */
const A_THING = /^\S+(?: \S+)? (?:a|an|his|her|their|my|your) (?!(?:money|cash|payment|transfer|share|half|cut|bit|few|tenner|fiver|rent|wages|deposit|change)\b)/;

/**
 * Money talk (owner, 1 Dec 2026): what a pay request no send reader took names: the person, the amount, or both ("pay jay when I'm
 * home", "can you send 20", "send £20 of that to jay"). The router asks for the missing piece and reads the answer, or runs the send,
 * instead of 'To pay Jay, say "send £12 to Jay"'.
 * Null for anything else (the same texts `deflection` gives its pay line to), or with send money off.
 */
export function payAskOpen(raw: string, goalNames: readonly string[] = []): { name?: string; amountMinor?: number } | null {
  if (!sendMoneyOn()) return null;
  const t = normaliseText(raw).replace(/\s+/g, ' ').trim();
  const pay = t.match(PAY_ASK);
  if (!pay) return null;
  const name = nameIn(pay[2]);
  if (name && goalNames.some((g) => normaliseText(g).split(/\s+/).includes(name.toLowerCase()))) return null;
  const amount = amountIn(pay[2]);
  const sendVerb = /^(?:(?:hey |hi |ok |okay |so |also |and |stash,? )*)?(?:(?:can|could|will|would) (?:u|you|ya|stash)(?: please| pls| plz)? |please |pls |plz )?(?:send|transfer)\b/.test(t);
  if (!name && !((!!pay[1] || sendVerb) && amount)) return null;
  const minor = amount ? moneyMentions(amount)[0]?.pence : undefined;
  if (!name && !minor) return null;
  // Never a person or a payment to someone: "pay attention", "send jay a message", "transfer 50 to savings" (their own account).
  if (NOT_PEOPLE.test(pay[2]) || /\b(?:to|into) (?:my |the )?(?:savings?|saver|isa|pot|current|card|credit card|account|goal|own)\b/.test(pay[2])) return null;
  // A person with no amount: only when little else was said ("pay jay", "pay jay when I'm home" is still an ask of who and how much).
  if (name && !minor && pay[2].trim().split(/\s+/).length > 6) return null;
  if (name && !minor && A_THING.test(pay[2].trim())) return null;
  return { ...(name ? { name } : {}), ...(minor ? { amountMinor: minor } : {}) };
}

/** The fixed line for a text that asks Stash to do something it cannot do here, or null. */
export function deflection(raw: string, goalNames: readonly string[] = []): string | null {
  const t = normaliseText(raw).replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const pay = t.match(PAY_ASK);
  if (pay) {
    const asked = !!pay[1];
    const name = nameIn(pay[2]);
    // (Intent push: "transfer £20 to holiday" names a goal: the rules' top-up, never a person to pay.)
    if (name && goalNames.some((g) => normaliseText(g).split(/\s+/).includes(name.toLowerCase()))) return null;
    const amount = amountIn(pay[2]);
    // Money talk (1 Dec 2026): "pay attention", "send love", "send jay a message" got 'To pay Attention, say "send £12 to Attention"'.
    // With no amount in it, such a text is not a payment at all. "transfer 50 to savings" is their own account, said as that.
    if (!amount && (NOT_PEOPLE.test(pay[2]) || A_THING.test(pay[2].trim()))) return null;
    if (amount && /\b(?:to|into) (?:my |the )?(?:savings?|saver|isa|pot|own account)(?: account)?$/.test(pay[2].trim())) return CANT_MOVE_OWN;
    // "send help" is not a payment; "pay 4 for the cinema, £36" (no name, not asked of Stash) is the rules' own question. "send £3" or
    // "transfer £3" with no one named is a payment asked for, never spending "on send" (live test, 17 Nov 2026).
    const sendVerb = /^(?:(?:hey |hi |ok |okay |so |also |and |stash,? )*)?(?:(?:can|could|will|would) (?:u|you|ya|stash)(?: please| pls| plz)? |please |pls |plz )?(?:send|transfer)\b/.test(t);
    if (!name && !((asked || sendVerb) && amount)) return null;
    if (!sendMoneyOn()) return CANT_PAY;
    return name ? payVia(name, amount) : paySomeone(amount);
  }
  // "just send £3", "ok then transfer £10": a few lead words, then send/transfer and an amount. Never spending "on send".
  const lateSend = /^(?:[\p{L}']+ ){1,3}(?:send|transfer) ([£₦$€]?\d[\d,]*(?:\.\d{1,2})?)(?: (?:quid|pounds?))?$/u.exec(t);
  if (lateSend) {
    if (!sendMoneyOn()) return CANT_PAY;
    return paySomeone(amountIn(lateSend[1]));
  }
  if (BANK_ASK.test(t) && multiBankOn()) return ADD_BANK;
  if (REMIND_ASK.test(t)) return oweOn() ? cantRemindOweLine() : CANT_REMIND;
  return null;
}

/** The kinds of account a side of a move may name instead of an account's own name. */
const OWN_KIND = /^(?:savings?|saver|current|checking|credit card|card|isa|easy access)(?: account| pot)?$/;
/** "move 20 from chase to plaid", "can you transfer £50 from my current account to savings": from one named place to another. */
const OWN_MOVE = /^(?:(?:can|could|will|would) (?:u|you)(?: please| pls| plz)? |please |pls |plz )?(?:move|transfer|shift|send|put)\s+(?:[£₦$€]?\d[\d,]*(?:\.\d{1,2})?(?:\s*(?:quid|pounds?|k))?\s+|(?:some )?money\s+|it\s+)?(?:over\s+)?from\s+(.+?)\s+(?:to|into|in to|over to)\s+(.+?)(?:\s+(?:please|pls|plz|for me))?[?!.]*$/;

/**
 * Gemini replies (19 Nov 2026): a request to move money between the person's OWN accounts ("move 20 from chase to plaid"). Stash cannot
 * do it (send money is only to another person, approved in their bank), so one fixed line, before any model or the pay-someone line
 * (which read "plaid" as a person). Both sides must name one of their banks or accounts (accountNames, as commands.ts gives them) or a
 * kind of account, and neither a goal: "move 20 from italy to holiday" is not this. Reads only; null for anything else.
 */
export function ownAccountsMove(raw: string, accountNames: readonly string[], goalNames: readonly string[]): string | null {
  return ownMoveSides(raw, accountNames, goalNames) ? CANT_MOVE_OWN : null;
}

/**
 * The two sides of a move between their own accounts ("from current of oakbridge", "to frenway"), or null. Intent push (20 Nov 2026):
 * a side may name a kind of account beside the bank ("current of oakbridge", "my oakbridge current"), and a bank's own word may carry a
 * typo ("frenway" for Fernway).
 */
export function ownMoveSides(raw: string, accountNames: readonly string[], goalNames: readonly string[]): { from: string; to: string } | null {
  const m = OWN_MOVE.exec(normaliseText(raw).replace(/\s+/g, ' ').trim());
  if (!m) return null;
  const known = new Set(accountNames.map((n) => normaliseText(n).trim()).filter(Boolean));
  const goals = new Set(goalNames.map((n) => normaliseText(n).trim()).filter(Boolean));
  const side = (s: string): boolean => {
    const w = s.replace(/^(?:my|the|our)\s+/, '').replace(/\s+account$/, '').trim();
    if (!w || goals.has(w) || goals.has(s.trim())) return false;
    // (A bank said by its own word, "plaid" for Royal Bank of Plaid: one word of a known name, never a word every bank shares.)
    if (OWN_KIND.test(w) || known.has(w) || known.has(`${w} account`)) return true;
    // (A bank said by its own word, "plaid" for Royal Bank of Plaid: one word of a known name, never a word every bank shares. Intent
    // push: every word of the side is a kind of account or a bank's own word, "current of oakbridge", and a typo counts, "frenway".)
    const own = [...known].flatMap((n) => n.split(' ')).filter((x) => /^[a-z]{3,}$/.test(x) && !SHARED_NAME_WORD.test(x));
    const said = w.split(' ').filter((x) => x && !/^(?:my|the|our|of|from|at|in|on|account|acc)$/.test(x));
    if (said.length === 0 || said.length > 4) return false;
    const kind = (x: string) => /^(?:savings?|saver|current|checking|credit|card|isa|easy|access|pot)$/.test(x);
    const bankWord = (x: string) => /^[a-z]{3,}$/.test(x) && !SHARED_NAME_WORD.test(x) && own.some((o) => nearWord(x, o));
    return said.some(bankWord) && said.every((x) => kind(x) || bankWord(x));
  };
  return side(m[1]) && side(m[2]) ? { from: m[1], to: m[2] } : null;
}

/** A request that is not about money (a poem, a joke, a website, the weather): MONEY_ONLY, or null. */
export function offMoney(raw: string): string | null {
  return OFF_MONEY.test(normaliseText(raw)) ? MONEY_ONLY : null;
}

/**
 * Hardening round 3 (rig R2 T1 SPEND-8/9, T4 LEAVE-T5, T5 EDGE-18/26): a text with an amount, a money word or a feature word is about
 * money, whatever a model made of it: it never gets the "I only help with money" line.
 */
const MONEYISH = /\d|[£$€₦]|\b(?:account|accounts|balance|balances|card|cards|saver|isa|pot|pots|money|cash|spent|spend|spending|paid|pay|pays|paying|bought|buy|cost|costs|owe|owes|owed|lent|split|budget|budgets|goal|goals|save|saving|savings|remind|reminder|reminders|daily|bank|banks|bill|bills|rent|salary|wages|income|week|weekly|left|afford|lunch|dinner|coffee|food|groceries|subscription|subscriptions|quid|pounds?|fiver|tenner|grand)\b/i;
export function moneyish(raw: string): boolean {
  return MONEYISH.test(normaliseText(raw));
}

/**
 * Terra round 4 (H1): words that make a text part of the money conversation though it names no money: a reference back to what was just
 * said ("that was for work tbh", "nah delete the brother one", "what about if it was 80"), or something Stash does to a spend, a goal or
 * a record ("scrap", "log", "change", "leave it out"), or money between people ("my parents sent me"). Such a text whose model reply was
 * refused gets the neutral "say it another way" line, never the money-only line.
 */
const ABOUT_THE_CHAT = /\b(?:that|it|this)\s+(?:was|is|were|one|ones)\b|\b(?:that'?s|it'?s|its|thats)\b|\b(?:the|that|this|my)\s+[a-z]+\s+one\b|\b(?:earlier|instead|actually|work|job|expenses?|claim|delete|remove|scrap|undo|cancel|log|logged|add|added|change|changed|fix|edit|correct|wrong|mistake|typo|leave|skip|forget|bother|send|sent|sends|gave|give|given|transfer\w*|earn\w*|made|make|paid|back|refund\w*|parents?|mum|mom|dad|brother|sister|flatmate|mate|partner|loan|card|due|debit|credit|bought|got)\b/;
export function moneyTalk(raw: string): boolean {
  const t = normaliseText(raw);
  return MONEYISH.test(t) || ABOUT_THE_CHAT.test(t);
}

/** Rows of the keyboard. */
const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
/** Sounds people type that have no vowel but are words: "hmm", "mmm", "shh", "brr", "grr", "pfft", "psst", "tsk", "zzz", "xxx". */
const VOWELLESS_WORD = /^(?:h+m+|m+|s+h+|b+r+|g+r+|p+f+t+|p+s+t+|t+s+k+(?:t+s+k+)?|z+|x+|n+t+h|c+w+m|w+t+f|o+m+g|l+m+a+o|b+r+b|t+t+y+l|f+f+s|s+m+h|i+d+k)$/;

/**
 * Fix round 1 (review finding 7), tightened in fix round 2 (N7): one word that is keyboard mashing, and nothing else: the WHOLE word is
 * a run along one keyboard row (either way: "asdfgh", "qwertyuiop", "lkjh"), one letter typed four times or more ("jjjjj"), or six
 * letters or more with no vowel that is no known vowel-less shape ("xkcdqz", never "hmmmmm"). A vowel-less word of five letters or fewer
 * is never mashing (thnx, thnks, nvmd, kthx, hmrc, cwtch, crwth, ttfn, mmhmm, hmph), and consonant clusters in a real word never count
 * (strengths, twelfths, knightsbridge, Pszczyna). Anything not caught here goes on to the model when there is one.
 */
/** Fix round 4 (item 11): the letter pairs and starts that make a word without a, e, i, o, u or y look Welsh (w is the vowel there). */
const WELSH_LOOK = /ll|dd|ch|ff|rh|^(?:cw|gw|tw|dw|pw|bw|ffw|chw)/;
function mashedWord(w: string): boolean {
  if (!/^[a-z]{4,}$/.test(w)) return false;
  if (VOWELLESS_WORD.test(w)) return false;
  const back = [...w].reverse().join('');
  if (KEY_ROWS.some((row) => row.includes(w) || row.includes(back))) return true;
  if (/^(.)\1{3,}$/.test(w)) return true;
  // (Fix round 3, item 11: w counts as a vowel too, as in Welsh: "Llwchwr", "cwmbran" are words.) Fix round 4 (item 11): only in a
  // Welsh-looking word (ll, dd, ch, ff, rh, or a start like cw/gw/tw/dw/pw): "sdfwkjhg", "wkjhgfd", "qwkjhgfw" are mashing again.
  if (w.length < 6 || /[aeiouy]/.test(w)) return false;
  return !(/w/.test(w) && WELSH_LOOK.test(w));
}

/**
 * Polish run (rig A row 38): "asdfgh", "jjjjj", "xkcdq": no word at all. One or two words, each mashed (mashedWord). The router asks it
 * only of a text the rules read nothing in (fix round 1: "not in what the rules can read"). SAFE DIRECTION: a text taken for gibberish
 * only gets "I didn't get that" with two things to try.
 */
export function gibberish(raw: string): boolean {
  const words = normaliseText(raw).replace(/[.!?]+$/, '').split(' ').filter(Boolean);
  if (words.length === 0 || words.length > 2) return false;
  return words.every(mashedWord);
}

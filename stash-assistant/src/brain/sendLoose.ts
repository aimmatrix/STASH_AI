// Send it however you say it (owner, 2 Dec 2026): "Hey can you send this guy £20 Juniad dikko 12-21-11 12345678" got "Who do you want
// to send £20 to?": the name and the bank details typed in that very message were thrown away, and the "yes" that followed became a
// payee called "Yes". A run of 86 everyday sends through the real router showed about 30 read wrongly, because every reader before this
// one matches the SHAPE of a sentence ("send <amount> to <name>") and people do not type that shape.
//
// This reader does not match a shape. It takes the message apart into the pieces a send is made of, wherever they sit:
//   - the bank details (a sort code, an 8-digit account number), with their labels ("sort code", "acc", "name:");
//   - one amount ("£20", "20 quid", "twenty pounds", "a tenner");
//   - a word for sending ("send", "pay", "transfer", "give", "wire");
//   - words that point at a person without naming them ("this guy", "my mate", "him", "this account", "the guy I paid last time");
//   - words that carry nothing ("hey", "can you", "please", "his name is", "his details are", "thanks");
//   - a reason ("for rent", "reference rent") and the bank to pay from ("from Monzo");
//   - and what is left over, which must be ONE run of name words: the person.
//
// FAIL-SAFE (a user's sentence): every word of the message must be one of the pieces above. One word this reader does not know, a second
// amount, a second run of names, a negation, a question about what would happen, or someone else's words: null, and the text is read
// exactly as before. Nothing is set up here: what it reads still goes through brain/sendMoneyTurn.ts, with its limits, the read-back of
// the name and account, a YES, and the approval in the person's own bank. Rules only: a text holding bank details never reaches a model.
// Pure: reads `state` and what it is handed, changes nothing.
import type { Pence, UserState } from '../types';
import { amountWords } from './actionWords';
import { looksLikeAShop, readSendSentence } from './sendMoneyTurn';
import { fromBankOf } from './sendRead';
import type { PayeeBook } from './moneyTalk';

export interface LooseSend {
  /** A word for sending was typed. */
  verb: boolean;
  amountMinor?: Pence;
  /** The person, as the strict reader writes a name ("junaid dikko" -> "Junaid Dikko"). */
  name?: string;
  /** The name on the account: a full name (two words or more) typed beside the details. */
  holderName?: string;
  sortCode?: string;
  accountNumber?: string;
  /** A long run of digits that is not a sort code or an account number ("1234567"): a detail typed wrong, so the missing one is asked for. */
  stray?: boolean;
  reason?: string;
  fromBank?: string;
  /** No one named, only pointed at: "him" / "this guy" / "my mate" ('them'), or "the guy I paid last time" ('last'). */
  ref?: 'them' | 'last';
}

/** Words that are not a person after "pay" or "send" ("pay attention", "send love", "send jay a message"). Shared with brain/moneyTalk.ts. */
export const NOT_PEOPLE = /\b(?:day|payday|week|month|year|time|way|per|as|go|cut|rise|gap|slip|check|cheque|packet|phone|grade|scale|rate|wall|window|fee|market|news|notice|blood|in|me|sure|idk|dunno|nobody|no one|noone|nothing|wait|hmm|ok|okay|yes|yeah|no|nah|nope|thanks|cancel|stop|what|why|maybe|attention|respects?|homage|tribute|heed|dues|compliments|help|love|regards|nudes|pics?|photos?|pictures?|messages?|texts?|emails?|links?|invoices?|receipts?|reminders?|notes?|letters?|parcels?|gifts?|presents?|flowers|invites?|requests?|details|fees|deposit|upfront|online|later|monthly|weekly|less|more|extra|double|nothing|something|anything|up|out|off|cash|direct|contactless|tips?|wages|staff|interest|vat)\b/;

/** Never a send: a negation, a what-if, a question about the past, someone else's words. */
const NOT_A_SEND = /\b(?:don'?t|do not|dont|never|not|no longer|what if|if|should|shall|would it|did|didn'?t|didnt|have i|has|had|i paid|i sent|sent|paid|transferred|why|how|who|whom|which|whether|unless|without|said|says|told|tells|reckons|thinks)\b/;

/** Said around a send; carries nothing. Whole phrases, longest first when read. */
const FILLER = [
  'hey', 'hi', 'hiya', 'hello', 'yo', 'oi', 'ok', 'okay', 'k', 'right', 'alright', 'so', 'also', 'then', 'now', 'just', 'stash', 'please', 'pls',
  'plz', 'kindly', 'quickly', 'quick', 'real quick', 'thanks', 'thank you', 'thank u', 'thx', 'ta', 'cheers', 'mate', 'bro', 'bruv', 'fam',
  'lol', 'x', 'xx', 'xxx', 'asap', 'rn', 'right now', 'for me', 'if you can', 'if u can', 'when you can', 'when u can', 'can you', 'can u',
  'could you', 'could u', 'would you', 'would u', 'will you', 'will u', 'can i', 'could i', 'may i', 'i want to', 'i wanna', 'i need to',
  'need to', 'want to', 'wanna', 'have to', 'got to', 'tryna', 'trying to', "i'm trying to", 'im trying to',
  'i have to', "i've got to", 'ive got to', 'i gotta', 'gotta', "i'd like to", 'id like to', 'i would like to', 'i want you to',
  'i need you to', "i'd like you to", 'id like you to', 'help me', 'let me', 'lemme', 'lets', "let's", 'go ahead and', "i'm going to",
  'im going to', "i'm gonna", 'im gonna', 'gonna', 'test', 'testing', 'as a test', 'a test', 'um', 'erm', 'oh', 'ah', 'yeah', 'yes', 'yep',
  'sure', 'and', 'quick one', 'real quick', 'today please', 'ty', 'tysm', 'innit', 'man',
];

/** A word for sending. "sort" only with "out" after it ("sort jay out with 20"); it is otherwise the label of a sort code. */
const VERB = [
  'send', 'pay', 'transfer', 'give', 'wire', 'bung', 'zap', 'ping', 'bank transfer', 'e-transfer', 'etransfer', 'sending', 'paying',
  'transferring', "i'm sending", 'im sending', "i'm paying", 'im paying', "i'm transferring", 'im transferring', 'make a payment of',
  'make a transfer of', 'make a bank transfer of', 'make a payment', 'make a transfer', 'make a bank transfer', 'do a payment of',
  'do a transfer of', 'do a payment', 'do a transfer', 'do a bank transfer', 'send a payment of', 'send a payment', 'send a transfer of',
  'send a transfer', 'send over', 'send across', 'pay over', 'transfer over', 'transfer across', 'pay back', 'send back',
  'sned', 'sedn', 'snd', 'semd', 'sennd', 'sendd', 'seend', 'trasnfer', 'tranfer', 'transfr', 'tansfer', 'trnasfer', 'transfre', 'transffer', 'pya',
];

/** Joins the pieces; carries nothing by itself. */
const GLUE = [
  'to', 'into', 'over', 'across', 'of', 'the', 'a', 'an', 'his', 'her', 'their', 'its', "it's", 'it', 'that', 'this', 'back', 'money', 'cash',
  'some', 'amount', 'sum', 'payment', 'is', 'are', 'at', 'on', 'with', 'called', 'named', 'name', 'names', 'full name', 'details',
  'detail', 'info', 'here', 'heres', "here's", 'here are', 'here is', 'below', 'these', 'those', 'asked me for', 'asked for', 'is asking for',
  'just asked me for', 'just asked for', 'needs', 'wants', 'need', 'want', 'i owe', 'owe', 'out with', 'out', 'account', 'accounts', 'acc',
  'acct', 'ac', 'a/c', 'number', 'num', 'nr', 'sort code', 'sortcode', 'sort', 'sc', 'code', 'holder', 'payee', 'beneficiary', 'bank',
  'bank details', 'uk', 'gbp account', "he's", 'hes', "she's", 'shes', "they're", 'theyre', 'he', 'she', 'they', 'he is', 'she is',
  'asking for', 'asking me for', 'after', 'waiting for', 'waiting on', 'owed',
];

/** Points at a person without naming them. */
const REF_THEM = [
  'him', 'her', 'them', 'someone', 'somebody', 'a friend', 'a mate', 'a new person', 'someone new', 'a new payee', 'new person', 'new payee',
  'this guy', 'that guy', 'the guy', 'this person', 'that person', 'the person', 'this man', 'that man', 'this woman', 'that woman',
  'this lady', 'that lady', 'this bloke', 'that bloke', 'this dude', 'that dude', 'this lad', 'that lad', 'this girl', 'that girl',
  'this boy', 'this geezer', 'this one', 'this account', 'that account', 'these details', 'those details', 'this number',
];
const REF_LAST = [
  'the guy i paid last time', 'the guy i paid last', 'the person i paid last time', 'the person i paid last', 'the last person i paid',
  'the last guy i paid', 'the last person', 'who i paid last time', 'whoever i paid last', 'the same person', 'the same guy',
  'the same person as last time', 'the same guy as last time', 'same person as last time', 'same guy as last time', 'same person',
  'the guy from last time', 'the person from last time', 'the guy i sent money to last time', 'the person i sent money to last time',
];
/** "my mate jay": dropped beside a name; with no name, a family word is the person as before ("my mum" is Mum), any other points at them. */
const RELATION = /^my (?:mate|friend|pal|buddy|boy|man|guy|bro|bruv|bredrin|g|landlord|landlady|boss|manager|colleague|cleaner|barber|plumber|builder|mechanic|neighbour|neighbor|flatmate|housemate|roommate|girl|girlfriend|gf|boyfriend|bf|wife|husband|partner|fiance|fiancee|mum|mam|mom|mummy|mother|dad|daddy|father|brother|sister|sis|son|daughter|cousin|uncle|aunt|auntie|aunty|nan|nana|gran|granny|grandma|grandad|grandpa|friend's|mate's)$/;
/** A role is who they are until a name is given: "pay my landlord 500" is a payee called Landlord (a "mate" or a "friend" is anyone). */
const ROLE = /^(?:landlord|landlady|boss|manager|cleaner|barber|plumber|builder|mechanic|neighbour|neighbor|flatmate|housemate|roommate|girlfriend|boyfriend|wife|husband|partner|fiance|fiancee)$/;
const UNITS = new Set(['quid', 'squid', 'pounds', 'pound', 'gbp', 'sterling', 'pounds sterling']);
const SPELLED = /^(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)$/;

/** "20 pounds and 50p", "£20 and 50p", "20 quid 50p" as one figure ("£20.50"): it was read as £21. Anything else is left as typed. */
export function poundsAndPence(text: string): string {
  return String(text ?? '').replace(/(?<![\d.,])£?(\d{1,5}) ?(?:pounds?|quid|£)? ?(?:and |, ?)?(\d{1,2}) ?(?:p|pence)\b(?! ?\d)/gi, (m: string, pounds: string, pence: string) => (/£|pounds?|quid/i.test(m) ? `£${pounds}.${pence.padStart(2, '0')}` : m));
}

export const phraseSet = (list: string[]): { set: Set<string>; max: number } => ({ set: new Set(list), max: Math.max(...list.map((p) => p.split(' ').length)) });
const P_FILLER = phraseSet(FILLER);
const P_VERB = phraseSet(VERB);
const P_GLUE = phraseSet(GLUE);
const P_THEM = phraseSet(REF_THEM);
const P_LAST = phraseSet(REF_LAST);

const P_FIX = phraseSet(['no wait', 'no', 'wait', 'actually', 'sorry', 'i mean', 'i meant', 'make it', 'make that', 'nah', 'scratch that', 'no sorry', 'wait no', 'no actually', 'actually make it', 'no make it']);
/** Nothing but a comma between the amount (one or two tokens: "20", "20 quid") and token i. */
function justAfterAmount(toks: string[], i: number, amountAt: number): boolean {
  const between = toks.slice(amountAt + 1, i).filter((t) => t !== ',' && !UNITS.has(t));
  return between.length === 0;
}

const BREAK = ',';
const DETAIL = '§';
const NAME_WORD = /^\p{L}[\p{L}'-]*$/u;
const titled = (w: string): string => (w === w.toLowerCase() ? w.charAt(0).toUpperCase() + w.slice(1) : w);

/** The sort code and account number typed in a text, each only when there is exactly one; the text with each put aside as a mark. */
export function splitDetails(text: string): { rest: string; sortCode?: string; accountNumber?: string; stray: boolean } | null {
  let s = text;
  const accounts = s.match(/(?<![\d£$€.,-])\d{8}(?![\d-]|[.,]\d)/g) ?? [];
  if (accounts.length > 1) return null;
  if (accounts.length === 1) s = s.replace(/(?<![\d£$€.,-])\d{8}(?![\d-]|[.,]\d)/, ` ${DETAIL} `);
  const sorts: string[] = [];
  // "12-21-11", "12.21.11", "122111".
  s = s.replace(/(?<![\d£$€.,-])(\d{2})[-.](\d{2})[-.](\d{2})(?![\d-])|(?<![\d£$€.,-])(\d{6})(?![\d-]|[.,]\d)/g, (_m, a: string, b: string, c: string, six: string) => {
    sorts.push(six ?? `${a}${b}${c}`);
    return ` ${DETAIL} `;
  });
  // "12 21 11": three pairs in a row. Four in a row hold the amount too ("send jay 20 12 21 11 12345678"): the three beside the account
  // number are the sort code.
  s = s.replace(/(?<![\d£$€.,-]|\d )(\d{2}(?: \d{2}){2,3})(?! ?\d)(?![.,]\d)/g, (m: string, run: string, at: number) => {
    const pairs = run.split(' ');
    if (pairs.length === 3) { sorts.push(pairs.join('')); return ` ${DETAIL} `; }
    const after = new RegExp(`^\\s*${DETAIL}`).test(s.slice(at + m.length));
    const before = new RegExp(`${DETAIL}\\s*$`).test(s.slice(0, at));
    if (after === before) { sorts.push('?', '?'); return m; } // unclear which three: FAIL-SAFE below
    if (after) { sorts.push(pairs.slice(1).join('')); return `${pairs[0]} ${DETAIL} `; }
    sorts.push(pairs.slice(0, 3).join(''));
    return ` ${DETAIL} ${pairs[3]}`;
  });
  if (sorts.length > 1) return null;
  // Any other long run of digits is a detail typed wrong (a 7-digit account number): put aside, so the missing piece is asked for.
  let stray = false;
  s = s.replace(/(?<![\d£$€.,])\d{5,}(?![.,]\d)|(?<![\d£$€.,])\d{2,4}(?:[-.]\d{1,4}){1,3}(?!\d)/g, (m: string) => {
    if (/^\d{1,4}\.\d{1,2}$/.test(m)) return m; // an amount with pence
    stray = true;
    return ` ${DETAIL} `;
  });
  return { rest: s, ...(sorts.length === 1 ? { sortCode: sorts[0] } : {}), ...(accounts.length === 1 ? { accountNumber: accounts[0] } : {}), stray };
}

/** One amount token (with the unit word after it, if any), in pence; `used`: how many tokens it took. */
export function amountAt(toks: string[], i: number, verbSeen: boolean): { minor: Pence; used: number } | null {
  const w = toks[i];
  const next = toks[i + 1] ?? '';
  const unit = UNITS.has(next) ? 1 : 0;
  let m: RegExpExecArray | null;
  if ((m = /^£?(\d{1,3}(?:\.\d)?)k$/.exec(w))) return { minor: Math.round(Number(m[1]) * 100_000), used: 1 };
  if ((m = /^(\d{1,2})p$/.exec(w))) return { minor: Number(m[1]), used: 1 };
  if ((m = /^£?(\d[\d,]*(?:\.\d{1,2})?)(quid|pounds?|gbp)?$/.exec(w))) {
    if (m[1].includes(',') && !/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(m[1])) return null;
    const minor = Math.round(Number(m[1].replace(/,/g, '')) * 100);
    return minor > 0 ? { minor, used: 1 + (m[2] ? 0 : unit) } : null;
  }
  if (w === 'fiver' || w === 'tenner' || w === 'score') return { minor: amountWords(w)!, used: 1 };
  if ((w === 'a' || w === 'one') && (next === 'pound' || next === 'quid')) return { minor: 100, used: 2 };
  if ((w === 'a' || w === 'the') && (next === 'fiver' || next === 'tenner' || next === 'score')) return { minor: amountWords(next)!, used: 2 };
  // "twenty pounds", "twenty five quid", "a hundred pounds"; a bare "twenty" only beside a word for sending.
  if (SPELLED.test(w) || (w === 'a' && next === 'hundred')) {
    let j = i;
    while (j < toks.length && (SPELLED.test(toks[j]) || (j === i && toks[j] === 'a') || (toks[j] === 'and' && SPELLED.test(toks[j + 1] ?? '')))) j += 1;
    const words = toks.slice(i, j).join(' ');
    const hasUnit = UNITS.has(toks[j] ?? '');
    if (!hasUnit && !verbSeen) return null;
    const minor = amountWords(`${words} pounds`);
    return minor ? { minor, used: j - i + (hasUnit ? 1 : 0) } : null;
  }
  return null;
}

/** The longest phrase of `p` that starts at token i, as a count of tokens (0: none). */
export function phraseAt(toks: string[], i: number, p: { set: Set<string>; max: number }): number {
  for (let n = Math.min(p.max, toks.length - i); n >= 1; n -= 1) {
    const words = toks.slice(i, i + n);
    if (words.includes(BREAK) || words.includes(DETAIL)) continue;
    if (p.set.has(words.join(' '))) return n;
  }
  return 0;
}

/**
 * The pieces of a send in a text, wherever they sit, or null when any word of it is not one (see the top). `book`: who is saved, so
 * "the guy I paid last time" can be named. The caller decides what the pieces add up to (readLooseSend below).
 */
export function loosePieces(raw: string, state: UserState): (LooseSend & { order: { verbFirst: boolean; nameBeforeAmount: boolean; toBeforeName: boolean }; family?: string }) | null {
  let s = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/\r/g, '').trim();
  if (!s || s.length > 320 || /[$€₦]|https?:|www\./i.test(s)) return null;
  // ("the guy I paid last time" names someone; its "paid" is not the past of this send.)
  const lower = REF_LAST.reduce((t, ph) => t.split(ph).join(' '), s.toLowerCase().replace(/\s+/g, ' '));
  if (NOT_A_SEND.test(lower)) return null;
  // A question is a send only as "can you …?", "could you …?", "will you …?".
  if (/\?/.test(s) && !/^\s*(?:(?:hey|hi|hello|yo|ok|okay|so|stash)[,\s]+)*(?:can|could|will|would) (?:you|u|i)\b/i.test(s)) return null;
  // A UK IBAN holds the sort code and the account number ("GB29 NWBK 6016 1331 9268 19").
  s = s.replace(/\bGB\d{2} ?[A-Z]{4} ?(\d{4}) ?(\d{2})(\d{2}) ?(\d{4}) ?(\d{2})\b/gi, (_m, a: string, b: string, c: string, d: string, e: string) => `${a}${b} ${c}${d}${e}`);
  s = poundsAndPence(s.replace(/\n+/g, ` ${BREAK} `).replace(/£\s+(?=\d)/g, '£'))
    // "£30 → Aisha Khan", "30 -> aisha": an arrow is "to". "jay's asking for his tenner": the 's is "is".
    .replace(/\s*(?:->|=>|→|➡️?|⇒)\s*/g, ' to ')
    .replace(/(\p{L})'s (?=(?:asking|after|waiting|owed|on)\b)/giu, '$1 ');
  const d = splitDetails(s.replace(/(\d),(?=\d{3}(?!\d))/g, '$1'));
  if (!d) return null;
  // Punctuation that only separates: a comma, a colon, brackets, a slash, a dash standing alone; the full stop that ends a sentence.
  const cleaned = d.rest
    .replace(/[,;:()[\]/|!?]|(?:^|\s)[-–—]+(?=\s|$)/g, ` ${BREAK} `)
    .replace(/(?<!\d)\.(?!\d)|\.(?=\s|$)/g, ` ${BREAK} `)
    .replace(/\s+/g, ' ').trim();
  if (!cleaned) return null;
  const typed = cleaned.split(' ');
  const toks = typed.map((w) => w.toLowerCase());
  const out: LooseSend = { verb: false, stray: d.stray, ...(d.sortCode ? { sortCode: d.sortCode } : {}), ...(d.accountNumber ? { accountNumber: d.accountNumber } : {}) };
  const runs: string[][] = [];
  let run: string[] | null = null;
  let amounts = 0;
  let fixing = false; // "no wait" was said right after the amount
  let family: string | undefined;
  let verbFirst = false;
  let firstReal = true; // nothing but filler read so far
  let amountAtTok = -1;
  let nameAtTok = -1;
  let toAtTok = -1;
  const endRun = (): void => { run = null; };
  for (let i = 0; i < toks.length;) {
    const w = toks[i];
    if (w === BREAK || w === DETAIL) { endRun(); i += 1; continue; }
    let n: number;
    if ((n = phraseAt(toks, i, P_LAST))) { out.ref = 'last'; endRun(); firstReal = false; i += n; continue; }
    // A word for sending ("sort" only as "sort … out").
    n = phraseAt(toks, i, P_VERB);
    if (!n && w === 'sort' && toks.slice(i + 1).includes('out')) n = 1;
    if (n) { if (firstReal) verbFirst = true; out.verb = true; endRun(); firstReal = false; i += n; continue; }
    const amount = amountAt(toks, i, out.verb);
    // "send jay 20 no wait 30", "20 actually 25", "20, sorry, 25": the figure said last is the one meant.
    if (amount) { if (!(fixing && amounts === 1)) amounts += 1; fixing = false; out.amountMinor = amount.minor; amountAtTok = i; endRun(); firstReal = false; i += amount.used; continue; }
    if (amounts === 1 && amountAtTok >= 0 && (n = phraseAt(toks, i, P_FIX)) && justAfterAmount(toks, i, amountAtTok)) { fixing = true; i += n; continue; }
    fixing = false;
    if (/\d/.test(w)) return null; // a figure that is not an amount
    // "from Monzo", "using my Barclays account": the bank to pay from.
    if (w === 'from' || w === 'using' || w === 'via' || (w === 'out' && toks[i + 1] === 'of')) {
      const start = i + (w === 'out' ? 2 : 1);
      let took = 0;
      for (let len = Math.min(5, toks.length - start); len >= 1 && !took; len -= 1) {
        const words = toks.slice(start, start + len);
        if (words.includes(BREAK) || words.includes(DETAIL)) continue;
        const bank = fromBankOf(words.join(' '), state);
        if (bank) { out.fromBank = bank; took = len; }
      }
      if (!took) return null;
      endRun(); i = start + took; continue;
    }
    // "for rent", "reference rent": the reason, up to the next piece. "for him", "for £20", "for me" carry nothing.
    if (w === 'for' || w === 'reference' || w === 'ref') {
      let j = i + 1;
      while (w !== 'for' && (toks[j] === 'is' || toks[j] === BREAK) && j < toks.length) j += 1;
      const them = phraseAt(toks, j, P_THEM);
      if (w === 'for' && toks[j] === 'me') { endRun(); i = j + 1; continue; }
      if (w === 'for' && (them || amountAt(toks, j, true) || RELATION.test(`${toks[j]} ${toks[j + 1] ?? ''}`))) { endRun(); i += 1; continue; }
      const words: string[] = [];
      // (A reference may hold a number, "ref invoice 12"; after "for" a figure is the amount, "for dinner 20".)
      while (j < toks.length && words.length < 5 && toks[j] !== BREAK && toks[j] !== DETAIL && toks[j] !== 'to' && !phraseAt(toks, j, P_VERB) && (w !== 'for' ? !/[£]/.test(toks[j]) : !amountAt(toks, j, true)) && /^[\p{L}\p{N}'&-]+$/u.test(toks[j])) { words.push(typed[j]); j += 1; }
      if (words.length === 0) return null;
      out.reason = words.join(' ');
      endRun(); firstReal = false; i = j; continue;
    }
    if (RELATION.test(`${w} ${toks[i + 1] ?? ''}`)) { family = toks[i + 1]; out.ref = out.ref ?? 'them'; endRun(); firstReal = false; i += 2; continue; }
    if ((n = phraseAt(toks, i, P_THEM))) { out.ref = out.ref ?? 'them'; endRun(); firstReal = false; i += n; continue; }
    if ((n = phraseAt(toks, i, P_FILLER))) { endRun(); i += n; continue; }
    // "account no 12345678": "no" is a label only after the word it shortens.
    if (w === 'no' && /^(?:account|acc|acct|ac|a\/c)$/.test(toks[i - 1] ?? '')) { i += 1; continue; }
    if ((n = phraseAt(toks, i, P_GLUE))) { if (toks[i] === 'to' || toks[i] === 'into') toAtTok = i; endRun(); firstReal = false; i += n; continue; }
    if (!NAME_WORD.test(w)) return null;
    if (!run) { run = []; runs.push(run); if (nameAtTok < 0) nameAtTok = i; }
    run.push(typed[i]);
    firstReal = false;
    i += 1;
  }
  if (amounts > 1 || runs.length > 2) return null;
  // Each word must read as a person's name to the strict reader (never "me", "rent", "savings", a bank), and never a thing.
  const isName = (words: string[]): boolean => words.length <= 4 && words.every((x) => !!readSendSentence(`send £1 to ${x}`) && !NOT_PEOPLE.test(x.toLowerCase()));
  const words = runs[0];
  if (words && runs.length === 1) {
    if (!isName(words)) return null;
    out.name = words.map(titled).join(' ');
    if (words.length >= 2) out.holderName = out.name;
  }
  if (runs.length === 2) {
    // Two names only beside bank details: what they call the person and the full name on the account ("send my guy Dre £15, he's on
    // 20-30-40 87654321 Andre Young"; "send aisha 30, her full name is Aisha Khan …"). One must be a full name; two full names must
    // share a word. Anything else is unclear.
    const [a, b] = runs;
    if (!(out.sortCode || out.accountNumber) || !isName(a) || !isName(b)) return null;
    const full = a.length >= 2 && b.length < 2 ? a : b.length >= 2 && a.length < 2 ? b : null;
    const shared = a.length >= 2 && b.length >= 2 && a.some((x) => b.some((y) => x.toLowerCase() === y.toLowerCase()));
    if (!full && !shared) return null;
    const holder = full ?? b;
    out.name = (holder === a ? b : a).map(titled).join(' ');
    out.holderName = holder.map(titled).join(' ');
  }
  return { ...out, ...(family ? { family } : {}), order: { verbFirst, nameBeforeAmount: nameAtTok >= 0 && amountAtTok >= 0 && nameAtTok < amountAtTok, toBeforeName: toAtTok >= 0 && nameAtTok > toAtTok } };
}

export type LooseRead =
  /** A whole send: an amount and a person (`pieces`: the details typed with it). */
  | { kind: 'send'; amountMinor: Pence; name: string; holderName?: string; sortCode?: string; accountNumber?: string; reason?: string; fromBank?: string }
  /** An amount and bank details, nobody named ("send £20 to 12-21-11 12345678"): the name on the account is asked for. */
  | { kind: 'nameless'; amountMinor: Pence; sortCode?: string; accountNumber?: string; reason?: string; fromBank?: string }
  /** An amount and someone pointed at, not named ("send this guy 20"): who is asked for. */
  | { kind: 'ask_who'; amountMinor: Pence }
  /** A person and their details, no amount ("pay Junaid Dikko 12-21-11 12345678"): how much is asked for, the details kept. */
  | { kind: 'ask_amount'; name: string; holderName?: string; sortCode?: string; accountNumber?: string };

/**
 * What the pieces add up to, or null. `asked`: the question Stash asked in its last message ("Who do you want to send £20 to?" is
 * { amountMinor }), so "Junaid Dikko 12-21-11 12345678" answers it with no word for sending.
 */
export function readLooseSend(raw: string, state: UserState, book?: PayeeBook, asked?: { name: string; amountMinor?: Pence }): LooseRead | null {
  const p = loosePieces(raw, state);
  if (!p) return null;
  const hasNumbers = !!(p.sortCode || p.accountNumber);
  const details = hasNumbers || !!p.stray;
  const both = !!(p.sortCode && p.accountNumber);
  const answering = !!asked && !asked.name && !!asked.amountMinor && !p.amountMinor;
  /** "Who do you want to send money to, and how much?" was asked: a name with their details answers it with no word for sending. */
  const answeringBoth = !!asked && !asked.name && !asked.amountMinor;
  const amountMinor = p.amountMinor ?? (answering ? asked!.amountMinor : undefined);
  const numbers = { ...(p.sortCode ? { sortCode: p.sortCode } : {}), ...(p.accountNumber ? { accountNumber: p.accountNumber } : {}) };
  const extra = { ...(p.reason ? { reason: p.reason } : {}), ...(p.fromBank ? { fromBank: p.fromBank } : {}) };
  // A family word with no name beside it is the person, as the strict reader has it ("send my mum 20" is Mum).
  const familyName = !p.name && p.family ? readSendSentence(`send £1 to my ${p.family}`)?.name ?? (ROLE.test(p.family) ? titled(p.family) : undefined) : undefined;
  const lastName = !p.name && p.ref === 'last' ? book?.last?.name : undefined;
  const name = p.name ?? (details ? undefined : familyName ?? lastName);
  const saved = !!name && !!book?.has(name);
  // Is it a send at all? A word for sending; or, with none, a name with both numbers and an amount ("£20 to Junaid Dikko 122111
  // 12345678"); or the answer to "Who do you want to send £20 to?".
  const intent = p.verb || (both && !!p.name && !!p.amountMinor) || ((answering || answeringBoth) && (!!p.name || both));
  if (!intent) return null;
  if (amountMinor && name) {
    if (!details) {
      // With no details beside it, the wording must put the person where a person goes: "send <name> <amount>" or "… <amount> to
      // <name>", the word for sending first; any order for someone they have saved. Never a shop, a bill or a thing.
      const placed = answering || answeringBoth || (p.order.verbFirst && (p.order.nameBeforeAmount || p.order.toBeforeName)) || !!p.family || p.ref === 'last';
      if (!(placed || saved)) return null;
      if (!saved && looksLikeAShop(state, name)) return null;
      if (!saved && name.split(' ').length > 2) return null;
    }
    return { kind: 'send', amountMinor, name, ...(details && p.holderName ? { holderName: p.holderName } : {}), ...numbers, ...extra };
  }
  if (amountMinor && !name) {
    if (hasNumbers) return { kind: 'nameless', amountMinor, ...numbers, ...extra };
    if (p.stray) return null;
    // "send this guy 20", "send 20 to my mate", "send 20 to the guy I paid last time" (nobody paid yet): who?
    if (p.verb && p.ref) return { kind: 'ask_who', amountMinor };
    return null;
  }
  // No amount: a person with their details and a word for sending ("pay Junaid Dikko 12-21-11 12345678").
  if (!amountMinor && p.name && both && (p.verb || answeringBoth)) return { kind: 'ask_amount', name: p.name, ...(p.holderName ? { holderName: p.holderName } : {}), ...numbers };
  return null;
}

const shownSort = (six: string): string => `${six.slice(0, 2)}-${six.slice(2, 4)}-${six.slice(4, 6)}`;

/** A send or a nameless send as one plain sentence this reader (and the tidy one) reads back the same: "send £20 to Junaid Dikko 12-21-11 12345678". */
export function looseSentence(l: Extract<LooseRead, { kind: 'send' | 'nameless' }>, amount: string): string {
  const numbers = `${l.sortCode ? ` ${shownSort(l.sortCode)}` : ''}${l.accountNumber ? ` ${l.accountNumber}` : ''}`;
  const reason = l.reason ? ` for ${l.reason}` : '';
  return l.kind === 'send' ? `send ${amount} to ${l.name}${reason}${numbers}` : `send ${amount} to${numbers}${reason}`;
}

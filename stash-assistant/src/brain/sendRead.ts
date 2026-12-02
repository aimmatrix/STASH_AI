// Fast transfer (owner, 20 Nov 2026): "Send Muhammad test £30 from Monzo" got 'To pay Muhammad, say "send £30 to Muhammad"', and a new
// payee took six texts. The owner's bar: a saved payee in 2-3 texts, a new one in 5 at most, whatever the wording.
//
// This is the ONE place a send is tidied before the strict reader (sendMoneyTurn.ts readSendSentence) reads it. It never decides who is a
// person or what is an amount: it only takes away what is not part of "send <amount> to <name>" and keeps it aside:
//   - lead words ("can you", "i want to", "ok", "hey stash") and a verb people use for it ("give", "wire", "bung" read as "send");
//   - filler ("test", "testing", "please", "now", "asap", "mate", "thanks"), "over" / "across", "'s account";
//   - "from Monzo", "from my Barclays account", "using my Oakbridge card": the bank they will pay FROM (shown back; they pick it when the
//     approval link opens). Only a bank, a bank of theirs, or "my current account": "send £20 to Jay from Sam" is not tidied;
//   - bank details typed in the same breath ("send £30 to Muhammad Usman 20-10-30 13426532"): the sort code, the account number and a
//     name typed after them are kept aside, so the sentence before them reads as the send.
// FAIL-SAFE (a user's sentence): the tidied sentence must still read whole by readSendSentence; anything else is null and the text is
// read exactly as before. Pure: reads `state`, changes nothing.
import type { UserState } from '../types';
import { bankNamedIn } from '../bank/payeeBank';
import { nameReply } from './payeeTurn';
import { ownAccountNamed } from './ownAccounts';
import { looksLikeAShop, readSendSentence, type SendSentence } from './sendMoneyTurn';
import { amountWords } from './actionWords';
import { poundsAndPence, readLooseSend, splitDetails } from './sendLoose';
import type { PayeeBook } from './moneyTalk';

export interface SendPieces { sortCode?: string; accountNumber?: string; holderName?: string }
export interface SendRead extends SendSentence {
  /** The bank they said they will pay from ("Monzo"), as they will see it in the bank list. */
  fromBank?: string;
  /** Bank details typed in the same message. */
  pieces?: SendPieces;
}

const LEAD = /^(?:(?:hey|hi|hello|yo|ok|okay|right|so|also|and|then|now|just|stash|please|pls|plz|kindly|quickly|go ahead and|can you|can u|could you|could u|would you|will you|can i|could i|may i|i want to|i wanna|i need to|i have to|i gotta|gotta|i'd like to|id like to|i would like to|i want you to|i need you to|i'd like you to|help me|i'm going to|im going to|i'm gonna|im gonna|gonna|let's|lets|lemme|let me)[,]?\s+)+/i;
/** Other ways of saying "send" at the start; "make a transfer to Jay for £1" reads as "send to Jay for £1" (reordered below). */
const VERB_SWAP = /^(?:give|wire|bung|zap|ping|e-?transfer|bank transfer|(?:i'm|im|i am) (?:sending|transferring)|(?:make|do|send) a (?:payment|transfer|bank transfer) of|(?:make|do|send) a (?:payment|transfer|bank transfer)(?=\s+to\s))\s*/i;
/** One amount as typed, after the words for one were turned into figures (amountsAsFigures). */
const AMT = String.raw`(?:[£$€]\s?\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?(?:\s?(?:quid|pounds?|gbp))?)`;
/** A person: one to three words, never a joining word ("Ammad usman for £1" is Ammad Usman). The strict reader checks it again. */
const PERSON = String.raw`((?!(?:to|for|into)\b)\p{L}[\p{L}'-]*(?: (?!(?:for|to|into|from|account|acc|bank)\b)\p{L}[\p{L}'-]*){0,2})`;
const SPELLED = String.raw`(?:(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:a |one )?hundred)`;

/** "a pound", "a quid", "a fiver", "a tenner", "twenty quid", "five pounds" as figures ("£1", "£5", "£10", "£20", "£5"). */
function amountsAsFigures(s: string): string {
  const pounds = (minor: number | null, whole: string): string => (minor && minor > 0 ? `£${minor % 100 === 0 ? minor / 100 : (minor / 100).toFixed(2)}` : whole);
  return s
    .replace(/\b(?:a|one) (?:pound|quid)\b/gi, '£1')
    .replace(/\b(?:a )?fiver\b/gi, '£5')
    .replace(/\b(?:a )?tenner\b/gi, '£10')
    .replace(new RegExp(String.raw`\b(${SPELLED}) (?:quid|pounds?)\b`, 'giu'), (whole, n: string) => pounds(amountWords(`${n.toLowerCase()} pounds`), whole));
}

/**
 * The same send in another order, as the strict reader reads it ("send <amount> to <name>"), or the text as it was:
 *   "transfer to Ammad Usman for £1", "send to jay £5"  ->  "send £1 to Ammad Usman", "send £5 to jay";
 *   "transfer £1 into ammad usman account"            ->  "send £1 to ammad usman";
 *   "pay ammad usman for £1"                          ->  "pay ammad usman £1".
 */
function reordered(s: string): string {
  let m = new RegExp(String.raw`^(?:send|transfer|pay) (?:money |cash )?(?:over |across )?(?:to|into) ${PERSON}(?:'s)?(?: (?:account|acc|bank account|bank))? (?:for )?(${AMT})$`, 'iu').exec(s);
  if (m) return `send ${m[2]} to ${m[1]}`;
  m = new RegExp(String.raw`^(?:send|transfer|pay) (${AMT}) (?:over |across )?(?:to|into) ${PERSON}(?:'s)? (?:account|acc|bank account|bank)$`, 'iu').exec(s);
  if (m) return `send ${m[1]} to ${m[2]}`;
  m = new RegExp(String.raw`^(send|transfer|pay) ${PERSON} for (${AMT})$`, 'iu').exec(s);
  if (m) return `${m[1]} ${m[2]} ${m[3]}`;
  return s;
}
const STARTS_SEND = /^(?:send|transfer|pay)\b/i;
/** Words that are never part of a send: said around it. "for test" is a reason and is kept. Never a word that is also a surname
 * ("Terra Tester", Terra live test 20 Nov): stripping it turned the name into "Terra" and cost a text. */
const FILLER = /(?<!\bfor)\s+(?:as a test|a test|test|testing|please|pls|plz|now|rn|asap|right now|quickly|real quick|thanks|thank you|thx|ta|cheers|mate|bro|bruv|fam|x+)(?=\s|$)/gi;

/** A UK sort code (6 digits, with dashes, dots or spaces between the pairs) and an 8-digit account number, each only when plain. */
export function detailPieces(raw: string): { sortCode?: string; accountNumber?: string } {
  const t = String(raw ?? '');
  const accounts = t.match(/(?<![\d-])\d{8}(?![\d-])/g) ?? [];
  const sorts = [...t.replace(/(?<![\d-])\d{8}(?![\d-])/g, ' ').matchAll(/(?<![\d-])(\d{2})[-. ]?(\d{2})[-. ]?(\d{2})(?![\d-])/g)].map((m) => `${m[1]}${m[2]}${m[3]}`);
  return { ...(sorts.length === 1 ? { sortCode: sorts[0] } : {}), ...(accounts.length === 1 ? { accountNumber: accounts[0] } : {}) };
}

const LABELS = /\b(?:sort ?codes?|sc|sorry|oops|wait|actually|its|it's|the|correct|wrong|right|one|account (?:number|no|num|name)s?|acc(?:ount)? ?(?:no|num|number)|a\/c|acc|acct|account|details|bank details|their|his|her|name(?: is)?|is|and|,|:)\b/gi;

/** A name typed after the details ("… 13426532 Muhammad usman"), any case: nameReply's rules, the labels out first. */
export function looseHolder(text: string): string | null {
  const rest = String(text ?? '').replace(/[\d]+(?:[-. ]\d+)*/g, ' ').replace(LABELS, ' ').replace(/[,:;()]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!rest) return null;
  const words = rest.split(' ').filter((w) => !bankNamedIn(w));
  if (words.length === 0) return null;
  // (A single word is not a full name: 'one_word' was kept as the name itself, "Send £40 to one_word".)
  const name = nameReply(words.join(' '));
  return name === 'one_word' ? null : name;
}

/** The bank in "from <words>", or null when the words are not a bank (a person, a goal, anything else). */
export function fromBankOf(words: string, state: UserState): string | null {
  const w = words.toLowerCase().replace(/^(?:my|the|our)\s+/, '').replace(/\s+(?:account|acc|acct|card|bank|current account|main account|debit card)$/, '').trim();
  if (!w) return null;
  if (/^(?:current|main|everyday|debit|bank)(?: account| card)?$/.test(w)) return 'your current account';
  const typed = bankNamedIn(w);
  if (typed && w.split(' ').length <= 3) return typed;
  return ownAccountNamed(state, w)?.bank ?? null;
}

/**
 * The send in any everyday wording, tidied, or null. The plain sentence is tried first, so every wording read before reads the same.
 */
export function readSendAny(raw: string, state: UserState, book?: PayeeBook): SendRead | null {
  const tidy = readSendTidy(raw, state);
  // With bank details in the text the piece-by-piece reading goes first: the tidy reader took "send junaid dikko 20 for rent 12-21-11
  // 12345678" as a payment "for rent 12-21-11 12345678" (the details became the reference) and lost a reason typed after them.
  const d = tidy && /\d{5}|\d{2}[-. ]\d{2}[-. ]\d{2}/.test(raw) ? splitDetails(String(raw)) : null;
  if (tidy && !(d && (d.sortCode || d.accountNumber))) return tidy;
  return looseAsRead(raw, state, book) ?? tidy;
}

/**
 * Send it however you say it (owner, 2 Dec 2026; brain/sendLoose.ts): a send the tidy reader below does not take ("hey can you send
 * this guy £20 Juniad dikko 12-21-11 12345678", "send my mate jay £20"), read piece by piece. Only a whole send: an amount and a person.
 */
function looseAsRead(raw: string, state: UserState, book?: PayeeBook): SendRead | null {
  const l = readLooseSend(raw, state, book);
  if (l?.kind !== 'send') return null;
  const has = l.sortCode || l.accountNumber;
  const pieces: SendPieces = { ...(l.sortCode ? { sortCode: l.sortCode } : {}), ...(l.accountNumber ? { accountNumber: l.accountNumber } : {}), ...(l.holderName ? { holderName: l.holderName } : {}) };
  return { amountMinor: l.amountMinor, currency: 'GBP', name: l.name, ...(l.reason ? { reason: l.reason } : {}), ...(l.fromBank ? { fromBank: l.fromBank } : {}), ...(has ? { pieces } : {}) };
}

/** The send as the tidy reader takes it (fast transfer, 20 Nov 2026): the wordings read before brain/sendLoose.ts, read the same. */
export function readSendTidy(raw: string, state: UserState): SendRead | null {
  const plain = readSendSentence(raw);
  if (plain) return plain;
  let s = poundsAndPence(String(raw ?? '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!]+$/, ''));
  if (!s || s.length > 200 || /\n/.test(s)) return null;
  // A negation or a what-if is never a send ("don't send Jay £20", "what if I paid Jay £20").
  if (/\b(?:don'?t|do not|dont|never|not|what if|if i|should i|would it|did i|have i|i paid|i sent|i transferred)\b/i.test(s)) return null;
  s = amountsAsFigures(s.replace(LEAD, '').replace(VERB_SWAP, 'send ').replace(/\s+/g, ' ').trim());
  // The name and the amount first, the verb last: "Ammad usman £1 transfer please" (owner, 20 Nov 2026: it was logged as spending).
  const last = new RegExp(String.raw`^${PERSON} (${AMT}) (?:bank )?(?:transfer|send)(?: (?:please|pls|plz|now|asap|thanks|thank you|cheers))*$`, 'iu').exec(s);
  if (last && !looksLikeAShop(state, last[1])) s = `send ${last[2]} to ${last[1]}`;
  if (!STARTS_SEND.test(s)) return null;
  // The details typed in the same message: the send is what comes before the first of them; a name after the last is the holder.
  const pieces: SendPieces = detailPieces(s);
  if (pieces.sortCode || pieces.accountNumber) {
    const first = s.search(/(?<![\d-])\d{2}[-. ]?\d{2}[-. ]?\d{2}(?![\d-])|(?<![\d-])\d{8}(?![\d-])/);
    if (first <= 0) return null;
    const after = s.slice(first);
    const holder = looseHolder(after.replace(/^.*\d/s, ''));
    if (typeof holder === 'string') pieces.holderName = holder;
    s = s.slice(0, first).replace(LABELS, ' ').replace(/\s+/g, ' ').trim();
  }
  // "from Monzo", "from my barclays account", "using my oakbridge card": kept aside when it is a bank.
  let fromBank: string | undefined;
  const from = /\s+(?:from|out of|using|with|via)\s+((?:my |the |our )?[\p{L}'&-]+(?: [\p{L}'&-]+){0,3})(?=\s+to\s|\s+for\s|$)/iu.exec(s);
  if (from) {
    const bank = fromBankOf(from[1], state);
    if (!bank) return null;
    fromBank = bank;
    s = (s.slice(0, from.index) + s.slice(from.index + from[0].length)).replace(/\s+/g, ' ').trim();
  }
  s = ` ${s} `.replace(FILLER, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^(send|transfer|pay)\s+(?:over|across)\s+/i, '$1 ')
    .replace(/\s+(?:over|across)\s+to\s+/i, ' to ')
    .replace(/(\p{L})'s (?:account|acc|bank(?: account)?)\b/giu, '$1')
    .replace(/\s+for me(?=\s|$)/gi, '')
    .replace(/\s+/g, ' ').trim();
  const read = readSendSentence(reordered(s));
  if (!read) return null;
  const has = pieces.sortCode || pieces.accountNumber;
  return { ...read, ...(fromBank ? { fromBank } : {}), ...(has ? { pieces } : {}) };
}

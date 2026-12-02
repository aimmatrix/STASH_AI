// Money talk (owner, 1 Dec 2026): "work on the whole conversation of asking how much I have and sending money to this person: make it
// smoother, better and smarter". A run of 150 everyday conversations through the real router showed where it broke:
//   - "pay jay" got 'To pay Jay, say "send £12 to Jay"', and the "20" that followed got a menu about logging a spend;
//   - "send money", "I want to send money", "make a payment" got "I'm not sure what you mean";
//   - "send him 10", "send jay the same again", "send jay another fiver" (a payee called "Jay Another") were not read;
//   - "send jay 2k" and "send £20 to jay and £30 to mum" were LOGGED AS SPENDING;
//   - "jay 20" for someone they pay every week asked "Log £20 on jay?";
//   - "do I have enough to send Jay £20" answered about the week's budget, and "have I got enough for a £60 jacket" logged a £60 spend.
//
// This file is the ONE reader for a send that is not yet a whole "send <amount> to <name>": it says what is missing, or rewrites the text
// into that one sentence. It never sets anything up: every send it reads still goes through brain/sendMoneyTurn.ts, with its limits, its
// read-back, its YES and the approval in the person's own bank.
// FAIL-SAFE (a user's sentence): whole text only; a name must read as a person to the strict reader (readSendSentence) and never as a
// shop; with no verb ("jay 20") only someone they have saved. Anything else is null and the text is read exactly as before.
// Pure: reads `state` and what it is handed, changes nothing. Rules only, no model.
import type { Pence, UserState } from '../types';
import { parseBareAmount } from './rules';
import { amountWords } from './actionWords';
import { looksLikeAShop, readSendSentence } from './sendMoneyTurn';
import { readSendAny } from './sendRead';
import { NOT_PEOPLE, poundsAndPence } from './sendLoose';
import { formatExact } from '../money';

/** What the person has saved and sent, as brain/sendMoneyTurn.ts payeeBook gives it (names only, never a detail). */
export interface PayeeBook {
  /** A name as typed means someone saved (by saved name, the name on the account, or a first name). */
  has(name: string): boolean;
  /** The saved name a typed name means, when it means exactly one person. */
  nameOf(name: string): string | undefined;
  /** The amount last sent to this person through Stash. */
  lastTo(name: string): Pence | undefined;
  /** The person "him", "her" or "them" means: the last one paid, or the only one saved. */
  last?: { name: string; amountMinor?: Pence };
}

export type SendOpener =
  /** Read as this one sentence (brain/sendMoneyTurn.ts reads it). `then`: a second send typed in the same text, said back as a next step. */
  | { kind: 'send'; sentence: string; then?: string }
  /** "pay jay": who is known, the amount is asked for. `exact`: they gave a share or "everything", and Stash needs a figure. */
  | { kind: 'ask_amount'; name: string; last?: Pence; exact?: true }
  /** "send 20": the amount is known, who is asked for. */
  | { kind: 'ask_who'; amountMinor: Pence }
  /** "send money": both asked for in one question. */
  | { kind: 'ask_both' };

const LEAD = /^(?:(?:hey|hi|hello|yo|ok|okay|right|so|also|and|then|now|just|stash|please|pls|plz|kindly|quickly|go ahead and|can you|can u|could you|could u|would you|will you|can i|could i|may i|i want to|i wanna|i need to|need to|want to|wanna|have to|i have to|i gotta|gotta|i'd like to|id like to|i would like to|i want you to|i need you to|help me|i'm going to|im going to|i'm gonna|im gonna|gonna|let's|lets|lemme|let me)[,]?\s+)+/;
const TAIL = /(?:\s+(?:please|pls|plz|now|rn|asap|right now|quickly|real quick|thanks|thank you|thx|ta|cheers|mate|bro|bruv|fam|for me))+$/;
/** Slips of the thumb in the verb, whole words that are no other word. */
const VERB_TYPOS: [RegExp, string][] = [
  [/^(?:sned|sedn|snd|semd|sennd|sendd|seend|sen)\b/, 'send'], [/^(?:trasnfer|tranfer|transfr|tansfer|trnasfer|transfre|transffer)\b/, 'transfer'], [/^(?:pya|paay)\b/, 'pay'],
];
/** Other words people use for "send" beside the ones brain/sendRead.ts takes. Read only for someone already saved… */
const ODD_VERB = /^(?:shoot|drop|chuck|fling|sling|lob|slide|throw|fire|forward|flick|whack|bang|put|sort|spot|float)\b/;
/** …except these, plain enough to read for anyone who reads as a person ("shoot jay 20 quid" was logged as spending "on shoot jay"). */
const ODD_VERB_ANYONE = /^(?:shoot|drop|chuck|fling|sling|lob|slide|fire)\b/;
/** Words after "pay" or "send" that are not a person (brain/sendLoose.ts keeps the list). */
export { NOT_PEOPLE } from './sendLoose';
const VERB = String.raw`(?:send|pay|transfer|give)`;
const AMT = String.raw`(?:£\s?\d[\d,]*(?:\.\d{1,2})?|\d[\d,]*(?:\.\d{1,2})?(?:\s?(?:quid|pounds?|gbp))?|(?:a |the )?(?:fiver|tenner|score)|(?:a|one) (?:pound|quid))`;
const WORD = String.raw`\p{L}[\p{L}'-]*`;
const NAME = String.raw`((?:my )?${WORD}(?: (?!(?:to|for|and|another|more|back|again|the|a|an|some|half|all|everything)\b)${WORD})?)`;
const PRONOUN = String.raw`(?:him|her|them)`;

/** Lower case, no end punctuation, the lead and tail words off, "2k" and "20p" as pounds, a verb's typo put right. */
export function tidySend(raw: string): string {
  let t = String(raw ?? '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '').trim();
  t = t.replace(LEAD, '').replace(TAIL, '').trim();
  for (const [re, to] of VERB_TYPOS) t = t.replace(re, to);
  // "send £20 of that to Jay", "send 20 of it to jay": said right after a balance.
  t = poundsAndPence(t).replace(/ of (?:that|it|this)(?= to\b)/, '');
  // "2k", "1.5k": thousands. "20p", "50p": pence. Each only as a whole token beside nothing that already says pounds.
  t = t.replace(/(?<![\d.£])(£?)(\d{1,3}(?:\.\d)?)k\b/g, (_m, sign: string, n: string) => `${sign || '£'}${Math.round(Number(n) * 1000)}`);
  t = t.replace(/(?<![\d.£])(\d{1,2})p\b/g, (_m, n: string) => `£0.${n.padStart(2, '0')}`);
  return t.replace(/\s+/g, ' ').trim();
}

/** The pence of one amount as typed ("£20", "20 quid", "a tenner", "20"), or null. */
export function amountOf(token: string): Pence | null {
  const t = token.trim().toLowerCase();
  if (/^(?:a|one) (?:pound|quid)$/.test(t)) return 100;
  const said = amountWords(t.replace(/^(?:a|the) /, ''));
  if (said) return said;
  const bare = parseBareAmount(t.replace(/\s?(?:quid|pounds?|gbp)$/, ''));
  return bare && bare > 0 ? bare : null;
}

/** A typed name that reads as a person to the strict reader, as that reader writes it ("my mum" -> "Mum"); never a shop. */
function person(state: UserState, typed: string): string | null {
  const name = readSendSentence(`send £1 to ${typed.trim()}`)?.name ?? null;
  return name && !looksLikeAShop(state, name) ? name : null;
}

const pounds = (minor: Pence): string => formatExact(minor);

/**
 * A send that is not yet whole, or said in a way the strict reader does not take. `asked`: the question Stash asked in its last message
 * ("Who do you want to send money to, and how much?" is { name: '' } with no amount), so a bare "jay", "to jay" or "jay 20" answers it.
 */
export function readSendOpener(raw: string, state: UserState, book: PayeeBook, asked?: { name: string; amountMinor?: Pence }): SendOpener | null {
  let t = tidySend(raw);
  if (!t || t.length > 120 || /\n/.test(String(raw))) return null;
  const re = (src: string): RegExp => new RegExp(src, 'u');
  let m: RegExpExecArray | null;
  // "send jay what I sent him last time", "send jay the usual": the amount last sent to them (read back first, as ever).
  m = re(`^${VERB} ${NAME} (?:(?:what|the same as|same as|the same as what|whatever) i (?:sent|paid|gave)(?: ${PRONOUN})? (?:last time|before|last)|the usual|the usual amount|what i usually (?:send|pay)(?: ${PRONOUN})?)$`).exec(t);
  if (m) {
    const name = person(state, m[1]);
    if (!name) return null;
    const last = book.lastTo(name);
    return last ? { kind: 'send', sentence: `send ${pounds(last)} to ${book.nameOf(name) ?? name}` } : { kind: 'ask_amount', name: book.nameOf(name) ?? name };
  }
  if (/\b(?:don'?t|do not|dont|never|not|what if|if i|should i|would it|did i|have i|i paid|i sent|i transferred|how|why|when|who)\b/.test(t)) return null;

  // The answer to "Who do you want to send money to, and how much?": a name, an amount, or both in either order.
  if (asked && !asked.name && !asked.amountMinor) {
    // ("yeah to Junaid Dikko", "ok, jay 20": the yes before the answer carries nothing.)
    t = t.replace(/^(?:yes|yeah|yep|yup|ok|okay|sure|erm|um|oh)[, ]+(?=\S)/, '');
    const both = re(`^(?:to )?${NAME} (?:for )?(${AMT})$`).exec(t) ?? null;
    const bothRev = both ? null : re(`^(${AMT}) (?:to|for) ${NAME}$`).exec(t);
    const [nameTok, amtTok] = both ? [both[1], both[2]] : bothRev ? [bothRev[2], bothRev[1]] : [];
    if (nameTok && amtTok) {
      const name = person(state, nameTok);
      const amount = amountOf(amtTok);
      if (name && amount) return { kind: 'send', sentence: `send ${pounds(amount)} to ${name}` };
    }
    const lone = re(`^(?:to )?${NAME}$`).exec(t);
    const who = lone && !NOT_PEOPLE.test(lone[1]) ? person(state, lone[1]) : null;
    if (who) return { kind: 'ask_amount', name: who, ...(book.lastTo(who) ? { last: book.lastTo(who)! } : {}) };
    const amount = re(`^(${AMT})$`).test(t) ? amountOf(t) : null;
    if (amount) return { kind: 'ask_who', amountMinor: amount };
  }
  // "How much do you want to send Jay?": "the same", "same as last time" is the amount last sent to them.
  if (asked?.name && /^(?:the )?same(?: again| as (?:last time|before)| amount)?$/.test(t)) {
    const last = book.lastTo(asked.name);
    if (last) return { kind: 'send', sentence: `send ${pounds(last)} to ${asked.name}` };
  }
  // "How much do you want to send Jay?": "20 quid", "a tenner", "about 20" (a bare "20" is read by the router already).
  if (asked?.name) {
    const said = re(`^(?:about |around |like |just |only |make it |say )?(${AMT})$`).exec(t);
    const amount = said ? amountOf(said[1]) : null;
    if (amount) return { kind: 'send', sentence: `send ${pounds(amount)} to ${asked.name}` };
  }

  // "jay 20", "20 to jay": no verb at all, so only for someone they have saved.
  m = re(`^${NAME} (${AMT})$`).exec(t);
  if (m && book.has(m[1]) && amountOf(m[2])) return { kind: 'send', sentence: `send ${pounds(amountOf(m[2])!)} to ${book.nameOf(m[1]) ?? m[1]}` };
  m = re(`^(${AMT}) (?:(?:to|for) )?${NAME}$`).exec(t);
  if (m && book.has(m[2]) && amountOf(m[1])) return { kind: 'send', sentence: `send ${pounds(amountOf(m[1])!)} to ${book.nameOf(m[2]) ?? m[2]}` };
  // "shoot jay 20 quid", "drop jay a tenner": a verb the strict reader does not know, so only for someone saved.
  if (ODD_VERB.test(t)) {
    m = re(`^${WORD} ${NAME} (${AMT})$`).exec(t);
    if (m && book.has(m[1]) && amountOf(m[2])) return { kind: 'send', sentence: `send ${pounds(amountOf(m[2])!)} to ${book.nameOf(m[1]) ?? m[1]}` };
    const anyone = m && ODD_VERB_ANYONE.test(t) && !NOT_PEOPLE.test(m[1]) ? person(state, m[1]) : null;
    if (anyone && amountOf(m![2])) return { kind: 'send', sentence: `send ${pounds(amountOf(m![2])!)} to ${anyone}` };
    return null;
  }
  // "same again", "send it again", "send the same again": the last payment through Stash, again (read back first, as ever).
  if (/^(?:same again|(?:send|do) (?:it|that|the same)(?: again)?|send (?:that|the same) again|one more time)$/.test(t) && /\b(?:again|same)\b/.test(t)) {
    return book.last?.amountMinor ? { kind: 'send', sentence: `send ${pounds(book.last.amountMinor)} to ${book.last.name}` } : null;
  }
  m = re(`^same again (?:to|for) ${NAME}$`).exec(t);
  if (m) {
    const name = person(state, m[1]);
    if (!name) return null;
    const last = book.lastTo(name);
    return last ? { kind: 'send', sentence: `send ${pounds(last)} to ${name}` } : { kind: 'ask_amount', name };
  }
  if (!new RegExp(`^${VERB}\\b|^(?:make|do)\\b`).test(t)) return null;

  // "send money", "transfer money", "make a payment", "pay someone": nothing known yet.
  if (/^(?:send|transfer|pay|give|make|do)(?: some| a| the)? (?:money|cash|payment|transfer|bank transfer|(?:money |cash )?to (?:someone|somebody|a friend|a mate|a person|a new person|someone new|somebody new|someone else|a new payee|a new contact)|(?:someone|somebody|a friend|a mate|people|a new person|someone new)(?: (?:some )?(?:money|cash))?)$/.test(t)) return { kind: 'ask_both' };
  // "send 20", "transfer 20": a bare figure after send or transfer ("pay 20" stays a spend's wording, as before).
  m = /^(?:send|transfer) (\d{1,5}(?:\.\d{1,2})?)$/.exec(t);
  if (m && amountOf(m[1])) return { kind: 'ask_who', amountMinor: amountOf(m[1])! };

  // "send him 10", "pay her back £5", "send them another tenner", "send £10 to him".
  m = re(`^${VERB} ${PRONOUN}(?: back)? (?:another |an extra |a further |an? )?(${AMT})(?: more| back| again)?$`).exec(t)
    ?? re(`^${VERB} (?:another |an extra |a further )?(${AMT})(?: more)? to ${PRONOUN}$`).exec(t);
  if (m) {
    const amount = amountOf(m[1]);
    if (!amount) return null;
    return book.last ? { kind: 'send', sentence: `send ${pounds(amount)} to ${book.last.name}` } : { kind: 'ask_who', amountMinor: amount };
  }
  // "pay him", "send her some money", "pay him back": who is known from the last payment, the amount is asked for.
  if (re(`^${VERB} ${PRONOUN}(?: back| (?:some )?(?:money|cash)| again)?$`).test(t)) {
    return book.last ? { kind: 'ask_amount', name: book.last.name, ...(book.lastTo(book.last.name) ? { last: book.lastTo(book.last.name)! } : {}) } : { kind: 'ask_both' };
  }
  // "send jay another fiver", "pay jay an extra 10", "send jay 10 more".
  m = re(`^${VERB} ${NAME} (?:another|an extra|a further|one more) (${AMT})(?: more)?$`).exec(t) ?? re(`^${VERB} ${NAME} (${AMT}) more$`).exec(t);
  if (m) {
    const name = person(state, m[1]);
    const amount = amountOf(m[2]);
    return name && amount ? { kind: 'send', sentence: `send ${pounds(amount)} to ${name}` } : null;
  }
  // "send jay the same again", "pay jay again", "send jay the same as last time".
  m = re(`^${VERB} ${NAME} (?:(?:the )?same(?: again| as (?:last time|before)| amount(?: again)?)?|again)$`).exec(t);
  if (m) {
    const name = person(state, m[1]);
    if (!name) return null;
    const last = book.lastTo(name);
    return last ? { kind: 'send', sentence: `send ${pounds(last)} to ${name}` } : { kind: 'ask_amount', name };
  }
  // "send jay half of what's in my account", "send jay everything", "pay jay what I owe him": a figure is needed.
  m = re(`^${VERB} ${NAME} (?:half|everything|all|all of it|it all|the lot|the rest|some(?! (?:money|cash))|a bit|a few quid|what i owe(?: ${PRONOUN})?|whatever i owe(?: ${PRONOUN})?)(?: .{0,40})?$`).exec(t);
  if (m) {
    const name = person(state, m[1]);
    return name ? { kind: 'ask_amount', name, exact: true } : null;
  }
  // "send £20 to jay and £30 to mum", "send jay 20 and mum 30": one at a time, the first now, the second said back as the next step.
  m = re(`^${VERB} (${AMT}) to ${NAME} (?:and|then|and then|&|\\+|,) (?:${VERB} )?(${AMT}) to ${NAME}$`).exec(t);
  const two = m ? [m[2], m[1], m[4], m[3]] : null;
  const m2 = two ? null : re(`^${VERB} ${NAME} (${AMT}) (?:and|then|and then|&|\\+|,) (?:${VERB} )?${NAME} (${AMT})$`).exec(t);
  const pair = two ?? (m2 ? [m2[1], m2[2], m2[3], m2[4]] : null);
  if (pair) {
    const [n1, a1, n2, a2] = [person(state, pair[0]), amountOf(pair[1]), person(state, pair[2]), amountOf(pair[3])];
    if (n1 && a1 && n2 && a2) return { kind: 'send', sentence: `send ${pounds(a1)} to ${n1}`, then: `send ${pounds(a2)} to ${n2}` };
    return null;
  }
  // "send jay £0", "pay jay 0": no amount at all.
  m = re(`^${VERB} ${NAME} £?0(?:\\.0{1,2})?$`).exec(t) ?? re(`^${VERB} £?0(?:\\.0{1,2})? to ${NAME}$`).exec(t);
  if (m) {
    const name = person(state, m[1]);
    return name ? { kind: 'ask_amount', name } : null;
  }
  // "pay jay", "send jay", "send money to jay", "pay jay back", "send it to jay", "transfer to my mum"; and what it is for on the end
  // ("pay jay back for the cinema", "send jay some money for the cinema"): the amount is still the thing to ask.
  m = re(`^(?:send|pay|transfer)(?: (?:some )?(?:money|cash)| it| that)?(?: over)?(?: to)? ${NAME}(?: (?:some )?(?:money|cash))?(?: back)?(?: for (?:the |my |our |his |her |their )?[a-z][a-z' ]{1,24})?$`).exec(t);
  if (m) {
    const name = NOT_PEOPLE.test(m[1]) ? null : person(state, m[1]);
    // A bare "pay jay" names anyone; a bare "send jay"/"give jay" with nothing else is taken only for a saved person or a family word.
    const plainPay = /^pay /.test(t) || /\b(?:money|cash|to)\b/.test(t) || / back(?: for .+)?$/.test(t);
    if (name && (plainPay || book.has(name) || /^my /.test(m[1]))) return { kind: 'ask_amount', name: book.nameOf(name) ?? name, ...(book.lastTo(name) ? { last: book.lastTo(name)! } : {}) };
    return null;
  }
  // "send jay 2k", "send jay 20p", "sned jay 20": the tidied text reads as a send where the text as typed did not.
  if (t !== String(raw ?? '').toLowerCase().trim() && !readSendAny(raw, state) && readSendAny(t, state)) return { kind: 'send', sentence: t };
  return null;
}

// ---------------------------------------------------------------------------
// "Do I have enough to send Jay £20?" (the balance and the send in one question)
// ---------------------------------------------------------------------------

export interface EnoughAsk { name: string; amountMinor: Pence; left?: true }

/**
 * "do I have enough to send Jay £20", "have I got enough to pay jay 20", "can I afford to send jay £20",
 * "how much will I have left if I send £200 to Jay", "what will I have after sending jay 20" (`left`). Null for anything else.
 */
export function readEnoughToSend(raw: string, state: UserState): EnoughAsk | null {
  const t = String(raw ?? '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '').trim();
  if (!t || t.length > 120) return null;
  const enough = /^(?:(?:hey|ok|okay|so|and|stash)\s+)*(?:do i have|have i got|i got|have i|is there|will i have|would i have|do i got) enough(?: money| cash| funds)?(?: in (?:my|the) (?:account|bank))? (?:to|for me to) (?:send|pay|transfer|give) (.+)$/.exec(t)
    ?? /^(?:(?:hey|ok|okay|so|and|stash)\s+)*can i afford to (?:send|pay|transfer|give) (.+)$/.exec(t);
  const left = enough ? null : /^(?:(?:hey|ok|okay|so|and|stash)\s+)*(?:how much|what) (?:will|would|do|money will|money would) i (?:have|have left|be left with|have got left)(?: left)?(?: in (?:my|the) (?:account|bank))? (?:if|after|once|when) (?:i )?(?:send|sent|pay|paid|transfer|transferred|give|gave|sending|paying|transferring|giving) (.+)$/.exec(t);
  const rest = (enough ?? left)?.[1];
  if (!rest) return null;
  const read = readSendAny(tidySend(`send ${rest}`), state);
  if (!read || read.currency !== 'GBP') return null;
  return { name: read.name, amountMinor: read.amountMinor, ...(left ? { left: true as const } : {}) };
}

/**
 * "have I got enough for a £60 jacket", "do I have enough to buy trainers for £50": the same question as "can I afford …", in the words
 * that question's reader takes. (It was logged as a £60 spend.) Null when it is not one, or when it is about sending someone money.
 */
export function enoughAsAfford(raw: string): string | null {
  const t = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[.!?]+$/, '').trim();
  const m = /^(?:(?:hey|ok|okay|so|and|stash)\s+)*(?:do i have|have i got|i got|have i|will i have|would i have) enough(?: money| cash| funds)? (?:for|to (?:buy|get|afford|cover|pay for)) (.+)$/i.exec(t);
  if (!m || !/\d/.test(m[1])) return null;
  return `can I afford ${m[1]}`;
}

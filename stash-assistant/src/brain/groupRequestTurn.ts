// Group links in the chat (owner request, 23 Nov 2026: "I pay for the pitch, then I want ONE link to drop in the group chat so each
// player can pay their share and say so"). GROUP_REQUEST_ENABLED=1 with REQUESTS_ENABLED=1 and SPLIT_ENABLED=1 only (features.ts
// groupRequestsOn): unset, `groupRequestTurn` returns false before reading anything and requestTurn reads the text exactly as before.
//
//   "request £5 each for football", "collect a fiver each for football", "make a group link for £5 for football",
//   "request £5 each from 14 people for football"          -> "Here's your £5 each link for football: <link>  Drop it in your group chat…"
//   "who's paid", "who paid for football", "how many have paid" -> "Football, £5 each: 9 of 14 have paid. Jay, Sam and Priya. 5 still to pay."
//   "who hasn't paid"                                       -> "5 of 14 still to pay for football. I only know who has: Jay, …"
//   "take Jay off football", "Jay hasn't paid football"     -> "OK, I've taken Jay off the football list."
//   "football again", "same again"                          -> a NEW group link with the same amount, name and head count
//   "cancel the football link", "close the football link"   -> that link (or a single request with that name) ends
// A group link is a PayRequest with `group: true`: one page /r/<token> where each payer adds a first name and taps "I've paid"
// (server/requestRoutes.ts); the person is told each time, the way a single request's claim is.
//
// Rules only: nothing here goes to a model. Amounts are read by money.ts (and "a fiver" by moneyWords.ts, the reader the router uses), in
// the account's own currency, one amount read whole; anything else gets the usual one question and nothing is made. A head count is
// optional and never asked for. FAIL-SAFE (a user's sentence): only a sentence with a group word ("each", "a head", "per person", "pp",
// "apiece", "group link") right after its amount is read as one; "I spent £5 each on coffees", "they cost £5 each", "£5 each way bet",
// "request £20 from Jay" are read exactly as before. A tally, a take-off or "again" is read only when a live group link fits it; else
// false, and the text goes on as before ("who's paid" with no group link is still the split list, "Jay hasn't paid" with an open split
// from Jay is still the split's). Rule C: Stash never moves or holds money, and never confirms a payment arrived.
// PRIVACY: payer names are other people's first names: said to the person, never kept in the thread a model may read (each line that
// carries one goes with its no-name form as the thread's copy, SendOptions.threadMask; copy/groupRequest.ts says why not namesToRedact).
import type { CurrencyCode, Pence, PayRequest, UserState } from '../types';
import { groupRequestsOn } from '../features';
import { foreignMoney, hasUnclearMoney, moneyMentions } from '../money';
import { moneyWords } from './moneyWords';
import { normaliseText } from './rules';
import { openPayeeAsk, payeeCountry, payeeUsable } from './payeeTurn';
import {
  GROUP_EXPECTED_MAX, GROUP_EXPECTED_MIN, createRequest, liveGroups, openRequests, removePayer, requestLinkFor, samePayer,
} from '../request/token';
import { pageAmount } from '../split/page';
import { REQUEST_FOREIGN, REQUEST_NOT_HERE, REQUEST_TOO_BIG, requestNotMade } from '../copy/request';
import * as copy from '../copy/groupRequest';
import { REQUEST_LEAD, REQUEST_TAIL, requestMax, type RequestTurnCtx } from './requestTurn';
import { groupFixOf, readGroupSentence } from './groupLoose';

export type GroupAsk =
  | { kind: 'create'; amountMinor?: Pence; problem?: 'unclear' | 'foreign' | 'two' | 'count'; label?: string; expected?: number }
  | { kind: 'tally'; label?: string; unpaid?: true }
  | { kind: 'remove'; name: string; label?: string; via: 'take' | 'not_paid' }
  | { kind: 'again'; label?: string }
  | { kind: 'cancel'; label: string };

/** The group words, said straight after the amount: "£5 each", "£5 a head", "£5 per person", "£5 pp", "£5 apiece". */
const EACH = '(?:each|a head|per head|per person|pp|apiece)';
const EACH_START = new RegExp(`^${EACH}(?=\\s|$)`);
const EACH_ANY = new RegExp(`(?:^|\\s)${EACH}(?=\\s|$)`, 'g');
const GROUP_NOUN = '(?:group\\s+(?:payment\\s+|pay\\s+|money\\s+)?(?:request|link|collection))';
/** "request £5 each …", "collect a fiver each …": the verb, then an amount with a group word. */
const VERB = /^(?:request|collect|raise|gather)\s+(.+)$/;
/** "create a group request for £5 …", "make a group link …", "make a request for £5 each …". */
const NOUN = new RegExp('^(?:create|make|set up|setup|start|open|generate|send|give|get|do|build|draft)(?:\\s+(?:me|us))?\\s+' +
  `(?:(?:a|an|the|another|one)\\s+)?(?:new\\s+)?(${GROUP_NOUN}|(?:payment\\s+|pay\\s+|money\\s+)?(?:request|link|collection))(?:\\s+(.*))?$`);
/** "group request £5 football". */
const BARE_GROUP = new RegExp(`^${GROUP_NOUN}(?:\\s+(.*))?$`);
/** Who the head count is: "from 14", "from 14 people", "from the 14 of us", "for 14 players". */
const PEOPLE = '(?:people|players|persons|friends|mates|guys|lads|girls|boys|of us|of you|of them|others|folks|in the group)';
const COUNT = new RegExp(`(?:^|\\s)(?:from|between)\\s+(?:the\\s+|all\\s+)?(\\d{1,3})(?:\\s+${PEOPLE})?(?=\\s|$)|(?:^|\\s)for\\s+(?:the\\s+|all\\s+)?(\\d{1,3})\\s+${PEOPLE}(?=\\s|$)`);
/** A group of people, as an organiser names one: "the lads", "the football lads", "the office", "all the parents". */
const CROWD = '(?:lads|boys|girls|guys|ladies|team|squad|group|group chat|players|others|parents|mums|dads|office|family|gang|crew|mates|friends|kids|housemates|flatmates|class|club|band|neighbours|colleagues|cousins|table)';
/** Everyone, as an organiser says it: "everyone", "we all", "each of the lads", "all of us", "the team". */
const ALL = `(?:everyone|everybody|every one|you all|them all|we all|(?:each|all) of (?:us|you|them)|(?:each|all) of the (?:[\\p{L}'-]+\\s+){0,2}${CROWD}|each (?:person|player|one)|(?:all )?the (?:[\\p{L}'-]+\\s+){0,2}${CROWD})`;
/** "for the boys" with what it is for said after it ("a link for the boys, 7 quid each for footy" was named "boys for footy"). */
const FOR_ALL_THEN_FOR = new RegExp(`(?:^|\\s)for\\s+${ALL}(?=\\s+for\\s)`, 'u');
/** "from everyone", "from the group": no one person, no count. */
const EVERYONE = new RegExp(`(?:^|\\s)(?:from|off)\\s+(?:${ALL}|people)(?=\\s|$)`, 'u');

const TALLY = /^(?:so\s+)?who(?:'s|s| has| have)?\s+(?:already\s+)?paid(?:\s+(?:for\s+)?(?:the\s+)?(.+))?$/;
const HOW_MANY = /^how many(?:\s+(?:people|players|of them|have|has))*\s+(?:paid|marked it as paid|said they'?ve paid)(?:\s+(?:for\s+)?(?:the\s+)?(.+))?$/;
const UNPAID = /^who(?:'s|s| has)?\s+(?:not|still not)\s+paid(?:\s+(?:for\s+)?(?:the\s+)?(.+))?$|^who\s+(?:hasn'?t|hasnt|has not|still hasn'?t|still hasnt|didn'?t|didnt|did not|still needs to|still has to|needs to|has yet to)\s+(?:paid|pay)(?:\s+(?:for\s+)?(?:the\s+)?(.+))?$/;
/** A first name, or a first name and an initial or second word ("Jay S"). */
const NAME = "([\\p{L}][\\p{L}'-]{0,23}(?:\\s(?!(?:still|has|hasn'?t|hasnt|did|didn'?t|didnt|never|off|from|out|really|actually)(?:\\s|$))[\\p{L}][\\p{L}'-]{0,23})?)";
const TAKE = new RegExp(`^(?:take|remove|delete|cross|scratch|strike)\\s+${NAME}\\s+(?:off|from|out of)\\s+(?:the\\s+|my\\s+|our\\s+)?(.+?)$`, 'u');
const NOT_PAID = new RegExp(`^${NAME}\\s+(?:still\\s+)?(?:hasn'?t|hasnt|has not|didn'?t|didnt|did not|never)\\s+(?:actually\\s+|really\\s+)?(?:paid|pay)(?:\\s+(?:for\\s+)?(?:the\\s+)?(.+?))?$`, 'u');
const SAME_AGAIN = /^(?:the\s+)?same\s+again(?:\s+for\s+(?:the\s+)?(.+))?$/;
const LABEL_AGAIN = /^(?:(?:request|do|make|send|collect|set up|start)\s+)?(?:the\s+)?(.+?)\s+(?:link\s+|request\s+)?again$/;
const CANCEL_NAMED = /^(?:cancel|close|end|stop|delete|scrap|bin|shut|shut down)\s+(?:the|my|that|our)\s+(.+?)\s+(?:group\s+)?(?:payment\s+|pay\s+|money\s+)?(?:request|link|collection)$/;

/** Words that are never a payer's name. */
const NOT_A_NAME = new Set(['he', 'she', 'they', 'i', 'we', 'you', 'who', 'nobody', 'noone', 'no one', 'someone', 'somebody', 'anyone',
  'anybody', 'everyone', 'everybody', 'it', 'that', 'this', 'them', 'him', 'her', 'me', 'us', 'the', 'my', 'a', 'an', 'he still',
  'she still', 'they still']);
const notAName = (name: string): boolean => NOT_A_NAME.has(name) || NOT_A_NAME.has(name.split(' ')[0]);
/** "who paid me", "Jay hasn't paid me back": about money owed to them (splits), never a group link's name. */
const SELF = /^(?:me|us|you|him|her|them|it)(?:\s|$)/;
/** A list word in place of a name: "take Jay off the list". */
const LIST_WORD = /^(?:list|link|request|group|group link|group list|group request|payers|names|name list)$/;
/** The bare cancel's own words ("cancel my last request"): never a request's name. */
const NOT_A_LABEL = /^(?:last|latest|newest|new|old|oldest)(?:\s+(?:payment|pay|money))?$|^(?:payment|pay|money)$/;

const trailing = (s: string) => s.replace(/\s+(?:so far|yet|already|now|after all|actually|list)$/, '').trim();

/** What a group link is for, as said: up to 40 characters, no figure standing alone ("5-a-side football" is fine), never a pronoun. */
function readLabel(s: string | undefined): string | undefined {
  if (!s) return undefined;
  const words = s.replace(/\b(?:and|then)\s+(?:send|share|text|give|drop|post)\b.*$/, '').replace(/^(?:the|our|my)\s+/, '').trim();
  if (!words || words.length > 40 || /^(?:me|you|him|her|them|us|it|that|this|everyone|everybody)$/.test(words)) return undefined;
  if (/(?:^|\s)\d+(?:\.\d+)?(?=\s|$)/.test(words) || /[£₦$€]/.test(words) || !/\p{L}/u.test(words)) return undefined;
  return words;
}

/** The text as the readers see it: normalised, end punctuation off, the words before and after an ask that change nothing taken off. */
function tidy(raw: string): string {
  let t = normaliseText(raw).replace(/[?!.]+$/, '').trim();
  for (let i = 0; i < 3; i++) t = t.replace(REQUEST_LEAD, '').replace(REQUEST_TAIL, '').trim();
  return t;
}

function parseCreate(t: string, currency: CurrencyCode): Extract<GroupAsk, { kind: 'create' }> | null {
  let rest: string;
  let groupWord = false;
  let amountFirst = false;
  const v = VERB.exec(t);
  const n = v ? null : NOUN.exec(t);
  const b = v || n ? null : BARE_GROUP.exec(t);
  if (v) rest = v[1];
  else if (n) { groupWord = /^group\b/.test(n[1]); rest = n[2] ?? ''; }
  else if (b) { groupWord = true; rest = b[1] ?? ''; }
  else if (/^[£₦$]?\d/.test(t)) { amountFirst = true; rest = t; }
  else return null;
  // "a fiver each", "a tenner a head": the money words reader the router itself uses (pound accounts only, as there).
  if (currency === 'GBP') rest = moneyWords(rest);
  if (!groupWord && !new RegExp(EACH_ANY.source).test(rest)) return null;
  let scanned = moneyMentions(rest);
  // A bare figure first (or straight after "for"): that amount, in the account's own currency (as parseRequestAsk).
  if (scanned.length === 0) {
    const bare = /^(?:(?:for|of)\s+)?(\d{1,5}(?:\.\d{1,2})?)(?=\s|$)/.exec(rest);
    if (bare) {
      const start = bare[0].length - bare[1].length;
      scanned = [{ pence: Math.round(Number(bare[1]) * 100), currency, index: start, end: bare[0].length }] as typeof scanned;
    }
  }
  if (hasUnclearMoney(rest)) return amountFirst ? null : { kind: 'create', problem: 'unclear' };
  if (scanned.length > 1) return amountFirst ? null : { kind: 'create', problem: 'two' };
  if (foreignMoney(rest, currency)) return amountFirst ? null : { kind: 'create', problem: 'foreign' };
  if (scanned.length === 0 && !groupWord) return null;
  let amountMinor: Pence | undefined;
  let after = rest;
  let saidEach = false;
  if (scanned.length === 1) {
    const m = scanned[0];
    const before = rest.slice(0, m.index).replace(/(?:^|\s)(?:for|of)\s*$/, '').trim();
    let tail = rest.slice(m.end).trim();
    const e = EACH_START.exec(tail);
    if (e) { tail = tail.slice(e[0].length).trim(); saidEach = true; }
    // FAIL-SAFE: the group word must follow the amount ("request £20 from Jay, each of us" is no group link) unless "group link" says it.
    else if (!groupWord) return null;
    if (amountFirst && before) return null;
    amountMinor = m.pence;
    after = `${before} ${tail}`;
  } else {
    after = rest.replace(EACH_ANY, ' ');
  }
  // ("… and send it to the group": what they will do with the link, never part of it.)
  after = after.replace(/(?:^|\s)(?:and|then)\s+(?:send|share|text|give|drop|post|put)\b.*$/, ' ').replace(/\s+/g, ' ').trim();
  // The head count, when said. Never asked for.
  let expected: number | undefined;
  let countProblem = false;
  const cm = COUNT.exec(after);
  if (cm) {
    const count = Number(cm[1] ?? cm[2]);
    if (count < GROUP_EXPECTED_MIN || count > GROUP_EXPECTED_MAX) countProblem = true;
    else expected = count;
    after = after.replace(cm[0], ' ').replace(/\s+/g, ' ').trim();
  }
  // "£5 each from 14 for football" with no verb: only with its head count (so "£5 each way bet" and "£5 each" are never read here).
  if (amountFirst && (!cm || !saidEach)) return null;
  after = after.replace(EVERYONE, ' ').replace(FOR_ALL_THEN_FOR, ' ').replace(/\s+/g, ' ').trim();
  // A person named ("request £5 each from Jay", "send a request to Jay for £5 each"): not a group link; read as before.
  if (/(?:^|\s)(?:from|off|to)\s+\p{L}/u.test(after)) return null;
  const lab = after.match(/(?:^|\s)for\s+(.+)$/);
  const label = readLabel(lab ? lab[1] : groupWord ? after : undefined);
  if (countProblem) return { kind: 'create', problem: 'count' };
  return { kind: 'create', ...(amountMinor ? { amountMinor } : {}), ...(label ? { label } : {}), ...(expected ? { expected } : {}) };
}

/** Everyone, or a head count of them: "the 8 of us", "all 8 of us". */
const WHO = `(?:${ALL}|(?:the\\s+|all\\s+)?(?<n>\\d{1,2})\\s+of\\s+(?:us|you|them))`;
const PAY = '(?:pay|send|give|transfer|chip in|put in)';
/** "get everyone to pay me £6 for footy", "ask the lads to send £4 each for the pitch", "get the office to chip in £5 each". */
const GET_ALL = new RegExp(`^(?:get|ask|have|tell|make)\\s+${WHO}\\s+to\\s+(?:all\\s+|each\\s+)?${PAY}(?:\\s+(?:me|us))?\\s+(?<rest>.+)$`, 'u');
/** "ask everyone for £6 for footy", "ask all the parents for 12 quid each for the kids party". */
const ASK_ALL = new RegExp(`^ask\\s+${WHO}\\s+for\\s+(?<rest>.+)$`, 'u');
/** "can everyone chip in a tenner for the meal", "could we all chip in £10". A plain "the kids pay £3 for lunch" (no asking word) is not one. */
const CHIP_ALL = new RegExp(`^(?:(?<modal>can|could|will|would|should)\\s+)?${WHO}\\s+(?:all\\s+|each\\s+)?(?:please\\s+)?(?<verb>${PAY})(?:\\s+(?:me|us))?\\s+(?<rest>.+)$`, 'u');
/** "everyone owes me a fiver for the birthday dinner". */
const OWES_ALL = new RegExp(`^${WHO}\\s+owes?\\s+(?:me|us)\\s+(?<rest>.+)$`, 'u');
/** "sort a link so the boys can pay 30 quid each for the stag weekend", "(need) a link for everyone to pay £5 for football". */
const LINK_SO = new RegExp(`^(?:(?:sort|make|create|set up|setup|get|do|send|generate)(?:\\s+(?:me|us))?(?:\\s+out)?\\s+)?(?:a|the)\\s+(?:(?:payment|pay|group|money)\\s+)?link\\s+(?:so|for)\\s+(?:that\\s+)?${WHO}\\s+(?:can|could|to)\\s+(?:all\\s+|each\\s+)?${PAY}(?:\\s+(?:me|us))?\\s+(?<rest>.+)$`, 'u');
/** "collect £4 from everyone for the pitch", "(need) £4 off each of the lads for the pitch", "(need) 6 from the 8 of us for football". */
const OFF_ALL = new RegExp(`^(?:(?<verb>request|collect|get|grab|take|raise|gather)\\s+)?(?<amount>.+?)\\s+(?:off|from)\\s+${WHO}(?:\\s+(?<rest>.*))?$`, 'u');

/**
 * An amount standing at the start of `s` (one money mention, or a bare figure), with what follows it; or null. A bare figure ("6", no
 * sign and no "quid") counts only when nothing, a group word or "for" follows it ("ask the office for 2 days off" is no amount).
 */
function leadingAmount(s: string, currency: CurrencyCode): { amount: string; tail: string } | null {
  const text = currency === 'GBP' ? moneyWords(s) : s;
  const found = moneyMentions(text);
  if (found.length === 1 && text.slice(0, found[0].index).trim() === '') return { amount: text.slice(0, found[0].end).trim(), tail: text.slice(found[0].end).trim() };
  if (found.length > 0) return null;
  const bare = /^(\d{1,5}(?:\.\d{1,2})?)(?=\s|$)/.exec(text);
  if (!bare) return null;
  const tail = text.slice(bare[0].length).trim();
  return tail === '' || EACH_START.test(tail) || /^for\s/.test(tail) ? { amount: bare[1], tail } : null;
}

/**
 * Live tests (Terra, 23 Nov 2026): "get everyone to pay me £6 for footy" made a single request, "need £4 off each of the lads for the
 * pitch" was read as a goal, and "can everyone chip in a tenner for Jess birthday meal", "get the office to chip in £5 each for the
 * leaving gift", "need 6 from the 8 of us for football", "everyone owes me a fiver for the birthday dinner" and "sort a link so the boys
 * can pay 30 quid each for the stag weekend" got no link. An ask that names EVERYONE (or a head count of them) as the payer is a group
 * link: said here as "request £6 each [from 8 people] for footy", then read by parseCreate like any other.
 * FAIL-SAFE: an amount must stand where the ask puts it; "£20 from everyone for my birthday" with no asking word (it may be money that
 * already came) and "the kids pay £3 for lunch" (no "can", no "chip in") are not read here. `asked`: the words taken off the front held
 * "need" or "want".
 */
function everyoneForm(t: string, currency: CurrencyCode, asked: boolean): string | null {
  const said = (a: { amount: string; tail: string } | null, n: string | undefined, extra = '') => {
    if (!a) return null;
    const tail = `${a.tail.replace(EACH_START, '').trim()} ${extra}`.trim();
    return `request ${a.amount} each${n ? ` from ${n} people` : ''}${tail ? ` ${tail}` : ''}`;
  };
  const m = GET_ALL.exec(t) ?? ASK_ALL.exec(t) ?? OWES_ALL.exec(t) ?? LINK_SO.exec(t);
  if (m?.groups) return said(leadingAmount(m.groups.rest, currency), m.groups.n);
  const chip = CHIP_ALL.exec(t);
  if (chip?.groups && (chip.groups.modal || /^(?:chip in|put in)$/.test(chip.groups.verb))) return said(leadingAmount(chip.groups.rest, currency), chip.groups.n);
  const off = OFF_ALL.exec(t);
  if (off?.groups && (off.groups.verb || asked)) {
    const a = leadingAmount(off.groups.amount, currency);
    return a && a.tail.replace(EACH_START, '').trim() === '' ? said(a, off.groups.n, off.groups.rest ?? '') : null;
  }
  return null;
}

/** Reads a message as a group link ask, by rules alone, or null. Pure. */
export function parseGroupAsk(raw: string, currency: CurrencyCode): GroupAsk | null {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 200) return null;
  const t = tidy(raw);
  if (!t) return null;
  const tally = TALLY.exec(t) ?? HOW_MANY.exec(t);
  if (tally) {
    const said = tally[1] ? trailing(tally[1]) : '';
    if (said && SELF.test(said)) return null;
    return { kind: 'tally', ...(said ? { label: said } : {}) };
  }
  const unpaid = UNPAID.exec(t);
  if (unpaid) {
    const said = trailing(unpaid[1] ?? unpaid[2] ?? '');
    if (said && SELF.test(said)) return null;
    return { kind: 'tally', unpaid: true, ...(said ? { label: said } : {}) };
  }
  const cancel = CANCEL_NAMED.exec(t);
  if (cancel) {
    const said = cancel[1].trim();
    return NOT_A_LABEL.test(said) ? null : { kind: 'cancel', label: said };
  }
  const same = SAME_AGAIN.exec(t);
  if (same) return { kind: 'again', ...(same[1] ? { label: same[1].trim() } : {}) };
  const again = LABEL_AGAIN.exec(t);
  if (again && !/^(?:it|that|this|same|the same|one|one more)$/.test(again[1])) return { kind: 'again', label: again[1].trim() };
  const take = TAKE.exec(t);
  if (take && !notAName(take[1])) {
    const said = trailing(take[2]).replace(/\s+(?:list|link|request|group)$/, '').trim();
    return { kind: 'remove', name: take[1], via: 'take', ...(said && !LIST_WORD.test(said) ? { label: said } : {}) };
  }
  const notPaid = NOT_PAID.exec(t);
  if (notPaid && !notAName(notPaid[1])) {
    const said = notPaid[2] ? trailing(notPaid[2]) : '';
    if (said && SELF.test(said)) return null;
    return { kind: 'remove', name: notPaid[1], via: 'not_paid', ...(said && !LIST_WORD.test(said) ? { label: said } : {}) };
  }
  const norm = normaliseText(raw);
  const asked = /\b(?:need|want)\b/.test(norm.slice(0, Math.max(0, norm.indexOf(t))));
  const everyone = everyoneForm(t, currency, asked);
  return parseCreate(everyone ?? t, currency);
}

// ---- a pasted sign-up list (owner live test, 24 Nov 2026) -------------------------------------------------------------------------
// The owner pasted the football group's sign-up list (18 numbered names, the game's time and place) with "can you split £90 equally
// amongst everyone and remove me (Ibrahim from the list)" on top, and got no link: the reader above stops at 200 characters and needs
// "each". A message that holds a numbered (or bulleted) list of names AND an ask to split or charge one amount is read here as ONE group
// link: "split £90" is the total, shared by everyone on the list; "£5 each" is what each pays. "remove me", "not me", "except me" (with
// their name in brackets, or "I'm Ibrahim") leave the person off the payers; their share stays in the sum, as the pitch fee is
// everyone's. Nothing else on the list is read (times, places, "capped at 18"). Rules only. FAIL-SAFE: a list line that is not a name
// (a figure, a sentence) or no amount, or more than one, and the message is read as before.

/** One numbered or bulleted line of a pasted list: "1. Ibrahim", "15.Aziz", "3) Sam", "- Jay", "• Priya ✅". */
const LIST_LINE = /^\s*(?:\d{1,2}\s*[.):]|[-•*·])\s*(.*)$/u;
/** A name on such a line: one to three words of letters. */
const LIST_NAME = /^\p{L}[\p{L}'’-]*(?:\s+\p{L}[\p{L}'’-]*){0,2}$/u;
/** The longest pasted message read here (a list of 50 names with a few lines of notes). */
const LIST_MAX_CHARS = 3000;
/** An ask to share a total out. */
const LIST_SPLIT = /\b(?:split|splitting|divide|divided|share|shared)\b/;
/** "remove me", "take me off", "leave me out", "except me", "not me", "without me". */
const LIST_SELF_OFF = /\b(?:remove|take|leave|cross|scratch|strike|knock)\s+(?:me|myself)\b|\b(?:excluding|exclude|except|without|minus|not including|apart from|other than)\s+(?:me|myself)\b|\bnot me\b|\bbut me\b/;
/** Who they say they are: "me (Ibrahim", "me, Ibrahim", "I'm Ibrahim", "this is Ibrahim". */
const LIST_SELF_NAME = /\bme\s*[(,:-]\s*(\p{L}[\p{L}'’-]*)|\b(?:i'm|i’m|im|i am|this is|it's|it’s)\s+(\p{L}[\p{L}'’-]*)/giu;
/** What the game was, when one of these is said. */
const LIST_SPORTS: readonly [RegExp, string][] = [
  [/\b(?:football|footy|five a side|5 a side|5-a-side|futsal)\b/, 'football'],
  [/\b(?:padel|tennis|badminton|basketball|cricket|netball|squash|volleyball|rugby|bowling|golf|hockey)\b/, ''],
];

export type GroupListAsk =
  | { kind: 'list'; problem: 'unclear' | 'foreign' | 'two' | 'count'; label?: string }
  | {
    kind: 'list'; problem?: undefined; amountMinor: Pence; payers: number; label?: string;
    /** Who pays, as listed (the person left off when selfOff): the link's roster, each taps their own name. */
    names: string[];
    /** "split £90": the total and how many ways it went (everyone on the list, the person too when they are on it). */
    totalMinor?: Pence; ways?: number;
    /** The person is on the list and was left off the payers. */
    selfOff: boolean;
    /** They asked to be left off, but no name on the list is theirs: everyone on it pays. */
    selfNotFound: boolean;
  };

/** The names on a pasted list and the other lines, or null when it is no list of names. */
function readList(raw: string): { names: string[]; other: string[] } | null {
  const names: string[] = [];
  const other: string[] = [];
  let lines = 0;
  for (const line of raw.split(/\r?\n/)) {
    const m = LIST_LINE.exec(line);
    if (!m) { if (line.trim()) other.push(line); continue; }
    lines++;
    const item = m[1].replace(/\([^)]*\)/g, ' ');
    if (/\d/.test(item)) return null;
    const name = item.replace(/[^\p{L}\s'’-]+/gu, ' ').replace(/\s+/g, ' ').trim();
    if (!name) continue; // an empty slot ("17.")
    if (!LIST_NAME.test(name)) return null;
    names.push(name);
  }
  return lines >= GROUP_EXPECTED_MIN && names.length >= GROUP_EXPECTED_MIN && other.length > 0 ? { names, other } : null;
}

/** Reads a pasted list of names with one amount to split or charge, or null (read as before). `ownName`: the account's name. Pure. */
export function parseGroupList(raw: string, currency: CurrencyCode, ownName?: string): GroupListAsk | null {
  if (typeof raw !== 'string' || raw.length > LIST_MAX_CHARS || !raw.includes('\n')) return null;
  const list = readList(raw);
  if (!list) return null;
  const { names } = list;
  const said = list.other.join('\n');
  let t = normaliseText(said);
  if (currency === 'GBP') t = moneyWords(t);
  const sport = LIST_SPORTS.map(([re, word]) => { const m = re.exec(t); return m ? word || m[0] : ''; }).find(Boolean);
  const label = sport || undefined;
  const split = LIST_SPLIT.test(t);
  const found = moneyMentions(t);
  const eachAfter = found.length === 1 && EACH_START.test(t.slice(found[0].end).trim());
  if (!split && !eachAfter) return null;
  if (foreignMoney(t, currency)) return { kind: 'list', problem: 'foreign', ...(label ? { label } : {}) };
  if (found.length > 1) return { kind: 'list', problem: 'two', ...(label ? { label } : {}) };
  if (found.length === 0) return { kind: 'list', problem: 'unclear', ...(label ? { label } : {}) };
  // Who they are: a name they said that is on the list ("remove me (Ibrahim from the list)"), else their own first name when it is on it.
  const claimed = [...said.matchAll(LIST_SELF_NAME)].map((m) => m[1] ?? m[2]).filter(Boolean);
  const first = (ownName ?? '').trim().split(/\s+/)[0] ?? '';
  const mine = names.findIndex((n) => claimed.some((c) => samePayer(n.split(' ')[0], c)) || samePayer(n, claimed[0] ?? ''));
  const own = mine >= 0 ? mine : (first ? names.findIndex((n) => samePayer(n.split(' ')[0], first)) : -1);
  const wantsOff = LIST_SELF_OFF.test(t);
  const selfOff = wantsOff && own >= 0;
  const payers = names.length - (selfOff ? 1 : 0);
  if (payers < GROUP_EXPECTED_MIN || payers > GROUP_EXPECTED_MAX) return { kind: 'list', problem: 'count', ...(label ? { label } : {}) };
  const payerNames = selfOff ? names.filter((_, i) => i !== own) : names;
  const base = { kind: 'list' as const, payers, names: payerNames, selfOff, selfNotFound: wantsOff && own < 0, ...(label ? { label } : {}) };
  if (eachAfter) return { ...base, amountMinor: found[0].pence };
  // A total: shared by everyone on the list (their own share stays in the sum), each share rounded UP to the penny so it is all covered.
  const ways = names.length;
  return { ...base, amountMinor: Math.ceil(found[0].pence / ways) as Pence, totalMinor: found[0].pence, ways };
}

/** "split it equally amongst them", "divide it between everyone on the list": a split that points back at a list said before. */
const LIST_POINTER = /\b(?:split|divide|share)\b.*\b(?:them|those|these|everyone|everybody|the list|that list|this list|the lads|the boys|the players|the team|all of them|all of us)\b/;
/** How long a pasted list stays the one "them" means. */
const LIST_RECENT_MS = 60 * 60 * 1000;

/**
 * Live test (owner, 24 Nov 2026): after the list got a wrong answer, "I've spent it I want you to split it equally amongst them" got a
 * "did you mean" menu. A message that asks to split among "them" with no list of its own is read with the newest list the person sent
 * in the last hour (its names, and its amount when this message has none). Null when there is no such list (read as before). Pure.
 */
export function groupListFollowUp(raw: string, earlier: readonly { text: string; at: string }[], now: Date, currency: CurrencyCode, ownName?: string): GroupListAsk | null {
  if (typeof raw !== 'string' || raw.length > 300 || readList(raw) || !LIST_POINTER.test(normaliseText(raw))) return null;
  for (let i = earlier.length - 1; i >= 0; i--) {
    const m = earlier[i];
    if (now.getTime() - Date.parse(m.at) > LIST_RECENT_MS) break;
    if (m.text === raw || !m.text.includes('\n')) continue;
    const list = readList(m.text);
    if (!list) continue;
    const ownMoney = moneyMentions(currency === 'GBP' ? moneyWords(normaliseText(raw)) : normaliseText(raw)).length > 0;
    // This message's amount wins: the earlier one's other lines are then left out (their own amount would make two).
    const before = ownMoney ? list.other.filter((l) => moneyMentions(normaliseText(l)).length === 0) : list.other;
    const names = m.text.split(/\r?\n/).filter((l) => LIST_LINE.test(l));
    return parseGroupList([raw, ...before, ...names].join('\n'), currency, ownName);
  }
  return null;
}

/** Does what they said name this request ("football" for "5-a-side football", "the football" for "football")? */
export function labelMatches(label: string | undefined, said: string): boolean {
  if (!label) return false;
  const norm = (s: string) => normaliseText(s).replace(/^(?:the|our|my)\s+/, '').trim();
  const words = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2);
  if (norm(label) === norm(said)) return true;
  const have = words(label);
  const want = words(said);
  return want.length > 0 && want.every((w) => have.includes(w));
}

const payerNames = (r: PayRequest): string[] => (r.payers ?? []).map((p) => p.name);

/** An open split share or a live single request is from that name: "Jay hasn't paid" is theirs, never a group link's. */
function owedByName(state: UserState, name: string, now: Date): boolean {
  const split = (state.splits ?? []).some((s) => !s.cancelledAt
    && s.people.some((p) => (p.status === 'open' || p.status === 'claimed') && samePayer(p.name, name)));
  return split || openRequests(state, now).some((r) => !r.group && !!r.fromName && samePayer(r.fromName, name));
}

/** Any open split share still owed (so a group answer to "who's paid" points at "who owes me" too). */
function splitsOwed(state: UserState): boolean {
  return (state.splits ?? []).some((s) => !s.cancelledAt
    && s.people.some((p) => (p.status === 'open' || p.status === 'claimed') && p.owedMinor - Math.max(0, p.paidMinor ?? 0) > 0));
}

/**
 * "who owes me" (brain/splitTurn.ts) with a live group link: its tally, to add after the split answer, or ''. Nothing with the flag off.
 */
export function groupOwedNote(state: UserState, now: Date): string {
  if (!groupRequestsOn()) return '';
  const g = liveGroups(state, now)[0];
  return g ? copy.groupOwedLine(g, payerNames(g).length) : '';
}

const base = (c: RequestTurnCtx) => c.deps.baseUrl ?? '';

/** Makes a group link and says it (or keeps it waiting for pay-back details, as a single request does). */
async function make(state: UserState, o: { amountMinor: Pence; currency: CurrencyCode; label?: string; expected?: number; roster?: string[]; lead?: string; sharedMinor?: Pence }, c: RequestTurnCtx): Promise<true> {
  const request = createRequest(state, {
    amountMinor: o.amountMinor, currency: o.currency, now: c.now, group: true,
    ...(o.label ? { label: o.label } : {}), ...(o.expected ? { expected: o.expected } : {}), ...(o.roster?.length ? { roster: o.roster } : {}),
  });
  if (o.sharedMinor && o.expected) request.sharedMinor = o.sharedMinor;
  if (!payeeUsable(state)) {
    request.waitsForDetails = true;
    await c.say('question', `${o.lead ? `${o.lead} ` : ''}${copy.groupNeedsDetails(request, openPayeeAsk(state, c.now))}`);
    return true;
  }
  await c.sayDetails('reply', `${o.lead ? `${o.lead}\n` : ''}${copy.groupMade(request, requestLinkFor(base(c), request.token))}`);
  return true;
}

/**
 * Returns true when the message was a group link ask and has been answered (see the top of the file). Called by requestTurn before its
 * own reader, after its own checks (the flag, a paused person, signing up). `currency` is the account's.
 */
export async function groupRequestTurn(state: UserState, raw: string, currency: CurrencyCode, c: RequestTurnCtx): Promise<boolean> {
  if (!groupRequestsOn()) return false;
  const say = (text: string) => c.say('reply', text).then(() => true as const);
  const list = parseGroupList(raw, currency, state.profile.name)
    ?? groupListFollowUp(raw, state.inbox ?? [], c.now, currency, state.profile.name);
  if (list) {
    if (!payeeCountry(state)) return say(REQUEST_NOT_HERE);
    if (list.problem === 'foreign') return say(REQUEST_FOREIGN);
    if (list.problem === 'count') return say(copy.GROUP_COUNT_RANGE);
    if (list.problem) { await c.say('question', copy.groupNoAmountLine(list.label)); return true; }
    if (list.amountMinor > requestMax(currency)) return say(REQUEST_TOO_BIG(pageAmount(requestMax(currency), currency)));
    return make(state, {
      amountMinor: list.amountMinor, currency, expected: list.payers, roster: list.names, ...(list.label ? { label: list.label } : {}),
      lead: copy.groupListLead({ ...list, currency }),
    }, c);
  }
  // A group link however you say it (brain/groupLoose.ts): the one plain sentence that reader (and the conversation memory) writes.
  const plain = readGroupSentence(raw);
  if (plain) {
    if (!payeeCountry(state)) return say(REQUEST_NOT_HERE);
    if (plain.count !== undefined && (plain.count < GROUP_EXPECTED_MIN || plain.count > GROUP_EXPECTED_MAX)) return say(copy.GROUP_COUNT_RANGE);
    const held = { at: c.now.toISOString(), ...(plain.label ? { label: plain.label } : {}), ...(plain.count ? { expected: plain.count } : {}), ...(c.groupAsked ? { again: true as const } : {}) };
    if (!plain.amountMinor) { state.groupAsk = { ...held, need: 'amount' }; await c.say('question', copy.groupNoAmountLine(plain.label)); return true; }
    if (plain.amountMinor > requestMax(currency)) return say(REQUEST_TOO_BIG(pageAmount(requestMax(currency), currency)));
    if (plain.of === 'total' && !plain.count) {
      state.groupAsk = { ...held, need: 'count', totalMinor: plain.amountMinor };
      await c.say('question', copy.groupCountLine({ amountMinor: plain.amountMinor, currency }, plain.label));
      return true;
    }
    const amountMinor = (plain.of === 'total' ? Math.ceil(plain.amountMinor / plain.count!) : plain.amountMinor) as Pence;
    return make(state, {
      amountMinor, currency, ...(plain.label ? { label: plain.label } : {}), ...(plain.count ? { expected: plain.count } : {}),
      ...(plain.of === 'total' ? { sharedMinor: plain.amountMinor, lead: copy.groupSumLead({ totalMinor: plain.amountMinor, ways: plain.count!, amountMinor, currency }) } : {}),
    }, c);
  }
  const ask = parseGroupAsk(raw, currency);
  if (!ask) return false;
  /** A line with payer names: the person gets `full`, the thread keeps `kept` (no names). */
  const sayNamed = (full: string, kept: string) => (full === kept ? say(full) : c.say('reply', full, { threadMask: { full, kept } }).then(() => true as const));

  if (ask.kind === 'tally') {
    const groups = liveGroups(state, c.now);
    const g = ask.label ? groups.find((r) => labelMatches(r.label, ask.label!)) : groups[0];
    // Live test (Terra, 23 Nov 2026): "who's paid for underwater chess" with group links open went on to a model. A name no group link
    // and no split has: one plain line. (A split's name, or no group link at all: read as before.)
    if (!g && ask.label && groups.length > 0 && !(state.splits ?? []).some((s) => !s.cancelledAt && labelMatches(s.label, ask.label!))) {
      return say(copy.noGroupNamed(ask.label));
    }
    if (!g) return false;
    const line = (masked: boolean) => {
      const text = ask.unpaid ? copy.groupUnpaid(g, payerNames(g), masked) : copy.groupTally(g, payerNames(g), masked);
      return splitsOwed(state) ? `${text}\n\n${copy.SPLITS_TOO}` : text;
    };
    return sayNamed(line(false), line(true));
  }

  if (ask.kind === 'remove') {
    const groups = liveGroups(state, c.now);
    const pool = ask.label ? groups.filter((r) => labelMatches(r.label, ask.label!)) : groups;
    if (!pool.length) return false;
    const g = pool.find((r) => (r.payers ?? []).some((p) => samePayer(p.name, ask.name)));
    if (ask.via === 'not_paid') {
      // "Jay hasn't paid": only a name a group link lists, and never one a split or a single request is waiting on (theirs, as before).
      if (!g || owedByName(state, ask.name, c.now)) return false;
    }
    if (!g) return say(copy.payerNotOnList(ask.name, pool[0]));
    const shown = (g.payers ?? []).find((p) => samePayer(p.name, ask.name))?.name ?? ask.name;
    removePayer(g, ask.name);
    return sayNamed(copy.payerRemoved(shown, g), copy.payerRemoved('someone', g));
  }

  if (ask.kind === 'cancel') {
    const live = openRequests(state, c.now);
    if (!live.length) return false;
    const target = ask.label === 'group' ? live.find((r) => r.group) : live.find((r) => labelMatches(r.label, ask.label));
    if (!target) return say(copy.noRequestNamed(ask.label));
    const neverMade = target.waitsForDetails === true;
    target.status = 'cancelled';
    target.closedAt = c.now.toISOString();
    delete target.waitsForDetails;
    if (target.group) return say(neverMade ? copy.groupNotMade(target) : copy.groupCancelled(target, (target.payers ?? []).length));
    return say(neverMade ? requestNotMade(target.amountMinor, target.currency, target.label) : copy.namedRequestCancelled(target));
  }

  if (ask.kind === 'again') {
    const all = [...(state.requests ?? [])].reverse(); // newest first
    let from: PayRequest | undefined;
    if (ask.label) {
      from = all.find((r) => r.group && labelMatches(r.label, ask.label!));
    } else {
      // Bare "same again": only when the newest request is a group link and no spend was logged since it was made (then "same again" is
      // that spend once more, brain/router.ts sameAgainNamed, as before). A spend logged at the same moment counts as since (SAFE
      // DIRECTION: the text is read as before).
      const newest = all[0];
      const lastSpend = (state.undo ?? []).filter((u) => !u.undone && (u.change.kind === 'spend' || u.change.kind === 'spends'))
        .reduce((at, u) => (u.at > at ? u.at : at), '');
      if (newest?.group && !(lastSpend && lastSpend >= newest.createdAt)) from = newest;
    }
    if (!from || from.currency !== currency) return false;
    if (!payeeCountry(state)) return say(REQUEST_NOT_HERE);
    return make(state, { amountMinor: from.amountMinor, currency, ...(from.label ? { label: from.label } : {}), ...(from.expected ? { expected: from.expected } : {}), ...(from.roster ? { roster: from.roster } : {}) }, c);
  }

  // create
  if (!payeeCountry(state)) return say(REQUEST_NOT_HERE);
  if (ask.problem === 'foreign') return say(REQUEST_FOREIGN);
  if (ask.problem === 'count') return say(copy.GROUP_COUNT_RANGE);
  if (ask.problem || !ask.amountMinor) {
    // (The next message answers it: "a fiver", "£5 each, 14 of us"; brain/groupLoose.ts.)
    state.groupAsk = { at: c.now.toISOString(), need: 'amount', ...(ask.label ? { label: ask.label } : {}), ...(ask.expected ? { expected: ask.expected } : {}) };
    await c.say('question', copy.groupNoAmountLine(ask.label));
    return true;
  }
  if (ask.amountMinor > requestMax(currency)) return say(REQUEST_TOO_BIG(pageAmount(requestMax(currency), currency)));
  return make(state, { amountMinor: ask.amountMinor, currency, ...(ask.label ? { label: ask.label } : {}), ...(ask.expected ? { expected: ask.expected } : {}) }, c);
}

/**
 * A link's whole cost shared out again (a new cost, or a new head count): each share rounded UP to the penny. The line to say, or null
 * when a share would be over the limit (the link stays as it was).
 */
export function groupShared(r: PayRequest, link: string, totalMinor: Pence, ways: number): string | null {
  const each = Math.ceil(totalMinor / ways) as Pence;
  if (each <= 0 || each > requestMax(r.currency)) return null;
  r.sharedMinor = totalMinor;
  r.expected = ways;
  r.amountMinor = each;
  return copy.groupChanged(r, link, 'sum', copy.groupSumLead({ totalMinor, ways, amountMinor: each, currency: r.currency }));
}

/**
 * The group link just made, changed by the very next message (brain/groupLoose.ts groupFixOf): how many, what for, or the whole cost
 * with its head count. `r`: that link (requestTurn.ts justMade: Stash's last message, minutes old, nobody on it). The line to say, or
 * null (read as before). A link made from a pasted list keeps its own names and count.
 */
export function groupJustMadeFix(r: PayRequest, raw: string, link: string): string | null {
  if (!groupRequestsOn() || !r.group || r.roster?.length) return null;
  const fix = groupFixOf(raw);
  if (!fix) return null;
  if (fix.label) {
    if (fix.label === r.label) return null;
    r.label = fix.label;
    return copy.groupChanged(r, link, 'label');
  }
  if (fix.eachMinor) {
    if (fix.eachMinor > requestMax(r.currency)) return null;
    r.amountMinor = fix.eachMinor;
    r.expected = fix.count!;
    if (fix.totalMinor) r.sharedMinor = fix.totalMinor; else delete r.sharedMinor;
    const lead = fix.totalMinor ? copy.groupSumLead({ totalMinor: fix.totalMinor, ways: fix.count!, amountMinor: fix.eachMinor, currency: r.currency }) : undefined;
    return copy.groupChanged(r, link, 'sum', lead);
  }
  if (!fix.count || fix.count === r.expected) return null;
  // (A link that shares out a whole cost is shared again by the new head count: £60 between 10, "there's 12 of us", is £5 each.)
  if (r.sharedMinor) return groupShared(r, link, r.sharedMinor, fix.count);
  r.expected = fix.count;
  return copy.groupChanged(r, link, 'count');
}

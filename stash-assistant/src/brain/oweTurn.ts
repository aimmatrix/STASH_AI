// "I owe Jay £20" (run 8 task 17.3, owner question 145). OWE_ENABLED=1 only: with the switch unset `oweTurn` returns null and
// `oweUrgentDue` returns [] before reading anything, so the router and the scheduler behave exactly as before.
//
//   "I owe Jay £20", "I need to pay Jay back £20 for dinner"
//        -> "Got it: you owe Jay £20 for dinner. When does Jay need it: today, this week, or no rush?"
//           (saved; undo removes it. One '?' a message, so the brief's "need it? Today, ..." became "need it: today, ...")
//   "today" / "this week" / "no rush"
//        -> the best day from the engine (engine/owe.ts bestPayDay): "You can pay Jay £20 today and still have £41 for the week." or
//           "Paying today puts you £12 over this week. Friday (payday) is better. Remind you then?" (yes: one reminder that day)
//   "paid Jay", "I've paid Jay £10"   -> ticked off (all, or a part); undo puts it back
//   "what do I owe", "who do I owe"   -> the open ones (none: null, and "what do I owe" is read as before: bills due)
//   "cancel what I owe Jay", "I don't owe Jay any more" -> taken off the list; undo puts it back
//   a bank payment OUT to a matching name and amount -> "Looks like you paid Jay £20. Mark it done?" (its own message, inside the window
//        only); yes ticks it off, no never asks about that payment again. NEVER done without a yes.
//
// Money (rule C: Stash never pays anyone or holds money; PLAN.md rule 1). A record is a NOTE: it is never a spend and nothing here logs
// one. The payment counts as money out once, when the bank shows it (the engine counts the bank payment like any other); "paid Jay"
// and a yes close the note and log nothing, so a payment is never counted twice. A record never changes the week's figure.
// FAIL-SAFE (a user's sentence): each pattern matches the WHOLE sentence; anything else returns null and is routed as before. "Jay owes
// me £20" (the split feature's sentence), "I owe it to myself", "how much do I owe on my credit card" and "I owe the bank £20" are not
// read here. "paid Jay" and "cancel what I owe Jay" are read only while something is owed to Jay.
// PRIVACY: first names only ("Jay Smith" keeps "Jay"); no bank detail is ever stored on a record or put in a message (the check names
// the friend as the person typed them, never the bank's payee text). Records are never put in a model prompt or a log.
import type { CurrencyCode, IsoDay, OweRecord, Pence, Snapshot, UndoChange, UserState } from '../types';
import { yesNoWords } from './replyRead';
import { oweOn } from '../features';
import { hasUnclearMoney, moneyMentions } from '../money';
import { addDays, diffDays, localMinutes, toLocalIsoDay, weekdayOf, weekStartOf } from '../clock';
import { timeZoneFor } from '../bank/countries';
import { SPLIT_MAX_MINOR } from '../engine/split';
import { bankPaymentFor, bestPayDay, NAME_TITLES, nextPayday, notAPerson, oweLeft, OWE_MAX_OPEN, PART_AFTER_DAYS, PART_SLACK_BEFORE_RECORD, textPartLinks, type OweNeed } from '../engine/owe';
import { pageAmount } from '../split/page';
import { oweReminderTemplate } from '../transport/templates';
import * as copy from '../copy/owe';
import { familyName } from './splitTurn';
import type { UrgentNote } from './urgent';

export { oweOn };

/** A yes or no to "Looks like you paid Jay £20. Mark it done?" is read for this long, or until Stash's next question. */
export const OWE_CHECK_ANSWER_MS = 24 * 60 * 60 * 1000;
/** A reminder goes from this local time on its day (quiet hours end at 08:00). */
export const OWE_REMIND_FROM_MINUTES = 9 * 60;

export interface OweCtx {
  snap: Snapshot;
  now: Date;
  currency: CurrencyCode;
  /** The router's reading of a bare reply: 'yes' (confirm), 'no' (decline), or null. */
  answer: 'yes' | 'no' | null;
}

export interface OweTurnResult { reply: string; kind: 'reply' | 'question'; undo?: UndoChange }

// ---------------------------------------------------------------------------
// Reading a sentence (pure)
// ---------------------------------------------------------------------------

export type OweSentence =
  | { kind: 'new'; name: string; amountMinor: Pence; label?: string }
  | { kind: 'paid'; name: string; amountMinor?: Pence; label?: string }
  | { kind: 'cancel'; name: string; label?: string }
  | { kind: 'list'; /** The text names people ("do i owe anyone", "who do i owe"): never a question about bills. */ people?: boolean };

const LEAD = /^(?:(?:hey|hi|hiya|ok|okay|so|right|stash|btw|oh|just|also|and|um|erm|actually|please|pls)[\s,]+)+/;
const TAIL = /[\s,]+(?:please|pls|thanks|thank you|thx|ta|mate|stash)$/;
/** A first name as typed: "jay", "o'neill", "anne-marie". */
const N = "\\p{L}[\\p{L}'-]{0,29}";
const L = "\\p{L}[\\p{L}' -]{0,40}";
/** Words that are never the person owed (FAIL-SAFE: a sentence with one is not read here). */
const NOT_A_NAME = new Set([
  'me', 'myself', 'yourself', 'i', 'you', 'your', 'my', 'our', 'the', 'a', 'an', 'his', 'her', 'their', 'him', 'them', 'they', 'he', 'she',
  'us', 'we', 'it', 'its', 'that', 'this', 'these', 'those', 'who', 'what', 'which', 'some', 'any', 'one', 'someone', 'somebody', 'anyone',
  'anybody', 'everyone', 'everybody', 'nobody', 'people', 'all', 'everything', 'nothing', 'something', 'anything', 'lots', 'loads', 'much',
  'more', 'money', 'cash', 'back', 'bank', 'banks', 'card', 'credit', 'loan', 'loans', 'overdraft', 'mortgage', 'tax', 'taxes', 'rent',
  'bill', 'bills', 'council', 'landlord', 'landlady', 'work', 'uni', 'school', 'college', 'klarna', 'clearpay', 'paypal', 'amex', 'hmrc',
  'interest', 'fine', 'fines', 'friend', 'friends', 'mate', 'mates', 'flatmate', 'housemate', 'roommate', 'boss', 'partner', 'boyfriend',
  'girlfriend', 'husband', 'wife', 'ex', 'on', 'for', 'to', 'from', 'in', 'at', 'and', 'or', 'with', 'today', 'tomorrow', 'now', 'again',
  'still', 'just', 'already', 'apology', 'favour', 'favor', 'big', 'lot',
]);

/** The name as kept: a family word ("mum", "my mum") as the split feature keeps it ("Mum"), else the first word, capitalised. Null when not a name. */
function nameOf(chunk: string, typed: string): string | null {
  const words = chunk.trim().split(/\s+/).filter(Boolean);
  const typedWords = typed.trim().split(/\s+/).filter(Boolean);
  // (Terra round 3: "the landlord", "the flatmate" too: a person word, kept as its name.)
  if (words[0] === 'my' || (words[0] === 'the' && words.length === 2 && familyName(words[1]))) { words.shift(); typedWords.shift(); }
  // Review round 1, finding 4: a title is skipped ("Mr Jay Okafor" is Jay); a title and a surname only ("Dr Smith") is no first name: not read.
  if (words.length > 0 && NAME_TITLES.has(words[0].replace(/\.$/, ''))) {
    words.shift(); typedWords.shift();
    if (words.length < 2) return null;
  }
  if (words.length === 0 || words.length > 2) return null;
  const family = words.length === 1 ? familyName(words[0]) : null;
  if (family) return family;
  if (words.some((w) => NOT_A_NAME.has(w) || familyName(w))) return null;
  // Review round 1, finding 4: a lender, bank, card, telco, utility, shop or business (engine/owe.ts notAPerson, which reuses
  // splitMatch.ts businessName first) is not a friend: the sentence is read exactly as with the switch off.
  if (notAPerson(words.join(' '))) return null;
  const first = typedWords[0] ?? words[0];
  return first === first.toLowerCase() ? first.charAt(0).toLocaleUpperCase('en-GB') + first.slice(1) : first;
}

function labelOf(raw: string | undefined): string | undefined | null {
  if (raw === undefined) return undefined;
  const w = raw.replace(/^(?:the|our|my|a|an|that|this)\s+/, '').replace(/\s+/g, ' ').trim();
  if (!w) return undefined;
  if (!/^\p{L}[\p{L}' -]{0,29}$/u.test(w) || w.split(' ').length > 4) return null;
  return w;
}

/** The text (lower case and as typed, the same length) with each amount as '§', and the amounts. Null when an amount is unclear. */
function amounts(o: string): { t: string; o: string; list: Pence[] } | null {
  const t = o.toLowerCase();
  if (t.length !== o.length || hasUnclearMoney(t)) return null;
  const spans: { index: number; end: number; pence: Pence }[] = moneyMentions(t).map((m) => ({ index: m.index, end: m.end, pence: m.pence }));
  for (const m of t.matchAll(/(?<![\d.,£₦\p{L}])\d+(?:\.\d{1,2})?(?![\d.,]*\d)(?!\p{L})/gu)) {
    const index = m.index ?? 0;
    const end = index + m[0].length;
    if (spans.some((s) => index < s.end && end > s.index)) continue;
    const [whole, frac] = m[0].split('.');
    spans.push({ index, end, pence: Number(whole) * 100 + (frac ? Number(frac.padEnd(2, '0')) : 0) });
  }
  spans.sort((a, b) => a.index - b.index);
  let lt = '';
  let lo = '';
  let at = 0;
  for (const s of spans) { lt += `${t.slice(at, s.index)}§`; lo += `${o.slice(at, s.index)}§`; at = s.end; }
  return { t: lt + t.slice(at), o: lo + o.slice(at), list: spans.map((s) => s.pence) };
}

/** Reads one owe sentence (see the top), or null. Pure. */
export function readOweSentence(raw: string): OweSentence | null {
  let typed = String(raw ?? '').replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[\s?.!]+$/, '');
  if (!typed || typed.length > 160) return null;
  const lead = typed.toLowerCase().match(LEAD)?.[0].length ?? 0;
  typed = typed.slice(lead);
  for (let i = 0; i < 2; i++) typed = typed.replace(new RegExp(TAIL.source, 'i'), '');
  const read = amounts(typed);
  if (!read) return null;
  const { t, o, list } = read;
  const grab = (m: RegExpMatchArray, g: string): string => {
    const span = m.indices?.groups?.[g];
    return span ? o.slice(span[0], span[1]) : '';
  };
  const named = (m: RegExpMatchArray): string | null => nameOf(m.groups?.name ?? '', grab(m, 'name').replace(/^my\s+/i, ''));

  // "what do I owe", "who do I owe money to"
  if (/^(?:what|who) do i (?:still )?owe(?: (?:people|anyone|anybody|everyone|money))?(?: to)?$|^(?:show me |list )?(?:what|who) i (?:still )?owe(?: people)?$|^how much do i owe (?:people|everyone|anyone)$|^do i (?:still )?owe (?:any ?one|anybody|people|someone|somebody)(?: (?:any )?(?:money|anything))?$|^do i (?:still )?owe (?:any )?money(?: to (?:any ?one|anybody|people))?$/.test(t)) {
    return { kind: 'list', ...(/\b(?:who|any ?one|anybody|people|someone|somebody|everyone)\b/.test(t) ? { people: true } : {}) };
  }

  // New: "I owe Jay £20 (for dinner)", "I owe £20 to Jay", "I need to pay Jay back £20 (for dinner)", "I need to pay back Jay £20"
  const who = `(?<name>(?:my |the )?(?:(?:dr|mr|mrs|ms|miss|mx|prof|sir|dame|lord|lady)\\.? )?${N}(?: ${N})?)`;
  const forWhat = `(?: (?:for|from) (?<label>${L}))?`;
  const must = '^(?:i )?(?:need|have|got|gotta|must) (?:to )?pay';
  const owes = [
    `^i (?:still )?owe ${who} §(?: back)?${forWhat}$`,
    `^i (?:still )?owe § to ${who}${forWhat}$`,
    `${must} ${who} (?:back §|§ back)${forWhat}$`,
    `${must} back ${who} §${forWhat}$`,
  ].map((re) => t.match(new RegExp(re, 'du'))).find(Boolean);
  if (owes && list.length === 1) {
    const name = named(owes);
    const label = labelOf(owes.groups?.label);
    if (!name || label === null) return null;
    return { kind: 'new', name, amountMinor: list[0], ...(label ? { label } : {}) };
  }

  // Paid: "paid Jay", "I've paid Jay back", "I paid Jay £10", "sent Jay the money", "paid Jay for dinner"
  const paid = t.match(new RegExp(`^(?:i(?:'ve| have|ve)? )?(?:just |finally |already |now )?(?:paid|payed|sent|transferred|repaid|paid back)(?: back)? (?<name>(?:my )?${N})(?: back)?(?: (?:the )?(?<amt>§)| (?:the money|that money|the cash|it))?(?: back)?(?: (?:for|towards) (?<label>${L}))?$`, 'du'));
  if (paid && list.length <= 1 && (list.length === 0 || paid.groups?.amt)) {
    const name = named(paid);
    const label = labelOf(paid.groups?.label);
    if (!name || label === null) return null;
    return { kind: 'paid', name, ...(paid.groups?.amt ? { amountMinor: list[0] } : {}), ...(label ? { label } : {}) };
  }

  // Cancel: "cancel what I owe Jay", "forget the £20 I owe Jay", "I don't owe Jay any more"
  const cancel = t.match(new RegExp(`^(?:cancel|delete|remove|scrap|drop|forget(?: about)?) (?:what |the money |the § |the |that )?i owe (?<name>(?:my )?${N})(?: (?:for|from) (?<label>${L}))?$`, 'du'))
    ?? t.match(new RegExp(`^i (?:don'?t|do not|no longer) owe (?<name>(?:my )?${N})(?: (?:anything|any more|anymore|now|money))*$`, 'du'));
  if (cancel && list.length <= 1) {
    const name = named(cancel);
    const label = labelOf(cancel.groups?.label);
    if (!name || label === null) return null;
    return { kind: 'cancel', name, ...(label ? { label } : {}) };
  }
  return null;
}

const WEEKDAY_WORDS: Readonly<Record<string, number>> = {
  monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3, thursday: 4, thu: 4, thur: 4, thurs: 4, friday: 5, fri: 5,
  saturday: 6, sat: 6, sunday: 7, sun: 7,
};
const DAY_RE = new RegExp(`^(?:(?:by|on|before|for) )?(?:(this|next) )?(tomorrow|${Object.keys(WEEKDAY_WORDS).join('|')})$`);
const NEED_LEAD = /^(?:(?:ok|okay|um|erm|er|hmm|well|oh|honestly|probably|maybe|ideally|i think|he said|she said|they said|it's|its|it is|um ok)\s+)+/;
const NEED_TAIL = /\s+(?:please|pls|thanks|thank you|ta|if possible|if i can|ideally|i think|tbh|mate|really|really)$/;
const NEED_TODAY = /^(?:today|tonight|now|right now|asap|a s a p|urgent|urgently|very urgent|straight away|right away|immediately|as soon as possible|as soon as i can|by today|by tonight|today if possible)$/;
const NEED_WEEK = /^(?:this week|sometime this week|some time this week|during the week|end of (?:the |this )?week|by (?:the )?end of (?:the |this )?week|within (?:a|the) week|in a few days|in the next few days|a few days|this weekend|by (?:the |this )?weekend|at the weekend)$/;
const NEED_NO_RUSH = /^(?:no rush|no hurry|not urgent|no urgency|not in a rush|in no rush|no rush at all|there'?s no rush|it'?s not urgent|its not urgent|not really|no deadline|no pressure|not today|not now|whenever|whenever i can|whenever you like|any ?time|next week|next month|end of (?:the |this )?month|by (?:the )?end of (?:the |this )?month|when i can|when i get paid|payday|pay day|on payday|after payday|later)$/;

/**
 * The answer to "When does Jay need it: today, this week, or no rush?" (review round 1, finding 3): only a SHORT answer counts, read as
 * a whole after a filler word or two ("ok", "please"): today, this week, no rush and close variants ("asap", "now", "whenever", "not
 * urgent", "end of the week"; "end of the month" is no rush), or a day: "tomorrow", "friday", "by friday", "next friday" (the Friday of
 * next week). A question, an amount or any other content ("how much can I spend today", "I spent loads today") is null: the router
 * reads it as usual. Pure.
 */
export function readNeed(raw: string, today: IsoDay): { need: OweNeed; by?: IsoDay } | null {
  if (/[?\d£₦$]/.test(String(raw ?? ''))) return null;
  let t = String(raw ?? '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[^\p{L}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
  t = t.replace(NEED_LEAD, '');
  for (let i = 0; i < 2; i++) t = t.replace(NEED_TAIL, '');
  if (!t || t.split(' ').length > 6) return null;
  if (NEED_NO_RUSH.test(t)) return { need: 'no_rush' };
  if (NEED_TODAY.test(t)) return { need: 'today' };
  if (NEED_WEEK.test(t)) return { need: 'week' };
  const d = t.match(DAY_RE);
  if (!d) return null;
  let by: IsoDay;
  if (d[2] === 'tomorrow') {
    if (d[1]) return null; // "next tomorrow"
    by = addDays(today, 1);
  } else {
    const w = WEEKDAY_WORDS[d[2]];
    by = d[1] === 'next' ? addDays(weekStartOf(today), 7 + w - 1) : addDays(today, (w - weekdayOf(today) + 7) % 7);
  }
  return by === today ? { need: 'today' } : { need: 'day', by };
}

// ---------------------------------------------------------------------------
// The turn
// ---------------------------------------------------------------------------

const sameName = (a: string, b: string): boolean => a.toLocaleLowerCase('en-GB') === b.toLocaleLowerCase('en-GB');
const words = (s: string | undefined): string[] => (s ?? '').toLowerCase().split(/[^\p{L}]+/u).filter((w) => w.length >= 3);
const shareWord = (a: string | undefined, b: string | undefined): boolean => words(a).some((w) => words(b).includes(w));

export function openOwes(state: UserState): OweRecord[] {
  return (state.owes ?? []).filter((r) => r.status === 'open' && oweLeft(r) > 0);
}

let seq = 0;

/** Returns the reply (and its undo) when the text was for this feature, else null (routed as before). OWE_ENABLED unset: null at once. */
export function oweTurn(state: UserState, raw: string, ctx: OweCtx): OweTurnResult | null {
  if (!oweOn()) return null;
  const flow = state.flow;
  if (flow?.type === 'owe') {
    const r = flowTurn(state, flow, raw, ctx);
    if (r) return r;
    state.flow = undefined; // anything else: the flow is dropped and the text is read fresh (the record stays as it is)
  }
  if (!state.flow && ctx.answer) {
    const r = checkTurn(state, ctx);
    if (r) return r;
  }
  const s = readOweSentence(raw);
  if (!s) return aboutOne(state, raw, ctx);
  switch (s.kind) {
    case 'new': return newOwe(state, s, ctx);
    case 'list': return listTurn(state, ctx, !!s.people);
    case 'paid': return paidTurn(state, s, ctx);
    case 'cancel': return cancelTurn(state, s, ctx);
  }
}

const ABOUT_ONE = /^(?:(?:so|and|ok|okay|wait|hey) )*(?:do i (?:still )?owe|how much do i (?:still )?owe|what do i (?:still )?owe) ([a-z][a-z' -]{1,24}?)(?: (?:any )?(?:money|anything)| (?:right )?now| still)?$/;
/**
 * "do i owe jay", "how much do i owe jay": one person, and only someone they have told Stash they owe (a name on their list, open or
 * done). Anyone or anything else ("do i owe tax") is read as it always was: null.
 */
function aboutOne(state: UserState, raw: string, ctx: OweCtx): OweTurnResult | null {
  const m = String(raw ?? '').toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').trim().replace(/[\s?.!]+$/, '').match(ABOUT_ONE);
  const known = m ? (state.owes ?? []).find((r) => sameName(r.name, m[1]!.trim())) : undefined;
  if (!known) return null;
  const open = openOwes(state).filter((r) => sameName(r.name, known.name));
  if (open.length === 0) return { kind: 'reply', reply: copy.nothingOwedNow(known.name) };
  const rows = open.map((r) => ({ name: r.name, leftMinor: oweLeft(r), ...(r.label ? { label: r.label } : {}), ...(r.payOn ? { payOn: r.payOn } : {}), ...(r.need ? { need: r.need } : {}) }));
  return { kind: 'reply', reply: copy.list(rows, open[0]!.currency, ctx.snap.today) };
}

function newOwe(state: UserState, s: Extract<OweSentence, { kind: 'new' }>, ctx: OweCtx): OweTurnResult {
  const currency = state.profile.currency ?? ctx.currency;
  if (openOwes(state).length >= OWE_MAX_OPEN) return { kind: 'reply', reply: copy.tooMany() };
  if (s.amountMinor <= 0 || s.amountMinor > SPLIT_MAX_MINOR[currency]) return { kind: 'reply', reply: copy.tooBig(currency) };
  const noOwesBefore = state.owes === undefined;
  seq = (seq + 1) % 1_000_000;
  const at = ctx.now.toISOString();
  const r: OweRecord = {
    id: `ow_${ctx.now.getTime().toString(36)}_${seq.toString(36)}`, name: s.name, amountMinor: s.amountMinor, currency,
    ...(s.label ? { label: s.label } : {}), createdDay: ctx.snap.today, createdAt: at, status: 'open',
  };
  (state.owes ??= []).push(r);
  state.flow = { type: 'owe', awaiting: 'when', oweId: r.id, at };
  return {
    kind: 'question', reply: copy.readBack({ name: r.name, amount: r.amountMinor, ...(r.label ? { label: r.label } : {}), currency }),
    undo: { kind: 'owe', oweId: r.id, name: r.name, what: 'new', before: null, ...(noOwesBefore ? { noOwesBefore: true as const } : {}) },
  };
}

function flowTurn(state: UserState, flow: Extract<NonNullable<UserState['flow']>, { type: 'owe' }>, raw: string, ctx: OweCtx): OweTurnResult | null {
  const r = openOwes(state).find((x) => x.id === flow.oweId);
  if (!r) return null;
  const today = ctx.snap.today;
  if (flow.awaiting === 'when') {
    const read = readNeed(raw, today);
    if (!read) return null;
    const left = oweLeft(r);
    const choice = bestPayDay({
      amountMinor: left, need: read.need, today, plan: ctx.snap.plan, day: ctx.snap.day, payday: nextPayday(ctx.snap.analysis.incomes, today),
      ...(read.by ? { by: read.by } : {}),
    });
    r.need = read.need;
    r.payOn = choice.day;
    const line = copy.dayLine(choice, { name: r.name, amount: left, currency: r.currency, today });
    state.flow = line.asks ? { type: 'owe', awaiting: 'remind', oweId: r.id, at: ctx.now.toISOString() } : undefined;
    return { kind: line.asks ? 'question' : 'reply', reply: line.text };
  }
  // (Merge M6, MR3a finding 4: the yes / no is the one reader's (router: replyRead.ts plainYes / plainNo); these word lists only add the
  // ask's own words, judged on the raw text by the one reader too: "yes..", "remind me 🤔" are no yes.)
  const own = raw.trim().toLowerCase().replace(/[.!]+$/, '');
  const yes = ctx.answer === 'yes' || yesNoWords(raw, own, /^(?:yes|yeah|yep|ok|okay|sure|please do|go on|remind me|yes please)$/, null) === 'yes';
  const no = !yes && (ctx.answer === 'no' || yesNoWords(raw, own, null, /^(?:no|nope|no thanks|don'?t|dont bother|no need)$/) === 'no');
  if (!yes && !no) return null;
  state.flow = undefined;
  if (no || !r.payOn) return { kind: 'reply', reply: copy.noReminder(r.name) };
  r.remindOn = r.payOn;
  delete r.remindedAt;
  return { kind: 'reply', reply: copy.remindSet(r.payOn, today) };
}

/** The open "Mark it done?" a bare yes or no answers: asked in the last OWE_CHECK_ANSWER_MS, with nothing asked by Stash since. */
export function openCheck(state: UserState, now: Date): OweRecord | undefined {
  let latest: OweRecord | undefined;
  for (const r of openOwes(state)) {
    if (r.check?.askedAt && (!latest || r.check.askedAt > (latest.check?.askedAt ?? ''))) latest = r;
  }
  const at = latest?.check?.askedAt;
  if (!latest || !at) return undefined;
  const t = Date.parse(at);
  if (!Number.isFinite(t) || now.getTime() - t < 0 || now.getTime() - t > OWE_CHECK_ANSWER_MS) return undefined;
  const own = latest.check?.msgId;
  if ((state.outbox ?? []).some((m) => m.at > at && m.id !== own && m.text.includes('?'))) return undefined;
  if ((state.questions ?? []).some((q) => q.status === 'asked' && (q.askedAt ?? '') > at)) return undefined;
  return latest;
}

/**
 * Review round 1, finding 6: the copy an undo puts back. A pending "Mark it done?" is never put back (a stray "yes" after an undo must
 * not close the record again); `notTxnId`: that bank payment is not asked about again either (an undo of a yes to it).
 */
function undoCopy(r: OweRecord, notTxnId?: string): OweRecord {
  const before = structuredClone(r);
  delete before.check;
  if (notTxnId && !(before.notTxnIds ?? []).includes(notTxnId)) before.notTxnIds = [...(before.notTxnIds ?? []), notTxnId];
  return before;
}

/** Records a payment on the record (and the paid total); closes it when nothing is left. */
function addPayment(r: OweRecord, p: NonNullable<OweRecord['payments']>[number], now: Date): void {
  (r.payments ??= []).push(p);
  r.paidMinor = Math.min(r.amountMinor, Math.max(0, r.paidMinor ?? 0) + p.minor);
  if (oweLeft(r) === 0) { r.status = 'paid'; r.closedAt = now.toISOString(); }
}

/**
 * Follow-up C1/C2: a told part ("I paid Jay £10") of this amount, not linked to a bank payment yet, on ANY open record for this friend,
 * whose window (engine/owe.ts: from the day before its debt was recorded to PART_AFTER_DAYS after the part's day) holds this bank
 * payment's day: the one nearest that day. A bank payment that may be that part (an initial-only name such as 'J OKAFOR' is never linked
 * silently) is asked about as THAT part, and a yes links it to the part: the paid total does not change (the part was counted when told).
 */
export function toldPartFor(state: UserState, name: string, minor: Pence, txnDay: IsoDay, txnId?: string): { rec: OweRecord; index: number } | undefined {
  // Follow-up D1: a part whose window holds the payment's day is preferred; failing that, ANY unlinked told part of that amount on the
  // friend's open records (fail safe: the payment is asked about as that part, and a yes links it, never adding to what is paid).
  // Follow-up D2: none of a record that already said no to this payment.
  let best: { rec: OweRecord; index: number; gap: number; inWindow: boolean } | undefined;
  for (const rec of openOwes(state)) {
    if (!sameName(rec.name, name) || (txnId && (rec.notTxnIds ?? []).includes(txnId))) continue;
    (rec.payments ?? []).forEach((p, index) => {
      if (p.via !== 'text' || p.txnId || p.minor !== minor) return;
      const inWindow = txnDay >= addDays(rec.createdDay, -PART_SLACK_BEFORE_RECORD) && txnDay <= addDays(p.day, PART_AFTER_DAYS);
      const gap = Math.abs(diffDays(p.day, txnDay));
      if (!best || (inWindow && !best.inWindow) || (inWindow === best.inWindow && gap < best.gap)) best = { rec, index, gap, inWindow };
    });
  }
  return best && { rec: best.rec, index: best.index };
}

function checkTurn(state: UserState, ctx: OweCtx): OweTurnResult | null {
  const r = openCheck(state, ctx.now);
  if (!r || !r.check) return null;
  const { txnId, amountMinor } = r.check;
  const txnDay = state.txns.find((t) => t.id === txnId)?.date ?? ctx.snap.today;
  if (ctx.answer === 'no') {
    delete r.check;
    // Follow-up D2: "not this one" holds for every open record for this friend (never asked about, or linked, on another of them).
    for (const rec of openOwes(state)) {
      if (sameName(rec.name, r.name) && !(rec.notTxnIds ?? []).includes(txnId)) rec.notTxnIds = [...(rec.notTxnIds ?? []), txnId];
    }
    return { kind: 'reply', reply: copy.checkNo(r.name) };
  }
  // Follow-up C1/C2: the bank payment is a part the person already told Stash about (this record or another of this friend's): the yes
  // links it to that part. Nothing is added to what is paid; the record stays as it is. (The link is kept as a payment the person
  // confirmed, via 'bank', so the silent relinking of text parts never moves it; it is held from every other question.)
  const told = toldPartFor(state, r.name, amountMinor, txnDay, txnId);
  if (told) {
    const before = undoCopy(told.rec, txnId);
    delete r.check;
    if (told.rec !== r) r.notTxnIds = [...(r.notTxnIds ?? []), txnId]; // settled as the other record's part: never asked about here again
    const part = told.rec.payments![told.index];
    part.txnId = txnId;
    part.via = 'bank';
    return {
      kind: 'reply', reply: copy.toldPartLinked({ name: told.rec.name, amount: part.minor, left: oweLeft(told.rec), currency: told.rec.currency }),
      undo: { kind: 'owe', oweId: told.rec.id, name: told.rec.name, what: 'paid', before },
    };
  }
  // Asked as a told part, but that part has been linked to another payment since: the yes cannot add anything (it would count the same
  // money twice). Nothing changes, and this payment is not asked about again.
  const askedAsTold = (state.outbox ?? []).some((m) => m.id === r.check?.msgId && m.text.includes('you told me about'));
  if (askedAsTold) {
    delete r.check;
    r.notTxnIds = [...(r.notTxnIds ?? []), txnId];
    return { kind: 'reply', reply: copy.toldPartLinked({ name: r.name, amount: amountMinor, left: oweLeft(r), currency: r.currency }) };
  }
  const before = undoCopy(r, txnId);
  delete r.check;
  // Review round 1, finding 1: a yes adds the bank amount to what is paid; the record closes only when the paid total reaches it all.
  const left = oweLeft(r);
  const amount = Math.min(left, amountMinor > 0 ? amountMinor : left);
  const day = state.txns.find((t) => t.id === txnId)?.date ?? ctx.snap.today;
  addPayment(r, { minor: amount, day, at: ctx.now.toISOString(), via: 'bank', txnId }, ctx.now);
  const undo: UndoChange = { kind: 'owe', oweId: r.id, name: r.name, what: 'paid', before };
  if (r.status !== 'paid') return { kind: 'reply', reply: copy.paidPart({ name: r.name, amount, left: oweLeft(r), currency: r.currency }), undo };
  r.paidTxnId = txnId;
  return { kind: 'reply', reply: copy.paidAll({ name: r.name, amount: r.amountMinor, ...(r.label ? { label: r.label } : {}), currency: r.currency }), undo };
}

function listTurn(state: UserState, ctx: OweCtx, people = false): OweTurnResult | null {
  const open = openOwes(state);
  // (Live, 3 Dec 2026: "do i owe anyone" from someone who never used the list went to a model. A question that names people is never
  // about bills: nobody is owed, and how to tell Stash when somebody is.)
  if (open.length === 0 && people && (state.owes ?? []).length === 0) return { kind: 'reply', reply: copy.nothingOwedYet() };
  // Owner test, 16 Nov 2026: with the last one just paid, "what do I owe" answered about bills and never said the list was empty.
  // Someone who has used the list is told it is empty; someone who never has still gets the bills answer (null, as before).
  if (open.length === 0) return (state.owes ?? []).length > 0 ? { kind: 'reply', reply: copy.nothingOwed() } : null;
  const currency = open[0].currency;
  const rows = open.map((r) => ({ name: r.name, leftMinor: oweLeft(r), ...(r.label ? { label: r.label } : {}), ...(r.payOn ? { payOn: r.payOn } : {}), ...(r.need ? { need: r.need } : {}) }));
  return { kind: 'reply', reply: copy.list(rows, currency, ctx.snap.today) };
}

function matching(state: UserState, name: string, label: string | undefined): OweRecord[] {
  return openOwes(state).filter((r) => sameName(r.name, name) && (!label || !r.label || shareWord(r.label, label)));
}

function paidTurn(state: UserState, s: Extract<OweSentence, { kind: 'paid' }>, ctx: OweCtx): OweTurnResult | null {
  let hits = matching(state, s.name, s.label);
  if (hits.length === 0) return null;
  if (hits.length > 1 && s.amountMinor !== undefined) {
    const exact = hits.filter((r) => oweLeft(r) === s.amountMinor);
    if (exact.length === 1) hits = exact;
  }
  if (hits.length > 1) return { kind: 'reply', reply: copy.which(hits[0].name, hits.map((r) => r.label ?? '')) };
  const r = hits[0];
  const left = oweLeft(r);
  const amount = s.amountMinor ?? left;
  if (amount <= 0 || amount > left) return { kind: 'reply', reply: copy.paidTooMuch({ name: r.name, left, currency: r.currency }) };
  // (N1, review round 2: an undo of "paid Jay" that took a waiting "Mark it done?" as this payment does not ask about it again)
  const before = undoCopy(r, r.check && r.check.amountMinor === amount ? r.check.txnId : undefined);
  // Review round 1, finding 1: the part is recorded with its day, so the bank payment it was is linked to it when it shows (never
  // asked about, never counted twice). A "Mark it done?" already waiting for this same amount is that payment: kept as a bank payment
  // the person confirmed (held, never moved by the relinking of text parts).
  const pending = r.check && r.check.amountMinor === amount ? r.check.txnId : undefined;
  delete r.check;
  addPayment(r, { minor: amount, day: ctx.snap.today, at: ctx.now.toISOString(), ...(pending ? { via: 'bank' as const, txnId: pending } : { via: 'text' as const }) }, ctx.now);
  if (state.flow?.type === 'owe' && state.flow.oweId === r.id) state.flow = undefined;
  const undo: UndoChange = { kind: 'owe', oweId: r.id, name: r.name, what: 'paid', before };
  if (oweLeft(r) > 0) return { kind: 'reply', reply: copy.paidPart({ name: r.name, amount, left: oweLeft(r), currency: r.currency }), undo };
  return { kind: 'reply', reply: copy.paidAll({ name: r.name, amount: r.amountMinor, ...(r.label ? { label: r.label } : {}), currency: r.currency }), undo };
}

function cancelTurn(state: UserState, s: Extract<OweSentence, { kind: 'cancel' }>, ctx: OweCtx): OweTurnResult | null {
  const hits = matching(state, s.name, s.label);
  // Hardening round 5 (rig R4-T3 OWE-4): nothing owed to that name at all: said plainly, never "I can't cancel or change anything".
  // (Something owed to them for another thing is left to be read as before.)
  if (hits.length === 0) return matching(state, s.name, undefined).length === 0 ? { kind: 'reply', reply: copy.nothingOwedTo(s.name) } : null;
  if (hits.length > 1) return { kind: 'reply', reply: copy.which(hits[0].name, hits.map((r) => r.label ?? '')).replace(/"paid /, '"cancel what I owe ') };
  const r = hits[0];
  const before = undoCopy(r);
  r.status = 'cancelled';
  r.closedAt = ctx.now.toISOString();
  delete r.check;
  if (state.flow?.type === 'owe' && state.flow.oweId === r.id) state.flow = undefined;
  return { kind: 'reply', reply: copy.cancelled({ name: r.name, amount: oweLeft(before), currency: r.currency }), undo: { kind: 'owe', oweId: r.id, name: r.name, what: 'cancel', before } };
}

// ---------------------------------------------------------------------------
// Undo (router.ts performUndo)
// ---------------------------------------------------------------------------

/** Puts an owe change back exactly (a new one is removed). The line to say, or null when the record has gone. */
export function undoOwe(state: UserState, ch: Extract<UndoChange, { kind: 'owe' }>): string | null {
  const list = state.owes ?? [];
  const i = list.findIndex((r) => r.id === ch.oweId);
  if (i < 0) return null;
  const now = list[i];
  if (state.flow?.type === 'owe' && state.flow.oweId === ch.oweId) state.flow = undefined;
  if (!ch.before) {
    list.splice(i, 1);
    if (ch.noOwesBefore && list.length === 0) delete state.owes;
    return copy.undone({ what: ch.what, name: now.name, amount: now.amountMinor, currency: now.currency, gone: true });
  }
  // (a yes that only linked a bank payment to a part already told: nothing paid changes, so the line says the link went)
  const linkOnly = ch.what === 'paid' && (now.paidMinor ?? 0) === (ch.before.paidMinor ?? 0) && now.status === ch.before.status;
  list[i] = structuredClone(ch.before);
  if (linkOnly) return copy.unlinked({ name: ch.before.name, left: oweLeft(ch.before), currency: ch.before.currency });
  return copy.undone({ what: ch.what, name: ch.before.name, amount: oweLeft(ch.before), currency: ch.before.currency, gone: false });
}

/** How an owe change is named for "Do you mean...?" and a named undo (router.ts describeChange). */
export function describeOwe(state: UserState, ch: Extract<UndoChange, { kind: 'owe' }>): ReturnType<typeof copy.changeName> {
  const now = (state.owes ?? []).find((r) => r.id === ch.oweId);
  const amount = ch.what === 'paid' && ch.before && now ? Math.max(0, (now.paidMinor ?? 0) - (ch.before.paidMinor ?? 0)) || oweLeft(ch.before)
    : ch.before ? oweLeft(ch.before) : now?.amountMinor ?? 0;
  return copy.changeName({ what: ch.what, name: ch.name, amount, currency: now?.currency ?? ch.before?.currency ?? 'GBP' });
}

// ---------------------------------------------------------------------------
// Messages Stash sends by itself (brain/urgent.ts): the reminder, and "Looks like you paid Jay £20. Mark it done?"
// ---------------------------------------------------------------------------

/**
 * The owe notes due now, oldest first. A bank payment out that matches an open record (engine/owe.ts bankPaymentFor) is noted on it and
 * asked about once ("Mark it done?": window only, no template; one such question open at a time). A reminder goes on its day, from
 * OWE_REMIND_FROM_MINUTES local time, once, unless a matching payment is being asked about. OWE_ENABLED unset: [] at once.
 */
export function oweUrgentDue(state: UserState, now: Date): UrgentNote[] {
  if (!oweOn() || !state.owes?.length) return [];
  const tz = timeZoneFor(state.profile);
  const today = toLocalIsoDay(now, tz);
  const open = openOwes(state);
  const held = new Set<string>();
  // Held by anything but a text part's link (those are settled again below, every time: review round 2, B1).
  for (const r of state.owes) {
    if (r.check?.txnId) held.add(r.check.txnId);
    if (r.paidTxnId) held.add(r.paidTxnId);
    for (const p of r.payments ?? []) if (p.txnId && p.via !== 'text') held.add(p.txnId);
  }
  // Review rounds 1 and 2: a part the person told Stash about takes the bank payment it was (never asked about): only a sure one (from
  // the day before the debt, the full first name), the nearest to the part's day, moving when a nearer one shows (engine/owe.ts).
  for (const r of state.owes) {
    if (r.status === 'cancelled' || !r.payments?.some((p) => p.via === 'text')) {
      for (const p of r.payments ?? []) if (p.via === 'text' && p.txnId) held.add(p.txnId); // a cancelled record keeps what it had
      continue;
    }
    for (const [i, txnId] of textPartLinks(r, state.txns, held)) {
      if (txnId) { r.payments![i].txnId = txnId; held.add(txnId); } else delete r.payments![i].txnId;
    }
  }
  for (const r of open) {
    if (r.check) continue;
    const t = bankPaymentFor(r, state.txns, { today, heldByOthers: held });
    if (t) { r.check = { txnId: t.id, amountMinor: -t.amount }; held.add(t.id); }
  }
  const out: UrgentNote[] = [];
  const waiting = open.some((r) => r.check?.askedAt && now.getTime() - Date.parse(r.check.askedAt) <= OWE_CHECK_ANSWER_MS);
  const ask = waiting ? undefined : open.find((r) => r.check && !r.check.askedAt);
  if (ask?.check) {
    const check = ask.check;
    // Follow-up C1: a payment that may be a part they already told Stash about is asked about as that part ("Was that the £10 you told
    // me about today?"), never as a new payment.
    const txnDay = state.txns.find((t) => t.id === check.txnId)?.date ?? today;
    const told = toldPartFor(state, ask.name, check.amountMinor, txnDay, check.txnId);
    const text = told
      ? copy.toldPartAsk({ name: ask.name, amount: check.amountMinor, currency: ask.currency, toldDay: told.rec.payments![told.index].day, today })
      : copy.checkAsk({ name: ask.name, amount: check.amountMinor, currency: ask.currency });
    out.push({
      kind: 'question', text, template: null,
      sent: (m) => { check.askedAt = now.toISOString(); check.msgId = m.id; },
    });
  }
  const afterHour = localMinutes(now, tz) >= OWE_REMIND_FROM_MINUTES;
  for (const r of open) {
    // Held only while "Mark it done?" has been ASKED and may still be answered (review round 1, finding 2: one that cannot go yet,
    // outside the window, never holds the reminder back).
    const checking = !!r.check?.askedAt && now.getTime() - Date.parse(r.check.askedAt) <= OWE_CHECK_ANSWER_MS;
    if (!r.remindOn || r.remindedAt || checking || r.remindOn > today || (r.remindOn === today && !afterHour)) continue;
    const left = oweLeft(r);
    out.push({
      kind: 'owe_reminder', text: copy.reminder({ name: r.name, amount: left, currency: r.currency }),
      template: oweReminderTemplate({ name: r.name, amount: pageAmount(left, r.currency) }),
      sent: () => { r.remindedAt = now.toISOString(); },
    });
  }
  return out;
}

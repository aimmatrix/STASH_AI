// Say it how you like (owner, 20 Nov 2026: "it can't pick up intent… certain actions it doesn't even perform when it should").
//
// Every action Stash can take reads ONE way of saying it: "send £20 to Jay", "request £20 from Jay", "split £60 with Jay",
// "save £700 for a new phone", "add £20 to holiday", "spent £12 on lunch", "undo", "daily on", "pause". People do not type those. A probe of
// 190 everyday wordings (rules only, no model) found three kinds of failure:
//   - Stash knew what was meant and still made them retype it ("can you send £20 to Jay please" -> 'To pay Jay, say "send £20 to Jay"');
//   - the wrong thing happened ("ask Jay for £20", "charge Jay £20", "me and Jay split £60" were LOGGED AS SPENDING; "save Jay's bank
//     details" opened a savings goal; "track £40 petrol" logged £40 "on track");
//   - nothing happened ("top up holiday by 20", "remove that spend", "stop messaging me for a week", "send me my payment link").
//
// This step reads the everyday wording and rewrites it, word for word from what they typed, into the one sentence that action already
// understands, BEFORE any handler reads the text. The handlers, their limits and their questions are untouched.
//
// SAFETY (each has a test, test/actionWords.spec.ts):
//  1. Rules only. No model is called, nothing is guessed: every amount, name, label and goal in the sentence is one they typed (an
//     amount is the same figure; "a tenner" is £10, "twenty quid" £20).
//  2. A rewrite is kept only when the handler it is for reads the new sentence as exactly that action (readSendSentence, readWhen,
//     parseRequestAsk, parseSplitWords, parseRules, parseCorrection). Anything else: null, and the text is read exactly as before.
//  3. Nothing moves, starts or saves without the step it always had: a send still gets its read-back and needs a bare YES, then the
//     person approves it in their own bank; a split asks "Shall I save it?"; a goal asks "Yes, start it"; a request makes a link they
//     choose to share. Money between their OWN accounts ("transfer £30 from current to savings") is never rewritten.
//  4. Never a negation, a question about what would happen, or someone else's words ("don't send Jay £20", "what if I paid Jay £20",
//     "my wife said pay Jay £20"): read as before.
//  5. A name that is one of their goals, banks or accounts is never a person to pay or ask ("send £20 to holiday" is not rewritten).
import type { CurrencyCode, Goal, IsoDay, Pence, UserState } from '../types';
import { currentCurrency, formatExact } from '../money';
import { normaliseText, parseCorrection, parseRules } from './rules';
import { readSendSentence } from './sendMoneyTurn';
import { readWhen } from './sendWhen';
import { parseRequestAsk } from './requestTurn';
import { hasOpenOwedBy, parseRemindAsk } from './remindTurn';
import { parseSplitWords, splitOn } from './splitTurn';
import { resolveGoal } from './goalResolve';
import { notARequest } from './speechAct';
import { hasBankDetails } from './prompt';
import { requestsOn, sendLaterOn, sendMoneyOn } from '../features';
import { accountNamesOf } from './commands';
import { timeZoneFor } from '../bank/countries';

export type ActionKind =
  | 'send' | 'send_ask' | 'request' | 'split' | 'goal' | 'goal_add' | 'log' | 'undo' | 'daily_on' | 'daily_off' | 'pause' | 'resume'
  | 'pay_qr' | 'payees' | 'budget' | 'payee_add' | 'payee_remove' | 'wrong';

export interface ActionRewrite {
  kind: ActionKind;
  /** The sentence the action's own handler reads. For 'send_ask' (a person named, no amount): empty; `name` is set. */
  sentence: string;
  /** 'send_ask' only: the person to ask the amount for, as typed (title case). */
  name?: string;
}

/** Words before the ask that change nothing ("hey stash can you…", "I need to…", "could you please…"). Taken off up to four times. */
const LEAD = new RegExp('^(?:'
  + '(?:hey|hi|hiya|hello|yo|oi|ok|okay|k|so|right|alright|um|erm|oh|ah|stash|please|pls|plz|just|quickly|quick|also|and|then|mate|bro)\\s+'
  + '|(?:can|could|would|will|cn) (?:you|u|ya)(?: please| pls| plz| just| quickly)?\\s+'
  + '|(?:i need you to|i want you to|i\'?d like you to|id like you to|i need to|i want to|i wanna|i\'?d like to|id like to|i have to|i\'?ve got to|ive got to|i gotta|gotta|help me|let me|lets|let\'?s|i\'?m trying to|im trying to|go ahead and|go on and|i\'?m gonna|im gonna|can i|could i)\\s+'
  + ')');
/** Words after the ask that change nothing. */
const TAIL = /\s+(?:please|pls|plz|thanks|thank you|thank u|thx|ta|cheers|for me|now|asap|real quick|quickly|mate|bro|x+|lol|right now|when you can|if you can|if u can|tysm|today please)$/;

const WORD_NUMS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13,
  fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const WORD_NUM = `(?:(?:a |one )?hundred(?: and)?(?: (?:${Object.keys(WORD_NUMS).join('|')}))?|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?|${Object.keys(WORD_NUMS).join('|')})`;

/** One amount as people type it: '£20', '20', '20 quid', '£5.50', 'a tenner', 'twenty pounds'. Never a range or two figures. */
const AMT = `(?:the |a )?(?:[£₦$€] ?\\d[\\d,]*(?:\\.\\d{1,2})?|\\d[\\d,]*(?:\\.\\d{1,2})?(?: ?(?:quid|pounds?|gbp|naira|bucks|dollars?))?|tenner|fiver|score|${WORD_NUM} (?:quid|pounds?|bucks))`;
/** A person: one or two words of letters. The send and request readers check it again (never "me", "savings", "rent", a bank…). */
const NAME = "([a-z][a-z'-]{0,23}(?: (?!(?:a|an|the|some|back|for|to|on|at|in|by|from|off|me)\\b)[a-z][a-z'-]{0,23})?)";
/** One or more people ("Jay", "Jay and Sam", "Jay, Sam and Priya"). The split reader checks each. */
const NAMES = "([a-z][a-z'-]{0,23}(?:(?:, | and | & |,)[a-z][a-z'-]{0,23}){0,5})";
/** A thing it was for or on: up to four words, no figure. */
const LABEL = "([a-z][a-z'&-]*(?: [a-z][a-z'&-]*){0,3})";
/** When a spend was ("last night"): kept as typed, the rules date it. */
const DAY = '(?: (today|yesterday|last night|this morning|earlier|earlier today|tonight|this afternoon|this evening))?';

/** The figure of one AMT token, in minor units, or null. */
export function amountWords(token: string): Pence | null {
  const t = token.trim().replace(/^(?:the|a) /, '');
  if (t === 'tenner') return 1000;
  if (t === 'fiver') return 500;
  if (t === 'score') return 2000;
  const words = /^(.+?) (?:quid|pounds?|bucks)$/.exec(t);
  const spoken = words && !/\d/.test(words[1]) ? wordsToNumber(words[1]) : null;
  if (spoken !== null) return spoken * 100;
  const n = /^[£₦$€]? ?(\d[\d,]*(?:\.\d{1,2})?)(?: ?(?:quid|pounds?|gbp|naira|bucks|dollars?))?$/.exec(t);
  if (!n) return null;
  if (n[1].includes(',') && !/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(n[1])) return null; // ('2,50' is unclear: never 250)
  const value = Math.round(Number(n[1].replace(/,/g, '')) * 100);
  return value > 0 ? value : null;
}

/**
 * The figure of one AMT token, only when it is in the account's own currency: '₦5,000' or '\$20' on a pound account is never rewritten
 * into pounds (the handlers' own foreign-money line answers it, exactly as before). A bare figure is the account's currency.
 */
function ownAmount(token: string): Pence | null {
  const t = token.trim();
  const mine = currentCurrency();
  const said: CurrencyCode | null = /£|\b(?:quid|pounds?|gbp|tenner|fiver|score)\b/.test(t) ? 'GBP'
    : /₦|\bnaira\b/.test(t) ? 'NGN'
      : /[$]|\b(?:bucks|dollars?)\b/.test(t) ? (mine === 'CAD' ? 'CAD' : 'USD')
        : /€/.test(t) ? 'EUR' as CurrencyCode : null;
  if (said !== null && said !== mine) return null;
  return amountWords(t);
}

function wordsToNumber(words: string): number | null {
  const parts = words.replace(/-/g, ' ').replace(/\band\b/g, ' ').split(/\s+/).filter(Boolean);
  let total = 0;
  let current = 0;
  for (const w of parts) {
    if (w === 'a') continue;
    if (w === 'hundred') { current = (current || 1) * 100; continue; }
    const v = WORD_NUMS[w];
    if (v === undefined) return null;
    current += v;
  }
  total += current;
  return total > 0 ? total : null;
}

const titled = (s: string): string => s.split(' ').map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w)).join(' ');

/** Lower case, no end punctuation, the lead and tail words taken off. */
function tidy(raw: string): string {
  let t = normaliseText(raw).replace(/[?!.]+$/, '').trim();
  for (let i = 0; i < 4; i++) {
    const next = t.replace(LEAD, '').replace(TAIL, '').trim();
    if (next === t) break;
    t = next;
  }
  return t;
}

interface Ctx {
  state: UserState;
  now: Date;
  today: IsoDay;
}

/** Their goals, banks and accounts, each in the tidy form: never a person to pay or ask. */
/** Conversation memory (brain/carryOn.ts): the same names, for its own check. */
export function ownGoalAndAccountNames(state: UserState): Set<string> { return ownNames(state); }

function ownNames(state: UserState): Set<string> {
  const out = new Set<string>();
  for (const g of state.goals) out.add(normaliseText(g.name).trim());
  try {
    for (const n of accountNamesOf(state)) out.add(normaliseText(n).trim());
  } catch { /* an odd bank record: no account names, the goals still count */ }
  return out;
}

function openGoals(state: UserState): Goal[] {
  return state.goals.filter((g) => g.status === 'active' || g.status === 'paused');
}

// ---- send ----------------------------------------------------------------------------------------------------------------------------

const SEND_VERB = '(?:send|transfer|pay|give|wire|bung|ping|zap)(?: over| across)?';
/** "for pizza", "tomorrow", "for pizza on friday": what may follow a send. */
// (Action words gaps, 20 Nov 2026: "at the end of the month" and "over the weekend" too; brain/sendWhen.ts reads each.)
const SEND_REST = '((?: (?:for|towards) [a-z][^£₦$€\\d]{0,40}?)?(?: (?:(?:at )?(?:the )?end of (?:the |this )?month|over the weekend|tomorrow|today|tonight|on [a-z0-9 ]{2,20}|at [a-z0-9: ]{1,12}|next [a-z]{3,9}|this [a-z]{3,9}|in \\d{1,2} (?:hours?|days?|mins?|minutes?|weeks?)))*)';
const SEND_NAME_AMT = new RegExp(`^${SEND_VERB} ${NAME} (${AMT})(?: back)?${SEND_REST}$`);
const SEND_AMT_NAME = new RegExp(`^${SEND_VERB} (${AMT}) (?:over )?to ${NAME}${SEND_REST}$`);
const PAY_BACK = new RegExp(`^pay (?:back )?${NAME}(?: back)? (${AMT})(?: back)?${SEND_REST}$`);
const OWE_PAY = new RegExp(`^i owe ${NAME} (${AMT})(?: for ([a-z][a-z' ]{1,30}?))?(?:,| and| so)? (?:(?:can|could) (?:you|u) |please |pls |just )?(?:pay|send|transfer)(?: (?:him|her|them|it|that))?(?: (?:back|over))?$`);
const SCHEDULE = new RegExp(`^(?:schedule|book|set up|setup) (?:a (?:payment|transfer) of )?(${AMT}) (?:to|for) ${NAME}${SEND_REST}$`);
/** A person named and no amount: "send money to Jay", "send Jay some money", "pay Jay", "transfer money to Jay", "transfer to Jay". */
const SEND_NO_AMOUNT = new RegExp(`^(?:(?:send|transfer|give|wire) (?:some )?(?:money|cash|funds) (?:over )?to ${NAME}|(?:send|transfer|wire) (?:over )?to ${NAME}|(?:send|transfer|give) ${NAME} (?:some )?(?:money|cash)|pay ${NAME}(?: back)?)$`);

function sendRewrite(t: string, c: Ctx, own: Set<string>): ActionRewrite | null {
  if (!sendMoneyOn() || /\bfrom\b/.test(t)) return null; // (from one of their accounts to another: never a send to a person, rule 3)
  let m: RegExpExecArray | null;
  let name: string | undefined;
  let amountTok: string | undefined;
  let rest = '';
  let back = false;
  if ((m = SEND_AMT_NAME.exec(t))) { amountTok = m[1]; name = m[2]; rest = m[3] ?? ''; }
  else if ((m = PAY_BACK.exec(t)) && /^pay /.test(t) && /\bback\b/.test(t)) { name = m[1]; amountTok = m[2]; rest = m[3] ?? ''; back = true; }
  else if ((m = SEND_NAME_AMT.exec(t))) { name = m[1]; amountTok = m[2]; rest = m[3] ?? ''; }
  else if ((m = OWE_PAY.exec(t))) { name = m[1]; amountTok = m[2]; rest = m[3] ? ` for ${m[3].trim()}` : ''; }
  else if ((m = SCHEDULE.exec(t)) && sendLaterOn()) { amountTok = m[1]; name = m[2]; rest = m[3] ?? ''; }
  if (!name || !amountTok) {
    const ask = SEND_NO_AMOUNT.exec(t);
    const who = ask ? (ask[1] ?? ask[2] ?? ask[3]) : undefined;
    if (!who || own.has(who)) return null;
    // (The send reader decides what is a person: "send money to savings", "pay rent" are not.)
    const probe = readSendSentence(`send £1 to ${who}`);
    return probe ? { kind: 'send_ask', sentence: '', name: probe.name } : null;
  }
  if (own.has(name.trim())) return null;
  const minor = ownAmount(amountTok);
  if (minor === null) return null;
  const amount = formatExact(minor);
  const sentence = back && !rest.trim() ? `pay ${name} back ${amount}` : `send ${amount} to ${name}${rest}`;
  const read = readSendSentence(sentence);
  if (read && read.amountMinor === minor) return { kind: 'send', sentence };
  // A time on the end ("tomorrow", "on friday"): the send-later reader takes the time off and reads the rest as a send.
  if (sendLaterOn() && rest.trim()) {
    const when = readWhen(sentence, c.now, timeZoneFor(c.state.profile), (r) => !!readSendSentence(r));
    if (when) return { kind: 'send', sentence };
  }
  return null;
}

// ---- request -------------------------------------------------------------------------------------------------------------------------

const FOR_LABEL = "(?: (?:for|towards) ([a-z][a-z' &-]{0,30}?))?";
const REQUEST_SHAPES: RegExp[] = [
  // "ask Jay for £20 (for tickets)", "ask Jay for £20 back"
  new RegExp(`^ask ${NAME} for (${AMT})(?: back)?${FOR_LABEL}$`),
  // "get £20 off Jay", "get £20 back from Jay", "collect £20 from Jay"
  new RegExp(`^(?:get|grab|collect|claim) (${AMT})(?: back)? (?:off|from) ${NAME}${FOR_LABEL}$`),
  // "charge Jay £20 for tickets", "bill Jay £20"
  new RegExp(`^(?:charge|bill|invoice) ${NAME} (${AMT})${FOR_LABEL}$`),
  // "ask Jay to pay me 20", "tell Jay to send me £20 back", "i need Jay to pay me back £20", "get Jay to pay me £20"
  new RegExp(`^(?:ask|tell|get|make|remind|i need|i want|need|want) ${NAME} to (?:pay|send|give|transfer) me(?: back)? (${AMT})(?: back)?${FOR_LABEL}$`),
  // "send Jay a request for £20", "send Jay a payment request for 20 for tickets"
  new RegExp(`^(?:send|make|create|give) ${NAME} a (?:payment |pay |money )?request (?:for|of) (${AMT})${FOR_LABEL}$`),
  // "send a request to Jay for 20", "send a payment request to Jay for £20"
  new RegExp(`^(?:send|make|create) a (?:payment |pay |money )?request to ${NAME} (?:for|of) (${AMT})${FOR_LABEL}$`),
  // "request 20 from Jay" (a bare figure the request reader does not take)
  new RegExp(`^request (${AMT}) (?:off|from) ${NAME}${FOR_LABEL}$`),
];
/** "Jay owes me £20 (for tickets), can you request it / chase it / ask for it". */
const OWES_REQUEST = new RegExp(`^${NAME} owes me (${AMT})${FOR_LABEL}(?:,| and| so)? (?:(?:can|could) (?:you|u) |please |pls )?(?:request|chase|ask (?:him|her|them) for|ask for|get|claim)(?: (?:it|that|them|him|her))?(?: (?:back|off (?:him|her|them)))?$`);
/** A person, no amount: "request money from Jay", "ask Jay for money", "ask Jay to pay me back". */
const REQUEST_NO_AMOUNT = new RegExp(`^(?:request (?:money|payment|the money|it) (?:from|off) ${NAME}|ask ${NAME} for (?:money|the money|payment|it back)|ask ${NAME} to pay me(?: back)?|(?:send|make) ${NAME} a (?:payment |pay |money )?request)$`);

function requestRewrite(t: string, own: Set<string>): ActionRewrite | null {
  if (!requestsOn() || !splitOn()) return null;
  const build = (name: string, amountTok: string | undefined, label: string | undefined): ActionRewrite | null => {
    if (own.has(name.trim())) return null;
    const minor = amountTok ? ownAmount(amountTok) : null;
    if (amountTok && minor === null) return null;
    const sentence = minor !== null
      ? `request ${formatExact(minor)} from ${name}${label ? ` for ${label.trim()}` : ''}`
      : `create a request from ${name}`;
    const read = parseRequestAsk(sentence, 'GBP');
    if (read?.kind !== 'create' || (minor !== null && read.amountMinor !== minor)) return null;
    return { kind: 'request', sentence };
  };
  for (const re of REQUEST_SHAPES) {
    const m = re.exec(t);
    if (!m) continue;
    // (Each shape has the name and the amount in either order: the amount is the group the money reader takes.)
    const [a, b] = [m[1], m[2]];
    const aIsAmount = ownAmount(a) !== null;
    return build(aIsAmount ? b : a, aIsAmount ? a : b, m[3]);
  }
  const owes = OWES_REQUEST.exec(t);
  if (owes) return build(owes[1], owes[2], owes[3]);
  const none = REQUEST_NO_AMOUNT.exec(t);
  const who = none ? (none[1] ?? none[2] ?? none[3] ?? none[4]) : undefined;
  return who ? build(who, undefined, undefined) : null;
}

// ---- split ---------------------------------------------------------------------------------------------------------------------------

const SPLIT_SHAPES: { re: RegExp; names: number; amount: number; label?: number }[] = [
  // "me and Jay split £60", "Jay and I are splitting the £60 dinner", "jay and i shared a £60 dinner"
  { re: new RegExp(`^(?:me and ${NAMES}|${NAMES} and (?:me|i)) (?:split|are splitting|shared|are sharing|went halves on|are going halves on)(?: a| the)? (${AMT})(?: ${LABEL})?$`), names: -1, amount: 3, label: 4 },
  // "share the £60 bill with Jay", "divide £60 between me and Jay"
  { re: new RegExp(`^(?:share|divide|split) (?:the |a |this |my )?(${AMT})(?: (?:bill|cost|meal|tab))?(?: ${LABEL})? (?:with|between) (?:me and )?${NAMES}$`), names: 3, amount: 1, label: 2 },
  // "split the bill with Jay, it was £60", "split dinner with Jay and Sam it came to £90"
  { re: new RegExp(`^(?:split|share|divide) (?:the |a |this |my )?(?:${LABEL} )?(?:bill |cost |tab )?with ${NAMES}(?: -)? (?:it was|it's|its|was|which was|that was|it came to|came to|of|for|total|total was) (${AMT})$`), names: 2, amount: 3, label: 1 },
];

function splitRewrite(t: string, own: Set<string>): ActionRewrite | null {
  if (!splitOn()) return null;
  for (const s of SPLIT_SHAPES) {
    const m = s.re.exec(t);
    if (!m) continue;
    const names = s.names === -1 ? (m[1] ?? m[2]) : m[s.names];
    const minor = ownAmount(m[s.amount]);
    if (!names || minor === null) continue;
    const label = s.label !== undefined ? m[s.label]?.replace(/^(?:bill|cost|tab)$/, '').trim() : undefined;
    if (names.split(/, | and | & |,/).some((n) => own.has(n.trim()))) continue;
    const sentence = `split ${formatExact(minor)}${label ? ` ${label}` : ''} with ${names}`;
    const read = parseSplitWords(sentence);
    if (read?.kind !== 'new' || read.totalMinor !== minor || !read.names?.length) continue;
    return { kind: 'split', sentence };
  }
  return null;
}

// ---- goals ---------------------------------------------------------------------------------------------------------------------------

const GOAL_WORD = '(?:savings? )?(?:goal|pot|fund|jar|target|savings)';
const GOAL_SHAPES: RegExp[] = [
  // "set up a savings pot for christmas £300", "make a goal for a new phone £700", "create a £300 pot for christmas"
  new RegExp(`^(?:set up|setup|start|create|make|open|add|begin|new)(?: me)?(?: a| an)?(?: new)?(?: (${AMT}))? ${GOAL_WORD} (?:for|called|named) ${LABEL}(?: (${AMT}))?(?: by ([a-z0-9 ]{3,20}))?$`),
  // "put money aside for a trip", "put £300 away for christmas", "start putting money aside for a car"
  new RegExp(`^(?:start )?(?:put|putting|set|setting|stick|keep) (?:some )?(?:money|cash|(${AMT})) (?:aside|away|by) (?:for|towards) ${LABEL}(?: (${AMT}))?(?: by ([a-z0-9 ]{3,20}))?$`),
  // "start saving for a car", "i wanna save up for a trip"
  new RegExp(`^(?:start|begin) saving(?: up)?(?: (${AMT}))? (?:for|towards) ${LABEL}(?: (${AMT}))?(?: by ([a-z0-9 ]{3,20}))?$`),
];

function goalRewrite(t: string, c: Ctx): ActionRewrite | null {
  // (Money into a goal they already have is never a new goal. A sure goal reading may still be taken by an earlier step, "set up … £300"
  // read as "make that £300": the plain sentence is always the goal's own.)
  const before = parseRules(t, { today: c.today });
  if (before.confidence >= 0.7 && before.intent.type === 'goal_add_money') return null;
  for (const re of GOAL_SHAPES) {
    const m = re.exec(t);
    if (!m) continue;
    const amountTok = m[1] ?? m[3];
    const label = m[2]?.replace(/^(?:a|an|the|my) /, '').trim();
    if (!label) continue;
    const minor = amountTok ? ownAmount(amountTok) : null;
    if (amountTok && minor === null) continue;
    const by = m[4] ? ` by ${m[4].trim()}` : '';
    const sentence = minor !== null ? `save ${formatExact(minor)} for ${label}${by}` : `I want to save for ${label}${by}`;
    const read = parseRules(sentence, { today: c.today });
    if (read.intent.type !== 'set_goal' || read.confidence < 0.7) continue;
    if (minor !== null && read.intent.target !== minor) continue;
    return { kind: 'goal', sentence };
  }
  return null;
}

/** A goal's name in a top-up: never "by" or "with" as a word of it ("top up holiday by 20" is Holiday). */
const GOAL_LABEL = "([a-z][a-z'&-]*(?: (?!(?:by|with)\\b)[a-z][a-z'&-]*){0,3})";
const GOAL_ADD_SHAPES: { re: RegExp; goal: number; amount: number }[] = [
  // "top up holiday by 20", "top up my holiday pot with £20", "top up holiday £20"
  { re: new RegExp(`^top up (?:my |the )?${GOAL_LABEL}(?: goal| pot| fund| savings)?(?: (?:by|with))? (${AMT})$`), goal: 1, amount: 2 },
  // "i saved £20 for the holiday", "just put £20 towards holiday", "i've added 20 to the holiday pot"
  { re: new RegExp(`^(?:i |i've |ive |i have )?(?:just )?(?:saved|put|added|moved|stuck|chucked|popped|set aside) (${AMT}) (?:for|towards|into|in|to|on) (?:the |my )?${GOAL_LABEL}(?: goal| pot| fund| savings)?$`), goal: 2, amount: 1 },
];

function goalAddRewrite(t: string, c: Ctx): ActionRewrite | null {
  const open = openGoals(c.state);
  if (open.length === 0) return null;
  for (const s of GOAL_ADD_SHAPES) {
    const m = s.re.exec(t);
    if (!m) continue;
    const minor = ownAmount(m[s.amount]);
    const match = resolveGoal(open, m[s.goal]);
    // (Their goal by its WHOLE name only: a near name, "italy" for Italy holiday, keeps its own "Add £20 to Italy holiday? Reply yes".)
    if (minor === null || match.kind !== 'one' || normaliseText(match.goal.name).trim() !== normaliseText(m[s.goal]).trim()) continue;
    const sentence = `add ${formatExact(minor)} to ${match.goal.name.toLowerCase()}`;
    const read = parseRules(sentence, { today: c.today });
    if (read.intent.type !== 'goal_add_money' || read.intent.amount !== minor) continue;
    return { kind: 'goal_add', sentence };
  }
  return null;
}

// ---- logging a spend ------------------------------------------------------------------------------------------------------------------

const LOG_VERB = '(?:track|tracked|record|recorded|log|logged|add|note|noted|jot down|jotted down|put down|write down|enter|stick down|mark down)';
const LOG_SHAPES: { re: RegExp; amount: number; label: number; day?: number }[] = [
  // "track £40 petrol", "add 12 for lunch", "record 5.50 coffee", "log a £12 lunch"
  { re: new RegExp(`^${LOG_VERB}(?: a| an)? (${AMT})(?: (?:for|on))? ${LABEL}${DAY}$`), amount: 1, label: 2, day: 3 },
  // "log lunch 12", "record coffee 5.50", "add lunch for 12"
  { re: new RegExp(`^${LOG_VERB} ${LABEL}(?: (?:for|of|at))? (${AMT})${DAY}$`), amount: 2, label: 1, day: 3 },
  // "grabbed lunch for 12", "got a coffee for 3.50 this morning"
  { re: new RegExp(`^(?:grabbed|got|bought|had|picked up|treated myself to)(?: a| an| some| me a| myself a)? ${LABEL} for (${AMT})${DAY}$`), amount: 2, label: 1, day: 3 },
  // "blew 30 on drinks last night", "dropped £12 on lunch", "splashed out £50 on shoes"
  { re: new RegExp(`^(?:blew|dropped|splashed(?: out)?|wasted|burned|burnt|forked out|shelled out|threw|spunked|parted with)(?: out)? (${AMT}) (?:on|for) ${LABEL}${DAY}$`), amount: 1, label: 2, day: 3 },
];
/** "note that i spent 12 on food", "remember i paid £5 for parking": the spend inside. */
const NOTE_SPEND = /^(?:note|remember|record|log|jot down|write down)(?: that| down that| down)? (i (?:just )?(?:spent|paid|bought) .+)$/;

/** The doing words a spend may start with: when the rules took one as the label ("£40 on track"), the reading was wrong. */
const LOG_VERB_LABEL = /^(?:track|tracked|record|recorded|log|logged|add|added|note|noted|jotted|jot|put|write|enter|stick|mark|grabbed|got|bought|had|picked|blew|dropped|splashed|wasted|burned|burnt|forked|shelled|threw)\b/;

function logRewrite(t: string, c: Ctx, own: Set<string>): ActionRewrite | null {
  // "note that i spent 12 on food": the memory step would keep it as a note and log nothing; the spend inside is the action.
  const inner = NOTE_SPEND.exec(t)?.[1];
  if (inner) {
    const read = parseRules(inner, { today: c.today });
    if (read.intent.type === 'log_spend' && read.confidence >= 0.7 && !read.notSpend && !read.unsure) return { kind: 'log', sentence: inner };
  }
  // (A text the rules already read surely as something else, or as a spend with a real label, is theirs: "add £20 to holiday".)
  const before = parseRules(t, { today: c.today });
  const wrongLabel = before.intent.type === 'log_spend' && LOG_VERB_LABEL.test(before.intent.label ?? '');
  if (before.confidence >= 0.7 && before.intent.type !== 'unknown' && !wrongLabel) return null;
  const candidates: { sentence: string; minor: Pence }[] = [];
  for (const s of LOG_SHAPES) {
    const m = s.re.exec(t);
    if (!m) continue;
    const minor = ownAmount(m[s.amount]);
    const label = m[s.label]?.replace(/^(?:a|an|the|some|my) /, '').trim();
    if (!label || /^(?:to|into|in|towards|onto|from|off|back)\b/.test(label)) continue;
    // (Never their savings: "add 20 for holiday" with a Holiday goal is not spending on holiday.)
    if (minor === null || !label || own.has(label) || /\b(?:goal|pot|savings?|fund)\b/.test(label)) continue;
    const day = s.day !== undefined && m[s.day] ? ` ${m[s.day]}` : '';
    candidates.push({ sentence: `spent ${formatExact(minor)} on ${label}${day}`, minor });
  }
  for (const cand of candidates) {
    const read = parseRules(cand.sentence, { today: c.today });
    if (read.intent.type === 'log_spend' && read.intent.amount === cand.minor && read.confidence >= 0.7 && !read.notSpend && !read.unsure) {
      return { kind: 'log', sentence: cand.sentence };
    }
  }
  return null;
}

// ---- undo, morning texts, pause, pay QR, payees ---------------------------------------------------------------------------------------

const UNDO_SHAPES: RegExp[] = [
  /^(?:remove|delete|cancel|scrap|bin|drop|erase|get rid of|take off|take away|wipe)(?: that| the last| my last| this| last| the)? (?:spend|one|entry|log|thing|expense|item|purchase|spending)(?: i (?:just )?(?:added|logged|made|told you|sent|put in))?$/,
  /^(?:that|this)(?: one)? (?:was|is) wrong(?:,| so| -)? (?:take|get|remove|delete|scrap) (?:it|that)(?: off| out| away)?$/,
  /^(?:take|get) (?:that|it) off(?: please)?$/,
  /^(?:remove|delete|scrap) it$/,
];

const DAILY_ON = /^(?:text|message|msg|ping|update) me (?:every|each) (?:morning|day)(?: with .{1,40})?$|^(?:i want|i'?d like|send me|give me) (?:a )?(?:morning|daily) (?:texts?|messages?|updates?|summary|summaries|check ?ins?)$/;
const DAILY_OFF = /^(?:don'?t|do not|dont|stop|no more|quit|no need to) (?:text|messag|msg|ping|updat)\w* me (?:every|each) (?:morning|day)$|^(?:no more|i don'?t want|i dont want|stop (?:the|my|sending))? ?(?:morning|daily) (?:texts?|messages?|updates?|summaries)(?: please)?$/;
const PAUSE = /^(?:stop|quit) (?:texting|messaging|msging|messing|bothering) me (?:for (?:a |the )?(?:bit|while|week|few days|couple of days|couple days|day|weekend|month|now)|for now)$|^(?:take|have|need|i need|give me) (?:a break|some space|a bit of space|a breather)$|^leave me alone for (?:a bit|a while|now|a week|a few days)$|^(?:snooze|mute|silence) (?:you|this|stash|the messages|messages|notifications)(?: for .{1,20})?$/;
const RESUME = /^(?:you can |please )?(?:start|carry on|keep|go back to) (?:texting|messaging|msging) me(?: again)?$|^(?:unpause|un-pause|unmute|un-mute|unsnooze|wake up)$|^(?:i'?m back|im back|i am back)$/;
// (Not "how do people pay me back": the payee step answers that with the details they saved.)
const PAY_QR = /^(?:send|show|give|get) me (?:my )?(?:pay(?:ment)?|money|request) (?:link|page|code)$|^(?:my )?pay(?:ment)? link$/;
const PAYEES = /^(?:show|list|see|view|who are|check)?(?: me)? ?(?:my |all my |the )?(?:saved )?(?:people|contacts|recipients|payees|beneficiaries)(?: i can (?:pay|send (?:money )?to)| i'?ve saved| you have| saved)?$/;
/**
 * Action words gaps (20 Nov 2026): "who have i paid before", "who have i sent money to", "people i've paid": the people they have paid
 * through Stash are the saved payees. Only the whole question: "who did i pay the most", "who have i paid this week" are about spending.
 */
const WHO_PAID = /^(?:who|which people) (?:have i|did i|do i)(?: ever| already)? (?:paid|pay|sent money to|send money to|transferred money to|sent money)(?: before| already| in the past| so far| (?:through|with|using) (?:you|stash))?$|^(?:the )?(?:people|everyone|everybody) i(?:'?ve| have)? (?:paid|sent money to)(?: before| so far)?$/;

/**
 * Action words gaps (20 Nov 2026): "oops wrong amount", "that's the wrong amount", "i put the wrong price": the newest spend's amount is
 * wrong. Read as "that's wrong" (router.ts correct): the last thing logged comes off and Stash asks what it should be; with any doubt
 * about which one, it asks first, exactly as "that's wrong" does. Never while something is open (a read-back reads its own replies).
 */
const OOPS = '(?:(?:oops|whoops|oh|ah|argh|ugh|damn|sorry|my bad|no|nope),? )*';
const WRONG_AMOUNT = new RegExp(`^${OOPS}(?:(?:that'?s|that is|thats|it'?s|it is|its|that was|it was) )?(?:the |a )?wrong (?:amount|price|figure|number|total|sum)(?: sorry)?$`
  + `|^${OOPS}i (?:put|typed|entered|wrote|said|logged|added|gave you|put in|typed in) (?:in )?(?:the |a )?wrong (?:amount|price|figure|number|total)$`
  + `|^${OOPS}(?:the |that )?(?:amount|price|figure|number|total) (?:is|was|'?s) (?:wrong|incorrect|not right)$`);

/**
 * "set my weekly budget to £200", "lower my budget", "budget £50 a week on food": the weekly amount is worked out from pay and bills, so
 * no figure can be set. Read here only so the answer is an honest one (router.ts) instead of "To log one, say "£200 on weekly budget"".
 */
const BUDGET_SET = new RegExp('^(?:'
  + `(?:set|change|make|put|lower|reduce|raise|increase|cut|drop|adjust|update|edit|bring down|up|decrease)(?: my| the)? (?:weekly |monthly |daily )?(?:budget|weekly amount|spending limit|allowance)(?: (?:to|down to|up to|at|by|as|be) (?:${AMT})(?: (?:a|per) (?:week|month))?)?`
  + `|(?:make|set) (?:my |the )?(?:weekly |monthly )?(?:budget|weekly amount) (?:${AMT})(?: (?:a|per) (?:week|month))?`
  + `|(?:my )?(?:weekly )?budget (?:should be|is|to be|=) (?:${AMT})(?: (?:a|per) week)?`
  + `|(?:i want to )?spend (?:max|at most|no more than|less than|under|only) (?:${AMT}) (?:a|per) (?:week|month)`
  + `|(?:budget|cap|limit) (?:my )?${LABEL} (?:at|to) (?:${AMT}) (?:a|per) week`
  + `|budget (?:${AMT}) (?:a|per) week (?:on|for) ${LABEL}`
  + ')$');

/** "delete jay from payees", "take jay off my saved people": the remove-payee step's own sentence (it asks YES before removing). */
const PAYEE_REMOVE = new RegExp(`^(?:remove|delete|forget|take|drop|get rid of) ${NAME} (?:from|off) (?:my |the )?(?:payees|payee list|saved people|people i can pay|contacts|list)$`);
/** "add a payee", "save jay's bank details", "add jay as a payee": a person is saved the first time they are paid (router.ts says how). */
const PAYEE_ADD = /^(?:add|save|create|set up|new)(?: a| an| new)? (?:payee|contact|recipient|person to pay)$|^(?:save|store|keep|add) (?!(?:my|our|me|mine|your)\b)[a-z][a-z'-]{0,23}(?:'s| s)? (?:bank |account |payment )?details$|^add [a-z][a-z'-]{0,23} as (?:a )?(?:payee|contact|recipient)$/;

function smallRewrite(t: string, c: Ctx): ActionRewrite | null {
  if (BUDGET_SET.test(t)) return { kind: 'budget', sentence: '' };
  if (sendMoneyOn()) {
    const gone = PAYEE_REMOVE.exec(t);
    if (gone && !ownNames(c.state).has(gone[1])) return { kind: 'payee_remove', sentence: `remove ${gone[1]} from my payees` };
    if (PAYEE_ADD.test(t)) return { kind: 'payee_add', sentence: '' };
  }
  if (UNDO_SHAPES.some((re) => re.test(t)) && parseCorrection('undo', c.today)?.type === 'undo') return { kind: 'undo', sentence: 'undo' };
  if (DAILY_ON.test(t)) return { kind: 'daily_on', sentence: 'daily on' };
  if (DAILY_OFF.test(t)) return { kind: 'daily_off', sentence: 'daily off' };
  if (PAUSE.test(t) && !c.state.profile.paused) return { kind: 'pause', sentence: 'pause' };
  if (RESUME.test(t) && c.state.profile.paused) return { kind: 'resume', sentence: 'resume' };
  if (requestsOn() && splitOn() && PAY_QR.test(t) && parseRequestAsk('show my pay qr', 'GBP')?.kind === 'profile') return { kind: 'pay_qr', sentence: 'show my pay QR' };
  if (sendMoneyOn() && (PAYEES.test(t) || WHO_PAID.test(t)) && !/^(?:people|contacts)$/.test(t)) return { kind: 'payees', sentence: 'my payees' };
  if (WRONG_AMOUNT.test(t) && !c.state.flow && parseCorrection("that's wrong", c.today)?.type === 'wrong') return { kind: 'wrong', sentence: "that's wrong" };
  return null;
}

/**
 * The everyday wording of an action, rewritten into the one sentence that action reads (see the top of this file), or null: then the
 * text is read exactly as before. Pure: reads `state`, changes nothing.
 */
export function readActionWords(raw: string, c: Ctx): ActionRewrite | null {
  // FAIL-SAFE: this step only ever helps. Anything unexpected in it and the text is read exactly as before.
  try { return readActionWordsOnce(raw, c); } catch { return null; }
}

function readActionWordsOnce(raw: string, c: Ctx): ActionRewrite | null {
  if (typeof raw !== 'string' || !raw.trim() || raw.length > 160) return null;
  // (Bank details are read only by the send and payee steps, by rules.)
  if (hasBankDetails(raw) || /\n/.test(raw.trim())) return null;
  const said = normaliseText(raw).replace(/[?!.]+$/, '').trim();
  const t = tidy(raw);
  if (!t) return null;
  // A negation, a what-if or someone else's words ("don't send Jay £20", "what if I paid Jay £20", "my wife said pay Jay £20") change
  // nothing: only a "show me" may be read ("how do people pay me" is a question, and the pay QR is its answer).
  if (notARequest(raw)) {
    const show = smallRewrite(t, c);
    return show && (show.kind === 'pay_qr' || show.kind === 'payees') ? show : null;
  }
  const own = ownNames(c.state);
  // (A question mark on a spend or money into a goal is a question, never a log: "add 12 for lunch?" is read as before.)
  const asked = raw.includes('?');
  // (Open wordings, 20 Nov 2026: "remind Jay to pay me 20", "ask Jay to pay me back" while Jay already owes a share or a request: a
  // reminder of what is open (brain/remindTurn.ts), never a second request for the same money.)
  const remind = parseRemindAsk(raw);
  if (remind && hasOpenOwedBy(c.state, remind.name, c.now)) return null;
  const found = sendRewrite(t, c, own) ?? requestRewrite(t, own) ?? splitRewrite(t, own) ?? (asked ? null : goalAddRewrite(t, c))
    ?? goalRewrite(t, c) ?? (asked ? null : logRewrite(t, c, own)) ?? smallRewrite(t, c);
  if (!found) return null;
  // Already the sentence the handler reads: nothing to change.
  if (found.sentence && found.sentence.toLowerCase() === said) return null;
  return found;
}

// ---- the classifier's action sentence (router.ts dispatch) ----------------------------------------------------------------------------

/** Every amount the person typed, in minor units ("£20", "20", "20 quid", "a tenner", "twenty pounds"). */
export function typedAmounts(raw: string): Set<Pence> {
  const t = normaliseText(raw);
  const out = new Set<Pence>();
  for (const m of t.matchAll(new RegExp(`(?:^|[\\s(])(${AMT})(?=$|[\\s,.!?)])`, 'g'))) {
    const v = ownAmount(m[1]);
    if (v !== null) out.add(v);
  }
  return out;
}

/** Every word of `words` (two letters or more) is one the person typed. */
function typed(words: string, raw: string): boolean {
  const said = new Set(normaliseText(raw).split(/[^\p{L}\p{N}']+/u).filter(Boolean));
  const want = normaliseText(words).split(/[^\p{L}\p{N}']+/u).filter((w) => w.length > 1 && w !== 'and');
  return want.length > 0 && want.every((w) => said.has(w));
}

const MODEL_NEGATION = /\b(?:don'?t|dont|do not|never|not|no need|won'?t|wont|shouldn'?t|mustn'?t|stop|cancel|without)\b/;
const SAY_SEND = new RegExp(`^send (${AMT}) to ${NAME}(?: for ${LABEL})?$`);
const SAY_SEND_ASK = new RegExp(`^send money to ${NAME}$`);
const SAY_REQUEST = new RegExp(`^request (${AMT}) from ${NAME}(?: for ${LABEL})?$`);
const SAY_REQUEST_ASK = new RegExp(`^request money from ${NAME}$`);
const SAY_SPLIT = new RegExp(`^split (${AMT}) with ${NAMES}$`);

/**
 * The classifier's ACTIONS sentence (commandList.ts ACTIONS_FOR_PROMPT) for a text the rules could not read, checked in code: it must be
 * one of the shapes, every amount one the person typed (the same figure), every name and label words they typed, never a negation, a
 * what-if or someone else's words, never one of their own goals or accounts, and read by the action's own reader exactly as meant.
 * Null for anything else (the text is then handled as before). Pure.
 */
export function checkActionSay(say: unknown, raw: string, c: Ctx): ActionRewrite | null {
  try { return checkActionSayOnce(say, raw, c); } catch { return null; }
}

function checkActionSayOnce(say: unknown, raw: string, c: Ctx): ActionRewrite | null {
  if (typeof say !== 'string' || say.length > 200 || typeof raw !== 'string') return null;
  // (A model's reading is taken only from a plain ask: any negation word at all, and it is not, "don't sort jay out with 20 quid".)
  if (hasBankDetails(raw) || notARequest(raw) || MODEL_NEGATION.test(normaliseText(raw))) return null;
  const s = normaliseText(say).replace(/[?!.]+$/, '').trim();
  const own = ownNames(c.state);
  const amounts = typedAmounts(raw);
  const amountOk = (tok: string): Pence | null => { const v = ownAmount(tok); return v !== null && amounts.has(v) ? v : null; };
  if (s === 'show my pay qr' && requestsOn() && splitOn()) return { kind: 'pay_qr', sentence: 'show my pay QR' };
  if (s === 'my payees' && sendMoneyOn()) return { kind: 'payees', sentence: 'my payees' };
  let m: RegExpExecArray | null;
  if ((m = SAY_SEND.exec(s)) && sendMoneyOn()) {
    const minor = amountOk(m[1]);
    const name = m[2];
    const label = m[3];
    if (minor === null || !typed(name, raw) || own.has(name) || (label && !typed(label, raw)) || /\bfrom\b/.test(normaliseText(raw))) return null;
    const sentence = `send ${formatExact(minor)} to ${name}${label ? ` for ${label}` : ''}`;
    const read = readSendSentence(sentence);
    return read && read.amountMinor === minor ? { kind: 'send', sentence } : null;
  }
  if ((m = SAY_SEND_ASK.exec(s)) && sendMoneyOn()) {
    if (!typed(m[1], raw) || own.has(m[1]) || amounts.size > 0) return null;
    const probe = readSendSentence(`send £1 to ${m[1]}`);
    return probe ? { kind: 'send_ask', sentence: '', name: probe.name } : null;
  }
  if ((m = SAY_REQUEST.exec(s)) && requestsOn() && splitOn()) {
    const minor = amountOk(m[1]);
    const name = m[2];
    const label = m[3];
    if (minor === null || !typed(name, raw) || own.has(name) || (label && !typed(label, raw))) return null;
    const sentence = `request ${formatExact(minor)} from ${name}${label ? ` for ${label}` : ''}`;
    const read = parseRequestAsk(sentence, 'GBP');
    return read?.kind === 'create' && read.amountMinor === minor ? { kind: 'request', sentence } : null;
  }
  if ((m = SAY_REQUEST_ASK.exec(s)) && requestsOn() && splitOn()) {
    if (!typed(m[1], raw) || own.has(m[1]) || amounts.size > 0) return null;
    const sentence = `create a request from ${m[1]}`;
    return parseRequestAsk(sentence, 'GBP')?.kind === 'create' ? { kind: 'request', sentence } : null;
  }
  if ((m = SAY_SPLIT.exec(s)) && splitOn()) {
    const minor = amountOk(m[1]);
    const names = m[2];
    if (minor === null || !typed(names, raw) || names.split(/, | and | & |,/).some((n) => own.has(n.trim()))) return null;
    const sentence = `split ${formatExact(minor)} with ${names}`;
    const read = parseSplitWords(sentence);
    return read?.kind === 'new' && read.totalMinor === minor ? { kind: 'split', sentence } : null;
  }
  return null;
}

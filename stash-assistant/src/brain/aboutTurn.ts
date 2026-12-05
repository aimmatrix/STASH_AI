// Terra stress test (20 Nov 2026, FINDINGS.md section E): questions about Stash itself got "I only help with money" from the model ("is
// it free", "who made you"), the week's sum ("how much does it cost"), or the wrong helplines ("how do i speak to a human"). "im 15, can
// i use this" got "I cannot assist you further", "cancel my disney+" and "set my budget to 150 a week" were told Stash has no access.
// These are answered here, by rules on the whole text, with the real facts (copy/about.ts), before any open question or model:
//   "is it free" / "how much does it cost"        -> the free week, the price, or what they are on now (founder, subscribed)
//   "who made you"                                 -> STASH AI LTD, and the support address
//   "how do i speak to a human"                    -> support@stashai.co.uk
//   "how do i delete my account"                   -> DELETE MY DATA (brain/stop.ts asks to confirm; nothing is deleted here)
//   "im 15, can i use this" / "is there an age limit" -> 13 and over, a parent or guardian's okay under 18 (PRIVACY_POLICY.md section 9)
//   "cancel my disney+"                            -> the real reason (Stash only reads the bank) and where to cancel it
//   "set my budget to 150 a week"                  -> the real reason (worked out from money in and bills) and the goal that does it
// Rules only: nothing is saved, changed or sent to a model. FAIL-SAFE (a user's sentence): only a short text that is plainly one of
// these is taken; anything else goes where it always went. "it" questions ("is it free", "how much does it cost") are left alone right
// after Stash asked about a price, when "it" is the thing they are buying.
import type { Snapshot, UserState } from '../types';
import { normaliseText } from './rules';
import { priceForUser } from '../billing/price';
import { accessOf } from '../billing/subscription';
import { founderClock, trialPhase } from './trial';
import { trialDays } from '../copy/linking';
import { day, money } from '../copy/format';
import { timeZoneFor } from '../bank/countries';
import { toLocalIsoDay } from '../clock';
import { moneyMentions } from '../money';
import { privateModeOn } from '../lock/privateMode';
import { aboutCopy, ADULT_AGE, MIN_AGE } from '../copy/about';

const MAX_WORDS = 16;
const LEAD = /^(?:hey|hi|hello|ok|okay|so|um|erm|stash|quick question|just wondering|honestly|wait|sorry|but|and|also|btw|lol|right)\s+/;
const TAIL = /\s+(?:please|pls|plz|though|tho|then|lol|haha|mate|bro|thanks|thx|x+)$/;

const THING = String.raw`(?:it|this|stash|this app|the app|you|u|this service|the service)`;
const OWN_THING = String.raw`(?:stash|this app|the app|you|u|this service|the service|a subscription|the subscription|stash pro|pro|the membership)`;
const FREE = new RegExp([
  String.raw`^(?:is|r|are) ${THING} (?:actually |really |totally |completely )?free(?: to use)?$`,
  String.raw`^(?:do|will|would) i (?:have to|need to|ever have to) pay(?: (?:for|to use) ${THING})?(?: anything)?$`,
  String.raw`^(?:does|do|will) ${THING} cost (?:anything|money|me anything|extra)$`,
  String.raw`^is there (?:a |any )?(?:fee|charge|subscription|catch|cost)$`,
  String.raw`^(?:is|are) there (?:any )?(?:fees|charges|costs)$`,
].join('|'));
const PRICE = new RegExp([
  String.raw`^how much (?:is|does|do|will) ${THING}(?: cost| costs| charge| be)?(?: me)?(?: a month| per month| each month| monthly| to use| after the trial| after the free week)?$`,
  String.raw`^how much (?:is|does|do|will) ${OWN_THING}(?: cost| costs| be)?(?: me)?(?: a month| per month| each month| monthly)?$`,
  String.raw`^what(?:'s| is|s) the (?:price|cost|subscription|fee|monthly fee|monthly cost)(?: of (?:stash|this|it|the app))?$`,
  String.raw`^what does ${THING} cost(?: me)?(?: a month| per month)?$`,
  String.raw`^(?:price|pricing|prices|cost|costs|subscription price)$`,
].join('|'));
/** 3 Dec 2026: "what happens after 30 days" (a tester on the month free) got "I am here for your money, spending, bills, and goals." */
const FREE_DAYS = String.raw`(?:the |my |this )?(?:\d+ days?|\d+ day (?:trial|period)|a month|the month|(?:free )?(?:trial|week|month|period|days)|free \d+ days|free bit)`;
const AFTER_FREE = new RegExp([
  String.raw`^what happens (?:after|when|once) ${FREE_DAYS}(?: (?:ends?|is over|is up|are up|are over|runs? out|finish(?:es)?|is done))?$`,
  String.raw`^what happens (?:after|when) (?:it|that) (?:ends|runs out|is over|finishes)$`,
  String.raw`^(?:will|do|would) (?:you|u) (?:charge me|take (?:my )?money)(?: automatically)?(?: (?:after|when|once) ${FREE_DAYS}(?: ends?| is over| runs out)?)?$`,
  String.raw`^(?:will|do|would) i (?:get|be) charged(?: automatically)?(?: (?:after|when|once) ${FREE_DAYS}(?: ends?| is over| runs out)?)?$`,
  String.raw`^when (?:do|will|would) (?:i|you|u) (?:have to |need to |start to |start )?(?:pay|paying|charge me|get charged|be charged)$`,
  String.raw`^how long (?:is|does) ${FREE_DAYS}(?: last)?$`,
  String.raw`^how long (?:is (?:it|stash) free(?: for)?|do i get (?:it )?(?:for )?free(?: for)?)$`,
  String.raw`^when does ${FREE_DAYS} (?:end|run out|finish)$`,
].join('|'));
/** The "it" forms, which may be about something they are buying instead. */
const IT_FORM = /^(?:is it|how much (?:is|does|will) it|does it|what does it|will it|do i have to pay)\b/;

const WHO = new RegExp([
  String.raw`^who (?:made|built|created|makes|owns|runs|designed|programmed|developed) (?:you|u|stash|this|this app|the app|it)$`,
  String.raw`^(?:who is|whos|who's) behind (?:you|stash|this|this app)$`,
  String.raw`^what company (?:are you|is this|made you|is stash|owns stash|runs this)$`,
  String.raw`^(?:who are|whos|who's) (?:your|the) (?:makers|creators|owners|company|team)$`,
].join('|'));

const PEOPLE = String.raw`(?:a |an |some |the |real |actual |live )*(?:human|humans|person|people|someone|somebody|team|support|staff|agent|customer service|customer support|advisor|adviser)`;
const HUMAN = new RegExp([
  String.raw`^(?:how (?:do|can|could) i |can i |could i |i want to |i wanna |i need to |i'?d like to |id like to |let me |is it possible to )?(?:speak|talk|chat) (?:to|with) ${PEOPLE}(?: at stash| from stash| please)?$`,
  String.raw`^how (?:do|can|could) i (?:contact|reach|email|get hold of|get in touch with|complain to) (?:you|u|stash|support|the team|the stash team|someone|somebody|a human|a person|customer service)$`,
  String.raw`^(?:is there|can i get|can i have|do you have) (?:a |an |any )?(?:human|real person|support|support team|helpline|phone number|email|email address|contact)(?: i can (?:talk to|contact|email|call))?$`,
  String.raw`^(?:contact|customer|stash) (?:support|service|details|team|email)$`,
  String.raw`^(?:real person|human|talk to a human|speak to a human|human please|agent)$`,
  String.raw`^(?:i want|i need|get me|put me through to) (?:a |an )?(?:human|real person|person|agent)$`,
  String.raw`^how do i make a complaint$`,
].join('|'));

const DELETE = new RegExp([
  String.raw`^how (?:do|can|would) i (?:delete|close|remove|cancel|get rid of|deactivate|wipe) (?:my |the )?(?:stash )?(?:account|profile|data|everything|stash)$`,
  String.raw`^(?:can|could) (?:i|you) (?:delete|close|remove|deactivate) my (?:stash )?(?:account|profile)$`,
  String.raw`^(?:i want to|i wanna|i'?d like to|id like to|i need to) (?:delete|close|deactivate) my (?:stash )?(?:account|profile)$`,
  String.raw`^(?:delete|close|deactivate) (?:my )?(?:stash )?account$`,
].join('|'));

/** "im 15", "i'm 15 years old", "i am 16": their age. */
const AGE_SAID = /^(?:i'?m|im|i am) (?:only |just )?(\d{1,2})(?: years old| yrs old| yr old| year old| yo| y o)?(?:,| and| so| but)?\s*(.*)$/;
/** What may follow their age: a question about using Stash, or nothing. */
const AGE_ASK = /^(?:|can i (?:use|have|join|sign up (?:for|to)?|get) (?:this|it|stash|you|the app|this app)|is (?:that|it) (?:ok|okay|alright|allowed|fine)|am i (?:allowed|old enough|too young)(?: to use (?:this|it|stash))?|is that too young|will that be (?:ok|okay|a problem)|does that matter|does my age matter)$/;
const AGE_RULE = new RegExp([
  String.raw`^how old (?:do|must) (?:you|i) (?:have to|need to|got to|gotta)? ?be(?: to use (?:this|it|stash|the app))?$`,
  String.raw`^(?:is there|whats|what's|what is) (?:an |the )?(?:age limit|minimum age|age restriction)(?: for (?:this|stash|the app))?$`,
  String.raw`^am i (?:too young|old enough)(?: to use (?:this|it|stash))?$`,
  String.raw`^(?:can|do) (?:kids|children|teens|teenagers|under 18s|under eighteens) use (?:this|it|stash)$`,
].join('|'));

/** Subscriptions people pay for elsewhere, as typed (after normaliseText, which drops "+"), and how to name them. */
const SUBS: readonly [RegExp, string, string?][] = [
  [/^netflix$/, 'Netflix'], [/^disney(?: plus)?$/, 'Disney+'], [/^spotify(?: premium)?$/, 'Spotify'], [/^(?:amazon )?prime(?: video)?$|^amazon prime$/, 'Amazon Prime'],
  [/^apple music$/, 'Apple Music'], [/^apple tv(?: plus)?$/, 'Apple TV+'], [/^youtube (?:premium|music)$/, 'YouTube Premium'], [/^now ?tv$/, 'NOW'],
  [/^paramount(?: plus)?$/, 'Paramount+'], [/^audible$/, 'Audible'], [/^(?:xbox )?game ?pass$/, 'Game Pass'], [/^(?:playstation|ps) plus$/, 'PlayStation Plus'],
  [/^deliveroo plus$/, 'Deliveroo Plus'], [/^uber one$/, 'Uber One'], [/^icloud(?: storage| plus)?$/, 'iCloud'], [/^google one$/, 'Google One'],
  [/^chatgpt(?: plus)?$/, 'ChatGPT Plus'], [/^duolingo(?: plus| super| max)?$/, 'Duolingo'], [/^tinder(?: gold| plus)?$/, 'Tinder'], [/^hinge(?: plus)?$/, 'Hinge'],
  [/^bumble(?: premium)?$/, 'Bumble'], [/^crunchyroll$/, 'Crunchyroll'], [/^dazn$/, 'DAZN'], [/^sky(?: tv| sports)?$/, 'Sky'], [/^puregym$/, 'PureGym'],
  [/^the gym group$/, 'The Gym Group'], [/^(?:gym|the gym)(?: membership)?$/, 'your gym membership', 'with your gym directly'],
];
const CANCEL_SUB = /^(?:(?:can|could|will) (?:you|u) (?:please )?|please |pls |help me |how (?:do|can) i |i want to |i wanna |i need to )?cancel (?:my |the |our )?(.+?)(?: subscription| sub| membership| account| plan)?(?: for me)?$/;

/** "set my budget to 150 a week", "change my weekly amount to £150", "make my budget 150". */
const BUDGET_SET = /^(?:(?:can|could) (?:you|u) (?:please )?|please |pls |i want to |i wanna )?(?:set|change|make|put|lower|reduce|drop|raise|increase|up|cap|limit|move) (?:my |the )?(?:weekly |week'?s )?(?:budget|weekly amount|spending limit|spending money|spend limit|allowance)(?: for the week| each week| a week| per week)? (?:to |at |down to |up to )?(.+?)(?: a week| per week| each week| weekly| pw| a wk)?$/;

function plain(raw: string): string {
  let t = normaliseText(String(raw ?? '')).replace(/[?!.]+/g, ' ').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i++) t = t.replace(LEAD, '').replace(TAIL, '').trim();
  return t;
}

/** Stash's last message asked about a price or cost ("Tell me roughly what it costs"): "how much does it cost" is about that thing. */
function askedAboutAPrice(state: UserState): boolean {
  const last = state.outbox[state.outbox.length - 1]?.text ?? '';
  return /\b(?:cost|costs|price|afford|how much is it|how much it is)\b/i.test(last) || !!state.topic;
}

function priceAnswer(state: UserState, now: Date): string | null {
  const p = state.profile;
  const price = priceForUser(p);
  const phase = trialPhase(p, now);
  // An ended or unpaid trial: the trial reply (pay link and price) answers every text, as before (brain/trial.ts trialReply).
  if (phase === 'ended' || phase === 'grace') return null;
  const a = accessOf(p, now);
  if (a.access && a.state === 'founder') {
    const end = founderClock(p);
    return aboutCopy.freeFounder(typeof end === 'string' ? day(toLocalIsoDay(new Date(end), timeZoneFor(p))) : null);
  }
  if (!price) return aboutCopy.priceSoon(p.trialDays ?? trialDays());
  if (phase === 'paid') return aboutCopy.subscribed(price.line);
  if ((phase === 'trial' || phase === 'last_day') && p.trialEndsAt) {
    const ends = phase === 'last_day' ? 'today' : `on ${day(toLocalIsoDay(new Date(p.trialEndsAt), timeZoneFor(p)))}`;
    return aboutCopy.freeTrialEnds(p.trialDays ?? trialDays(), price.line, ends);
  }
  return aboutCopy.freeTrial(p.trialDays ?? trialDays(), price.line);
}

function ageAnswer(t: string): string | null {
  const said = AGE_SAID.exec(t);
  if (said && AGE_ASK.test(said[2].trim())) {
    const age = Number(said[1]);
    if (age >= ADULT_AGE || age < 5) return null; // an adult, or not an age at all ("im 2 pounds short" never gets here: AGE_ASK)
    return age < MIN_AGE ? aboutCopy.ageTooYoung : aboutCopy.ageOk;
  }
  return AGE_RULE.test(t) ? aboutCopy.ageRule : null;
}

function cancelSubAnswer(t: string, state: UserState, snapFor: () => Snapshot | undefined): string | null {
  const m = CANCEL_SUB.exec(t);
  if (!m) return null;
  const what = m[1].trim();
  // One of their goals by that name ("cancel the gym" with a Gym goal) is the goal cancel's (brain/goalCancel.ts), never this.
  const head = what.split(' ')[0];
  if (state.goals.some((g) => (g.status === 'active' || g.status === 'paused') && normaliseText(g.name).split(' ').includes(head))) return null;
  const hit = SUBS.find(([re]) => re.test(what));
  if (!hit) return null;
  const [, name, where] = hit;
  // What it costs them, when one of their bills is that subscription (a plain word match on the bill's own name).
  const key = where ? '' : name.toLowerCase().replace(/[^a-z ]/g, '').trim().split(' ')[0];
  const bill = key ? snapFor()?.analysis.obligations.find((o) => o.label.toLowerCase().includes(key)) : undefined;
  return aboutCopy.cancelSub(name, where ?? `in your ${name} account, or in your phone's subscriptions if you pay through Apple or Google`, bill ? money(bill.amount) : null);
}

function budgetAnswer(t: string, state: UserState, snapFor: () => Snapshot | undefined): string | null {
  const m = BUDGET_SET.exec(t);
  if (!m) return null;
  const typed = moneyMentions(m[1])[0];
  const bare = /^(\d{1,6}(?:\.\d{1,2})?)(?: ?(?:quid|pounds?))?$/.exec(m[1].trim());
  const target = typed ? typed.pence : bare ? Math.round(Number(bare[1]) * 100) : null;
  if (!target || target <= 0) return null;
  // (Private mode: no figure in chat, security S4.4.)
  const snap = privateModeOn(state) ? undefined : snapFor();
  const budget = snap?.plan.budget ?? 0;
  if (!snap || snap.plan.incomeWeekly <= 0 || budget <= 0) return aboutCopy.BUDGET_NO_FIGURE;
  if (target >= budget) return aboutCopy.budgetHigher(money(budget));
  return aboutCopy.budgetLower(money(budget), money(target), money(budget - target));
}

/** The fixed answer for a question about Stash itself, or null when the text is not one of them. Reads only. */
export function aboutReply(state: UserState, raw: string, now: Date, snapFor: () => Snapshot | undefined = () => undefined): string | null {
  const t = plain(raw);
  if (!t || t.split(' ').length > MAX_WORDS) return null;
  if (FREE.test(t) || PRICE.test(t)) {
    if (IT_FORM.test(t) && askedAboutAPrice(state)) return null;
    return priceAnswer(state, now);
  }
  if (AFTER_FREE.test(t)) return priceAnswer(state, now);
  if (WHO.test(t)) return aboutCopy.MADE_BY;
  if (HUMAN.test(t)) return aboutCopy.HUMAN;
  if (DELETE.test(t)) return aboutCopy.DELETE_ACCOUNT;
  return ageAnswer(t) ?? cancelSubAnswer(t, state, snapFor) ?? budgetAnswer(t, state, snapFor);
}

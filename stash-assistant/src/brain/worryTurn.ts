// Live findings L1 (19 Nov 2026, real iMessage on the demo): "im so stressed about money" got a paragraph of arithmetic, "idk what to
// do" and "just tell me what to do with my money" got the whole help menu twice in a row, and "hmm ok" got the long arithmetic again.
//
// Three readings, by rules only (no model is asked, nothing is saved, logged or changed):
//  - a money WORRY said as a feeling ("im so stressed about money", "i'm skint", "money is really worrying me"): one short kind line that
//    does not minimise or lecture, ONE concrete thing from their own figures, and one short offer. Three sentences at most.
//  - a VAGUE follow-up ("idk what to do", "so what now", "just tell me what to do with my money"): one or two practical things from
//    their own figures, never investing. Said with nothing going on it is left to the router as before (the help menu), except the
//    ones that name their money, which always get the practical things.
//  - an ACKNOWLEDGEMENT after an answer ("hmm ok", "fair enough", "makes sense"): one short line, never the last answer again.
// crisisTurn.ts (self-harm, acute distress) runs before all of this and still wins: "drowning", "cant cope" never reach here.
// FAIL-SAFE (a user's sentence): a text that could be a question, a request or anything with an amount in it is left to the router.
import { coreThreeOn, goalPlanOn } from '../features';
import type { Category, Pence, Snapshot, UserState } from '../types';
import { diffDays } from '../clock';
import { capByBalance } from '../engine/balanceCap';
import { privateModeOn } from '../lock/privateMode';
import { billAmount, dueWhen, money, moneyLeft } from '../copy/format';
import { spendingBetween } from './openChat';
import { WORRY_LEADS, smallTalkCopy, worryCopy } from '../copy/worry';
import { SHORT_MONTH_LEAD } from '../copy/ask';

/** Lower case, curly quotes plain, "dont" / "don't" the same, no end punctuation. */
function plain(raw: string): string {
  return String(raw ?? '').toLowerCase().replace(/[’‘`]/g, "'").replace(/'/g, '').replace(/[!.…]+$/g, '').replace(/\s+/g, ' ').trim();
}

/** The feeling words. "drowning", "cant cope", "panicking about money" are crisisTurn.ts's (acute distress) and never get here. */
const FEELING = /\b(?:stress(?:ed|ing|es|ful)?|worr(?:ied|ying|ies|y)|anxious|anxiety|scared|terrified|frightened|overwhelm(?:ed|ing)|struggling|freaking out|panicky|ashamed|embarrassed|gutted|depressed|down about|fed up|sick of (?:being )?(?:broke|skint)|on edge)\b/;
/** Words that are a money worry on their own ("im skint", "i'm broke again"). */
const BROKE = /\b(?:broke|skint|brassic|hard up|strapped|money (?:is|s) (?:so |really |super )?tight|tight on money|no money|out of money|running out of money|behind on (?:my )?(?:bills|rent)|in (?:a lot of )?debt|always short)\b/;
const MONEY = /\b(?:money|cash|finances?|bills?|rent|debt|debts|spending|overdraft|bank|budget|payday|card)\b/;
/** Someone else's worry ("my mum is stressed about money") is not theirs to be answered so. */
const OTHER_PERSON = /\b(?:he|she|they|hes|shes|theyre|mum|mom|dad|mother|father|partner|wife|husband|boyfriend|girlfriend|bf|gf|friend|mate|brother|sister|son|daughter|flatmate|housemate|boss)\b/;
/** A question or request lead: "why am i always skint", "am i broke", "how do i stop being broke" are questions with their own answers. */
const QUESTION_LEAD = /^(?:why|how|what|when|where|which|who|can|could|should|would|will|is|am|are|do|does|did|was|were|have|has|any|show|tell|give|help)\b/;
/** Words that show a request of another kind inside it ("stressed, can I afford a coat", "skint, find me a cheap kettle"). */
const ASKS_MORE = /\?|\b(?:afford|find|search|split|send|pay|owe|owes|save for|goal|spent|spend £|log|undo|remind)\b|[£₦$€]\s?\d|\b\d+(?:\.\d+)?\s?(?:quid|pounds?|k)\b/;

/** Is this text a money worry said as a feeling, about themselves? */
export function moneyWorry(raw: string): boolean {
  const t = plain(raw);
  if (!t || t.length > 160 || QUESTION_LEAD.test(t) || ASKS_MORE.test(t) || OTHER_PERSON.test(t)) return false;
  if (BROKE.test(t)) return true;
  return FEELING.test(t) && MONEY.test(t);
}

/** A vague follow-up: what to do next. `money`: it names their money, so it gets the practical things even with nothing going on. */
const VAGUE = /^(?:(?:so|ok|okay|right|hmm|um|well|but)\s+)?(?:(?:i\s+)?(?:idk|dunno|dont know|do not know|have no idea|no idea)\s+what\s+(?:to do|i should do|im meant to do)|what\s+(?:do|should|can)\s+i\s+do(?:\s+now)?|what\s+now|now\s+what|(?:just\s+)?tell\s+me\s+what\s+(?:to do|i should do))(?:\s+(?:with|about)\s+(?:my\s+)?(?:money|finances|spending))?(?:\s+then|\s+now)?$/;
const VAGUE_MONEY = /\b(?:with|about)\s+(?:my\s+)?(?:money|finances|spending)\b/;
export function vagueFollowUp(raw: string): { money: boolean } | null {
  const t = plain(raw).replace(/\?+$/, '').trim();
  if (!t || /\b(?:about (?:it|that|this))\b/.test(t)) return null; // ("what can i do about it": the model answers it with the thread, as before)
  if (!VAGUE.test(t)) return null;
  return { money: VAGUE_MONEY.test(t) };
}

/**
 * An acknowledgement that is no yes ("hmm ok", "fair enough", "makes sense", "i see", "ah right"). "ok", "okay", "right", "alright",
 * "sure" are read as a yes by the rules and keep their own reply (afford.ts noted, or the yes to what is open). A bare "hmm" is no
 * acknowledgement (it is thinking): it keeps its reply too.
 */
const ACK = /^(?:(?:hmm+|hm+|mm+|ah+|oh+|ahh+|ohh+)\s+(?:ok|okay|okey|k|right|i see|fair|fair enough|got it|gotcha)|(?:ok|okay)\s+(?:fair|fair enough|i see|makes sense|that makes sense|gotcha|got you)|fair enough|fair|makes sense|that makes sense|i see|i get it|gotcha|got you|understood|right ok|right okay|right i see|sound|sound as|safe|bet|say less|ight|aight|sweet as|nice one|ok sound|okay sound|ok safe)(?:\s+(?:then|thanks|cheers|mate|bro))?$/;
export function plainAck(raw: string): boolean {
  const t = plain(raw);
  return !!t && !t.includes('?') && ACK.test(t);
}

/**
 * Rehearsal fix 6 (19 Nov live run): "what can i do about it" straight after the skint answer repeated the same list of kinds with no
 * action. "what can I do about it / that / this", "how do I fix that", "how do I stop that (happening)": asking what to DO about what
 * Stash just said. Routed to the practical things only right after a money-shortfall answer or a money worry (router.ts feelingTurn);
 * anywhere else it is left to the model with the thread, as before.
 */
const FIX_IT = /^(?:(?:so|ok|okay|right|well|but|and|hmm|alright)\s+)?(?:what\s+(?:can|could|should|do)\s+i\s+(?:do|change)\s+about\s+(?:it|that|this)|what\s+do\s+i\s+do\s+about\s+(?:it|that|this)|how\s+(?:do|can|could|should)\s+i\s+(?:fix|stop|change|sort out|sort|improve)\s+(?:it|that|this)(?:\s+out)?(?:\s+happening)?)(?:\s+then|\s+now)?$/;
export function fixItFollowUp(raw: string): boolean {
  return FIX_IT.test(plain(raw).replace(/\?+$/, '').trim());
}
/** The last thing Stash said was a money-shortfall answer: the last-full-month answer, or money in beside spending month by month. */
export function lastWasShortfall(lastText: string | undefined): boolean {
  const t = String(lastText ?? '');
  return SHORT_MONTH_LEAD.test(t) || t.startsWith('Money in and spending, month by month:') || t.startsWith('Spending, month by month:');
}

/** The last thing Stash said was a worry reply or the practical things (this module's own lines). */
export function lastWasWorry(lastText: string | undefined): boolean {
  const t = String(lastText ?? '');
  return WORRY_LEADS.some((l) => t.startsWith(l)) || t.startsWith(worryCopy.NEXT_LEAD) || t.startsWith(worryCopy.NEXT_AGAIN_LEAD);
}

const KIND: Partial<Record<Category, string>> = { Food: 'Food', Transport: 'Transport', Shopping: 'Shopping', Entertainment: 'Going out', Health: 'Health', Subscriptions: 'Subscriptions', Other: '' };

/** The week's figures as the fixed week reply gives them (capped by the balance when that holds them down: then not said here). */
function weekLeft(state: UserState, snap: Snapshot): { left: Pence; perDay: Pence; over: boolean } | null {
  if (privateModeOn(state)) return null;
  const capped = capByBalance(state, snap.day);
  if (capped.cap !== undefined) return null; // (what is left is a balance then: a locked topic, said only by the week reply)
  const d = capped.day;
  const perDay = Math.floor(Math.max(0, d.remainingWeek) / Math.max(1, d.daysLeftIncludingToday) / 100) * 100;
  return { left: d.remainingWeek, perDay: d.daysLeftIncludingToday > 1 ? perDay : 0, over: d.remainingWeek <= 0 };
}

/** The next bill due this week (today on), soonest first. */
function nextBill(snap: Snapshot): { label: string; amount: Pence; when: string } | null {
  const b = [...(snap.plan.billsThisWeek ?? [])].filter((x) => x.due >= snap.today).sort((a, b2) => (a.due < b2.due ? -1 : a.due > b2.due ? 1 : 0))[0];
  return b ? { label: b.label, amount: b.amount, when: dueWhen(b.due, snap.today) } : null;
}

/** The kinds of everyday spending this month so far, most first (never "other"). Empty in the first days of a month. */
function kindsByMost(state: UserState, snap: Snapshot): { name: string; amount: Pence }[] {
  const monthStart = `${snap.today.slice(0, 8)}01` as typeof snap.today;
  if (diffDays(monthStart, snap.today) < 3) return []; // (the first days of a month say too little)
  const s = spendingBetween(state, snap, monthStart, snap.today);
  return [...s.everydayByCat.entries()].filter(([c, v]) => v > 0 && !!KIND[c]).sort((a, b) => b[1] - a[1]).map(([c, v]) => ({ name: KIND[c]!, amount: v }));
}

/** The kind with the most everyday spending this month so far (never "other"), or null. */
function topKind(state: UserState, snap: Snapshot): { name: string; amount: Pence } | null {
  return kindsByMost(state, snap)[0] ?? null;
}

/** The worry reply: a kind line, one fact from their figures, one offer. Three sentences. */
export function worryReply(raw: string, state: UserState, snap: Snapshot): string {
  const t = plain(raw);
  const lead = BROKE.test(t) ? worryCopy.LEAD_BROKE : worryCopy.LEAD_STRESS;
  const w = weekLeft(state, snap);
  const bill = nextBill(snap);
  let fact: string;
  if (w && !w.over) fact = w.perDay > 0 ? worryCopy.leftWeek(moneyLeft(w.left), money(w.perDay)) : worryCopy.leftWeekOnly(moneyLeft(w.left));
  else if (bill) fact = worryCopy.billCovered(bill.label, billAmount(bill.amount), bill.when);
  else fact = worryCopy.BILLS_ASIDE;
  return `${lead} ${fact} ${worryCopy.OFFER}`;
}

/**
 * Intent push (20 Nov 2026, owner on the demo): "What would you suggest to make my finance better" got "I can't advise on that". Asking
 * how to do better with their OWN money (spend less, save more, budget better) is not product advice: it gets the practical things from
 * their figures (improveReply). A money product named in it (investing, a loan, a pension, a mortgage, debt) is left to the advice and
 * debt lines as before.
 */
const IMPROVE = new RegExp([
  String.raw`\b(?:what (?:would|do|could|can|should) (?:you|u) (?:suggest|recommend|advise)|what do (?:you|u) suggest|any (?:tips|suggestions|ideas|advice|pointers)|(?:give|got) (?:me )?(?:some |any )?(?:tips|suggestions|ideas|advice|pointers)|(?:tips|suggestions|ideas|advice) (?:for|on|to|about|how))\b`,
  String.raw`\bhow (?:can|do|could|should|would|might) (?:i|we) (?:improve|fix|sort out|sort|get (?:better|on top of)|be better|do better|save (?:more|money|up|a bit|some)|spend less|cut (?:back|down)|budget|stop (?:overspending|spending so much|wasting money)|manage (?:my |our )?(?:money|finances|spending)|get (?:my|our) (?:finances|money|spending) (?:in order|sorted|on track|under control))\b`,
  String.raw`\b(?:make|get) (?:my|our) (?:finances?|money|spending|budget|money situation) (?:better|healthier|in order|sorted|on track|under control)\b`,
  String.raw`\bimprove (?:my|our) (?:finances?|money|spending|budget|savings?|money situation|situation)\b`,
  String.raw`\b(?:help me|i want to|i need to|i'?d like to|want to|need to|trying to) (?:save (?:more|money)|spend less|cut (?:back|down)|budget better|be better with (?:my )?money|get better with (?:my )?money|sort (?:out )?my (?:finances|money))\b`,
  String.raw`\bwhere (?:can|could|should) i (?:save|cut back|cut down|spend less)\b`,
  String.raw`^(?:can you |could you |please )?help me (?:to )?(?:budget|save|plan my money|with my (?:budget|budgeting|money|finances|spending))\b`,
  String.raw`^(?:i need |i want )?(?:help|some help) (?:with )?(?:my )?(?:budget(?:ing)?|money|finances|saving)$`,
  // 3 Dec 2026: "how much should i be saving" got "Sorry, I couldn't put a clear answer together" from the model path.
  String.raw`^how much (?:should|could|can) i (?:be )?(?:sav(?:e|ing)|put(?:ting)? (?:away|aside))(?: (?:a|each|every|per) (?:week|month))?$`,
].join('|'));
/** The first form ("what would you suggest") only counts when it is about doing better with money. */
const IMPROVE_SUBJECT = /\b(?:financ\w*|money|spending|spend|save|saving|savings|budget\w*|better|improve|cut|tips?)\b/;
/** A money product or debt named: the advice line (or the debt-help line), never this. */
const PRODUCT = /\b(?:invest\w*|isas?|pensions?|crypto\w*|bitcoin|stocks?|shares|etfs?|mortgages?|remortgag\w*|loans?|credit cards?|overdraft|debts?|tax(?:es)?|propert(?:y|ies)|house|gold|premium bonds|insurance|interest rates?)\b/;
export function improveAsk(raw: string): boolean {
  const t = plain(raw).replace(/\?+$/, '').trim();
  if (!t || t.length > 160 || PRODUCT.test(t) || OTHER_PERSON.test(t) || /[£₦$€]\s?\d|\d/.test(t)) return false;
  if (/\bsav(?:e|ing)\s+(?:up\s+)?(?:for|towards?)\b/.test(t)) return false; // ("help me save for a car" is a goal)
  if (!IMPROVE.test(t)) return false;
  return IMPROVE_SUBJECT.test(t);
}

/** The goal line for the practical things: what they already put aside, or the offer to start. */
function goalStep(state: UserState): string {
  const active = state.goals.filter((g) => g.status === 'active' && (g.weeklyContribution ?? 0) > 0);
  if (active.length === 0) return worryCopy.STEP_START_GOAL;
  const g = [...active].sort((a, b) => (b.weeklyContribution ?? 0) - (a.weeklyContribution ?? 0))[0];
  return active.length === 1 ? worryCopy.stepGoalOn(g.name, money(g.weeklyContribution ?? 0)) : worryCopy.stepGoalsOn(active.length, money(active.reduce((s, x) => s + (x.weeklyContribution ?? 0), 0)));
}

/** "How do I make my finances better": up to three things from their own figures, as a short list, then the offer to see the month. */
export function improveReply(state: UserState, snap: Snapshot): string {
  const w = weekLeft(state, snap);
  const top = topKind(state, snap);
  const lines: string[] = [];
  if (w && !w.over && w.perDay > 0) lines.push(worryCopy.stepPerDay(money(w.perDay), moneyLeft(w.left)));
  else if (w && !w.over) lines.push(worryCopy.stepLeftOnly(moneyLeft(w.left)));
  else if (w) lines.push(worryCopy.STEP_OVER);
  if (top) {
    const quarter = Math.floor(top.amount / 4 / 100) * 100;
    lines.push(quarter >= 500 ? worryCopy.stepTrim(top.name, money(top.amount), money(quarter)) : worryCopy.stepTopKind(top.name, money(top.amount)));
  }
  // (Live, 3 Dec 2026: with the three core features only, a goal cannot be started, so it is never offered; one already running is still named.)
  // (GOAL_PLAN_ENABLED=1: a goal is offered again, as the first look and HELP offer it.)
  if (!coreThreeOn() || goalPlanOn() || state.goals.some((g) => g.status === 'active' && (g.weeklyContribution ?? 0) > 0)) lines.push(goalStep(state));
  else if (snap.analysis.obligations.length > 0) lines.push(worryCopy.STEP_CHECK_SUBS);
  return `${worryCopy.IMPROVE_LEAD}\n${lines.slice(0, 3).map((l) => `• ${l}`).join('\n')}\n\n${worryCopy.SEE_MONTH_OFFER}`;
}

/** The sentence a yes to SEE_MONTH_OFFER runs (brain/offer.ts). */
export const SEE_MONTH_COMMAND = 'where did my money go this month';

/** One or two practical things from their own figures. Never investing, never a product. */
export function nextSteps(state: UserState, snap: Snapshot): string {
  const w = weekLeft(state, snap);
  const top = topKind(state, snap);
  const lines: string[] = [];
  if (w && !w.over && w.perDay > 0) lines.push(worryCopy.stepPerDay(money(w.perDay), moneyLeft(w.left)));
  else if (w && !w.over) lines.push(worryCopy.stepLeftOnly(moneyLeft(w.left)));
  else if (w) lines.push(worryCopy.STEP_OVER);
  if (top) lines.push(worryCopy.stepTopKind(top.name, money(top.amount)));
  if (lines.length < 2) {
    const bill = nextBill(snap);
    lines.push(bill ? worryCopy.billCovered(bill.label, billAmount(bill.amount), bill.when) : worryCopy.BILLS_ASIDE);
  }
  return `${worryCopy.NEXT_LEAD} ${lines.slice(0, 2).join(' ')}`;
}

/** The acknowledgement: after a worry reply or the practical things, a line that keeps the door open; else a plain one. */
export function ackReply(lastText: string | undefined): string {
  return lastWasWorry(lastText) ? worryCopy.ACK_AFTER_WORRY : worryCopy.ACK;
}

/**
 * Asked for the practical things again straight after them: never the same reply twice, and still something to act on (live retest,
 * 19 Nov 2026: "just tell me what to do with my money" got only "That's the main thing for now" and a bill that was covered). The next
 * biggest kind of everyday spending and where to see the rest; with no second kind, the bills line.
 */
export function nextAgain(state: UserState, snap: Snapshot): string {
  const second = kindsByMost(state, snap)[1];
  if (second) return `${worryCopy.NEXT_AGAIN_LEAD} ${worryCopy.stepNextKind(second.name, money(second.amount))} ${worryCopy.SEE_REST}`;
  const bill = nextBill(snap);
  return `${worryCopy.NEXT_AGAIN_LEAD} ${bill ? worryCopy.billCovered(bill.label, billAmount(bill.amount), bill.when) : worryCopy.BILLS_ASIDE}`;
}

/** Help asked again straight after the help menu: never the menu twice in a row. */
export function helpAgain(): string {
  return worryCopy.HELP_AGAIN;
}

/**
 * Terra round 2 (R2): "dont judge me" and "sorry, long day" got a kind line from the model and then a dump of their figures. A feeling, an
 * apology or small talk said on its own (the whole text, nothing asked, no figure) gets one short kind line here, by code, and nothing
 * else. crisisTurn.ts runs first and still wins; a money worry ("im so stressed about money") is moneyWorry's. Null for anything else.
 */
const LOL = '(?:(?:lol|lmao|haha+|ha|omg|oh|ah|aw|ugh|soz)\\s+)*';
const SMALL_TALK: [RegExp, string][] = [
  [new RegExp(`^${LOL}(?:please |pls )?(?:dont|do not) judge(?: me)?(?: (?:lol|haha+|pls|please))?$`), smallTalkCopy.NO_JUDGING],
  [new RegExp(`^${LOL}(?:(?:sorry|soz|sry|my bad|oops|whoops|my mistake|apologies)\\s*)+(?:(?:its been |it'?s been |been |just |had )?(?:a )?(?:long|rough|bad|hard|busy|tough|mad) (?:day|week|one|night|shift))$`), smallTalkCopy.SORRY_DAY],
  [new RegExp(`^${LOL}(?:(?:sorry|soz|sry|my bad|oops|whoops|my mistake|apologies|sorry about that|sorry for that|sorry for being (?:rude|grumpy|moody|short))\\s*)+(?:lol|haha+|x+)?$`), smallTalkCopy.SORRY],
  [new RegExp(`^${LOL}(?:ugh+|urgh+|argh+|sigh|meh|bleh|ffs)$`), smallTalkCopy.ROUGH],
  [new RegExp(`^${LOL}(?:(?:its been |it'?s been |been |having |had |what )?(?:a )?(?:long|rough|bad|hard|tough|shit|crap|horrible|awful|mad|busy) (?:day|week|one|night|shift)(?: (?:today|honestly|tbh|lol))?)$`), smallTalkCopy.ROUGH],
  [new RegExp(`^${LOL}(?:i'?m|im|i am|feeling|feel|so|really|just|proper|absolutely|soo+)(?: (?:so|really|soo+|proper|just|absolutely|super))* (?:tired|exhausted|knackered|shattered|drained|wiped out|done in)(?: (?:today|tonight|lol|tbh|honestly))?$`), smallTalkCopy.TIRED],
  [new RegExp(`^${LOL}(?:(?:thanks|thank you|ty|cheers|thx) (?:for (?:listening|being there|that|the chat|hearing me out|understanding|being patient|your patience)|anyway)|appreciate (?:it|you|that))(?: (?:x+|lol|mate|stash))?$`), smallTalkCopy.THANKS],
  // Terra round 3 (S1, T#30, D#30, T#26, T#6): "gn" got the greeting, "sound" the balance, "nah im fine just moaning" a list of spends and
  // "bruh thats not much" the figures again. A goodnight, a UK "ok" ("sound", "safe", "bet"), a moan said to be only a moan, and a sigh
  // at the amount each get one kind line, no figures.
  [new RegExp(`^${LOL}(?:cheers|thanks|thank you|thanx|ta|thx|ty|nice one|ta very much)(?: (?:love|hun|babe|pet|darling|duck|me duck|mate|bro|pal|g|x+|so much|a lot|very much|stash|again))+$`), smallTalkCopy.THANKS],
  [new RegExp(`^${LOL}(?:ok(?:ay)? |right |anyway |well )?(?:gn+|g ?n ?x+|gnight|g'?night|nite|nighty? ?night|night(?: night)?|good ?night|nn|sleep (?:well|tight)|(?:i'?m |im )?(?:off to|going to|heading to|gonna go to|gotta go to) (?:bed|sleep)|(?:time for|off to) bed)(?: (?:all|then|now|x+|mate|bro|stash|love|lol|everyone))*$`), smallTalkCopy.NIGHT],
  [new RegExp(`^${LOL}(?:sound|sound (?:mate|bro|one|as|that|cheers|thanks)|safe|safe (?:bro|mate|g)|bet|say less|ight|aight|alright cool|cool cool|kk+|nice one|ok sound|ok safe|sweet as|righto|right o|ok cool|okay cool)(?: (?:mate|bro|g|lol|x+|then|thanks|cheers|ta))*$`), smallTalkCopy.ACK],
  [new RegExp(`^${LOL}(?:(?:nah|no|na|nope|its fine|it'?s fine|all good|honestly|im fine|i'?m fine|i'?m ok(?:ay)?|im ok(?:ay)?|ignore me|dont mind me|don'?t worry)\\s*)*(?:(?:i'?m |im |i was |was |just |only |i'?m just |im just |i was just )+)(?:moaning|venting|ranting|having a (?:moan|rant|vent|whinge)|whinging|complaining|letting off steam|being dramatic|being moody|saying)(?: (?:lol|haha+|tbh|honestly|mate|x+|about it|innit))*$`), smallTalkCopy.JUST_MOANING],
  [new RegExp(`^${LOL}(?:bruh+|bro|wow|man|mate|damn|dang|great|brilliant|ffs|jeez|blimey|well|oof|yikes|welp)?\\s*(?:that'?s|thats|thats|its|it'?s|that is|it is)? ?(?:not (?:much|a lot|loads|great|very much)|(?:so |really |pretty |very |well )?(?:little|low|tiny|small|nothing|rubbish|depressing|grim|tight|bleak))(?: (?:is it|innit|then|tbh|honestly|lol|haha+|mate|bro|man|for a week|for the week|to live on))*$`), smallTalkCopy.NOT_MUCH],
];
export function smallTalkReply(raw: string): string | null {
  if (String(raw ?? '').includes('?')) return null; // ("sorry?" is "what did you say", never an apology)
  const t = plain(raw).replace(/[,!]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 60 || /\d|[£₦$€]/.test(t)) return null;
  for (const [re, line] of SMALL_TALK) if (re.test(t)) return line;
  return null;
}

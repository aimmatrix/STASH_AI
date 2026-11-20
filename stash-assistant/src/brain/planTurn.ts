// The budget by category in the chat (task 12.2). Rules only, no model: every figure in every reply is the engine's
// (engine/categoryPlan.ts for the plan and the spending per plan category, engine/week.ts for the review), or a difference of two of
// them made here, and the words are copy/plan.ts. CATEGORY_PLAN_ENABLED=1 only (planOn): unset, every entry here returns before
// reading anything, so the service behaves exactly as before.
//
//   "build my budget from my spending", "budget by category", "where should my money go"
//     -> the top PLAN_TOP_CATEGORIES categories and everything else, one line each, then "Use this?". A yes saves it as
//        state.categoryPlan (targets, built day, basis); a no or anything else saves nothing. Not enough history -> one line saying how
//        many more weeks; status 'over' -> said plainly with the amount over, no targets (nothing invented).
//   "how's food", "what's left for going out" -> that plan category this week against its saved target. Only with a plan saved: with
//        none the text is routed exactly as before ("what's left for going out" stays the week's answer). "what can I spend" is never
//        read here: the weekly and daily figures stay its answer.
// The plan is saved, never rebuilt here: the status line uses the saved targets (task 12.3 owns rebuilding and suggestions).
//
// FAIL-SAFE (a user's sentence: save nothing, log nothing, one short line or one question):
//  - a sentence is read only when the WHOLE of it is one of the shapes below (anchored), with no amount or digit in it; anything else
//    returns false and the router reads it as before ("build a shed", "food was £12", "how's it going", "how's food at Tesco");
//  - nothing is saved without a plain yes to "Use this?" (a bare "yes" / "1" while that read-back is recent, router flowSuperseded);
//  - a plan whose currency is not the account's is never shown or used.
//
// Task 12.3, automatic suggestions (engine/planSuggest.ts makes every figure; nothing here changes the plan without a plain yes):
//   - the Sunday review (scheduler.ts) asks reviewSuggestion for its one prompt and, once the review is really sent, calls
//     suggestionOffered (flow plan_suggest, one a week: lastSuggestWeek);
//   - "any suggestions" (planSuggestTurn, its own router hook) asks for one on demand, or says in one line there is nothing to change;
//   - the answer (planSuggestFlowTurn): yes applies it (targets still sum to the weekly figure exactly, saved in the read-back shape,
//     one undo entry, old and new in one line, suggestions rest SUGGEST_SNOOZE_YES_DAYS); no changes nothing and rests them
//     SUGGEST_SNOOZE_NO_DAYS; anything else drops the flow and the text is read fresh (FAIL-SAFE, a user's sentence: nothing saved).
import { isLastTurn, turnMark } from './lastThing';
import type {
  Category, CategoryPlan, CurrencyCode, FlowState, IsoDay, OutboundKind, Pence, PlanCategory, PlanSuggestion, Snapshot, Txn, UndoChange,
  UserState,
} from '../types';
import { featureOn } from '../features';
import { categoryPlanFromAnalysis, EVERYTHING_ELSE, planCategoryOf, spentAndBackByPlanCategory, spentByPlanCategory } from '../engine/categoryPlan';
import { obligationTxnIds } from '../engine/analyse';
import { spendEffect } from '../engine/filters';
import type { Habit } from '../engine/habits';
import { planForWeek } from '../engine/week';
import {
  actualIncomeLessBills, applyPlanSuggestion, habitCategory, planLimit, settleIgnoredSuggestion, snoozeUntil, suggestionAllowed, suggestPlanChange,
  SUGGEST_LOOK_WEEKS, SUGGEST_SNOOZE_NO_DAYS, SUGGEST_SNOOZE_YES_DAYS,
  AUTO_BLOCK_DAYS, AUTO_UNDO_DAYS, autoBlocked, autoCategories, autoChangeAllowed, smallPlanChange,
} from '../engine/planSuggest';
import { addDays, localMinutes, toLocalIsoDay } from '../clock';
import { normaliseText, parseCorrection } from './rules';
import { timeZoneFor } from '../bank/countries';
import { recordAsk, settleAsk, shouldAsk } from './knowledge';
import { checkMessage, money } from '../copy/format';
import * as askCopy from '../copy/ask';
import * as planCopy from '../copy/plan';
import type { OverAlertCategory } from '../copy/plan';

type Env = Record<string, string | undefined>;
type Say = (kind: OutboundKind, text: string) => Promise<void>;

/** The budget by category is on only when CATEGORY_PLAN_ENABLED is exactly '1' (features.ts). */
export function planOn(env: Env = process.env): boolean {
  return featureOn(env, 'CATEGORY_PLAN_ENABLED');
}

/** How many named categories the read-back shows before "Everything else" (the brief: the top three). */
export const PLAN_TOP_CATEGORIES = 3;

// ---- reading a sentence -----------------------------------------------------------------------------------------------------------

/**
 * The words a person uses for a category, longest first so "food shopping" is Food, not Shopping. Bills, rent, housing and savings
 * are not everyday spending (they are never in a plan), so they are not here: "how's my rent" is routed as before.
 * Run 8, question 170: "drinks" is Entertainment; "gym" is Health (the category exists; were it ever removed, Other).
 */
// (Review fix 3, finding 3: no shop or brand is a category word: "ubers" was one, so "how much on ubers" was all transport.)
export const CATEGORY_WORDS: readonly (readonly [string, PlanCategory])[] = ([
  ['food shopping', 'Food'], ['grocery shopping', 'Food'], ['food', 'Food'], ['groceries', 'Food'], ['grocery', 'Food'],
  ['eating out', 'Food'], ['takeaways', 'Food'], ['takeaway', 'Food'], ['takeouts', 'Food'], ['restaurants', 'Food'],
  ['dining out', 'Food'], ['meals out', 'Food'], ['meals', 'Food'], ['lunches', 'Food'],
  ['going out', 'Entertainment'], ['nights out', 'Entertainment'], ['night out', 'Entertainment'], ['fun money', 'Entertainment'],
  ['fun', 'Entertainment'], ['entertainment', 'Entertainment'], ['leisure', 'Entertainment'], ['socialising', 'Entertainment'],
  ['socializing', 'Entertainment'], ['hobbies', 'Entertainment'], ['drinks', 'Entertainment'],
  ['transport', 'Transport'], ['travel', 'Transport'], ['getting around', 'Transport'], ['commuting', 'Transport'],
  ['commute', 'Transport'], ['trains', 'Transport'], ['buses', 'Transport'], ['taxis', 'Transport'],
  ['fuel', 'Transport'], ['petrol', 'Transport'],
  ['shopping', 'Shopping'], ['clothes', 'Shopping'],
  ['health', 'Health'], ['healthcare', 'Health'], ['pharmacy', 'Health'], ['medicine', 'Health'], ['gym', 'Health'],
  ['subscriptions', 'Subscriptions'], ['subs', 'Subscriptions'],
  ['everything else', EVERYTHING_ELSE], ['other stuff', 'Other'], ['other spending', 'Other'], ['other', 'Other'],
] as const).slice().sort((a, b) => b[0].length - a[0].length);

const WORD_TO_CATEGORY = new Map<string, PlanCategory>(CATEGORY_WORDS.map(([w, c]) => [w, c]));
const CAT = `(${CATEGORY_WORDS.map(([w]) => w.replace(/ /g, '\\s+')).join('|')})`;
/** "my", "the", "our" before the category, and "budget", "spending", "money", "target" after it. */
const PRE = '(?:(?:my|the|our)\\s+)?';
const POST = '(?:\\s+(?:budget|spending|money|target|pot))?';

/** "build my budget from my spending", "budget by category", "where should my money go" and their close cousins. */
const BUILD_SHAPES: RegExp[] = [
  // build / make / create / set up / work out / plan / do / give me (a | my) (weekly) budget (plan) (from my spending) (by category)
  /^(?:(?:can|could|would)\s+you\s+|please\s+)?(?:build|make|create|set\s+up|work\s+out|plan|do|give)(?:\s+(?:me|us))?(?:\s+(?:a|my|the|our))?(?:\s+(?:weekly|new))?\s+budget(?:\s+plan)?(?:\s+(?:from|out\s+of|based\s+on|using|with)\s+(?:my|what\s+i)\s+(?:actual\s+|real\s+)?(?:spending|spend|spent))?(?:\s+(?:by|per|for\s+each|for\s+every|across)\s+categor(?:y|ies))?$/,
  // (a | my) budget by / per / for each category
  /^(?:(?:a|my|the)\s+)?budgets?\s+(?:by|per|for\s+each|for\s+every|across)\s+categor(?:y|ies)$/,
  // (my | a) category budget(s)
  /^(?:(?:a|my|the)\s+)?categor(?:y|ies)\s+budgets?$/,
  // where should my money go (each week)
  /^where\s+should\s+(?:my|all\s+my|the|our)\s+money\s+go(?:\s+(?:each|every|this|a)\s+week)?$/,
  // split / break up / divide / plan my budget / week / spending / money by / into / across categories
  /^(?:split|break|divide|plan|sort)(?:\s+up)?\s+(?:my|our)\s+(?:budget|week|spending|money)(?:\s+up)?\s+(?:by|into|per|across)\s+categor(?:y|ies)$/,
  // set / give me budgets for each category
  /^(?:set|give\s+me)\s+(?:a\s+)?budgets?\s+(?:for|per)\s+(?:each|every)\s+category$/,
  // how should I split my budget / week / money
  /^how\s+should\s+i\s+(?:split|divide|share\s+out)\s+my\s+(?:budget|week|money)(?:\s+(?:by|into|across)\s+categor(?:y|ies))?$/,
];

/** "how's food", "what's left for going out", "how am I doing on transport", "how much have I spent on food". */
const STATUS_SHAPES: RegExp[] = [
  new RegExp(`^how(?:'s|s|\\s+is)\\s+${PRE}${CAT}${POST}(?:\\s+(?:going|looking|doing))?$`),
  new RegExp(`^how\\s+(?:am\\s+i|are\\s+we|'m\\s+i)\\s+(?:doing|getting\\s+on|going)\\s+(?:on|with|for)\\s+${PRE}${CAT}${POST}$`),
  new RegExp(`^(?:what(?:'s|s|\\s+is)|how\\s+much(?:'s|\\s+is)?|how\\s+much\\s+(?:money\\s+)?(?:have\\s+i\\s+got|do\\s+i\\s+have|is\\s+there)|what\\s+(?:have\\s+i\\s+got|do\\s+i\\s+have))(?:\\s+got)?\\s+left\\s+(?:for|on|in)\\s+${PRE}${CAT}${POST}$`),
  new RegExp(`^how\\s+much\\s+(?:have\\s+i|did\\s+i|i've|ive)\\s+spent\\s+on\\s+${PRE}${CAT}$`),
  // Owner phone test, 17 Nov 2026: "what did I spend on food", "how much did I spend on food", "food spending", "spending on food".
  new RegExp(`^(?:what|how\\s+much)\\s+(?:did\\s+i|have\\s+i|i've|ive)\\s+(?:spend|spent)\\s+on\\s+${PRE}${CAT}$`),
  new RegExp(`^${PRE}${CAT}\\s+(?:spending|spend)$`),
  new RegExp(`^(?:my\\s+)?(?:spending|spend)\\s+on\\s+${PRE}${CAT}$`),
  new RegExp(`^(?:am\\s+i|are\\s+we)\\s+(?:on\\s+track|ok|okay|alright|doing\\s+ok)\\s+(?:with|for|on)\\s+${PRE}${CAT}${POST}$`),
];

const FILLER_START = /^(?:(?:ok|okay|so|hi|hey|hello|right|well|stash|and|also|btw|quick\s+one|please|pls)[,.!]?\s+)+/;
const FILLER_END = /(?:,?\s+(?:please|pls|thanks|thank\s+you|thx|this\s+week|so\s+far|right\s+now|at\s+the\s+moment|today))+$/;

function normalise(raw: string): string {
  return raw.toLowerCase().replace(/[’‘`]/g, "'").replace(/[\s ]+/g, ' ').trim()
    .replace(/[?.!\s]+$/, '').trim().replace(FILLER_START, '').replace(FILLER_END, '').trim();
}

export type PlanSentence = { kind: 'build' } | { kind: 'status'; category: PlanCategory; word: string };

/**
 * What a sentence asks of the budget by category, or null when it is not one of these (the router then reads it as before).
 * FAIL-SAFE (a user's sentence): the whole sentence must be one shape; any digit, currency sign or amount word means it is not.
 */
export function readPlanSentence(raw: string): PlanSentence | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 120) return null;
  if (/[0-9£₦$€]|\b(?:quid|pounds?|naira|grand|k)\b/i.test(raw)) return null;
  const t = normalise(raw);
  if (!t) return null;
  if (BUILD_SHAPES.some((re) => re.test(t))) return { kind: 'build' };
  for (const re of STATUS_SHAPES) {
    const m = re.exec(t);
    if (!m) continue;
    const word = m[1].replace(/\s+/g, ' ');
    const category = WORD_TO_CATEGORY.get(word);
    if (category) return { kind: 'status', category, word };
  }
  return null;
}

// ---- the plan in use --------------------------------------------------------------------------------------------------------------

/** The account's currency (personas have none set: pounds). */
const accountCurrency = (state: UserState): CurrencyCode => state.profile.currency ?? 'GBP';

/**
 * The saved plan, only when it may be used: the flag is on, it is a ready plan and its currency is the account's. Else undefined, and
 * every message that could carry it is exactly as before. The scheduler passes this to engine/week.ts weekReview (the review's line).
 */
export function reviewPlanOf(state: UserState, env: Env = process.env): CategoryPlan | undefined {
  const plan = state.categoryPlan;
  if (!planOn(env) || !plan || plan.status !== 'ready' || plan.targets.length === 0) return undefined;
  return plan.currency === accountCurrency(state) ? plan : undefined;
}

/** A plan category's limit: its target, less the spare that "Everything else" holds (the spare is never shown as a limit). */
export function limitOf(plan: CategoryPlan, category: PlanCategory): Pence {
  const target = plan.targets.find((t) => t.category === category)?.weeklyMinor ?? 0;
  return category === EVERYTHING_ELSE ? target - (plan.spareMinor ?? 0) : target;
}

/**
 * Rework 12.2 (finding 2): the saved plan for the week `snap` is in, its targets scaled to this week's figure (snap.plan.available: a
 * part week after joining mid-week, or a later week whose figure is not the one the plan was built on; engine/week.ts planForWeek).
 * undefined when there is no plan in use or this week has no figure (0): the callers then say exactly what they said before.
 */
export function weekPlanOf(state: UserState, snap: Snapshot, env: Env = process.env): CategoryPlan | undefined {
  const plan = reviewPlanOf(state, env);
  return plan ? planForWeek(plan, snap.plan.available) : undefined;
}

/**
 * Rework 12.2 (finding 1): the spare to say this week. The plan's spare (scaled to the week) is only money not yet spoken for; it is
 * never more than what is left this week after every target's unused part is kept back (FAIL-SAFE: never overstate money). 0: not said.
 */
export function spareThisWeek(plan: CategoryPlan, spent: ReadonlyMap<PlanCategory, Pence>, remainingWeek: Pence): Pence {
  const unused = plan.targets.reduce((s, t) => s + Math.max(0, limitOf(plan, t.category) - (spent.get(t.category) ?? 0)), 0);
  return Math.max(0, Math.min(plan.spareMinor ?? 0, remainingWeek - unused));
}

/** Everyday spending this week (the week's first counted day to today) per plan category: the engine's own reading. */
function spentThisWeek(plan: CategoryPlan, snap: Snapshot): Map<PlanCategory, Pence> {
  return spentByPlanCategory(plan, snap.analysis.txns, obligationTxnIds(snap.analysis), snap.plan.countFrom, snap.today, snap.analysis.rules);
}

/**
 * Task 12.2: the over-the-day alert may name the category that tipped it. The last money-out payment of `txns` (the batch that took
 * the day over) that counts as everyday spending today, when its plan category has a target of its own: that category's week so far
 * and its target. Anything else (no plan, flag off, a payment in everything else, a bill): undefined, and the alert is as before.
 */
export function overAlertCategory(state: UserState, after: Snapshot, txns: readonly Txn[], env: Env = process.env): OverAlertCategory | undefined {
  const plan = weekPlanOf(state, after, env);
  if (!plan) return undefined;
  const bills = obligationTxnIds(after.analysis);
  const read = new Map(after.analysis.txns.map((t) => [t.id, t]));
  const tipped = [...txns].reverse().map((t) => read.get(t.id)).find((t): t is Txn => !!t && t.amount < 0 && t.date === after.today && spendEffect(t, bills) > 0);
  if (!tipped) return undefined;
  const category = planCategoryOf(plan, (tipped.category ?? 'Other') as Category);
  if (category === EVERYTHING_ELSE) return undefined;
  const limit = limitOf(plan, category);
  if (limit <= 0) return undefined;
  return { category, spent: spentThisWeek(plan, after).get(category) ?? 0, limit };
}

// ---- the turn ---------------------------------------------------------------------------------------------------------------------

export interface PlanTurnCtx {
  snap: Snapshot;
  now: Date;
  say: Say;
}

/**
 * The router's one plan hook (after the open flow, before the rules' dispatch). Returns true when it answered the text. Nothing is
 * saved here: a build only opens the "Use this?" read-back (flow plan_build); a status reads the saved plan.
 */
export async function planTurn(state: UserState, raw: string, ctx: PlanTurnCtx): Promise<boolean> {
  if (!planOn()) return false;
  const read = readPlanSentence(raw);
  if (!read) return false;
  if (read.kind === 'status') return statusTurn(state, read, ctx);
  return buildTurn(state, ctx);
}

async function buildTurn(state: UserState, ctx: PlanTurnCtx): Promise<boolean> {
  const { snap } = ctx;
  const currency = accountCurrency(state);
  const build = categoryPlanFromAnalysis(snap.analysis, { weeklyFigure: snap.plan.budget, currency, today: snap.today });
  const plan = build.plan;
  if (plan.status === 'no_history') { await ctx.say('reply', planCopy.planNoHistory()); return true; }
  if (plan.status === 'need_more_history') { await ctx.say('reply', planCopy.planNeedMoreWeeks(build.weeksNeeded)); return true; }
  if (plan.status === 'over' || plan.targets.length === 0) {
    await ctx.say('reply', planCopy.planOver({ overBy: build.overByMinor, weeklyFigure: plan.weeklyFigure }));
    return true;
  }
  // Rework 12.2 (finding 3): what is read back is exactly what a yes saves: the top named targets and one "Everything else".
  // Run 8, question 177: with this week's income and bills, so a later rebuild reason compares like with like.
  const shown = withIncomeAndBills(readBackPlan(plan), snap);
  // Owner test, 16 Nov 2026: asked again with a budget already saved. The same budget is shown as saved (no "Use this?"); a different
  // one is offered as a replacement, said so.
  const saved = state.categoryPlan;
  const sameAsSaved = !!saved && saved.weeklyFigure === shown.weeklyFigure && saved.targets.length === shown.targets.length
    && saved.targets.every((t, i) => t.category === shown.targets[i].category && t.weeklyMinor === shown.targets[i].weeklyMinor);
  if (saved && sameAsSaved) {
    await ctx.say('reply', planCopy.planProposal(proposalLines(saved), 'saved'));
    return true;
  }
  state.flow = { type: 'plan_build', proposal: structuredClone(shown), at: ctx.now.toISOString() };
  await ctx.say('question', planCopy.planProposal(proposalLines(shown), saved ? 'replace' : undefined));
  return true;
}

/**
 * The plan as the read-back shows it (and as a yes saves it): the top PLAN_TOP_CATEGORIES named targets unchanged, and every other
 * target folded into one "Everything else" holding the rest of the weekly figure (the spare stays inside it, as spareMinor). The
 * targets still sum to the weekly figure exactly. A category without a target of its own is then counted in everything else.
 */
export function readBackPlan(plan: CategoryPlan): CategoryPlan {
  // Owner test, 16 Nov 2026: "Other" beside "Everything else" read as the same thing twice. Spending with no category of its own is
  // part of everything else, never a named line.
  const top = plan.targets.filter((t) => t.category !== EVERYTHING_ELSE && t.category !== 'Other').slice(0, PLAN_TOP_CATEGORIES);
  const folded = plan.targets.filter((t) => !top.includes(t));
  const rest = plan.weeklyFigure - top.reduce((s, t) => s + t.weeklyMinor, 0);
  const baseline = folded.reduce((s, t) => s + (t.baselineMinor ?? 0), 0);
  const { spareMinor: _spare, ...base } = plan;
  return {
    ...base,
    targets: [...top.map((t) => ({ ...t })), ...(rest > 0 ? [{ category: EVERYTHING_ELSE, weeklyMinor: rest, baselineMinor: baseline }] : [])],
    ...(rest > 0 && plan.spareMinor ? { spareMinor: plan.spareMinor } : {}),
  };
}

/** Run 8, question 177: the plan with this week's weekly income and bills (WeekPlan.incomeWeekly, obligationsWeekly) kept on it. */
export function withIncomeAndBills(plan: CategoryPlan, snap: Pick<Snapshot, 'plan'>): CategoryPlan {
  return { ...plan, incomeWeeklyMinor: snap.plan.incomeWeekly, billsWeeklyMinor: snap.plan.obligationsWeekly };
}

/** The read-back's figures: the top named targets as they are, and everything else as the rest of the weekly figure (spare named). */
export function proposalLines(plan: CategoryPlan): Parameters<typeof planCopy.planProposal>[0] {
  const named = plan.targets.filter((t) => t.category !== EVERYTHING_ELSE && t.category !== 'Other');
  const top = named.slice(0, PLAN_TOP_CATEGORIES).map((t) => ({ category: t.category, amount: t.weeklyMinor }));
  const rest = plan.targets.filter((t) => !top.some((x) => x.category === t.category)).reduce((s, t) => s + t.weeklyMinor, 0);
  return {
    weeklyFigure: plan.weeklyFigure, weeks: plan.basis.weeks, top,
    ...(rest > 0 ? { rest: { amount: rest, ...(plan.spareMinor ? { spare: plan.spareMinor } : {}) } } : {}),
  };
}

/** Review fix 4 (H5): money back this week for a kind bought before it, said beside the kind's figure as the breakdown does. */
function backLine(category: PlanCategory, back: Pence): string {
  return back > 0 ? `\n${askCopy.backForKind(money(back), category === EVERYTHING_ELSE ? 'other things' : category.toLowerCase())}` : '';
}

async function statusTurn(state: UserState, read: Extract<PlanSentence, { kind: 'status' }>, ctx: PlanTurnCtx): Promise<boolean> {
  // No plan saved, or this week has no figure to scale it to: the text is routed exactly as before (FAIL-SAFE: no new reply to an old
  // sentence without a plan).
  const plan = weekPlanOf(state, ctx.snap);
  if (!plan) return noPlanStatus(read, ctx);
  const asked = read.category;
  const category = asked === EVERYTHING_ELSE ? EVERYTHING_ELSE : planCategoryOf(plan, asked as Category);
  const both = spentAndBackByPlanCategory(plan, ctx.snap.analysis.txns, obligationTxnIds(ctx.snap.analysis), ctx.snap.plan.countFrom, ctx.snap.today, ctx.snap.analysis.rules);
  const byCategory = both.spent;
  const spent = byCategory.get(category) ?? 0;
  const back = both.back.get(category) ?? 0;
  const limit = limitOf(plan, category);
  const own = category === asked;
  const askedName = own ? undefined : (asked as string);
  const spare = category === EVERYTHING_ELSE ? spareThisWeek(plan, byCategory, ctx.snap.day.remainingWeek) : 0;
  // Hardening round 5 (rig R4-T3, food figure): the plan said "£107 for food" and "how's food" said £91: this is a part week (joined
  // mid-week), so its target is scaled. The full week's figure is said beside it, in the same line.
  const saved = ctx.snap.plan.prorated ? reviewPlanOf(state) : undefined;
  const fullWeek = saved ? limitOf(saved, category) : undefined;
  await ctx.say('reply', planCopy.categoryStatus({
    category, spent, limit, ...(askedName ? { asked: askedName } : {}), ...(spare > 0 ? { spare } : {}),
    ...(fullWeek !== undefined && fullWeek > limit ? { fullWeek } : {}),
  }) + backLine(category, back));
  return true;
}

/**
 * Hardening round 4 (rig R3-T3 PLAN-3): "how's food" with no budget by category in use. Answered from the records for THIS week (the
 * model said "Food's £196 this month so far"): the week so far, then the same days last week as a second line when there was any.
 * "everything else" has no meaning without a plan, so it is routed as before.
 */
async function noPlanStatus(read: Extract<PlanSentence, { kind: 'status' }>, ctx: PlanTurnCtx): Promise<boolean> {
  const category = read.category;
  if (category === EVERYTHING_ELSE) return false;
  const { snap } = ctx;
  const only = { targets: [{ category, weeklyMinor: 0 }] } as unknown as Pick<CategoryPlan, 'targets'>;
  const bills = obligationTxnIds(snap.analysis);
  const now = spentAndBackByPlanCategory(only, snap.analysis.txns, bills, snap.plan.countFrom, snap.today, snap.analysis.rules);
  const spent = now.spent.get(category) ?? 0;
  const before = spentByPlanCategory(only, snap.analysis.txns, bills, addDays(snap.plan.countFrom, -7), addDays(snap.today, -7), snap.analysis.rules).get(category) ?? 0;
  await ctx.say('reply', planCopy.categoryWeekNoPlan({ category, spent, ...(before > 0 ? { lastWeek: before } : {}) }) + backLine(category, now.back.get(category) ?? 0));
  return true;
}

// ---- the read-back's answer ("Use this?") ------------------------------------------------------------------------------------------

/** The example in the saved line: the first named target's word when the turn reads it back, else "food". */
function exampleWord(plan: CategoryPlan): string {
  const first = plan.targets.find((t) => t.category !== EVERYTHING_ELSE)?.category;
  if (!first) return 'food';
  const words = [first.toLowerCase(), ...CATEGORY_WORDS.filter(([, c]) => c === first).map(([w]) => w)];
  const reads = (w: string) => { const r = readPlanSentence(`how's ${w}`); return r?.kind === 'status' && r.category === first; };
  return words.find(reads) ?? 'food';
}

/**
 * The answer to "Use this?" (flow plan_build). Yes: the read-back plan is saved, one undo entry. No: nothing saved, one line. Anything
 * else, or the flag now off: the flow is dropped and the text read fresh (returns false). FAIL-SAFE: only a plain yes saves.
 */
export async function planFlowTurn(
  state: UserState, flow: Extract<FlowState, { type: 'plan_build' }>, reply: 'yes' | 'no' | 'other',
  ctx: { say: Say; remember: (change: UndoChange) => void },
): Promise<boolean> {
  state.flow = undefined;
  if (!planOn() || reply === 'other') return false;
  if (reply === 'no') { await ctx.say('reply', planCopy.planKept()); return true; }
  const proposal = flow.proposal;
  if (proposal.status !== 'ready' || proposal.targets.length === 0 || proposal.currency !== accountCurrency(state)) {
    await ctx.say('reply', planCopy.planKept());
    return true;
  }
  const before = state.categoryPlan ? structuredClone(state.categoryPlan) : null;
  state.categoryPlan = structuredClone(proposal);
  ctx.remember({ kind: 'category_plan', before, saved: structuredClone(proposal) });
  await ctx.say('reply', planCopy.planSaved(exampleWord(proposal)));
  return true;
}

/**
 * Undo of a saved plan: the plan before it is put back (or the plan removed when there was none), but only while the plan is still
 * exactly the one saved; a plan changed since is left as it is ('changed', nothing touched).
 */
export function undoCategoryPlan(state: UserState, ch: Extract<UndoChange, { kind: 'category_plan' }>): 'removed' | 'restored' | 'changed' {
  if (JSON.stringify(state.categoryPlan ?? null) !== JSON.stringify(ch.saved)) return 'changed';
  if (ch.before) { state.categoryPlan = structuredClone(ch.before); return 'restored'; }
  delete state.categoryPlan;
  return 'removed';
}

// ---- suggestions (task 12.3) ------------------------------------------------------------------------------------------------------

/** The engine's suggestion for the plan in use now (no snooze or weekly check here), or undefined. */
function findSuggestion(state: UserState, plan: CategoryPlan, snap: Snapshot, now: Date, skipCategories?: ReadonlySet<PlanCategory>): PlanSuggestion | undefined {
  return suggestPlanChange({
    ...(skipCategories && skipCategories.size > 0 ? { skipCategories } : {}),
    plan, txns: snap.analysis.txns, obligationTxnIds: obligationTxnIds(snap.analysis), rules: snap.analysis.rules,
    today: snap.today, weeklyFigure: snap.plan.budget, goals: state.goals, at: now.toISOString(),
    // Run 8, questions 177 and 180: income and bills now, and the actual income less bills of each past calendar week (from the payments).
    incomeWeeklyMinor: snap.plan.incomeWeekly, billsWeeklyMinor: snap.plan.obligationsWeekly,
    incomeLessBillsWeek: actualIncomeLessBills(snap.analysis),
  }) ?? undefined;
}

/**
 * Run 8, question 179: a suggestion offered and still not answered by the first Sunday after it was offered was ignored: suggestions are
 * snoozed (14 days from its day, 28 from the second in a row) and the offer is closed. Changes only the saved plan's suggestion fields.
 */
export function settleIgnored(plan: CategoryPlan, today: IsoDay): void {
  const settled = settleIgnoredSuggestion(plan, today);
  if (!settled) return;
  plan.suggestSnoozedUntil = settled.suggestSnoozedUntil;
  plan.suggestIgnores = settled.suggestIgnores;
  delete plan.suggestOfferedDay;
}

/** Run 8, question 179: a yes or a no answers the offer: it is closed and the ignored count goes back to 0. */
function answered(plan: CategoryPlan): void {
  delete plan.suggestOfferedDay;
  delete plan.suggestIgnores;
}

/**
 * The suggestion as it is said: one prompt with one '?'. A goal name that would break the message (a second '?', a banned word) is left
 * out; a prompt that still does not pass checkMessage is not offered (undefined).
 */
export function suggestionText(state: UserState, s: PlanSuggestion): string | undefined {
  const goalName = s.goalId ? state.goals.find((g) => g.id === s.goalId && g.status === 'active')?.name : undefined;
  const words = (withGoal: boolean) => planCopy.suggestionPrompt({
    reason: s.reason, category: s.category, fromCategory: s.fromCategory, shop: s.shop,
    oldTargetMinor: s.oldTargetMinor ?? 0, newTargetMinor: s.newTargetMinor ?? 0, changeMinor: s.changeMinor, weeks: SUGGEST_LOOK_WEEKS,
    ...(withGoal && goalName ? { goalName } : {}),
  });
  for (const text of goalName ? [words(true), words(false)] : [words(false)]) {
    if (checkMessage(text, 'question').length === 0) return text;
  }
  return undefined;
}

/**
 * Task 12.3: the plan suggestion for this Sunday's review, with its words, or undefined (then the review is exactly as it would be
 * without one). Only with the flag on and a plan in use (reviewPlanOf), not snoozed, none offered this week yet, and only when the
 * engine finds a change that matters. Nothing is changed here: the scheduler calls suggestionOffered once the review is really sent.
 */
export function reviewSuggestion(state: UserState, snap: Snapshot, now: Date, env: Env = process.env): { suggestion: PlanSuggestion; text: string } | undefined {
  const plan = reviewPlanOf(state, env);
  if (!plan) return undefined;
  settleIgnored(plan, snap.today); // run 8, question 179: last week's offer left unanswered rests suggestions first
  if (!suggestionAllowed(plan, snap.today)) return undefined;
  // Run 8 task 18.2 rework 1 (PLAN_AUTO_ENABLED=1 only): a category resting after an undone automatic change is passed over, so the
  // next change worth making can still come. Unset: no categories are passed over, exactly as before.
  const suggestion = findSuggestion(state, plan, snap, now, planAutoOn(env) ? blockedCategories(state, snap.today) : undefined);
  const text = suggestion ? suggestionText(state, suggestion) : undefined;
  return suggestion && text ? { suggestion, text } : undefined;
}

/**
 * The suggestion went out (the review was sent, or the answer to "any suggestions"): it waits for a yes or a no; one a week at most.
 * Run 8, question 179: the day it went out is kept (suggestOfferedDay) until a yes or a no; still there on the next Sunday, it was ignored.
 */
export function suggestionOffered(state: UserState, s: PlanSuggestion, now: Date): void {
  if (state.categoryPlan) {
    state.categoryPlan.lastSuggestWeek = s.weekStart;
    state.categoryPlan.suggestOfferedDay = toLocalIsoDay(now, timeZoneFor(state.profile));
  }
  state.flow = { type: 'plan_suggest', suggestion: structuredClone(s), at: now.toISOString() };
}

/** A money question older than this is let go before a new one is asked (brain/context.ts releaseStaleQuestion's 24 hours). */
const QUESTION_OPEN_MS = 24 * 3_600_000;

/**
 * Rework 12.3: a money question Stash asked is still waiting for its answer (no askedAt, or asked within 24 hours: the same rule the
 * Sunday review's prompt uses, scheduler.ts moneyQuestionWaiting). Reads only.
 */
export function moneyQuestionOpen(state: UserState, now: Date): boolean {
  return state.questions.some((q) => q.status === 'asked' && (!q.askedAt || now.getTime() - Date.parse(q.askedAt) <= QUESTION_OPEN_MS));
}

/** "any suggestions", "do you have any suggestions for my budget", "how can I improve my budget". */
const SUGGEST_SHAPES: RegExp[] = [
  /^(?:(?:do\s+you\s+have|have\s+you\s+got|got)\s+)?any\s+suggestions?(?:\s+(?:for|about|on)\s+(?:my|the)\s+(?:budget|plan|spending|categories)(?:\s+by\s+category)?)?$/,
  /^(?:(?:do\s+you\s+have|have\s+you\s+got|got)\s+)?any\s+(?:ideas|changes)\s+(?:for|to)\s+(?:my|the)\s+(?:budget|plan)(?:\s+by\s+category)?$/,
  /^(?:what\s+)?would\s+you\s+change\s+(?:anything\s+)?(?:in|about)\s+my\s+(?:budget|plan)(?:\s+by\s+category)?$/,
  /^(?:should|can|could)\s+i\s+(?:change|improve|tweak|adjust)\s+my\s+(?:budget|plan)(?:\s+by\s+category)?$/,
  /^how\s+(?:can|could|should)\s+i\s+(?:improve|change|tweak|adjust)\s+my\s+(?:budget|plan)(?:\s+by\s+category)?$/,
  /^(?:suggest|recommend)\s+(?:a\s+change|changes|something)(?:\s+(?:to|for)\s+my\s+(?:budget|plan))?$/,
];

/**
 * Is this the whole of an "any suggestions" sentence? FAIL-SAFE (a user's sentence): anchored shapes only, no digit or amount word;
 * anything else is false and the router reads it as before.
 */
export function readSuggestSentence(raw: string): boolean {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 120) return false;
  if (/[0-9£₦$€]|\b(?:quid|pounds?|naira|grand|k)\b/i.test(raw)) return false;
  const t = normalise(raw);
  return !!t && SUGGEST_SHAPES.some((re) => re.test(t));
}

/**
 * Task 12.3, the router's "any suggestions" hook (beside planTurn). With a plan in use: the engine's suggestion now (asked for, so the
 * snooze and the one-a-week rule do not hold it back), or one line saying there is nothing to change. With no plan in use, or the
 * flag unset: false, and the text is routed exactly as before.
 */
export async function planSuggestTurn(state: UserState, raw: string, ctx: PlanTurnCtx): Promise<boolean> {
  if (!planOn() || !readSuggestSentence(raw)) return false;
  const plan = reviewPlanOf(state);
  if (!plan) return false;
  settleIgnored(plan, ctx.snap.today); // run 8, question 179: an earlier offer left unanswered is counted before a new one is made
  // Rework 12.3: one open question at a time. With a money question still waiting, no suggestion is offered and no flow is opened, so a
  // bare "1" or "yes" that follows still answers that question (FAIL-SAFE: the plan is never changed by an answer meant for another).
  if (moneyQuestionOpen(state, ctx.now)) { await ctx.say('reply', planCopy.suggestionAfterQuestion()); return true; }
  const suggestion = findSuggestion(state, plan, ctx.snap, ctx.now);
  const text = suggestion ? suggestionText(state, suggestion) : undefined;
  if (!suggestion || !text) { await ctx.say('reply', planCopy.suggestionNone()); return true; }
  suggestionOffered(state, suggestion, ctx.now);
  await ctx.say('question', text);
  return true;
}

/** The plan to save after a yes, and its one line, or why nothing changes. */
function appliedPlan(state: UserState, current: CategoryPlan, s: PlanSuggestion, snap: Snapshot): { plan: CategoryPlan; line: string } | { line: string } {
  if (s.reason === 'income_or_bills_changed') {
    // A rebuild is made fresh from the engine now (the offer named only the weekly figures), in the read-back shape.
    if (current.weeklyFigure !== s.oldTargetMinor || snap.plan.budget === current.weeklyFigure) return { line: planCopy.planChangedSince() };
    const build = categoryPlanFromAnalysis(snap.analysis, { weeklyFigure: snap.plan.budget, currency: accountCurrency(state), today: snap.today });
    if (build.plan.status !== 'ready' || build.plan.targets.length === 0) return { line: planCopy.suggestionCannotRebuild() };
    const plan = withIncomeAndBills(readBackPlan(build.plan), snap); // run 8, question 177: the rebuilt plan keeps income and bills now
    return { plan, line: planCopy.suggestionRebuilt({ from: current.weeklyFigure, to: plan.weeklyFigure }) };
  }
  const plan = applyPlanSuggestion(current, s);
  if (!plan || !s.category) return { line: planCopy.planChangedSince() };
  const from = planLimit(current, s.category);
  const to = planLimit(plan, s.category);
  if (s.reason === 'under_target') return { plan, line: planCopy.suggestionLowered({ category: s.category, from, to, change: s.changeMinor }) };
  const payer = s.fromCategory
    ? { category: s.fromCategory, from: planLimit(current, s.fromCategory), to: planLimit(plan, s.fromCategory) }
    : undefined;
  return { plan, line: planCopy.suggestionRaised({ category: s.category, from, to, change: s.changeMinor, ...(payer ? { payer } : {}) }) };
}

/**
 * The answer to a suggestion (flow plan_suggest). Yes: applied to the saved plan (or rebuilt), one undo entry, old and new in one
 * line, suggestions rest SUGGEST_SNOOZE_YES_DAYS. Undo puts the earlier targets back and leaves suggestions resting as a no would
 * (the entry's `before` carries that snooze, so an undone yes is not offered again the next Sunday). No: nothing changes, they rest
 * SUGGEST_SNOOZE_NO_DAYS. Anything else, or the flag now off: the flow is dropped and the text read fresh (returns false).
 * FAIL-SAFE: only a plain yes changes the plan; a plan that changed since the offer is left as it is.
 */
export async function planSuggestFlowTurn(
  state: UserState, flow: Extract<FlowState, { type: 'plan_suggest' }>, reply: 'yes' | 'no' | 'other',
  ctx: { snap: Snapshot; say: Say; remember: (change: UndoChange) => void },
): Promise<boolean> {
  state.flow = undefined;
  if (!planOn() || reply === 'other') return false;
  const today = ctx.snap.today;
  const current = reviewPlanOf(state);
  if (!current) { await ctx.say('reply', planCopy.planChangedSince()); return true; }
  const s = flow.suggestion;
  // Run 8, question 179 (review round 1): a yes or a no answers the offer (closed, the ignored count back to 0), also a yes that finds
  // the plan changed since: its targets are left exactly as they are, but the reply is never later counted as an ignore.
  answered(current);
  if (reply === 'no') {
    current.suggestSnoozedUntil = snoozeUntil(current.suggestSnoozedUntil, today, SUGGEST_SNOOZE_NO_DAYS);
    await ctx.say('reply', planCopy.suggestionKept());
    return true;
  }
  const out: { plan?: CategoryPlan; line: string } = s.currency === current.currency
    ? appliedPlan(state, current, s, ctx.snap) : { line: planCopy.planChangedSince() };
  if (!out.plan) { await ctx.say('reply', out.line); return true; }
  // (run 8, question 179: the applied plan carries no waiting offer and no ignored count: the yes answered it)
  const { suggestOfferedDay: _offered, suggestIgnores: _ignores, ...applied } = out.plan;
  const saved: CategoryPlan = {
    ...applied,
    suggestSnoozedUntil: snoozeUntil(current.suggestSnoozedUntil, today, SUGGEST_SNOOZE_YES_DAYS),
    ...(current.lastSuggestWeek ? { lastSuggestWeek: current.lastSuggestWeek } : {}),
  };
  if (saved.targets.reduce((n, t) => n + t.weeklyMinor, 0) !== saved.weeklyFigure) { await ctx.say('reply', planCopy.planChangedSince()); return true; }
  // (current was answered above, so the undo entry's `before` below is closed too: an undone yes is not counted as ignored)
  const before: CategoryPlan = { ...structuredClone(current), suggestSnoozedUntil: snoozeUntil(current.suggestSnoozedUntil, today, SUGGEST_SNOOZE_NO_DAYS) };
  state.categoryPlan = saved;
  ctx.remember({ kind: 'category_plan', before, saved: structuredClone(saved) });
  await ctx.say('reply', out.line);
  return true;
}

// ---- run 8: the one offer to build a plan (question 175) -------------------------------------------------------------------------

/** The ask-once ledger key of the offer (brain/knowledge.ts). It is asked once, ever. */
export const PLAN_OFFER_KEY = 'plan:offer';

/**
 * Run 8, question 175: "how's food" (any category status sentence) with no plan in use is answered exactly as before, and that answer
 * may carry one offer, "Want a budget built from your spending?". True when the offer may ride this turn's answer: the flag is on, the
 * whole text is a status sentence, no plan is in use, no flow and no money question is waiting, the engine could build a ready plan
 * now (so a yes is never met with "not enough weeks"), and the ledger has never had the offer (asked once: answered, declined or
 * ignored, it is never made again). Reads only.
 */
export function planOfferDue(state: UserState, raw: string, snap: Snapshot, now: Date, env: Env = process.env): boolean {
  if (!planOn(env) || readPlanSentence(raw)?.kind !== 'status') return false;
  if (reviewPlanOf(state, env) || state.flow || moneyQuestionOpen(state, now)) return false;
  if ((state.asked ?? []).some((e) => e.key.toLowerCase() === PLAN_OFFER_KEY) || !shouldAsk(state, PLAN_OFFER_KEY, now)) return false;
  const build = categoryPlanFromAnalysis(snap.analysis, { weeklyFigure: snap.plan.budget, currency: accountCurrency(state), today: snap.today });
  return build.plan.status === 'ready' && build.plan.targets.length > 0;
}

/**
 * Say it how you like (20 Nov 2026, brain/actionWords.ts): "set my weekly budget to £200" may carry the same one offer when no plan is in
 * use, it was never made, nothing is waiting and the engine could build a ready plan now. Reads only.
 */
export function planOfferFitsBudgetAsk(state: UserState, snap: Snapshot, now: Date, env: Env = process.env): boolean {
  if (!planOn(env) || reviewPlanOf(state, env) || state.flow || moneyQuestionOpen(state, now)) return false;
  if ((state.asked ?? []).some((e) => e.key.toLowerCase() === PLAN_OFFER_KEY) || !shouldAsk(state, PLAN_OFFER_KEY, now)) return false;
  const build = categoryPlanFromAnalysis(snap.analysis, { weeklyFigure: snap.plan.budget, currency: accountCurrency(state), today: snap.today });
  return build.plan.status === 'ready' && build.plan.targets.length > 0;
}

/**
 * The answer with the offer as its last line, opening the plan_offer flow and recording the ask, or undefined (nothing changes: the
 * answer goes as it is). Only an answer with no question of its own carries it (one '?' a message), and only when the whole still
 * passes checkMessage as a question. FAIL-SAFE: never a second message.
 */
export function withPlanOffer(state: UserState, text: string, now: Date): string | undefined {
  if (text.includes('?') || state.flow) return undefined;
  const joined = `${text}\n\n${planCopy.planOffer()}`;
  if (checkMessage(joined, 'question').length > 0) return undefined;
  state.flow = { type: 'plan_offer', at: now.toISOString() };
  recordAsk(state, PLAN_OFFER_KEY, 'asked', now);
  return joined;
}

/**
 * The answer to "Want a budget built from your spending?" (flow plan_offer). Yes: the build read-back as for "build my budget from my
 * spending" (nothing saved before its own "Use this?"). No: one line, never offered again. Anything else, or the flag now off: the flow
 * is dropped and the text read fresh (returns false; the offer is not made again either). FAIL-SAFE: nothing is saved here.
 */
export async function planOfferFlowTurn(state: UserState, reply: 'yes' | 'no' | 'other', ctx: PlanTurnCtx): Promise<boolean> {
  state.flow = undefined;
  if (!planOn() || reply === 'other') return false;
  if (reply === 'no') {
    settleAsk(state, PLAN_OFFER_KEY, 'declined', ctx.now);
    await ctx.say('reply', planCopy.planOfferDeclined());
    return true;
  }
  settleAsk(state, PLAN_OFFER_KEY, 'answered', ctx.now);
  return buildTurn(state, ctx);
}

// ---- run 8: the basket question's "its category is over target" (question 155) ----------------------------------------------------

/**
 * Run 8, question 155: for the basket question's caller (brain/events.ts -> basketAsk.ts habitMatters). With a plan in use this week, a
 * habit is "over target" when its category (the most common among its visits) has a target of its own and this week's everyday spending
 * in it is over that target (week-scaled, as "how's food" reads it). Undefined with no plan in use (flag off, none saved, another
 * currency, no figure this week): the question is decided exactly as before.
 */
export function categoryOverTargetFor(state: UserState, snap: Snapshot, env: Env = process.env): ((habit: Habit) => boolean) | undefined {
  const plan = weekPlanOf(state, snap, env);
  if (!plan) return undefined;
  const byId = new Map(snap.analysis.txns.map((t) => [t.id, t]));
  let spent: Map<PlanCategory, Pence> | undefined;
  return (habit) => {
    const category = planCategoryOf(plan, habitCategory(habit, byId));
    if (category === EVERYTHING_ELSE) return false;
    const limit = limitOf(plan, category);
    if (limit <= 0) return false;
    spent ??= spentThisWeek(plan, snap);
    return (spent.get(category) ?? 0) > limit;
  };
}

// ---- run 8, task 18.2: small plan changes without asking (PLAN_AUTO_ENABLED) -----------------------------------------------------
// The owner's answer to question 165. With PLAN_AUTO_ENABLED=1 (and CATEGORY_PLAN_ENABLED=1), the Sunday review's plan suggestion is
// MADE, not asked, when it is small (engine/planSuggest.ts smallPlanChange: it only moves money between two categories, the weekly total
// never changes, and it is at most the larger of 10% of the week and £10 / ₦20,000); the review says so in one line. Everything else
// asks exactly as before (a rebuild always asks). At most one automatic change a week. "undo" within 7 days puts the plan back exactly
// and rests those two categories for 28 days (neither changed nor asked about at the review). "stop changing my budget" turns it off for
// that person for good; "you can change my budget" turns it back on.
// With the flag unset (anything but exactly '1'): every function here returns before reading anything, and every change still asks.

/** Automatic plan changes are on only when PLAN_AUTO_ENABLED is exactly '1' and the budget by category is on (planOn). */
export function planAutoOn(env: Env = process.env): boolean {
  return featureOn(env, 'PLAN_AUTO_ENABLED') && planOn(env);
}

/**
 * What the Sunday review does with this week's suggestion (reviewSuggestion found it) when automatic changes are on:
 *  - 'auto': `line` is said in the review instead of the question, and the change is made by `done`, which the scheduler calls only once
 *    that review has gone (its afterSend, not refused: rework 1);
 *  - 'hold': it touches a category resting after an undo: neither made nor asked (an undo reads as a no to those two categories);
 *  - undefined: asked exactly as before (flag unset, the person said stop, one already made this week, or it is not small).
 * The auto change is not an offer: no flow is opened and nothing waits for an answer (so it is never counted as an ignored suggestion).
 */
export function reviewAutoChange(
  state: UserState, s: PlanSuggestion, snap: Snapshot, now: Date, env: Env = process.env,
): { kind: 'auto'; line: string; done: () => void } | { kind: 'hold' } | undefined {
  if (!planAutoOn(env)) return undefined;
  const plan = reviewPlanOf(state, env);
  if (!plan || plan.currency !== s.currency) return undefined;
  const today = snap.today;
  const cats = autoCategories(s);
  if (cats.some((c) => autoBlocked(state.planAuto?.blockedUntil, c, today))) return { kind: 'hold' };
  if (cats.length !== 2 || !autoChangeAllowed(state.planAuto, cats, today) || !smallPlanChange(plan, s)) return undefined;
  const line = planCopy.autoChangeLine({ from: cats[0], to: cats[1], change: s.changeMinor });
  if (checkMessage(line, 'reply').length > 0) return undefined;
  return { kind: 'auto', line, done: () => applyAutoChange(state, s, cats, now, today) };
}

/**
 * The review carrying the line was sent: the change is made on the saved plan (targets still sum to the weekly figure exactly), the
 * week's suggestion is used (lastSuggestWeek) and suggestions rest SUGGEST_SNOOZE_YES_DAYS as after a yes. The plan before and after is
 * kept (planAuto.last) so "undo" can put it back exactly.
 */
function applyAutoChange(state: UserState, s: PlanSuggestion, cats: PlanCategory[], now: Date, today: IsoDay): void {
  const current = state.categoryPlan;
  if (!current) return;
  const before = structuredClone(current);
  const applied = smallPlanChange(before, s);
  if (!applied) return;
  const saved: CategoryPlan = {
    ...applied, lastSuggestWeek: s.weekStart, suggestSnoozedUntil: snoozeUntil(before.suggestSnoozedUntil, today, SUGGEST_SNOOZE_YES_DAYS),
  };
  state.categoryPlan = saved;
  state.planAuto = {
    ...state.planAuto,
    last: {
      at: now.toISOString(), day: today, suggestionId: s.id, categories: [...cats], changeMinor: s.changeMinor, before, after: structuredClone(saved),
      turn: turnMark(state), // (run 9 task 20.1: called once the review is in the outbox, so the review itself is part of the mark)
    },
  };
}

// (rework 1: "my plan" too, a leading "no", a trailing "lol" / "haha", and "now" on the on phrase)
const AUTO_LEAD = '(?:no[,!.]?\\s+)?';
const AUTO_TAIL = '(?:\\s+(?:lol|haha|ha|pls))?';
const AUTO_WHAT = '(?:budget(?:\\s+by\\s+category|\\s+categories)?|plan)';
const AUTO_OFF_SHAPES: RegExp[] = [
  new RegExp(`^${AUTO_LEAD}(?:stop|quit)\\s+(?:changing|adjusting|tweaking)\\s+(?:my|the)\\s+${AUTO_WHAT}(?:\\s+(?:without\\s+asking(?:\\s+me)?|on\\s+your\\s+own|automatically|yourself))?${AUTO_TAIL}$`),
  new RegExp(`^${AUTO_LEAD}(?:don't|dont|do\\s+not)\\s+(?:change|adjust|tweak)\\s+my\\s+${AUTO_WHAT}\\s+(?:without\\s+asking(?:\\s+me)?|on\\s+your\\s+own|automatically|yourself)${AUTO_TAIL}$`),
];
const AUTO_ON_SHAPES: RegExp[] = [
  new RegExp(`^you\\s+can\\s+(?:change|adjust|tweak)\\s+my\\s+${AUTO_WHAT}(?:\\s+(?:again|now))?(?:\\s+(?:without\\s+asking(?:\\s+me)?|on\\s+your\\s+own|yourself))?(?:\\s+(?:again|now))?${AUTO_TAIL}$`),
  new RegExp(`^(?:start|go\\s+back\\s+to)\\s+(?:changing|adjusting)\\s+my\\s+${AUTO_WHAT}\\s+again${AUTO_TAIL}$`),
];
const AUTO_UNDO_NAMED: RegExp[] = [
  /^(?:undo|reverse)\s+(?:the|that|your|my)\s+(?:budget|plan)\s+change$/,
  /^(?:undo|reverse)\s+(?:the|that|your)\s+change\s+(?:to|in)\s+my\s+(?:budget|plan)(?:\s+by\s+category)?$/,
  /^put\s+my\s+budget(?:\s+by\s+category)?\s+back(?:\s+as\s+it\s+was)?$/,
];

export type AutoSentence = 'off' | 'on' | 'undo' | 'undo_named';

/**
 * Is this the whole of an automatic-change sentence? FAIL-SAFE (a user's sentence): anchored shapes only, no digit or amount word, so
 * "can you change my budget", "you can't change my budget" and "stop changing my budget by £5" are not; the router reads them as before.
 * A bare "undo" ('undo') is the router's own undo sentence (rules.ts parseCorrection), never "undo the one before".
 */
export function readAutoSentence(raw: string, today: IsoDay): AutoSentence | null {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > 120) return null;
  if (/[0-9£₦$€]|\b(?:quid|pounds?|naira|grand|k)\b/i.test(raw)) return null;
  const t = normalise(raw);
  if (!t) return null;
  if (AUTO_OFF_SHAPES.some((re) => re.test(t))) return 'off';
  if (AUTO_ON_SHAPES.some((re) => re.test(t))) return 'on';
  if (AUTO_UNDO_NAMED.some((re) => re.test(t))) return 'undo_named';
  const cor = parseCorrection(raw, today);
  return cor?.type === 'undo' && !cor.older ? 'undo' : null;
}

/** Run 8 task 18.2 rework 1: the categories resting on `today` after an undone automatic change. */
function blockedCategories(state: UserState, today: IsoDay): Set<PlanCategory> {
  const out = new Set<PlanCategory>();
  for (const [c, until] of Object.entries(state.planAuto?.blockedUntil ?? {})) if (until && today < until) out.add(c as PlanCategory);
  return out;
}

/** A moment as the person's own local day and time, "YYYY-MM-DD HH:MM" (sorts as text; never drifts across a clock change). */
function localStamp(d: Date, state: UserState, dayOffset = 0): string {
  const tz = timeZoneFor(state.profile);
  const m = localMinutes(d, tz);
  return `${addDays(toLocalIsoDay(d, tz), dayOffset)} ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** The suggestion bookkeeping of a plan (which suggestion was offered when): never part of "the plan is as the change left it". */
const BOOKKEEPING = ['suggestSnoozedUntil', 'lastSuggestWeek', 'suggestOfferedDay', 'suggestIgnores'] as const;
const moneyOf = (p: CategoryPlan | undefined): string => {
  if (!p) return 'null';
  const rest: Partial<CategoryPlan> = { ...p };
  for (const k of BOOKKEEPING) delete rest[k];
  return JSON.stringify(rest);
};

/**
 * The plan to put back on undo: exactly the plan before the change, except a bookkeeping field that moved since the change (an offer
 * made after it), which is kept as it is now.
 */
function restored(before: CategoryPlan, after: CategoryPlan, now: CategoryPlan): CategoryPlan {
  const out = structuredClone(before) as unknown as Record<string, unknown>;
  for (const k of BOOKKEEPING) {
    if (JSON.stringify(now[k]) === JSON.stringify(after[k])) continue;
    if (now[k] === undefined) delete out[k];
    else out[k] = now[k];
  }
  return out as unknown as CategoryPlan;
}

/**
 * The router's automatic-change hook (before its own undo). Returns true when it answered the text.
 *  - "stop changing my budget" / "you can change my budget": the person's switch, one line.
 *  - "undo" (or "undo the budget change"): only when the latest automatic change is the last thing that happened (run 9 task 20.1:
 *    nothing from them or from Stash since the review, brain/lastThing.ts; the named sentence needs no such check) and not undone yet. Within AUTO_UNDO_DAYS: the plan goes back exactly as
 *    it was (only while it is still exactly as the change left it) and its two categories rest AUTO_BLOCK_DAYS. Later: said honestly,
 *    nothing changes (a bare "undo" only up to twice that window; after it the router reads it as before).
 * Anything else, or the flag unset: false, and the router reads the text exactly as before.
 */
export async function planAutoTurn(state: UserState, raw: string, ctx: PlanTurnCtx): Promise<boolean> {
  if (!planAutoOn()) return false;
  const said = readAutoSentence(raw, ctx.snap.today);
  if (!said) return false;
  if (said === 'off') {
    state.planAuto = { ...state.planAuto, off: true };
    await ctx.say('reply', planCopy.autoOff());
    return true;
  }
  if (said === 'on') {
    const { off: _off, ...rest } = state.planAuto ?? {};
    state.planAuto = rest;
    await ctx.say('reply', planCopy.autoOn());
    return true;
  }
  const last = state.planAuto?.last;
  if (!last || last.undone) return false;
  // Run 9 task 20.1 (R1): a bare "undo" means the automatic change only while it is the LAST thing that happened for this person (the
  // router's own rule, brain/lastThing.ts): nothing they said and nothing Stash sent since the review that made it. FAIL-SAFE: anything
  // since (an event, a question, a newer change of the router's, any message of Stash's), or a change saved without its turn: false, and
  // the router reads "undo" exactly as it does for anything else. Naming the budget ('undo_named') needs no such check (7 days).
  if (said === 'undo' && (!isLastTurn(state, last.turn) || (state.undo ?? []).some((r) => r.at > last.at))) return false;
  // Rework 1: the window is the person's own day and time, 7 days on (never milliseconds, which drift across a clock change).
  const madeAt = new Date(last.at);
  if (!Number.isFinite(madeAt.getTime())) return false;
  const nowStamp = localStamp(ctx.now, state);
  if (nowStamp < localStamp(madeAt, state)) return false;
  if (nowStamp > localStamp(madeAt, state, AUTO_UNDO_DAYS)) {
    if (said === 'undo' && nowStamp > localStamp(madeAt, state, 2 * AUTO_UNDO_DAYS)) return false;
    await ctx.say('reply', planCopy.autoUndoTooLate());
    return true;
  }
  // Rework 1: only the targets and amounts must be as the change left them (an offer made since does not stop the undo).
  const current = state.categoryPlan;
  if (!current || moneyOf(current) !== moneyOf(last.after)) {
    await ctx.say('reply', planCopy.planChangedSince());
    return true;
  }
  state.categoryPlan = restored(last.before, last.after, current);
  const until = addDays(ctx.snap.today, AUTO_BLOCK_DAYS);
  const blockedUntil = { ...state.planAuto?.blockedUntil };
  for (const c of last.categories) blockedUntil[c] = blockedUntil[c] && blockedUntil[c]! > until ? blockedUntil[c] : until;
  state.planAuto = { ...state.planAuto, last: { ...last, undone: true }, blockedUntil };
  await ctx.say('reply', planCopy.autoUndone(last.categories));
  return true;
}

/**
 * Hardening round 3 (rig T3 BANK-4): "remove the gym budget". There is no way to remove one budget from the chat, and a menu of guesses
 * was the reply. Now one plain line: no such budget (and the ones there are, or how to make some), or that one budget cannot be removed
 * on its own yet. Nothing changes. Null for any other text.
 */
export function budgetRemoveReply(state: UserState, raw: string, env: Env = process.env): string | null {
  const m = /^(?:please |can you |could you )?(?:remove|delete|cancel|drop|get rid of|scrap|stop|turn off) (?:the |my |our |that )?([a-z][a-z &'-]{0,24}?) budget$/.exec(normaliseText(raw).replace(/[.!]+$/, '').trim());
  if (!m) return null;
  const asked = m[1].trim();
  const plan = planOn(env) ? state.categoryPlan : undefined;
  const targets = plan?.targets.map((t) => t.category) ?? [];
  const hit = targets.find((c) => c.toLowerCase() === asked);
  if (hit) return planCopy.budgetCannotRemove(hit);
  return planCopy.noSuchBudget(asked, targets, planOn(env));
}

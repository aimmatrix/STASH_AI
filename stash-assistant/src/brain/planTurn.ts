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
import type { Category, CategoryPlan, CurrencyCode, FlowState, OutboundKind, Pence, PlanCategory, Snapshot, Txn, UndoChange, UserState } from '../types';
import { featureOn } from '../features';
import { categoryPlanFromAnalysis, EVERYTHING_ELSE, planCategoryOf, spentByPlanCategory } from '../engine/categoryPlan';
import { obligationTxnIds } from '../engine/analyse';
import { spendEffect } from '../engine/filters';
import { planForWeek } from '../engine/week';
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
 * OWNER QUESTION: the word list (drinks? gym?) is a default.
 */
export const CATEGORY_WORDS: readonly (readonly [string, PlanCategory])[] = ([
  ['food shopping', 'Food'], ['grocery shopping', 'Food'], ['food', 'Food'], ['groceries', 'Food'], ['grocery', 'Food'],
  ['eating out', 'Food'], ['takeaways', 'Food'], ['takeaway', 'Food'], ['takeouts', 'Food'], ['restaurants', 'Food'],
  ['dining out', 'Food'], ['meals out', 'Food'], ['meals', 'Food'], ['lunches', 'Food'],
  ['going out', 'Entertainment'], ['nights out', 'Entertainment'], ['night out', 'Entertainment'], ['fun money', 'Entertainment'],
  ['fun', 'Entertainment'], ['entertainment', 'Entertainment'], ['leisure', 'Entertainment'], ['socialising', 'Entertainment'],
  ['socializing', 'Entertainment'], ['hobbies', 'Entertainment'],
  ['transport', 'Transport'], ['travel', 'Transport'], ['getting around', 'Transport'], ['commuting', 'Transport'],
  ['commute', 'Transport'], ['trains', 'Transport'], ['buses', 'Transport'], ['taxis', 'Transport'], ['ubers', 'Transport'],
  ['fuel', 'Transport'], ['petrol', 'Transport'],
  ['shopping', 'Shopping'], ['clothes', 'Shopping'],
  ['health', 'Health'], ['healthcare', 'Health'], ['pharmacy', 'Health'], ['medicine', 'Health'],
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
  const shown = readBackPlan(plan);
  state.flow = { type: 'plan_build', proposal: structuredClone(shown), at: ctx.now.toISOString() };
  await ctx.say('question', planCopy.planProposal(proposalLines(shown)));
  return true;
}

/**
 * The plan as the read-back shows it (and as a yes saves it): the top PLAN_TOP_CATEGORIES named targets unchanged, and every other
 * target folded into one "Everything else" holding the rest of the weekly figure (the spare stays inside it, as spareMinor). The
 * targets still sum to the weekly figure exactly. A category without a target of its own is then counted in everything else.
 */
export function readBackPlan(plan: CategoryPlan): CategoryPlan {
  const top = plan.targets.filter((t) => t.category !== EVERYTHING_ELSE).slice(0, PLAN_TOP_CATEGORIES);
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

/** The read-back's figures: the top named targets as they are, and everything else as the rest of the weekly figure (spare named). */
export function proposalLines(plan: CategoryPlan): Parameters<typeof planCopy.planProposal>[0] {
  const named = plan.targets.filter((t) => t.category !== EVERYTHING_ELSE);
  const top = named.slice(0, PLAN_TOP_CATEGORIES).map((t) => ({ category: t.category, amount: t.weeklyMinor }));
  const rest = plan.targets.filter((t) => !top.some((x) => x.category === t.category)).reduce((s, t) => s + t.weeklyMinor, 0);
  return {
    weeklyFigure: plan.weeklyFigure, weeks: plan.basis.weeks, top,
    ...(rest > 0 ? { rest: { amount: rest, ...(plan.spareMinor ? { spare: plan.spareMinor } : {}) } } : {}),
  };
}

async function statusTurn(state: UserState, read: Extract<PlanSentence, { kind: 'status' }>, ctx: PlanTurnCtx): Promise<boolean> {
  // No plan saved, or this week has no figure to scale it to: the text is routed exactly as before (FAIL-SAFE: no new reply to an old
  // sentence without a plan).
  const plan = weekPlanOf(state, ctx.snap);
  if (!plan) return false;
  const asked = read.category;
  const category = asked === EVERYTHING_ELSE ? EVERYTHING_ELSE : planCategoryOf(plan, asked as Category);
  const byCategory = spentThisWeek(plan, ctx.snap);
  const spent = byCategory.get(category) ?? 0;
  const limit = limitOf(plan, category);
  const own = category === asked;
  const askedName = own ? undefined : (asked as string);
  const spare = category === EVERYTHING_ELSE ? spareThisWeek(plan, byCategory, ctx.snap.day.remainingWeek) : 0;
  await ctx.say('reply', planCopy.categoryStatus({
    category, spent, limit, ...(askedName ? { asked: askedName } : {}), ...(spare > 0 ? { spare } : {}),
  }));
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

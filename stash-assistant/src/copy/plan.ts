// The budget by category in the chat (task 12.2). Pure functions: every figure comes in as an argument, and every argument is an
// engine figure (engine/categoryPlan.ts targets, spentByPlanCategory, overByMinor, weeksNeeded; engine/week.ts for the review) or a
// difference of two of them made in brain/planTurn.ts. No model writes any of this. One '?' at most (the proposal's "Use this?"). Kind,
// plain words; none of the shame or jargon words in format.ts BANNED_WORDS.
//
// Callers wrap these in withCurrency (money() reads the current user's currency): the router already does.
import type { PlanCategory, Pence } from '../types';
import { threshold } from '../money';
import { money, plural } from './format';
import { overTail } from './replies';

/** "Everything else" mid-sentence reads as "everything else". */
const inLine = (c: PlanCategory): string => (c === 'Everything else' ? 'everything else' : c);

/**
 * The read-back before a yes: the top categories, then everything else (with the spare named), then "Use this?".
 *   Here's your £230 week by category, from your last 8 weeks of spending:
 *   Food: £52
 *   Transport: £32
 *   Shopping: £26
 *   Everything else: £120 (£84 of it spare)
 *   Use this?
 */
export function planProposal(i: {
  weeklyFigure: Pence; weeks: number; top: { category: PlanCategory; amount: Pence }[]; rest?: { amount: Pence; spare?: Pence };
}, mode?: 'saved' | 'replace'): string {
  const lines = [mode === 'saved'
    ? `Your ${money(i.weeklyFigure)} week by category, as saved:`
    : `Here's your ${money(i.weeklyFigure)} week by category, from your last ${plural(i.weeks, 'week', 'weeks')} of spending:`];
  for (const t of i.top) lines.push(`${t.category}: ${money(t.amount)}`);
  if (i.rest && i.rest.amount > 0) {
    const spare = i.rest.spare && i.rest.spare > 0 ? ` (${money(i.rest.spare)} of it spare)` : '';
    lines.push(`Everything else: ${money(i.rest.amount)}${spare}`);
  }
  lines.push(mode === 'saved' ? 'It still fits your spending, so there is nothing to change.' : mode === 'replace' ? 'Use this instead of your saved one?' : 'Use this?');
  return lines.join('\n');
}

/** Status 'need_more_history': one line saying how many more weeks. */
export function planNeedMoreWeeks(weeks: number): string {
  return `I need ${plural(weeks, 'more week', 'more weeks')} of your spending before I can build a budget by category.`;
}

/** Status 'no_history'. */
export function planNoHistory(): string {
  return "I can't see any everyday spending to build from yet, so I can't make a budget by category.";
}

/** Status 'over': said plainly with the amount over; no targets are offered (nothing invented). */
export function planOver(i: { overBy: Pence; weeklyFigure: Pence }): string {
  return `Even with some trims, a usual week of your spending comes to ${money(i.overBy)} more than your ${money(i.weeklyFigure)} week, so I can't split it by category yet.`;
}

/** The yes. `example` is a category word planTurn reads ("how's food" must be a sentence the turn answers: the spec checks it). */
export function planSaved(example: string): string {
  return `Done, I'll use that. Ask "how's ${example}" any time to see where it stands.`;
}

/** The no. */
export function planKept(): string {
  return "Okay, I won't use it.";
}

/**
 * "how's food", "what's left for going out": that plan category this week against its target.
 *  - `asked`: the category the person named, when it has no target of its own and is counted in everything else;
 *  - `limit` 0 or less: no target to compare with (everything else is only spare, or there is none): what is spent so far;
 *  - `spare`: said for everything else only (it is held in that target, never shown as part of its limit); the caller passes only
 *    what is really free this week (brain/planTurn.ts spareThisWeek), and nothing when that is 0.
 */
export function categoryStatus(i: {
  category: PlanCategory; asked?: string; spent: Pence; limit: Pence; spare?: Pence;
  /** Hardening round 5 (rig R4-T3, food figure): this is a part week (joined mid-week); the target in a full week, said beside it. */
  fullWeek?: Pence;
}): string {
  const spareLine = i.spare && i.spare > 0 ? ` Your week also has ${money(i.spare)} spare.` : '';
  const name = i.asked ?? i.category;
  if (i.limit <= 0) return `${name} has no target of its own: ${money(i.spent)} so far this week.${spareLine}`;
  const lead = i.asked ? `${i.asked} is part of ${inLine(i.category)}` : `${i.category}`;
  const part = i.fullWeek !== undefined && i.fullWeek > i.limit;
  const of = `${money(i.spent)} of ${money(i.limit)} this week${part ? ` (a part week), ${money(i.fullWeek!)} in a full week` : ''}`;
  // (A part week: the figure is a sentence of its own, so the "left" that follows is not read as the full week's.)
  const sep = part ? '. ' : ', ';
  const cap = (x: string) => (part ? x.charAt(0).toUpperCase() + x.slice(1) : x);
  if (i.spent < i.limit) return `${lead}: ${of}${sep}${part ? `${money(i.limit - i.spent)} left this week` : `${money(i.limit - i.spent)} left`}.${spareLine}`;
  if (i.spent === i.limit) return `${lead}: ${of}${sep}${cap('all of it used')}.${spareLine}`;
  // R8-4: "No stress" only for a small overshoot, by the pull replies' rule (copy/replies.ts overTail): a fifth of its own target.
  return `${lead}: ${of}${sep}${money(i.spent - i.limit)} over.${overTail(i.spent - i.limit, i.limit) === ', no stress' ? ' No stress.' : ''}${spareLine}`;
}

/**
 * Hardening round 4 (rig R3-T3 PLAN-3): "how's food" with no budget by category. This week so far; then, when there was any, the same
 * days last week.
 */
export function categoryWeekNoPlan(i: { category: PlanCategory; spent: Pence; lastWeek?: Pence }): string {
  const lead = `${money(i.spent)} on ${i.category.toLowerCase()} so far this week.`;
  if (i.lastWeek === undefined) return lead;
  const diff = i.spent - i.lastWeek;
  const vs = diff === 0 ? `The same as these days last week.` : `That's ${money(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than these days last week (${money(i.lastWeek)}).`;
  return `${lead}\n${vs}`;
}

/** Undo of a saved plan. */
export function undonePlan(restored: boolean): string {
  return restored ? 'Put your earlier budget by category back.' : 'Removed your budget by category.';
}

/** Undo of a plan that has changed since it was saved: nothing changes. */
export function planChangedSince(): string {
  return "Your budget by category has changed since then, so I've left it as it is.";
}

/** The Sunday review's category line when the category has its own target (engine/week.ts topCategory.target). */
export function reviewTargetLine(i: { category: PlanCategory; spent: Pence; target: Pence }): string {
  const band = threshold('about_usual_band');
  const diff = i.spent - i.target;
  const cmp = diff > band ? `${money(diff)} more than its ${money(i.target)} target`
    : diff < -band ? `${money(-diff)} under its ${money(i.target)} target`
      : `about its ${money(i.target)} target`;
  return `${i.category} was ${money(i.spent)}, ${cmp}.`;
}

// ---- suggestions (task 12.3) -----------------------------------------------------------------------------------------------------
// Every figure is engine/planSuggest.ts's (the suggestion's old and new targets and its change) or the saved plan's. One '?' at most:
// the suggestion itself, which is the Sunday review's one prompt or the answer to "any suggestions".

/** What a suggestion needs to be said (brain/planTurn.ts fills goalName from the suggestion's goalId). */
export interface SuggestionWords {
  reason: 'over_target' | 'under_target' | 'income_or_bills_changed' | 'repeat_shop';
  category?: PlanCategory;
  fromCategory?: PlanCategory;
  shop?: string;
  goalName?: string;
  oldTargetMinor: Pence;
  newTargetMinor: Pence;
  changeMinor: Pence;
  /** How many weeks the reason was read over (engine/planSuggest.ts SUGGEST_LOOK_WEEKS). */
  weeks: number;
}

/** "Raise it to £60, with £8 from Shopping?" / "Raise Food to £60, with £8 from everything else?" */
function raiseAsk(s: SuggestionWords, subject: string): string {
  const from = s.fromCategory ? inLine(s.fromCategory) : 'everything else';
  return `Raise ${subject} to ${money(s.newTargetMinor)}, with ${money(s.changeMinor)} from ${from}?`;
}

/**
 * The suggestion as one prompt (one '?'):
 *  - over_target: "Food has gone past its £52 weekly target in most of the last 4 weeks. Raise it to £60, with £8 from Shopping?"
 *  - repeat_shop: "Your Tesco shop costs more than when I built your budget by category. Raise Food to £60, with £8 from everything else?"
 *  - under_target: "Food has come in well under its £52 weekly target for 4 weeks. Lower it to £40, leaving £12 a week spare for Holiday?"
 *  - income_or_bills_changed: "Your week is now £260, up from £230 when I built your budget by category. Rebuild it from your spending?"
 */
export function suggestionPrompt(s: SuggestionWords): string {
  const name = s.category ?? 'Everything else';
  switch (s.reason) {
    case 'over_target':
      return `${name} has gone past its ${money(s.oldTargetMinor)} weekly target in most of the last ${plural(s.weeks, 'week', 'weeks')}. ${raiseAsk(s, 'it')}`;
    case 'repeat_shop':
      return `Your ${s.shop ?? 'regular'} shop costs more than when I built your budget by category. ${raiseAsk(s, inLine(name))}`;
    case 'under_target': {
      const goal = s.goalName ? ` for ${s.goalName}` : '';
      return `${name} has come in well under its ${money(s.oldTargetMinor)} weekly target for ${plural(s.weeks, 'week', 'weeks')}. Lower it to ${money(s.newTargetMinor)}, leaving ${money(s.changeMinor)} a week spare${goal}?`;
    }
    case 'income_or_bills_changed': {
      const way = s.newTargetMinor > s.oldTargetMinor ? 'up' : 'down';
      return `Your week is now ${money(s.newTargetMinor)}, ${way} from ${money(s.oldTargetMinor)} when I built your budget by category. Rebuild it from your spending?`;
    }
  }
}

/** A yes to a raise: old and new in one line ("Done, Food goes from £52 to £60 a week, and Shopping from £40 to £32."). */
export function suggestionRaised(i: { category: PlanCategory; from: Pence; to: Pence; payer?: { category: PlanCategory; from: Pence; to: Pence }; change: Pence }): string {
  const tail = i.payer
    ? `, and ${inLine(i.payer.category)} from ${money(i.payer.from)} to ${money(i.payer.to)}.`
    : `, with ${money(i.change)} from everything else.`;
  return `Done, ${inLine(i.category)} goes from ${money(i.from)} to ${money(i.to)} a week${tail}`;
}

/** A yes to a lowered target: old and new in one line. */
export function suggestionLowered(i: { category: PlanCategory; from: Pence; to: Pence; change: Pence }): string {
  return `Done, ${inLine(i.category)} goes from ${money(i.from)} to ${money(i.to)} a week, and ${money(i.change)} more is spare.`;
}

/** A yes to a rebuild: old and new in one line. */
export function suggestionRebuilt(i: { from: Pence; to: Pence }): string {
  return `Done, your budget by category now fits your ${money(i.to)} week (it was ${money(i.from)}).`;
}

/** A no: nothing changes (suggestions rest for SUGGEST_SNOOZE_NO_DAYS). */
export function suggestionKept(): string {
  return "Okay, I'll leave your budget by category as it is.";
}

/**
 * Rework 12.3: "any suggestions" while a money question is still waiting for its answer. One open question at a time: no suggestion
 * is offered (nothing could then take a bare "1" meant for that question), and nothing changes.
 */
export function suggestionAfterQuestion(): string {
  return "Let's sort out the question above first, then ask me again.";
}

/** "any suggestions" with nothing worth changing. */
export function suggestionNone(): string {
  return "Nothing I'd change in your budget by category right now.";
}

/** The plan cannot be rebuilt now (not enough to build from, or it would not fit): nothing changes. */
export function suggestionCannotRebuild(): string {
  return "I can't rebuild your budget by category right now, so I've left it as it is.";
}

// ---- run 8 -----------------------------------------------------------------------------------------------------------------------

/** Question 175: the one offer, the last line of the answer to "how's food" with no plan saved. Asked once. */
export function planOffer(): string {
  return 'Want a budget built from your spending?';
}

/** Question 175: a no to the offer (it is never made again; "build my budget from my spending" still works). */
export function planOfferDeclined(): string {
  return 'Okay. If you change your mind, say "build my budget from my spending".';
}

/** The plan category of the payment that tipped the day over: its week so far and its own target (brain/planTurn.ts overAlertCategory). */
export interface OverAlertCategory { category: PlanCategory; spent: Pence; limit: Pence }

export function overAlertCategoryLine(c: OverAlertCategory): string {
  return `That last payment was ${inLine(c.category)}: ${money(c.spent)} of its ${money(c.limit)} this week.`;
}

// ---- run 8, task 18.2: small changes made without asking (PLAN_AUTO_ENABLED=1 only) --------------------------------------------------
// Every figure is the applied suggestion's (engine/planSuggest.ts). Statements only: no '?' (the review keeps its own one prompt).

/** The Sunday review's one line: "I moved £6 a week from Entertainment to Food, to match what you spend. Say undo to put it back." */
export function autoChangeLine(i: { from: PlanCategory; to: PlanCategory; change: Pence }): string {
  return `I moved ${money(i.change)} a week from ${inLine(i.from)} to ${inLine(i.to)}, to match what you spend. Say undo to put it back.`;
}

/** "undo" within 7 days: the plan is back exactly as it was, and those two categories are left alone for 4 weeks. */
export function autoUndone(categories: readonly PlanCategory[]): string {
  return `Put your budget by category back as it was. I'll leave ${categories.map(inLine).join(' and ')} alone for the next 4 weeks.`;
}

/** "undo" more than 7 days after the change: nothing changes, said honestly. */
export function autoUndoTooLate(): string {
  return 'I made that change to your budget by category more than a week ago, so undo no longer puts it back. Say "build my budget from my spending" for a fresh one.';
}

/** "stop changing my budget". */
export function autoOff(): string {
  return 'Okay, I won\'t change your budget by category without asking. Say "you can change my budget" if you change your mind.';
}

/** "you can change my budget". */
export function autoOn(): string {
  return 'Okay, I\'ll make small changes to your budget by category myself and tell you each time. Say "stop changing my budget" to stop.';
}

/** Hardening round 3 (rig T3 BANK-4): "remove the gym budget" and there is no gym budget. Says what there is, and one next step. */
export function noSuchBudget(asked: string, budgets: readonly string[], plans: boolean): string {
  if (budgets.length > 0) return `There's no ${asked} budget. Your budgets are ${budgets.map((b) => b.toLowerCase()).join(', ')}. Text "how's ${budgets[0].toLowerCase()}" to see one.`;
  if (plans) return `There's no ${asked} budget. Text "build my budget from my spending" to make budgets.`;
  return `There's no ${asked} budget. I keep one amount for your week: text "how am I doing" to see it.`;
}

/** Hardening round 3: "remove the food budget" when there is one. One budget cannot be taken out on its own yet; nothing changes. */
export function budgetCannotRemove(category: string): string {
  return `I can't remove just the ${category.toLowerCase()} budget yet, so it stays. Text "how's ${category.toLowerCase()}" to see it.`;
}

// "Which goal did they mean?" (owner phone test, 17 Nov 2026). One resolver for every place that takes a goal's name: cancel, money in,
// the model's rewritten commands. With "Italy holiday" and "Holiday" running, "cancel my Italy holiday goal" asked "Which goal?" forever
// and "put £20 into holiday" went into Italy holiday. The rules here, in order:
//   1. a goal whose WHOLE name is what they typed wins ("holiday" is Holiday, never Italy holiday);
//   2. else the goal whose name holds every word they typed ("italy", "the italy one" is Italy holiday), when only one does;
//   3. else the goal whose whole name sits inside what they typed ("my italy holiday trip"), the longest name first;
//   4. else a goal sharing a word with what they typed ("drop the italy trip"), when only one shares the most, or a near spelling
//      ("itlay"). These two are LOOSE: a change made on one is asked about first (the caller reads `how`).
// Truly ambiguous is 'many': the caller asks ONE numbered question (copy/goalCancel.ts whichGoal), saved as state.goalAsk, answered by
// the very next message only (readGoalPick): a number, "the first", a name, or one of the goals' figures. Never a loop: the question
// is gone after one reply, whatever it is.
import type { Goal, Pence } from '../types';
import { amountOf, normaliseText, parseBareAmount } from './rules';

/** Words that never tell two goals apart. */
const STOP = new Set(['the', 'my', 'our', 'a', 'an', 'one', 'ones', 'goal', 'goals', 'pot', 'pots', 'fund', 'savings', 'saving', 'for', 'that',
  'this', 'to', 'towards', 'toward', 'in', 'into', 'of', 'me', 'please', 'pls', 'thing', 'called', 'named', 'it', 'up', 'save']);

/** A word in its plain form: lower case, an ending plural 's' dropped ("holidays" is "holiday"). */
function stem(w: string): string {
  return w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w;
}

/** The words that name a goal, in order ("the Italy one" is ["italy"]). */
export function goalWords(s: string): string[] {
  return normaliseText(String(s ?? '')).split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOP.has(w)).map(stem);
}

/** Levenshtein distance of at most 1 (one letter added, dropped, changed, or two swapped). */
function nearSpelling(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  if (a.length === b.length) {
    const diff = [...a].map((ch, i) => (ch === b[i] ? -1 : i)).filter((i) => i >= 0);
    if (diff.length === 1) return true;
    return diff.length === 2 && diff[1] === diff[0] + 1 && a[diff[0]] === b[diff[1]] && a[diff[1]] === b[diff[0]];
  }
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  for (let i = 0; i < l.length; i++) if (l.slice(0, i) + l.slice(i + 1) === s) return true;
  return false;
}

export type GoalMatch =
  /** `how`: 'name' (the whole name, or every word typed is in it, or the whole name is in the text) or 'loose' (a shared word, a near spelling). */
  | { kind: 'one'; goal: Goal; how: 'name' | 'loose' }
  | { kind: 'many'; goals: Goal[] }
  | { kind: 'none' };

/** Which of `goals` the words `wanted` mean. Pure. */
export function resolveGoal(goals: readonly Goal[], wanted: string | undefined): GoalMatch {
  const list = [...goals];
  const want = goalWords(wanted ?? '');
  if (want.length === 0) {
    if (list.length === 1) return { kind: 'one', goal: list[0], how: 'name' };
    return list.length ? { kind: 'many', goals: list } : { kind: 'none' };
  }
  const key = want.join(' ');
  const named = list.map((g) => ({ g, w: goalWords(g.name) })).filter((x) => x.w.length > 0);
  const pick = (xs: { g: Goal }[], how: 'name' | 'loose'): GoalMatch | null =>
    xs.length === 1 ? { kind: 'one', goal: xs[0].g, how } : xs.length > 1 ? { kind: 'many', goals: xs.map((x) => x.g) } : null;
  // 1. The whole name.
  const whole = pick(named.filter((x) => x.w.join(' ') === key), 'name');
  if (whole) return whole;
  // 2. Every word typed is in the name.
  const holds = pick(named.filter((x) => want.every((w) => x.w.includes(w))), 'name');
  if (holds) return holds;
  // 3. The whole name is in what they typed: the longest such name.
  const inside = named.filter((x) => x.w.every((w) => want.includes(w)));
  if (inside.length) {
    const most = Math.max(...inside.map((x) => x.w.length));
    const top = pick(inside.filter((x) => x.w.length === most), 'name');
    if (top) return top;
  }
  // 4. Loose: a shared word (the most shared wins outright) or a near spelling.
  const shared = named.map((x) => ({ g: x.g, n: want.filter((w) => x.w.includes(w) || x.w.some((v) => nearSpelling(v, w))).length })).filter((x) => x.n > 0);
  if (shared.length) {
    const most = Math.max(...shared.map((x) => x.n));
    const top = pick(shared.filter((x) => x.n === most), 'loose');
    if (top) return top;
  }
  return { kind: 'none' };
}

/** A goal the person can still change: running or paused (a goal awaiting its first yes is the goal flow's own). */
export const openGoals = (goals: readonly Goal[]): Goal[] => goals.filter((g) => g.status === 'active' || g.status === 'paused');

const NEVER_MIND = /^(?:never ?mind|nevermind|neither|none|none of (?:them|those)|no|nope|nah|cancel|cancel that|forget it|leave it|leave them|keep (?:them|it|both)|not those|nothing|stop|no thanks|no thank you|neither of them)$/;
const ORDINAL: Record<string, number> = { first: 1, '1st': 1, top: 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4 };

/**
 * The reply to "Which goal…? 1 Italy holiday 2 Holiday": the goal picked, 'none' for a way out ("never mind", "neither"), or null
 * (the text is not an answer: it is read as a message of its own). `goals` are in the order they were offered.
 */
export function readGoalPick(raw: string, goals: readonly Goal[]): Goal | 'none' | null {
  const t = normaliseText(String(raw ?? '')).replace(/[.!?]+$/, '').replace(/^(?:ok |okay |um |erm |oh |sorry |i meant |i mean |it'?s |its |the |my )+/, '').trim();
  if (!t) return null;
  if (NEVER_MIND.test(t)) return 'none';
  const num = /^(?:number |no\.? |#|option )?([1-9])(?:st|nd|rd|th)?(?: one)?(?: please| pls| thanks)?$/.exec(t);
  if (num) return goals[Number(num[1]) - 1] ?? null;
  const ord = /^(?:the )?(first|1st|top|second|2nd|third|3rd|fourth|4th|last|bottom)(?: one| goal)?(?: please| pls)?$/.exec(t);
  if (ord) return ord[1] === 'last' || ord[1] === 'bottom' ? goals[goals.length - 1] ?? null : goals[ORDINAL[ord[1]] - 1] ?? null;
  // "the £200 one": a figure of exactly one of them (target, saved so far, or a week's amount).
  const figure = /[£₦$]?\d[\d,]*(?:\.\d{1,2})?(?:k)?/.exec(t)?.[0];
  const amount: Pence | null = figure && t.split(' ').length <= 5 ? amountOf(t) ?? parseBareAmount(figure) : null;
  if (amount !== null) {
    const by = goals.filter((g) => g.target === amount || g.saved === amount || g.weeklyContribution === amount);
    return by.length === 1 ? by[0] : null;
  }
  if (t.split(' ').length > 6) return null;
  const m = resolveGoal(goals, t);
  return m.kind === 'one' ? m.goal : null;
}

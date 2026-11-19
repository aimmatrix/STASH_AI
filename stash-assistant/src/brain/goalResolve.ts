// "Which goal did they mean?" (owner phone test, 17 Nov 2026). One resolver for every place that takes a goal's name: cancel, money in,
// the model's rewritten commands. With "Italy holiday" and "Holiday" running, "cancel my Italy holiday goal" asked "Which goal?" forever
// and "put £20 into holiday" went into Italy holiday. The rules here, in order:
//   1. a goal whose WHOLE name is what they typed wins ("holiday" is Holiday, never Italy holiday): `how` 'name';
//   2. else the goal whose name holds every word they typed ("italy", "the italy one" is Italy holiday), when only one does: 'part';
//   3. else the goal whose whole name sits inside what they typed ("my italy holiday trip"), the longest name first: 'loose';
//   4. else a goal sharing a word with what they typed ("italy trip"), when only one shares the most, or a near spelling ("itlay"): 'loose'.
// Review fix (17 Nov 2026): ONLY 'name' may change something at once. 'part' and 'loose' are asked about first (the caller reads `how`).
// Extra words that make it a bill or a subscription ("car insurance", "phone contract") are no goal at all: 'none'.
// Truly ambiguous is 'many': the caller asks ONE numbered question (copy/goalCancel.ts whichGoal), saved as state.goalAsk, answered by
// the very next message only (readGoalPick): a number of the list, "the first", any of their goals by name, or one of the goals' figures.
// Never a loop: the question is gone after one reply (a number outside the list gets one plain line and the same question again).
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

/**
 * A goal's own key words: its goalWords, or (review fix, finding 9) for a name made only of filler ("Savings", "Pot", "Fund") its plain
 * words, and for a name of only emoji or symbols the name itself, so such a goal can still be named.
 */
function nameKey(s: string): string[] {
  const words = goalWords(s);
  if (words.length > 0) return words;
  const plain = normaliseText(String(s ?? '')).split(/[^\p{L}\p{N}]+/u).filter((w) => w && !['the', 'my', 'our', 'a', 'an', 'goal', 'goals'].includes(w)).map(stem);
  if (plain.length > 0) return plain;
  const bare = String(s ?? '').replace(/\s+/g, '').toLowerCase();
  return bare ? [bare] : [];
}

/** Words that make the thing named a bill or a subscription, not a savings goal ("car insurance", "phone contract", "gym membership"). */
const BILL_WORD = /^(?:insurance|contract|subscription|sub|membership|bill|policy|loan|mortgage|rent|lease|tariff|broadband|licence|license|cover|warranty|plan|payment|repayment|finance|direct|debit|fee|fine|tax)$/;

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
  /**
   * `how`: 'name' (the whole name: the only reading a change may act on at once), 'part' (every word typed is in the name: "italy" for
   * Italy holiday), or 'loose' (more words than the name, a shared word, a near spelling).
   */
  | { kind: 'one'; goal: Goal; how: 'name' | 'part' | 'loose' }
  | { kind: 'many'; goals: Goal[] }
  | { kind: 'none' };

/** Which of `goals` the words `wanted` mean. Pure. */
export function resolveGoal(goals: readonly Goal[], wanted: string | undefined): GoalMatch {
  const list = [...goals];
  const want = goalWords(wanted ?? '');
  const named = list.map((g) => ({ g, w: nameKey(g.name) })).filter((x) => x.w.length > 0);
  if (want.length === 0) {
    // A goal whose name is only filler or emoji, typed as such ("savings", "the pot", "🏖️").
    const key = nameKey(wanted ?? '');
    const same = key.length > 0 ? named.filter((x) => x.w.join(' ') === key.join(' ')) : [];
    if (same.length === 1) return { kind: 'one', goal: same[0].g, how: 'name' };
    if (same.length > 1) return { kind: 'many', goals: same.map((x) => x.g) };
    if (list.length === 1) return { kind: 'one', goal: list[0], how: 'name' };
    return list.length ? { kind: 'many', goals: list } : { kind: 'none' };
  }
  const key = want.join(' ');
  const pick = (xs: { g: Goal }[], how: 'name' | 'part' | 'loose'): GoalMatch | null =>
    xs.length === 1 ? { kind: 'one', goal: xs[0].g, how } : xs.length > 1 ? { kind: 'many', goals: xs.map((x) => x.g) } : null;
  // 1. The whole name.
  const whole = pick(named.filter((x) => x.w.join(' ') === key), 'name');
  if (whole) return whole;
  // A word beyond every goal's name that makes it a bill ("car insurance", "phone contract"): not a goal.
  if (want.some((w) => BILL_WORD.test(w) && !named.some((x) => x.w.includes(w)))) return { kind: 'none' };
  // 2. Every word typed is in the name (part of the name).
  const holds = pick(named.filter((x) => want.every((w) => x.w.includes(w))), 'part');
  if (holds) return holds;
  // 3. The whole name is in what they typed: the longest such name.
  const inside = named.filter((x) => x.w.every((w) => want.includes(w)));
  if (inside.length) {
    const most = Math.max(...inside.map((x) => x.w.length));
    const top = pick(inside.filter((x) => x.w.length === most), 'loose');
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

/** Words around a goal's name that make no message of their own in a pick: "the holiday one please", "put it in holiday", "i think italy". */
const PICK_FILLER = new Set(['the', 'my', 'our', 'one', 'goal', 'pot', 'fund', 'please', 'pls', 'thanks', 'ta', 'cheers', 'it', 'that', 'them', 'all', 'of', 'money', 'lot',
  'in', 'into', 'to', 'for', 'on', 'towards', 'toward', 'put', 'add', 'move', 'stick', 'pop', 'i', 'think', 'guess', 'say', 'id', "i'd", 'go', 'with', 'lets', "let's", 'do',
  'pick', 'choose', 'want', 'mean', 'meant', 'ok', 'okay', 'yes', 'yeah', 'yep', 'um', 'erm', 'oh', 'sorry', 'actually', 'just', 'again', 'a', 'and']);

const NEVER_MIND = /^(?:never ?mind|nevermind|neither|none|none of (?:them|those)|no|nope|nah|cancel|cancel that|forget it|leave it|leave them|keep (?:them|it|both)|not those|nothing|stop|no thanks|no thank you|neither of them)$/;
const ORDINAL: Record<string, number> = { first: 1, '1st': 1, top: 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, fifth: 5, '5th': 5, sixth: 6, '6th': 6, seventh: 7, '7th': 7, eighth: 8, '8th': 8 };

/**
 * The reply to "Which goal…? 1 Italy holiday 2 Holiday": the goal picked, 'none' for a way out ("never mind", "neither"),
 * `{ outOfRange }` for a number that is not on the list, or null (the text is not an answer: it is read as a message of its own).
 * `goals` are the ones offered, in order (a number or "the first" picks among them); `every` is all the goals the person could mean
 * (review fix, finding 6: a name typed is matched against ALL their goals, not only those listed). A name picks only by its whole
 * name or part of it ("wedding", "italy"), never a near spelling of a goal that was not offered.
 */
export function readGoalPick(raw: string, goals: readonly Goal[], every: readonly Goal[] = goals): Goal | 'none' | { outOfRange: number } | null {
  const t = normaliseText(String(raw ?? '')).replace(/[.!?]+$/, '').replace(/^(?:ok |okay |um |erm |oh |sorry |i meant |i mean |it'?s |its |the |my )+/, '').trim();
  if (!t) return null;
  if (NEVER_MIND.test(t)) return 'none';
  const num = /^(?:number |no\.? |#|option )?(\d{1,2})(?:st|nd|rd|th)?(?: one)?(?: please| pls| thanks)?$/.exec(t);
  if (num) { const k = Number(num[1]); return goals[k - 1] ?? (k >= 1 && k <= 99 ? { outOfRange: k } : null); }
  const ord = /^(?:the )?(first|1st|top|second|2nd|third|3rd|fourth|4th|fifth|5th|sixth|6th|seventh|7th|eighth|8th|last|bottom)(?: one| goal)?(?: please| pls)?$/.exec(t);
  if (ord) return ord[1] === 'last' || ord[1] === 'bottom' ? goals[goals.length - 1] ?? null : goals[ORDINAL[ord[1]] - 1] ?? null;
  // "the £200 one": a figure of exactly one of them (target, saved so far, or a week's amount).
  // (Merge M4, MR2b N6: only a figure said as a pick, "£30", "the £30 one", "the £1,200 goal"; never a spend, "spent £30 on lunch",
  // "£15 coffee", whose figure may equal a goal's.)
  const figure = /^(?:the )?([£₦$]?\d[\d,]*(?:\.\d{1,2})?k?)(?: (?:one|goal|pot|a week|a month|one please))?(?: please| pls| thanks)?$/.exec(t)?.[1];
  const amount: Pence | null = figure ? amountOf(t) ?? parseBareAmount(figure) : null;
  if (amount !== null) {
    const by = goals.filter((g) => g.target === amount || g.saved === amount || g.weeklyContribution === amount);
    return by.length === 1 ? by[0] : null;
  }
  if (t.split(' ').length > 6) return null;
  const all = every.length >= goals.length ? every : goals;
  const m = resolveGoal(all, t);
  if (m.kind === 'one' && (m.how !== 'loose' || goals.includes(m.goal))) {
    // (Review MR3b finding 1: a name picks only when the text is nothing but the goal's own words and pick filler, "italy", "the holiday
    // one please", "put it in holiday". A text with a figure or a word of its own, "add £20 to holiday", "spent £20 on holiday", "holiday
    // stuff", "take £20 out of holiday", is a message of its own, never an answer that moves the asked amount.)
    const own = normaliseText(m.goal.name).split(/\s+/).filter(Boolean);
    const left = t.split(' ').filter((w) => !PICK_FILLER.has(w) && !own.some((v) => v === w || nearSpelling(v, w)));
    return left.length === 0 ? m.goal : null;
  }
  return null;
}

/**
 * Polish run (rig D row 41): the one goal a goals question names ("how much have i saved for italy", "how's my holiday goal doing"), or
 * null (none named, a general word like "my goals", or a name that fits several or none: the whole list answers then).
 */
export function goalNamedIn(raw: string, goals: readonly Goal[]): Goal | null {
  const t = String(raw ?? '').toLowerCase().replace(/[’']/g, "'").replace(/[?!.]+\s*$/, '').trim();
  const m = /\b(?:for|on|towards?|in|into|with)\s+(?:the |my |our |that )?(.+?)(?:\s+(?:goal|pot|fund|savings?))?(?:\s+(?:so far|yet|now|then|doing|going))?$/.exec(t)
    ?? /^(?:how(?:'s| is)|hows|what about) (?:the |my |our )?(.+?)(?:\s+(?:goal|pot|fund))(?:\s+(?:doing|going))?$/.exec(t);
  const said = m?.[1]?.trim();
  if (!said || /^(?:goals?|savings?|them|it|all|everything|all of them|my goals|track)$/.test(said)) return null;
  const open = goals.filter((g) => g.status === 'active' || g.status === 'paused' || g.status === 'done');
  const r = resolveGoal(open, said);
  return r.kind === 'one' ? r.goal : null;
}

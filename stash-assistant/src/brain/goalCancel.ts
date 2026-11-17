// Hardening C13 (live 8.3, rig T1 GOAL-12): "cancel my holiday goal", "delete my goal", "remove the bike goal", "stop saving for a car"
// are read by rule. Live, a model wrote "Holiday goal cancelled." and nothing changed; locally the reply was "Can't delete goals here".
import { normaliseText } from './rules';
import { goalWords } from './goalResolve';

export interface GoalCancelAsk {
  /** The goal they named ("holiday"), or undefined for "delete my goal". */
  name?: string;
  /** "cancel all my goals", "delete my goals". */
  all: boolean;
  /** Owner phone test, 17 Nov 2026: "cancel the first one", "delete the second goal": a place in the goals list Stash just sent. */
  place?: number | 'last';
}

const PLACE: Record<string, number | 'last'> = { first: 1, '1st': 1, top: 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, fifth: 5, '5th': 5, last: 'last', bottom: 'last' };

const VERB = String.raw`(?:cancel|delete|remove|drop|scrap|stop|end|bin|ditch|get rid of|forget(?: about)?|close|kill)`;
const DET = String.raw`(?:my |the |our |that |this |a |an )?`;
const FILLER = /^(?:please |pls |can you |could you |can u |i want to |i'?d like to |i wanna |just |ok |okay |actually |hey |stash )+/;

/** "the first one", "that one", "the other one": a pointer at something said before, never a goal's name (the classifier reads those). */
const POINTER = /^(?:first|second|third|fourth|last|1st|2nd|3rd|4th|other|that|this|same|old|new|top|bottom|next|previous|whole|entire|both)$/;

/**
 * `goalNames` (owner phone test, 17 Nov 2026): the person's goals. With them, "cancel my italy" / "scrap my Holiday" (no word "goal")
 * is a goal cancel when every word they typed is in one goal's name; "cancel my netflix" names no goal and is not read here.
 */
export function parseGoalCancel(raw: string, goalNames: readonly string[] = []): GoalCancelAsk | null {
  let t = normaliseText(String(raw ?? '')).replace(/[?!.]+$/, '').trim();
  t = t.replace(FILLER, '').replace(/\s+(?:please|pls|now|for me|thanks)$/, '').trim();
  if (!t || t.split(' ').length > 9) return null;
  let m = new RegExp(String.raw`^${VERB} (?:all (?:of )?)?${DET}(?:(.+?) )?(goals?)$`).exec(t);
  if (m) {
    const name = m[1]?.replace(/^(?:savings?|saving) /, '').trim();
    const all = m[2] === 'goals' || /^all\b/.test(t.replace(new RegExp(`^${VERB} `), ''));
    if (name && /^(?:savings?|money|new|current|only|one)$/.test(name)) return { all };
    return name ? { name, all: false } : { all };
  }
  m = new RegExp(String.raw`^${VERB} ${DET}goal (?:for |called |named )?(.+)$`).exec(t);
  if (m) return { name: m[1].trim(), all: false };
  m = /^(?:stop|quit|no longer|don'?t want to keep|don'?t want to) sav(?:e|ing) (?:up )?(?:for|towards?) (?:my |the |a |an )?(.+)$/.exec(t);
  if (m) return { name: m[1].trim(), all: false };
  m = /^(?:i )?(?:don'?t|do not|no longer) (?:want|need) (?:my |the )?(.+?) goal(?: any ?more)?$/.exec(t);
  if (m) return { name: m[1].trim(), all: false };
  // Owner phone test, 17 Nov 2026: "cancel the italy one", "scrap my italy one", "delete the holiday pot".
  m = new RegExp(String.raw`^${VERB} ${DET}(.+?) (?:one|pot|fund|savings|saving)$`).exec(t);
  if (m && !POINTER.test(m[1].trim())) return { name: m[1].trim(), all: false };
  // "cancel the first one", "delete the second goal", "number 2" is not here (that is a reply to a question).
  m = new RegExp(String.raw`^${VERB} (?:the )?(first|1st|top|second|2nd|third|3rd|fourth|4th|fifth|5th|last|bottom) (?:one|goal)$`).exec(t);
  if (m) return { all: false, place: PLACE[m[1]] };
  // "cancel my italy holiday", "scrap holiday": only when the words are a goal of theirs (every word typed is in its name).
  m = new RegExp(String.raw`^${VERB} ${DET}(.+)$`).exec(t);
  if (m && goalNames.length > 0) {
    const want = goalWords(m[1]);
    if (want.length > 0 && goalNames.some((n) => { const have = goalWords(n); return want.every((w) => have.includes(w)); })) return { name: m[1].trim(), all: false };
  }
  return null;
}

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
  /**
   * Review fix (17 Nov 2026): the text is PLAINLY a goal cancel: it says "goal" ("cancel my car goal", "delete a goal", "I don't want
   * my gym goal") or "stop saving for…". Only such a text, naming a goal by its whole name, cancels at once (router.ts goalCancelTurn);
   * any other reading ("cancel holiday", "cancel the italy one") is asked about first. Absent on a place ("the first one").
   */
  explicit?: boolean;
}

const PLACE: Record<string, number | 'last'> = { first: 1, '1st': 1, top: 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, fifth: 5, '5th': 5, last: 'last', bottom: 'last' };

const VERB = String.raw`(?:cancel|delete|remove|drop|scrap|stop|end|bin|ditch|get rid of|forget(?: about)?|close|kill)`;
const DET = String.raw`(?:my |the |our |that |this |a |an )?`;
const FILLER = /^(?:please |pls |can you |could you |can u |i want to |i'?d like to |i wanna |just |ok |okay |actually |hey |stash )+/;

/** "the first one", "that one", "the other one": a pointer at something said before, never a goal's name (the classifier reads those). */
const POINTER = /^(?:first|second|third|fourth|last|1st|2nd|3rd|4th|other|that|this|same|old|new|top|bottom|next|previous|whole|entire|both)$/;

/**
 * Without the word "goal", only these verbs make a command to Stash: "stop the car", "drop the kids", "close the door", "kill the lights",
 * "end of the holiday", "remove the car seat", "forget the gym" are ordinary English (review fix, 17 Nov 2026, finding 1).
 */
const STRONG = String.raw`(?:cancel|delete|scrap)`;

/** The words of a name as typed, plural 's' dropped, for the "nothing but the name" test. */
const typedWords = (s: string): string[] => s.split(' ').filter(Boolean).map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));

/** Every word typed (nothing else: no "of", no "today", no "at school") is a word of one of their goals' names. */
function onlyGoalWords(name: string, goalNames: readonly string[]): boolean {
  const want = typedWords(name);
  if (want.length === 0) return false;
  return goalNames.some((n) => {
    const have = goalWords(n);
    const plain = typedWords(normaliseText(n).replace(/[^\p{L}\p{N} ]+/gu, ' '));
    return want.every((w) => have.includes(w) || plain.includes(w));
  });
}

/**
 * `goalNames` (owner phone test, 17 Nov 2026): the person's goals. With them, "cancel my italy" / "scrap my Holiday" (no word "goal")
 * is a goal cancel when every word they typed is in one goal's name; "cancel my netflix" names no goal and is not read here.
 *
 * SHAPE (review fix, 17 Nov 2026, finding 1). A text that does not say "goal" (or "stop saving for") is read only when it is shaped like
 * a command to Stash: it STARTS with cancel / delete / scrap (after "please", "can you"…), then at most a "my"/"the", then nothing but
 * words of one of their goals' names ("cancel holiday", "cancel the gym", "delete house deposit"), or "the <name> one/pot/fund". Nothing
 * may follow the name: "cancel the holiday booking", "cancel tonight's gym" are not read. Such a reading is never `explicit`, so it is
 * asked about first.
 */
export function parseGoalCancel(raw: string, goalNames: readonly string[] = []): GoalCancelAsk | null {
  let t = normaliseText(String(raw ?? '')).replace(/[?!.]+$/, '').trim();
  t = t.replace(FILLER, '').replace(/\s+(?:please|pls|now|for me|thanks)$/, '').trim();
  if (!t || t.split(' ').length > 9) return null;
  if (/^end goals?$/.test(t)) return null; // "end goal" is a phrase ("my end goal"), not a command
  let m = new RegExp(String.raw`^${VERB} (?:all (?:of )?)?${DET}(?:(.+?) )?(goals?)$`).exec(t);
  if (m) {
    const name = m[1]?.replace(/^(?:savings?|saving) /, '').trim();
    const all = m[2] === 'goals' || /^all\b/.test(t.replace(new RegExp(`^${VERB} `), ''));
    if (name && /^(?:savings?|money|new|current|only|one)$/.test(name)) return { all, explicit: true };
    return name ? { name, all: false, explicit: true } : { all, explicit: true };
  }
  m = new RegExp(String.raw`^${VERB} ${DET}goal (?:for |called |named )?(?!(?:is|was|of|would|will|should|to)\b)(.+)$`).exec(t);
  if (m) return { name: m[1].trim(), all: false, explicit: true };
  m = /^(?:stop|quit|no longer|don'?t want to keep|don'?t want to) sav(?:e|ing) (?:up )?(?:for|towards?) (?:my |the |a |an )?(.+)$/.exec(t);
  if (m) return { name: m[1].trim(), all: false, explicit: true };
  m = /^(?:i )?(?:don'?t|do not|no longer) (?:want|need) (?:my |the )?(.+?) goal(?: any ?more)?$/.exec(t);
  if (m) return { name: m[1].trim(), all: false, explicit: true };
  // "cancel the first one", "delete the second goal", "number 2" is not here (that is a reply to a question).
  m = new RegExp(String.raw`^${VERB} (?:the )?(first|1st|top|second|2nd|third|3rd|fourth|4th|fifth|5th|last|bottom) (?:one|goal)$`).exec(t);
  if (m) return { all: false, place: PLACE[m[1]] };
  if (goalNames.length === 0) return null;
  // Owner phone test, 17 Nov 2026: "cancel the italy one", "scrap my italy one", "delete the holiday pot", "close the emergency fund":
  // only when the words before are a goal of theirs (and nothing else).
  m = new RegExp(String.raw`^${VERB} ${DET}(.+?) (?:one|pot|fund|savings|saving)$`).exec(t);
  if (m && !POINTER.test(m[1].trim()) && onlyGoalWords(m[1].trim(), goalNames)) return { name: m[1].trim(), all: false, explicit: false };
  // "cancel my italy holiday", "scrap holiday": a strong verb first, and only words of a goal of theirs after it.
  m = new RegExp(String.raw`^${STRONG} ${DET}(.+)$`).exec(t);
  if (m && onlyGoalWords(m[1].trim(), goalNames)) return { name: m[1].trim(), all: false, explicit: false };
  return null;
}

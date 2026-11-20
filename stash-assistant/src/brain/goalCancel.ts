// Hardening C13 (live 8.3, rig T1 GOAL-12): "cancel my holiday goal", "delete my goal", "remove the bike goal", "stop saving for a car"
// are read by rule. Live, a model wrote "Holiday goal cancelled." and nothing changed; locally the reply was "Can't delete goals here".
import { normaliseText } from './rules';
import { goalWords } from './goalResolve';
import { speechAct } from './speechAct';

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
  /**
   * Second review (17 Nov 2026, finding 1): the cancel was sent as a QUESTION ("cancel my holiday goal?", "can I cancel my gym goal",
   * "could you delete the car goal"). Never done at once: asked about first ("Cancel your Holiday goal? Reply yes or no."). A
   * hypothetical ("what happens if I cancel…", "should I…") is not read here at all (null).
   */
  question?: boolean;
  /** Second review (finding 6b): "stop saving for a bit / for now": a break, not a goal's name. Nothing is cancelled; router says how. */
  pauseLike?: boolean;
}

const PLACE: Record<string, number | 'last'> = { first: 1, '1st': 1, top: 1, second: 2, '2nd': 2, third: 3, '3rd': 3, fourth: 4, '4th': 4, fifth: 5, '5th': 5, last: 'last', bottom: 'last' };

const VERB = String.raw`(?:cancel|delete|remove|drop|scrap|stop|end|bin|ditch|get rid of|forget(?: about)?|close|kill)`;
/** Second review (finding 2): "forget about my holiday goal" often means "never mind": never done at once, asked about first. */
const SOFT_VERB = /^forget\b/;
/** Second review (finding 6b): "stop saving for a bit / for now / for a few weeks": a break from saving, not a goal called "a bit". */
const A_WHILE = /^(?:a (?:bit|while|little while|few (?:days|weeks|months)|couple (?:of )?(?:days|weeks|months)|week|month|minute|sec)|now|the (?:moment|time being|minute|rest of the (?:week|month|year))|this (?:week|month|year)|next (?:week|month)|(?:a )?(?:few|couple) (?:days|weeks|months)|(?:some|a) time|right now|today|tonight|the next (?:few|couple of) (?:days|weeks|months))$/;
/** "stop saving", "pause saving", "pause my saving(s)", "take a break from saving": a break, with no goal named. */
const BREAK_RE = /^(?:i (?:want|need|wanna) to |i'?d like to |can i |could i |let me |i'?m going to |im going to |gonna )?(?:stop|pause|halt|freeze) (?:my )?sav(?:e|ing|ings)(?: for (?:a (?:bit|while)|now|the moment))?$|^(?:i (?:want|need|wanna) to |i'?d like to |can i )?take a break from (?:my )?sav(?:e|ing|ings)$/;
const DET = String.raw`(?:my |the |our |that |this |a |an )?`;
const FILLER = /^(?:please |pls |can you |could you |can u |i want to |i'?d like to |i wanna |just |ok |okay |actually |hey |stash )+/;
/** Second review: the opening of a request put as a question ("can I", "could I", "would you", "will you", "may I"): taken off to read it. */
const QUESTION_LEAD = /^(?:(?:can|could|may|might) i |(?:would|will) you |(?:can|could) we )/;
/** The two shapes in which a negation IS a cancel. */
const NEG_CANCEL = /^(?:i )?(?:don'?t|do not|no longer) (?:want|need) (?:my |the )?(?!to\b).+? goal(?: any ?more)?$|^(?:i )?(?:no longer|don'?t want to keep|don'?t want to) sav(?:e|ing) (?:up )?(?:for|towards?) /;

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
  const r = parseGoalCancelText(raw, goalNames);
  if (!r) return null;
  // Second review (finding 1): a request put as a question is only ever asked about; "forget" (finding 2) is asked about too.
  const act = speechAct(raw);
  const soft = SOFT_VERB.test(normaliseText(String(raw ?? '')).replace(FILLER, '').trim());
  if (act.question || soft) return { ...r, ...(r.explicit !== undefined ? { explicit: false } : {}), ...(act.question ? { question: true } : {}) };
  return r;
}

function parseGoalCancelText(raw: string, goalNames: readonly string[]): GoalCancelAsk | null {
  // Second review (17 Nov 2026, findings 1 and 4): read the sentence's kind BEFORE the "?" is taken off. A hypothetical ("what happens
  // if I cancel my holiday goal", "should I cancel holiday?"), someone else's words ("my wife said cancel the car goal") or a negated
  // change ("don't cancel my holiday goal") is never a goal cancel: null, and the text goes on to whatever answers it.
  const act = speechAct(raw);
  if (act.hypothetical || act.reported) return null;
  let t = normaliseText(String(raw ?? '')).replace(/[?!.]+$/, '').trim();
  t = t.replace(FILLER, '').replace(QUESTION_LEAD, '').replace(FILLER, '').trim();
  // ("stop saving for now" is a break: read before "now" is taken off as a tail.)
  if (BREAK_RE.test(t)) return { all: true, pauseLike: true };
  const w = /^(?:i (?:want to |wanna |need to )?)?(?:stop|quit|pause) sav(?:e|ing) (?:up )?(?:for|towards?) (.+)$/.exec(t);
  if (w && A_WHILE.test(w[1].trim())) return { all: true, pauseLike: true };
  t = t.replace(/\s+(?:please|pls|now|for me|thanks)$/, '').trim();
  if (!t || t.split(' ').length > 9) return null;
  if (/^end goals?$/.test(t)) return null; // "end goal" is a phrase ("my end goal"), not a command
  // (A negation is a cancel only in its own two shapes below: "I don't want my gym goal any more", "I don't want to save for the car".)
  if (act.negated && !NEG_CANCEL.test(t)) return null;
  if (BREAK_RE.test(t)) return { all: true, pauseLike: true };
  let m = new RegExp(String.raw`^${VERB} (?:all (?:of )?)?${DET}(?:(.+?) )?(goals?)$`).exec(t);
  if (m) {
    const name = m[1]?.replace(/^(?:savings?|saving) /, '').trim();
    const all = m[2] === 'goals' || /^all\b/.test(t.replace(new RegExp(`^${VERB} `), ''));
    if (name && /^(?:savings?|money|new|current|only|one)$/.test(name)) return { all, explicit: true };
    return name ? { name, all: false, explicit: true } : { all, explicit: true };
  }
  m = new RegExp(String.raw`^${VERB} ${DET}goal (?:for |called |named )?(?!(?:is|was|of|would|will|should|to)\b)(.+)$`).exec(t);
  if (m) return { name: m[1].trim(), all: false, explicit: true };
  m = /^(?:i (?:want to |wanna |need to )?)?(?:stop|quit|no longer|don'?t want to keep|don'?t want to) sav(?:e|ing) (?:up )?(?:for|towards?) (?:my |the |a |an )?(.+)$/.exec(t);
  if (m && A_WHILE.test(m[1].trim())) return { all: true, pauseLike: true };
  if (m) return { name: m[1].trim(), all: false, explicit: true };
  m = /^(?:i )?(?:don'?t|do not|no longer) (?:want|need) (?:my |the )?(.+?) goal(?: any ?more)?$/.exec(t);
  // ("I don't want to cancel my gym goal" is the opposite of a cancel: the "name" is "to cancel my gym".)
  if (m && /^to\b/.test(m[1].trim())) return null;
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
  // Action words gaps (20 Nov 2026): "remove holiday", "get rid of house deposit": a softer verb, read only when NOTHING but one goal's
  // WHOLE name follows (no "the", no "my": "remove the kids", "remove the car seat" stay ordinary English). Asked about first.
  m = new RegExp(String.raw`^${SOFT_NAMED} (.+)$`).exec(t);
  if (m && wholeGoalName(m[1].trim(), goalNames)) return { name: m[1].trim(), all: false, explicit: false };
  return null;
}

/**
 * The softer verbs, read only before a goal's whole name (no determiner). Open wordings (20 Nov 2026): "stop holiday", "close holiday"
 * too. Goals cannot be paused (copy/goalCancel.ts savingBreak), so the only change they can mean is a cancel, and it is asked about first.
 */
const SOFT_NAMED = String.raw`(?:remove|get rid of|ditch|stop|close)`;
/** The text is exactly one goal's whole name (case and spacing aside). */
function wholeGoalName(name: string, goalNames: readonly string[]): boolean {
  const said = normaliseText(name).replace(/\s+/g, ' ').trim();
  return goalNames.some((n) => normaliseText(n).replace(/\s+/g, ' ').trim() === said);
}

/** The sentence with its fillers and its "can you" taken off, or null when it is a what-if, someone else's words or a negation. */
function commandText(raw: string): string | null {
  const act = speechAct(raw);
  if (act.hypothetical || act.reported || act.negated) return null;
  let t = normaliseText(String(raw ?? '')).replace(/[?!.]+$/, '').trim();
  t = t.replace(FILLER, '').replace(QUESTION_LEAD, '').replace(FILLER, '').trim();
  t = t.replace(/\s+(?:please|pls|now|for me|thanks)$/, '').trim();
  return t && t.split(' ').length <= 9 ? t : null;
}

/**
 * People and pets: "remove the kids" is never a goal by this shape, even with a goal called Kids ("cancel the kids goal" and "remove kids"
 * still are). Test/understandFix1.spec.ts pins "remove the kids" as ordinary English.
 */
const PEOPLE = /^(?:kids?|children|child|bab(?:y|ies)|family|wife|husband|partner|mum|mom|dad|parents?|boyfriend|girlfriend|friends?|boss|dogs?|cats?|pupp(?:y|ies)|kittens?|pets?)$/;

/**
 * Open wordings (20 Nov 2026): "remove the holiday", "get rid of my holiday": a "the" or "my" and then a goal's WHOLE name, never
 * people ("remove the kids"). The router reads this only AFTER a spend of that name was looked for and none found (router.ts
 * removeGoalAfterSpend): "remove the holiday" with a holiday spend logged still removes the spend. Always asked about first. Pure.
 */
export function parseGoalRemoveThe(raw: string, goalNames: readonly string[]): GoalCancelAsk | null {
  const t = commandText(raw);
  const m = t ? /^(?:remove|get rid of) (?:the|my) (.+)$/.exec(t) : null;
  if (!m) return null;
  const name = m[1].trim();
  if (PEOPLE.test(name) || !wholeGoalName(name, goalNames)) return null;
  return { name, all: false, explicit: false };
}

/**
 * Open wordings (20 Nov 2026): straight after Stash listed the goals, "stop the holiday", "get rid of the car", "close the italy one",
 * "ditch my gym": any cancel-like verb, a "the" or "my", and only words of one goal's name. The router reads this only when the goals list
 * was the last thing Stash sent (router.ts goalsListJustSent); with no list, "stop the car" stays ordinary English. Asked about first. Pure.
 */
export function parseGoalCancelAfterList(raw: string, goalNames: readonly string[]): GoalCancelAsk | null {
  const t = commandText(raw);
  const m = t ? new RegExp(String.raw`^${VERB} ${DET}(.+?)(?: one| pot| fund)?$`).exec(t) : null;
  if (!m) return null;
  const name = m[1].trim();
  if (POINTER.test(name) || !onlyGoalWords(name, goalNames)) return null;
  return { name, all: false, explicit: false };
}

/**
 * Polish run (rig A row 22): "dont cancel my italy holiday goal", "don't delete the holiday one": a goal they want to keep. The name, or
 * '' for their goals in general ("don't cancel my goals"); null when the text is not that.
 */
export function parseGoalKeep(raw: string): string | null {
  const t = normaliseText(String(raw ?? '')).replace(/[?!.]+$/, '').replace(/^(?:no|nah|oh|wait|please|pls)[, ]+/, '').trim();
  const m = /^(?:please )?(?:don'?t|dont|do not|never) (?:cancel|delete|remove|drop|stop|scrap|end|close|get rid of|touch)(?: saving for)? (?:my |the |our )?(.+?)(?: goal| goals| one| pot)?(?: please| pls| thanks)?$/.exec(t);
  if (!m) return null;
  const name = m[1].trim();
  if (/^(?:goals?|savings?|any of (?:them|my goals)|them|it|anything)$/.test(name)) return '';
  return name.split(' ').length <= 4 ? name : null;
}

/**
 * Polish run (rig D row 13): "change the holiday target to 600", "make my holiday goal £600", "up the italy goal to 1500". A goal's
 * target cannot be changed by text: the name said and the new amount (as typed), or null when the text is not that.
 */
export function parseGoalTargetChange(raw: string): { name: string; amount: string } | null {
  const t = normaliseText(String(raw ?? '')).replace(/[?!.]+$/, '').replace(/^(?:i think |i wanna |i want to |can you |could you |please |can i |could i |id like to |i'd like to )+/, '').trim();
  const m = /^(?:change|update|edit|raise|lower|increase|decrease|reduce|bump(?: up)?|up|move|set|make) (?:the |my |our )?(?:target (?:for|on) (?:the |my )?)?(.+?)(?: goal| pot)?(?: target| total| amount)? (?:to|up to|down to|=) ([£$€₦]?\d[\d,]*(?:\.\d{1,2})?k?)$/.exec(t)
    ?? /^make (?:the |my )?(.+?) (?:goal|pot|target) ([£$€₦]?\d[\d,]*(?:\.\d{1,2})?k?)$/.exec(t);
  if (!m) return null;
  const name = m[1].replace(/\b(?:goal|target|pot)\b/g, '').trim();
  if (!name || name.split(' ').length > 4) return null;
  return { name, amount: m[2] };
}

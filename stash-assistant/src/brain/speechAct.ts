// Second review of feat/ahr-understanding (17 Nov 2026): "a question is never a command". Before anything that changes state (cancel a
// goal, put money in one, log a spend, send a bank link) acts on a text, this says what KIND of sentence it is:
//
//   question      "cancel my holiday goal?", "can I cancel my gym goal", "could you delete the car goal": a request put as a question.
//                 At most it is asked about ("Cancel your Holiday goal? Reply yes or no."), never done at once.
//   hypothetical  "what happens if I cancel…", "what if…", "should I…", "is it worth…", "how do I…", "if I cancel… will…": a question
//                 ABOUT the change, not a request for it. Not even asked about: it goes on to whatever answers questions.
//   negated       "don't cancel my holiday goal", "never delete my gym goal", "no need to link another bank", "I didn't spend 12 on
//                 lunch": the change word is negated. Never acted on or offered.
//   reported      "my wife said cancel the car goal", "my mum told me to put £20 in", "jay thinks i should…": someone else's words.
//                 A removal is never offered; money in or a spend is asked about first (router.ts).
//   plain         none of those.
//
// The negation is SCOPED to a change word (cancel, delete, put, add, spend, link…) within three words after it, so "spent 20 on lunch,
// not bad" and "I don't want my gym goal any more" (which IS a cancel, read by goalCancel.ts) are not negated.
import { normaliseText } from './rules';
import { spendVerdict } from './spendClause';

export interface SpeechAct { plain: boolean; question: boolean; hypothetical: boolean; negated: boolean; reported: boolean }

/** Words that change something: what a negation must govern to count. */
const CHANGE = String.raw`(?:canc\w*|cansel\w*|delet\w*|delt\w*|remov\w*|drop\w*|scrap\w*|stop\w*|end|ending|bin|binning|ditch\w*|get rid|getting rid|forget\w*|close|closing|kill\w*|quit\w*|give up|giving up|lose|losing|add\w*|put\w*|move\w*|log\w*|sav(?:e|ed|es|ing)|spen[dt]\w*|pay|paid|paying|buy\w*|bought|link\w*|connect\w*|hook\w* up|transfer\w*|send\w*|sent|touch\w*|change\w*)`;
const NEG = String.raw`(?:don'?t|dont|do not|does not|doesn'?t|didn'?t|didnt|did not|never|not|no need to|wouldn'?t|wouldnt|would not|shouldn'?t|shouldnt|should not|won'?t|wont|will not|mustn'?t|must not|cannot|can'?t|cant|haven'?t|havent|have not)`;
const NEGATED = new RegExp(String.raw`\b${NEG}(?:\s+\S+){0,3}?\s+${CHANGE}\b`);

/** Someone else's words: "said", "told me", "thinks", "reckons", "wants me to". */
const REPORTED = /\b(?:said|says|saying|told me|tells me|telling me|thinks|reckons|wants me to|asked me to|suggested|suggests|recommended|advised|keeps? saying)\b/;

/** A question about the change rather than a request for it. */
const HYPOTHETICAL_START = /^(?:what|whats|what's|wat|wot|why|how|should|shoud|shud|shld|shall|if|suppose|supposing|imagine|say i|hypothetically|would (?!you\b|u\b)|is it|isnt it|isn't it|is that|would it|would i|would that|would there|does it|does that|do i|did i|when|wondering|i wonder|thinking (?:of|about)|considering|maybe i should|im thinking|i'?m thinking)\b/;
const HYPOTHETICAL_ANY = /\b(?:wh?at happens if|wot happens if|what would happen|wh?at if|should i|shoud i|shud i|should we|what do you think|what d'?you think|wdyt|or not|good idea|bad idea|shall i|shall we|is it (?:worth|a good idea|wise|smart|bad|ok|okay|better|sensible)|would it be|do i (?:need|have) to|how (?:do|can|would|should|to) i|if i|in case i|whether (?:to|i should)|can (?:i|we) (?:still )?(?:afford|spend)|could (?:i|we) afford|(?:ok|okay|alright|fine) (?:for me )?to spend|(?:is|would) (?:that|it|this) (?:be )?enough)\b/;
// (Production readiness R1-3: the last five, an afford question with no "?", are never a spend made, whoever read the text.)

/** A request put as a question: "?" anywhere at the end, or "can I / could I / can you / could you / would you / will you / may I". */
const QUESTION_START = /^(?:(?:please|pls|ok|okay|hey|stash|so|and|but)\s+)*(?:can|could|would|will|may|might)\s+(?:i|you|u|we)\b/;

export function speechAct(raw: string): SpeechAct {
  const text = String(raw ?? '');
  const t = normaliseText(text).replace(/[“”"]/g, '').trim();
  const question = /\?\s*$/.test(text.trim()) || /\?/.test(text) || QUESTION_START.test(t);
  const hypothetical = HYPOTHETICAL_START.test(t) || HYPOTHETICAL_ANY.test(t);
  const negated = NEGATED.test(t);
  const reported = REPORTED.test(t);
  return { plain: !question && !hypothetical && !negated && !reported, question: question || hypothetical, hypothetical, negated, reported };
}

/** "delete the bike goal... actually no", "cancel it, jk": the text takes itself back. */
const RETRACTED = /\b(?:actually no|actually not|no wait|wait no|jk|just kidding|only joking|scratch that|ignore that|not really|never ?mind)\b/;

/** Never offered or acted on as a change: negated, taken back, someone else's words, or a hypothetical question about it. */
export function notARequest(raw: string): boolean {
  const a = speechAct(raw);
  return a.negated || a.reported || a.hypothetical || RETRACTED.test(normaliseText(String(raw ?? '')));
}

/**
 * Final review (17 Nov 2026): a SPEND is negated only when the negation governs the spending word itself ("I didn't spend 12 on lunch",
 * "never spent 20 on a taxi", "I haven't spent anything today"). The general test above reads any negation within three words of a
 * change word, which held back real spends whose negation sits in another clause: "didn't have breakfast so spent £6 on a sandwich"
 * got "OK, I haven't logged anything". (Money into a goal keeps the general test: "dont put £20 into holiday".)
 */
// (Fix round 1, review finding 3: "can't", "cannot", "couldn't", "shouldn't", "mustn't" before a spending word too, and "afford" and
// "justify" after one of them: "can't afford £50 trainers" read as a spend by a model logs nothing.)
// Fix round 2 (N2): read clause by clause (spendClause.ts). A negative counts only in the clause that holds the spend, directly before
// the spending word: "won't lie, spent £30 on takeaway" and "spent £30, can't afford it" are spends. A later clause that takes the spend
// back ("…, glad I didn't", "…but didn't") also means nothing is logged.
export function spendNegated(raw: string): boolean {
  const v = spendVerdict(String(raw ?? ''));
  return v === 'negated' || v === 'taken_back';
}

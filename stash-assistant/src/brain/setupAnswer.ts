// Hardening round 3, group 1 (rig retest R2: T1 GOAL-9/GOAL-10/HELP-5, T2 SPLIT-4/5/7/10 and PAYEE-5, T3 BANK-5/PLAN-1/PLAN-2,
// T5 EDGE-3/EDGE-5/EDGE-6): does this text plainly answer THIS set-up question ("One thing so I get this right")? Only then may the
// question take it. Anything else is handled as itself (brain/router.ts parks it) and the question is offered again in one line.
//
// Pure: rules only, no model. FAIL-SAFE direction: when in doubt the text is NOT the answer (a set-up answer changes the week's figure;
// a text handled as itself changes nothing it did not plainly ask for, and the question is still there to answer).
import type { Question } from '../types';
import { matchFreeText } from '../engine/answers';
import { normaliseText, yesNoOf } from './rules';

/** "cancel", "never mind" and the like: with a set-up question open, that question is skipped (router.ts routeAll). */
export const SETUP_CANCEL = /^(?:please )?(?:cancel|cancel it|cancel that|never ?mind|nevermind|forget it|leave it|not now|drop it)$/;

/** A bare option reply: "1", "2.", "option 2", "#2", "two". */
const OPTION = /^(?:option |number |no\.? |#|choice )?([1-9])(?:[.)])?$/;
const OPTION_WORD: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', first: '1', second: '2', third: '3', fourth: '4' };

/** Skip words: always the question's own (skipping changes nothing). */
const SKIP = /^(?:skip|skip it|skip this|skip that|pass|not sure|dont know|don't know|no idea)$/;

/** Just an amount, or an amount a week or a month: "150", "£150", "about £150", "£150 a week", "600 a month", "£1,200 monthly". */
const JUST_AMOUNT = /^(?:about |around |roughly |maybe |say |probably )?[£$€]?\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?(?:\s?k)?(?:\s?(?:quid|pounds?))?(?:\s?(?:a|per|each|every|\/)\s?(?:week|wk|w|month|mo|m|fortnight)|\s?(?:weekly|monthly|pw|pcm|fortnightly))?$/;

/** Words that make a text a spend, a split, a request, a command or a question of its own: never a set-up answer. */
const OWN_THING = new RegExp([
  '\\?',
  '\\b(?:spent|spend|spending|bought|buy|buying|purchase|ordered|cost me|had a|grabbed)\\b',
  '\\bsplit',
  '\\b(?:i want|i need|i wanna|i would like|i\'?d like|can you|could you|can i|could i|should i|please)\\b',
  '^(?:how|what|whats|when|where|why|who|which|is|are|am|do|does|did|will|tell|show|list|give|find|help|menu|info|link|undo|delete|remove|add|send|pay|transfer|build|make|set|start|stop|turn|switch|save|remind|cancel|change|update|export|hi|hello|hey)\\b',
  '\\b(?:budget|goal|remind(?:er|ers)?|daily|bank|sort code|account number|owe|owes|owed|lent|payee|receipt|phone|holiday|trip)\\b',
].join('|'));

/** One to three names, as typed ("Jay", "Jay and Sam", "Priya, Sam"). */
const NAMES = /^[A-Z][a-z'-]+(?:(?:,\s*|\s+and\s+|\s*&\s*)[A-Z][a-z'-]+){0,2}$/;

/** The text is only the question's own figure ("£650"). */
function ownFigure(q: Question, t: string): boolean {
  const n = t.match(/\d[\d,]*(?:\.\d{1,2})?/)?.[0];
  return !!n && /^[£$€]?\s?\d[\d,]*(?:\.\d{1,2})?$/.test(t) && figuresIn(q.prompt).has(n.replace(/,/g, '').replace(/\.00$/, ''));
}

/** The figures a question's own words name ("What's the £650 to R JONES…" → 65000), so "it's my rent, £650" can answer it. */
function figuresIn(prompt: string): Set<string> {
  return new Set((prompt.match(/\d[\d,]*(?:\.\d{1,2})?/g) ?? []).map((n) => n.replace(/,/g, '').replace(/\.00$/, '')));
}

/**
 * Does the question take this amount? Its "How much a week should I plan on?" was asked: any amount. Its "I'll plan on £83 a week. OK?"
 * is showing: only an amount said as money ("£150", "150 a week"), never a bare number ("12" is not a weekly pay).
 */
function takesAmount(q: Question, amountAsked: boolean, t: string): boolean {
  if (q.kind !== 'variable_income') return false;
  return amountAsked || /[£$€]|\b(?:week|wk|w|month|mo|m|fortnight|weekly|monthly|pw|pcm|fortnightly|quid|pounds?)\b/.test(t);
}

/**
 * True when `raw` plainly answers `q`: a bare option number the question has, a yes or no, a skip; a bare amount (or "£N a week") only
 * when the question takes an amount; otherwise a short sentence in the person's own words that picks one of its options and holds
 * nothing that makes it something of its own (a spend, a split, a request, a command, a question, another figure). `amountAsked`: the
 * question's "How much a week should I plan on?" was asked.
 */
export function plainSetupAnswer(raw: string, q: Question, o: { amountAsked?: boolean } = {}): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[.!]+$/, '').trim();
  if (!t) return false;
  const opt = OPTION.exec(t)?.[1] ?? OPTION_WORD[t];
  // (A number the question does not list, "7", is still a reply to it: it is asked again in simpler words, never guessed.)
  if (opt) return true;
  if (SKIP.test(t)) return true;
  // A yes or no, said as one ("yes", "yeah go on then", "no thanks"): never one that carries a figure, a spend, a split or a question.
  if (yesNoOf(t) !== null && t.split(' ').length <= 4 && !/\d|\?|\bsplit|\b(?:spent|bought|paid)\b/.test(t)) return true;
  // An amount: one the question takes, or the question's own figure said back ("£650" to "What's the £650 to R JONES…?", asked again).
  // Any other amount said as money ("£650") is still a reply to the question waiting, as before (asked again in simpler words, never fed
  // to anything else); a bare number ("12") is not, it is read as itself.
  if (JUST_AMOUNT.test(t)) return takesAmount(q, o.amountAsked === true, t) || ownFigure(q, t) || /^[£$€]/.test(t);
  // "How much a week…?" waits: a short word or two with no figure and nothing of its own ("lots") is its to ask again for an amount.
  // A name ("Jay", "Jay and Sam") is not: it is for whatever asked who.
  if (o.amountAsked) return t.split(' ').length <= 3 && !/\d/.test(t) && !OWN_THING.test(t) && !NAMES.test(String(raw ?? '').trim());
  if (t.split(' ').length > 8 || OWN_THING.test(t)) return false;
  // A figure is only allowed when it is the question's own ("it's my rent, the £650").
  const own = figuresIn(q.prompt);
  const typed = t.match(/\d[\d,]*(?:\.\d{1,2})?/g) ?? [];
  if (typed.some((n) => !own.has(n.replace(/,/g, '').replace(/\.00$/, '')))) return false;
  return matchFreeText(q, t) !== null;
}

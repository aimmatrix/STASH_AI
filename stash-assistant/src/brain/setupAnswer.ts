// Hardening round 3, group 1 (rig retest R2: T1 GOAL-9/GOAL-10/HELP-5, T2 SPLIT-4/5/7/10 and PAYEE-5, T3 BANK-5/PLAN-1/PLAN-2,
// T5 EDGE-3/EDGE-5/EDGE-6): does this text plainly answer THIS set-up question ("One thing so I get this right")? Only then may the
// question take it. Anything else is handled as itself (brain/router.ts parks it) and the question is offered again in one line.
//
// Pure: rules only, no model. FAIL-SAFE direction: when in doubt the text is NOT the answer (a set-up answer changes the week's figure;
// a text handled as itself changes nothing it did not plainly ask for, and the question is still there to answer).
import type { IsoDay, Question } from '../types';
import { YES_NO_KINDS, matchFreeText } from '../engine/answers';
import { answerOf, buyingWish, normaliseText, parseTargetDate, yesNoOf, goalPaceChange } from './rules';
import { readReply } from './replyRead';
import { readNeed } from './oweTurn';

/** "cancel", "never mind" and the like: with a set-up question open, that question is skipped (router.ts routeAll). */
// (Merge M7, table (ii): "no cancel it" too: a way out after a no. Before, it was neither answered nor asked again. "nah leave it" keeps
// its own way-out line, read later.)
export const SETUP_CANCEL = /^(?:please )?(?:cancel|cancel it|cancel that|never ?mind|nevermind|forget it|leave it|not now|drop it)$|^(?:no|nah|nope),? (?:please )?cancel(?: it| that)?$/;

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
/** "no i meant …", "i meant …", "no, this month", "actually the other one": a correction of Stash's last answer (never "no thanks"). */
const CORRECTS_LAST = /^(?:(?:no|nah|nope)[, ]+(?:i (?:meant|mean|was asking|asked)|not that|this month|last month|this week|last week|today|the other)|i (?:meant|mean)\b|what i meant\b|actually (?:i meant|the other|this|last))/;

/**
 * Merge M4: "yes it's £12.99 now" to "Netflix went from £10.99 to £12.99. Has the price gone up?": a yes that only says the question's own
 * figure back is its plain yes. Any other figure after a yes is no clear yes (replyRead.ts).
 */
export function yesWithOwnFigure(raw: string, q: Question): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[!,]+/g, ' ').replace(/\.(?!\d)/g, ' ').replace(/\s+/g, ' ').trim();
  const m = /^(?:yes|yeah|yep|yup|ya)\b(?:\s+(?:it'?s|its|it is|it was|now|that'?s right|thats right|correct|yes|it went up to|went up to|up to|gone up to))*\s+[£$€₦]?(\d[\d,]*(?:\.\d{1,2})?)(?:\s+now)?$/.exec(t);
  return !!m && !/\?/.test(String(raw ?? '')) && figuresIn(q.prompt).has(m[1].replace(/,/g, '').replace(/\.00$/, ''));
}

export function plainSetupAnswer(raw: string, q: Question, o: { amountAsked?: boolean; lastAsked?: boolean } = {}): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[.!]+$/, '').trim();
  if (!t) return false;
  const opt = OPTION.exec(t)?.[1] ?? OPTION_WORD[t];
  // (A number the question does not list, "7", is still a reply to it: it is asked again in simpler words, never guessed.)
  if (opt) return true;
  if (SKIP.test(t)) return true;
  // Conversation push (17 Nov 2026, tester D: "no i meant the italy holiday goal" got "Sorry, I'll ask that another way…"): a correction
  // of Stash's last answer, or a question of their own, is never a set-up answer; it is answered as itself.
  if (CORRECTS_LAST.test(t) || (/^(?:what|whats|what's|when|where|which|who|why|how|am|is|are|do|does|did|can|could|should)\b/.test(t) && t.split(' ').length >= 3)) return false;
  // A yes or no, said as one ("yes", "yeah go on then", "no thanks"): never one that carries a figure, a spend, a split or a question.
  // (Polish run, item 8: only where the question takes a yes or no; "no" to "What is it? 1 Part of my income…" is not its answer.)
  // (Merge M1: unless that "What is it?" question is the very last thing Stash sent: then the yes or no is a reply to it that answers
  // nothing, and the question's own step asks it again in simpler words. The polish rule stays for a question that waits quietly under
  // something newer: a "no" then is for whatever was asked since.)
  // (Merge M4, the design change: at a yes / no question the yes or no is read by the one reader, replyRead.ts: only a plain one, nothing or
  // allow-listed filler after it, answers it. "yes ignore that", "yes 👎", "yes hm" do not: the router asks the question again.)
  const lead = readReply(String(raw ?? ''));
  if (lead.lead !== null && YES_NO_KINDS.has(q.kind)) return lead.kind === 'plain';
  // (Merge M7, T3: a yes or no word the one reader does not see as a lead ("that's fine 🤔" before M7) is never a plain answer to a yes /
  // no question: the reader decides every yes / no.)
  if (YES_NO_KINDS.has(q.kind) && yesNoOf(t) !== null) return false;
  if (yesNoOf(t) !== null && t.split(' ').length <= 4 && !/\d|\?|\bsplit|\b(?:spent|bought|paid)\b/.test(t)) return YES_NO_KINDS.has(q.kind) || matchFreeText(q, t) !== null || o.lastAsked === true;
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

// ---------------------------------------------------------------------------------------------------------------------------------
// Hardening round 4, item 1 (rig R3-T1 GOAL-9/GOAL-10/HELP-5, R3-T2 SPLIT-10, R3-T3 MEM-2/MEM-3/OWE-4/PHOTO-11, R3-T5 EDGE-26): ONE rule
// for every open flow. A text is an answer only if it plainly answers THAT question; anything else is handled as itself (router.ts
// routeParked) and the open item is offered again in one line or left waiting. The set-up question is plainSetupAnswer above.
// FAIL-SAFE direction, as above: when in doubt the text is NOT the answer.
// ---------------------------------------------------------------------------------------------------------------------------------

/** What an open flow is waiting for. */
export type OpenAsk =
  | { kind: 'setup'; q: Question; amountAsked?: boolean }
  /** A goal being set up: its name, its amount, its date, or the 1 / 2 / 3 of its read-back. */
  | { kind: 'goal'; awaiting: 'name' | 'target' | 'date' | 'confirm' }
  /** A yes-or-no (or numbered choice) question: a receipt, a split read-back, a plan, a memory, an undo, a leftover, "Remind you then?". */
  | { kind: 'yes_no'; options: number }
  /** Owe: "When does Jay need it: today, this week, or no rush?". */
  | { kind: 'owe_when' };

/** Ways out an open flow always takes as its own (it then closes itself). */
const WAY_OUT = /^(?:please )?(?:cancel|cancel it|cancel that|never ?mind|nevermind|forget it|leave it|not now|drop it|scrap it|scrap that|stop)$/;

/**
 * Fix round 4 (H-1): the wider ways out a person uses to let an open question go ("skip", "nvm", "stop asking", "move on", "whatever",
 * "no idea"). Never a yes or a no. The router reads one, with a flow open, as "never mind": the flow closes in its own one line.
 */
const WAY_OUT_WIDE = /^(?:please |pls |just |ok |okay |oh |ah |nah |no )?(?:skip(?: it| that| this)?|nvm|nm|never ?mind(?: then| that)?|nevermind|later|maybe later|ask me later|drop it|drop that|move on|lets move on|let'?s move on|whatever|ignore (?:that|it|this|me)|forget it|forget that|forget about it|stop asking(?: me)?|no idea|dunno|i dunno|idk|leave it|leave that|not now|not right now|cancel that|scrap that|scrap it|not bothered|doesn'?t matter|don'?t worry(?: about it)?|dont worry(?: about it)?)(?: (?:then|thanks|thx|ta|mate|please|pls|for now|lol))*$/;

/**
 * Fix round 5 (H4): "I don't know" in its usual forms. Never an option pick and never a yes or a no: at a set-up question it is asked
 * again once with a one-line help, then let go; at "By when?" it means no date.
 */
const DONT_KNOW = /^(?:(?:i|i'?m|im|honestly|tbh|um|erm|hmm|oh)\s+)*(?:not sure|unsure|dunno|idk|dont know|don'?t know|do not know|no idea|no clue|not a clue|cant remember|can'?t remember|can'?t say|cant say)(?: (?:lol|lmao|haha|mate|tbh|really|sorry|yet|either|to be honest|what it is|what that is|which))*$/;
export function dontKnow(raw: string): boolean {
  return DONT_KNOW.test(normaliseText(String(raw ?? '')).replace(/[.!?]+$/, '').trim());
}

/** Fix round 4 (H-1): a way out of an open question, the flow's own (WAY_OUT) or a wider one (WAY_OUT_WIDE). */
export function wayOutWord(raw: string): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[.!]+$/, '').trim();
  return !!t && (WAY_OUT.test(t) || WAY_OUT_WIDE.test(t));
}

/** A plain yes or no in a few words, with nothing else in it. */
const YES_NO_PHRASE = /^(?:yes|yeah|yep|yup|ya|y|ok|okay|sure|go on|go ahead|do it|please do|yes please|confirm|correct|that'?s right|right|fine|no|nope|nah|n|no thanks|no thank you|don'?t|dont|do not)(?: (?:please|pls|thanks|thank you|mate|add it|add them|add them all|save it|use it|use this|use that|start it|split it|keep it|do it|go ahead|that'?s fine|that works|it is|it was|it isn'?t|it wasn'?t|don'?t|leave it|that'?s it))*$|^(?:add it|add them|add them all|add all|save it|use it|use this|use that|start it|split it|keep it|leave it out|don'?t add it|don'?t split it|that works|sounds good|works for me|go for it)$/;

/** A bare option number ("1", "2.", "option 2"). */
function optionOf(t: string): number | null {
  const m = OPTION.exec(t)?.[1] ?? OPTION_WORD[t];
  return m ? Number(m) : null;
}

/** A plain yes, no or way out, in five words or fewer, holding no figure and nothing of its own. */
export function plainYesNo(raw: string): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[.!]+$/, '').trim();
  if (!t) return false;
  if (WAY_OUT.test(t) || YES_NO_PHRASE.test(t)) return true;
  // (Fix round 3, H3: the shared reader's yes or no, "yes go for it", "aye go on then", is a plain one too.)
  const a = answerOf(t);
  if (a && a.type !== 'option') return true;
  return yesNoOf(t) !== null && t.split(' ').length <= 3 && !/\d|\?/.test(t) && !OWN_THING.test(t);
}

/** An amount said as one, with a little filler: "£600", "about 600", "1k", "a grand", "£1,200 total", "it's £600". */
const AMOUNT_REPLY = /^(?:(?:about|around|roughly|maybe|say|probably|like|just|only|it'?s|its|it is|i'?d say|id say|aiming for|target|make it|let'?s say|lets say)\s+)*(?:[£$€₦]?\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|[£$€₦]?\s?\d+(?:\.\d{1,2})?)\s?(?:k|grand|quid|pounds?)?(?:\s+(?:ish|or so|total|in total|all in|please|pls|tops|max|maybe))*$|^(?:about |around |roughly |maybe |say )?(?:a|one) grand$/;

/** Words a goal's name never is: a request, a command, a question, a spend, a split, a memory instruction. */
const NOT_A_NAME = /\?|^(?:help|menu|info|information|hi|hello|hey|thanks|thank you|undo|stop|pause|resume|start|daily (?:on|off)|reminders? (?:on|off)|delete|remove|export|link|balance|goals?|my goals?|what|whats|how|when|where|why|who|which|is|are|am|do|does|did|can|could|should|will|tell|show|list|give|find|send|pay|transfer|cancel|change|update|set|turn|switch)\b|\b(?:forget|remember|spent|spend|spending|bought|split|splitting|owe|owes|owed|lent|paid|sort code|account number|budget|reminders?)\b/;

/** Something a person says as a deadline: a month, a day, a season, "next week", "in 3 months", "the 20th", a date. */
const DATEISH = /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|christmas|xmas|easter|summer|spring|autumn|winter|tomorrow|today|tonight|week|weeks|fortnight|month|months|year|years|monday|mon|tuesday|tues?|wednesday|wed|thursday|thu(?:rs?)?|friday|fri|saturday|sat|sunday|sun|birthday|end of|next|\d{1,2}(?:st|nd|rd|th)|\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|20\d\d)\b/;

/** "skip", "no rush", "whenever": a goal's date question takes these. */
const NO_DATE = /^(?:skip|skip it|no rush|none|no date|not sure|dont know|don't know|later|whenever|no|nope|n\/a|no deadline|any time|anytime)$/;

/**
 * True when `raw` plainly answers what `ask` waits for. Anything else is handled as itself (router.ts). A goal's own read-back or way
 * out ("3", "cancel", "make it smaller") is always the goal's; a whole new goal said with its name ("save £400 for a bike by June") is
 * read by the goal flow too (it replaces the draft), which the router decides before calling this.
 */
export function plainAnswer(raw: string, ask: OpenAsk, today: IsoDay): boolean {
  if (ask.kind === 'setup') return plainSetupAnswer(raw, ask.q, { amountAsked: ask.amountAsked === true });
  const t = normaliseText(String(raw ?? '')).replace(/[.!]+$/, '').trim();
  if (!t) return false;
  const words = t.split(' ').length;
  if (WAY_OUT.test(t)) return true; // the flow's own way out: it closes itself and says so
  switch (ask.kind) {
    case 'yes_no': {
      const n = optionOf(t);
      if (n !== null) return ask.options > 0 && n <= ask.options;
      return plainYesNo(t);
    }
    case 'owe_when':
      return words <= 6 && !OWN_THING.test(t.replace(/\b(?:this week|next week|no rush|today|tomorrow)\b/g, '')) && readNeed(raw, today) !== null;
    case 'goal': {
      // A word or two with no figure and nothing of its own ("lots", "purple", "hmm what") is the goal's, to ask again in simpler words.
      // (Never a date at the amount step: "March" is handled as itself.)
      // (Terra round 3, S3, L#E1: "cheers love" is thanks, never a try at a date: it is answered as itself and the goal waits quietly.)
      const vague = ask.awaiting !== 'name' && words <= 3 && !/\d/.test(t) && !OWN_THING.test(t) && !NOT_A_NAME.test(t) && !(ask.awaiting === 'target' && DATEISH.test(t)) && !ACK_OR_THANKS.test(t);
      if (vague) return true;
      // (Terra round 5, F3: "make it 30 a week", "30 a week instead" while the goal is set up: its new pace.)
      if (ask.awaiting !== 'name' && goalPaceChange(raw) !== null) return true;
      // (Terra round 3, S3, R#10: "Yes please." to "How much do you want to save?" is the goal's: its question is asked again, plainly.)
      if ((ask.awaiting === 'target' || ask.awaiting === 'date') && /^(?:yes|yeah|yep|yup|ya|yh|sure|ok|okay|go on|please|yes please|yeah please|yes pls|yeah go on|yes go on|ok go on|yes go)$/.test(t)) return true;
      // (Terra round 3, S3, L#22: "make it august instead", "how about august", "august then" at "By when?" are a date.)
      if (ask.awaiting === 'date' && goalDateWords(t, today) !== null) return true;
      if (ask.awaiting === 'confirm') {
        const n = optionOf(t);
        if (n !== null) return n <= 3;
        return plainYesNo(t) || /^(?:make it )?(?:smaller|less|lower|a smaller one|use a later date|later date|later|start(?: it)?)$/.test(t);
      }
      // Hardening round 5 (rig R4-T1 GOAL-5): a date said before the amount ("March") is the goal's too. It is kept as the date and the
      // amount is asked for again; a target is only ever a figure the person typed for this goal.
      if (ask.awaiting === 'target') return AMOUNT_REPLY.test(t) || NO_DATE.test(t) || /^(?:no|nope|nah)$/.test(t) || goalDateOnly(t, today);
      if (ask.awaiting === 'date') {
        // (Fix round 5, H2: every way out and don't-know is this question's answer, no date; only a cancel drops the goal.)
        if (NO_DATE.test(t) || optionOf(t) === 3 || wayOutWord(t) || dontKnow(t)) return true;
        if (words > 6 || OWN_THING.test(t.replace(/\b(?:buy|holiday|trip|phone)\b/g, ''))) return false;
        return DATEISH.test(t) || parseTargetDate(t, today) !== undefined;
      }
      // 'name': a few words that could be what the goal is for ("a new phone", "Dubai trip", "it's for a car").
      // (A bare amount, "£650", is the goal's too: it is asked again for what the goal is for.)
      if (AMOUNT_REPLY.test(t)) return true;
      // (Round 5, rig R4-T1 GOAL-9: buying wording, "buy a new phone", is a wish of its own, never the goal's name.)
      return words <= 6 && !/\d/.test(t) && !NOT_A_NAME.test(t) && yesNoOf(t) === null && !plainYesNo(t) && buyingWish(raw) === null;
    }
  }
}

/** Terra round 3 (S3): thanks or an ok said on its own: never an answer to a goal's question. */
const ACK_OR_THANKS = /^(?:cheers|thanks|thank you|thanx|thx|ta|ty|nice|cool|lovely|great|brill|brilliant|sound|safe|ok|okay|k|kk|lol|haha+|nice one|perfect|sweet|love it|legend|amazing|awesome|night|gn|bye|later|ttyl)(?: (?:love|mate|bro|hun|babe|x+|so much|a lot|very much|pal|then|lol|stash|g))*$/;

/** Words said around a date that change nothing about it: "make it august instead", "how about march then", "lets say june please". */
const DATE_LEAD = /^(?:(?:no|nah|wait|actually|hmm+|ok|okay|oh|um+|erm+|sorry|right|so|and|but|ah)\s+)*(?:(?:lets|let'?s|let us|how about|what about|can we|could we|can it be|could it be|can we do|could we do|make it|make that|change it to|change that to|change to|go with|go for|do|say|maybe|probably|i think|i reckon|i'?d say|id say|rather|better|sometime in|some time in|aim for|aiming for|hopefully)\s+)*/;
const DATE_TAIL = /(?:\s+(?:instead|then|please|pls|actually|rather|is better|would be better|works better|works|is fine|is good|is ok|thanks|ta|maybe|i think|probably|lol|tbh|now|time|if possible|if thats ok|if that'?s ok|would be good|would be great|ideally|at the latest|latest))*$/;

/**
 * Terra round 3 (S3, L#22): the date in an answer to "By when?" said with words around it ("make it august instead", "how about march then",
 * "lets say june please"): the date's own words ("august"), or null when what is left is not a date the goal reads. Pure.
 */
export function goalDateWords(raw: string, today: IsoDay): string | null {
  const t = normaliseText(String(raw ?? '')).replace(/[.!?]+$/, '').trim();
  if (!t || t.split(' ').length > 9 || /[£$€₦]/.test(t)) return null;
  const core = t.replace(DATE_LEAD, '').replace(DATE_TAIL, '').trim();
  if (!core || core.split(' ').length > 4 || /\b(?:spent|spend|bought|paid|split|owe)\b/.test(core)) return null;
  return parseTargetDate(core, today) !== undefined ? core : null;
}

/** Just a deadline for a goal, with no figure and nothing of its own: "March", "by March", "next summer", "in 3 months". */
export function goalDateOnly(t: string, today: IsoDay): boolean {
  const n = normaliseText(t).replace(/[.!]+$/, '').trim();
  if (!n || n.split(' ').length > 4 || /[£$€₦?]/.test(n) || OWN_THING.test(n) || NOT_A_NAME.test(n)) return false;
  if (/\d/.test(n) && !/^(?:by |in |before )?(?:\d+ (?:weeks?|months?|years?)|\d{1,2}(?:st|nd|rd|th)?(?: of)? [a-z]+|[a-z]+ \d{1,2}(?:st|nd|rd|th)?|\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|[a-z]+ 20\d\d)$/.test(n)) return false;
  return DATEISH.test(n) && parseTargetDate(n, today) !== undefined;
}

/** A bare reply: a plain yes or no, an option number, or just a figure ("12", "£40"). It answers only Stash's MOST RECENT question. */
export function bareReply(raw: string): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/[.!]+$/, '').trim();
  if (!t) return false;
  return optionOf(t) !== null || /^[£$€₦]?\s?\d[\d,]*(?:\.\d{1,2})?$/.test(t) || YES_NO_PHRASE.test(t);
}

/** "Yes, and I also spent 5 on coffee": a reply said as a yes or no first, then something else. Never "cancel what I owe Jay". */
export function leadsWithYesNo(raw: string): boolean {
  return /^(?:yes|yeah|yep|yup|ya|ok|okay|sure|no|nope|nah)\b/.test(normaliseText(String(raw ?? '')));
}

/**
 * Stash's message asks something: a question mark outside the quoted examples ("How much did Bill pay you? Say "…""), or a reply it asks
 * for in so many words ("Reply yes to forget all of it.", "Reply 1 or 2", "Just reply with the number"). Hardening round 5 (rig R4-T3
 * MEM-2): "Reply yes to forget all of it." has no question mark, so the older set-up question was offered again after it and took the yes.
 */
export function asksSomething(text: string): boolean {
  const t = String(text ?? '').replace(/"[^"]*"|“[^”]*”/g, '');
  // (Polish run, rig C row 16: a numbered choice, "1 Yes, start it / 2 Make it smaller / 3 Cancel", asks too.)
  return /\?/.test(t) || /\breply (?:yes|no|y|n|[1-9]|with|to|if|and)\b/i.test(t) || /(?:^|\n)1 \S[^\n]*\n2 \S/.test(t);
}

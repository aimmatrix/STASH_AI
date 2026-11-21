// Their words for Stash's things (owner, 21 Nov 2026: "if they don't want to call the payment profile 'payment profile', they want to
// call it 'details', whatever ... full customization so it feels personal to them").
//
//   "call my payment profile details"        -> Stash says "details" wherever it would say "pay profile", and reads "show my details"
//   "can you call goals pots"                 -> "Your pots: Holiday …", "start a new pot" is "start a new goal"
//   "rename payees to contacts", "say contacts instead of payees", "don't call it a pay profile, call it my details"
//   "stop saying payees" / "I don't like the word goals"  -> "What would you like me to call payees instead?" (the next text is the word)
//   "call goals goals again", "go back to saying goals", "use your normal words"  -> back to Stash's own word(s)
//
// ONE place for it: the closed list of things that can be renamed (TERMS), reading a rename (rules, no model), checking the word, the
// change made to every message Stash sends (wordsOut, called by transport/outbox.ts recordOutbound, the one place every message passes),
// and the change made to what they type (wordsIn, router.ts routeAll) so the readers that know Stash's word understand theirs.
//
// SAFETY (each has a test, test/theirWords.spec.ts):
//  1. Only the things in TERMS can be renamed, and only to a short label: 1 to 3 words of letters (24 characters at most), never a word
//     Stash reads as a command or answer ("yes", "stop", "cancel"), never another thing's name, one of their goals or accounts, and nothing
//     the prompt-attack screen flags. A label is not an instruction: a model is only told "they call goals 'pots'" (styleForPrompt).
//  2. wordsOut changes Stash's own word only, written as Stash writes it ("goal", "Goal"): never an ALL-CAPS word (a bank's or a shop's
//     label), never inside a link, never a figure. The STOP/HELP legal answers are never changed (outbox.ts, kind 'optout').
//  3. wordsIn never changes a text with a figure in it (a spend "£12 at Pots and Pans", a sort code), a word written with a capital in
//     the middle of a sentence (a name), "bank details"-style compounds, or anything while a flow waits for its answer.
import type { IsoTime, UserState } from '../types';
import { normaliseText } from './rules';
import { looksLikePromptAttack } from './promptGuard';
import { hasBankDetails } from './prompt';

/** The things a person may rename. Closed: anything else is not kept. */
// ("pay link" is not here: Stash says it for a Monzo or PayPal link they give AND for the Stash Pro link, two different things.)
export const TERM_IDS = ['goal', 'payee', 'pay_profile', 'payback', 'pay_request', 'weekly_amount'] as const;
export type TermId = (typeof TERM_IDS)[number];

interface Term {
  /** How Stash says it in a confirmation ("I'll call goals 'pots'"). */
  label: string;
  /** Stash's own word, one and many (the same when it has no plural): what their word is read back as (wordsIn). */
  one: string;
  many: string;
  /** Stash's own words in its messages, longest first, each as one or many: what is replaced on the way out (wordsOut). */
  out: [string, 'one' | 'many'][];
  /** What people may call it when they rename it (lower case): Stash's words and the everyday ones. */
  names: string[];
}

export const TERMS: Record<TermId, Term> = {
  goal: { label: 'goals', one: 'goal', many: 'goals', out: [['goals', 'many'], ['goal', 'one']],
    names: ['savings goals', 'savings goal', 'saving goals', 'goals', 'goal'] },
  payee: { label: 'payees', one: 'payee', many: 'payees', out: [['payees', 'many'], ['payee', 'one']],
    names: ['saved payees', 'payees', 'payee'] },
  pay_profile: { label: 'your pay profile', one: 'pay profile', many: 'pay profile', out: [['pay profile', 'one']],
    names: ['payment profile', 'pay profile', 'payment page', 'pay page', 'pay qr code', 'pay qr', 'payment qr', 'profile'] },
  payback: { label: 'your pay-back details', one: 'pay-back details', many: 'pay-back details',
    out: [['pay-back details', 'one'], ['payback details', 'one']], names: ['pay-back details', 'payback details', 'pay back details'] },
  pay_request: { label: 'pay requests', one: 'pay request', many: 'pay requests', out: [['pay requests', 'many'], ['pay request', 'one']],
    names: ['payment requests', 'payment request', 'money requests', 'money request', 'pay requests', 'pay request'] },
  weekly_amount: { label: 'your weekly amount', one: 'weekly amount', many: 'weekly amount',
    out: [['weekly amount', 'one'], ["week's amount", 'one']], names: ['weekly amount', "week's amount", 'weekly allowance'] },
};

/** A saved word: as said for one and for many ("pot" / "pots"); the same for a thing with no plural ("details"). */
export interface TheirWord { one: string; many: string }
export type TheirWords = Partial<Record<TermId, TheirWord>>;

/** The longest label kept. */
export const WORD_MAX = 24;
/** How long "What would you like me to call payees instead?" waits for its answer. */
export const WORDS_ASK_MS = 10 * 60 * 1000;

/** Words that mean something to Stash on their own (an answer, a command): never a label. */
const RESERVED = new Set(['yes', 'no', 'yeah', 'yep', 'nope', 'ok', 'okay', 'stop', 'start', 'help', 'cancel', 'undo', 'delete', 'remove',
  'pause', 'resume', 'confirm', 'send', 'pay', 'paid', 'all', 'everything', 'nothing', 'it', 'them', 'that', 'this', 'these', 'those',
  'something', 'anything', 'me', 'you', 'stash', 'skip', 'menu', 'back', 'later', 'again', 'normal', 'same', 'whatever', 'thing', 'things',
  'spent', 'spend', 'spending', 'money', 'balance', 'bank', 'banks', 'account', 'accounts', 'card', 'bills', 'bill', 'budget', 'daily', 'not me',
  'forget', 'remember', 'what', 'who', 'why', 'how', 'when', 'where', 'otp', 'pin', 'password', 'code']);
/** Words that say a thing is not a label but a feeling ("call goals stupid"). */
const NOT_A_LABEL = new Set(['stupid', 'dumb', 'silly', 'weird', 'boring', 'annoying', 'rubbish', 'bad', 'good', 'fine', 'great', 'nice',
  'better', 'worse', 'confusing', 'something else', 'differently', 'different', 'instead', 'please', 'thanks']);

/** Words no label has: a label names a thing; a text with these is a sentence ("how much spent", "spend on food"). */
const NOT_IN_LABEL = new Set(['i', 'me', 'my', 'you', 'your', 'we', 'it', 'is', 'are', 'was', 'do', 'did', 'does', 'how', 'what', 'why', 'when',
  'where', 'who', 'which', 'much', 'many', 'can', 'could', 'would', 'should', 'will', 'on', 'at', 'for', 'to', 'than', 'and', 'or', 'of',
  'in', 'with', 'from', 'be', 'if', 'but', 'so', 'show', 'tell', 'give', 'send', 'pay', 'spent', 'spend', 'not', "don't", 'dont', 'want',
  'need', 'like', 'have', 'has', 'had', 'get', 'got', 'make', 'call', 'say', 'use', 'that', 'this', 'there', 'here', 'please', 'thanks']);

/** Every name of every thing (lower case), for "is this word taken". */
const ALL_NAMES = new Map<string, TermId>(TERM_IDS.flatMap((id) => [...TERMS[id].names, TERMS[id].one, TERMS[id].many].map((n) => [n, id] as [string, TermId])));

// ---------------------------------------------------------------------------
// The saved words
// ---------------------------------------------------------------------------

/** One saved word checked again (an older or edited save): null when it no longer passes. */
function cleanSaved(v: unknown): TheirWord | null {
  if (!v || typeof v !== 'object') return null;
  const { one, many } = v as Record<string, unknown>;
  if (typeof one !== 'string' || typeof many !== 'string') return null;
  if (!labelShape(one) || !labelShape(many)) return null;
  return { one, many };
}

/** Their saved words, each checked again ({} when none). Only TERMS ids and label-shaped words come back. Never throws. */
export function wordsOf(raw: unknown): TheirWords {
  if (!raw || typeof raw !== 'object') return {};
  const out: TheirWords = {};
  for (const id of TERM_IDS) {
    const w = cleanSaved((raw as Record<string, unknown>)[id]);
    if (w) out[id] = w;
  }
  return out;
}

export const hasWords = (w: TheirWords | undefined): boolean => !!w && Object.keys(w).length > 0;

/** The shape every label has: 1 to 3 words of letters (an apostrophe or hyphen inside a word), WORD_MAX characters at most. */
function labelShape(s: string): boolean {
  return s.length <= WORD_MAX && /^\p{L}(?:[\p{L}]|['-](?=\p{L}))*(?: \p{L}(?:[\p{L}]|['-](?=\p{L}))*){0,2}$/u.test(s) && !looksLikePromptAttack(s);
}

// ---------------------------------------------------------------------------
// Checking a word they typed
// ---------------------------------------------------------------------------

export type WordRefusal = 'shape' | 'reserved' | 'taken' | 'own_name' | 'not_a_label';
export type WordCheck = { word: TheirWord } | { same: true } | { refused: WordRefusal; takenBy?: TermId };

const STRIP_LEAD = /^(?:(?:my|the|a|an|your|our|just|simply|call (?:it|them)|say|use)\s+)+/;
const STRIP_TAIL = /(?:\s+(?:please|pls|plz|instead|thanks|thank you|thx|ta|cheers|from now on|going forward|in future|then|again|now|for me|ok|okay|x+))+$/;
/** Uncountable endings and words: kept the same for one and many ("savings", "details"). */
const NO_PLURAL = /(?:ings|ails|ss|ics|ney|ff|info|stuff|cash|stash|pay|data|money|funds)$/;

const IRREGULAR: Record<string, string> = { person: 'people', child: 'children', man: 'men', woman: 'women', mouse: 'mice', goose: 'geese',
  foot: 'feet', tooth: 'teeth', leaf: 'leaves', life: 'lives', knife: 'knives', wife: 'wives', half: 'halves', shelf: 'shelves', wolf: 'wolves' };

/** "pots" -> pot / pots; "pot" -> pot / pots; "savings" -> savings / savings. Last word only for two or three words. */
function forms(word: string, countable: boolean): TheirWord {
  if (!countable) return { one: word, many: word };
  const parts = word.split(' ');
  const last = parts.pop()!;
  const head = parts.length ? `${parts.join(' ')} ` : '';
  const lowLast = last.toLowerCase();
  // (Live test, 21 Nov 2026: "people" became "peoples".) Irregular plurals, either way round.
  const many0 = IRREGULAR[lowLast];
  if (many0) return { one: word, many: head + many0 };
  const one0 = Object.keys(IRREGULAR).find((k) => IRREGULAR[k] === lowLast);
  if (one0) return { one: head + one0, many: word };
  if (NO_PLURAL.test(lowLast)) return { one: word, many: word };
  if (/s$/i.test(last) && last.length > 3) {
    const one = /ies$/i.test(last) ? `${last.slice(0, -3)}y` : /(?:ches|shes|xes|ses)$/i.test(last) ? last.slice(0, -2) : last.slice(0, -1);
    return { one: head + one, many: word };
  }
  const many = /[^aeiou]y$/i.test(last) ? `${last.slice(0, -1)}ies` : /(?:ch|sh|x|s|z)$/i.test(last) ? `${last}es` : `${last}s`;
  return { one: word, many: head + many };
}

/**
 * A word they typed, as it will be used, for `term`. `typed` is their text (any case); `ownNames` are their goals' and accounts' names.
 * `same`: the word is Stash's own word for that thing (so it goes back to it).
 */
export function checkWord(typed: string, term: TermId, ownNames: readonly string[] = [], taken: TheirWords = {}): WordCheck {
  let w = String(typed ?? '').replace(/[’‘`]/g, "'").replace(/["“”]/g, ' ').replace(/[.!?,;:]+$/g, '').replace(/\s+/g, ' ').trim();
  for (let i = 0; i < 3; i += 1) {
    const before = w;
    w = w.replace(new RegExp(STRIP_LEAD.source, 'i'), '').replace(new RegExp(STRIP_TAIL.source, 'i'), '').replace(/^['"]+|['"]+$/g, '').trim();
    if (w === before) break;
  }
  const low = w.toLowerCase();
  if (!w) return { refused: 'shape' };
  const t = TERMS[term];
  if (low === t.one || low === t.many || t.names.includes(low)) return { same: true };
  if (NOT_A_LABEL.has(low)) return { refused: 'not_a_label' };
  const other = ALL_NAMES.get(low);
  if (other && other !== term) return { refused: 'taken', takenBy: other };
  if (RESERVED.has(low)) return { refused: 'reserved' };
  if (!labelShape(w) || low.split(' ').some((x) => NOT_IN_LABEL.has(x))) return { refused: 'shape' };
  for (const id of TERM_IDS) {
    const s = taken[id];
    if (id !== term && s && (s.one.toLowerCase() === low || s.many.toLowerCase() === low)) return { refused: 'taken', takenBy: id };
  }
  if (ownNames.some((n) => n.trim().toLowerCase() === low)) return { refused: 'own_name' };
  // As typed when they used capitals on purpose ("ISA pots"); else lower case (Stash puts a capital where a sentence starts).
  const kept = w === w.toLowerCase() || /^\p{Lu}\p{Ll}*(?: \p{Ll}+)*$/u.test(w) ? low : w;
  return { word: forms(kept, t.one !== t.many) };
}

// ---------------------------------------------------------------------------
// Reading a rename (rules; no model)
// ---------------------------------------------------------------------------

export type WordsRead =
  | { set: TermId; typed: string }
  | { clear: TermId }
  | { clearAll: true }
  | { ask: TermId }
  | null;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LEAD = /^(?:(?:hey|hi|ok|okay|so|and|also|oh|stash|please|pls|plz|actually|honestly|can you|could you|can u|could u|would you|will you|i'?d like you to|id like you to|i want you to|i need you to|i'?d like to|i want to|can i|could i|from now on|in future|going forward)\s+)+/;
const TAIL = /(?:\s+(?:please|pls|plz|thanks|thank you|thx|ta|cheers|from now on|going forward|in future|instead|for me|then|now|ok|okay|again|any ?more|x+))+$/;
const DET = "(?:(?:my|the|your|a|an|all my|all the|me|our|those|these) )?";

/** Every name of every thing, plus their own current labels: one alternation, longest first, and which thing each is. */
function nameTable(current: TheirWords): { re: string; of: Map<string, TermId> } {
  const of = new Map(ALL_NAMES);
  for (const id of TERM_IDS) {
    const s = current[id];
    if (s) { of.set(s.one.toLowerCase(), id); of.set(s.many.toLowerCase(), id); }
  }
  const re = [...of.keys()].sort((a, b) => b.length - a.length).map(esc).join('|');
  return { re: `(${re})`, of };
}

const Y = '(.{1,40}?)';

/**
 * Reads a text for a rename, as (nearly) the whole message. Null when it is not one: "call Jay" or "call my bank" are never read
 * (the thing named must be one of TERMS, or a word they already gave one of them).
 */
export function readWords(raw: string, current: TheirWords = {}): WordsRead {
  const text = String(raw ?? '').slice(0, 200);
  const t = normaliseText(text).replace(/[!?]+/g, ' ').replace(/["“”]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const core = t.replace(LEAD, '').replace(TAIL, '').trim();
  if (!core) return null;
  if (/^(?:use your (?:normal|usual|own|old|original) (?:words|names)(?: again)?|(?:forget|reset|clear|undo) (?:my|the) (?:words|names)(?: for things)?|go back to your (?:normal|usual|own) words|stop renaming things|call (?:things|everything) by (?:their|your) (?:normal|usual|real) names?(?: again)?)$/.test(core)) {
    return hasWords(current) ? { clearAll: true } : null;
  }
  const { re: X, of } = nameTable(current);
  const term = (name: string) => of.get(name.trim());
  const isStash = (id: TermId, name: string) => { const tt = TERMS[id]; return name === tt.one || name === tt.many || tt.names.includes(name); };
  const setOrClear = (name: string, y: string): WordsRead => {
    const id = term(name);
    if (!id) return null;
    const yy = y.trim().replace(/^(?:(?:my|the|a|an|your)\s+)/, '');
    if (!yy || yy.split(' ').some((x) => NOT_IN_LABEL.has(x))) return null;
    // "call the goal Holiday", "call the payee Jay Smith": naming ONE goal or payee, not renaming the thing.
    if ((name === 'goal' || name === 'payee') && /\p{Lu}/u.test(typedSpan(text, yy))) return null;
    // "call goals goals again", "call pots goals": back to Stash's word.
    if (isStash(id, yy)) return current[id] ? { clear: id } : null;
    return { set: id, typed: typedSpan(text, yy) };
  };
  let m: RegExpExecArray | null;
  // "go back to calling it a pay profile", "back to saying goals"
  if ((m = new RegExp(`^(?:go )?back to (?:calling (?:it|them) |saying |the word )?${DET}${X}$`).exec(core))) {
    const id = term(m[1]);
    return id && current[id] && isStash(id, m[1]) ? { clear: id } : null;
  }
  // "stop calling goals pots", "don't call goals pots any more"
  if ((m = new RegExp(`^(?:stop|don'?t|dont|do not|no more) call(?:ing)? ${DET}${X} ${DET}${Y}(?: any ?more| anymore)?$`).exec(core))) {
    const id = term(m[1]);
    const alias = id ? current[id] : undefined;
    if (id && alias && [alias.one, alias.many].map((s) => s.toLowerCase()).includes(m[2].trim())) return { clear: id };
  }
  // The dislike, no new word yet: Stash asks for it. "stop saying payees", "i don't like the word goals", "can i call goals something else"
  const askRes = [
    new RegExp(`^(?:stop|don'?t|dont|do not|never) (?:say(?:ing)?|us(?:e|ing) the (?:word|name|term)|call(?:ing)? (?:it|them|things)) ${DET}${X}(?: any ?more)?$`),
    new RegExp(`^(?:i )?(?:don'?t|dont|do not) (?:like|love|get|understand) (?:the (?:word|name|term)|(?:it|them) being called|calling (?:it|them)|you calling (?:it|them)|you saying|when you say) ${DET}${X}$`),
    new RegExp(`^i (?:hate|dislike|can'?t stand) (?:the (?:word|name|term)|(?:it|them) being called|calling (?:it|them)|you calling (?:it|them)|when you say|you saying) ${DET}${X}$`),
    new RegExp(`^${DET}${X} (?:is|are|sounds?) (?:a )?(?:(?:really|so|a bit|kind of|kinda) )?(?:weird|odd|strange|bad|confusing|horrible|awful|naff|cringe|cringey|formal|boring|stiff|robotic|corporate)(?: (?:word|name|words|names))?$`),
    new RegExp(`^(?:can i |could i |can you |could you |let me )?(?:call|rename|name) ${DET}${X} (?:something else|differently|my own (?:way|thing|word|name))$`),
    new RegExp(`^(?:what else|something else) (?:can|could) (?:you|i|we) call ${DET}${X}$`),
  ];
  for (const r of askRes) {
    if ((m = r.exec(core))) { const id = term(m[1]); if (id) return { ask: id }; }
  }
  // "don't call it a pay profile, call it my details", "stop saying payees say contacts", "not goals, pots"
  if ((m = new RegExp(`^(?:(?:don'?t|dont|do not|stop|never|no more) (?:call(?:ing)? (?:it|them) |say(?:ing)? |us(?:e|ing) (?:the word )?)?|not )${DET}${X}(?: any ?more)? (?:but |instead )?(?:call (?:it|them)|say|use|just say|i call (?:it|them)|it'?s|they'?re) ${DET}${Y}$`).exec(core))) return setOrClear(m[1], m[2]);
  // "call my payment profile details", "call goals pots", "call payees my contacts", "call my goals 'pots' instead"
  if ((m = new RegExp(`^call ${DET}${X} (?:as |by )?${DET}${Y}$`).exec(core))) return setOrClear(m[1], m[2]);
  // "rename goals to pots", "change payees to contacts", "change the word payee to contact", "change the name of goals to pots"
  if ((m = new RegExp(`^(?:rename|change|switch) (?:the (?:word|name|term) |the name of |what you call )?${DET}${X} (?:to|as|into|for) ${DET}${Y}$`).exec(core))) return setOrClear(m[1], m[2]);
  // "say contacts instead of payees", "use pots not goals", "say details rather than pay profile"
  if ((m = new RegExp(`^(?:say|use|write|call (?:it|them)) ${DET}${Y} (?:instead of|not|rather than|in place of|for) ${DET}${X}$`).exec(core))) return setOrClear(m[2], m[1]);
  // "goals should be called pots", "payees can be called contacts", "refer to goals as pots", "i call my goals pots", "i call goals pots"
  if ((m = new RegExp(`^${DET}${X} (?:should|could|can|will|would) be called ${DET}${Y}$`).exec(core))) return setOrClear(m[1], m[2]);
  if ((m = new RegExp(`^refer to ${DET}${X} as ${DET}${Y}$`).exec(core))) return setOrClear(m[1], m[2]);
  if ((m = new RegExp(`^i (?:call|say) ${DET}${X} ${DET}${Y}$`).exec(core))) return setOrClear(m[1], m[2]);
  // "i prefer pots to goals", "i'd rather you said contacts instead of payees", "i'd prefer details over pay profile"
  if ((m = new RegExp(`^(?:i'?d|i would|i) (?:rather|prefer)(?: (?:if )?you(?: said| say| used| use| called (?:it|them)| call (?:it|them))?| it if you (?:said|called (?:it|them)))? ${DET}${Y} (?:to|instead of|than|over|not|rather than) ${DET}${X}$`).exec(core))) return setOrClear(m[2], m[1]);
  return null;
}

/** The label as they typed it (their capitals), found in the original text; the lower-case reading when it cannot be found. */
function typedSpan(original: string, lower: string): string {
  const flat = original.replace(/[’‘`]/g, "'").replace(/["“”]/g, ' ');
  const at = flat.toLowerCase().lastIndexOf(lower);
  return at >= 0 ? flat.slice(at, at + lower.length) : lower;
}

/** The answer to "What would you like me to call payees instead?": the whole text as a label, or null (then it is read as usual). */
export function readAskAnswer(raw: string): string | null {
  const t = String(raw ?? '').replace(/["“”]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
  if (!t || t.length > 60 || /\?|\d/.test(t)) return null;
  const n = normaliseText(t);
  // "call them contacts", "just contacts", "contacts please", "maybe contacts", "how about contacts", "let's go with contacts"
  const m = /^(?:(?:maybe|hmm|um|erm|ok|okay|oh|just|how about|what about|let'?s (?:go with|say|do)|go with|i'?d say|i'?ll say|say|use|try|call (?:it|them|those)|you can call (?:it|them)|i call (?:it|them))\s+)*(.+)$/.exec(n);
  const core = (m?.[1] ?? n).trim();
  if (!core || core.split(' ').length > 4 || /^(?:no|nope|nah|never ?mind|nevermind|cancel|forget it|leave it|it'?s fine|fine|nothing|don'?t know|dunno|idk|not sure)$/.test(core)) return null;
  return typedSpan(t, core);
}

/** A "never mind" to the ask: let it go. */
export const declinesAsk = (raw: string): boolean => /^(?:no|nope|nah|never ?mind|nevermind|cancel|forget it|leave it|it'?s fine|fine|keep it|leave it as it is|don'?t know|dunno|idk|not sure)(?: thanks| thank you)?$/.test(normaliseText(String(raw ?? '')).replace(/[.!]+$/, ''));

// ---------------------------------------------------------------------------
// Saving
// ---------------------------------------------------------------------------

/** Saves (or clears) one word in state.replyStyle.words. Returns the words now saved. */
export function setWord(state: UserState, id: TermId, word: TheirWord | null, now: Date): TheirWords {
  const style = { ...(state.replyStyle ?? {}) } as NonNullable<UserState['replyStyle']>;
  const words = { ...wordsOf(style.words) };
  if (word) words[id] = word;
  else delete words[id];
  if (hasWords(words)) style.words = words;
  else delete style.words;
  style.at = now.toISOString() as IsoTime;
  const { at: _at, ...rest } = style;
  if (Object.keys(rest).length === 0) delete state.replyStyle;
  else state.replyStyle = style;
  return words;
}

export function clearWords(state: UserState, now: Date): void {
  if (!state.replyStyle?.words) return;
  for (const id of TERM_IDS) setWord(state, id, null, now);
}

// ---------------------------------------------------------------------------
// Using them
// ---------------------------------------------------------------------------

/**
 * Words Stash must send exactly as written, even with their words on ('I\'ll call goals "pots"', the "what do you remember" line): wrapped
 * in PROTECT by the copy (protect), never changed by wordsOut, and the marks always taken out before anything is sent or kept.
 */
const PROTECT = '\u2063';
export const protect = (s: string): string => `${PROTECT}${s}${PROTECT}`;
export const unprotect = (s: string): string => (s.includes(PROTECT) ? s.split(PROTECT).join('') : s);

const VOWEL_SOUND = /^[aeiou]/i;
const cap = (s: string) => s.charAt(0).toLocaleUpperCase('en-GB') + s.slice(1);

/**
 * A message Stash sends, in their words: each of Stash's own words in TERMS that they renamed, written as Stash writes it ("goals",
 * "Goals"; never "GOALS"), outside any link. "a"/"an" before it follows the new word. Everything else is left exactly as it was.
 */
export function wordsOut(text: string, raw: TheirWords | undefined): string {
  const words = wordsOf(raw);
  if (!hasWords(words) || !text) return unprotect(text);
  if (text.includes(PROTECT)) return text.split(PROTECT).map((part, i) => (i % 2 === 1 ? part : wordsOut(part, words))).join('');
  const pairs: { form: string; to: string }[] = [];
  for (const id of TERM_IDS) {
    const w = words[id];
    if (!w) continue;
    for (const [form, n] of TERMS[id].out) pairs.push({ form, to: n === 'one' ? w.one : w.many });
  }
  pairs.sort((a, b) => b.form.length - a.form.length);
  // Links are left alone: each is cut out, the rest changed, then they go back.
  const links: string[] = [];
  let out = text.replace(/\b(?:https?:\/\/|www\.)\S+/gi, (l) => { links.push(l); return `\u0000${links.length - 1}\u0000`; });
  const re = new RegExp(`(?<![\\p{L}\\p{N}_/@.-])(${pairs.map((p) => esc(p.form)).join('|')})(?![\\p{L}\\p{N}_-])`, 'giu');
  out = out.replace(re, (hit: string, _g: string, at: number, whole: string) => {
    const low = hit.toLowerCase();
    const p = pairs.find((x) => x.form === low);
    if (!p) return hit;
    const capital = hit === cap(low);
    if (hit !== low && !capital) return hit; // ALL CAPS or mixed: a bank's or a shop's own label
    let to = capital ? cap(p.to) : p.to;
    // "a goal" -> "an ISA pot" / "an item" -> "a pot"
    const before = whole.slice(Math.max(0, at - 3), at);
    if (/(?:^|\s)an $/i.test(before) && !VOWEL_SOUND.test(to)) to = `\u0001${to}`;
    else if (/(?:^|\s)a $/i.test(before) && VOWEL_SOUND.test(to)) to = `\u0002${to}`;
    return to;
  });
  out = out.replace(/\b(an?) \u0001/gi, (_m, a: string) => `${a.charAt(0)} `).replace(/\b(a) \u0002/gi, (_m, a: string) => `${a}n `);
  return out.replace(/[\u0001\u0002]/g, '').replace(/\u0000(\d+)\u0000/g, (_m, i: string) => links[Number(i)] ?? '');
}

/** Words before their label that make it part of something else ("bank details", "Jay's details"): never read as Stash's word. */
const COMPOUND_BEFORE = /(?:\b(?:bank|banking|account|card|contact|login|personal|sort|payment|his|her|their|jay)|'s)\s+$/i;

/**
 * What they typed, in Stash's own words, so every reader that knows "goals" reads "show my pots". Null when nothing changed or it may
 * not change (see SAFETY 3). `ownNames`: their goals' and accounts' names (a goal called "Pots" is never read as "goals").
 */
export function wordsIn(raw: string, rawWords: TheirWords | undefined, ownNames: readonly string[] = []): string | null {
  const words = wordsOf(rawWords);
  if (!hasWords(words) || !raw || /\d/.test(raw) || hasBankDetails(raw) || raw.length > 300) return null;
  const own = new Set(ownNames.map((n) => n.trim().toLowerCase()));
  const pairs: { from: string; to: string }[] = [];
  for (const id of TERM_IDS) {
    const w = words[id];
    if (!w) continue;
    const t = TERMS[id];
    for (const [from, to] of [[w.many, t.many], [w.one, t.one]] as const) {
      if (!own.has(from.toLowerCase()) && !pairs.some((p) => p.from === from.toLowerCase())) pairs.push({ from: from.toLowerCase(), to });
    }
  }
  if (pairs.length === 0) return null;
  pairs.sort((a, b) => b.from.length - a.from.length);
  const re = new RegExp(`(?<![\\p{L}\\p{N}_'-])(${pairs.map((p) => esc(p.from)).join('|')})(?![\\p{L}\\p{N}_'-])`, 'giu');
  let changed = false;
  const out = raw.replace(re, (hit: string, _g: string, at: number, whole: string) => {
    const p = pairs.find((x) => x.from === hit.toLowerCase());
    if (!p) return hit;
    // A capital in the middle of a sentence is a name ("lunch at Pots"); at the start of a sentence it is just the start.
    const startOfSentence = /(?:^|[.!?]\s+)$/.test(whole.slice(0, at));
    if (!startOfSentence && hit !== hit.toLowerCase()) return hit;
    if (COMPOUND_BEFORE.test(whole.slice(Math.max(0, at - 16), at))) return hit;
    changed = true;
    return p.to;
  });
  return changed ? out : null;
}

/** The "what do you remember" lines (and the data export's): fixed wording, with the label they chose. */
export function wordsLines(raw: TheirWords | undefined, o: { forChat?: boolean } = {}): string[] {
  const words = wordsOf(raw);
  return TERM_IDS.filter((id) => words[id]).map((id) => {
    const t = TERMS[id];
    const w = words[id]!;
    // (forChat: the line goes in a message, where Stash's own word must not be changed to theirs: 'Call goals "pots"'.)
    return `Call ${o.forChat ? protect(t.label) : t.label} "${t.one === t.many ? w.one : w.many}"`;
  });
}

/** What a model is told (CONTEXT replyStyle.theirWords): Stash's word -> theirs. Only the checked labels. */
export function wordsForPrompt(raw: TheirWords | undefined): Record<string, string> | null {
  const words = wordsOf(raw);
  if (!hasWords(words)) return null;
  const out: Record<string, string> = {};
  for (const id of TERM_IDS) {
    const w = words[id];
    if (!w) continue;
    const t = TERMS[id];
    out[t.many] = t.one === t.many ? w.one : w.many;
  }
  return out;
}

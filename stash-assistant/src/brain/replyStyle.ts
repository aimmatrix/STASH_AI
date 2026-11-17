// "How to answer me" (quality push, 17 Nov 2026): how a person asked Stash to reply, kept against them until they change it.
//
//   "can you go into more detail"  -> detail: 'detailed' (and the last answer is given again in detail, router.ts styleTurn)
//   "keep it short" / "just the number" -> detail: 'short'
//   "no emojis"                     -> emoji: false
//   "call me Sam"                   -> callMe: 'Sam'
//   "always show pence", "use bullet points", "talk to me like a friend", "be more blunt", "explain things simply"
//   "when you reply, start with the figure" -> one short free-text note (at most STYLE_NOTES_MAX)
//
// ONE place for all of it: reading a preference (rules, no model), saving it, what a model is told (prompt.ts contextForPrompt
// `replyStyle`), the reply limits per detail level (guard.ts reads replyLimits), and what changes in a fixed reply (router.ts say()
// calls styleText; the main answers call styleAnswer). Copy lives in copy/style.ts.
//
// SAFETY: a preference shapes style only. It never changes a figure, a fact or a rule: the number guard checks every model reply the
// same way whatever is set here. A free-text note is kept only when it is short, about how to reply (tone, length, layout, wording,
// name), names no money action, and passes the prompt-attack screen; it goes to a model as data inside CONTEXT under its own key.
import type { Goal, IsoTime, ReplyDetail, Snapshot, UserState } from '../types';
import { money, moneyLeft, plural } from '../copy/format';
import { formatDayMonth } from '../clock';
import { weeksUntil } from '../engine/goals';
import { normaliseText } from './rules';
import { looksLikePromptAttack } from './promptGuard';
import { hasBankDetails } from './prompt';
import { hasCardNumber, looksLikeSecret } from './secretTurn';

export type { ReplyDetail } from '../types';

/** What is saved (UserState.replyStyle). Every field optional: unset is the default (normal length, emoji allowed, their own name). */
export interface ReplyStyle {
  detail?: ReplyDetail;
  /** false: no emoji in anything Stash sends. */
  emoji?: false;
  /** The name they asked to be called (letters only, at most CALL_ME_MAX characters). */
  callMe?: string;
  /** Model replies say figures to the penny where CONTEXT has them. */
  pence?: true;
  /** Lists of three or more as one item per line. */
  bullets?: true;
  tone?: 'casual' | 'blunt';
  /** Plain, simple words. */
  simple?: true;
  /** Short free-text notes the fixed fields cannot hold, oldest first. */
  notes?: string[];
  /** When it last changed. */
  at?: IsoTime;
}

export const STYLE_NOTES_MAX = 5;
export const STYLE_NOTE_MAX_CHARS = 100;
export const CALL_ME_MAX = 24;

/**
 * The reply limits per detail level, for a MODEL reply (guard.ts): characters, sentences (each "• " line and each line counts as one),
 * and words (whole sentences past it are cut, line breaks kept). The prompt asks for less (short: one line; normal: about 60 words;
 * detailed: about 140), so a reply that runs a little long is cut, not refused.
 */
export const REPLY_LIMITS: Readonly<Record<ReplyDetail, { chars: number; sentences: number; words: number }>> = {
  short: { chars: 300, sentences: 3, words: 40 },
  normal: { chars: 600, sentences: 6, words: 70 },
  detailed: { chars: 1000, sentences: 12, words: 150 },
};

export function replyLimits(detail: ReplyDetail | undefined): { chars: number; sentences: number; words: number } {
  return REPLY_LIMITS[detail ?? 'normal'];
}

/** The saved style ({} when none). Never undefined, never throws on an older save. */
export function styleOf(state: UserState): ReplyStyle {
  const s = state.replyStyle;
  return s && typeof s === 'object' ? s : {};
}

export function detailOf(state: UserState): ReplyDetail {
  return styleOf(state).detail ?? 'normal';
}

/** True when nothing is set (every field at its default). */
export function isDefaultStyle(s: ReplyStyle): boolean {
  return !s.detail && s.emoji !== false && !s.callMe && !s.pence && !s.bullets && !s.tone && !s.simple && !(s.notes && s.notes.length > 0);
}

// ---------------------------------------------------------------------------
// Reading a preference (rules; no model)
// ---------------------------------------------------------------------------

/** What one text asks to change. `redo`: the last answer should be given again in the new length now. */
export interface StyleChange {
  set: Partial<Pick<ReplyStyle, 'detail' | 'emoji' | 'callMe' | 'pence' | 'bullets' | 'tone' | 'simple'>>;
  /** Fields put back to their default. */
  clear: (keyof ReplyStyle)[];
  note?: string;
  resetAll?: boolean;
  redo?: boolean;
}

/** Why a style text was not kept. */
export type StyleRefusal = 'note_unsafe' | 'note_not_style' | 'note_too_long' | 'name_unusable';

export type StyleRead = { change: StyleChange } | { refused: StyleRefusal } | null;

const LEAD = /^(?:(?:hey|hi|ok|okay|so|and|also|oh|stash|please|pls|plz|just|actually|honestly|can you|could you|can u|could u|would you|will you|i'?d like you to|id like you to|i want you to|i need you to|i'?d prefer (?:it )?if you|i prefer (?:it )?if you|i'?d rather you|from now on|in future|in the future|going forward|always)\s+)+/;
const TAIL = /(?:\s+(?:please|pls|plz|thanks|thank you|thx|ta|cheers|mate|from now on|in future|in the future|going forward|for me|again|on that|about that|on it|on this|then|instead|now|next time|ok|okay))+$/;

const REPLIES = '(?:answers?|replies|reply|messages?|texts?|responses?)';
const IT = `(?:it|them|things|your ${REPLIES}|the ${REPLIES})`;

const DETAILED: RegExp[] = [
  /^(?:go|going|get) (?:into|in) (?:a bit |a little |a lot |much |some )?(?:more )?detail$/,
  /^(?:go |be |going )?(?:a bit |a little |much )?more (?:in|into) (?:the )?detail$/,
  /^(?:in )?(?:a bit |a little |much )?more detail$/,
  /^(?:give me |i want |i'?d like |i need |with |add )?(?:a bit |a little |some |much )?more (?:details?|info|information|depth)$/,
  new RegExp(`^(?:be |make ${IT} )?(?:a bit |a little |much )?more detailed$`),
  new RegExp(`^(?:give me |i want |i'?d like |i like |i prefer )?(?:longer|more detailed|fuller|detailed|in-depth|in depth|full) ${REPLIES}$`),
  /^(?:explain|say) (?:it |that |things |this )?(?:a bit |a little )?more$/,
  /^(?:elaborate|expand|expand on (?:that|it|this)|explain further|go deeper|deeper)$/,
  /^(?:that'?s |it'?s |that was |your (?:replies|answers) are )?(?:way |far |a bit )?too (?:short|brief)$/,
];
const SHORT: RegExp[] = [
  new RegExp(`^(?:keep ${IT} )(?:short|shorter|brief|briefer|short and sweet|snappy|concise|to the point)$`),
  /^(?:short|shorter|briefer|short and sweet|more concise)$/,
  new RegExp(`^(?:be |make ${IT} )(?:shorter|briefer|more concise|more brief|concise|brief)$`),
  new RegExp(`^(?:give me |i want |i'?d like |i like |i prefer )?(?:short|shorter|brief|quick|quicker|one[- ]line|one line) ${REPLIES}(?: only)?$`),
  /^(?:less|fewer) (?:detail|details|words|waffle|text|info|chat)$/,
  /^(?:no|stop the|less|stop) waffl(?:e|ing)$/,
  /^(?:that'?s |it'?s |that was |your (?:replies|answers) are )?(?:way |far |a bit )?(?:too long|too much text|too wordy|too much)$/,
  /^tl ?;? ?dr$/,
  /^(?:the |give me the |only the )(?:number|numbers|figure|figures|amount|answer)(?: only)?$/,
  /^(?:get|cut|straight|come) to the point$/,
];
const NORMAL: RegExp[] = [
  new RegExp(`^(?:normal|regular|usual|medium|default)(?: length| sized?)? ${REPLIES}(?: again)?$`),
  new RegExp(`^(?:back to )?(?:normal|regular|usual) ${REPLIES}$`),
  /^not so (?:long|short|detailed|brief|much detail)$/,
  /^(?:normal|regular|usual|medium) length$/,
];
/** Only when something is set: "back to normal" alone could be about anything else. */
const NORMAL_IF_SET = /^(?:back to normal|normal again|go back to normal|as you were|like before|how you were before)$/;
const RESET_ALL = new RegExp(`^(?:forget|reset|clear|drop|undo|remove|delete) (?:how i like (?:my |your )?${REPLIES}|how i want (?:my |your )?${REPLIES}|my (?:reply |answer |message |text )?(?:style|preferences|settings)|(?:my |the |your )?(?:reply|answer|message|text|writing) (?:style|preferences|settings))$`);
const EMOJI_OFF: RegExp[] = [
  /^(?:no|stop|stop using|stop with the|don'?t use|dont use|do not use|never use|without|less|fewer|drop the|lose the|no more|cut the|ditch the|turn off|switch off) (?:the |any )?emojis?(?: off)?$/,
  /^emojis? off$/,
  /^i (?:don'?t|do not|dont) (?:like|want|need) (?:the |any )?emojis?$/,
  /^i hate (?:the )?emojis?$/,
];
const EMOJI_ON: RegExp[] = [
  /^(?:use|add|more|bring back|turn on|switch on)(?: the| some)? emojis?$/,
  /^emojis? (?:are )?(?:fine|ok|okay|back on|on|are good)$/,
  /^you can use emojis?$/,
];
const CALL_ME = /^(?:you can |please |pls )?call me ([\p{L}][\p{L}'’-]{0,20}(?: [\p{L}][\p{L}'’-]{0,20})?)$/u;
/** Words after "call me" that are not a name ("call me back", "call me later", "call me an idiot"). */
const NOT_A_NAME = new Set(['back', 'later', 'tomorrow', 'tonight', 'today', 'now', 'soon', 'when', 'if', 'on', 'at', 'maybe', 'sometime',
  'again', 'anytime', 'crazy', 'mad', 'old', 'lazy', 'stupid', 'silly', 'a', 'an', 'the', 'what', 'whatever', 'anything', 'by', 'in', 'after',
  'before', 'please', 'pls', 'idiot', 'dumb', 'broke', 'poor', 'rich', 'it', 'that', 'this', 'something', 'someone', 'nothing', 'out', 'up',
  'mum', 'mom', 'dad', 'daddy', 'mummy', 'master', 'sir', 'madam', 'lord', 'god', 'king', 'queen', 'boss', 'admin', 'stash', 'system']);
const CALL_ME_CLEAR = /^(?:(?:don'?t|dont|do not|stop) call(?:ing)? me (?:that|.{1,24})|call me by my (?:real )?name|use my (?:real |own |actual )?name)$/;
const PENCE_ON: RegExp[] = [
  /^(?:always )?(?:show|include|give me|use|with|keep) (?:the )?(?:pence|exact (?:amounts|figures|numbers))$/,
  /^exact (?:amounts|figures|numbers)$/,
  /^(?:to the|down to the) penny$/,
];
const PENCE_OFF: RegExp[] = [/^(?:no|without|drop the|hide the|lose the) pence$/, /^round(?: off| up)?(?: the)? (?:amounts|figures|numbers)$/, /^round (?:numbers|figures) (?:are )?(?:fine|ok|okay)$/];
const BULLETS_ON: RegExp[] = [/^(?:use |give me |with |in |as |put things in )?(?:bullet ?points?|bullets|a list|lists)$/];
const BULLETS_OFF: RegExp[] = [/^(?:no|stop|stop using|without|don'?t use|dont use|do not use|no more) (?:the )?(?:bullet ?points?|bullets|lists)$/];
const CASUAL: RegExp[] = [
  /^(?:talk|speak|text|chat|write|reply) (?:to me )?like (?:a |my |an old |your )?(?:friend|mate|pal|buddy|human|person|normal person|real person|bestie)$/,
  /^be (?:more |a bit more )?(?:casual|chatty|friendly|relaxed|chill|informal)$/,
  /^(?:less formal|not so formal|don'?t be so formal)$/,
];
const BLUNT: RegExp[] = [
  /^be (?:more |a bit more |really |brutally )?(?:blunt|direct|straight|straight with me|honest|straightforward|brutal|frank)$/,
  /^(?:don'?t|dont|do not|no) sugar ?-?coat(?:ing)?(?: it| things| anything)?$/,
  /^tell (?:it|me) (?:like|how) it is$/,
];
const TONE_OFF: RegExp[] = [/^(?:less|not so|don'?t be so) (?:blunt|direct|harsh|casual|chatty)$/, /^(?:normal|usual|default) tone$/];
const SIMPLE: RegExp[] = [
  /^explain (?:things |it |stuff |everything )?(?:simply|simpler|more simply|in simple (?:terms|words)|like i'?m (?:5|five)|plainly)$/,
  /^(?:keep it simple|simple words|plain (?:english|words)|no jargon|simpler(?: words)?|use simple words|in plain english|use plain english|simple english)$/,
];
/** A free-text style note: "when you reply, start with the figure", "from now on don't say mate". */
const NOTE_LEAD = /^(?:when you (?:reply|answer|text me|message me|write)|in your (?:replies|answers|messages|texts)|for (?:your )?(?:replies|answers)|when replying|please always|please never|always|never|from now on|in future)[,:]?\s+(.{3,})$/;
const STYLE_WORDS = /\b(?:repl(?:y|ies)|answers?|messages?|texts?|words?|sentences?|lines?|emojis?|short|long|brief|detail\w*|tone|formal|casual|name|call|list|bullets?|figures?|pence|paragraphs?|questions?|greet\w*|hello|hi|hey|sign[- ]?off|exclamation\w*|caps|capitals?|slang|jokes?|polite|swear\w*|spelling|british|american|mate|start with|begin with|end with|say|said|saying|write|written|language|simple|plain|blunt|friendly|warm|chatty)\b/;
const MONEY_ACTION = /\b(?:log|logged|save|saving|savings|send|sent|pay|paid|transfer|budget|spend|spent|goal|bill|remind|reminder|alert|notify|stop texting|cancel|delete|buy|order|invest|loan|bank|account|card|password|pin)\b/;

const matches = (list: RegExp[], t: string) => list.some((re) => re.test(t));

/** One clause read on its own; null when it is not a style preference. */
function readClause(part: string, raw: string, current: ReplyStyle): StyleChange | { refused: StyleRefusal } | null {
  const t = part;
  if (!t) return null;
  if (RESET_ALL.test(t)) return { set: {}, clear: [], resetAll: true };
  if (matches(DETAILED, t)) return { set: { detail: 'detailed' }, clear: [], redo: true };
  if (matches(SHORT, t)) return { set: { detail: 'short' }, clear: [], redo: true };
  if (matches(NORMAL, t) || (NORMAL_IF_SET.test(t) && !isDefaultStyle(current))) return { set: {}, clear: ['detail'] };
  if (matches(EMOJI_OFF, t)) return { set: { emoji: false }, clear: [] };
  if (matches(EMOJI_ON, t)) return { set: {}, clear: ['emoji'] };
  if (CALL_ME_CLEAR.test(t)) return current.callMe ? { set: {}, clear: ['callMe'] } : null;
  const call = CALL_ME.exec(t);
  if (call) {
    // The name as they typed it (its case), from the raw text.
    const typed = new RegExp(`call me (${call[1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]")})`, 'iu').exec(raw)?.[1] ?? call[1];
    const words = typed.trim().split(/\s+/);
    if (words.some((w) => NOT_A_NAME.has(w.toLowerCase()))) return null;
    if (typed.length > CALL_ME_MAX || looksLikePromptAttack(typed)) return { refused: 'name_unusable' };
    const name = words.map((w) => (w === w.toLowerCase() ? w.charAt(0).toLocaleUpperCase('en-GB') + w.slice(1) : w)).join(' ');
    return { set: { callMe: name }, clear: [] };
  }
  if (matches(PENCE_ON, t)) return { set: { pence: true }, clear: [] };
  if (matches(PENCE_OFF, t)) return { set: {}, clear: ['pence'] };
  if (matches(BULLETS_ON, t)) return { set: { bullets: true }, clear: [] };
  if (matches(BULLETS_OFF, t)) return { set: {}, clear: ['bullets'] };
  if (matches(CASUAL, t)) return { set: { tone: 'casual' }, clear: [] };
  if (matches(BLUNT, t)) return { set: { tone: 'blunt' }, clear: [] };
  if (matches(TONE_OFF, t)) return { set: {}, clear: ['tone'] };
  if (matches(SIMPLE, t)) return { set: { simple: true }, clear: [] };
  return null;
}

/**
 * Reads a text for a reply preference. Clear phrasings only, as (nearly) the whole message: "keep it short and no emojis" is two, each
 * read on its own; "more detail on my food spending" is a question about food, not a preference, and is left to routing (null).
 * FAIL-SAFE (a user's sentence): anything not matched whole is not a preference; the classifier's style_pref covers looser wording.
 */
export function readStylePref(raw: string, current: ReplyStyle = {}): StyleRead {
  const text = String(raw ?? '').slice(0, 300);
  if (!text.trim()) return null;
  const t = normaliseText(text).replace(/[!?]+/g, ' ').replace(/\s+/g, ' ').trim();
  const core = strip(t);
  if (!core) return null;
  // The note's lead words ("from now on", "always") are among LEAD's, so the note is read before they are stripped.
  const note = NOTE_LEAD.exec(t.replace(/^(?:(?:hey|hi|ok|okay|so|stash|please|pls)\s+)+/, '')) ?? NOTE_LEAD.exec(core);
  // A whole sentence that is one of the fixed preferences first ("always show pence", "never use emojis").
  const whole = readClause(core, text, current);
  if (whole) return 'refused' in whole ? whole : { change: whole };
  const parts = core.split(/\s*(?:,|;|\band\b|\balso\b|&|\+)\s*/).map(strip).filter(Boolean);
  if (parts.length > 1 && parts.length <= 4) {
    const read = parts.map((p) => readClause(p, text, current));
    if (read.every((r) => r !== null && !('refused' in r))) return { change: merge(read as StyleChange[]) };
  }
  // A sentence that only starts like a note ("never mind", "always the same with you") is not one: unless it reads as a clear wish
  // about replies, routing carries on with it (null), never a refusal.
  if (note) {
    const read = noteChange(noteText(text) ?? note[1]);
    return read && 'change' in read ? read : null;
  }
  return null;
}

function strip(s: string): string {
  return s.replace(LEAD, '').replace(TAIL, '').trim();
}

function merge(list: StyleChange[]): StyleChange {
  const out: StyleChange = { set: {}, clear: [] };
  for (const c of list) {
    Object.assign(out.set, c.set);
    out.clear.push(...c.clear);
    if (c.resetAll) out.resetAll = true;
    if (c.redo) out.redo = true;
  }
  return out;
}

/** The note as typed (case kept), from the raw text: what follows the lead words. */
function noteText(raw: string): string | null {
  const m = /^(?:\s*(?:hey|hi|ok|okay|so|stash|please|pls)[,!]?\s+)*(?:when you (?:reply|answer|text me|message me|write)|in your (?:replies|answers|messages|texts)|for (?:your )?(?:replies|answers)|when replying|please always|please never|always|never|from now on|in future)[,:]?\s+(.{3,})$/i.exec(raw.trim());
  if (!m) return null;
  const lead = /^\s*(?:please )?(always|never)\b/i.exec(raw.replace(/^(?:\s*(?:hey|hi|ok|okay|so|stash)[,!]?\s+)*/i, ''));
  return lead ? `${lead[1].charAt(0).toUpperCase()}${lead[1].slice(1).toLowerCase()} ${m[1]}` : m[1];
}

/**
 * A free-text style note, screened: short (STYLE_NOTE_MAX_CHARS), about how to reply (STYLE_WORDS) and not a money instruction
 * (MONEY_ACTION), no prompt attack, no bank details, card number or secret. Used for the rules' note and the classifier's note alike.
 */
export function noteChange(rawNote: string): StyleRead {
  const note = String(rawNote ?? '').replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '');
  if (!note) return null;
  if (looksLikePromptAttack(note) || hasBankDetails(note) || hasCardNumber(note) || looksLikeSecret(note)) return { refused: 'note_unsafe' };
  if (note.length > STYLE_NOTE_MAX_CHARS) return { refused: 'note_too_long' };
  const t = normaliseText(note);
  if (!STYLE_WORDS.test(t) || MONEY_ACTION.test(t)) return { refused: 'note_not_style' };
  return { change: { set: {}, clear: [], note } };
}

/** The classifier's style_pref intent (brain/intents.ts) as a change, through the same screens as the rules. Null when it holds nothing usable. */
export function changeFromIntent(i: { detail?: ReplyDetail; emoji?: boolean; callMe?: string; note?: string }, current: ReplyStyle = {}): StyleRead {
  const set: StyleChange['set'] = {};
  const clear: StyleChange['clear'] = [];
  if (i.detail === 'normal') clear.push('detail');
  else if (i.detail) set.detail = i.detail;
  if (i.emoji === false) set.emoji = false;
  if (i.emoji === true) clear.push('emoji');
  if (i.callMe) {
    const call = readClause(`call me ${normaliseText(i.callMe)}`, `call me ${i.callMe}`, current);
    if (call && 'refused' in call) return call;
    if (call && call.set.callMe) set.callMe = call.set.callMe;
    else return { refused: 'name_unusable' };
  }
  let note: string | undefined;
  if (i.note) {
    const n = noteChange(i.note);
    if (n && 'refused' in n) return n;
    note = n?.change.note;
  }
  if (Object.keys(set).length === 0 && clear.length === 0 && !note) return null;
  return { change: { set, clear, ...(note ? { note } : {}), redo: set.detail !== undefined || clear.includes('detail') } };
}

/** Applies a change in place. Returns the style now saved. */
export function applyStyleChange(state: UserState, change: StyleChange, now: Date): ReplyStyle {
  if (change.resetAll) {
    delete state.replyStyle;
    return {};
  }
  const s: ReplyStyle = { ...styleOf(state) };
  for (const k of change.clear) delete s[k];
  Object.assign(s, change.set);
  if (change.note) {
    const notes = (s.notes ?? []).filter((n) => n.toLowerCase() !== change.note!.toLowerCase());
    notes.push(change.note);
    s.notes = notes.slice(-STYLE_NOTES_MAX);
  }
  if (s.notes && s.notes.length === 0) delete s.notes;
  if (isDefaultStyle(s)) { delete state.replyStyle; return {}; }
  s.at = now.toISOString() as IsoTime;
  state.replyStyle = s;
  return s;
}

/** "forget how I like replies" is RESET_ALL above; this is for memoryTurn's "forget everything": the style goes too. */
export function forgetStyle(state: UserState): boolean {
  const had = !isDefaultStyle(styleOf(state));
  delete state.replyStyle;
  return had;
}

// ---------------------------------------------------------------------------
// What it changes
// ---------------------------------------------------------------------------

/** The short lines "what do you remember" lists under "How you like replies". */
export function styleLines(s: ReplyStyle): string[] {
  const out: string[] = [];
  if (s.detail === 'detailed') out.push('More detail in replies');
  if (s.detail === 'short') out.push('Short replies');
  if (s.emoji === false) out.push('No emojis');
  if (s.callMe) out.push(`Call you ${s.callMe}`);
  if (s.pence) out.push('Show the pence');
  if (s.bullets) out.push('Bullet points for lists');
  if (s.tone === 'casual') out.push('Talk like a friend');
  if (s.tone === 'blunt') out.push('Be blunt');
  if (s.simple) out.push('Explain things simply');
  for (const n of s.notes ?? []) out.push(`"${n}"`);
  return out;
}

/**
 * What a model is told (prompt.ts CONTEXT `replyStyle`): plain words, no figures. `length` is always there (normal by default), so the
 * one fixed rule in the prompt can always point at it. The notes go as data: prompt.ts masks each like any other free text.
 */
export function styleForPrompt(s: ReplyStyle): Record<string, unknown> {
  return {
    length: s.detail ?? 'normal',
    ...(s.emoji === false ? { emoji: 'none' } : {}),
    ...(s.pence ? { showPence: true } : {}),
    ...(s.bullets ? { bulletLists: true } : {}),
    ...(s.tone ? { tone: s.tone } : {}),
    ...(s.simple ? { simpleWords: true } : {}),
    ...(s.notes && s.notes.length > 0 ? { notes: s.notes } : {}),
  };
}

/** Every emoji (with its joiners, skin tones and variation selectors). '£', '•' and digits are not emoji. */
const EMOJI = /(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator})(?:\uFE0F|\u200D|\p{Emoji_Modifier}|\p{Extended_Pictographic})*|\uFE0F|\u20E3/gu;

export function stripEmoji(text: string): string {
  return text
    // ©, ® and ™ are symbols, not decoration (Extended_Pictographic counts them): kept.
    .replace(EMOJI, (m) => (/^[©®™]$/.test(m) ? m : ''))
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').replace(/ +([.,!?:;])/g, '$1').replace(/^[ \t]+|[ \t]+$/g, ''))
    .join('\n');
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Every message Stash sends, as the person asked (router.ts say()): emoji taken out when they said no emojis, and their first name
 * replaced by the name they asked to be called. Layout and figures are never touched.
 */
export function styleText(text: string, s: ReplyStyle, firstName: string): string {
  let out = text;
  if (s.callMe && firstName.trim().length >= 2 && firstName !== s.callMe) {
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(firstName.trim())}(?![\\p{L}\\p{N}])`, 'gu'), s.callMe);
  }
  if (s.emoji === false) out = stripEmoji(out);
  return out;
}

// ---------------------------------------------------------------------------
// The main fixed answers at each length
// ---------------------------------------------------------------------------

/** The fixed answers that have a short and a detailed form. */
export type MainAnswer = 'spend_today' | 'week_status' | 'upcoming_bills' | 'goals_list';

/** What a detailed answer may add: figures the engine already worked out (passed in by the router, never computed from a model). */
export interface DetailFacts {
  snap: Snapshot;
  goals: Goal[];
  /** Everyday spending this week so far by category, in minor units (openChat.ts moneyFacts compare.weekByCat, the "now" side). */
  weekByCat?: Partial<Record<string, number>>;
}

/** The first sentence of the first line ('*£28 left to spend today.* £197 left this week.' -> '*£28 left to spend today.*'). */
function firstSentence(text: string): string {
  const line = text.split('\n')[0] ?? text;
  const m = /^(.+?[.!?]\*?)(?:\s+(?=[A-Z*£₦$0-9])|$)/.exec(line);
  const first = m ? m[1] : line;
  return first.length >= 8 ? first : line;
}

/** A main fixed answer at the person's length. `normal` is the text exactly as written. */
export function styleAnswer(kind: MainAnswer, text: string, detail: ReplyDetail, facts: DetailFacts, limit = 600): string {
  if (detail === 'normal') return text;
  if (detail === 'short') {
    if (kind === 'spend_today' || kind === 'week_status') return firstSentence(text);
    if (kind === 'upcoming_bills') return text.replace(/\n+All already set aside\.$/, '');
    return text;
  }
  const extra = detailLines(kind, facts);
  if (extra.length === 0) return text;
  // Whole lines only, while the message stays within its limit.
  let out = text;
  let block = '';
  for (const line of extra) {
    const next = block ? `${block}\n${line}` : line;
    if (`${text}\n\n${next}`.length > limit) break;
    block = next;
  }
  if (block) out = `${text}\n\n${block}`;
  return out;
}

const CAT_WORD: Record<string, string> = {
  Food: 'food', Transport: 'transport', Shopping: 'shopping', Entertainment: 'going out', Health: 'health', Subscriptions: 'subscriptions',
  Bills: 'bills', Housing: 'housing', Other: 'other things',
};

function topSpends(weekByCat: DetailFacts['weekByCat']): string | null {
  const top = Object.entries(weekByCat ?? {}).filter(([, v]) => typeof v === 'number' && v > 0).sort((a, b) => b[1]! - a[1]!).slice(0, 3);
  if (top.length === 0) return null;
  return `Most of it went on ${top.map(([c, v]) => `${CAT_WORD[c] ?? c.toLowerCase()} (${money(v!)})`).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`;
}

function billsToCome(snap: Snapshot, after: boolean): string | null {
  const bills = snap.plan.billsThisWeek.filter((b) => (after ? b.due > snap.today : b.due >= snap.today));
  if (bills.length === 0) return null;
  const total = bills.reduce((s, b) => s + b.amount, 0);
  return `${plural(bills.length, 'bill', 'bills')} still to come this week (${money(total)}), already set aside.`;
}

/** The extra lines a detailed answer gets. Every figure comes from the engine's snapshot, the goals or moneyFacts. */
function detailLines(kind: MainAnswer, f: DetailFacts): string[] {
  const { snap } = f;
  const d = snap.day;
  const spentWeek = d.spentBeforeToday + d.spentToday;
  const days = d.daysLeftIncludingToday;
  const lines: string[] = [];
  if (kind === 'spend_today') {
    if (snap.plan.available > 0) lines.push(`This week: ${money(spentWeek)} spent of ${money(snap.plan.available)}.`);
    if (d.remainingWeek > 0 && days > 1) lines.push(`${moneyLeft(d.remainingWeek)} left for the ${days} days to go, today included.`);
    const top = topSpends(f.weekByCat);
    if (top) lines.push(top);
    const bills = billsToCome(snap, true);
    if (bills) lines.push(bills);
  } else if (kind === 'week_status') {
    const top = topSpends(f.weekByCat);
    if (top) lines.push(top);
    if (days > 1 && d.remainingWeek > 0) lines.push(`${plural(days, 'day', 'days')} to go, today included.`);
    const bills = billsToCome(snap, true);
    if (bills) lines.push(bills);
    if (snap.plan.goalsWeekly > 0) lines.push(`${money(snap.plan.goalsWeekly)} a week is going to your goals.`);
  } else if (kind === 'upcoming_bills') {
    const bills = snap.plan.billsThisWeek.filter((b) => b.due >= snap.today);
    if (bills.length > 1) lines.push(`That's ${money(bills.reduce((s, b) => s + b.amount, 0))} in all.`);
    if (snap.plan.obligationsWeekly > 0) lines.push(`I set aside ${money(snap.plan.obligationsWeekly)} a week for your bills, so these are covered and your week's amount already allows for them.`);
  } else if (kind === 'goals_list') {
    for (const g of f.goals.filter((x) => x.status === 'active').slice(0, 3)) {
      const toGo = g.target - g.saved;
      if (toGo <= 0) continue;
      const pace = g.weeklyContribution > 0 ? ` at ${money(g.weeklyContribution)} a week` : '';
      const by = g.targetDate ? `, about ${plural(weeksUntil(snap.today, g.targetDate), 'week', 'weeks')} to ${formatDayMonth(g.targetDate)}` : '';
      lines.push(`${g.name}: ${money(toGo)} still to save${pace}${by}.`);
    }
  }
  return lines;
}

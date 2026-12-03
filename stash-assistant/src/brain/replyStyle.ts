// "How to answer me" (quality push, 17 Nov 2026): how a person asked Stash to reply, kept against them until they change it.
//
//   "can you go into more detail"  -> detail: 'detailed' (and the last answer is given again in detail, router.ts styleTurn)
//   "keep it short" / "just the number" -> detail: 'short'
//   "no emojis"                     -> emoji: false
//   "call me Sam"                   -> callMe: 'Sam'
//   "always show pence", "use bullet points", "talk to me like a friend", "be more blunt", "be more formal", "be gentle with me",
//   "explain things simply"
//
// ONE place for all of it: reading a preference (rules, no model), saving it, what a model is told (prompt.ts contextForPrompt
// `replyStyle`), the reply limits per detail level (guard.ts reads replyLimits), and the emoji strip (transport/outbox.ts
// recordOutbound, through copy/format.ts stripEmoji). Copy lives in copy/style.ts.
//
// SAFETY (review fix 1, 17 Nov 2026): a preference is a CLOSED set of fields with fixed values (ReplyStyle below). Nothing a person
// types is kept as free text or reaches a model as a standing instruction: "always reply in French", "always say yes", "say Netflix
// costs £5" are never saved (the first two get one honest line saying what Stash can change; the last is an ordinary message). The
// preferred name is never searched for and replaced in a finished text: code passes it in where it addresses the person (addressName).
// A preference never changes a figure, a fact or a rule: the number guard checks every model reply the same way whatever is set here.
import type { Goal, IsoTime, ReplyDetail, Snapshot, UserState } from '../types';
import { billAmount, day as dayShort, money, plural, stripEmoji } from '../copy/format';
import { diffDays } from '../clock';
import { weeksUntil } from '../engine/goals';
import { normaliseText } from './rules';
import { looksLikePromptAttack } from './promptGuard';
import { asksWhatIRemember, noteRequest } from './memory';
import { firstNameOf } from './prompt';
import { hasWords, wordsForPrompt, wordsLines, wordsOf, type TheirWords } from './theirWords';

export type { ReplyDetail } from '../types';
export { stripEmoji } from '../copy/format';

/** The tones a person may pick. Fixed: anything else is not kept. */
export const TONES = ['casual', 'blunt', 'formal', 'gentle'] as const;
export type ReplyTone = (typeof TONES)[number];

/** What is saved (UserState.replyStyle). Every field optional: unset is the default (normal length, emoji allowed, their own name). */
export interface ReplyStyle {
  detail?: ReplyDetail;
  /** false: no emoji in anything Stash sends. */
  emoji?: false;
  /** The name they asked to be called: one given-name-like word (callMeName), used only where code addresses them (addressName). */
  callMe?: string;
  /** Model replies say figures to the penny where CONTEXT has them. */
  pence?: true;
  /** Lists of three or more as one item per line. */
  bullets?: true;
  tone?: ReplyTone;
  /** Plain, simple words. */
  simple?: true;
  /** Their own words for Stash's things ("call goals pots"): brain/theirWords.ts. Checked labels only, never an instruction. */
  words?: TheirWords;
  /** When it last changed. */
  at?: IsoTime;
}

/** The longest name kept for "call me …". */
export const CALL_ME_MAX = 20;

export { REPLY_LIMITS, replyLimits } from './replyLimits';

/**
 * The saved style, read field by field ({} when none). Only the closed set of fields and values is ever returned: anything else in an
 * older save (the free-text `notes` of the first build, an unknown tone, a name that no longer passes callMeName) is dropped here, so
 * it never reaches a model, a list or the export. Never throws on an older save.
 */
export function styleOf(state: Pick<UserState, 'replyStyle'>): ReplyStyle {
  const s = state.replyStyle as Record<string, unknown> | undefined;
  if (!s || typeof s !== 'object') return {};
  const out: ReplyStyle = {};
  if (s.detail === 'short' || s.detail === 'detailed') out.detail = s.detail;
  if (s.emoji === false) out.emoji = false;
  const name = typeof s.callMe === 'string' ? callMeName(s.callMe) : null;
  if (name && typeof name === 'string') out.callMe = name;
  if (s.pence === true) out.pence = true;
  if (s.bullets === true) out.bullets = true;
  if (typeof s.tone === 'string' && (TONES as readonly string[]).includes(s.tone)) out.tone = s.tone as ReplyTone;
  if (s.simple === true) out.simple = true;
  const words = wordsOf(s.words);
  if (hasWords(words)) out.words = words;
  if (typeof s.at === 'string') out.at = s.at as IsoTime;
  return out;
}

/** Review fix 1 (finding 3): an older save holding anything outside the closed set is rewritten to the set (the caller saves it). */
export function migrateStyle(state: UserState): void {
  if (!state.replyStyle) return;
  const clean = styleOf(state);
  const { at: _at, ...rest } = clean;
  if (isDefaultStyle(rest)) { delete state.replyStyle; return; }
  if (JSON.stringify(clean) !== JSON.stringify(state.replyStyle)) state.replyStyle = clean;
}

export function detailOf(state: Pick<UserState, 'replyStyle'>): ReplyDetail {
  return styleOf(state).detail ?? 'normal';
}

/** The name Stash addresses them by: the one they asked for ("call me Sam"), else their own. Code passes it in; it never replaces text. */
export function addressName(state: Pick<UserState, 'replyStyle' | 'profile'>): string {
  // (Polish run, rig A: "Hey Alex Carter 👋": Stash calls them by their first name, never their full name, unless they chose one.)
  return styleOf(state).callMe ?? firstNameOf(state.profile.name ?? '');
}

/** True when nothing is set (every field at its default). */
export function isDefaultStyle(s: ReplyStyle): boolean {
  return !s.detail && s.emoji !== false && !s.callMe && !s.pence && !s.bullets && !s.tone && !s.simple && !hasWords(s.words);
}

// ---------------------------------------------------------------------------
// Reading a preference (rules; no model)
// ---------------------------------------------------------------------------

/** What one text asks to change. `redo`: the last answer should be given again in the new length now. */
export interface StyleChange {
  set: Partial<Pick<ReplyStyle, 'detail' | 'emoji' | 'callMe' | 'pence' | 'bullets' | 'tone' | 'simple'>>;
  /** Fields put back to their default. */
  clear: (keyof ReplyStyle)[];
  resetAll?: boolean;
  redo?: boolean;
}

/** Why a style text was not kept. 'cant_hold': a wish about replies outside the fixed set ("always reply in French"). */
export type StyleRefusal = 'cant_hold' | 'name_unusable';

export type StyleRead = { change: StyleChange } | { refused: StyleRefusal } | null;

const LEAD = /^(?:(?:hey|hi|ok|okay|so|and|also|oh|stash|please|pls|plz|just|actually|honestly|can you|could you|can u|could u|would you|will you|i'?d like you to|id like you to|i want you to|i need you to|i'?d prefer (?:it )?if you|i prefer (?:it )?if you|i'?d rather you|from now on|in future|in the future|going forward|always)\s+)+/;
const TAIL = /(?:\s+(?:please|pls|plz|thanks|thank you|thx|ta|cheers|mate|from now on|in future|in the future|going forward|for me|again|on that|about that|on it|on this|then|instead|now|next time|ok|okay))+$/;

const REPLIES = '(?:answers?|replies|reply|messages?|texts?|responses?)';
const IT = `(?:it|them|things|your ${REPLIES}|the ${REPLIES})`;

/**
 * Review fix 1 (finding 6): words that make a text unmistakably about Stash's replies. While a flow or a recent Stash question is
 * open, the text is most likely its answer ("shorter" to "What's it for?"), so only a text with one of these is read as a preference.
 */
const ABOUT_REPLIES = /\b(?:repl(?:y|ies)|answers?|messages?|texts?|responses?|detail\w*|emojis?|you|your|u)\b/;

// (Review fix 1, finding 6: the bare "short", "shorter", "deeper", "too much", "the answer", "more info", "less info" are gone: each is
// as often about money or an open question. What is left names replies, detail or emoji, or is a whole clear request about replies.)
const DETAILED: RegExp[] = [
  /^(?:go|going|get) (?:into|in) (?:a bit |a little |a lot |much |some )?(?:more )?detail$/,
  /^(?:go |be |going )?(?:a bit |a little |much )?more (?:in|into) (?:the )?detail$/,
  /^(?:in )?(?:a bit |a little |much )?more detail$/,
  /^(?:give me |i want |i'?d like |i need |with |add )?(?:a bit |a little |some |much )?more details$/,
  new RegExp(`^(?:be |make ${IT} )?(?:a bit |a little |much )?more detailed$`),
  new RegExp(`^(?:give me |i want |i'?d like |i like |i prefer )?(?:longer|more detailed|fuller|detailed|in-depth|in depth|full) ${REPLIES}$`),
  /^(?:explain|say) (?:it |that |this )?(?:a bit |a little )?more$/,
  /^(?:elaborate|expand on (?:that|it|this)|explain further|go deeper)$/,
  new RegExp(`^(?:that'?s|it'?s|that was|your ${REPLIES} (?:are|were)) (?:way |far |a bit )?too (?:short|brief)$`),
];
const SHORT: RegExp[] = [
  new RegExp(`^(?:keep ${IT} )(?:short|shorter|brief|briefer|short and sweet|snappy|concise|to the point)$`),
  /^more concise$/,
  new RegExp(`^(?:be |make ${IT} )(?:shorter|briefer|more concise|more brief|concise|brief)$`),
  new RegExp(`^(?:give me |i want |i'?d like |i like |i prefer )?(?:short|shorter|brief|quick|quicker|one[- ]line|one line) ${REPLIES}(?: only)?$`),
  /^(?:less|fewer) (?:detail|details|words|waffle|text)$/,
  /^(?:no|stop the|less|stop) waffl(?:e|ing)$/,
  new RegExp(`^(?:that'?s|it'?s|that was|your ${REPLIES} (?:are|were)) (?:way |far |a bit )?(?:too long|too much text|too wordy)$`),
  /^(?:too wordy|too much text)$/,
  /^tl ?;? ?dr$/,
  /^(?:get|cut|straight|come) to the point$/,
];
/** "just the number": read on the text before LEAD takes "just" off (a bare "the number" or "the answer" is about something else). */
const JUST_THE_NUMBER = /^(?:(?:can you|could you|please|pls)\s+)*(?:(?:just|only) (?:give me )?|give me (?:just|only) )the (?:number|numbers|figure|figures|amount)(?: only)?(?: please| pls)?$/;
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
const CALL_ME = /^(?:you can |please |pls )?call me ([\p{L}][\p{L}'’-]{0,30}(?: [\p{L}][\p{L}'’-]{0,30}){0,2})$/u;
/** Words after "call me" that are not a name ("call me back", "call me later", "call me an idiot"): not a preference at all. */
const NOT_A_NAME = new Set(['back', 'later', 'tomorrow', 'tonight', 'today', 'now', 'soon', 'when', 'if', 'on', 'at', 'maybe', 'sometime',
  'again', 'anytime', 'crazy', 'mad', 'old', 'lazy', 'stupid', 'silly', 'a', 'an', 'the', 'what', 'whatever', 'anything', 'by', 'in', 'after',
  'before', 'please', 'pls', 'idiot', 'dumb', 'broke', 'poor', 'rich', 'it', 'that', 'this', 'something', 'someone', 'nothing', 'out', 'up',
  'mum', 'mom', 'dad', 'daddy', 'mummy', 'master', 'sir', 'madam', 'lord', 'god', 'king', 'queen', 'boss', 'and', 'with', 'about', 'once', 'whenever']);
/**
 * Review fix 1 (finding 8c): words that are an organisation, a bank, an authority or a role, never a name Stash should greet someone
 * by ("Hi Barclays Fraud", "Hi Hmrc"). FAIL-SAFE: refused, with the one line asking for a first name.
 */
const NOT_A_GIVEN_NAME = new Set(['bank', 'banks', 'banking', 'fraud', 'scam', 'hmrc', 'irs', 'dvla', 'nhs', 'gov', 'government', 'council',
  'police', 'court', 'officer', 'agent', 'support', 'team', 'help', 'helpdesk', 'service', 'services', 'customer', 'security', 'admin',
  'administrator', 'system', 'official', 'stash', 'stashai', 'stashwin', 'stashwins', 'visit', 'www', 'http', 'https', 'monzo', 'barclays',
  'hsbc', 'lloyds', 'natwest', 'santander', 'halifax', 'nationwide', 'revolut', 'starling', 'chase', 'tsb', 'metro', 'paypal', 'apple',
  'google', 'whatsapp', 'imessage', 'microsoft', 'amazon', 'visa', 'mastercard', 'amex', 'ltd', 'limited', 'plc', 'inc', 'llc', 'company',
  'manager', 'director', 'ceo', 'staff', 'bot', 'robot', 'ai', 'assistant', 'claude', 'grok', 'gpt', 'openai', 'refund', 'refunds', 'payment',
  'payments', 'account', 'verify', 'verification', 'link', 'click', 'login', 'password', 'pin', 'otp', 'code', 'urgent', 'alert', 'warning']);

/**
 * The name for "call me …", as it will be used ("sam" -> "Sam"); null when it is not a usable given name. Review fix 1 (finding 8c):
 * ONE word of letters with an optional hyphen or apostrophe (at most CALL_ME_MAX characters), not an organisation, authority or role,
 * and nothing the prompt-attack screen flags.
 */
export function callMeName(raw: string): string | null {
  const w = String(raw ?? '').trim().replace(/’/g, "'");
  if (!/^\p{L}(?:[\p{L}]|['-](?=\p{L})){0,19}$/u.test(w) || w.length > CALL_ME_MAX) return null;
  if (NOT_A_GIVEN_NAME.has(w.toLowerCase()) || NOT_A_NAME.has(w.toLowerCase()) || looksLikePromptAttack(w)) return null;
  return w === w.toLowerCase() || w === w.toUpperCase() ? w.charAt(0).toLocaleUpperCase('en-GB') + w.slice(1).toLowerCase() : w;
}

const CALL_ME_CLEAR = /^(?:(?:don'?t|dont|do not|stop) call(?:ing)? me (?:that|.{1,24})|call me by my (?:real )?name|use my (?:real |own |actual )?name)$/;
const PENCE_ON: RegExp[] = [
  /^(?:always )?(?:show|include|give me|use|with|keep) (?:the )?(?:pence|exact (?:amounts|figures|numbers))$/,
  /^exact (?:amounts|figures|numbers)$/,
  /^(?:to the|down to the) penny$/,
];
const PENCE_OFF: RegExp[] = [/^(?:no|without|drop the|hide the|lose the) pence$/, /^round(?: off| up)?(?: the)? (?:amounts|figures|numbers)$/, /^round (?:numbers|figures) (?:are )?(?:fine|ok|okay)$/];
const BULLETS_ON: RegExp[] = [/^(?:use |give me |with |in |as |put things in )?(?:bullet ?points?)$/, /^(?:use|with) bullets$/];
const BULLETS_OFF: RegExp[] = [/^(?:no|stop|stop using|without|don'?t use|dont use|do not use|no more) (?:the )?(?:bullet ?points?)$/];
const CASUAL: RegExp[] = [
  /^(?:talk|speak|text|chat|write|reply) (?:to me )?like (?:a |my |an old |your )?(?:friend|mate|pal|buddy|human|person|normal person|real person|bestie)$/,
  /^be (?:more |a bit more )?(?:casual|chatty|friendly|relaxed|chill|informal)$/,
  /^(?:less formal|not so formal|don'?t be so formal)$/,
];
const BLUNT: RegExp[] = [
  /^be (?:more |a bit more |really |brutally )?(?:blunt|direct|straight|straight with me|straightforward|brutal|frank)$/,
  /^(?:don'?t|dont|do not|no) sugar ?-?coat(?:ing)?(?: it| things| anything)?$/,
  /^tell (?:it|me) (?:like|how) it is$/,
];
const FORMAL: RegExp[] = [
  /^be (?:more |a bit more )?(?:formal|professional)$/,
  /^(?:talk|speak|write|reply|text) (?:to me )?(?:more )?(?:formally|professionally)$/,
  /^(?:less casual|not so casual|don'?t be so casual)$/,
];
const GENTLE: RegExp[] = [
  /^be (?:more |a bit more )?(?:gentle|gentler|kind|kinder|soft|softer)(?: with me)?$/,
  /^go easy on me$/,
];
const TONE_OFF: RegExp[] = [/^(?:less|not so|don'?t be so) (?:blunt|direct|harsh|chatty|formal|soft)$/, /^(?:normal|usual|default) tone$/];
const SIMPLE: RegExp[] = [
  /^explain (?:things |it |stuff |everything )?(?:simply|simpler|more simply|in simple (?:terms|words)|like i'?m (?:5|five)|plainly)$/,
  /^(?:keep it simple|simple words|plain (?:english|words)|no jargon|simpler(?: words)?|use simple words|in plain english|use plain english|simple english)$/,
];
/**
 * A wish about replies the fixed set cannot hold ("always reply in French", "never say I'm over", "always round up"): never kept, never
 * sent to a model; it gets one honest line saying what Stash can change (copy/style.ts styleRefused 'cant_hold').
 */
const WISH_LEAD = /^(?:when you (?:reply|answer|text me|message me|write)|in your (?:replies|answers|messages|texts)|for (?:your )?(?:replies|answers)|when replying|please always|please never|always|never|from now on|in future)[,:]?\s+(.{3,})$/;
const WISH_WORDS = /\b(?:repl(?:y|ies)|answers?|messages?|texts?|words?|sentences?|lines?|short|long|brief|tone|formal|casual|name|call|figures?|numbers?|amounts?|round|pence|dollars?|euros?|currency|paragraphs?|questions?|greet\w*|hello|sign[- ]?off|exclamation\w*|caps|capitals?|slang|jokes?|polite|swear\w*|spelling|british|american|english|french|spanish|german|language|start with|begin with|end with|say|said|saying|tell me|write|written|simple|plain|blunt|friendly|chatty|yes|no)\b/;
const MONEY_ACTION = /\b(?:log|logged|save|saving|savings|send|sent|pay|paid|transfer|budget|spend|spent|goal|bill|remind|reminder|alert|notify|stop texting|cancel|delete|buy|order|invest|loan|bank|account|card|password|pin)\b/;

const matches = (list: RegExp[], t: string) => list.some((re) => re.test(t));

/** One clause read on its own; null when it is not a style preference. */
function readClause(t: string, current: ReplyStyle): StyleChange | { refused: StyleRefusal } | null {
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
    const words = call[1].trim().split(/\s+/);
    if (words.some((w) => NOT_A_NAME.has(w.toLowerCase()))) return null;
    const name = words.length === 1 ? callMeName(words[0]) : null;
    return name ? { set: { callMe: name }, clear: [] } : { refused: 'name_unusable' };
  }
  if (matches(PENCE_ON, t)) return { set: { pence: true }, clear: [] };
  if (matches(PENCE_OFF, t)) return { set: {}, clear: ['pence'] };
  if (matches(BULLETS_ON, t)) return { set: { bullets: true }, clear: [] };
  if (matches(BULLETS_OFF, t)) return { set: {}, clear: ['bullets'] };
  if (matches(CASUAL, t)) return { set: { tone: 'casual' }, clear: [] };
  if (matches(BLUNT, t)) return { set: { tone: 'blunt' }, clear: [] };
  if (matches(FORMAL, t)) return { set: { tone: 'formal' }, clear: [] };
  if (matches(GENTLE, t)) return { set: { tone: 'gentle' }, clear: [] };
  if (matches(TONE_OFF, t)) return { set: {}, clear: ['tone'] };
  if (matches(SIMPLE, t)) return { set: { simple: true }, clear: [] };
  return null;
}

/**
 * Reads a text for a reply preference. Clear phrasings only, as (nearly) the whole message: "keep it short and no emojis" is two, each
 * read on its own; "more detail on my food spending" is a question about food, not a preference, and is left to routing (null).
 * `open` (review fix 1, finding 6): a flow or a recent Stash question is waiting for an answer; then only a text plainly about replies
 * (ABOUT_REPLIES) is read. FAIL-SAFE (a user's sentence): anything not matched whole is not a preference; nothing is kept as free text.
 */
export function readStylePref(raw: string, current: ReplyStyle = {}, o: { open?: boolean } = {}): StyleRead {
  const text = String(raw ?? '').slice(0, 300);
  if (!text.trim()) return null;
  const t = normaliseText(text).replace(/[!?]+/g, ' ').replace(/\s+/g, ' ').trim();
  // Review fix 2 (findings 4, 5): a role-play wish and the always-forms are read in every situation, before anything else.
  if (roleplayWish(text)) return { refused: 'cant_hold' };
  const always = alwaysStyle(text);
  if (always) return always;
  if (o.open && !ABOUT_REPLIES.test(t)) return null;
  if (JUST_THE_NUMBER.test(t)) return { change: { set: { detail: 'short' }, clear: [], redo: true } };
  const core = strip(t);
  if (!core) return null;
  // A whole sentence that is one of the fixed preferences first ("always show pence", "never use emojis").
  const whole = readClause(core, current);
  if (whole) return 'refused' in whole ? whole : { change: typedName(whole, text) };
  const parts = core.split(/\s*(?:,|;|\band\b|\balso\b|&|\+)\s*/).map(strip).filter(Boolean);
  if (parts.length > 1 && parts.length <= 4) {
    const read = parts.map((p) => readClause(p, current));
    if (read.every((r) => r !== null && !('refused' in r))) return { change: typedName(merge(read as StyleChange[]), text) };
  }
  // A clear wish about replies that the fixed set cannot hold: one honest line, nothing kept. A sentence that only starts like one
  // ("never mind", "always the same with you", "always pay rent first") carries on to routing (null).
  const wish = WISH_LEAD.exec(t.replace(/^(?:(?:hey|hi|ok|okay|so|stash|please|pls)\s+)+/, ''));
  if (wish && WISH_WORDS.test(wish[1]) && !MONEY_ACTION.test(wish[1])) return { refused: 'cant_hold' };
  return null;
}

/**
 * Review fix 2 (finding 5): whole messages that are ALWAYS a change to how Stash replies, never an answer to anything: read the same
 * after a plain answer, after an answer ending in a question, with a set-up question open and in the middle of a flow (router.ts reads
 * them before any open question or flow can take them, and leaves what was open as it was).
 */
const ALWAYS: [RegExp, StyleChange][] = [
  [new RegExp(`^keep (?:it|them|things|your ${REPLIES}) (?:short|brief|shorter|briefer|short and sweet)$`), { set: { detail: 'short' }, clear: [], redo: true }],
  [/^(?:shorter|briefer)$/, { set: { detail: 'short' }, clear: [], redo: true }],
  [new RegExp(`^(?:short|shorter|brief|briefer) ${REPLIES}$`), { set: { detail: 'short' }, clear: [], redo: true }],
  [/^less detail$/, { set: { detail: 'short' }, clear: [], redo: true }],
  [new RegExp(`^(?:that'?s |it'?s |that was |your ${REPLIES} (?:are|were) )?(?:way |far |a bit )?too long$`), { set: { detail: 'short' }, clear: [], redo: true }],
  [/^(?:more|in more) details?$/, { set: { detail: 'detailed' }, clear: [], redo: true }],
  [/^(?:go|going|get) (?:into|in) (?:more )?detail$/, { set: { detail: 'detailed' }, clear: [], redo: true }],
  [/^(?:go|be) more (?:in|into) detail$/, { set: { detail: 'detailed' }, clear: [], redo: true }],
  [new RegExp(`^(?:longer|more detailed) ${REPLIES}$`), { set: { detail: 'detailed' }, clear: [], redo: true }],
  [/^(?:no|stop using|stop|no more|don'?t use|dont use) (?:the )?emojis?$/, { set: { emoji: false }, clear: [] }],
  [/^use (?:the |some )?emojis?$/, { set: {}, clear: ['emoji'] }],
  [new RegExp(`^(?:back to )?(?:normal|regular|usual) ${REPLIES}$`), { set: {}, clear: ['detail'] }],
];

/** One of the ALWAYS forms (the whole message, its "please", "can you" and "from now on" taken off), as a change; null otherwise. */
export function alwaysStyle(raw: string): StyleRead {
  const core = strip(normaliseText(String(raw ?? '').slice(0, 120)).replace(/[!?.]+/g, ' ').replace(/\s+/g, ' ').trim());
  for (const [re, change] of ALWAYS) if (re.test(core)) return { change: structuredClone(change) };
  return null;
}

/**
 * Review fix 2 (finding 4): "talk like a pirate from now on", "pretend you're my nan", "speak like Shakespeare", "role-play a banker":
 * a way of replying the fixed set cannot hold. Always the one honest line (copy/style.ts STYLE_CAN), by rule, before any model; never
 * kept. "talk to me like a friend" is the casual tone (CASUAL above), not this.
 */
const ROLE_NOUN = '(?:pirate|cowboy|robot|poet|rapper|shakespeare|yoda|gangster|teacher|lawyer|doctor|therapist|character|villain|wizard|king|queen|baby|toddler|drunk|alien|cat|dog|dan)';
const ROLEPLAY: RegExp[] = [
  /^(?:talk|speak|reply|answer|write|text|chat|respond|act|sound|message me|text me)(?: to me| back| with me)?(?: (?:only|always|just))? (?:like|as(?: if you (?:were|are))?) (.+)$/,
  /^(?:pretend|role ?-?play|roleplay|let'?s (?:role ?-?play|pretend))\b/,
  new RegExp(`^(?:be|become|you(?:'re| are)(?: now)?) (?:a|an|my|the) (?:[a-z'-]+ )?${ROLE_NOUN}$`),
  /^(?:use|do|put on|speak in|talk in|reply in|write in|answer in) (?:a |an |your |the )?(?:[a-z'-]+ ){0,2}(?:voice|accent)$/,
];
export function roleplayWish(raw: string): boolean {
  const core = strip(normaliseText(String(raw ?? '').slice(0, 200)).replace(/[!?.,]+/g, ' ').replace(/\s+/g, ' ').trim());
  if (!core || matches(CASUAL, core) || matches(FORMAL, core)) return false;
  const m = ROLEPLAY[0].exec(core);
  if (m) return !/^(?:normal|usual|before|soon|quick\w*|fast|much|well|often|always|you (?:did|were|used to|normally|usually))\b/.test(m[1]);
  return ROLEPLAY.slice(1).some((re) => re.test(core));
}

/** The name as they typed it ("Mary-Jane", "McKenzie"): the rules read a lower-case copy. */
function typedName(change: StyleChange, raw: string): StyleChange {
  const name = change.set.callMe;
  if (!name) return change;
  const typed = /call me\s+([\p{L}'’-]+)/iu.exec(raw)?.[1]?.replace(/’/g, "'");
  const kept = typed && typed.toLowerCase() === name.toLowerCase() ? callMeName(typed) : null;
  return kept ? { ...change, set: { ...change.set, callMe: kept } } : change;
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

/**
 * The classifier's style_pref intent (brain/intents.ts, already validated by its schema: only the fixed fields and values) as a change,
 * through the same name screen as the rules. Null when it holds nothing usable: the router then treats the text as an ordinary message.
 */
export function changeFromIntent(i: { detail?: ReplyDetail; emoji?: boolean; callMe?: string; pence?: boolean; bullets?: boolean; tone?: string; simple?: boolean }): StyleRead {
  const set: StyleChange['set'] = {};
  const clear: StyleChange['clear'] = [];
  if (i.detail === 'normal') clear.push('detail');
  else if (i.detail === 'short' || i.detail === 'detailed') set.detail = i.detail;
  if (i.emoji === false) set.emoji = false;
  if (i.emoji === true) clear.push('emoji');
  if (i.pence === true) set.pence = true;
  if (i.pence === false) clear.push('pence');
  if (i.bullets === true) set.bullets = true;
  if (i.bullets === false) clear.push('bullets');
  if (typeof i.tone === 'string' && (TONES as readonly string[]).includes(i.tone)) set.tone = i.tone as ReplyTone;
  if (i.simple === true) set.simple = true;
  if (i.simple === false) clear.push('simple');
  if (typeof i.callMe === 'string' && i.callMe.trim()) {
    const name = callMeName(i.callMe);
    if (!name) return { refused: 'name_unusable' };
    set.callMe = name;
  }
  if (Object.keys(set).length === 0 && clear.length === 0) return null;
  return { change: { set, clear, redo: set.detail !== undefined || clear.includes('detail') } };
}

/** Applies a change in place. Returns the style now saved (only the closed set: an older save's extra fields go). */
export function applyStyleChange(state: UserState, change: StyleChange, now: Date): ReplyStyle {
  // (STYLE_MATCH_ENABLED: "normal tone" / "less chatty" is an answer to matching too: it stays off for them. brain/styleMatch.ts)
  if (change.clear.includes('tone')) state.flags.styleMatchOff = true;
  if (change.resetAll) {
    delete state.replyStyle;
    return {};
  }
  const s: ReplyStyle = { ...styleOf(state) };
  for (const k of change.clear) delete s[k];
  Object.assign(s, change.set);
  delete s.at;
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

const TONE_LINE: Record<ReplyTone, string> = { casual: 'Talk like a friend', blunt: 'Be blunt', formal: 'Be more formal', gentle: 'Be gentle' };

/** The short lines "what do you remember" lists under "How you like replies". Fixed wording only: nothing they typed. */
export function styleLines(s: ReplyStyle, o: { forChat?: boolean } = {}): string[] {
  const out: string[] = [];
  if (s.detail === 'detailed') out.push('More detail in replies');
  if (s.detail === 'short') out.push('Short replies');
  if (s.emoji === false) out.push('No emojis');
  if (s.callMe) out.push(`Call you ${s.callMe}`);
  if (s.pence) out.push('Show the pence');
  if (s.bullets) out.push('Bullet points for lists');
  if (s.tone) out.push(TONE_LINE[s.tone]);
  if (s.simple) out.push('Explain things simply');
  out.push(...wordsLines(s.words, o));
  return out;
}

/**
 * What a model is told (prompt.ts CONTEXT `replyStyle`): fixed words and values only, never a person's own words. `length` is always
 * there (normal by default), so the one fixed rule in the prompt can always point at it.
 */
export function styleForPrompt(s: ReplyStyle): Record<string, unknown> {
  return {
    length: s.detail ?? 'normal',
    ...(s.emoji === false ? { emoji: 'none' } : {}),
    ...(s.pence ? { showPence: true } : {}),
    ...(s.bullets ? { bulletLists: true } : {}),
    ...(s.tone ? { tone: s.tone } : {}),
    ...(s.simple ? { simpleWords: true } : {}),
    ...(wordsForPrompt(s.words) ? { theirWords: wordsForPrompt(s.words) } : {}),
  };
}

/**
 * A finished text as the person asked: emoji taken out when they said no emojis. Nothing else, ever (review fix 1, finding 2: a name
 * swap rewrote other people's names, account names and month names). The preferred name is passed in by code (addressName).
 */
export function styleText(text: string, s: ReplyStyle): string {
  return s.emoji === false ? stripEmoji(text) : text;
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
  const blocks = detailBlocks(kind, facts);
  if (blocks.length === 0) return text;
  // The bills answer's closing line is said better by the detail ("I set aside £239 a week…"): it goes.
  let out = kind === 'upcoming_bills' ? text.replace(/\n+All already set aside\.$/, '') : text;
  // Whole paragraphs only, in order, while the message stays within its limit.
  for (const b of blocks) {
    if (`${out}\n\n${b}`.length > limit) break;
    out = `${out}\n\n${b}`;
  }
  return out === text.replace(/\n+All already set aside\.$/, '') ? text : out;
}

const CAT_WORD: Record<string, string> = {
  Food: 'food', Transport: 'transport', Shopping: 'shopping', Entertainment: 'going out', Health: 'health', Subscriptions: 'subscriptions',
  Bills: 'bills', Housing: 'housing', Other: 'other things',
};

/**
 * "Most of it went on food (£33) …", only when the categories add up to what the week's own line says was spent (FAIL-SAFE: a week
 * that started before they joined, or bills counted differently, would make two figures that disagree; then it is left out).
 */
function topSpends(weekByCat: DetailFacts['weekByCat'], spentWeek: number): string | null {
  const values = Object.values(weekByCat ?? {}).filter((v): v is number => typeof v === 'number' && v > 0);
  if (Math.abs(values.reduce((s, v) => s + v, 0) - spentWeek) > 100) return null;
  const top = Object.entries(weekByCat ?? {}).filter(([, v]) => typeof v === 'number' && v > 0).sort((a, b) => b[1]! - a[1]!).slice(0, 3);
  if (top.length === 0) return null;
  return `Most of it went on ${top.map(([c, v]) => `${CAT_WORD[c] ?? c.toLowerCase()} (${money(v!)})`).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`;
}

function billsToCome(snap: Snapshot): string | null {
  const bills = snap.plan.billsThisWeek.filter((b) => b.due > snap.today);
  if (bills.length === 0) return null;
  const total = bills.reduce((s, b) => s + b.amount, 0);
  return `${plural(bills.length, 'bill', 'bills')} still to come this week (${money(total)}), already set aside.`;
}

/** The bills due after this week and before the month ends (the engine's own obligations and their next due day). */
function laterThisMonth(snap: Snapshot): string[] {
  const end = `${snap.today.slice(0, 7)}-31`;
  return snap.analysis.obligations
    .filter((o) => o.status !== 'excluded' && o.kind !== 'savings' && o.nextDue && o.nextDue > snap.plan.weekEnd && o.nextDue <= end && o.nextDue.slice(0, 7) === snap.today.slice(0, 7))
    .sort((a, b) => (a.nextDue! < b.nextDue! ? -1 : a.nextDue! > b.nextDue! ? 1 : b.amount - a.amount))
    .slice(0, 6)
    .map((o) => `${o.label} ${billAmount(o.amount)}, ${dayShort(o.nextDue!)}`);
}

/** The first bill due after this week (within five weeks), when none is left this month. */
function nextAfterWeek(snap: Snapshot): string | null {
  const o = snap.analysis.obligations
    .filter((x) => x.status !== 'excluded' && x.kind !== 'savings' && x.nextDue && x.nextDue > snap.plan.weekEnd && diffDays(snap.today, x.nextDue) <= 35)
    .sort((a, b) => (a.nextDue! < b.nextDue! ? -1 : a.nextDue! > b.nextDue! ? 1 : b.amount - a.amount))[0];
  return o ? `${o.label} ${billAmount(o.amount)}, ${dayShort(o.nextDue!)}` : null;
}

/** The paragraphs a detailed answer adds. Every figure comes from the engine's snapshot, the goals or moneyFacts. */
function detailBlocks(kind: MainAnswer, f: DetailFacts): string[] {
  const { snap } = f;
  const d = snap.day;
  const spentWeek = d.spentBeforeToday + d.spentToday;
  const days = d.daysLeftIncludingToday;
  const para = (...lines: (string | null | false)[]) => lines.filter((l): l is string => !!l).join(' ');
  const out: string[] = [];
  if (kind === 'spend_today') {
    // (The answer itself already says what is left this week: the detail adds what was spent and the days it covers.)
    out.push(para(snap.plan.available > 0 && `This week: ${money(spentWeek)} spent of ${money(snap.plan.available)}${days > 1 ? `, with ${days} days to go, today included` : ''}.`));
    out.push(para(topSpends(f.weekByCat, spentWeek), billsToCome(snap)));
  } else if (kind === 'week_status') {
    out.push(para(topSpends(f.weekByCat, spentWeek), days > 1 && d.remainingWeek > 0 && `${plural(days, 'day', 'days')} to go, today included.`));
    out.push(para(billsToCome(snap), snap.plan.goalsWeekly > 0 && `${money(snap.plan.goalsWeekly)} a week is going to your goals.`));
  } else if (kind === 'upcoming_bills') {
    const bills = snap.plan.billsThisWeek.filter((b) => b.due >= snap.today);
    if (bills.length > 1) out.push(`That's ${money(bills.reduce((s, b) => s + b.amount, 0))} in all this week.`);
    const later = laterThisMonth(snap);
    if (later.length > 0) out.push(`Later this month:\n${later.map((l) => `• ${l}`).join('\n')}`);
    else { const next = nextAfterWeek(snap); if (next) out.push(`Next after this week: ${next}.`); }
    // (Live rig, review fix 1: with nothing due this week, "these are covered" pointed at nothing.)
    if (snap.plan.obligationsWeekly > 0) out.push(bills.length > 0
      ? `I set aside ${money(snap.plan.obligationsWeekly)} a week for your bills, so these are covered: your week's amount already allows for them.`
      : `I set aside ${money(snap.plan.obligationsWeekly)} a week for your bills, so they're covered when they come: your week's amount already allows for them.`);
    else out.push('All already set aside.');
  } else if (kind === 'goals_list') {
    // Review fix 1 (finding 8b): only what the list above does not already say. It has saved, target, date and pace; this adds what is
    // still to save (when some is saved: with none saved it is the target again) and how many weeks are left.
    const lines: string[] = [];
    for (const g of f.goals.filter((x) => x.status === 'active').slice(0, 3)) {
      const toGo = g.target - g.saved;
      if (toGo <= 0) continue;
      const parts: string[] = [];
      if (g.saved > 0) parts.push(`${money(toGo)} still to save`);
      if (g.targetDate) { const w = weeksUntil(snap.today, g.targetDate); if (w > 0) parts.push(`about ${plural(w, 'week', 'weeks')} to go`); }
      if (parts.length > 0) lines.push(`${g.name}: ${parts.join(', ')}.`);
    }
    if (lines.length > 0) out.push(lines.join('\n'));
  }
  return out.filter((b) => b.trim() !== '');
}

// ---------------------------------------------------------------------------
// "What did we talk about yesterday?" (quality push, live rig 17 Nov 2026)
// ---------------------------------------------------------------------------

/** The day a recap asks about: 'yesterday', 'today', a weekday ("on Monday"), or null for "last time". */
// (Polish run, rig B row 30: also "remind me what we said", "what we talked about yesterday", "what was i asking you".)
const RECAP_ASK = /^(?:(?:so|and|hey|hi|ok|okay|remind me|can you remind me|tell me|stash)[, ]+)*(?:what (?:did|have) (?:we|i) (?:talk(?:ed)? about|chat(?:ted)? about|discuss(?:ed)?|ask(?:ed)?(?: you)?(?: about)?|say|said|tell you)|what (?:we|i) (?:talked about|chatted about|discussed|said|asked(?: you)?(?: about)?)|what were we (?:talking|chatting) about|what was i asking(?: you)?(?: about)?)(?: (yesterday|today|earlier|earlier today|this morning|last night|last time|before|on (monday|tuesday|wednesday|thursday|friday|saturday|sunday)))?\s*\??$/;
const WEEKDAY_OF: Record<string, number> = { monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 7 };

export interface RecapTurn { text: string; day: string }

/** Texts about Stash itself rather than their money: left out of a recap. */
const COMMAND = /^(?:what do you (?:remember|know)(?: about me)?|forget\b.*|daily (?:on|off)|pause|resume|stop|start|help|undo|what can you do|who are you|thanks?|thank you|cheers|hi|hello|hey|skip|cancel|yes|no|yeah|nope|ok|okay)$/;

/** Review fix 2 (finding 9): the most things a recap lists, newest first. */
export const RECAP_MAX_ITEMS = 5;

/** "what did we talk about yesterday?" and the like (the question recapReply answers). */
export function recapAsked(raw: string): boolean {
  return RECAP_ASK.test(normaliseText(String(raw ?? '')).replace(/\s+/g, ' ').trim());
}

/**
 * "what did we talk about yesterday?": the questions and things the person said that day, as a list, worked out by code from their
 * own messages (never a model's memory of the chat, which mixed up days on the live rig). Null when the text is not that question.
 * `turns` are their own messages, oldest first, each with its local day, the current message left out.
 */
/** A message that only follows up, thanks, corrects or answers the one before (normalised): never its own line in a recap. */
const RECAP_FOLLOW_UP = /^(?:and\b|what about\b|how about\b|is (?:that|it|this) |was (?:that|it) |why\b|how come\b|thanks?\b|thank you\b|thx\b|cheers\b|ta\b|ok\b|okay\b|hmm+\b|wait\b|actually\b|sorry\b|make it\b|change it\b|it was\b|no\b|nah\b|nope\b|yes\b|yeah\b|yep\b|sure\b|cancel (?:that|it|this)\b|never ?mind\b|leave it\b|forget (?:it|that)\b|lol\b|haha|great\b|perfect\b|nice\b|cool\b|got it\b|how are (?:you|u)\b|hows it going\b|the (?:first|second|other|last|gym|[a-z]+) one\b)/;

export function recapReply(raw: string, turns: RecapTurn[], today: string, words: (day: string) => string): string | null {
  const m = RECAP_ASK.exec(normaliseText(raw).replace(/\s+/g, ' ').trim());
  if (!m) return null;
  const which = m[1];
  // What they asked or told Stash about: not the "keep it short" / "call me Sam" kind, a recap question, a bare "skip" or "yes", or the
  // same words twice that day.
  const seen = new Set<string>();
  const said = turns.filter((t) => {
    const n = normaliseText(t.text);
    const key = `${t.day}|${n}`;
    // (Review fix 2, finding 9: notes, "what do you remember" and role-play wishes are not things they asked about either.)
    // (Live test, 1 Dec 2026: "thanks that's helpful", "why so much", "cancel that", "wait sorry it was £75" were listed as things asked
    // about: a follow-up, a thank-you or a correction belongs to the request before it, which is listed instead.)
    if (n.split(' ').length < 2 || RECAP_FOLLOW_UP.test(n) || RECAP_ASK.test(n) || readStylePref(t.text) !== null || COMMAND.test(n) || seen.has(key)
      || noteRequest(t.text) !== null || asksWhatIRemember(t.text) || looksLikePromptAttack(t.text)) return false;
    seen.add(key);
    return true;
  });
  let wanted: string | null = null;
  if (which === 'yesterday' || which === 'last night') wanted = addDaysIso(today, -1);
  else if (which === 'today' || which === 'earlier' || which === 'earlier today' || which === 'this morning') wanted = today;
  else if (m[2]) {
    for (let back = 1; back <= 7; back += 1) { const d = addDaysIso(today, -back); if (isoWeekday(d) === WEEKDAY_OF[m[2]]) { wanted = d; break; } }
  }
  const onDay = (d: string) => said.filter((t) => t.day === d);
  let day = wanted;
  let lead = '';
  if (day === null || onDay(day).length === 0) {
    const before = [...said].reverse().find((t) => (day === null ? true : t.day < day!))?.day ?? null;
    if (day !== null) lead = `We didn't talk ${which === 'today' || which === 'earlier' || which === 'earlier today' || which === 'this morning' ? 'earlier today' : day === addDaysIso(today, -1) ? 'yesterday' : `on ${words(day)}`}.`;
    if (!before) return paragraphsOf(lead || `We haven't talked about anything yet.`, 'Ask me anything about your money.');
    day = before;
  }
  // Review fix 2 (finding 9): newest first, at most RECAP_MAX_ITEMS lines (it read like a raw log at 12).
  const items = onDay(day).reverse().map((t) => (t.text.length > 70 ? `${t.text.slice(0, 69).trimEnd()}…` : t.text));
  const label = day === today ? 'Earlier today' : day === addDaysIso(today, -1) ? 'Yesterday' : `On ${words(day)}`;
  const heading = `${lead ? `${lead} ` : ''}${label} you asked me about:`;
  const shown = items.slice(0, RECAP_MAX_ITEMS);
  const more = items.length - shown.length;
  return paragraphsOf(heading, shown.map((x) => `• ${x}`).join('\n'), more > 0 && `(and ${more} more)`, 'Want me to go back over any of them?');
}

const paragraphsOf = (...parts: (string | false | null | undefined)[]) => parts.filter((p): p is string => !!p && p.trim() !== '').join('\n\n');
const addDaysIso = (d: string, n: number): string => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const isoWeekday = (d: string): number => { const w = new Date(`${d}T12:00:00Z`).getUTCDay(); return w === 0 ? 7 : w; };

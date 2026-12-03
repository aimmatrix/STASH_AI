// Review fix 2 (18 Nov 2026, finding 3): a code answer is sent before any model reads the text, so it answers only when the WHOLE text
// is its question. "where did my money go when i went to spain" is not "where did my money go"; "did i save the holiday photos" is not
// a goal question; "how much have i spent today on my essay" is not today's total. Each answer has whole-text shapes with slots for
// what it uses (a period, kinds of spending, a goal); a text matches only when one shape covers it from end to end, after dropping
// greetings, please/pls, "then / again / so / ok / btw" and the end punctuation. Any other word left over: the answer steps aside.
// Reads only.
import type { Goal, UserState } from '../types';
import { normaliseText } from './rules';
import { CATEGORY_WORDS } from './planTurn';
import { DAY_RE, fixTypos, openGoals, SPAN_RE } from './askRead';

const GREETING = /^(?:(?:hey|hi|hiya|hello|yo|oi|morning|evening|afternoon)(?: there| stash)?\s+)+/;
// ("so far", "before then", "is that ok" keep their word: only the filler use is dropped.)
const DROP = /\b(?:please|pls|plz|again|btw|lol|lmao|tbh|haha+|innit|bro|bruv|fr|ngl|fam)\b|\bso\b(?! far)|(?<!\b(?:before|till|until|til|since|by|after|from) )\bthen\b|^(?:ok|okay) /g;
/** Review fix 3 (finding 4): a leading yes / no / ok ("yes how much did i spend in october") is a reply word, not part of the question. */
export const LEAD_REPLY = /^(?:(?:yes|yeah|yea|yep|yup|ya|no|nah|nope|ok|okay|sure|right|cool|alright)(?: then)?,?\s+)+/;

/**
 * Review fix 4 (M2): the rest after a leading yes / no is plainly a question: it opens with a question word. ("no money left this week
 * lol" is a statement: its "no" is part of what they say, never dropped to make "money left this week".)
 */
const QUESTION_START = /^(?:(?:and|so|but) )?(?:how|how's|what|what's|where|where's|when|when's|which|who|who's|whose|why|is|isn't|are|aren't|am|can|could|do|does|did|have|has|had|will|would|should|was|were|show|tell|give|list)\b/;

/**
 * The text as the shapes read it: lower case, no punctuation, greetings and the few filler words dropped, one space. A leading yes / no /
 * ok is dropped only when what follows is plainly a question: the text ends in "?" or the rest opens with a question word (review fix 4,
 * M2). (With a question of Stash's open, the router reads the yes / no and the rest apart before any code answer: leadThenRest.)
 */
export function wholeAsk(raw: string): string {
  const t = fixTypos(normaliseText(String(raw ?? ''))).replace(/[?!.,;:]+/g, ' ').replace(/\bwhats\b/g, "what's").replace(/\bhows\b/g, "how's")
    .replace(/\bwheres\b/g, "where's").replace(/\bwhens\b/g, "when's").replace(/\bive\b/g, "i've").replace(/\bim\b/g, "i'm")
    // ("1-3 november", "1 nov - 3 nov": a hyphen between two days reads as "to", as askRead.ts spanOf reads it.)
    .replace(/(\d(?:st|nd|rd|th)?|[a-z]) ?[-–—] ?(?=(?:the )?\d{1,2}(?:st|nd|rd|th)?\b(?: of)? ?(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\b)/g, '$1 to ')
    .replace(/\s+/g, ' ').trim().replace(GREETING, '');
  return dropLead(t, raw).replace(GREETING, '').replace(DROP, ' ').replace(/\s+/g, ' ').trim();
}

/** `t` without its leading yes / no / ok when what follows is plainly a question (review fix 4, M2); else `t` as it is. */
export function dropLead(t: string, raw: string): string {
  const rest = t.replace(LEAD_REPLY, '');
  if (rest === t) return t;
  // (A bare period after it, "no, this month", is a correction of the last answer: its "no" is a reply word too.)
  const bare = new RegExp(`^(?:and |what about |how about |i meant |i mean |for |in |on )?(?:${PERIOD})$`).test(rest);
  return /\?\s*$/.test(String(raw ?? '').trim()) || QUESTION_START.test(rest.replace(GREETING, '')) || bare ? rest : t;
}

const MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december)';
const MON_SHORT = '(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)';
/** One period, as askRead.ts periodOf reads it (the shapes and periodOf agree on every period a shape lets through). */
const AGO = '(?:\\d{1,2}|a couple of|a few|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) (?:weeks?|days?|months?) ago|a fortnight ago';
// (Review fix 3, finding 4: this / last year, a weekend, "N weeks ago", "the week before", a month with its year.)
// (Live retest, 3 Dec 2026: two dates or since one, askRead.ts SPAN_RE, first: the longest reading of the words wins.)
export const PERIOD = `(?:${SPAN_RE}|(?:so far )?(?:today|tonight|yesterday|yday|this week|last week|this month|last month)(?: so far)?|(?:in |over |during |for )?the (?:past|last) (?:week|month)|(?:in |over |for |during )?(?:the )?(?:last|past) (?:\\d{1,2}|seven|thirty) days|(?:in |over |for |during )?(?:the )?(?:last|past) fortnight|(?:in |for |during )?${MONTH}(?: 20\\d{2})?|(?:in )?the same days last month|(?:in |over |during |for )?(?:this|last|the) year(?: so far)?|so far this year|(?:in |over |during |for |on |at )?(?:the )?(?:last |previous |this )?weekend|(?:in |over |during |for )?(?:the )?(?:week|month|day) before(?: that| last| yesterday)?|(?:in |over |during |for |on )?(?:${AGO})`
  // (Review fix 4, L2-L4: this fortnight, a tax year, since / on / the week before a named day, a quarter, a year by number, before that.)
  + `|(?:in |over |during |for )?(?:this|the) fortnight|(?:in |over |during |for )?(?:this|the|the current|current|last|the last|previous|the previous) tax year(?: so far)?`
  // (Open items, 19 Nov: a named day as last / this year's or with its year, and a date by day and month, as askRead.ts periodOf reads them.)
  + `|(?:on |over |at |for |during |in )?(?:last |this )(?:${DAY_RE})(?: 20\\d{2})?|(?:on |over |at |for |during |in )?(?:${DAY_RE}) 20\\d{2}`
  + `|(?:on |for )?(?:the )?\\d{1,2}(?:st|nd|rd|th)?(?: of)? ${MON_SHORT}(?:,? 20\\d{2})?|(?:on |for )?${MON_SHORT} (?:the )?\\d{1,2}(?:st|nd|rd|th)?(?:,? 20\\d{2})?`
  + `|since (?:${DAY_RE})|(?:on |over |at |for |during |in )?(?:${DAY_RE})|(?:in |over |during |for )?the week (?:before|leading up to|running up to) (?:${DAY_RE})`
  + `|(?:in |for |during |over )?(?:q[1-4]|quarter [1-4]|the (?:first|second|third|fourth) quarter)(?: (?:of )?20\\d{2})?|(?:in |for |during |over )?20\\d{2}`
  + `|before that|the one before(?: that)?|the (?:one|time) before)`;

// (Review fix 3, finding 3: a shop or brand, "uber", is never a kind of spending: shopReply answers it from its own payments.)
const KIND_WORDS = [...CATEGORY_WORDS.map(([w]) => w).filter((w) => !['other', 'fun', 'meals', 'subs', 'everything else', 'other stuff', 'other spending'].includes(w)),
  'bills', 'rent', 'housing', 'coffee', 'coffees', 'takeout'].sort((a, b) => b.length - a.length);
const KIND = `(?:(?:my|the) )?(?:${KIND_WORDS.join('|')})`;
/** One to three kinds of spending ("food", "food and transport", "eating out, coffee or drinks"). */
export const KINDS = `${KIND}(?:(?:,? and|,? or|,| &) ${KIND}){0,2}`;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A goal as a question names it: by name (or a word of its name no other goal has), or "it", "that goal", "the other one". */
export function goalSlot(state: UserState): string | null {
  const goals: Goal[] = openGoals(state);
  if (goals.length === 0) return null;
  const names = new Set<string>();
  for (const g of goals) {
    const n = normaliseText(g.name);
    names.add(esc(n));
    for (const w of n.split(' ')) if (w.length > 3 && !goals.some((o) => o !== g && normaliseText(o.name).split(' ').includes(w))) names.add(esc(w));
  }
  const byName = [...names].sort((a, b) => b.length - a.length).map((n) => `${n}s?`).join('|');
  return `(?:(?:my|the|our) )?(?:${byName}|it|that|that goal|this goal|that one|the other one|the other goal|the goal)(?: goal| fund| pot| savings| one| target)?`;
}

/** Builds the shapes: {P} one period, {K} the kinds, {G} a goal. A shape with {G} is dropped when they have no goal. */
export function shapes(list: string[], o: { goal?: string | null } = {}): RegExp[] {
  return list.filter((s) => !s.includes('{G}') || !!o.goal)
    .map((s) => new RegExp(`^${s.replace(/\{P\}/g, PERIOD).replace(/\{K\}/g, KINDS).replace(/\{G\}/g, o.goal ?? '(?!)')}$`));
}

/** The whole text is one of these shapes, with one period at most. */
export function wholeMatch(raw: string, list: RegExp[]): boolean {
  const t = wholeAsk(raw);
  if (!t || !list.some((re) => re.test(t))) return false;
  return (` ${t} `.match(new RegExp(` ${PERIOD} `, 'g')) ?? []).length <= 1;
}

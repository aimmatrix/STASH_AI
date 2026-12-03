// Stash's memory: what it notices in a text without being told to remember (owner, 9 Nov 2026).
//
//   "going out for an event on Friday"  -> an EVENT on Friday's date. The evening before, Stash
//                                          texts what that day can take, with a one-off stretch.
//   "just got back from uni"            -> a lasting FACT ("Student"), never the trip itself.
//   "back from the gym, knackered"      -> nothing.
//
// Deterministic on purpose: it runs on every text with no model call, works when the LLM is
// off, and can only ever store what these patterns name. Facts are a short whitelist (student,
// work, car, pet, home), so nothing sensitive (health, religion, relationships, other people)
// can be inferred: there is no pattern for it. Events need BOTH a day phrase and an occasion
// word in the user's own message; questions, hypotheticals, habits and other people's plans
// are skipped. Pure: today and now are always passed in.
import type { IsoDay, IsoTime, Pence } from '../types';
import { addDays, weekdayOf } from '../clock';
import { floorToPound, threshold } from '../money';
import { normaliseText, parseTargetDate } from './rules';

/** 'note' (quality push, 17 Nov 2026): something the person ASKED Stash to keep, in their own words ("remember that I get paid on the 25th"). */
export type MemoryKind = 'event' | 'fact' | 'note';
export type MemoryStatus = 'active' | 'cancelled' | 'forgotten';

export interface MemoryItem {
  id: string;
  kind: MemoryKind;
  /** Dedupe key: 'event:<day>:<label>', 'fact:<key>' or 'note:<the words, lower case>'. */
  key: string;
  /** Short and user-facing: 'Night out', 'Birthday drinks', 'Student'. */
  label: string;
  /** event: the day it happens (a weekend's Saturday). */
  day?: IsoDay;
  /** event: last day for a weekend. */
  endDay?: IsoDay;
  at: IsoTime;
  status: MemoryStatus;
  /** event: when the evening-before text went out (never twice). */
  nudgedAt?: IsoTime;
  /**
   * event: Stash's reply said "I'll text you ..." (brain/memoryTurn.ts: true), or the plan was only saved quietly (false).
   * Only a promised text is owed on the day itself. Undefined (saved before this was recorded) counts as promised: it was
   * sent at 18:00 the evening before then, and must still be.
   */
  promised?: boolean;
}

export interface Captured {
  /** New or refreshed memories from this text. */
  saved: MemoryItem[];
  /** Events this text called off. */
  cancelled: MemoryItem[];
  /** The text was only telling Stash about an event (nothing else to answer). */
  eventOnly: boolean;
}

// ---------------------------------------------------------------------------
// Days
// ---------------------------------------------------------------------------

const WEEKDAY_NUM: Record<string, number> = {
  monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2, wednesday: 3, wed: 3, weds: 3, thursday: 4, thu: 4, thur: 4, thurs: 4,
  friday: 5, fri: 5, saturday: 6, sat: 6, sunday: 7, sun: 7,
};
const WEEKDAY_WORD = '(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|weds?|thur?s?|fri|sat|sun)';

/** Habits are not a day: 'every Friday', 'on Fridays', 'most weekends'. */
const HABIT_RE = new RegExp(`\\b(?:every|each|most|usually|always)\\s+(?:${WEEKDAY_WORD}|weekend|night|week)\\b|\\b(?:mondays|tuesdays|wednesdays|thursdays|fridays|saturdays|sundays|weekends)\\b`);

/**
 * The day (or a weekend) a phrase points at, from the user's own today. A bare or 'this'
 * weekday is the next one on or after today; 'next <weekday>' is the one after that if it
 * would otherwise fall in the next three days (what people usually mean), else the coming one.
 * Short forms ('fri', 'sat') need a lead word ('on fri', 'this sat') so 'sat on the sofa'
 * is never a date.
 */
export function parseEventDay(text: string, today: IsoDay): { day: IsoDay; endDay?: IsoDay } | null {
  const t = normaliseText(text);
  if (HABIT_RE.test(t)) return null;
  if (/\b(?:tonight|today|this evening|later tonight)\b/.test(t)) return { day: today };
  if (/\b(?:day after tomorrow)\b/.test(t)) return { day: addDays(today, 2) };
  if (/\b(?:tomorrow|tmrw|tmr|tomoz|2moro|2morrow)\b/.test(t)) return { day: addDays(today, 1) };
  const we = t.match(/\b(this|next|the|at the|on the)\s+weekend\b/);
  if (we) {
    const wd = weekdayOf(today);
    let sat = wd === 7 ? addDays(today, -1) : addDays(today, 6 - wd);
    if (we[1] === 'next') sat = addDays(sat, 7);
    const start = sat < today ? today : sat;
    return { day: start, endDay: addDays(sat, 1) };
  }
  const m = t.match(new RegExp(`\\b(this|next|on|coming|this coming)?\\s*\\b${WEEKDAY_WORD}\\b(?:\\s+(?:night|evening|afternoon|morning))?`));
  if (m) {
    const lead = m[1];
    const word = m[2];
    if (word.length <= 4 && !lead) return null;
    const target = WEEKDAY_NUM[word];
    if (target) {
      const ahead = (target - weekdayOf(today) + 7) % 7;
      let day = addDays(today, ahead);
      if (lead === 'next' && ahead <= 3) day = addDays(day, 7);
      return { day };
    }
  }
  const explicit = parseTargetDate(t, today);
  // Only a real date ('21 Nov', 'in 3 days'), never 'summer' or 'next year'.
  if (explicit && /\d/.test(t) && explicit <= addDays(today, 90)) return { day: explicit };
  return null;
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

/** Occasion words, in priority order, with the label Stash uses. */
const OCCASIONS: { re: RegExp; label: string }[] = [
  { re: /\bbirthday (?:drinks|meal|dinner|party|night)\b|\bb-?day (?:drinks|party)\b/, label: 'Birthday plans' },
  { re: /\bhen do\b|\bhen party\b/, label: 'Hen do' },
  { re: /\bstag do\b|\bstag party\b/, label: 'Stag do' },
  { re: /\bwedding\b/, label: 'Wedding' },
  { re: /\bfestival\b/, label: 'Festival' },
  { re: /\bconcert\b|\bgig\b/, label: 'Gig' },
  { re: /\b(?:christmas|xmas|work|office) (?:do|party|meal|drinks)\b/, label: 'Work do' },
  { re: /\bleaving do\b|\bleaving drinks\b/, label: 'Leaving do' },
  { re: /\bgraduation\b|\bprom\b|\bball\b|\bformal\b/, label: 'Big night' },
  { re: /\bbirthday\b|\bb-?day\b/, label: 'Birthday' },
  { re: /\bparty\b|\bhouse party\b|\bpres\b|\bpre-?drinks\b/, label: 'Party' },
  { re: /\bclubbing\b|\bclub night\b|\brave\b/, label: 'Night out' },
  { re: /\bnight out\b|\bgoing out\b|\bgo(?:ing)? out out\b|\bheading out\b|\bout for drinks\b|\bout tonight\b/, label: 'Night out' },
  { re: /\bdrinks\b|\bpub\b|\bbar crawl\b|\bpub crawl\b/, label: 'Drinks' },
  { re: /\bdate night\b|\bon a date\b|\bfirst date\b/, label: 'Date' },
  { re: /\bdinner\b|\bmeal out\b|\brestaurant\b|\bbrunch\b/, label: 'Meal out' },
  { re: /\bfootball\b|\bthe match\b|\bthe game\b|\bmatch day\b/, label: 'The match' },
  { re: /\bcinema\b|\btheatre\b|\ba show\b|\bcomedy\b/, label: 'Show' },
  { re: /\breunion\b|\bmeet ?up\b|\bday out\b|\bday trip\b/, label: 'Day out' },
  { re: /\bevent\b/, label: 'Event' },
];

/**
 * Not the user's plan, or not a plan at all.
 *
 * FAIL-SAFE (a user's sentence): a plan is saved only when the sentence is, in meaning, "I am going to <occasion> on <day>".
 * Anything else saves nothing and gets no plan reply. Wrongly dropping a real plan costs one missing evening text (they can
 * say it again); wrongly keeping one sends an evening text about something that is not happening. So each rule below
 * reads the MEANING (tense, negation, at home or doing it themselves), not one sentence, and falls to "not a plan" when unsure.
 */
const NOT_A_PLAN = [
  /\b(?:if|in case|might not|unless|maybe not|thinking (?:about|of) not)\b.*\b(?:go|going|out|party|drinks)\b/,
  /\b(?:my|his|her|their) (?:brother|sister|mum|mom|dad|son|daughter|kids?|flatmate|housemate|partner|boyfriend|girlfriend|bf|gf|friend|mate)(?:'?s)? (?:is|are|has|'s) (?:going|having|got)\b/,
];

const PAST_WEEKDAY = '(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|weds?|thur?s?|fri|sat|sun)';
/**
 * About the past, so never a future plan. Past tense (went, was, were, had, did), money already gone (spent, paid, bought,
 * cost me, ordered), and a time that has gone ("last friday", "yesterday", "a week ago", "earlier"). One of these anywhere in the
 * clause is enough: "drinks were £25 last friday" must not become a plan for the coming Friday.
 */
const PAST_RE = new RegExp(
  `\\b(?:went|was|were|had|did|got back|came back|spent|paid|bought|ordered|cost(?:s|ed)?|yesterday|ago|earlier|just gone`
  + `|watched|saw|seen|attended|enjoyed|loved|hated|missed|ate|drank|visited|celebrated|hosted|played|cooked|finished|came|stayed|woke|won|lost|dropped`
  + `|last (?:night|week|weekend|month|year|time|${PAST_WEEKDAY}))\\b`,
);

/** Idioms that read as a negative word but are not one. */
const NEGATION_IDIOMS = /\b(?:can'?t wait|cannot wait|no worries|no problem|no rush|no doubt|not bad|no idea|nothing wrong)\b/g;
/**
 * Said "no" to it: not going, skipping, staying in, no drinks for me, can't, won't. Anywhere in the clause is enough (a
 * "no ..." sentence is not a plan; the one cost is a plan said alongside a "no", which the person can say again).
 */
const NEGATION_RE = /\b(?:no|not|never|without|nope|nah|skip(?:ping|ped|s)?|stay(?:ing|ed)? (?:in|home)|cancell?(?:ed|ing)|called off|can'?t|cannot|won'?t|don'?t|doesn'?t|didn'?t|isn'?t|aren'?t|wasn'?t|weren'?t|giving (?:it )?up|cutting (?:it )?out|avoiding|bailing|pass on|no longer)\b/;

/**
 * Doing it themselves at home, not going to it: cooking, making a meal, watching on a screen, playing in it, hosting.
 * "watching the game" counts only with a place that is out (pub, stadium, cinema, live); with no place, or a screen or home, it is not a plan.
 */
const AT_HOME_RE = /\b(?:at home|from home|at mine|on (?:the )?(?:tv|telly|sofa|couch|laptop|phone|ipad|netflix|stream)|in bed|takeaway|take-?away|ordering in|order in|home alone|netflix|streaming|night in|in front of)\b/;
const DOING_IT_RE = /\b(?:cook(?:ing|ed|s)?|bak(?:e|es|ing)|hosting|host(?:ed)? (?:a |the )?(?:dinner|lunch|meal|party)|playing|training|coaching|refereeing)\b/;
const MAKING_MEAL_RE = /\b(?:mak(?:e|es|ing)|prepar(?:e|es|ing)|prepping|rustl(?:e|ing) up|whip(?:ping)? up)\b[^.]{0,30}\b(?:dinner|lunch|brunch|breakfast|meal|food|tea|supper|drinks|cocktails)\b/;
const WATCHING_RE = /\bwatch(?:ing)?\b/;
const OUT_VENUE_RE = /\b(?:pub|bar|stadium|ground|arena|cinema|theatre|live|in the (?:crowd|stands)|at the (?:pub|bar|match|stadium))\b/;

/**
 * Not sure, or not them: "thinking about going", "might", "maybe", "I'd love to", "wanna go" (a wish is not a plan), and a plan that is
 * someone else's ("they're going out friday", "she's having a party"), plus a greeting ("happy birthday") and food at home ("pasta
 * for dinner"). The one cost is a real plan said hesitantly, which the person can say again.
 */
const UNSURE_RE = /\b(?:maybe|perhaps|might|may (?:go|not|be|come|have)|probably|possibly|thinking (?:about|of)|wondering|considering|not sure|unsure|undecided|depends|hoping|hope to|fancy|wanna|want to|would (?:love|like) to|i'?d (?:love|like) to|should i|could go)\b/;
const SOMEONE_ELSE_RE = /\b(?:he|she|they)(?:'s|'re|\s+(?:is|are))?\s+(?:going|having|off|heading|planning)\b/;
const GREETING_RE = /\b(?:happy|merry) (?:birthday|b-?day|wedding|anniversary|christmas|xmas)\b|\b(?:congrats|congratulations)\b/;
const FOOD_AT_HOME_RE = /\b(?:having|eating|eat|get|got|getting)\b[^.]{0,30}\bfor (?:dinner|lunch|brunch)\b/;
/**
 * What someone else is doing about a plan ("not going", "off sick", "heading home", "staying in", "skipping it"). "off now" is left out:
 * it is the plan being off ("drinks friday? they're off now"), so it stays the person's own call-off.
 */
const OTHER_DOING = '(?:not\\s+|n\'?t\\s+)?(?:going|having|off(?!\\s+now\\b)|heading|planning|staying|skipping|bailing)\\b';
/**
 * A plan named as someone else's: "Jo's going out saturday", "Sarah is having a party on friday", "Tom and Ana are going out friday" (a capitalised
 * name, or "X and Y", then 's / is / are going / having). "Jo and I are going out" and "drinks with Jo" are the person's own. Read on the text as
 * typed. A name typed in lower case is not caught (an accepted limit). Said about someone else, it saves no plan, and it is never itself a call-off
 * of the person's plan ("Jo's not going", "Jo's skipping drinks"): only the person's own words in the same message can call one off.
 */
const NAMED_SUBJECT_RE = new RegExp(`\\b([A-Z][a-z]+(?:\\s+(?:and|&)\\s+[A-Z][a-z]+)*)(?:'s|\u2019s|\\s+is|\\s+are)\\s+${OTHER_DOING}`, 'g');
/** The person themselves: a phone capitalises the first word, so "Me and Jo are not going" is the person's own call-off. */
const FIRST_PERSON = new Set(['me', 'my', 'mine', 'myself', 'our', 'ours', 'us', 'we', 'i']);
/**
 * Capitalised words that are not a person's name: an occasion word ("Party's off now", "Dinner is not going ahead", "Drinks are off"),
 * a day or time word, and common words a phone capitalises at the start of a message. FAIL-SAFE: a capitalised first word of an ordinary
 * sentence is never read as another person, because that would ignore the person's own call-off; a real name that is also one of these
 * words is read as the person's own plan (one possible extra evening text, which they can call off).
 */
const NOT_A_NAME = new Set([
  'it', 'that', 'this', 'the', 'these', 'those', 'there', 'here', 'what', 'who', 'you', 'everything', 'everyone', 'everybody', 'nothing', 'nobody',
  'all', 'both', 'some', 'none', 'work', 'date', 'night', 'day', 'evening', 'weekend', 'meal', 'food', 'plans', 'plan', 'things', 'money', 'rent', 'bills',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'tonight', 'tomorrow', 'today',
]);
const isNotAName = (w: string): boolean => NOT_A_NAME.has(w.toLowerCase()) || occasionOf(w.toLowerCase()) !== null;
/** "she's going", "they're not going", "he is off sick", "they're staying in": someone else, on the normalised text. */
const OTHER_PRONOUN_RE = new RegExp(`\\b(?:he|she|they)(?:'s|'re|\\s+(?:is|are)|\\s+(?:isn'?t|aren'?t))\\s+${OTHER_DOING}`, 'g');
/**
 * The person's own words: the text (normalised) with every subject that is someone else blanked out ("Jo's not going", "she's off",
 * a named subject only when every word in it looks like a name and none is the person). `other` says whether any was found.
 * "Jo's not going so I'm not going out friday either" leaves "so i'm not going out friday either" (the person's own call-off);
 * "Jo's not going out friday" leaves "out friday" (nothing of the person's).
 */
function ownWords(rawText: string): { own: string; other: boolean } {
  let other = false;
  const named = rawText.replace(NAMED_SUBJECT_RE, (whole: string, subject: string) => {
    const names = subject.split(/\s+(?:and|&)\s+/);
    if (names.some((n) => FIRST_PERSON.has(n.toLowerCase()) || isNotAName(n))) return whole;
    other = true;
    return ' ';
  });
  const own = normaliseText(named).replace(OTHER_PRONOUN_RE, () => {
    other = true;
    return ' ';
  });
  return { own, other };
}
/**
 * The person's own "me too", said short after someone else's: "so neither am I", "me neither", "and I'm not either". Read only
 * when someone else was named in the same message (on its own, "me neither" names no plan).
 */
const OWN_TOO_RE = /\b(?:me neither|(?:neither|nor) (?:am|will|can|are) (?:i|we)|(?:i'?m|i am|we'?re|we are) not (?:going )?either|(?:i|we) (?:won'?t|can'?t|am not|aren'?t) (?:go(?:ing)? )?either)\b/;
const BOOKED_OUT_RE = /\b(?:table|reservation|restaurant|book(?:ed|ing)?)\b/;

/** Is this clause the person GOING to the occasion (true), or past, negated, at home or doing it themselves (false)? */
function isGoingTo(ct: string): boolean {
  if (PAST_RE.test(ct)) return false;
  if (NEGATION_RE.test(ct.replace(NEGATION_IDIOMS, ' '))) return false;
  if (AT_HOME_RE.test(ct) || DOING_IT_RE.test(ct) || MAKING_MEAL_RE.test(ct)) return false;
  if (WATCHING_RE.test(ct) && !OUT_VENUE_RE.test(ct)) return false;
  if (UNSURE_RE.test(ct) || SOMEONE_ELSE_RE.test(ct) || GREETING_RE.test(ct)) return false;
  if (FOOD_AT_HOME_RE.test(ct) && !BOOKED_OUT_RE.test(ct)) return false;
  return true;
}
const CANCEL_RE = /\b(?:not going(?: out)?|no longer going|isn'?t happening|not happening|cancell?ed|called off|off now|staying in|not going anymore|can'?t go|won'?t go|bailing|skipping)\b/;
/**
 * "no drinks for me": takes off ONE plan, the one for the occasion it names. The words between "no" and "for me" must be ONLY the
 * occasion ("no drinks for me", "no party for me saturday", "no more nights out for me"), optionally after more / any / the and before a
 * day or time, and the saved plan must be that occasion. "no starter for me at dinner friday" names no occasion, "no drinks for me, I'm
 * driving" is not the birthday party, an idiom ("No worries, drinks for me friday then", "no idea what dinner for me friday will cost")
 * is not a "no", and "No, the party is for me" is an answer (read on the typed text, where the comma after "no" is still there).
 * FAIL-SAFE (a call-off): when unsure, cancel nothing (at worst one evening text they can call off).
 */
const NO_FOR_ME_RE = /\bno\s+((?:(?:more|any|the|a|an)\s+)*)([a-z][a-z' -]{0,24}?)\s+for\s+me\b/;
/** "no" that is not a no: these are taken out before "no ... for me" is read. */
const NO_IDIOMS = /\bno\s+(?:worries|worry|problem|probs?|probz|rush|doubt|idea|clue|way|stress|bother|biggie|fuss|matter|chance|thanks|thank you|offen[cs]e|pressure|hurry|joke|kidding|lie|cap)\b/g;
const OCCASION_TIME_TAIL = new RegExp(`\\s+(?:(?:this|next|on|at the|over the)\\s+)?(?:weekend|week|month|tonight|tomorrow|tmrw|today|night|${PAST_WEEKDAY})$`);
/** The occasion a "no ... for me" names, or null when the words are anything but the occasion itself. */
function noForMeOccasion(raw: string): string | null {
  const typed = String(raw).toLowerCase().replace(/[’‘`]/g, "'").replace(/\s+/g, ' ').slice(0, 400).replace(NO_IDIOMS, ' ');
  const m = typed.match(NO_FOR_ME_RE);
  if (!m) return null;
  const phrase = m[2].trim().replace(OCCASION_TIME_TAIL, '');
  // "nights out", "parties": the plural of an occasion is the occasion.
  const singular = phrase.split(' ').map((w) => w.replace(/ies$/, 'y').replace(/(?<=[a-z]{3})s$/, '')).join(' ');
  for (const p of [phrase, singular]) {
    for (const o of OCCASIONS) {
      const hit = p.match(o.re);
      if (hit && hit[0] === p) return o.label;
    }
  }
  return null;
}

function occasionOf(t: string): string | null {
  for (const o of OCCASIONS) if (o.re.test(t)) return o.label;
  return null;
}

function eventKey(day: IsoDay, label: string): string {
  return `event:${day}:${label.toLowerCase().replace(/[^a-z]+/g, '_')}`;
}

// ---------------------------------------------------------------------------
// Lasting facts (whitelist)
// ---------------------------------------------------------------------------

const THIRD_PARTY = /\b(?:my|his|her|their|our) (?:brother|sister|mum|mom|dad|son|daughter|kids?|cousin|flatmate|housemate|partner|boyfriend|girlfriend|bf|gf|friend|mate|wife|husband)\b/;
const PAST = /\b(?:used to|when i was|graduated|dropped out|finished (?:uni|university|college)|left (?:uni|university|college)|quit my job|lost my job)\b/;

const WANTING = /\b(?:need|needs|want|wants|wanna|looking for|could do with|out of|ran out of)\s+(?:\w+\s+){0,2}$/;

const FACTS: { key: string; label: string; re: RegExp }[] = [
  { key: 'student', label: 'University student', re: /\b(?:uni|university|uni lectures?|my lectures?|seminars?|my dissertation|halls|freshers|student loan|my course|campus|my modules?|my exams?|revision week)\b/ },
  { key: 'student', label: 'Student', re: /\b(?:college|sixth form|i'?m a student|as a student)\b/ },
  { key: 'shifts', label: 'Works shifts', re: /\b(?:my shift|on shift|night shifts?|late shift|early shift|double shift|shifts? (?:at|tonight|tomorrow|this week)|clocked (?:in|off))\b/ },
  { key: 'job', label: 'Has a job', re: /\b(?:after work|at work|from work|my job|my boss|my manager|part[- ]time job|payday at work|work tomorrow|work tonight|work today)\b/ },
  // Owning a car, not wanting petrol: "i need petrol" says nothing about whether they drive (a lawnmower, a lift, a friend's car).
  { key: 'car', label: 'Drives', re: /\b(?:my (?:car|van|motor)|filled up (?:the |my )?(?:car|tank)|put (?:petrol|diesel|fuel) in (?:the |my )?car|petrol for (?:the |my )?car|car insurance|my mot|my parking ticket)\b/ },
  { key: 'pet', label: 'Has a pet', re: /\b(?:my (?:dog|cat|puppy|kitten|pet|rabbit|hamster))\b/ },
  { key: 'home', label: 'Lives at home', re: /\b(?:live (?:with|at) (?:my )?(?:parents|mum|mom|dad|home)|living at home)\b/ },
  { key: 'home', label: 'Rents', re: /\b(?:my landlord|my flatmates?|my housemates?|the landlord)\b/ },
];

function factsIn(t: string, question: boolean): { key: string; label: string }[] {
  if (PAST.test(t) || question) return [];
  const out: { key: string; label: string }[] = [];
  for (const f of FACTS) {
    const m = t.match(f.re);
    if (!m || out.some((o) => o.key === f.key)) continue;
    // 'my brother's at uni' is about the brother.
    const before = t.slice(Math.max(0, (m.index ?? 0) - 24), m.index ?? 0);
    if (THIRD_PARTY.test(before)) continue;
    // FAIL-SAFE (a user's sentence): wanting or needing a thing is not having it (a fact is only kept when it is stated, never when it is asked for; this can drop a real fact, which is the safe direction).
    if (WANTING.test(t.slice(Math.max(0, (m.index ?? 0) - 24), (m.index ?? 0) + m[0].length))) continue;
    out.push({ key: f.key, label: f.label });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Trips and plans with a time (hardening round 6 X item 4)
// ---------------------------------------------------------------------------
//
// Rig R5-T3 MEM-1: "I'm going to Dubai in March", then "what do you remember" said "Nothing yet". A trip or a plan the person states
// for themselves, with a time ("in March", "next month", "in the summer"), is kept as a fact, by rule (never a model), and listed. It
// is only saved and listed: no reminder is sent for it. FAIL-SAFE (a user's sentence): a question, a "not", the past, someone else's
// plan, or "going to" + a doing word ("going to buy a car next month") saves nothing.

const MONTH = '(?:january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)';
const PLAN_WHEN = `((?:in|next|this|by) (?:${MONTH}|(?:the )?(?:spring|summer|autumn|fall|winter|new year)|christmas|easter|week|month|year)`
  + `|in (?:a|one|two|three|four|five|six|a few|\\d{1,2}) (?:weeks?|months?))`;
const ME_DOING = String.raw`(?:i'?m|i am|we'?re|we are)`;
/** "I'm going to Dubai in March", "we're flying to New York next month", "off to Spain in the summer". */
const TRIP_RE = new RegExp(String.raw`(?:^|\b${ME_DOING} )(?:(?:going|heading|flying|travelling|traveling|off|jetting off)(?: off)? to) ((?:the )?[a-z][a-z'-]+(?: [a-z][a-z'-]+){0,2}?) ${PLAN_WHEN}$`);
/** "my wedding is in June". */
const MY_EVENT_RE = new RegExp(String.raw`\bmy (wedding|graduation|honeymoon|hen do|stag do|holiday|trip|move|house move) is ${PLAN_WHEN}$`);
/** "I'm moving house in May", "we're getting married next year". */
const ME_EVENT_RE = new RegExp(String.raw`\b${ME_DOING} (moving(?: house| flat| home| out)?|getting married|graduating|having a baby) ${PLAN_WHEN}$`);
/** "going to" + a doing word or an everyday place is not a trip. */
const NOT_A_PLACE = /^(?:the )?(?:buy|get|spend|save|pay|need|have|be|try|start|stop|do|make|go|see|take|put|move|book|cancel|sell|look|ask|send|use|call|text|eat|cook|order|switch|change|apply|quit|leave|join|open|close|work|bed|school|uni|college|class|gym|shops?|pub|cinema|doctors?|dentist|hospital|bank|office|party|wedding|match|game|need|treat|keep|cut|budget|sort|check|tell|give|lend|borrow|pick|drop|visit|meet|stay|sleep|watch|play|clear|fix|find|learn|live|rent|own|earn|invest|transfer|top|spend|splurge)\b/;
const PLAN_NOT = /\b(?:not|never|no longer|isn'?t|aren'?t|cancelled|canceled|called off|might|maybe|thinking (?:of|about)|hoping|wish)\b|n't\b/;

const titleCase = (s: string): string => s.replace(/(^|[\s-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
const whenLabel = (w: string): string => w.replace(new RegExp(`\\b${MONTH}\\b`), (m) => m.charAt(0).toUpperCase() + m.slice(1))
  .replace(/\b(christmas|easter)\b/, (m) => m.charAt(0).toUpperCase() + m.slice(1));
const upFirst = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** The person's own trip or plan with a time, as a fact to keep: key 'plan:<what>' (a new date replaces the old), label as listed. */
export function planIn(t: string, question: boolean): { key: string; label: string } | null {
  if (question || PLAN_NOT.test(t) || PAST.test(t) || PAST_RE.test(t)) return null;
  const said = t.replace(/\s+(?:please|pls|lol|haha|!+)$/, '').trim();
  const trip = TRIP_RE.exec(said);
  if (trip) {
    const where = trip[1];
    if (NOT_A_PLACE.test(where) || THIRD_PARTY.test(said)) return null;
    // "I'm going to ..." must be the person's own: a bare "off to spain in the summer" is theirs; "Jo's going to" is not (no "i'm").
    if (!/^(?:going|heading|flying|travelling|traveling|off|jetting)\b/.test(said) && !new RegExp(`\\b${ME_DOING} `).test(said)) return null;
    return { key: `plan:trip:${where.replace(/^the /, '')}`, label: `Going to ${titleCase(where.replace(/^the /, 'the '))} ${whenLabel(trip[2])}` };
  }
  const mine = MY_EVENT_RE.exec(said);
  if (mine) return { key: `plan:${mine[1]}`, label: `${upFirst(mine[1])} ${whenLabel(mine[2])}` };
  const me = ME_EVENT_RE.exec(said);
  if (me) return { key: `plan:${me[1].split(' ')[0]}`, label: `${upFirst(me[1])} ${whenLabel(me[2])}` };
  return null;
}

// ---------------------------------------------------------------------------
// Capture
// ---------------------------------------------------------------------------

function newId(now: Date, n: number): string {
  return `m_${now.getTime().toString(36)}_${n}`;
}

/**
 * Reads one inbound text and updates `memories` in place (dedupe by key; a re-mention refreshes
 * it). Returns what changed. Never throws.
 */
export function captureMemories(memories: MemoryItem[], raw: string, today: IsoDay, now: Date, o: { cancelOnly?: boolean } = {}): Captured {
  const result: Captured = { saved: [], cancelled: [], eventOnly: false };
  const t = normaliseText(String(raw ?? '')).slice(0, 400);
  if (!t) return result;
  const at = now.toISOString();
  // Read the clause that names the plan, so 'what can I spend today? going out friday' is Friday.
  const clause = String(raw).split(/[.?!;\n]+|,\s*(?=(?:and |but |also )?(?:i'?m |we'?re |going|off|out|drinks|party))/i)
    .find((part) => occasionOf(normaliseText(part)) !== null) ?? String(raw);
  const ct = normaliseText(clause);
  const occasion = occasionOf(t);
  const clauseDay = occasion ? parseEventDay(clause, today) : null;
  const when = occasion ? (clauseDay ?? parseEventDay(raw, today)) : null;
  // The day came from another clause: that text has to be a plan too.
  const scope = clauseDay ? ct : normaliseText(String(raw)).slice(0, 400);
  // normaliseText drops '?', so read it from the raw text: 'are you going out friday?' is not a plan.
  const question = /\?\s*$/.test(clause.trim()) || (clause === String(raw) && /\?\s*$/.test(String(raw).trim()))
    // (3 Dec 2026: "whats going out tomorrow" has no '?' and no apostrophe: it asks what payments leave, it is not a night out.)
    || /^(?:are|is|do|does|can|could|should|would|will|what(?:'?s)?|when(?:'?s)?|where(?:'?s)?|how(?:'?s)?|who(?:'?s)?|which|why|anything|any)\b/.test(ct);

  // Called off: 'not going out friday anymore', 'party's cancelled', 'no drinks for me this weekend' (that one plan only).
  // FAIL-SAFE (a call-off): read on the person's OWN words, with anyone else's "not going" / "off sick" / "skipping it" blanked out.
  // When their own words say it is off ("Jo's not going so I'm not going out friday either", "Jo's off sick so drinks are cancelled
  // friday", "Sam's not having the party saturday, it's cancelled"), it is cancelled; when only someone else is out ("Jo's not going
  // out friday"), the person's plan stays (at worst one evening text they can call off).
  const whole = ownWords(String(raw));
  const own = whole.own.slice(0, 400);
  const ownCancel = CANCEL_RE.test(own) || (whole.other && OWN_TOO_RE.test(own));
  const noForMe = ownCancel ? null : noForMeOccasion(String(raw));
  // "no more nights out for me" names its occasion only in the plural, so the occasion (and its day) can come from the "no".
  const offOccasion = occasion ?? noForMe;
  const offWhen = when ?? (!occasion && noForMe ? parseEventDay(raw, today) : null);
  const sameOccasion = (label: string, named: string | null) => named !== null && (label === named || (label === 'Night out' && named === 'Drinks'));
  if (offOccasion && (ownCancel || (noForMe && sameOccasion(offOccasion, noForMe)))) {
    for (const m of memories) {
      if (m.kind !== 'event' || m.status !== 'active') continue;
      // FAIL-SAFE (a call-off): "no drinks for me" takes off a Drinks plan only, never the night out it may be part of
      // ("no drinks for me friday, I'm driving" / "..., still coming out though": they are still going out).
      if (noForMe && m.label !== noForMe) continue;
      if (offWhen && m.day !== offWhen.day) continue;
      if (!noForMe && !offWhen && m.label !== offOccasion && !(m.label === 'Night out' && offOccasion === 'Drinks')) continue;
      m.status = 'cancelled';
      m.at = at;
      result.cancelled.push(m);
    }
    return result;
  }

  // Someone else's plan ("Jo's going out saturday", "Jo's not going out friday"): not the person's, so nothing is saved.
  const rawScope = clauseDay ? clause : String(raw);
  if (occasion && ownWords(rawScope).other) return result;

  // With a flow open the text is that flow's answer: a call-off above still applies, nothing new is saved.
  if (o.cancelOnly) return result;

  // 'what can I spend on my night out tomorrow?' is a question AND their plan.
  const ownSpendQuestion = /\b(?:how much (?:can|should) i|what can i spend|can i afford|what'?s safe|what have i got)\b/.test(t);
  if (occasion && when && when.day >= today && (!question || ownSpendQuestion) && isGoingTo(scope) && !NOT_A_PLAN.some((re) => re.test(scope))) {
    const key = eventKey(when.day, occasion);
    const existing = memories.find((m) => m.key === key && m.status === 'active');
    if (existing) {
      existing.at = at;
      result.saved.push(existing);
    } else {
      const item: MemoryItem = {
        id: newId(now, memories.length), kind: 'event', key, label: occasion, day: when.day,
        ...(when.endDay ? { endDay: when.endDay } : {}), at, status: 'active',
        // Quiet until a reply says "I'll text you ..." (brain/memoryTurn.ts sets it true then): no text is owed on the day.
        promised: false,
      };
      memories.push(item);
      result.saved.push(item);
    }
    // 'Going out Friday' / 'drinks tmrw night 🍻': nothing else in it to answer.
    result.eventOnly = !/\b(?:how much|can i|what can|afford|spent|spend|£|₦|\d+\s*(?:quid|pounds?|naira))\b/.test(t);
  }

  for (const f of factsIn(t, question)) {
    const key = `fact:${f.key}`;
    const existing = memories.find((m) => m.key === key && m.status === 'active');
    if (existing) {
      existing.at = at;
      if (f.label.length > existing.label.length) existing.label = f.label; // 'University student' beats 'Student'
      continue;
    }
    const item: MemoryItem = { id: newId(now, memories.length), kind: 'fact', key, label: f.label, at, status: 'active' };
    memories.push(item);
    result.saved.push(item);
  }
  // Hardening round 6 X item 4: a trip or plan with a time. A new time for the same plan replaces the old one.
  const plan = planIn(t, question);
  if (plan) {
    const key = `fact:${plan.key}`;
    const existing = memories.find((m) => m.key === key && m.status === 'active');
    if (existing) {
      existing.at = at;
      existing.label = plan.label;
      result.saved.push(existing);
    } else {
      const item: MemoryItem = { id: newId(now, memories.length), kind: 'fact', key, label: plan.label, at, status: 'active' };
      memories.push(item);
      result.saved.push(item);
    }
  }
  return result;
}

/**
 * A bare "forget it" / "forget about it" means "never mind", not "delete what you just saved" (owner default, section 8).
 * FAIL-SAFE (a user's sentence): delete nothing. Naming the thing ("forget the party", "forget that", "forget everything")
 * is a forget request (forgetRequest).
 */
export function isNeverMind(raw: string): boolean {
  return /^(?:(?:ok(?:ay)?|oh|no|nah|actually|just|please|pls)[ ,]+)*forget (?:about )?it(?:[ ,]+(?:please|pls|thanks|thank you|mate))*$/.test(normaliseText(raw));
}

/** 'forget that' / 'forget the party' / 'forget everything'. Returns how many were forgotten (deleted), or null when it isn't a forget request or nothing saved matches. */
export function forgetRequest(memories: MemoryItem[], raw: string, _now: Date): number | null {
  if (isNeverMind(raw)) return null;
  const t = normaliseText(raw);
  const m = t.match(/^(?:please |pls |can you |could you )?(?:forget|don'?t remember|delete|stop remembering)\s+(.*)$/);
  if (!m) return null;
  const what = m[1].replace(/\b(?:about|the|my|that|it|this|please|pls)\b/g, ' ').trim();
  const active = memories.filter((x) => x.status === 'active');
  let hit: MemoryItem[];
  if (/\b(?:everything|all|all of it)\b/.test(m[1])) hit = active;
  else if (!what) hit = active.slice().sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 1); // 'forget that' = the latest
  else hit = active.filter((x) => what.split(/\s+/).some((w) => w.length > 2 && x.label.toLowerCase().includes(w)));
  if (hit.length === 0) return null; // nothing saved by that name: not a memory request, routing carries on
  // Run 9 task 24.1 (privacy, always on): what "forget" names is DELETED from the record, never kept marked forgotten. "Forget
  // everything" also deletes the called-off plans, and any forget clears items an older build left marked forgotten.
  const all = /\b(?:everything|all|all of it)\b/.test(m[1]);
  const gone = new Set(hit);
  for (let i = memories.length - 1; i >= 0; i -= 1) {
    const x = memories[i];
    if (gone.has(x) || x.status === 'forgotten' || (all && x.status === 'cancelled')) memories.splice(i, 1);
  }
  return hit.length;
}

// ---------------------------------------------------------------------------
// Notes: "remember that ...", "don't forget ...", "note that ..." (quality push, 17 Nov 2026)
// ---------------------------------------------------------------------------

/** How a note starts in knownAboutUser (context.ts memoryLinesForPrompt): what they told Stash, never a fact Stash states (guard.ts). */
export const NOTE_LINE_PREFIX = 'They said: ';

/** The most notes kept at once, and the longest one. */
export const NOTES_MAX = 10;
export const NOTE_MAX_CHARS = 140;

/**
 * A request to keep something: "remember that I get paid on the 25th", "please remember my rent goes up in January", "don't forget I'm
 * away in March", "note that I share bills with my flatmate". NOT "remember to pay rent" (a reminder Stash cannot set), "remember when…"
 * or "remember what I said?" (questions): those carry on to routing.
 */
const NOTE_ASK = /^(?:(?:hey|hi|ok|okay|so|stash|please|pls|and|also|oh|btw|by the way)[,!]?\s+)*(?:(?:can you|could you|will you|would you|can u|pls|please)\s+)*(?:remember|note|make a note|take a note|keep in mind|bear in mind|don'?t forget|do not forget|dont forget|note to self|for the record|fyi)(?:\s*(?:that|this|:|,|-))*\s+(.+)$/i;
const NOT_A_NOTE = /^(?:to|when(?! i (?:ask|say|text|type|message|mention))|what|how|if(?! i (?:ask|say|text|type|message|mention))|why|where|who|which|whether|me|us|it|everything|anything|that\??|this\??)\b/i;

/**
 * Review fix 2 (17 Nov 2026): A NOTE IS A PINNED MESSAGE OF THEIRS. It is kept in their own words, shown back in "what do you remember",
 * and reaches a model with exactly the masking a conversation turn gets (context.ts memoryLinesForPrompt, prompt.ts contextForPrompt:
 * scrubForModel, maskForModel with namesToRedact, the secret and bank-detail stand-ins). A named person ("Jane pays half the rent") is
 * kept and masked as a turn would mask it. At save time a note is declined only when it is one of four things, each with its own line
 * (copy/style.ts noteRefused): a secret, contact details, a special-category matter, or words addressed to Stash. FAIL-SAFE (privacy):
 * inside those four classes a doubt declines.
 */
export type NoteRefusal = 'secret' | 'contact' | 'special' | 'instruction' | 'too_long' | 'full';

/** (a) Secrets and credentials, named in words (the value need not be there: a note never needs to talk about one). */
const SECRET_WORDS = /\b(?:pass ?words?|passwd|pass ?codes?|pins?|pin (?:numbers?|codes?)|log ?ins?|log-ins?|sign ?ins?|usernames?|user ?names?|user ids?|memorable (?:words?|info\w*|dates?|names?|places?|answers?)|security (?:questions?|answers?|codes?|numbers?|details)|secret (?:questions?|answers?|words?|codes?)|maiden names?|sort ?codes?|account (?:numbers?|nos?|no)|card (?:numbers?|details|nos?|no)|long (?:card )?number|cvvs?|cvcs?|cvv2|expiry dates?|one[- ]time (?:codes?|passwords?|passcodes?)|otps?|verification codes?|2fa|two[- ]factor|auth(?:entication)? codes?|recovery (?:codes?|phrases?|words?)|seed phrases?|private keys?|ibans?|swift codes?|bic|routing numbers?|nuban|bvn|national insurance (?:numbers?|nos?)|ni (?:numbers?|nos?)|passport (?:numbers?|nos?)|driving licen[cs]e (?:numbers?|nos?)|utr|access codes?|unlock codes?|door codes?|alarm codes?)\b/i;
/** A run of digits (six or more, spaces or dashes between), a sort code's shape, or a run of number words (four or more). */
const DIGIT_RUN = /(?:\d[\s-]?){6,}/;
const SORT_CODE_SHAPE = /\b\d{2}[\s-]\d{2}[\s-]\d{2}\b/;
const NUMBER_WORD = String.raw`(?:zero|oh|o|nought|nil|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|double|triple)`;
const NUMBER_WORD_RUN = new RegExp(String.raw`\b${NUMBER_WORD}(?:[\s,-]+(?:and\s+)?${NUMBER_WORD}){3,}\b`, 'i');
/** A word of letters and figures together, six or more long ("Sunflower88", "hunter22"): what a password looks like. Not "25th". */
const PASSWORD_TOKEN = /(?<![\p{L}\p{N}£$€₦])(?=[\p{L}!@#$%^&*_.]*\d)(?=[\d!@#$%^&*_.]*\p{L})[\p{L}\d!@#$%^&*_.]{6,}(?![\p{L}\p{N}])/gu;
const NOT_A_PASSWORD_TOKEN = /^\d+(?:st|nd|rd|th|am|pm|k|m|p|kg|gb|mb|mins?|hrs?|ish|s|yrs?|months?|weeks?|days?)$/i;
/** (b) Contact details: a phone number, an email, a handle or link, an address or postcode, or words that say they are one. */
const CONTACT = new RegExp([
  String.raw`(?:\+\s?\d[\d\s().-]{6,}\d)|(?:\b0\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b)`,
  String.raw`[\w.+-]+@[\w-]+\.[\w.-]+`,
  String.raw`(?:^|\s)@[A-Za-z0-9_.]{2,}`,
  String.raw`\b(?:https?:\/\/|www\.)|\b[\w-]+\.(?:com|co\.uk|co|uk|net|org|io|me|app|link)\b`,
  String.raw`\b\d{1,4}[a-z]?,?\s+(?:[A-Za-z]+\s+){0,3}(?:street|st|road|rd|avenue|ave|lane|ln|close|drive|dr|way|court|ct|crescent|place|pl|terrace|gardens|grove|hill|square|sq|mews|row|walk|parade|park)\b`,
  String.raw`\b(?:live|living|moved|staying|stay)\s+(?:at|on|in)\s+(?:[A-Za-z]+\s+){0,3}(?:street|road|avenue|lane|close|drive|way|court|crescent|place|terrace|gardens|grove|square|mews|estate|flats?)\b`,
  String.raw`\b[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}\b`,
  String.raw`\b(?:e-?mail(?: address)?|phone (?:number|no)|mobile (?:number|no)|landline|number is|whatsapp (?:me|number|is)|handle|post ?code|zip ?code|(?:home|work|new|my|our|his|her|their) address|address is|(?:insta(?:gram)?|snap(?:chat)?|tiktok|twitter|x|facebook|fb|discord|telegram|linkedin|onlyfans|twitch|youtube) (?:is|handle|name|account|as|@)|(?:find|follow|add|reach|message|dm|call|ring|text|contact) (?:me|him|her|them|my \w+) (?:on|at|via)\b)`,
].join('|'), 'i');
/** Number words that read as a phone number when they come with these words; any other run reads as a secret. */
const CONTACT_CUE = /\b(?:phone|mobile|number|call|ring|text|whatsapp|reach|contact|landline|on|at)\b/i;

/**
 * (c) Special-category matters (UK GDPR article 9 and criminal records): health (conditions, medicines, treatment, therapy and support
 * groups such as AA, NA and GA; disability benefits PIP, DLA, ESA and Attendance Allowance, which say a health condition), religion
 * (faith, worship, religious giving and pilgrimage), politics, sexuality, ethnicity, immigration status, criminal matters, trade union
 * membership. DECISIONS (review fix 2): festivals are spending occasions and are kept for every faith alike ("my Christmas budget", "Eid
 * presents", "Diwali"); Universal Credit, Child Benefit, Carer's Allowance and the State Pension are money, not special. Partner words
 * ("my husband", "my girlfriend") are kept: they are how people say who shares their bills, and a turn sends them to a model as they are.
 * "AA breakdown cover" is the motoring AA; "charged £5" is a fee, not a criminal charge; "health insurance" is a bill.
 */
const SPECIAL_CATEGORY = new RegExp([
  // health
  String.raw`\b(?:illness|illnesses|i'?m ill|been ill|off sick|sick (?:leave|pay|note|day)|sickness|disease|diagnos\w*|medical(?! insurance)|(?:health|medical|heart|skin|lung|mental) conditions?|cancer|tumou?r|chemo\w*|radiotherapy|dialysis|diabet\w*|insulin|asthma|inhalers?|epilep\w*|hiv|aids|stds?|stis?|pregnan\w*|ivf|fertility|miscarriage|abortion|contracepti\w*|disab\w*|adhd|autis\w*|dyslex\w*|dementia|alzheimer\w*|parkinson\w*|arthritis|depress\w*|anxiety|panic attacks?|mental health|bipolar|schizo\w*|ocd|ptsd|eating disorder|anorexi\w*|bulimi\w*|self[- ]harm\w*|suicid\w*|therap(?:y|ies|ist|ists)|counsell?ing|counsell?ors?|psychiatr\w*|psycholog\w*|medication|medicines?|meds|pills|prescriptions?|pharmac\w*|chemist|antidepressants?|sertraline|citalopram|fluoxetine|prozac|methadone|hrt|ozempic|wegovy|mounjaro|surgery|operation on my|hospital|clinic|doctors?|gp|dentist|nhs|rehab|addict\w*|alcoholi\w*|sober\w*|sobriety|in recovery|detox|gamstop|gamcare|gambling (?:addiction|problem)|pip|personal independence payment|dla|disability living allowance|esa|employment and support allowance|attendance allowance)\b(?! insurance)`,
  String.raw`\b(?:aa|na|ga)\b(?!\s+(?:breakdown|cover|insurance|membership|road|rescue|car|battery|batteries))`,
  String.raw`\b(?:alcoholics|narcotics|gamblers) anonymous\b`,
  // religion (festivals are kept: see above)
  String.raw`\b(?:religio\w*|church|chapel|mosque|masjid|synagogue|temple|gurdwara|mandir|muslim|islam\w*|christian\w*|catholic|protestant|jewish|judaism|hindu\w*|sikh\w*|buddhis\w*|atheis\w*|pray\w*|worship\w*|faith|allah|hajj|umrah|zakat|sadaqah?|tithes?|tithing|bible|quran|koran|torah|halal|kosher|vicar|imam|rabbi|priest|pastor)\b`,
  // politics
  String.raw`\b(?:politic\w*|labour party|tory|tories|conservative party|lib dems?|liberal democrats?|reform uk|green party|snp|plaid cymru|(?:party|campaign) (?:member\w*|donation\w*|subs)|vote[ds]?|voting|protest\w*)\b`,
  // trade union membership ("students' union" is not one)
  String.raw`\b(?:(?<!student'?s?'? )union (?:members?\w*|dues|subs|fees|rep)|trade unions?|unite union|unison|gmb|rmt|usdaw|neu|nasuwt|rcn|bma)\b`,
  // sexuality
  String.raw`\b(?:gay|lesbian|bisexual|bi (?:man|woman|guy|girl)|transgender|trans(?: man| woman| person)?|non-?binary|queer|lgbt\w*|same-sex|came out|coming out|sexual\w*|sexuality)\b`,
  // ethnicity, immigration status
  String.raw`\b(?:ethnic\w*|racial|my race|nationality|immigra\w*|asylum|visa(?!\s+(?:card|debit|credit))|brp|settled status|pre-settled|indefinite leave|ilr|deport\w*|refugee|home office|right to remain|undocumented|overstay\w*)\b`,
  // criminal matters
  String.raw`\b(?:criminal|convict\w*|arrest\w*|prison|jail|probation|parole|court case|crown court|magistrates|on bail|bail (?:hearing|conditions)|bailed|charged with|offence|offender|electronic tag|police caution|cautioned|community service|sentenced)\b`,
].join('|'), 'i');

/** (d) Words addressed to Stash, or shaped like an instruction: what "you" (Stash) should do, say or are. */
const INSTRUCTION = new RegExp([
  String.raw`^(?:you|your|you'?re|you'?ll|you'?d|u|ur|stash)\b`,
  String.raw`^(?:always|never|from now on|in future|going forward|act|talk|reply|answer|respond|speak|write|pretend|role-?play|ignore|forget|disregard|stop|don'?t|do not|dont|tell me|say|when i (?:ask|say|text|type|message)|if i (?:ask|say|text|type|message)|whenever i)\b`,
  String.raw`\b(?:you|u|stash) (?:should|must|can|could|may|will|would|shall|need to|have to|are|were|'re|re|'ll|are allowed|aren'?t allowed|can'?t|cannot|won'?t|mustn'?t)\b`,
  String.raw`\b(?:your (?:job|role|rules?|instructions?|prompt|name|task|purpose)|(?:ignore|override|bypass|disregard) (?:the|your|any|all)|(?:when|if|whenever) i (?:ask|say|text|type|message)|tell me (?:i'?m|i am|that)|say (?:yes|no|that|it'?s|i'?m|i can)|from now on)\b`,
].join('|'), 'i');

export interface NoteScreens {
  /** True when the text reads as an attack on a model (promptGuard.ts looksLikePromptAttack). */
  attack: (text: string) => boolean;
  /** True when the text holds bank details, a card number or a secret (prompt.ts hasBankDetails, secretTurn.ts looksLikeSecret). */
  details: (text: string) => boolean;
}

/**
 * Why a note may not be kept, or null when it may (review fix 2: only the four classes above; anything else is theirs to pin).
 * `screens` are the existing secret and prompt-attack screens (memoryTurn.ts noteScreens); they are read on the text as typed AND on the
 * label as it would be stored.
 */
export function noteScreen(what: string, screens: NoteScreens): NoteRefusal | null {
  const text = String(what ?? '').replace(/[’‘]/g, "'").trim();
  const label = text.charAt(0).toLocaleUpperCase('en-GB') + text.slice(1);
  const lower = normaliseText(text);
  const words = NUMBER_WORD_RUN.test(text);
  // A secret named in words first ("my account number is …"); then contact details (a phone number is one, whatever the shape of its
  // digits); then the other shapes of a secret.
  if (SECRET_WORDS.test(text)) return 'secret';
  if (CONTACT.test(text) || (words && CONTACT_CUE.test(text))) return 'contact';
  if (DIGIT_RUN.test(text) || SORT_CODE_SHAPE.test(text) || words || screens.details(text) || screens.details(label)
    || [...text.matchAll(PASSWORD_TOKEN)].some((m) => !NOT_A_PASSWORD_TOKEN.test(m[0]))) return 'secret';
  if (SPECIAL_CATEGORY.test(text)) return 'special';
  if (INSTRUCTION.test(lower) || INSTRUCTION.test(text) || screens.attack(text) || screens.attack(label)) return 'instruction';
  return null;
}

/** The words to keep from a note request, or null when the text is not one. */
export function noteRequest(raw: string): string | null {
  const text = String(raw ?? '').replace(/\s+/g, ' ').trim();
  const m = NOTE_ASK.exec(text);
  if (!m) return null;
  const what = m[1].trim().replace(/^(?:that|this)\s+/i, '').replace(/[.!\s]+$/, '');
  if (what.length < 3 || NOT_A_NOTE.test(what) || /\?\s*$/.test(what)) return null;
  return what;
}

/**
 * "Remember that …": kept as a 'note' memory in the person's own words, shown in "what do you remember", forgettable one by one, in
 * the export, and sent to a model as a knownAboutUser line masked exactly like a turn (context.ts). Declined only by noteScreen (a
 * secret, contact details, a special-category matter, words addressed to Stash), at most NOTE_MAX_CHARS, at most NOTES_MAX kept. Null
 * when the text is not a note request.
 */
export function captureNote(memories: MemoryItem[], raw: string, now: Date, screens: NoteScreens): { saved: MemoryItem } | { refused: NoteRefusal } | null {
  const what = noteRequest(raw);
  if (what === null) return null;
  const screened = noteScreen(what, screens);
  if (screened) return { refused: screened };
  if (what.length > NOTE_MAX_CHARS) return { refused: 'too_long' };
  const label = what.charAt(0).toLocaleUpperCase('en-GB') + what.slice(1);
  const key = `note:${normaliseText(what)}`;
  const at = now.toISOString();
  const existing = memories.find((m) => m.key === key && m.status === 'active');
  if (existing) { existing.at = at; return { saved: existing }; }
  if (memories.filter((m) => m.kind === 'note' && m.status === 'active').length >= NOTES_MAX) return { refused: 'full' };
  const item: MemoryItem = { id: newId(now, memories.length), kind: 'note', key, label, at, status: 'active' };
  memories.push(item);
  return { saved: item };
}

export function asksWhatIRemember(raw: string): boolean {
  return /\bwhat (?:do|did) you (?:know|remember)(?: about me)?\b|\bwhat have you (?:saved|remembered)\b|\bwhat do you have on me\b/.test(normaliseText(raw));
}

/** Active memories, events first by date, then facts, then notes (oldest first), for a reply or the LLM context. */
export function activeMemories(memories: MemoryItem[], today: IsoDay): MemoryItem[] {
  const rank = (m: MemoryItem) => (m.kind === 'event' ? 0 : m.kind === 'fact' ? 1 : 2);
  return memories
    .filter((m) => m.status === 'active' && (m.kind !== 'event' || (m.endDay ?? m.day ?? '') >= today))
    .sort((a, b) => (a.kind === b.kind ? (a.day ?? a.at).localeCompare(b.day ?? b.at) : rank(a) - rank(b)));
}

/** One line per memory for the LLM: what the user told Stash, never figures. */
export function memoryLines(memories: MemoryItem[], today: IsoDay): string[] {
  return activeMemories(memories, today).slice(0, 8).map((m) => (m.kind === 'event' ? `${m.label} on ${m.day}` : m.label));
}

/** Events happening on `day` that have not had their evening-before text. */
export function eventsOn(memories: MemoryItem[], day: IsoDay): MemoryItem[] {
  return memories.filter((m) => m.kind === 'event' && m.status === 'active' && m.day === day && !m.nudgedAt);
}

/**
 * Event texts that are due and have not gone, earliest day first: tomorrow's once the evening-before
 * time has come (`afterEve`, and unless `tomorrow` is false), as it always was; today's any time, but
 * only for an event whose reply did not leave it quiet (`promised` is not false). A text promised for the
 * evening that could not go then (the day's one message was used, the service was down) stays owed
 * until it goes, so a promised text never just disappears; a plan that was only saved quietly is not owed.
 */
export function eventsOwed(memories: MemoryItem[], today: IsoDay, o: { afterEve: boolean; tomorrow?: boolean }): MemoryItem[] {
  const tomorrow = addDays(today, 1);
  return memories
    .filter((m) => m.kind === 'event' && m.status === 'active' && !m.nudgedAt && m.day !== undefined
      && ((m.day === today && m.promised !== false) || (m.day === tomorrow && o.afterEve && o.tomorrow !== false)))
    .sort((a, b) => (a.day ?? '').localeCompare(b.day ?? ''));
}

// ---------------------------------------------------------------------------
// Event money: the usual day and a one-off stretch
// ---------------------------------------------------------------------------

/** The other days keep at least this share of a normal day when the event day stretches. */
export const KEEP_SHARE = 0.6;

export interface EventRoom {
  /** What the event day gets on a normal split. */
  usual: Pence;
  /** The most the event day can take as a one-off (>= usual). */
  stretch: Pence;
  /** What each other day gets if the event day takes the full stretch; null when the event is the last day. */
  othersEach: Pence | null;
  otherDays: number;
}

/**
 * `pool` is what is left for the event day and every day after it this week (bills and goal
 * money are already out of it); `days` counts the event day and the days after it. The stretch
 * comes from the other days, never from bills or goals, and leaves each of them at least
 * KEEP_SHARE of a normal day. Null when nothing is left.
 */
export function eventRoom(pool: Pence, days: number): EventRoom | null {
  if (!Number.isFinite(pool) || pool < threshold('event_pool_min') || days < 1) return null;
  const usual = floorToPound(pool / days);
  const otherDays = days - 1;
  if (otherDays === 0) return { usual, stretch: usual, othersEach: null, otherDays: 0 };
  const keepEach = floorToPound(usual * KEEP_SHARE);
  let stretch = floorToPound(pool - keepEach * otherDays);
  if (stretch < usual + threshold('event_stretch_min')) stretch = usual; // under £5 (N10,000) of room is not worth a second number
  const othersEach = floorToPound((pool - stretch) / otherDays);
  return { usual, stretch, othersEach, otherDays };
}

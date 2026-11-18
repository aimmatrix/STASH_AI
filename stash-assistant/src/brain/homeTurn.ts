// Where the person lives: the one question, its answer, and the things they can say about it at any time. HOME_COUNTRY_ENABLED=1
// only (features.ts homeCountryOn): with the flag unset both entries here return at once (null / false) and nothing is asked or kept.
//
// The table of places and what the bank says about the country live in bank/markets.ts. What is kept is profile.homeCountry (and
// homeCountryAt). It decides where Stash searches (brain/findTurn.ts) and, once said, the time zone (bank/countries.ts timeZoneFor reads
// markets.ts homeZoneOf; profile.tz is re-derived here the moment it is saved): never profile.country, the currency, the bank provider
// or the price.
//
//   TIME ZONE. A country with one zone: the zone simply follows it, said once in the saved line ("... and use German time from now on.").
//   A country with several (US, Canada, Australia, Brazil, Mexico): the saved line ends with ONE question, "What time is it there right
//   now?" (copy HOME_TIME_Q, ledger key HOME_TZ_KEY). The answer ("3pm", "15:20", "quarter past 3") picks the zone whose clock reads that
//   now (markets.ts zoneAtTime, within 20 minutes, DST-correct; ties: table order); a zone or city word ("Pacific", "Perth") picks it
//   directly (markets.ts zoneNamed). Kept as profile.homeTz (+ homeTzAt). A reply that looks like a time but matches no zone gets one
//   re-ask (HOME_TIME_AGAIN), then is dropped; anything else lapses and is routed as usual. The time question is sent at most twice EVER
//   (every send is one ledger entry). Until a zone is picked the bank's zone stands. Moving country clears homeTz.
//   Any time: "my time zone is Pacific", "I'm on Vancouver time" set it; "what time zone am I in" / "what time do you think it is here"
//   say it. "what time is it", "I don't have time", "time to save" are not read here.
//
//   THE QUESTION (homeQuestionFor), asked once ever: at the end of sign-up when that turn asks nothing else (brain/linking.ts
//   finishOnboarding), otherwise on the person's first search result (brain/findTurn.ts). Also needs SEARCH_ENABLED=1: it is about where
//   Stash searches, so with search off it would be a question with no use (docs/design/PRINCIPLES.md: delete before you add).
//   "Asked" is kept in the ask-once ledger (knowledge.ts, state.asked) under HOME_ASK_KEY: the ledger is already saved with the person,
//   shown nowhere, removed with them, and an entry for the key, whatever its outcome, means never again (payeeTurn.ts uses the same rule
//   for its one question). No new field was needed.
//
//   THE ANSWER (homeTurn, while the question waits): Stash's last message holds the question, sent less than HOME_ANSWER_MS ago, and its
//   ledger entry is still open. Because it must be the LAST thing Stash said, no newer question or flow can lose its "yes" here.
//     yes                                   -> the assumed country is saved
//     a country ("Canada", "I'm in Canada") -> saved
//     no                                    -> "Which country do you live in?" and it keeps waiting
//     anything else                         -> false: routed as usual; the question is closed (ignored) and never asked again
//
//   ANY TIME (onboarding done, nothing else waiting on the text): "I live in Canada", "I've moved to Canada", "I'm based in Canada" save;
//   "where do you think I live?" says what Stash has and why. A real country Stash has no row for ("I live in Peru") gets one honest line.
//   A city ("I live in London"), "I live in hope", "I moved to a new flat" and travel ("I'm in Spain this week") are not read here.
//
// CONTRACT (brain/findTurn.ts and the router import these two; their signatures are fixed):
import type { OutboundKind, UserState } from '../types';
import { yesNoWords } from './replyRead';
import { featureOn, homeCountryOn } from '../features';
import {
  HOME_MARKETS, bankCountryOf, countryNamed, hasSeveralZones, homeCountryKnown, homeMarket, marketCurrency, zoneAtTime, zoneCity, zoneNamed, zoneWord,
  type HomeMarket,
} from '../bank/markets';
import { syncTimeZone } from '../bank/countries';
import { localParts } from '../clock';
import { banksOf } from '../bank/banks';
import { isSupportedMarket } from '../search/offers';
import { forgetAllWaiting, recordAsk, shouldAsk } from './knowledge';
import { normaliseText } from './rules';
import * as copy from '../copy/home';

type Env = Record<string, string | undefined>;

/** The ask-once ledger key of the one question. */
export const HOME_ASK_KEY = 'home:country';

/** The ledger key of the time question (countries with several zones). Every send is one entry; at most HOME_TZ_MAX_ASKS per country they live in (timeAsks). */
export const HOME_TZ_KEY = 'home:tz';
export const HOME_TZ_MAX_ASKS = 2;

/**
 * How long after the question a reply still answers it: the router's OPEN_QUESTION_MS and findTurn.ts FIND_OFFER_MS (30 minutes), kept
 * here to avoid an import cycle. After it, "I live in Canada" still works; a bare "yes" or "Canada" is routed as usual.
 */
export const HOME_ANSWER_MS = 30 * 60 * 1000;

const searchOn = (env: Env): boolean => featureOn(env, 'SEARCH_ENABLED');
const linking = (state: UserState): boolean => !!state.onboarding && state.onboarding.step !== 'done';
/** A bank is linked (a real one, or the demo bank of the sign-up path, which keeps no bank record but does keep when it linked). */
const hasBank = (state: UserState): boolean => banksOf(state).length > 0 || !!state.onboarding?.linkedAt;

/**
 * The home question to add to a message that is going out NOW, or null when it should not be asked (flag off, search off, already asked
 * once, already known, or a "stop asking" that covers it). Calling it records the question as asked: it is asked once, ever. The caller
 * adds the returned text to its message (and saves the person).
 */
export function homeQuestionFor(state: UserState, now: Date, env: Env = process.env): string | null {
  if (!homeCountryOn(env) || !searchOn(env)) return null;
  if (homeCountryKnown(state)) return null;
  // Never beside another open question or flow (findTurn.ts findOfferFor's rule): two questions never wait at once, so a "yes" always
  // has one owner. The question is then simply not asked this time; a later message may carry it.
  if (state.flow || state.splitAsk || state.questions.some((q) => q.status === 'asked') || forgetAllWaiting(state)) return null;
  // Asked once EVER: any entry for the key, answered, declined, ignored or still waiting, ends it (shouldAsk alone would allow a second
  // ask after one ignore). shouldAsk still applies on top, for a no_ask that covers it.
  if ((state.asked ?? []).some((e) => e.key === HOME_ASK_KEY) || !shouldAsk(state, HOME_ASK_KEY, now)) return null;
  const m = homeMarket(bankCountryOf(state));
  if (!m) return null;
  recordAsk(state, HOME_ASK_KEY, 'asked', now);
  return copy.homeQuestion(m, hasBank(state));
}

export interface HomeCtx {
  now: Date;
  /** The router's say: records and sends through deps.send. */
  say: (kind: OutboundKind, text: string) => Promise<void>;
  env?: Env;
  /**
   * Another flow or a recent question is waiting on this text (the router's state.flow / open question). Then only an answer to the home
   * question itself (the LAST thing Stash said, so newer than whatever else waits) is read here; the any-time statements are left alone.
   */
  busy?: boolean;
}

/**
 * The router's hook. True when the text was an answer to the home question ("yes", "no", "Canada") or a plain statement about where
 * they live ("I live in Canada", "where do you think I live?") and is fully answered here; false to route it as usual.
 */
export async function homeTurn(state: UserState, raw: string, ctx: HomeCtx): Promise<boolean> {
  const env = ctx.env ?? process.env;
  if (!homeCountryOn(env)) return false;
  const text = cleaned(raw);
  if (!text) return false;

  const tzWaiting = homeTimeWaiting(state, ctx.now);
  if (tzWaiting) {
    if (await timeAnswer(state, text, tzWaiting, ctx, env)) return true;
    // Not an answer: the question lapses (a later "my time zone is ..." still works) and the text is routed as usual.
    recordAsk(state, HOME_TZ_KEY, 'ignored', ctx.now);
  }

  const waiting = homeWaiting(state, ctx.now);
  if (waiting) {
    if (await answer(state, text, waiting, ctx, env, raw)) return true;
    // Anything else: the question lapses (never asked again: the ledger entry stays) and the text is routed as usual below.
    recordAsk(state, HOME_ASK_KEY, 'ignored', ctx.now);
  }

  if (linking(state)) return false;
  // Busy (a flow or question waits on this text): only the unmistakable forms are taken, and the waiting flow is left as it is. Terra live
  // test, 17 Nov 2026: a goal waiting for its date answered "I live in Canada", "what time zone am I in?" and "I live in the UK" with
  // "I didn't catch a date" over and over. A bare "Canada", "yes" or "I'm on borrowed time" still goes to the flow.
  if (ctx.busy && !plainlyHome(text)) return false;
  if (await zoneTurn(state, text, ctx, env)) return true;
  if (WHERE_RE.test(text)) {
    await ctx.say('reply', whereAnswer(state, env));
    return true;
  }
  const said = text.match(STANDING_RE);
  if (!said) return false;
  return placeNamed(state, said[1], ctx, env);
}

// ---------------------------------------------------------------------------
// The waiting question
// ---------------------------------------------------------------------------

/**
 * Which form of the question is waiting: 'ask' (the question itself: a yes means the assumed country), 'which' (after a plain "no":
 * only a country answers it), or null. Waiting = its ledger entry is open, and Stash's LAST message holds it, sent within HOME_ANSWER_MS.
 */
export function homeWaiting(state: UserState, now: Date): 'ask' | 'which' | null {
  if (!(state.asked ?? []).some((e) => e.key === HOME_ASK_KEY && !e.outcome)) return null;
  const last = state.outbox[state.outbox.length - 1];
  if (!last) return null;
  const sent = Date.parse(last.at);
  if (!Number.isFinite(sent) || now.getTime() - sent < 0 || now.getTime() - sent > HOME_ANSWER_MS) return null;
  if (last.text.includes(copy.HOME_ASK_TAIL)) return 'ask';
  if (last.text.trim().endsWith(copy.HOME_WHICH)) return 'which';
  return null;
}

const YES_RE = /^(?:yes|y|yeah|yea|yep|yup|ya|ok|okay|sure|correct|right|that's right|thats right|yes that's right|yes thats right|yes it is|it is|yes i do|i do|yes correct|yes please)$/;
const NO_RE = /^(?:no|n|nope|nah|no it's not|no its not|no it isn't|no it isnt|not really|wrong|no i don't|no i dont)$/;
/** What may come before a country in an ANSWER to the question ("I'm in Canada", "in Canada", "it's Canada"). */
const ANSWER_LEAD = /^(?:i live in|i'm living in|im living in|i am living in|i'm in|im in|i am in|i'm based in|im based in|i am based in|based in|i've moved to|ive moved to|i have moved to|i moved to|it's|its|it is|in)\s+/;

async function answer(state: UserState, text: string, waiting: 'ask' | 'which', ctx: HomeCtx, env: Env, raw: string): Promise<boolean> {
  // (Merge M6, MR3a finding 10: the yes / no is read by the one reader, replyRead.ts yesNoWords, on the raw text: "yes 👎", "yes..", "yes?"
  // save nothing; the question lapses and the text is routed as usual.)
  const yn = yesNoWords(raw, text, YES_RE, NO_RE);
  if (yn === 'doubt') return false;
  if (waiting === 'ask' && yn === 'yes') {
    const m = homeMarket(bankCountryOf(state));
    if (!m) return false;
    await saved(state, m, 'yes', ctx, env);
    return true;
  }
  if (yn === 'no') {
    if (waiting === 'which') return false; // a second "no": nothing more to ask, it lapses
    await ctx.say('question', copy.HOME_WHICH); // the ledger entry stays open: still waiting
    return true;
  }
  // "Canada", "the UK", "no, Canada", "no I live in Canada", "I'm in Canada".
  return placeNamed(state, text.replace(/^(?:no|nope|nah)\s+/, '').replace(ANSWER_LEAD, ''), ctx, env);
}

// ---------------------------------------------------------------------------
// Any time
// ---------------------------------------------------------------------------

/** A plain statement of where they live, with the place after it. "I'm in X" is NOT here: that is where they are now, not where they live. */
const STANDING_RE = /^(?:i live in|i now live in|i'm living in|im living in|i am living in|i've moved to|ive moved to|i have moved to|i moved to|i've just moved to|ive just moved to|i just moved to|i'm based in|im based in|i am based in)\s+(.+)$/;

/** "Where do you think I live?", "which country are you searching?" and close forms, as the whole message. */
const WHERE_RE = new RegExp([
  String.raw`^where do you think i(?: live| am based| am living|'m based|'m living)$`,
  String.raw`^(?:which|what) country do you think i(?: live in| am in|'m in)$`,
  String.raw`^(?:which|what) country (?:are you searching|do you search|are you searching in|do you search in|are you looking in|do you have me in|have you got me in|do you think i'm in)$`,
  String.raw`^where (?:are you searching|do you search|are you looking|do you have me|have you got me)$`,
  String.raw`^(?:where do i live|(?:which|what) country do i live in)$`,
].join('|'));

function whereAnswer(state: UserState, env: Env): string {
  if (homeCountryKnown(state)) {
    const m = homeMarket(state.profile.homeCountry)!;
    return copy.homeToldMe(m, { searchable: searchable(m, env), searchOn: searchOn(env) });
  }
  const m = homeMarket(bankCountryOf(state)) ?? homeMarket('GB')!;
  return copy.homeAssumed(m, hasBank(state));
}

/**
 * The place after a lead-in (or a bare answer): a country in the table is saved; a real country that is not ("Peru") gets one honest
 * line and nothing is saved; anything else (a city, "hope", "a new flat") is not ours: false.
 */
async function placeNamed(state: UserState, place: string, ctx: HomeCtx, env: Env): Promise<boolean> {
  const p = place.replace(/\s+(?:now|these days|actually)$/, '').trim();
  const m = homeMarket(countryNamed(p));
  if (m) {
    await saved(state, m, 'named', ctx, env);
    return true;
  }
  const other = worldCountry(p);
  if (!other) return false;
  // They told us; it just cannot be kept. The question is closed (or, never asked, marked answered) so it is not asked after this.
  recordAsk(state, HOME_ASK_KEY, 'answered', ctx.now);
  const current = homeMarket(homeCountryKnown(state) ? state.profile.homeCountry : bankCountryOf(state)) ?? homeMarket('GB')!;
  await ctx.say('reply', copy.homeNotKnown(other, current, { searchOn: searchOn(env) }));
  return true;
}

function save(state: UserState, m: HomeMarket, now: Date, env: Env): void {
  // Moving country: the zone picked in the old one no longer applies.
  // homeCountryAt is when they moved there: saying the same country again keeps it (timeAsks counts the time question from it).
  if (state.profile.homeCountry !== m.code || !state.profile.homeCountryAt) {
    delete state.profile.homeTz; delete state.profile.homeTzAt;
    state.profile.homeCountryAt = now.toISOString();
    state.profile.homeTzAskBase = allTimeAsks(state);
  }
  state.profile.homeCountry = m.code;
  // The time zone follows at once (scheduler, quiet hours and "today" all read it).
  syncTimeZone(state.profile, env);
  // The question is settled however it was answered (a statement out of the blue answers it too, so it is never asked after).
  if ((state.asked ?? []).some((e) => e.key === HOME_ASK_KEY && !e.outcome)) recordAsk(state, HOME_ASK_KEY, 'answered', now);
}

/** Saves the country and sends the one saved line: with the time question (several zones, none picked) or the new zone named (one zone). */
async function saved(state: UserState, m: HomeMarket, how: 'yes' | 'named', ctx: HomeCtx, env: Env): Promise<void> {
  const before = state.profile.tz;
  save(state, m, ctx.now, env);
  const base = { how, searchable: searchable(m, env), searchOn: searchOn(env) };
  const picked = !!state.profile.homeTz && m.zones.includes(state.profile.homeTz);
  if (hasSeveralZones(m) && !picked && timeAsks(state) < HOME_TZ_MAX_ASKS) {
    recordAsk(state, HOME_TZ_KEY, 'asked', ctx.now);
    await ctx.say('question', copy.homeSaved(m, { ...base, askTime: true }));
    return;
  }
  // Several zones, none picked, and the question used up for this country: say which time stays, so it is never silent.
  if (hasSeveralZones(m) && !picked) {
    await ctx.say('reply', copy.homeSaved(m, { ...base, keepZone: zoneWord(state.profile.tz), example: zoneCity(m.zones[0]) }));
    return;
  }
  const zone = !hasSeveralZones(m) && state.profile.tz !== before ? zoneWord(state.profile.tz) : undefined;
  await ctx.say('reply', copy.homeSaved(m, { ...base, ...(zone ? { zone } : {}) }));
}

// ---------------------------------------------------------------------------
// The time zone inside a country with several
// ---------------------------------------------------------------------------

/**
 * How many times the time question has been sent for the country they live in now (profile.homeTzAskBase: the count when they moved).
 * Counting every ask ever meant a person who moved twice, or a test that set Canada twice, was never asked again and silently kept the
 * old time (Terra live test, 17 Nov 2026).
 */
const allTimeAsks = (state: UserState): number => (state.asked ?? []).filter((e) => e.key === HOME_TZ_KEY).length;
const timeAsks = (state: UserState): number => Math.max(0, allTimeAsks(state) - (state.profile.homeTzAskBase ?? 0));

/**
 * Which form of the time question is waiting: 'first', 'again' (after the one re-ask) or null. Waiting = its ledger entry is open and
 * Stash's LAST message holds it, sent within HOME_ANSWER_MS (the home question's rule: the newest question owns the reply).
 */
export function homeTimeWaiting(state: UserState, now: Date): 'first' | 'again' | null {
  if (!(state.asked ?? []).some((e) => e.key === HOME_TZ_KEY && !e.outcome)) return null;
  if (!homeMarket(state.profile.homeCountry)) return null;
  const last = state.outbox[state.outbox.length - 1];
  if (!last) return null;
  const sent = Date.parse(last.at);
  if (!Number.isFinite(sent) || now.getTime() - sent < 0 || now.getTime() - sent > HOME_ANSWER_MS) return null;
  if (last.text.trim() === copy.HOME_TIME_AGAIN) return 'again';
  if (last.text.trim().endsWith(copy.HOME_TIME_Q)) return 'first';
  return null;
}

const SKIP_RE = /^(?:no|nope|nah|skip|not sure|no idea|idk|i don't know|i dont know|dunno|don't know|dont know|later|never mind|nevermind|leave it)$/;
/** Looks like an attempt at a time or a zone (so a miss gets the one re-ask rather than being routed elsewhere). */
const TIMEISH_RE = /\d|(?:am|pm|a\.m|p\.m|o'?clock|noon|midday|midnight|morning|afternoon|evening|night|time|zone|quarter|half past)/;

async function timeAnswer(state: UserState, text: string, waiting: 'first' | 'again', ctx: HomeCtx, env: Env): Promise<boolean> {
  const m = homeMarket(state.profile.homeCountry)!;
  const t = text.replace(/^(?:it's|its|it is|here it's|here its|here it is|i'm on|im on|i am on|i'm in|im in|i am in)\s+/, '');
  const zone = zoneNamed(m.code, t) ?? zoneAtTime(m.code, clockCandidates(t), ctx.now);
  if (zone) {
    setZone(state, zone, ctx.now, env);
    recordAsk(state, HOME_TZ_KEY, 'answered', ctx.now);
    await ctx.say('reply', copy.homeZoneSet(zoneWord(zone)));
    return true;
  }
  if (SKIP_RE.test(text)) {
    recordAsk(state, HOME_TZ_KEY, 'declined', ctx.now);
    await ctx.say('reply', copy.homeTimeSkipped(zoneWord(state.profile.tz)));
    return true;
  }
  if (!TIMEISH_RE.test(text)) return false;
  if (waiting === 'first' && timeAsks(state) < HOME_TZ_MAX_ASKS) {
    recordAsk(state, HOME_TZ_KEY, 'ignored', ctx.now);
    recordAsk(state, HOME_TZ_KEY, 'asked', ctx.now);
    await ctx.say('question', copy.HOME_TIME_AGAIN);
    return true;
  }
  // Second miss (or no re-ask left): dropped, never looped. The bank's zone stands.
  recordAsk(state, HOME_TZ_KEY, 'ignored', ctx.now);
  await ctx.say('reply', copy.homeTimeDropped(zoneWord(state.profile.tz), zoneCity(m.zones[0])));
  return true;
}

function setZone(state: UserState, zone: string, now: Date, env: Env): void {
  state.profile.homeTz = zone;
  state.profile.homeTzAt = now.toISOString();
  syncTimeZone(state.profile, env);
}

const WORD_HOURS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };

/**
 * A stated time of day -> every reading of it in minutes past midnight: '3pm' -> [900]; '3' and '3:20' -> both am and pm; '15:20' ->
 * [920]; 'quarter past 3', 'half 3', 'quarter to 4', 'noon', 'midnight'. Anything else -> [].
 */
export function clockCandidates(raw: string): number[] {
  let t = raw.trim();
  for (let i = 0; i < 3; i++) {
    const before = t;
    t = t.replace(/^(?:about|around|roughly|nearly|almost|just after|just gone|gone|like|exactly)\s+/, '')
      .replace(/\s+(?:here|now|right now|there|at the moment|atm|ish|or so|already)$/, '').replace(/ish$/, '').trim();
    if (t === before) break;
  }
  if (/^(?:noon|midday|12 noon)$/.test(t)) return [720];
  if (/^midnight$/.test(t)) return [0];
  const hourOf = (w: string): number | undefined => (/^\d{1,2}$/.test(w) ? Number(w) : WORD_HOURS[w]);
  const both = (h: number, min: number, mer?: string): number[] => {
    if (!(h >= 0 && h <= 23 && min >= 0 && min <= 59)) return [];
    if (mer) {
      if (h < 1 || h > 12) return [];
      return [((h % 12) + (mer.startsWith('p') ? 12 : 0)) * 60 + min];
    }
    if (h === 0 || h > 12) return [h * 60 + min];
    return [(h % 12) * 60 + min, ((h % 12) + 12) * 60 + min];
  };
  const MER = String.raw`(?:\s*(am|pm|a\.?m\.?|p\.?m\.?)|\s+in the (morning|afternoon|evening|night))?`;
  const merOf = (a?: string, b?: string): string | undefined => a ? a[0] : b ? (b === 'morning' ? 'a' : 'p') : undefined;
  let mm = t.match(new RegExp(String.raw`^(\d{1,2})(?:[:.](\d{2}))?` + MER + '$'));
  if (mm) return both(Number(mm[1]), Number(mm[2] ?? 0), merOf(mm[3], mm[4]));
  mm = t.match(new RegExp(String.raw`^(\w+) o'?clock` + MER + '$'));
  if (mm && hourOf(mm[1]) !== undefined) return both(hourOf(mm[1])!, 0, merOf(mm[2], mm[3]));
  mm = t.match(new RegExp(String.raw`^(quarter|half|ten|twenty|five|\d{1,2}) past (\w+)` + MER + '$'));
  if (mm && hourOf(mm[2]) !== undefined) {
    const add = ({ quarter: 15, half: 30, ten: 10, twenty: 20, five: 5 } as Record<string, number>)[mm[1]] ?? Number(mm[1]);
    return both(hourOf(mm[2])!, add, merOf(mm[3], mm[4]));
  }
  mm = t.match(new RegExp(String.raw`^half (\w+)` + MER + '$'));
  if (mm && hourOf(mm[1]) !== undefined) return both(hourOf(mm[1])!, 30, merOf(mm[2], mm[3]));
  mm = t.match(new RegExp(String.raw`^(quarter|ten|twenty|five|\d{1,2}) to (\w+)` + MER + '$'));
  if (mm && hourOf(mm[2]) !== undefined) {
    const sub = ({ quarter: 15, ten: 10, twenty: 20, five: 5 } as Record<string, number>)[mm[1]] ?? Number(mm[1]);
    const h = hourOf(mm[2])!;
    return both(h, 0, merOf(mm[3], mm[4])).map((x) => (x - sub + 1440) % 1440);
  }
  return [];
}

/** "My time zone is X", "set my time zone to X": about the time zone in so many words, so it is answered even when X is unknown. */
const ZONE_SAY_RE = /^(?:my (?:time ?zone|timezone)(?: is|'s| should be)?|(?:set|change|switch|put|make) my (?:time ?zone|timezone|time|clock) (?:to|on)|(?:time ?zone|timezone)(?: is)?) (.+)$/;
/** "I'm on Vancouver time", "I'm in the Pacific time zone", "use Pacific time": answered only when X is a zone. */
const ZONE_ON_RE = /^(?:i'm on|im on|i am on|i'm in|im in|i am in|i live in|i'm living in|use|go by|i go by|i use) (?:the )?(.+?) (?:time ?zone|timezone|time)$/;
/** "What time zone am I in?", "what time do you think it is here?". */
const ZONE_ASK_RE = new RegExp([
  String.raw`^(?:what|which) (?:time ?zone|timezone) (?:am i in|am i on|do you have me in|do you have me on|have you got me in|have you got me on|are you using|do you use|do you think i'm in|do you think i am in|is mine|are you on)$`,
  String.raw`^what(?:'s| is) my (?:time ?zone|timezone)$`,
  String.raw`^what time do you think it is(?: here| for me| where i am| where i live)?$`,
  String.raw`^what time is it (?:for me|where i am) do you think$`,
].join('|'));

/** Any time: set or say the time zone. True when answered here. */
async function zoneTurn(state: UserState, text: string, ctx: HomeCtx, env: Env): Promise<boolean> {
  if (ZONE_ASK_RE.test(text)) {
    const tz = state.profile.tz;
    const p = localParts(ctx.now, tz);
    const clock = `${p.hour % 12 || 12}:${String(p.minute).padStart(2, '0')}${p.hour < 12 ? 'am' : 'pm'}`;
    await ctx.say('reply', copy.homeTimeIs(zoneWord(tz), clock));
    return true;
  }
  const said = text.match(ZONE_SAY_RE);
  const on = said ? undefined : text.match(ZONE_ON_RE);
  const word = (said ?? on)?.[1];
  if (!word) return cityTurn(state, text, ctx, env);
  const m = homeCountryKnown(state) ? homeMarket(state.profile.homeCountry)! : undefined;
  const zone = m ? zoneNamed(m.code, word) : undefined;
  if (zone) {
    setZone(state, zone, ctx.now, env);
    if ((state.asked ?? []).some((e) => e.key === HOME_TZ_KEY && !e.outcome)) recordAsk(state, HOME_TZ_KEY, 'answered', ctx.now);
    await ctx.say('reply', copy.homeZoneSet(zoneWord(zone)));
    return true;
  }
  // "I'm on X time" with an X that is no zone anywhere ("I'm on borrowed time") is not about time zones: not ours.
  if (!said && !zoneAnywhere(word)) return false;
  if (!m) await ctx.say('reply', copy.homeZoneNeedCountry(zoneWord(state.profile.tz)));
  else if (hasSeveralZones(m)) await ctx.say('reply', copy.homeZoneNotHere(m, zoneCity(m.zones[0])));
  else await ctx.say('reply', copy.homeZoneFixed(m, zoneWord(m.zones[0])));
  return true;
}

/** "I'm in Vancouver", "I'm based in Denver", "I live in Perth" (no "time" said): a city or zone word, read only below. */
const CITY_RE = /^(?:i'm|im|i am|we're|we are) (?:in|based in|living in|staying in|over in|out in) (?:the )?([\p{L} .'-]{2,30})$|^(?:i|we) (?:live|am living) in (?:the )?([\p{L} .'-]{2,30})$/u;

/**
 * Hardening round 3 (rig T3 HOME-3): "I'm in Vancouver" sets the zone for a person whose country has several zones, when the word is
 * one of that country's own zones or cities. Anything else ("I'm in a meeting", "I'm in debt", a city of another country) is not read
 * here. (A rule of its own: TIMEISH_RE above is left as it is.)
 */
async function cityTurn(state: UserState, text: string, ctx: HomeCtx, env: Env): Promise<boolean> {
  const hit = CITY_RE.exec(text);
  const word = (hit?.[1] ?? hit?.[2])?.trim();
  if (!word || !homeCountryKnown(state)) return false;
  const m = homeMarket(state.profile.homeCountry);
  if (!m || !hasSeveralZones(m)) return false;
  const zone = zoneNamed(m.code, word);
  if (!zone) return false;
  setZone(state, zone, ctx.now, env);
  if ((state.asked ?? []).some((e) => e.key === HOME_TZ_KEY && !e.outcome)) recordAsk(state, HOME_TZ_KEY, 'answered', ctx.now);
  await ctx.say('reply', copy.homeZoneSet(zoneWord(zone)));
  return true;
}

/**
 * A message that can only be about where they live or their time zone, whatever else is waiting: "I live in Canada" (a country in the
 * table), "where do you think I live?", "what time zone am I in?", "my time zone is Pacific".
 */
function plainlyHome(text: string): boolean {
  if (ZONE_ASK_RE.test(text) || ZONE_SAY_RE.test(text) || WHERE_RE.test(text)) return true;
  const said = text.match(STANDING_RE);
  return !!said && homeMarket(countryNamed(said[1].replace(/\s+(?:now|these days|actually)$/, '').trim())) !== undefined;
}

/** A zone or city word of any country with several zones. */
const zoneAnywhere = (word: string): boolean => HOME_MARKETS.some((x) => zoneNamed(x.code, word) !== undefined);

/**
 * Search is on and covers that country (search/offers.ts isSupportedMarket, with the country's own currency). The wide list (Canada, the
 * US, the euro countries...) is the one search uses with HOME_COUNTRY_ENABLED=1; without `wide` every country but the UK read as "can't
 * search shops there yet" while the search itself ran there (Terra live test, 17 Nov 2026).
 */
function searchable(m: HomeMarket, env: Env): boolean {
  return searchOn(env) && isSupportedMarket(m.code, marketCurrency(m.code) ?? '', homeCountryOn(env));
}

/** Lower case, punctuation off, a greeting or "actually" in front and a "thanks" behind dropped. */
function cleaned(raw: string): string {
  let t = normaliseText(raw);
  for (let i = 0; i < 3; i++) {
    const before = t;
    t = t.replace(/^(?:hey|hi|hello|so|well|um|erm|stash|actually|oh)\s+/, '').replace(/\s+(?:thanks|thank you|thx|ta|mate|please|pls)$/, '').trim();
    if (t === before) break;
  }
  return t;
}

// ---------------------------------------------------------------------------
// Every country's English name (for the honest line about one Stash has no row for)
// ---------------------------------------------------------------------------

const plain = (s: string): string =>
  s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^the /, '');

let WORLD: Map<string, string> | null = null;

/**
 * A real country NAME on its own ('peru' -> 'Peru'), from the runtime's own region names (Intl.DisplayNames), or undefined. Only used to
 * tell a country Stash has no row for from a city or any other words, so a city is never answered as a country. Without the runtime's
 * names (a build with no ICU data) it is always undefined: such a place falls through to the usual routing, as a city does.
 */
function worldCountry(text: string): string | undefined {
  if (!WORLD) {
    WORLD = new Map();
    try {
      const names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
      const A = 'A'.charCodeAt(0);
      for (let i = 0; i < 26; i++) {
        for (let j = 0; j < 26; j++) {
          const code = String.fromCharCode(A + i, A + j);
          const name = names.of(code);
          if (!name || name === code || /\b(?:unknown|outlying|union|nations|pseudo|eurozone|world)\b/i.test(name)) continue;
          WORLD.set(plain(name), name);
          // "Myanmar (Burma)" is also "Myanmar"; "Congo - Kinshasa" is also "Congo - Kinshasa" only (no guess at which Congo).
          const short = name.replace(/\s*\(.*\)$/, '');
          if (short !== name && !WORLD.has(plain(short))) WORLD.set(plain(short), short);
        }
      }
    } catch {
      /* no region names in this runtime: nothing is recognised */
    }
  }
  const t = plain(text);
  return t ? WORLD.get(t) : undefined;
}

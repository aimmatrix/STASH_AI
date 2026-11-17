// Where the person lives: the one question, its answer, and the things they can say about it at any time. HOME_COUNTRY_ENABLED=1
// only (features.ts homeCountryOn): with the flag unset both entries here return at once (null / false) and nothing is asked or kept.
//
// The table of places and what the bank says about the country live in bank/markets.ts. What is kept is profile.homeCountry (and
// homeCountryAt). It decides only where Stash searches (brain/findTurn.ts): never profile.country, the currency, the time zone, the bank
// provider or the price, and nothing in billing, analytics or the scheduler reads it.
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
import { featureOn, homeCountryOn } from '../features';
import { bankCountryOf, countryNamed, homeCountryKnown, homeMarket, marketCurrency, type HomeMarket } from '../bank/markets';
import { banksOf } from '../bank/banks';
import { isSupportedMarket } from '../search/offers';
import { forgetAllWaiting, recordAsk, shouldAsk } from './knowledge';
import { normaliseText } from './rules';
import * as copy from '../copy/home';

type Env = Record<string, string | undefined>;

/** The ask-once ledger key of the one question. */
export const HOME_ASK_KEY = 'home:country';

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

  const waiting = homeWaiting(state, ctx.now);
  if (waiting) {
    if (await answer(state, text, waiting, ctx, env)) return true;
    // Anything else: the question lapses (never asked again: the ledger entry stays) and the text is routed as usual below.
    recordAsk(state, HOME_ASK_KEY, 'ignored', ctx.now);
  }

  if (linking(state) || ctx.busy) return false;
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

async function answer(state: UserState, text: string, waiting: 'ask' | 'which', ctx: HomeCtx, env: Env): Promise<boolean> {
  if (waiting === 'ask' && YES_RE.test(text)) {
    const m = homeMarket(bankCountryOf(state));
    if (!m) return false;
    save(state, m, ctx.now);
    await ctx.say('reply', copy.homeSaved(m, { how: 'yes', searchable: searchable(m, env), searchOn: searchOn(env) }));
    return true;
  }
  if (NO_RE.test(text)) {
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
    save(state, m, ctx.now);
    await ctx.say('reply', copy.homeSaved(m, { how: 'named', searchable: searchable(m, env), searchOn: searchOn(env) }));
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

function save(state: UserState, m: HomeMarket, now: Date): void {
  state.profile.homeCountry = m.code;
  state.profile.homeCountryAt = now.toISOString();
  // The question is settled however it was answered (a statement out of the blue answers it too, so it is never asked after).
  if ((state.asked ?? []).some((e) => e.key === HOME_ASK_KEY && !e.outcome)) recordAsk(state, HOME_ASK_KEY, 'answered', now);
}

/** Search is on and covers that country (search/offers.ts isSupportedMarket, with the country's own currency). */
function searchable(m: HomeMarket, env: Env): boolean {
  return searchOn(env) && isSupportedMarket(m.code, marketCurrency(m.code) ?? '');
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

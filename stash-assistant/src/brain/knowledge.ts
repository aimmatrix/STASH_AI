// What Stash knows about the person beyond plans and facts (task 9.3): loyalty cards, the shops they usually use, their usual
// basket at a shop, the people they split with, what they told Stash to stop asking about, and who is at home. Plus the ask-once
// ledger every new question of run 7 goes through.
//
//   "I've got a Clubcard"          -> loyalty clubcard: has
//   "I don't have a Nectar card"   -> loyalty nectar: has_not
//   "I usually shop at Aldi"       -> usual_shop ALDI
//   "stop asking about Tesco"      -> no_ask TESCO (and any waiting Tesco question is closed as declined)
//   "you can ask about Tesco again" -> the Tesco stop is lifted (run 8, question 121): its old declines and ignores no longer count
//   "it's just me"                 -> household just_me
//
// Deterministic on purpose, the same style as memory.ts: rules only, no model call, and it can only ever store what these
// patterns name. Each pattern matches a WHOLE clause, so any extra word (a hedge, someone else, the past, a question) means
// nothing is saved. There is no pattern for health, religion, diet or relationships (PLAN.md 8.4), and none can be added through
// this file's capture: `usual_basket` and `contact` are written only by later tasks through their setters (10.x, 11.x).
//
// FAIL-SAFE (a user's sentence): when a clause is not exactly one of the statements below, save nothing. A missed statement
// costs one question later (asked once, through the ledger); a wrong one would show the wrong price or skip a question for good.
//
// Gate: everything here runs only when `knowledgeOn()` (BASKETS_ENABLED or SPLIT_ENABLED is '1'). With every flag unset the
// router never calls into this file, so the service is byte-identical to before the task.
import type { IsoTime, KnowledgeItem, KnowledgeKind, LoyaltyScheme, PayeeDetails, Question, UserState } from '../types';
import { featureOn } from '../features';
import { shopKeyOf, shopLabel } from '../prices/book';
import { normaliseText } from './rules';
import { stampPayeeSet } from '../lock/payeeSet';
import { endPayProfile } from '../request/token';

type Env = Record<string, string | undefined>;

/** Knowledge and the ledger are on when either feature that needs them is on. Off unless a value is exactly '1'. */
export function knowledgeOn(env: Env = process.env): boolean {
  return featureOn(env, 'BASKETS_ENABLED') || featureOn(env, 'SPLIT_ENABLED');
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export function knowledgeOf(state: UserState): KnowledgeItem[] {
  if (!Array.isArray(state.knowledge)) state.knowledge = [];
  return state.knowledge;
}

/** Active items, oldest first, optionally of one kind. A forgotten item is never shown or used. */
export function activeKnowledge(state: UserState, kind?: KnowledgeKind): KnowledgeItem[] {
  return (state.knowledge ?? []).filter((k) => k.status === 'active' && (kind === undefined || k.kind === kind));
}

/** The active item of this kind and key, if any. Keys compare without case ('TESCO' is 'tesco'). */
export function getKnowledge(state: UserState, kind: KnowledgeKind, key: string): KnowledgeItem | undefined {
  const k = key.toLowerCase();
  return activeKnowledge(state, kind).find((x) => x.key.toLowerCase() === k);
}

let seq = 0;
function newId(now: Date): string {
  seq = (seq + 1) % 1_000_000;
  return `k_${now.getTime().toString(36)}_${seq.toString(36)}`;
}

/**
 * Saves one item: the active item with the same kind and key is replaced in place (its value, source and time), so there is never
 * more than one active item per kind and key. Returns the active item.
 */
export function setKnowledge(
  state: UserState, item: { kind: KnowledgeKind; key: string; value: string; source: KnowledgeItem['source'] }, now: Date,
): KnowledgeItem {
  const list = knowledgeOf(state);
  const at: IsoTime = now.toISOString();
  const existing = getKnowledge(state, item.kind, item.key);
  if (existing) {
    existing.value = item.value;
    existing.source = item.source;
    existing.at = at;
    return existing;
  }
  const saved: KnowledgeItem = { id: newId(now), kind: item.kind, key: item.key, value: item.value, source: item.source, at, status: 'active' };
  list.push(saved);
  return saved;
}

/** Marks the active item forgotten. True when there was one. */
export function forgetKnowledge(state: UserState, kind: KnowledgeKind, key: string, now: Date): boolean {
  const hit = getKnowledge(state, kind, key);
  if (!hit) return false;
  hit.status = 'forgotten';
  hit.at = now.toISOString();
  return true;
}

// ---- loyalty -------------------------------------------------------------------------------------------------------------------

export const LOYALTY_SCHEMES: readonly LoyaltyScheme[] = ['clubcard', 'nectar', 'more', 'lidl_plus', 'asda_rewards'];

/** How each scheme reads in a reply. */
export const LOYALTY_NAME: Record<LoyaltyScheme, string> = {
  clubcard: 'Clubcard', nectar: 'Nectar card', more: 'More card', lidl_plus: 'Lidl Plus', asda_rewards: 'Asda Rewards',
};

/** The shop each scheme belongs to, as its price-book shop key ("stop asking about Tesco" also stops "Do you have a Clubcard?"). */
export const LOYALTY_SHOP: Record<LoyaltyScheme, string> = {
  clubcard: 'TESCO', nectar: 'SAINSBURYS', more: 'MORRISONS', lidl_plus: 'LIDL', asda_rewards: 'ASDA',
};

export type LoyaltyValue = 'has' | 'has_not';

/** 'has', 'has_not', or undefined when Stash does not know (then the one question may be asked, through the ledger). */
export function loyaltyOf(state: UserState, scheme: LoyaltyScheme): LoyaltyValue | undefined {
  const v = getKnowledge(state, 'loyalty', scheme)?.value;
  return v === 'has' || v === 'has_not' ? v : undefined;
}

export function setLoyalty(state: UserState, scheme: LoyaltyScheme, value: LoyaltyValue, source: KnowledgeItem['source'], now: Date): KnowledgeItem {
  return setKnowledge(state, { kind: 'loyalty', key: scheme, value, source }, now);
}

// ---- usual shops and baskets -----------------------------------------------------------------------------------------------------

/** The shop keys the person said they usually use, oldest first. */
export function usualShops(state: UserState): string[] {
  return activeKnowledge(state, 'usual_shop').map((k) => k.key);
}

/** Saved by task 10.x from the person's baskets. `items` are short item words; kept comma separated, at most USUAL_BASKET_MAX. */
export const USUAL_BASKET_MAX = 12;
export function setUsualBasket(state: UserState, shopKey: string, items: string[], source: KnowledgeItem['source'], now: Date): KnowledgeItem | null {
  const clean = items.map((i) => i.replace(/[,\n]+/g, ' ').replace(/\s+/g, ' ').trim()).filter((i) => i.length > 0 && i.length <= 40).slice(0, USUAL_BASKET_MAX);
  if (clean.length === 0) return null;
  return setKnowledge(state, { kind: 'usual_basket', key: shopKey, value: clean.join(', '), source }, now);
}
export function usualBasket(state: UserState, shopKey: string): string[] | null {
  const v = getKnowledge(state, 'usual_basket', shopKey)?.value;
  return v ? v.split(', ').filter(Boolean) : null;
}

// ---- contacts (task 11.x writes them) ------------------------------------------------------------------------------------------

/**
 * A person the user split with: key their FIRST name lower-cased (never a surname), value the id of the last split with them.
 * Never sent to a model (knowledgeLinesForPrompt leaves contacts out). A name with anything but letters, an apostrophe or a hyphen
 * is refused (null).
 */
export function setContact(state: UserState, firstName: string, splitId: string, now: Date): KnowledgeItem | null {
  const first = firstName.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  if (!/^\p{L}[\p{L}'-]{0,29}$/u.test(first)) return null;
  return setKnowledge(state, { kind: 'contact', key: first, value: splitId, source: 'said' }, now);
}
export function contactSplit(state: UserState, firstName: string): string | null {
  const first = firstName.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  return getKnowledge(state, 'contact', first)?.value ?? null;
}

// ---- payer aliases (run 8 task 17.1) -------------------------------------------------------------------------------------------

/**
 * "Max pays as A SMITH": a yes to "£30 came in from A SMITH. Is this from Max?" (brain/splitPaid.ts). Key the payer's bank name as
 * engine/splitMatch.ts normalPayer gives it, lower-cased; value the friend's first name, lower-cased. One payer name is one friend (a
 * later yes for someone else replaces it). PRIVACY: a bank name can carry a surname, so it is never sent to a model
 * (knowledgeLinesForPrompt leaves it out) and never shown in "what do you remember"; "forget Max" and "forget everything" remove it.
 */
export function setPayerAlias(state: UserState, payerKey: string, firstName: string, now: Date, from: string): KnowledgeItem | null {
  const first = firstName.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  const key = payerKey.trim().toLowerCase();
  if (!key || !/^\p{L}[\p{L}'-]{0,29}$/u.test(first)) return null;
  const existing = getKnowledge(state, 'payer_alias', key);
  if (existing && existing.value === first) return existing; // already known: this answer saved nothing (an undo of it forgets nothing)
  const saved = setKnowledge(state, { kind: 'payer_alias', key, value: first, source: 'answer' }, now);
  saved.from = from;
  return saved;
}

/** The bank names confirmed for a friend (normalPayer form, upper case). */
export function payerAliasesFor(state: UserState, firstName: string): string[] {
  const first = firstName.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
  return activeKnowledge(state, 'payer_alias').filter((k) => k.value === first).map((k) => k.key.toUpperCase());
}

/** An undo of the yes that saved it (review finding 3): forgotten only when THAT answer saved it (`from` is its question's key). */
export function forgetPayerAlias(state: UserState, payerKey: string, from: string, now: Date): boolean {
  const hit = getKnowledge(state, 'payer_alias', payerKey.trim());
  if (!hit || hit.from !== from) return false;
  return forgetKnowledge(state, 'payer_alias', payerKey.trim(), now);
}

// ---- no_ask and household ------------------------------------------------------------------------------------------------------

/** "Stop asking about …": key a shop key ('TESCO'), a loyalty scheme ('clubcard') or a topic ('basket', 'loyalty'). */
export function setNoAsk(state: UserState, key: string, now: Date): KnowledgeItem {
  return setKnowledge(state, { kind: 'no_ask', key, value: '', source: 'said' }, now);
}

/**
 * Run 8, question 121: "you can ask about Tesco again" lifts the stop. The no_ask item is kept, marked forgotten, so its time says when
 * the stop was lifted (shouldAsk then no longer counts the declines and ignores from before it). With no stop saved, a forgotten
 * marker is still written: the person asked for that shop's questions again, so an earlier "no" to one no longer stops them.
 */
export function reopenAsk(state: UserState, key: string, now: Date): void {
  const at = now.toISOString();
  const k = key.toLowerCase();
  const hit = getKnowledge(state, 'no_ask', key)
    ?? knowledgeOf(state).find((x) => x.kind === 'no_ask' && x.status === 'forgotten' && x.key.toLowerCase() === k);
  if (hit) { hit.status = 'forgotten'; hit.at = at; return; }
  knowledgeOf(state).push({ id: newId(now), kind: 'no_ask', key, value: '', source: 'said', at, status: 'forgotten' });
}

/** A stop that is still on, with how a reply names it. */
export interface StillStopped { key: string; label: string }

/**
 * Run 8 review (finding 1): the stops still on that keep some of the questions a lifted stop on `key` was about. "stop asking about my
 * shopping" still keeps Tesco's basket questions after "you can ask about Tesco again"; "stop asking about loyalty cards" still keeps
 * the Clubcard question after "you can ask about my Clubcard again". Lifting one stop never lifts another (FAIL-SAFE, a question: a
 * doubt costs a question not asked), so the reply says which stops stay on instead of promising questions that will not come.
 * Each question `key` was about is a ledger key (probe) checked against every other active stop exactly as isNoAsk checks it.
 */
export function stillStoppedFor(state: UserState, key: string): StillStopped[] {
  const k = key.toLowerCase();
  const others = activeKnowledge(state, 'no_ask').filter((x) => x.key.toLowerCase() !== k);
  const isScheme = (w: string): boolean => (LOYALTY_SCHEMES as readonly string[]).includes(w);
  let probes: string[];
  if (k === 'basket') {
    // Every shop's basket questions: a shop stop still keeps its own.
    probes = others.map((x) => x.key.toLowerCase()).filter((w) => w !== 'basket' && w !== 'loyalty' && !isScheme(w)).map((w) => `basket:${w}`);
  } else if (k === 'loyalty') {
    probes = LOYALTY_SCHEMES.map((s) => `loyalty:${s}`);
  } else if (isScheme(k)) {
    probes = [`loyalty:${k}`];
  } else {
    const scheme = LOYALTY_SCHEMES.find((s) => LOYALTY_SHOP[s].toLowerCase() === k);
    probes = [`basket:${k}`, ...(scheme ? [`loyalty:${scheme}`] : [])];
  }
  const words = probes.map(stopWordsFor);
  return others.filter((x) => words.some((w) => w.has(x.key.toLowerCase()))).map((x) => ({ key: x.key, label: noAskLabel(x.key) }));
}

export type Household = 'just_me' | 'two' | 'three' | 'four' | 'five' | 'six';
export function householdOf(state: UserState): Household | undefined {
  return getKnowledge(state, 'household', 'household')?.value as Household | undefined;
}

// ---------------------------------------------------------------------------
// The ask-once ledger
// ---------------------------------------------------------------------------
//
// Every new question in run 7 goes through it. A key names one question: 'loyalty:clubcard', 'basket:tesco:2026-11-12',
// 'find:air fryer'. Keys are lower case; segments are split by ':'. A later task:
//   1. before asking:   shouldAsk(state, key, now, { family })   (family: the prefix ignores and declines are counted under,
//                       e.g. 'basket:tesco' for every Tesco basket question; default the key itself)
//   2. when it asks:    recordAsk(state, key, 'asked', now)
//   3. when it closes:  settleAsk(state, key, 'answered' | 'declined' | 'ignored', now)
// An entry still waiting after ASK_IGNORED_AFTER_MS counts as ignored without anyone settling it.

/** A question ignored this many times (in its family) is never asked again. */
export const IGNORES_TO_STOP = 2;
/** A question still waiting this long counts as ignored (the same 24 hours after which context.ts skips an old question). */
export const ASK_IGNORED_AFTER_MS = 24 * 60 * 60 * 1000;

export type AskOutcome = 'answered' | 'declined' | 'ignored';

const lowerKey = (k: string): string => k.trim().toLowerCase();
const inFamily = (key: string, family: string): boolean => key === family || key.startsWith(`${family}:`);

function askedOf(state: UserState): NonNullable<UserState['asked']> {
  if (!Array.isArray(state.asked)) state.asked = [];
  return state.asked;
}

/** An entry's outcome as of `now`: a waiting entry older than ASK_IGNORED_AFTER_MS is 'ignored'; a younger one is 'waiting'. */
function outcomeAt(e: { at: IsoTime; outcome?: AskOutcome }, now: Date): AskOutcome | 'waiting' {
  if (e.outcome) return e.outcome;
  const t = Date.parse(e.at);
  return Number.isFinite(t) && now.getTime() - t > ASK_IGNORED_AFTER_MS ? 'ignored' : 'waiting';
}

/**
 * The ledger key's segments the person told Stash to stop asking about: the whole key, its topic ('basket'), any later segment
 * ('tesco'), and for a loyalty scheme its shop ('loyalty:clubcard' -> 'tesco').
 */
function stopWordsFor(key: string): Set<string> {
  const parts = key.split(':').filter(Boolean);
  const out = new Set<string>([key, ...parts]);
  if (parts[0] === 'loyalty' && parts[1] && (LOYALTY_SCHEMES as readonly string[]).includes(parts[1])) {
    out.add(LOYALTY_SHOP[parts[1] as LoyaltyScheme].toLowerCase());
  }
  return out;
}

/** True when an active no_ask item covers this key ("stop asking about Tesco" covers 'basket:tesco:…' and 'loyalty:clubcard'). */
export function isNoAsk(state: UserState, key: string): boolean {
  const words = stopWordsFor(lowerKey(key));
  return activeKnowledge(state, 'no_ask').some((k) => words.has(k.key.toLowerCase()));
}

/**
 * Run 8, question 121: when the person last said "you can ask about …again" for a stop that covers this key, in ms (-Infinity: never).
 * The lifted stop is kept as a forgotten no_ask item (reopenAsk), so its time is the moment the stop was lifted.
 */
function reopenedAt(state: UserState, key: string): number {
  const words = stopWordsFor(key);
  let at = -Infinity;
  for (const k of state.knowledge ?? []) {
    if (k.kind !== 'no_ask' || k.status !== 'forgotten' || !words.has(k.key.toLowerCase())) continue;
    const t = Date.parse(k.at);
    if (Number.isFinite(t) && t > at) at = t;
  }
  return at;
}

/**
 * May Stash ask this question now? FAIL-SAFE (a question): false whenever any of these holds, so a doubt costs a question not
 * asked, never a question asked twice:
 *  - a no_ask covers it;
 *  - this exact key was answered or declined (never asked again);
 *  - anything in its family was declined;
 *  - its family was ignored IGNORES_TO_STOP times since its last answer (a waiting entry older than ASK_IGNORED_AFTER_MS counts as
 *    ignored; run 8, question 123: an answer sets the count back to 0);
 *  - it is waiting for an answer right now;
 *  - `minGapMs` is set and the family was asked less than that long ago (a later task's own spacing, e.g. 14 days a shop).
 * Run 8, question 121: declines and ignores from before the person said "you can ask about Tesco again" (for a stop covering this
 * key) no longer count. An answer still does: an answered question is never asked again.
 */
export function shouldAsk(state: UserState, key: string, now: Date, o: { family?: string; minGapMs?: number } = {}): boolean {
  const k = lowerKey(key);
  if (!k) return false;
  const family = lowerKey(o.family ?? k);
  if (isNoAsk(state, k)) return false;
  const reopened = reopenedAt(state, k);
  let ignored = 0;
  let lastAt = -Infinity;
  for (const e of state.asked ?? []) {
    const ek = lowerKey(e.key);
    const outcome = outcomeAt(e, now);
    const t = Date.parse(e.at);
    const lifted = Number.isFinite(t) && t <= reopened && (outcome === 'declined' || outcome === 'ignored');
    if (ek === k && (outcome === 'answered' || outcome === 'waiting' || (outcome === 'declined' && !lifted))) return false;
    if (!inFamily(ek, family)) continue;
    if (outcome === 'declined' && !lifted) return false;
    if (outcome === 'ignored' && !lifted) ignored += 1;
    if (outcome === 'answered') ignored = 0;
    if (Number.isFinite(t) && t > lastAt) lastAt = t;
  }
  if (ignored >= IGNORES_TO_STOP) return false;
  if (o.minGapMs !== undefined && now.getTime() - lastAt < o.minGapMs) return false;
  return true;
}

/**
 * Records a question. 'asked': Stash has just asked it (a waiting entry is added; one already waiting for the key is left as it is).
 * An outcome: the waiting entry for the key is closed with it, or, when none is waiting, a closed entry is added (an answer that came
 * another way, say a receipt answering a basket question, still counts).
 */
export function recordAsk(state: UserState, key: string, outcome: AskOutcome | 'asked', now: Date): void {
  const k = lowerKey(key);
  if (!k) return;
  const list = askedOf(state);
  const at = now.toISOString();
  const waiting = [...list].reverse().find((e) => lowerKey(e.key) === k && !e.outcome);
  if (outcome === 'asked') {
    if (waiting && outcomeAt(waiting, now) === 'waiting') return;
    if (waiting) waiting.outcome = 'ignored'; // the old one ran out unanswered: it stays counted
    list.push({ key: k, at });
    return;
  }
  if (waiting) {
    waiting.outcome = outcome;
    return;
  }
  list.push({ key: k, at, outcome });
}

/** The helper later tasks call when a question they asked was answered, declined or ignored. Same as recordAsk with an outcome. */
export function settleAsk(state: UserState, key: string, outcome: AskOutcome, now: Date): void {
  recordAsk(state, key, outcome, now);
}

/**
 * True when a basket question (task 10.2) is one a no_ask covers: its subject is its ledger key ('basket:tesco:2026-11-12'), so
 * "stop asking about Tesco" and "stop asking about my shopping" both cover it. Any other kind of question: false.
 */
export function noAskCoversQuestion(state: UserState, q: Question): boolean {
  return q.kind === 'basket' && isNoAsk(state, q.subjectId);
}

/**
 * Closes every waiting question a no_ask now covers, as declined (the person said stop): its ledger entries, and (task 10.2) every
 * queued or asked basket question it covers, which is marked skipped at once so no later message can carry it. A queued one keeps
 * no askedAt (it was never asked); an asked one with no ledger entry yet gets a declined one, so it is never counted as ignored.
 */
function declineCovered(state: UserState, now: Date): void {
  for (const e of state.asked ?? []) if (!e.outcome && isNoAsk(state, e.key)) e.outcome = 'declined';
  for (const q of state.questions ?? []) {
    if ((q.status !== 'queued' && q.status !== 'asked') || !noAskCoversQuestion(state, q)) continue;
    const key = lowerKey(q.subjectId);
    if (q.status === 'asked' && q.askedAt && !askedOf(state).some((e) => lowerKey(e.key) === key)) {
      askedOf(state).push({ key, at: q.askedAt, outcome: 'declined' });
    }
    q.status = 'skipped';
    q.answeredAt = now.toISOString();
    if (state.flow?.type === 'free_text_answer' && state.flow.questionId === q.id) state.flow = undefined;
  }
}

// ---------------------------------------------------------------------------
// Capture (rules only)
// ---------------------------------------------------------------------------

/** Shops a person may name, spoken forms first, each with the canonical name the price book keys it from (prices/book.ts shopKeyOf). */
const SHOP_WORDS: { re: string; name: string }[] = [
  { re: "tesco(?:'?s)?", name: 'Tesco' },
  { re: "sainsbury(?:'?s)?|sainsburies", name: "Sainsbury's" },
  { re: 'asda', name: 'Asda' },
  { re: 'aldi', name: 'Aldi' },
  { re: 'lidl', name: 'Lidl' },
  { re: "morrisons?|morrison's", name: 'Morrisons' },
  { re: 'waitrose', name: 'Waitrose' },
  { re: 'co-?op|the co-?op', name: 'Co-op' },
  { re: 'iceland', name: 'Iceland' },
  { re: 'm&s|m & s|marks and spencer|marks & spencer|marks', name: 'M&S' },
  { re: 'ocado', name: 'Ocado' },
  { re: 'shoprite', name: 'Shoprite' },
  { re: 'spar', name: 'Spar' },
  { re: 'justrite', name: 'Justrite' },
  { re: 'ebeano', name: 'Ebeano' },
  { re: 'market square', name: 'Market Square' },
];
const SHOP_RE = `(?:${SHOP_WORDS.map((s) => s.re).join('|')})`;

/** The price-book shop key for a spoken shop word, or null when it is not one of SHOP_WORDS. */
export function shopKeyFromWords(words: string): string | null {
  const w = words.trim().replace(/^the\s+/, '');
  for (const s of SHOP_WORDS) {
    if (new RegExp(`^(?:${s.re})$`).test(w)) return shopKeyOf(s.name);
  }
  return null;
}

const SCHEME_WORDS: { re: string; scheme: LoyaltyScheme }[] = [
  { re: '(?:tesco(?:\'?s)? )?club ?card', scheme: 'clubcard' },
  { re: '(?:sainsbury(?:\'?s)? )?nectar(?: card| points| app)?', scheme: 'nectar' },
  { re: "(?:morrisons? )?more card|morrisons more|my morrisons(?: card)?", scheme: 'more' },
  { re: 'lidl plus(?: app)?', scheme: 'lidl_plus' },
  { re: 'asda rewards?(?: app)?', scheme: 'asda_rewards' },
];
const SCHEME_RE = `(?:${SCHEME_WORDS.map((s) => s.re).join('|')})`;

function schemeFromWords(words: string): LoyaltyScheme | null {
  const w = words.trim();
  for (const s of SCHEME_WORDS) if (new RegExp(`^(?:${s.re})(?: card| app)?$`).test(w)) return s.scheme;
  return null;
}

const ARTICLE = '(?:a |an |the |my |one |any )?';
const TAIL = '(?: (?:too|as well|btw|fyi|now|already|yeah|thanks|thank you|mate|ta))*';
/** "I've got a Clubcard", "I have a Nectar card", "got a Clubcard", "I use Lidl Plus", "yes I've got a Clubcard". */
const HAS_RE = new RegExp(
  `^(?:(?:yes|yeah|yep|yup|ya|ye|ah|oh|btw|fyi|also) )*(?:i(?:'ve| have)? got|ive got|i have|i do have|got|i use|i've|ive|i'm on|im on|i'm with|im with)`
  + ` ${ARTICLE}(${SCHEME_RE}(?: card| app)?)${TAIL}$`,
);
/** "I don't have a Nectar card", "I haven't got a Clubcard", "no Clubcard", "I'm not on Lidl Plus". */
const HAS_NOT_RE = new RegExp(
  `^(?:(?:no|nope|nah|btw|fyi|also) )*(?:i (?:don't|dont|do not) (?:have|use|own|got)|i (?:haven't|havent|have not) got|i've not got|ive not got|i've never had|ive never had`
  + `|i (?:have|got) no|i've got no|ive got no|i'm not on|im not on|i'm not with|im not with|no) ${ARTICLE}(${SCHEME_RE}(?: card| app)?)${TAIL}$`,
);
/** "I usually shop at Aldi", "I mostly go to Lidl", "I do my weekly shop at Tesco", "Aldi is my usual shop". */
const SHOP_LIST = `(${SHOP_RE}(?:(?:,| and| or|, and) ${SHOP_RE})*)`;
const USUAL_RE = [
  new RegExp(`^(?:i )?(?:usually|normally|mostly|always|generally|tend to|mainly) (?:shop|go|do (?:my|the) (?:\\w+ )?(?:shop|shopping)|get (?:my|the) (?:\\w+ )?(?:shop|shopping)) (?:at|in|to|from) ${SHOP_LIST}${TAIL}$`),
  new RegExp(`^(?:i )?do (?:my|the|our) (?:weekly |big |food |main |grocery )?(?:shop|shopping|food shop) (?:at|in) ${SHOP_LIST}${TAIL}$`),
  new RegExp(`^(?:my )?(?:usual|regular|main|go-to) (?:shop|supermarket) is ${SHOP_LIST}${TAIL}$`),
  new RegExp(`^${SHOP_LIST} (?:is|are) my (?:usual|regular|main|go-to) (?:shop|shops|supermarket|supermarkets)${TAIL}$`),
];
/** "stop asking about Tesco", "don't ask me about my shopping", "no more questions about Clubcard". */
const NO_ASK_RE = /^(?:(?:please|pls|plz|ok|okay|can you|could you) )*(?:stop|quit|don't|dont|do not|never) (?:asking|ask) (?:me )?(?:about|re) (?:my |the )?(.+?)(?: (?:anymore|any more|again|please|pls|plz|thanks|thank you|ta|mate))*$|^no more questions (?:about|on) (?:my |the )?(.+?)(?: (?:please|pls|thanks))*$/;
/** The start of a "stop asking about …" sentence (NO_ASK_RE's lead), for clausesOf. */
const NO_ASK_LEAD = /^(?:(?:please|pls|plz|ok|okay|can you|could you) )*(?:(?:stop|quit|don't|dont|do not|never) (?:asking|ask) (?:me )?(?:about|re)|no more questions (?:about|on)) /;
/**
 * Run 8, question 121: "you can ask about Tesco again", "ask me about Tesco again", "start asking about Tesco", "feel free to ask me
 * about my Clubcard again". The plain "ask me about …" form needs "again" (without it, it is a request, not a lifted stop).
 */
const ASK_AGAIN_LEAD_SRC = "(?:(?:ok|okay|actually|fine|yes|yeah|please|pls|plz) )*(?:(?:you can|you may|feel free to|go ahead and|its fine to|it's fine to)(?: start)? (?:ask|asking)|(?:start|resume) asking)";
const ASK_AGAIN_TAIL = "(?: (?:again|now|please|pls|plz|thanks|thank you|ta|mate|if you like|if you want))*";
const ASK_AGAIN_RE = new RegExp(`^${ASK_AGAIN_LEAD_SRC} (?:me )?(?:about|re) (?:my |the )?(.+?)${ASK_AGAIN_TAIL}$`);
const ASK_AGAIN_PLAIN_RE = new RegExp(`^(?:(?:ok|okay|actually|fine|yes|yeah|please|pls|plz) )*ask (?:me )?(?:about|re) (?:my |the )?(.+?) again${ASK_AGAIN_TAIL}$`);
/** The start of an "ask about … again" sentence, for clausesOf (its list of targets stays in one clause, as a stop's does). */
const ASK_AGAIN_LEAD = new RegExp(`^(?:${ASK_AGAIN_LEAD_SRC}|(?:(?:ok|okay|actually|fine|yes|yeah|please|pls|plz) )*ask) (?:me )?(?:about|re) `);
/** What may follow "and" inside a "stop asking about" list: another target (a shop, a scheme, the shopping or loyalty topic). */
const NO_ASK_TARGET_AHEAD = `(?:(?:my|the) )?(?:${SHOP_RE}|spencer|${SCHEME_RE}|shop|shopping|food|weekly|groceries|grocery|baskets?|what i|receipts?|loyalty|cards?|points|rewards?)`;
const BASKET_TOPIC = /^(?:shopping|shop|food shop|weekly shop|groceries|grocery|food shopping|baskets?|what i buy|what i bought|what i get|receipts?)$/;
const LOYALTY_TOPIC = /^(?:loyalty cards?|loyalty|cards?|points cards?|reward cards?|rewards cards?)$/;
/** "it's just me", "I live alone", "it's just the two of us", "we're a family of four". */
const NUMBER_WORD: Record<string, Exclude<Household, 'just_me'>> = {
  two: 'two', '2': 'two', three: 'three', '3': 'three', four: 'four', '4': 'four', five: 'five', '5': 'five', six: 'six', '6': 'six',
};
const HOUSEHOLD_ALONE = /^(?:(?:it's|its|it is) (?:just|only) me(?: at home| here| in the house| in my house| in my flat)?|i live (?:alone|on my own|by myself)|just me at home|i'm on my own at home|im on my own at home)$/;
/** "it's (just) the four of us", "there are two of us" (optionally "at home"): read only when the text has no amount (readKnowledge). */
const HOUSEHOLD_OF_US = /^(?:(?:it's|its|it is) (?:just )?the (two|three|four|five|six|2|3|4|5|6) of us|there(?:'s| is| are|'re) (two|three|four|five|six|2|3|4|5|6) of us)( at home)?$/;
/** "we're a family of four", "household of 3", "we're a two person household". */
const HOUSEHOLD_FAMILY = /^(?:(?:we're|were|we are) a (?:family|household) of (two|three|four|five|six|2|3|4|5|6)|(?:a )?(?:family|household) of (two|three|four|five|six|2|3|4|5|6)|we're a (two|three|four|five|six|2|3|4|5|6) person household)$/;
/**
 * Money or another number anywhere in the text, apart from the household count itself. FAIL-SAFE (a user's sentence): "there are 4 of
 * us. dinner was 80" is most likely about the bill, so "N of us" saves nothing then, unless it says "at home".
 */
function moneyInText(raw: string): boolean {
  const t = normaliseText(String(raw ?? '')).replace(/\b[2-6] of us\b/g, ' ');
  return /\d|[£₦$€]|\b(?:quid|pounds?|naira|bucks|grand)\b/.test(t);
}

/** Filler a clause may be on its own without stopping a text from being "only knowledge". */
const FILLER = /^(?:btw|fyi|ok|okay|also|oh|ah|and|so|yes|yeah|yep|thanks|thank you|ta|cheers|just so you know|for info)?$/;

export type KnowledgeFind =
  | { kind: 'loyalty'; scheme: LoyaltyScheme; value: LoyaltyValue }
  | { kind: 'usual_shop'; shopKey: string }
  | { kind: 'no_ask'; key: string; label: string }
  /**
   * Run 8, question 121: "you can ask about Tesco again" (the same targets as a stop). `stillStopped` (set by captureKnowledge once
   * the stop is lifted): other stops still on that keep some of these questions ("stop asking about my shopping"), so the reply says so.
   */
  | { kind: 'ask_again'; key: string; label: string; stillStopped?: StillStopped[] }
  | { kind: 'household'; value: Household };

/**
 * The clauses of a text: sentences (split at . ? ! ; and new lines), each split again at commas and at "but", "though", "then", and
 * at "and" unless a shop name follows ("Aldi and Lidl" stays one list). A clause from a sentence that ended in '?' is a question
 * (normaliseText drops the mark). `whole`: the clause is its whole sentence (nothing joined to it by a comma or a connector).
 */
function clausesOf(raw: string): { text: string; question: boolean; whole: boolean }[] {
  const typed = String(raw ?? '').slice(0, 400).replace(/lidl\s*\+/gi, 'lidl plus');
  const out: { text: string; question: boolean; whole: boolean }[] = [];
  for (const sentence of typed.match(/[^.?!;\n]+[.?!;\n]*/g) ?? []) {
    const question = /\?/.test(sentence);
    // Run 7 tester N1: a "stop asking about Tesco, Aldi and my Clubcard" sentence keeps its list in one clause (commas and "and"
    // join its targets); it is still split at "but", "though", "then".
    const lead = normaliseText(sentence);
    const stopList = NO_ASK_LEAD.test(lead) || ASK_AGAIN_LEAD.test(lead);
    const pieces = sentence.split(',');
    if (stopList) {
      // A comma piece that is only more targets ("…about Tesco, Aldi and Lidl") joins the list; any other ("…, I've got a Clubcard")
      // stays its own clause, as before.
      for (let i = pieces.length - 1; i > 0; i -= 1) {
        if (onlyTargets(normaliseText(pieces[i]))) { pieces[i - 1] = `${pieces[i - 1]} and ${pieces[i]}`; pieces.splice(i, 1); }
      }
    }
    // Run 8 review (finding 2): the "and" of the lead "go ahead and ask about …" is part of the lead, never a clause break.
    const parts = pieces.flatMap((piece, i) => normaliseText(piece)
      .split(new RegExp(`\\s+(?:but|though|although|then|and then)\\s+|${stopList && i === 0 ? '(?<!\\bgo ahead)' : ''}\\s+and\\s+(?!(?:${stopList && i === 0 ? NO_ASK_TARGET_AHEAD : `${SHOP_RE}|spencer`})\\b)`)))
      .map((p) => p.trim()).filter((p) => p && !FILLER.test(p));
    for (const text of parts) out.push({ text, question, whole: parts.length === 1 });
  }
  return out;
}

/** One "stop asking about …" target: a shop, a loyalty scheme, the shopping topic or the loyalty topic. Null: not one Stash knows. */
function noAskTarget(target: string): Extract<KnowledgeFind, { kind: 'no_ask' }> | null {
  const t = target.trim().replace(/^(?:my|the)\s+/, '');
  const shop = shopKeyFromWords(t);
  if (shop) return { kind: 'no_ask', key: shop, label: shopLabel(shop) };
  const scheme = schemeFromWords(t);
  if (scheme) return { kind: 'no_ask', key: scheme, label: LOYALTY_NAME[scheme] };
  if (BASKET_TOPIC.test(t)) return { kind: 'no_ask', key: 'basket', label: 'your shopping' };
  if (LOYALTY_TOPIC.test(t)) return { kind: 'no_ask', key: 'loyalty', label: 'loyalty cards' };
  return null;
}

/**
 * Run 7 tester N1: a LIST of "stop asking about" targets ("Tesco and Aldi", "Tesco, Aldi and Lidl" (normaliseText drops the commas),
 * "Tesco or Aldi", "Tesco and my Clubcard"). Every shop name in it is read whole ("marks and spencer"), then what is left is split
 * at "and", "or", "nor", "&" and read as a scheme or a topic. Each known target is one find; words Stash does not know are ignored.
 * SAFE DIRECTION: a no_ask can only make Stash ask less, and only a named shop, scheme or topic is ever saved (never a guess).
 */
function noAskList(target: string): KnowledgeFind[] {
  return readTargets(target).finds;
}

/** A comma piece of a "stop asking about" sentence that holds only more targets (and "and", "or"): it belongs to the list. */
function onlyTargets(text: string): boolean {
  const r = readTargets(text);
  return r.finds.length > 0 && r.unknown === 0;
}

const SHOP_WORD = new RegExp(`(?<![\\p{L}\\p{N}])${SHOP_RE}(?![\\p{L}\\p{N}])`, 'gu');

function readTargets(target: string): { finds: KnowledgeFind[]; unknown: number } {
  const out = new Map<string, KnowledgeFind>();
  let unknown = 0;
  for (const w of target.match(SHOP_WORD) ?? []) {
    const f = noAskTarget(w);
    if (f) out.set(f.key, f);
  }
  for (const piece of target.replace(SHOP_WORD, ' ').split(/\s*(?:,|&|\band\b|\bor\b|\bnor\b)\s*/)) {
    if (!piece.trim()) continue;
    const f = noAskTarget(piece);
    if (f) out.set(f.key, f); else unknown += 1;
  }
  return { finds: [...out.values()], unknown };
}

/** Every find in one clause (a shop list gives one find per shop), or [] when the clause is not exactly one statement. */
function findAllIn(clause: string, whole: boolean, money: boolean): KnowledgeFind[] {
  let m = clause.match(HAS_RE);
  if (m) { const s = schemeFromWords(m[1]); if (s) return [{ kind: 'loyalty', scheme: s, value: 'has' }]; }
  m = clause.match(HAS_NOT_RE);
  if (m) { const s = schemeFromWords(m[1]); if (s) return [{ kind: 'loyalty', scheme: s, value: 'has_not' }]; }
  for (const re of USUAL_RE) {
    m = clause.match(re);
    if (!m) continue;
    // The list is shop names joined by "and" / "or" (the pattern allows nothing else); each name is read whole ("marks and spencer").
    const keys = (m[1].match(new RegExp(`\\b${SHOP_RE}(?=\\s|$)`, 'g')) ?? []).map(shopKeyFromWords);
    // FAIL-SAFE: every name in the list must be a known shop, or nothing is saved.
    if (keys.length === 0 || keys.some((k) => k === null)) return [];
    return [...new Set(keys as string[])].map((shopKey) => ({ kind: 'usual_shop' as const, shopKey }));
  }
  m = clause.match(NO_ASK_RE);
  if (m) {
    const target = (m[1] ?? m[2] ?? '').trim();
    const one = noAskTarget(target);
    if (one) return [one];
    return noAskList(target); // FAIL-SAFE: a target Stash does not know saves nothing
  }
  m = clause.match(ASK_AGAIN_RE) ?? clause.match(ASK_AGAIN_PLAIN_RE);
  if (m) {
    const target = (m[1] ?? '').trim();
    const one = noAskTarget(target);
    // FAIL-SAFE: only a named shop, scheme or topic is ever lifted (never a guess); a target Stash does not know does nothing.
    return (one ? [one] : noAskList(target)).flatMap((f) => (f.kind === 'no_ask' ? [{ kind: 'ask_again' as const, key: f.key, label: f.label }] : []));
  }
  // FAIL-SAFE: who lives with them only from a sentence that says nothing else ("it's just me, my partner and the kids" is not "just me").
  if (!whole) return [];
  if (HOUSEHOLD_ALONE.test(clause)) return [{ kind: 'household', value: 'just_me' }];
  m = clause.match(HOUSEHOLD_OF_US);
  if (m && (m[3] || !money)) {
    const n = m[1] ?? m[2];
    const v = n ? NUMBER_WORD[n] : undefined;
    if (v) return [{ kind: 'household', value: v }];
  }
  m = clause.match(HOUSEHOLD_FAMILY);
  if (m) {
    const n = m.slice(1).find(Boolean);
    const v = n ? NUMBER_WORD[n] : undefined;
    if (v) return [{ kind: 'household', value: v }];
  }
  return [];
}

export interface KnowledgeRead {
  finds: KnowledgeFind[];
  /** Every clause of the text was a knowledge statement or filler: nothing else in it to answer. */
  only: boolean;
}

/**
 * Reads a text for knowledge without saving anything. A question clause, and any clause that is not exactly one of the patterns,
 * gives nothing. Pure.
 */
export function readKnowledge(raw: string): KnowledgeRead {
  const finds: KnowledgeFind[] = [];
  let only = true;
  let any = false;
  const money = moneyInText(raw);
  for (const c of clausesOf(raw)) {
    any = true;
    const got = c.question ? [] : findAllIn(c.text, c.whole, money);
    if (got.length === 0) { only = false; continue; }
    finds.push(...got);
  }
  return { finds, only: any && only && finds.length > 0 };
}

/**
 * Reads a text and saves what it states. `answeringSomething`: a flow or a question is waiting, so the text is most likely that
 * answer; FAIL-SAFE (a user's sentence): then only "stop asking about …" and "you can ask about … again" are saved (instructions about
 * asking, never an answer to anything: each matches only its own whole sentence).
 */
export function captureKnowledge(state: UserState, raw: string, now: Date, o: { answeringSomething: boolean }): KnowledgeRead {
  const read = readKnowledge(raw);
  const saved: KnowledgeFind[] = [];
  for (const f of read.finds) {
    if (o.answeringSomething && f.kind !== 'no_ask' && f.kind !== 'ask_again') continue;
    if (f.kind === 'loyalty') setLoyalty(state, f.scheme, f.value, 'said', now);
    else if (f.kind === 'usual_shop') setKnowledge(state, { kind: 'usual_shop', key: f.shopKey, value: shopLabel(f.shopKey), source: 'said' }, now);
    else if (f.kind === 'no_ask') { setNoAsk(state, f.key, now); declineCovered(state, now); }
    else if (f.kind === 'ask_again') reopenAsk(state, f.key, now);
    else setKnowledge(state, { kind: 'household', key: 'household', value: f.value, source: 'said' }, now);
    saved.push(f);
  }
  // Run 8 review (finding 1): once every lift in the text is saved, each says which other stops still keep some of its questions.
  for (const f of saved) {
    if (f.kind !== 'ask_again') continue;
    const still = stillStoppedFor(state, f.key);
    if (still.length > 0) f.stillStopped = still;
  }
  return { finds: saved, only: read.only && saved.length === read.finds.length };
}

// ---------------------------------------------------------------------------
// Forget
// ---------------------------------------------------------------------------

/** The bank details, named as the WHOLE target of a forget ("forget my bank details"), after FORGET_FILLER is taken out. */
const BANK_DETAILS_RE = /^(?:bank details|pay-? ?back details|bank account(?: details)?|account details|sort code(?: and account number)?|account number|pay(?:ment)? link|payment details|bank info|nuban|payee details)$/;
/** "forget everything", "forget it all", "forget all of it" (optionally "about me" / "you know"), as the WHOLE target. */
const EVERYTHING_RE = /^(?:everything|it all|all of it)(?: (?:about me|you know(?: about me)?|you remember(?: about me)?|you(?:'ve| have)? saved))?$/; // (round 6 X item 3: "everything you remember")
/** Words taken out of a forget target before it is compared whole ("forget that I usually shop at Tesco" -> "tesco"). */
const FORGET_FILLER = /\b(?:about|the|my|our|that|this|please|pls|plz|thanks|thank you|now|i|i'm|im|i've|ive|it's|its|have|has|had|a|an|usually|normally|usual|shop|shops|shopping|at|go|to|got|use|stuff|details? about)\b/g;

/**
 * The words a person may use to name an item in "forget …", as regex sources compared against the WHOLE target (FORGET_FILLER out).
 * "family" is not one of them: "forget the family dinner" is a plan, not who lives at home.
 */
function termsFor(k: KnowledgeItem): string[] {
  if (k.kind === 'loyalty') {
    const s = k.key as LoyaltyScheme;
    return ({
      clubcard: ["(?:tesco(?:'?s)? )?club ?card"], nectar: ["(?:sainsbury(?:'?s)? )?nectar(?: card| points| app)?"],
      more: ['(?:morrisons? )?more card', 'morrisons more(?: card)?'], lidl_plus: ['lidl plus(?: app)?'], asda_rewards: ['asda rewards?(?: card| app)?'],
    } as Record<LoyaltyScheme, string[]>)[s] ?? [];
  }
  if (k.kind === 'usual_shop' || k.kind === 'usual_basket') {
    const entry = SHOP_WORDS.find((x) => shopKeyOf(x.name) === k.key);
    return entry ? [entry.re] : [k.key.toLowerCase().replace(/[^a-z0-9 ]/g, '')];
  }
  if (k.kind === 'household') return ['household', 'just me', 'who lives with me', 'who live with', 'how many of us'];
  if (k.kind === 'contact') return [k.key];
  if (k.kind === 'payer_alias') return [k.value]; // "forget Max" also forgets the bank name confirmed for Max
  return []; // no_ask: an instruction to ask less is never taken away by "forget" (only a later "you can ask about … again" would)
}

export interface KnowledgeForget {
  /** Items marked forgotten. */
  items: KnowledgeItem[];
  /** The bank details or pay link were removed. */
  payee: boolean;
  /** The text named bank details (removed or not). */
  namedPayee: boolean;
}

/**
 * "forget my Clubcard", "forget Tesco", "forget my bank details", "forget everything / it all / all of it".
 * FAIL-SAFE (a user's sentence): the forget target must be the WHOLE rest of the text, read exactly: one kept item's name, the bank
 * details, or "everything" as a whole phrase. Anything more ("forget all that, I spent £10 on lunch", "forget tesco, spent £20 at
 * aldi", "forget all my plans") removes nothing here and returns null, so the turn carries on exactly as with the flags off (memory.ts
 * forgetRequest still does what it always did with it). Also null when the text named something but nothing was removed, except
 * the bank details (then the reply says none are saved). "Everything" removes every item but no_ask, and the payee details.
 */
export function forgetKnowledgeRequest(state: UserState, raw: string, now: Date): KnowledgeForget | null {
  const t = normaliseText(raw);
  const m = t.match(/^(?:please |pls |can you |could you )?(?:forget|don'?t remember|delete|stop remembering|remove)\s+(.*)$/);
  if (!m) return null;
  const target = m[1].replace(/(?:\s+(?:please|pls|plz|thanks|thank you|now|ta|mate))+$/, '').trim();
  const everything = EVERYTHING_RE.test(target);
  const what = target.replace(FORGET_FILLER, ' ').replace(/\s+/g, ' ').trim();
  const namedPayee = !everything && BANK_DETAILS_RE.test(what);
  const items: KnowledgeItem[] = [];
  if (!namedPayee && what) {
    for (const k of activeKnowledge(state)) {
      if (k.kind === 'no_ask') continue;
      if (everything || termsFor(k).some((term) => new RegExp(`^(?:${term})$`).test(what))) items.push(k);
    }
  }
  const at = now.toISOString();
  for (const k of items) { k.status = 'forgotten'; k.at = at; }
  let payee = false;
  if ((everything || namedPayee) && (state.payee || state.payLinks)) {
    stampPayeeSet(state, now); // security S4.3 rework 1 (PASSKEY_ENABLED=1 only): new details after this are still a change
    delete state.payee;
    delete state.payLinks;
    endPayProfile(state, now); // production readiness (R5-10): details added again later get a NEW /p/ link, never the old one
    payee = true;
  }
  if (items.length === 0 && !payee && !namedPayee) return null;
  return { items, payee, namedPayee };
}

// ---- "forget everything" asks first (run 8, question 122) ----------------------------------------------------------------------
//
// With knowledge on, "forget everything" (and "forget it all", "forget all of it") no longer acts at once: memoryTurn answers with
// what will go, in one message, and only an exact "yes" inside the router's open-question time (OPEN_QUESTION_MS) does it. The ask
// is one entry in the ask-once ledger (FORGET_ALL_KEY); any other reply closes it and leaves everything in place.
// With every switch off the one-step "forget everything" of memory.ts is untouched (memoryTurn only comes here with knowledge on).

/** The ledger key of the waiting "Reply yes to forget all of it." */
export const FORGET_ALL_KEY = 'forget:everything';

/** "forget everything", "forget it all", "forget all of it" (optionally "about me" / "you know"), as the WHOLE message. */
export function isForgetEverything(raw: string): boolean {
  const m = normaliseText(raw).match(/^(?:please |pls |can you |could you )?(?:forget|don'?t remember|delete|stop remembering|remove)\s+(.*)$/);
  if (!m) return false;
  return EVERYTHING_RE.test(m[1].replace(/(?:\s+(?:please|pls|plz|thanks|thank you|now|ta|mate))+$/, '').trim());
}

/** The waiting "forget everything" ask, if there is one (its `at` is when Stash asked). */
export function forgetAllWaiting(state: UserState): { key: string; at: IsoTime; keptMark?: { inbox: number; outbox: number } } | undefined {
  const list = state.asked ?? [];
  for (let n = list.length - 1; n >= 0; n -= 1) {
    if (list[n].key === FORGET_ALL_KEY) return list[n].outcome ? undefined : list[n];
  }
  return undefined;
}

/** Stash has just asked "Reply yes to forget all of it.": any older waiting ask is closed (declined) and a fresh one is opened. */
export function askForgetAll(state: UserState, now: Date): void {
  const list = askedOf(state);
  for (const e of list) if (e.key === FORGET_ALL_KEY && !e.outcome) e.outcome = 'declined';
  list.push({ key: FORGET_ALL_KEY, at: now.toISOString() });
}

/** Closes the waiting ask: 'answered' after the yes, 'declined' after anything else. */
export function closeForgetAll(state: UserState, outcome: 'answered' | 'declined'): void {
  for (const e of state.asked ?? []) if (e.key === FORGET_ALL_KEY && !e.outcome) e.outcome = outcome;
}

/** What "forget everything" would take away, beyond plans and facts, as shown (masked) in the ask. Nothing is changed. */
export interface ForgetAllScope {
  /** What Stash knows, one short line each (as "what do you remember" shows it); never a no_ask, which "forget" never removes. */
  knowledge: string[];
  /** The shops of the saved baskets (receipts and typed lists), oldest first; `basketCount` of them in all. */
  basketShops: string[];
  basketCount: number;
  /** The bank details or pay link for splits, masked to the last four ("your bank details ending 4821 for splits"), or null. */
  payee: string | null;
}

export function forgetAllScope(state: UserState): ForgetAllScope {
  const knowledge = knowledgeLinesShown(state).filter((l) => !l.startsWith('Not asking about '));
  const baskets = state.baskets ?? [];
  const basketShops = [...new Set(baskets.map((b) => (b.shopKey ? b.shop : '')).filter(Boolean))];
  return { knowledge, basketShops, basketCount: baskets.length, payee: payeeForgetLine(state) };
}

/** The payee details as the ask names them. PRIVACY: the last four digits at most; never the account name or the whole link. */
function payeeForgetLine(state: UserState): string | null {
  const p = state.payee;
  if (p) {
    if (p.kind === 'link') return 'your pay link for splits';
    const digits = p.kind === 'gb_bank' ? p.accountNumber : p.nuban;
    return p.confirmedAt && last4(digits).length === 4 ? `your pay-back details ending ${last4(digits)} for splits` : 'your pay-back details for splits';
  }
  const offer = state.bank?.payeeOffer;
  if (offer) {
    const which = /^your bank$/i.test(offer.label) ? 'the account' : `the ${offer.label} account`;
    return `${which} ending ${offer.last4} I'd offer for splits`;
  }
  return null;
}

/**
 * The yes: every knowledge item but no_ask, the saved baskets, the bank details or pay link for splits, and the bank's own account
 * offered for them. (memoryTurn forgets the plans and facts.) Returns how many things went.
 */
export function forgetAllNow(state: UserState, now: Date): number {
  const at = now.toISOString();
  let n = 0;
  for (const k of activeKnowledge(state)) {
    if (k.kind === 'no_ask') continue;
    k.status = 'forgotten';
    k.at = at;
    n += 1;
  }
  if (state.baskets?.length) { n += state.baskets.length; delete state.baskets; }
  stampPayeeSet(state, now); // security S4.3 rework 1 (PASSKEY_ENABLED=1 only): new details after this are still a change
  if (state.payee) { delete state.payee; n += 1; }
  if (state.payLinks) { delete state.payLinks; n += 1; }
  endPayProfile(state, now); // production readiness (R5-10): the old /p/ link ends with the details
  if (state.bank?.payeeOffer) { delete state.bank.payeeOffer; n += 1; }
  return n;
}

// ---------------------------------------------------------------------------
// What is shown and what a model sees
// ---------------------------------------------------------------------------

const HOUSEHOLD_SHOWN: Record<Household, string> = {
  just_me: 'Just you at home', two: 'Two of you at home', three: 'Three of you at home', four: 'Four of you at home',
  five: 'Five of you at home', six: 'Six of you at home',
};

/** One short line per active item for "what do you remember", in the order loyalty, shops, baskets, household, contacts, no_ask. */
export function knowledgeLinesShown(state: UserState): string[] {
  const order: KnowledgeKind[] = ['loyalty', 'usual_shop', 'usual_basket', 'household', 'contact', 'no_ask'];
  const out: string[] = [];
  for (const kind of order) {
    for (const k of activeKnowledge(state, kind)) {
      if (k.kind === 'loyalty') {
        const name = LOYALTY_NAME[k.key as LoyaltyScheme];
        if (!name) continue;
        out.push(k.value === 'has' ? `Has a ${name}` : `No ${name}`);
      } else if (k.kind === 'usual_shop') out.push(`Shops at ${shopLabel(k.key)}`);
      else if (k.kind === 'usual_basket') out.push(`Usual ${shopLabel(k.key)} shop`);
      else if (k.kind === 'household') { const h = HOUSEHOLD_SHOWN[k.value as Household]; if (h) out.push(h); }
      else if (k.kind === 'contact') out.push(`Splits with ${k.key.charAt(0).toUpperCase()}${k.key.slice(1)}`);
      else if (k.kind === 'no_ask') out.push(`Not asking about ${noAskLabel(k.key)}`);
    }
  }
  return out;
}

function noAskLabel(key: string): string {
  if (key === 'basket') return 'your shopping';
  if (key === 'loyalty') return 'loyalty cards';
  if ((LOYALTY_SCHEMES as readonly string[]).includes(key)) return LOYALTY_NAME[key as LoyaltyScheme];
  return shopLabel(key);
}

/**
 * PAYEE_SHOWN_HOOK (task 11.2 fills UserState.payee): the one line "what do you remember" shows for saved, confirmed payee details,
 * masked to the last four ("your bank details ending 4821"), or null. An unconfirmed draft is not shown.
 */
export function payeeLineShown(payee: PayeeDetails | undefined): string | null {
  if (!payee || !payee.confirmedAt) return null;
  if (payee.kind === 'gb_bank') return `your pay-back details ending ${last4(payee.accountNumber)}`;
  if (payee.kind === 'ng_bank') return `your pay-back details ending ${last4(payee.nuban)}`;
  return 'your pay link';
}
const last4 = (digits: string): string => String(digits ?? '').replace(/\D/g, '').slice(-4);

const HOUSEHOLD_PROMPT: Record<Household, string> = {
  just_me: 'Lives alone', two: 'Household of two', three: 'Household of three', four: 'Household of four', five: 'Household of five',
  six: 'Household of six',
};

/**
 * What a model may see (knownAboutUser): loyalty schemes, usual shops and household only. NEVER a contact, the payee details, a
 * no_ask or a usual basket (PRIVACY: a contact is another person; payee details are bank details).
 */
export function knowledgeLinesForPrompt(state: UserState): string[] {
  const out: string[] = [];
  for (const k of activeKnowledge(state)) {
    if (k.kind === 'loyalty') {
      const name = LOYALTY_NAME[k.key as LoyaltyScheme];
      if (name) out.push(k.value === 'has' ? `Has a ${name}` : `No ${name}`);
    } else if (k.kind === 'usual_shop') out.push(`Usually shops at ${shopLabel(k.key)}`);
    else if (k.kind === 'household') { const h = HOUSEHOLD_PROMPT[k.value as Household]; if (h) out.push(h); }
  }
  return out;
}

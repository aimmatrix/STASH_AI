// Ported from lib/shoppingIntent.ts at 1b789c56 (task 9.5): parseAffordabilityData, majorToMinor, sanitizeShoppingQuery and
// buildShoppingRequest, with the app's rules for a typed range. Changes from the app:
//  - the app's "borrow a suggested cap from the affordability engine" step is left out on purpose: in the assistant only a cap
//    the person TYPED may shape a search (BUILD-LOOP-RESUME-4 privacy lines; the app's `budgetSource: 'suggested'` rule). An
//    "evaluate" or an open-ended request carries no cap at all. The engine's own figures never enter a request;
//  - the market is the person's own country code, not a profile region string;
//  - the offer-impact, verdict-card, refine-prefill and money-stamp helpers are app-screen code and are not ported.
// New here (task 9.5): itemFromPhrase (a port of the recipient-aware lead-in of supabase/functions/_shared/purchaseCheck.ts
// extractItem: "a bag for my girlfriend" searches "bag") and findRequestFromText, which reads a typed find sentence.
//
// Pure: no I/O, no Date.

import { maskAccountLike } from '../engine/categoryLibrary';
import { hasUnclearMoney, moneyMentions } from '../money';
import { RECIPIENT_WORDS, SHOPPING_CONTRACT_VERSION, isSearchableQuery } from './contract';
import type { BudgetSource, ConditionPreference, PriceBound, ShoppingIntent, ShoppingRequestV1 } from './contract';
import { minorUnitFactor } from './money';

// ─────────────────────────────────────────────────────────────────────────────
// What was understood about the item (the app's Atlas affordability_data)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * What a reader (rules, or a model) understood about a purchase question. The first three fields are the original shape;
 * everything after them is OPTIONAL and nullable.
 */
export interface AtlasAffordabilityData {
    /** The item's own price when the person stated one ("can I afford this £400 watch"). */
    price: number | null;
    item_query: string | null;
    item_label: string | null;
    /** Lower bound of the typed price range, major units. */
    price_min?: number | null;
    /** Upper bound of the typed price range, major units. */
    price_max?: number | null;
    /** true = "up to £50" (50.00 allowed); false = "under £50"; null = not stated. */
    price_max_inclusive?: boolean | null;
    intent?: ShoppingIntent | null;
    /** Hard requirements the person stated ("wireless", "USB-C"). */
    must_haves?: string[] | null;
    condition?: ConditionPreference | null;
}

/** A finite number, or null. Never NaN/Infinity, never a numeric string with junk. */
function finiteOrNull(v: unknown): number | null {
    if (v === null || v === undefined || v === '' || typeof v === 'boolean') return null;
    const n = typeof v === 'number' ? v : Number(v);
    return Number.isFinite(n) ? n : null;
}

function positiveOrNull(v: unknown): number | null {
    const n = finiteOrNull(v);
    return n !== null && n > 0 ? n : null;
}

const INTENTS: readonly ShoppingIntent[] = ['find', 'evaluate', 'browse_later'];

function parseIntent(v: unknown): ShoppingIntent | null {
    if (typeof v !== 'string') return null;
    const s = v.trim().toLowerCase().replace(/[\s-]+/g, '_');
    return (INTENTS as readonly string[]).includes(s) ? (s as ShoppingIntent) : null;
}

function parseCondition(v: unknown): ConditionPreference | null {
    if (typeof v !== 'string') return null;
    const s = v.trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (s === 'new') return 'new';
    if (s === 'refurbished_ok' || s === 'refurbished') return 'refurbished_ok';
    if (s === 'used_ok' || s === 'used') return 'used_ok';
    return null;
}

const MAX_MUST_HAVES = 5;
const MAX_MUST_HAVE_CHARS = 40;
const MAX_QUERY_CHARS = 120;

function cleanText(v: unknown, max: number): string {
    return String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
}

function parseMustHaves(v: unknown): string[] | null {
    if (!Array.isArray(v)) return null;
    const out: string[] = [];
    for (const raw of v) {
        if (typeof raw !== 'string') continue;
        const s = cleanText(raw, MAX_MUST_HAVE_CHARS);
        if (s && !out.some((o) => o.toLowerCase() === s.toLowerCase())) out.push(s);
        if (out.length >= MAX_MUST_HAVES) break;
    }
    return out;
}

/**
 * Parse what was understood about a purchase, defensively (a model's JSON is untrusted). The old shape (price / item_query /
 * item_label only) parses with every new field null. Returns null when there is no object at all.
 */
export function parseAffordabilityData(raw: unknown): AtlasAffordabilityData | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    const text = (v: unknown): string | null => (v != null ? String(v) : null);
    return {
        price: finiteOrNull(r.price),
        item_query: text(r.item_query),
        item_label: text(r.item_label),
        price_min: positiveOrNull(r.price_min),
        price_max: positiveOrNull(r.price_max),
        price_max_inclusive: typeof r.price_max_inclusive === 'boolean' ? r.price_max_inclusive : null,
        intent: parseIntent(r.intent),
        must_haves: parseMustHaves(r.must_haves),
        condition: parseCondition(r.condition),
    };
}

// ─────────────────────────────────────────────────────────────────────────────
// Money helpers
// ─────────────────────────────────────────────────────────────────────────────

/** Major units → integer minor units, currency-aware. Null for non-finite or non-positive input. */
export function majorToMinor(major: unknown, currency: string): number | null {
    const n = finiteOrNull(major);
    if (n === null || n <= 0) return null;
    const minor = Math.round((n + Number.EPSILON) * minorUnitFactor(currency));
    return Number.isSafeInteger(minor) && minor > 0 ? minor : null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Query hygiene
// ─────────────────────────────────────────────────────────────────────────────

/** Amount phrases left inside a query ("headphones under £50"). */
const AMOUNT_PHRASE_RE =
    /\b(?:under|below|less than|up to|upto|around|within|budget of)\s*[£$€₦]?\s*\d[\d,]*(?:\.\d+)?\b|[£$€₦]\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:-|–|to)\s*[£$€₦]?\s*\d[\d,]*(?:\.\d+)?)?/gi;

/**
 * The product the person is after, with no price words and no leading article. Falls back from item_query to item_label.
 * Empty string when nothing usable.
 */
export function sanitizeShoppingQuery(...candidates: (string | null | undefined)[]): string {
    for (const c of candidates) {
        if (!c) continue;
        const stripped = cleanText(c, 400)
            .replace(AMOUNT_PHRASE_RE, ' ')
            .replace(/^(?:a|an|the|some)\s+/i, '')
            .replace(/\s+/g, ' ')
            .trim();
        const q = stripped.slice(0, MAX_QUERY_CHARS).trim();
        if (q) return q;
    }
    return '';
}

/**
 * Account numbers, sort codes, phones and emails become nothing (not a "[number]" word) before text can leave for a search.
 * FAIL-SAFE (a user's sentence): anything shaped like one of those is dropped, never sent; the cost is a vaguer search.
 */
export function maskForSearch(text: string): string {
    return maskAccountLike(text).replace(/\[(?:number|phone|email)\]/g, ' ').replace(/\s+/g, ' ').trim();
}

// ─────────────────────────────────────────────────────────────────────────────
// Building the request
// ─────────────────────────────────────────────────────────────────────────────

export type ShoppingSkipReason =
    /** Nothing named to search for (or only a person, "a gift"). */
    | 'no_query'
    /** Country/currency we cannot place. */
    | 'unsupported_market'
    /** A typed amount in another currency ("$50" on a pound account): not turned into a cap. */
    | 'foreign_currency'
    /** A typed amount that cannot be read whole ("£ 1 500"): no cap is guessed. */
    | 'unclear_amount';

export type ShoppingIntentResult =
    | { kind: 'search'; request: ShoppingRequestV1 }
    | { kind: 'skip'; reason: ShoppingSkipReason };

export interface BuildShoppingRequestInput {
    atlas: AtlasAffordabilityData | null | undefined;
    /** The person's ISO currency (e.g. 'GBP'). */
    currencyCode: string;
    /** The person's ISO 3166-1 alpha-2 country ('GB'). */
    country: string;
}

function inferIntent(a: AtlasAffordabilityData): ShoppingIntent {
    if (a.intent) return a.intent;
    if (a.price_max != null || a.price_min != null) return 'find';
    // A lone price with an item = "can I afford this £400 watch" (evaluate); no price = open-ended find.
    return a.price != null ? 'evaluate' : 'find';
}

export function buildShoppingRequest(input: BuildShoppingRequestInput): ShoppingIntentResult {
    const a = input.atlas ?? { price: null, item_query: null, item_label: null };
    const currency = String(input.currencyCode ?? '').trim().toUpperCase();
    const country = String(input.country ?? '').trim().toUpperCase();

    // PRIVACY (rework 1): who it is for is taken off the front ("Sarah's bag" searches "bag"); nothing left = no search.
    const query = withoutPeople(sanitizeShoppingQuery(maskForSearch(a.item_query ?? ''), maskForSearch(a.item_label ?? '')));
    if (!query || !isSearchableQuery(query)) return { kind: 'skip', reason: 'no_query' };
    if (!/^[A-Z]{3}$/.test(currency) || !/^[A-Z]{2}$/.test(country)) return { kind: 'skip', reason: 'unsupported_market' };

    const intent = inferIntent(a);

    // ── Stated range ───────────────────────────────────────────────────────
    let priceMin: PriceBound | null = null;
    let priceMax: PriceBound | null = null;
    let budgetSource: BudgetSource = 'unknown';

    const minMinor = majorToMinor(a.price_min, currency);
    const maxMinor = majorToMinor(a.price_max, currency);
    if (maxMinor !== null) {
        // "under £50" is exclusive; "up to £50" inclusive. Not stated → exclusive,
        // the choice that can never show a result over the cap.
        priceMax = { minor: maxMinor, inclusive: a.price_max_inclusive === true };
        budgetSource = 'stated';
    }
    if (minMinor !== null && (maxMinor === null || minMinor < maxMinor)) {
        priceMin = { minor: minMinor, inclusive: true };
        budgetSource = 'stated';
    }

    // "headphones, around £50" arrives as a lone price on a find request: an inclusive cap that is enforced on the results
    // but marked 'suggested', so it never goes to Parallel (shown to the person, never silently widened).
    if (!priceMax && intent !== 'evaluate') {
        const around = majorToMinor(a.price, currency);
        if (around !== null && (!priceMin || around > priceMin.minor)) {
            priceMax = { minor: around, inclusive: true };
            budgetSource = 'suggested';
        }
    }
    // An "evaluate" price ("can I afford this £400 watch") is NOT a search cap, and with no typed cap there is none at all.

    const request: ShoppingRequestV1 = {
        v: SHOPPING_CONTRACT_VERSION,
        intent,
        query,
        mustHaves: a.must_haves ? a.must_haves.map(maskForSearch).filter(Boolean) : [],
        quantity: 1,
        priceMin,
        priceMax,
        currency,
        country,
        condition: a.condition ?? 'new',
        budgetSource,
    };
    return { kind: 'search', request };
}

// ─────────────────────────────────────────────────────────────────────────────
// The item in a typed sentence (port of purchaseCheck.ts extractItem's lead-in)
// ─────────────────────────────────────────────────────────────────────────────

/** Words that end the item's name ("a bag for my girlfriend": the bag, not who it is for). From the app's ITEM_STOP. */
const ITEM_STOP = new Set([
    'for', 'at', 'on', 'in', 'with', 'this', 'that', 'today', 'tonight', 'tomorrow', 'now', 'before', 'until',
    'till', 'by', 'if', 'when', 'and', 'but', 'or', 'so', 'of', 'from', 'every', 'each', 'per', 'weekly',
    'monthly', 'daily', 'weekend', 'next', 'please', 'is', 'are', 'which', 'it', 'right', 'still', 'yet',
    'again', 'too', 'cost', 'costs', 'costing', 'priced', 'under', 'below', 'around', 'about', 'within', 'between',
    'than', 'like', 'would', 'will', 'should', 'could', 'can', 'do', 'does', 'am', 'after', 'maybe', 'pls', 'plz',
    'thanks', 'ok', 'okay', 'a', 'an', 'the', 'my', 'me', 'i', 'we', 'you', 'your', 'our', 'to', 'where', 'what',
    'how', 'why', 'who', 'not', 'no', 'max', 'maximum', 'cheap', 'cheapest', 'less', 'over', 'above',
]);
/** Words skipped before the item starts. From the app's ITEM_LEAD_SKIP. */
const ITEM_LEAD_SKIP = new Set([
    'a', 'an', 'the', 'some', 'this', 'that', 'these', 'those', 'my', 'new', 'brand', 'nice', 'cheap', 'small',
    'big', 'little', 'another', 'one', 'pair', 'couple', 'of', 'few', 'more', 'extra', 'quick', 'proper', 'decent',
    'fancy', 'good', 'really', 'cheaper', 'smaller', 'bigger', 'different', 'other', 'any', 'cheapest', 'best',
    'buy', 'buying', 'get', 'getting', 'purchase', 'order', 'grab',
]);
/** What follows a recipient when the item comes next: "my girlfriend a bag", "her some shoes". From the app. */
const RECIPIENT_FOLLOWER = new Set(['a', 'an', 'some', 'the', 'new', 'this', 'that', 'these', 'those', 'one', 'another']);

/** Words that, after a word or two, show those words were who it is for, whatever the case: the app's RECIPIENT_FOLLOWER plus
 *  vague words ("get tom something nice"). Rework round 1. */
const PERSON_FOLLOWER: ReadonlySet<string> = new Set([...RECIPIENT_FOLLOWER, 'something', 'anything', 'stuff']);
/** Describing words that show it only after a Capitalised word ("find Sarah nice socks"); "headphones good for running" stays. */
const DESCRIBING_FOLLOWER: ReadonlySet<string> = new Set(['nice', 'cheap', 'cheaper', 'good', 'decent', 'proper', 'fancy', 'little', 'lovely', 'brand']);

function capitalised(word: string): boolean {
    return /^\p{Lu}\p{Ll}/u.test(word);
}

/** Does the word at `k` end a name ("Sarah a", "Sarah nice")? */
function followsName(tokens: readonly Token[], k: number, nameStart: number): boolean {
    const w = tokens[k]?.word.toLowerCase();
    if (!w) return false;
    if (PERSON_FOLLOWER.has(w)) return true;
    return DESCRIBING_FOLLOWER.has(w) && tokens.slice(nameStart, k).every((t) => capitalised(t.word));
}

/** Longest item name kept, in words (the app reads up to 4 after a cue). */
// Keep a model/colour at the end of a descriptive product name. The existing
// character bound still limits every query sent to a provider.
const MAX_ITEM_WORDS = 10;

/** Possessives that say who a product is MADE for, not whose it is: "women's bag" keeps "women's". Any other "X's" is a person. */
const KIND_POSSESSIVES: ReadonlySet<string> = new Set(['women', 'men', 'kids', 'kid', 'children', 'girls', 'boys', 'ladies', 'gents', 'mens', 'womens', 'babies', 'baby']);

/** Occasions: with only gift words beside them they name no product ("a birthday present"). */
const OCCASION_WORDS: ReadonlySet<string> = new Set([
    'birthday', 'christmas', 'xmas', 'anniversary', 'valentine', 'valentines', 'wedding', 'leaving', 'retirement', 'graduation',
    'eid', 'diwali', 'easter', 'gift', 'gifts', 'present', 'presents', 'idea', 'ideas', 'something', 'thing', 'nice', 'little',
]);

/** True when the item names a product: not only people, occasions and gift words. */
function namesProduct(item: string): boolean {
    if (!isSearchableQuery(item)) return false;
    const words = item.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    return words.some((w) => !OCCASION_WORDS.has(w) && !RECIPIENT_WORDS.has(w));
}

interface Token { word: string; punctAfter: boolean }

/**
 * How many words at `i` name who the thing is for (0 = none): "my girlfriend a bag", "mum's present", and, for privacy (rework
 * round 1), any leading possessive ("Tom's yoghurts") and a word or two before "a / some / the …" ("find Sarah Jones a bag").
 */
function personLead(tokens: readonly Token[], i: number): number {
    const w = tokens[i].word.toLowerCase();
    const next = tokens[i + 1]?.word.toLowerCase();
    const after = tokens[i + 2]?.word.toLowerCase();
    const person = w.replace(/['’]s$/, '');
    if (RECIPIENT_WORDS.has(person) && next && (person !== w || RECIPIENT_FOLLOWER.has(next))) return 1;
    if (personPossessive(tokens[i].word) && next) return 1;
    const vague = (x: string | undefined) => !!x && (PERSON_FOLLOWER.has(x) || DESCRIBING_FOLLOWER.has(x));
    if (next && followsName(tokens, i + 1, i) && !tokens[i].punctAfter && !vague(w)) return 1;
    if (next && after && followsName(tokens, i + 2, i) && !vague(w) && !vague(next)
        && !tokens[i].punctAfter && !tokens[i + 1].punctAfter) return 2;
    return 0;
}

function tokenize(text: string): Token[] {
    return cleanText(text, 400).split(/\s+/).filter(Boolean).map((raw) => ({
        word: raw.replace(/^[("'“‘]+/, '').replace(/[)"'”’.,;:!?]+$/, ''),
        punctAfter: /[.,;:!?]$/.test(raw),
    }));
}

/**
 * A query with the people taken off its front, for text that did not come through itemFromPhrase (a model's item_query).
 * '' when what is left names no product.
 */
export function withoutPeople(query: string): string {
    const tokens = tokenize(query);
    let i = 0;
    for (;;) {
        if (i >= tokens.length) break;
        const w = tokens[i].word.toLowerCase();
        if (w === 'my' || w === 'a' || w === 'an' || w === 'the' || w === 'some' || w === '') { i++; continue; }
        const skip = personLead(tokens, i);
        if (skip === 0) break;
        i += skip;
    }
    const rest = tokens.slice(i).map((t) => t.word).join(' ').trim();
    return rest && namesProduct(rest) ? rest : '';
}

/** The lead word is someone's possessive ("Tom's", "Sarah’s"), not a kind of product. */
function personPossessive(word: string): boolean {
    const m = /^([\p{L}-]+)['’]s?$/u.exec(word);
    return !!m && /['’]/.test(word) && !KIND_POSSESSIVES.has(m[1].toLowerCase());
}

/**
 * The item named in a phrase, recipient-aware: "a bag for my girlfriend" → "bag", "my girlfriend a new bag" → "bag",
 * "running shoes" → "running shoes", "find Sarah a bag" → "bag", "Tom's yoghurts" → "yoghurts". Empty string when it names no
 * product (only a person, an occasion, "a gift"). A word or two before "a / some / the …" is who it is for and is dropped, and so is
 * a leading possessive (except "women's", "kids'" and the like): a person's name never reaches a search (rework round 1).
 * FAIL-SAFE (a user's sentence): when unsure it returns less (a shorter name, or nothing), never a person's name or a figure.
 */
export function itemFromPhrase(phrase: string): string {
    const tokens = tokenize(phrase);
    let i = 0;
    while (i < tokens.length) {
        const w = tokens[i].word.toLowerCase();
        if (ITEM_LEAD_SKIP.has(w) || w === '') { i++; continue; }
        const skip = personLead(tokens, i);
        if (skip > 0) { i += skip; continue; }
        break;
    }
    const words: string[] = [];
    for (; i < tokens.length && words.length < MAX_ITEM_WORDS; i++) {
        const tok = tokens[i];
        const w = tok.word.toLowerCase();
        if (!w) break;
        if (/[£$€₦]/.test(w)) break;
        if (/\d/.test(w) && !/[a-z]/i.test(w)) {
            // A bare number ends the name unless it is a model or size the name needs ("iphone 15"): kept only after a word.
            if (words.length === 0 || w.length > 4) break;
        }
        // "gin and tonic glasses", "gin & tonic glasses": one name, not "gin" (task 15.2 review). "gin and tonic" alone is still gin.
        if ((w === 'and' || w === '&') && words.length > 0 && tokens[i + 1]?.word.toLowerCase() === 'tonic') { words.push(tok.word); continue; }
        // "under seat bag" names a product. Only a price-bound "under £30"
        // ends it; dropping the noun here would search women's clothes instead.
        if (w === 'under' && /^(?:seat|sink|cabinet|counter|bed|desk|eye|knee)$/.test(tokens[i + 1]?.word.toLowerCase() ?? '')) { words.push(tok.word); continue; }
        if (ITEM_STOP.has(w)) break;
        // "headphones up to £70": a limit, not part of the name ("make up remover" stays whole).
        if (w === 'up' && tokens[i + 1]?.word.toLowerCase() === 'to') break;
        if (/^[^a-z0-9]/i.test(w)) break;
        words.push(tok.word);
        if (tok.punctAfter) break;
    }
    const item = words.join(' ').slice(0, 60).trim();
    // FAIL-SAFE: what is left must name a product; otherwise nothing is searched (no fetch).
    return item && namesProduct(item) ? item : '';
}

// ─────────────────────────────────────────────────────────────────────────────
// A typed find sentence → a request (new, task 9.5; the chat hook is task 10.1)
// ─────────────────────────────────────────────────────────────────────────────

/** The ask itself, at the start: "find me", "where's cheapest for", "any good". */
const FIND_LEAD_RE = /^\s*(?:(?:hey|hi|ok|okay|so|please|pls)[,!]?\s+)*(?:can|could|would)?\s*(?:you\s+)?(?:please\s+)?(?:help\s+(?:me\s+)?)?(?:find|search(?:\s+for)?|look(?:\s+for|\s+up)?|show|get|recommend|suggest)(?:\s+(?:me|us))?(?:\s+(?:some|a|an|the))?\b|^\s*(?:where(?:'s|’s| is)?\s+(?:the\s+)?cheapest(?:\s+(?:place\s+)?(?:for|to\s+(?:buy|get)))?|any\s+good|i\s+(?:need|want)(?:\s+to\s+(?:buy|get|find))?)\b/i;

const CUR = String.raw`(?:£|₦|\$|€)`;
const NUM = String.raw`\d[\d,]*(?:\.\d{1,2})?`;
const AMT = String.raw`${CUR}\s?${NUM}(?:\s?k)?|${NUM}(?:\s?k)?\s?(?:pounds?|quid|naira|gbp|ngn)\b`;
const RANGE_RE = new RegExp(String.raw`(?:\bbetween\s+)?(${AMT})\s*(?:-|–|—|to|and)\s*(${AMT}|${NUM}(?:\s?k)?)`, 'i');
const MAX_EXCL_RE = new RegExp(String.raw`\b(?:under|below|less\s+than|cheaper\s+than)\s*(${AMT})`, 'i');
const MAX_INCL_RE = new RegExp(String.raw`\b(?:up\s*to|upto|max(?:imum)?|at\s+most|no\s+more\s+than|within|budget\s+(?:of|is)|for\s+no\s+more\s+than)\s*(?:of\s+)?(${AMT})`, 'i');
const MIN_RE = new RegExp(String.raw`\b(?:over|above|more\s+than|at\s+least|from)\s*(${AMT})`, 'i');
const AROUND_RE = new RegExp(String.raw`\b(?:around|about|roughly|approx(?:imately)?|for)\s*(${AMT})`, 'i');

/** One typed amount → its currency and major units, or null when it cannot be read whole. */
function readAmount(text: string, fallbackCurrency: string): { currency: string | null; major: number } | null {
    const t = text.trim();
    const sign = /^[£₦$€]/.exec(t)?.[0];
    const word = /(pounds?|quid|gbp)\b/i.test(t) ? 'GBP' : /(naira|ngn)\b/i.test(t) ? 'NGN' : null;
    const currency = sign === '£' ? 'GBP' : sign === '₦' ? 'NGN' : sign === '$' ? 'USD' : sign === '€' ? 'EUR' : word ?? fallbackCurrency;
    const m = /(\d[\d,]*(?:\.\d{1,2})?)\s?(k)?/i.exec(t);
    if (!m) return null;
    const digits = m[1].replace(/,/g, '');
    if (!/^\d+(?:\.\d{1,2})?$/.test(digits)) return null;
    const major = Number(digits) * (m[2] ? 1000 : 1);
    return Number.isFinite(major) && major > 0 ? { currency: sign || word ? currency : null, major } : null;
}

// ── HOME_COUNTRY_ENABLED markets: a limit read in the market's own currency ──────────────────────────────────────────────────
//
// A search in pounds or naira (a UK or Nigerian search) reads a typed limit exactly as above, whatever the flag. A search in any
// other currency (only HOME_COUNTRY_ENABLED=1 makes one) reads it in THAT currency: on a Canadian search "under $50" and "under 50
// dollars" are CA$50, "CA$50" / "C$50" / "50 CAD" are too, and "US$50", "£50" or "€50" are another currency (the chat asks for the
// limit in Canadian dollars; nothing is fetched). An amount that runs on into more digits ("$49,99") is not read at all.

/** The currencies read the run 7 way above. */
const CLASSIC_CURRENCIES: ReadonlySet<string> = new Set(['GBP', 'NGN']);
const DOLLAR_CURRENCIES: ReadonlySet<string> = new Set(['USD', 'CAD', 'AUD', 'NZD']);

const CUR_WIDE = String.raw`(?:£|₦|€|(?<![a-z])(?:us|ca|c|au|a|nz)\$|(?<![a-z])\$|(?<![a-z])(?:chf|eur|usd|cad|aud|nzd|gbp|ngn)(?![a-z]))`;
const NUM_WIDE = String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?(?![\d]|[.,]\d)`;
const WORD_WIDE = String.raw`pounds?|quid|naira|gbp|ngn|dollars?|bucks|euros?|eur|usd|cad|aud|nzd|francs?|chf`;
const AMT_WIDE = String.raw`${CUR_WIDE}\s?${NUM_WIDE}(?:\s?k)?|${NUM_WIDE}(?:\s?k)?\s?(?:(?:${WORD_WIDE})\b|[€$](?![\d]))`;
/** A sign or currency word left beside a figure that no limit phrase read (wide markets): unclear, never guessed at. */
const LEFT_SIGN_WIDE_RE = new RegExp(String.raw`(?<![a-z])(?:[a-z]{1,2}\$|chf|eur|usd|cad|aud|nzd)\s?\d|\d\s?(?:${WORD_WIDE}|€|\$)(?![a-z])`, 'i');

/** "$" or a dollar word: the market's own dollar on a dollar search, US dollars on any other. */
function dollarOf(market: string): string {
    return DOLLAR_CURRENCIES.has(market) ? market : 'USD';
}

/** One typed amount on a wide-market search → its currency (null = none written) and major units, or null when not read whole. */
function readAmountWide(text: string, market: string): { currency: string | null; major: number } | null {
    const t = text.trim();
    const pre = /^(?:(us|ca|c|au|a|nz)\$|[£₦$€]|(chf|eur|usd|cad|aud|nzd|gbp|ngn))/i.exec(t);
    const post = new RegExp(String.raw`(?:(${WORD_WIDE})|([€$]))\s*$`, 'i').exec(t);
    const named: Record<string, string> = { us: 'USD', ca: 'CAD', c: 'CAD', au: 'AUD', a: 'AUD', nz: 'NZD' };
    const codeOrWord = (w: string): string => {
        const x = w.toLowerCase();
        if (/^(?:pounds?|quid|gbp)$/.test(x)) return 'GBP';
        if (/^(?:naira|ngn)$/.test(x)) return 'NGN';
        if (/^(?:dollars?|bucks)$/.test(x)) return dollarOf(market);
        if (/^(?:euros?|eur)$/.test(x)) return 'EUR';
        if (/^(?:francs?|chf)$/.test(x)) return 'CHF';
        return x.toUpperCase();
    };
    const sign = (s: string): string => (s === '£' ? 'GBP' : s === '₦' ? 'NGN' : s === '€' ? 'EUR' : dollarOf(market));
    const currency = pre
        ? (pre[1] ? named[pre[1].toLowerCase()] : pre[2] ? codeOrWord(pre[2]) : sign(pre[0]))
        : post ? (post[1] ? codeOrWord(post[1]) : sign(post[2])) : null;
    const m = /(\d[\d,]*(?:\.\d{1,2})?)\s?(k)?/i.exec(t);
    if (!m || !/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?$/.test(m[1])) return null;
    const major = Number(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1);
    return Number.isFinite(major) && major > 0 ? { currency, major } : null;
}

interface LimitReader {
    range: RegExp; maxExcl: RegExp; maxIncl: RegExp; min: RegExp; around: RegExp;
    read: (text: string, currency: string) => { currency: string | null; major: number } | null;
    /** A sign or currency word left beside a figure that no phrase read. */
    leftSign: (rest: string) => boolean;
}

function limitReader(num: string, amt: string, read: LimitReader['read'], leftSign: LimitReader['leftSign']): LimitReader {
    return {
        range: new RegExp(String.raw`(?:\bbetween\s+)?(${amt})\s*(?:-|–|—|to|and)\s*(${amt}|${num}(?:\s?k)?)`, 'i'),
        maxExcl: new RegExp(String.raw`\b(?:under|below|less\s+than|cheaper\s+than)\s*(${amt})`, 'i'),
        maxIncl: new RegExp(String.raw`\b(?:up\s*to|upto|max(?:imum)?|at\s+most|no\s+more\s+than|within|budget\s+(?:of|is)|for\s+no\s+more\s+than)\s*(?:of\s+)?(${amt})`, 'i'),
        min: new RegExp(String.raw`\b(?:over|above|more\s+than|at\s+least|from)\s*(${amt})`, 'i'),
        around: new RegExp(String.raw`\b(?:around|about|roughly|approx(?:imately)?|for)\s*(${amt})`, 'i'),
        read,
        leftSign,
    };
}

/** Pounds and naira: the run 7 patterns above, unchanged. */
const CLASSIC_READER: LimitReader = {
    range: RANGE_RE, maxExcl: MAX_EXCL_RE, maxIncl: MAX_INCL_RE, min: MIN_RE, around: AROUND_RE, read: readAmount,
    leftSign: (rest) => /[£₦$€]\s?\d/.test(rest),
};
const WIDE_READER = limitReader(NUM_WIDE, AMT_WIDE, readAmountWide, (rest) => /[£₦$€]\s?\d/.test(rest) || LEFT_SIGN_WIDE_RE.test(rest));

function readerFor(currency: string): LimitReader {
    return CLASSIC_CURRENCIES.has(currency) ? CLASSIC_READER : WIDE_READER;
}

export interface FindTextInput {
    text: string;
    /** The person's currency and country (their account's, never a guess from the text). */
    currency: string;
    country: string;
}

/**
 * Read a typed find sentence: "find me running shoes under £60", "where's cheapest for an air fryer", "any good headphones up to
 * £40", "a bag for my girlfriend, £30-£50". Only an amount the person typed becomes a cap (budgetSource 'stated'); "around £50"
 * is 'suggested' (enforced, never sent). FAIL-SAFE (a user's sentence): a foreign or unclear amount, or no product named, is a
 * skip (the chat asks one short question), never a guessed cap or a guessed item.
 */
export function findRequestFromText(input: FindTextInput): ShoppingIntentResult {
    const currency = input.currency.trim().toUpperCase();
    const raw = cleanText(input.text, 400);
    const atlas: AtlasAffordabilityData = { price: null, item_query: null, item_label: null, intent: 'find' };
    // GBP and NGN: the run 7 reading exactly. Any other currency (a HOME_COUNTRY_ENABLED market): read in that currency.
    const reader = readerFor(currency);

    const amounts: { start: number; end: number }[] = [];
    const take = (re: RegExp, set: (majors: { currency: string | null; major: number }[]) => void): boolean => {
        const m = re.exec(raw);
        if (!m) return false;
        const read = m.slice(1).filter((g): g is string => typeof g === 'string').map((g) => reader.read(g, currency));
        if (read.some((r) => r === null)) throw new SkipFind('unclear_amount');
        const ok = read as { currency: string | null; major: number }[];
        // A range's second end may have no sign ("£30-50"): it takes the first one's.
        const cur = ok.find((r) => r.currency)?.currency ?? currency;
        if (cur !== currency || ok.some((r) => r.currency !== null && r.currency !== currency)) throw new SkipFind('foreign_currency');
        set(ok);
        amounts.push({ start: m.index, end: m.index + m[0].length });
        return true;
    };

    try {
        if (!take(reader.range, ([lo, hi]) => {
            atlas.price_min = lo.major; atlas.price_max = hi.major; atlas.price_max_inclusive = true;
        })) {
            take(reader.maxExcl, ([v]) => { atlas.price_max = v.major; atlas.price_max_inclusive = false; })
                || take(reader.maxIncl, ([v]) => { atlas.price_max = v.major; atlas.price_max_inclusive = true; })
                || take(reader.around, ([v]) => { atlas.price = v.major; });
            if (atlas.price_max != null) take(reader.min, ([v]) => { atlas.price_min = v.major; });
            else if (atlas.price == null) take(reader.min, ([v]) => { atlas.price_min = v.major; });
        }
    } catch (e) {
        if (e instanceof SkipFind) return { kind: 'skip', reason: e.reason };
        throw e;
    }

    // Any other amount in the sentence that no phrase above read is not a cap, and is not guessed at.
    let rest = raw;
    for (const a of [...amounts].sort((x, y) => y.start - x.start)) rest = `${rest.slice(0, a.start)} , ${rest.slice(a.end)}`;
    if (moneyMentions(rest).some((m) => m.currency !== undefined) || reader.leftSign(rest)) return { kind: 'skip', reason: 'unclear_amount' };
    if (hasUnclearMoney(rest)) return { kind: 'skip', reason: 'unclear_amount' };

    const phrase = rest.replace(FIND_LEAD_RE, ' ');
    atlas.item_query = itemFromPhrase(maskForSearch(phrase));
    return buildShoppingRequest({ atlas, currencyCode: currency, country: input.country });
}

class SkipFind extends Error {
    constructor(public reason: ShoppingSkipReason) {
        super(reason);
    }
}

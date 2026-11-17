// Task 9.5, new: one grocery item's price at one shop, read from a page Parallel fetched in the last 24 hours.
//
// groceryPrice({ item, shop, country, today }) → at most one PriceEvidence, or null. Rule A (BUILD-LOOP-RESUME-4): an outside
// price is evidence, never a plan figure, and it is shown only when that exact amount stands in the page text. The model picks
// which product on the page and QUOTES the text; CODE then checks, against the page text itself:
//  - the quotes are on the page (snippetAppearsIn), and the amount is in the quote with a £ (priceTextSupports);
//  - the regular price is a plain shelf price on its line: not the loyalty price, not "from", "was", per kg / per litre, a
//    multibuy ("Any 2 for £4") or a meal deal (claimedPriceIsQualified, with the loyalty and multibuy parts blanked out);
//  - the loyalty price is the amount the page prints beside the shop's OWN scheme words ("£2.00 Clubcard Price",
//    "Nectar Price £1.50"), lower than the regular price, not a multibuy or meal deal, and with no printed offer date on the
//    product page that is past (an end) or still to come (a start). Anything doubtful drops the loyalty price, keeps the regular;
//  - on a comparison page the shop's name stands beside that amount, nearer than any other shop's;
//  - the page copy is at most MAX_COPY_AGE_DAYS old on Parallel's own date, read with max_age PRICE_MAX_AGE_SECONDS and no
//    cached fallback; it is a single product page about the item (at least half the item's words in its title).
// Sources in order: the shop's own product page, then a comparison page. No evidence → null, never a guess.
//
// What leaves (privacy lines): to Parallel the item words (masked), the shop's public name and domains, and the country. To
// the model the item words and the page text. Nothing about the person. Nothing is kept or reused HERE: run 8 (task 16.1) the
// caller (search/service.ts) keeps a checked price in the price book's searched rows while shareSearchPrices(env) is on, with the
// loyalty offer's end date when the page prints one (groceryLookup, offerEndDay).
//
// SAFE DIRECTION: dropping is always safe (the item is listed as unknown); one wrong price is the failure this avoids.

import type { IsoDay, LoyaltyScheme, PriceEvidence } from '../types';
import { itemFromPhrase, maskForSearch, sanitizeShoppingQuery } from './intent';
import { brandKey, leadingBrand } from '../prices/book';
import {
    claimedPriceIsQualified,
    copyIsTooOld,
    isSamePage,
    looksLikeListingPage,
    looksLikeNonProductUrl,
    majorToMinor,
    markerFitsCurrency,
    moneyTokens,
    NOT_SHOPPER_PRICE_RE,
    priceTextSupports,
    productPageLines,
    sanitizeFreeText,
    snippetAppearsIn,
    urlIsNamedAfterQuery,
    validateOfferUrl,
} from './offers';
import {
    MAX_EXTRACT_URLS,
    MAX_SEARCH_EXCERPT_CHARS,
    EXTRACT_EXCERPT_CHARS,
    EXTRACT_FULL_CONTENT_CHARS,
    ParallelError,
    parsePages,
    payloadWords,
    postJson,
    type ParallelPage,
} from './parallel';
import { MAX_QUERY_WORDS } from './queryGuard';
import {
    COMMON_RULES,
    GROCERY_DEADLINE_MS,
    GROCERY_PAGE_READ_TIMEOUT_MS,
    MAX_COPY_AGE_DAYS,
    MIN_STAGE_MS,
    PASS2_FAILOVER_TIMEOUT_MS,
    PASS2_RESERVE_MS,
    PRICE_MAX_AGE_SECONDS,
    SEARCH_TIMEOUT_MS,
    modelJson,
    neutralize,
} from './pipeline';
import type { LlmClient } from '../types';
import { randomUUID } from 'node:crypto';

// ── Shops ────────────────────────────────────────────────────────────────────

export interface GroceryShop {
    key: string;
    /** As shown ('Tesco'). */
    name: string;
    /** The shop's own site(s). */
    domains: readonly string[];
    /** The shop's own loyalty scheme, if it prints member prices. Only this scheme's price is read at this shop. */
    scheme: LoyaltyScheme | null;
    /** Names a comparison page uses for it, lower-case. */
    aliases: readonly string[];
}

/** The grocers Stash can look up (UK). Public names and domains only. An unknown shop is never searched. */
export const GROCERY_SHOPS: readonly GroceryShop[] = [
    { key: 'tesco', name: 'Tesco', domains: ['tesco.com'], scheme: 'clubcard', aliases: ['tesco'] },
    { key: 'sainsburys', name: "Sainsbury's", domains: ['sainsburys.co.uk'], scheme: 'nectar', aliases: ["sainsbury's", 'sainsburys', 'sainsbury'] },
    { key: 'asda', name: 'Asda', domains: ['asda.com'], scheme: 'asda_rewards', aliases: ['asda'] },
    { key: 'morrisons', name: 'Morrisons', domains: ['groceries.morrisons.com', 'morrisons.com'], scheme: 'more', aliases: ['morrisons'] },
    { key: 'lidl', name: 'Lidl', domains: ['lidl.co.uk'], scheme: 'lidl_plus', aliases: ['lidl'] },
    { key: 'aldi', name: 'Aldi', domains: ['aldi.co.uk', 'groceries.aldi.co.uk'], scheme: null, aliases: ['aldi'] },
    { key: 'waitrose', name: 'Waitrose', domains: ['waitrose.com'], scheme: null, aliases: ['waitrose'] },
    { key: 'ocado', name: 'Ocado', domains: ['ocado.com'], scheme: null, aliases: ['ocado'] },
    { key: 'iceland', name: 'Iceland', domains: ['iceland.co.uk'], scheme: null, aliases: ['iceland'] },
    { key: 'coop', name: 'Co-op', domains: ['coop.co.uk', 'shop.coop.co.uk'], scheme: null, aliases: ['co-op', 'coop'] },
    { key: 'mands', name: 'M&S', domains: ['marksandspencer.com'], scheme: null, aliases: ['m&s', 'marks & spencer', 'marks and spencer'] },
];

/**
 * Price-comparison sites read when the shop's own page gives nothing. A named constant (owner question): only sites that list
 * each shop's price beside the shop's name.
 */
export const GROCERY_COMPARISON_DOMAINS: readonly string[] = ['trolley.co.uk'];

/** The markets grocery lookups cover. NG has no grocer list yet (owner question). */
const GROCERY_MARKETS: Readonly<Record<string, 'GBP'>> = { GB: 'GBP' };

/** The scheme words, as the shops print them. */
const SCHEME_PHRASE: Readonly<Record<LoyaltyScheme, RegExp>> = {
    clubcard: /\bclubcard\s+price\b/gi,
    nectar: /\bnectar\s+price\b/gi,
    more: /\bmore\s+card\s+price\b/gi,
    lidl_plus: /\blidl\s+plus\s+price\b/gi,
    asda_rewards: /\basda\s+rewards\s+price\b/gi,
};
/** Tesco prints the member price BEFORE the words ("£2.00 Clubcard Price £2.50" = £2.00 with Clubcard, £2.50 without). For every
 *  other scheme an amount on both sides of the words is ambiguous, so neither is taken as the loyalty price or the regular one. */
const AMOUNT_BEFORE_WORDS: ReadonlySet<LoyaltyScheme> = new Set(['clubcard']);

/** The shop named in `shop` ("Tesco", "sainsburys", "Sainsbury’s Local"), or null for one we do not know. */
export function findGroceryShop(shop: string): GroceryShop | null {
    const s = shop.toLowerCase().replace(/[’`]/g, "'").replace(/\s+/g, ' ').trim();
    if (!s) return null;
    for (const g of GROCERY_SHOPS) {
        if (g.key === s.replace(/[^a-z]/g, '')) return g;
        if (g.aliases.some((a) => new RegExp(`(?:^|[^a-z])${escapeRe(a)}(?:$|[^a-z])`).test(s))) return g;
    }
    return null;
}

function escapeRe(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hostOf(url: string): string {
    try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
}

function onDomain(url: string, domains: readonly string[]): boolean {
    const h = hostOf(url);
    return domains.some((d) => h === d || h.endsWith(`.${d}`));
}

// ── Payloads (allowlist: item words, shop, country) ──────────────────────────

export interface GrocerySearchPayload {
    search_queries: string[];
    objective: string;
    mode: 'fast';
    max_chars_total: number;
    advanced_settings: { location: string; max_results: number; source_policy: { include_domains: string[] } };
}

export interface GroceryExtractPayload {
    urls: string[];
    objective: string;
    max_chars_total: number;
    advanced_settings: {
        fetch_policy: { max_age_seconds: number; disable_cache_fallback: true; timeout_seconds: number };
        excerpt_settings: { max_chars_per_result: number };
        full_content: { max_chars_per_result: number };
    };
}

const SCHEME_NAME: Readonly<Record<LoyaltyScheme, string>> = {
    clubcard: 'Clubcard', nectar: 'Nectar', more: 'More Card', lidl_plus: 'Lidl Plus', asda_rewards: 'Asda Rewards',
};

const GROCERY_SEARCH_RESULTS = 10;

/** Most characters of the item words a grocery payload carries. */
const GROCERY_ITEM_CHARS = 80;

/** The item words a grocery payload or the model's "wanted item" line may carry (security run A1: product words only), or ''. */
export function groceryPayloadWords(item: string): string {
    return payloadWords(item, GROCERY_ITEM_CHARS, MAX_QUERY_WORDS);
}

/** Built only from the cleaned item words, the shop (from GROCERY_SHOPS, not typed text) and the country code. */
export function buildGrocerySearchPayload(item: string, shop: GroceryShop, country: string): GrocerySearchPayload {
    const q = groceryPayloadWords(item);
    const scheme = shop.scheme ? ` and any ${SCHEME_NAME[shop.scheme]} price` : '';
    return {
        search_queries: [`${q} ${shop.name}`, `${q} ${shop.name} price`],
        objective: `Find the ${shop.name} product page for "${q}" in ${country} showing its price in GBP${scheme}. ` +
            `A price comparison page that lists the ${shop.name} price for it is also useful. Skip recipes, news and category pages.`,
        mode: 'fast',
        max_chars_total: 8000,
        advanced_settings: {
            location: country.toLowerCase(),
            max_results: GROCERY_SEARCH_RESULTS,
            source_policy: { include_domains: [...shop.domains, ...GROCERY_COMPARISON_DOMAINS] },
        },
    };
}

export function buildGroceryExtractPayload(urls: readonly string[], item: string, shop: GroceryShop, timeoutSeconds: number): GroceryExtractPayload {
    const safe: string[] = [];
    for (const u of urls) {
        const ok = validateOfferUrl(u);
        if (ok && !safe.includes(ok)) safe.push(ok);
        if (safe.length >= MAX_EXTRACT_URLS) break;
    }
    const scheme = shop.scheme ? `, the ${SCHEME_NAME[shop.scheme]} price with its words and any offer dates` : '';
    return {
        urls: safe,
        objective: `Read this page for "${groceryPayloadWords(item)}" at ${shop.name}. Quote the product name, the shelf price${scheme}, ` +
            'and any multibuy or meal deal wording exactly as printed.',
        max_chars_total: 12000,
        advanced_settings: {
            // A copy at most a day old, read live if Parallel has none that fresh; never a cached fallback (rule A).
            fetch_policy: { max_age_seconds: PRICE_MAX_AGE_SECONDS, disable_cache_fallback: true, timeout_seconds: Math.max(1, Math.min(60, Math.round(timeoutSeconds))) },
            excerpt_settings: { max_chars_per_result: EXTRACT_EXCERPT_CHARS },
            full_content: { max_chars_per_result: EXTRACT_FULL_CONTENT_CHARS },
        },
    };
}

// ── The model's reading (untrusted) ──────────────────────────────────────────

export const GROCERY_SCHEMA = {
    type: 'OBJECT',
    properties: {
        readings: {
            type: 'ARRAY',
            items: {
                type: 'OBJECT',
                properties: {
                    sourceIndex: { type: 'INTEGER' },
                    isProductPage: { type: 'BOOLEAN' },
                    isWantedItem: { type: 'BOOLEAN' },
                    isAdultProduct: { type: 'BOOLEAN' },
                    title: { type: 'STRING' },
                    price: { type: 'NUMBER', nullable: true },
                    priceText: { type: 'STRING', nullable: true },
                    loyaltyPrice: { type: 'NUMBER', nullable: true },
                    loyaltyText: { type: 'STRING', nullable: true },
                },
                required: ['sourceIndex', 'isProductPage', 'isWantedItem', 'isAdultProduct', 'title'],
            },
        },
    },
    required: ['readings'],
};

export const GROCERY_INSTRUCTION = [
    COMMON_RULES,
    'Task: the data is one or more supermarket or price-comparison pages ([SOURCE n]). For each page about the wanted item at the',
    'wanted shop, return sourceIndex (the n shown), isProductPage (true only for one product; false for a list, search, recipe or',
    'category page), isWantedItem (true only if this product IS the wanted item, not something that merely contains its name),',
    'isAdultProduct, and title (the product name as printed). price = the ordinary shelf price at the wanted shop for ONE unit,',
    'in major units: not a loyalty-card or member price, not a multibuy ("Any 2 for £4"), meal deal, "was" or per kg / per litre',
    'price. priceText = a short verbatim quote containing that price; on a comparison page the quote must include the shop\'s name.',
    'loyaltyPrice and loyaltyText: the member price with its scheme words exactly as printed (e.g. "£2.00 Clubcard Price") and,',
    'if printed, the offer dates; null when the page shows none. Return at most 4 readings.',
].join(' ');

interface GrocerySource {
    url: string;
    title: string | null;
    text: string;
    kind: 'own' | 'comparison';
    copyDay: string | null;
}

// ── Code checks over the page text ───────────────────────────────────────────

const AMOUNT = String.raw`£\s?\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?`;
/** Multibuy and meal-deal wording with its amount: never a unit price, regular or loyalty. */
const MULTIBUY_SEGMENT_RE = new RegExp(
    String.raw`\b(?:any\s+)?\d+\s*(?:for|x)\s*${AMOUNT}|\bmeal\s+deal\b[^£\n]{0,30}${AMOUNT}|${AMOUNT}\s+meal\s+deal\b|` +
    String.raw`\bbuy\s+\d+\s+get\s+\d+\b|\bhalf\s+price\s+when\b|\bmix\s*(?:&|and)\s*match\b[^£\n]{0,30}(?:${AMOUNT})?`,
    'gi',
);
const MULTIBUY_WORDS_RE = /\b(?:any\s+)?\d+\s*(?:for|x)\s*£|\bmeal\s+deal\b|\bbuy\s+\d+\s+get\b|\bmix\s*(?:&|and)\s*match\b|\bhalf\s+price\s+when\b/i;

function norm(s: string): string {
    return s.replace(/[*_`\\]/g, '').replace(/[’]/g, "'").replace(/\s+/g, ' ').trim().toLowerCase();
}

/** The page lines (or two lines joined) that contain the quote, with where they sit. Empty when it cannot be placed. */
export function placesHolding(quote: string, pageText: string): { line: string; index: number }[] {
    const needle = norm(quote);
    if (needle.length < 3) return [];
    const lines = pageText.split('\n').map((l) => l.trim()).filter(Boolean);
    const one = lines.flatMap((l, index) => (norm(l).includes(needle) ? [{ line: l, index }] : []));
    if (one.length > 0) return one;
    const two: { line: string; index: number }[] = [];
    for (let i = 0; i + 1 < lines.length; i++) {
        const joined = `${lines[i]} ${lines[i + 1]}`;
        if (norm(joined).includes(needle)) two.push({ line: joined, index: i });
    }
    return two;
}

/** The page lines (or two lines joined) that contain the quote. Empty when it cannot be placed: nothing is then read from it. */
export function linesHolding(quote: string, pageText: string): string[] {
    return placesHolding(quote, pageText).map((p) => p.line);
}

/** Most page lines between the chosen product's shelf price and its loyalty price (rework round 1): a neighbour's offer further
 *  down the page never attaches to this product. */
export const LOYALTY_LINE_GAP = 3;

interface Segment { start: number; end: number }

interface SchemeHit {
    /** The loyalty amount the page prints beside the words, or null when there is none or it is ambiguous. */
    minor: number | null;
    /** Text to blank out before reading a regular price: the words and every amount that might be the loyalty one. */
    blank: Segment[];
}

/** Every appearance of any scheme's words in `line`, with the amount beside it read by the shop's convention. */
function schemeHits(line: string, scheme: LoyaltyScheme): SchemeHit[] {
    const out: SchemeHit[] = [];
    const tokens = moneyTokens(line, 'GBP').filter((t) => markerFitsCurrency(t.marker, 'GBP'));
    for (const [name, re] of Object.entries(SCHEME_PHRASE) as [LoyaltyScheme, RegExp][]) {
        for (const m of line.matchAll(new RegExp(re.source, 'gi'))) {
            const start = m.index ?? 0;
            const end = start + m[0].length;
            const before = tokens.filter((t) => t.end <= start && /^[ \t:]*$/.test(line.slice(t.end, start))).pop();
            const after = tokens.find((t) => t.start >= end && /^[ \t:]*$/.test(line.slice(end, t.start)));
            const blank: Segment[] = [{ start, end }];
            let minor: number | null = null;
            if (AMOUNT_BEFORE_WORDS.has(name)) {
                const pick = before ?? after;
                if (pick) { minor = pick.minor; blank.push({ start: pick.start, end: pick.end }); }
            } else {
                if (before) blank.push({ start: before.start, end: before.end });
                if (after) blank.push({ start: after.start, end: after.end });
                // Amounts on both sides: which is the member price is not certain, so neither is taken.
                minor = before && after ? null : (before ?? after)?.minor ?? null;
            }
            // Another scheme's words at this shop blank the amount but never give a loyalty price.
            out.push({ minor: name === scheme ? minor : null, blank });
        }
    }
    return out;
}

function blankOut(line: string, segments: readonly Segment[]): string {
    let out = line;
    for (const s of segments) out = out.slice(0, s.start) + ' '.repeat(Math.max(0, s.end - s.start)) + out.slice(s.end);
    return out;
}

/** A line with every loyalty and multibuy part blanked: what is left can hold a plain shelf price. */
function regularOnly(line: string, scheme: LoyaltyScheme | null): string {
    const segs: Segment[] = [];
    for (const h of schemeHits(line, scheme ?? 'clubcard')) segs.push(...h.blank);
    for (const m of line.matchAll(MULTIBUY_SEGMENT_RE)) segs.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
    return blankOut(line, segs);
}

/** Is `minor` a plain shelf price on this line (no loyalty, multibuy, unit-rate or "was/from" beside it)? */
export function plainShelfPrice(line: string, minor: number, scheme: LoyaltyScheme | null): boolean {
    if (NOT_SHOPPER_PRICE_RE.test(line)) return false;
    const left = regularOnly(line, scheme);
    return priceTextSupports(left, minor, 'GBP') === 'ok' && !claimedPriceIsQualified(left, minor, 'GBP');
}

/** Every alias of every shop in a line, as [start, end, shop key]. */
function shopMentions(line: string): { start: number; end: number; key: string }[] {
    const lower = line.toLowerCase().replace(/[’`]/g, "'");
    const out: { start: number; end: number; key: string }[] = [];
    for (const g of GROCERY_SHOPS) {
        for (const a of g.aliases) {
            for (const m of lower.matchAll(new RegExp(`(?<![a-z])${escapeRe(a)}(?![a-z])`, 'g'))) {
                out.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length, key: g.key });
            }
        }
    }
    return out;
}

/** Most characters between a shop's name and its price on a comparison page. */
const SHOP_NEAR_CHARS = 40;

/** On a comparison line: is `minor` printed with this shop's name nearer to it than any other shop's? */
export function namesShopBeside(line: string, shop: GroceryShop, minor: number): boolean {
    const tokens = moneyTokens(line, 'GBP').filter((t) => t.minor === minor && markerFitsCurrency(t.marker, 'GBP'));
    const shops = shopMentions(line);
    return tokens.some((t) => {
        const gap = (s: { start: number; end: number }) => (s.end <= t.start ? t.start - s.end : s.start >= t.end ? s.start - t.end : 0);
        const ours = Math.min(...shops.filter((s) => s.key === shop.key).map(gap));
        const others = Math.min(...shops.filter((s) => s.key !== shop.key).map(gap));
        return Number.isFinite(ours) && ours <= SHOP_NEAR_CHARS && ours < others;
    });
}

// ── Offer dates ──────────────────────────────────────────────────────────────

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MON = String.raw`(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?`;
/**
 * Anything date-shaped: "04/11/2026", "04/11/26", "04/11" (no year), "04-11-2026", "04.11.2026" (dots only with a year, so a
 * price or a size is not a date), "4 Nov", "4th November 2026", "Nov 4". A slash after a decimal ("£0.15/100g") is not a date.
 */
const DATE_TOKEN_RE = new RegExp([
    String.raw`(?<![\d£.,/])(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?(?![\d/]|[.,]\d)`,
    String.raw`(?<![\d£.,])(\d{1,2})\.(\d{1,2})\.(\d{2,4})(?!\d)`,
    String.raw`(?<![\d£.,])(\d{1,2})(?:st|nd|rd|th)?\s+${MON}(?:,?\s+(\d{4}))?`,
    String.raw`\b${MON}\s+(\d{1,2})(?:st|nd|rd|th)?(?![\d:])(?:,?\s+(\d{4}))?`,
].join('|'), 'gi');
/** A line that speaks about an offer: its dates are read; dates on other lines (best before, delivery slots) are not. */
const OFFER_LINE_RE = /\b(?:offers?|valid|ends?|ending|until|till|expires?|expiring|promotion|promo|deal)\b|\b(?:clubcard|nectar|more\s+card|lidl\s+plus|asda\s+rewards)\s+prices?\b/i;
const END_BEFORE_RE = /\b(?:until|till|til|to|ends?|ending|expires?|expiring|end\s+date:?|valid\s+(?:until|till|to)|before|by)\s+(?:on\s+)?(?:[a-z]+day,?\s+)?(?:the\s+)?$/i;
const START_BEFORE_RE = /\b(?:from|starts?|starting|begins?|valid\s+from)\s+(?:on\s+)?(?:[a-z]+day,?\s+)?(?:the\s+)?$/i;
const RANGE_BETWEEN_RE = /^\s*(?:-|–|—|to|until|till|through|thru)\s*$/i;

/** One date token → 'YYYY-MM-DD', or null when it cannot be read. dd/mm with no year is today's year. */
function isoFrom(m: RegExpMatchArray, today: IsoDay): IsoDay | null {
    let d: number; let mo: number; let y: number;
    const yearOr = (v: string | undefined) => (v ? Number(v) : Number(today.slice(0, 4)));
    if (m[1]) { d = Number(m[1]); mo = Number(m[2]); y = yearOr(m[3]); }
    else if (m[4]) { d = Number(m[4]); mo = Number(m[5]); y = Number(m[6]); }
    else if (m[7]) { d = Number(m[7]); mo = MONTHS.indexOf(m[8].slice(0, 3).toLowerCase()) + 1; y = yearOr(m[9]); }
    else { d = Number(m[11]); mo = MONTHS.indexOf(m[10].slice(0, 3).toLowerCase()) + 1; y = yearOr(m[12]); }
    if (y < 100) y += 2000;
    if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y >= 2000 && y < 2100)) return null;
    const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const t = Date.parse(`${iso}T00:00:00Z`);
    // 31/02 parses to 3 March in some engines: the day must survive the round trip.
    return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === iso ? iso : null;
}

/**
 * Does the offer text say this offer is not on `today`? Read line by line, on lines that speak about an offer:
 *  - an END date (after "until / ends / to / expires", or the second of two dates joined by "-", "to", "until") before today;
 *  - a START date (after "from / starts", or the first of such a pair) after today;
 *  - FAIL-SAFE (rework round 1): a date-shaped token that cannot be read, or whose role (start or end) is not clear, also counts:
 *    the loyalty price is dropped and the regular price stays. A date with no year is read in today's year (an offer that
 *    ended "2 Jan" read on 30 Dec is then taken as ended: the same safe direction).
 */
export function offerNotCurrent(text: string, today: IsoDay): boolean {
    for (const line of text.split('\n')) {
        if (!OFFER_LINE_RE.test(line)) continue;
        for (const { iso, role } of offerDates(line, today)) {
            if (!iso || role === null) return true;
            if (role === 'end' && iso < today) return true;
            if (role === 'start' && iso > today) return true;
        }
    }
    return false;
}

/** Every date token on one offer line, read ('YYYY-MM-DD' or null) with its role (start, end, or not clear). */
function offerDates(line: string, today: IsoDay): { iso: IsoDay | null; role: 'start' | 'end' | null }[] {
    const found = [...line.matchAll(DATE_TOKEN_RE)].map((m) => ({ m, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }));
    const role: ('start' | 'end' | null)[] = found.map(() => null);
    found.forEach((t, k) => {
        const prev = found[k - 1];
        const before = line.slice(prev ? prev.end : 0, t.start);
        if (prev && RANGE_BETWEEN_RE.test(before)) { role[k] = 'end'; if (role[k - 1] !== 'end') role[k - 1] = 'start'; }
        else if (END_BEFORE_RE.test(line.slice(0, t.start))) role[k] = 'end';
        else if (START_BEFORE_RE.test(line.slice(0, t.start))) role[k] = 'start';
    });
    return found.map((t, k) => ({ iso: isoFrom(t.m, today), role: role[k] }));
}

/**
 * Task 16.1: the loyalty offer's end date, read from offer lines only: the EARLIEST end date that is today or later, or null when the
 * text prints none (the price is then kept SEARCH_PRICE_FRESH_DAYS). SAFE DIRECTION: the earliest end is taken, so a stored loyalty
 * price is never shown past an end the page printed. Read only after offerNotCurrent said the offer is on today.
 */
export function offerEndDay(text: string, today: IsoDay): IsoDay | null {
    let end: IsoDay | null = null;
    for (const line of text.split('\n')) {
        if (!OFFER_LINE_RE.test(line)) continue;
        for (const { iso, role } of offerDates(line, today)) {
            if (role === 'end' && iso && iso >= today && (end === null || iso < end)) end = iso;
        }
    }
    return end;
}

// ── Checking one reading ─────────────────────────────────────────────────────

function stems(text: string): string[] {
    return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3).map((w) => w.replace(/s$/, ''));
}

/** At least half the item's words (and at least one) in the product's name: a "milk" search is not "milk chocolate"-blind, but it is not "bread". */
function titleFits(title: string, item: string): boolean {
    const want = stems(item);
    if (want.length === 0) return false;
    const have = title.toLowerCase();
    const hits = want.filter((w) => have.includes(w)).length;
    return hits >= Math.max(1, Math.ceil(want.length / 2));
}

/**
 * Pack sizes, in millilitres or grams, written in `text` ("2.272L", "568 ml", "4 Pints", "4X415g", "800G"). A unit price ("£0.85/1 L",
 * "per 100g") is not a size. Live check 17 Nov 2026: for "whole milk 2 pints" at Aldi the model took a 568 ml page (£0.85) in one run
 * and a 2 litre page (£1.69) in another; neither is 2 pints, and both pages say so.
 */
export function packSizes(text: string): { volume: number[]; weight: number[] } {
    const out = { volume: [] as number[], weight: [] as number[] };
    const re = /(\d{1,4}(?:\.\d{1,3})?)\s*(ml|cl|ltrs?|litres?|liters?|l|pints?|pts?|kgs?|kilos?|kilograms?|g|grams?)(?![a-z])/gi;
    for (const m of text.matchAll(re)) {
        const before = text.slice(Math.max(0, (m.index ?? 0) - 6), m.index ?? 0);
        if (/(?:\/|per)\s*$/i.test(before)) continue; // "£0.85/1 L", "£0.09 per 100g"
        const n = Number(m[1]);
        if (!(n > 0)) continue;
        const u = m[2].toLowerCase();
        if (u === 'ml') out.volume.push(n);
        else if (u === 'cl') out.volume.push(n * 10);
        else if (/^(?:l|ltrs?|litres?|liters?)$/.test(u)) out.volume.push(n * 1000);
        else if (/^(?:pints?|pts?)$/.test(u)) out.volume.push(Math.round(n * 568.26));
        else if (/^(?:kgs?|kilos?|kilograms?)$/.test(u)) out.weight.push(n * 1000);
        else out.weight.push(n);
    }
    return out;
}

/** Sizes within 3% are one size ("2.27L" and "4 pints"). */
const sameSize = (a: number, b: number) => Math.abs(a - b) <= 0.03 * Math.max(a, b);

/**
 * True when the wanted item names a size and the page states sizes of the same kind (volume or weight), none of them that size.
 * The page's sizes are read from its own title and heading, else from the lines just above the shelf price (Aldi prints "568 ml"
 * there). A page that states no size is not refused for it.
 */
export function sizeDiffers(item: string, pageTitle: string, pageText: string, shelfIndex: number): boolean {
    const want = packSizes(item);
    if (want.volume.length === 0 && want.weight.length === 0) return false;
    let have = packSizes(pageTitle);
    if (have.volume.length === 0 && have.weight.length === 0) {
        const lines = pageText.split('\n').map((l) => l.trim()).filter(Boolean);
        have = packSizes(lines.slice(Math.max(0, shelfIndex - 3), shelfIndex + 1).join('\n'));
    }
    const differs = (w: number[], h: number[]) => w.length > 0 && h.length > 0 && !w.some((x) => h.some((y) => sameSize(x, y)));
    return differs(want.volume, have.volume) || differs(want.weight, have.weight);
}

export interface GroceryReading {
    sourceIndex?: unknown;
    isProductPage?: unknown;
    isWantedItem?: unknown;
    isAdultProduct?: unknown;
    title?: unknown;
    price?: unknown;
    priceText?: unknown;
    loyaltyPrice?: unknown;
    loyaltyText?: unknown;
}

/** Why a reading was not used (tests and coarse trace only; never page text). */
export type GroceryRejection =
    | 'not_product' | 'wrong_item' | 'unsuitable' | 'missing_price' | 'not_beside_shop' | 'old_copy';

/** One reading checked against its page. The price, or why not. Loyalty problems only drop the loyalty price. */
export function checkGroceryReading(
    r: GroceryReading,
    src: GrocerySource,
    shop: GroceryShop,
    item: string,
    today: IsoDay,
    nowIso: string,
): { ok: true; evidence: PriceEvidence } | { ok: false; reason: GroceryRejection } {
    if (copyIsTooOld(src.copyDay, nowIso, MAX_COPY_AGE_DAYS)) return { ok: false, reason: 'old_copy' };
    if (r.isProductPage !== true || looksLikeListingPage(src.url, src.text)) return { ok: false, reason: 'not_product' };
    // Each must be stated: an unanswered flag is a no.
    if (r.isAdultProduct !== false) return { ok: false, reason: 'unsuitable' };
    const title = sanitizeFreeText(r.title, 140);
    if (r.isWantedItem !== true || !title || !titleFits(title, item) || brandMissing(title, item)) return { ok: false, reason: 'wrong_item' };

    // ── The regular price ────────────────────────────────────────────────
    const amountMinor = majorToMinor(r.price, 'GBP');
    const priceText = sanitizeFreeText(r.priceText, 120);
    if (amountMinor === null || !priceText || !snippetAppearsIn(priceText, src.text)) return { ok: false, reason: 'missing_price' };
    if (priceTextSupports(priceText, amountMinor, 'GBP') !== 'ok') return { ok: false, reason: 'missing_price' };
    const shelf = placesHolding(priceText, src.text).find((p) => plainShelfPrice(p.line, amountMinor, shop.scheme));
    if (!shelf) return { ok: false, reason: 'missing_price' };
    const shelfLine = shelf.line;
    if (src.kind === 'comparison' && !namesShopBeside(shelfLine, shop, amountMinor)) return { ok: false, reason: 'not_beside_shop' };
    // A size named in the item that the page contradicts is another product, whatever the model said.
    if (sizeDiffers(item, pageTitleOf(src), src.text, shelf.index)) return { ok: false, reason: 'wrong_item' };

    const evidence: PriceEvidence = {
        amountMinor,
        currency: 'GBP',
        source: 'search',
        // Never a day after the person's today, whatever date the provider reports (rework round 1).
        seenDay: src.copyDay && src.copyDay < today ? src.copyDay : today,
        shop: shop.name,
        url: src.url,
    };

    // ── The loyalty price (dropped, never guessed, on any doubt) ─────────
    const loyalty = shop.scheme ? loyaltyFrom(r, src, shop, shop.scheme, amountMinor, today, shelf.index) : null;
    if (loyalty !== null && shop.scheme) {
        evidence.loyaltyMinor = loyalty;
        evidence.loyaltyScheme = shop.scheme;
    }
    return { ok: true, evidence };
}

function loyaltyFrom(
    r: GroceryReading, src: GrocerySource, shop: GroceryShop, scheme: LoyaltyScheme, regular: number, today: IsoDay, shelfIndex: number,
): number | null {
    const claimed = majorToMinor(r.loyaltyPrice, 'GBP');
    const text = sanitizeFreeText(r.loyaltyText, 160);
    if (claimed === null || !text || !snippetAppearsIn(text, src.text)) return null;
    if (!(claimed < regular)) return null;
    for (const { line, index } of placesHolding(text, src.text)) {
        if (Math.abs(index - shelfIndex) > LOYALTY_LINE_GAP) continue;
        const hit = schemeHits(line, scheme).find((h) => h.minor === claimed);
        if (!hit) continue;
        // "Any 2 for £4 Clubcard Price", "Meal deal £3.85 Clubcard Price": not a unit price.
        if (MULTIBUY_WORDS_RE.test(line) || MULTIBUY_WORDS_RE.test(text)) return null;
        if (src.kind === 'comparison' && !namesShopBeside(line, shop, claimed)) continue;
        // Any printed offer date on the product page that says it is not on today drops the loyalty price. Shops print it a few
        // lines away ("Offer valid for delivery from ... until ..."), and the product's own page (other products' sections are
        // already cut) holds one offer. SAFE DIRECTION: a stray past date costs the loyalty price, never shows an ended one.
        if (offerNotCurrent(`${text}\n${src.text}`, today)) return null;
        return claimed;
    }
    return null;
}

// ── The lookup ───────────────────────────────────────────────────────────────

export interface GroceryPriceInput {
    /** The item as the person wrote it ("semi skimmed milk", "bread for my mum"). */
    item: string;
    /** The shop as the person or the bank named it ("Tesco", "SAINSBURYS"). */
    shop: string;
    /** ISO 3166-1 alpha-2 ('GB'). */
    country: string;
    /** The person's own day, 'YYYY-MM-DD' (offer end dates are read against it). */
    today: IsoDay;
}

export interface GroceryPriceDeps {
    parallelKey: string;
    llm: Pick<LlmClient, 'structured'>;
    fetchImpl?: typeof fetch;
    now?: () => number;
    /** Overall deadline; defaults to GROCERY_DEADLINE_MS (25 s). */
    deadlineMs?: number;
    /** Coarse, non-sensitive trace (no item, no page text). */
    trace?: (event: GroceryTraceEvent) => void;
}

export type GroceryTraceEvent =
    | { stage: 'search'; ok: boolean; results?: number; errorKind?: string }
    | { stage: 'extract'; ok: boolean; pages?: number; errorKind?: string }
    | { stage: 'model'; ok: boolean; readings?: number }
    | { stage: 'reading'; index: number; kind: 'own' | 'comparison'; outcome: 'price' | GroceryRejection };

/**
 * The cleaned item words that may leave, or '' when the text names no product. A known grocery brand written with a possessive
 * ("McVitie's digestives", "Kellogg's cornflakes": prices/book.ts leadingBrand) is part of the product and is kept; any other leading
 * possessive is taken off as a person's (itemFromPhrase's privacy rule: "Tom's yoghurts" -> "yoghurts"). Without the brand the search
 * was for "digestives 400g" and the shop's own-brand biscuits at 65p answered a McVitie's line (live check, 17 Nov 2026).
 */
export function groceryQuery(item: string): string {
    const masked = withoutContainer(maskForSearch(item));
    const brand = leadingBrand(masked);
    if (brand.words.length > 0) {
        const words = masked.trim().split(/\s+/).filter(Boolean);
        const rest = itemFromPhrase(words.slice(brand.skip).join(' '));
        // A brand alone names no product ("Kellogg's"): nothing to search.
        return rest ? sanitizeShoppingQuery(`${words.slice(brand.skip - brand.words.length, brand.skip).join(' ')} ${rest}`) : '';
    }
    return sanitizeShoppingQuery(itemFromPhrase(masked));
}

const LEAD_WORDS = String.raw`(?:(?:a|an|the|some|one|two|three|four|five|six|half|big|small|large|little|\d{1,2})\s+)*`;
/** What a thing comes in: never the thing. "a loaf of bread" is bread; alone, "loaf", "tin" or "bag" would be searched (a carrier bag's price). */
const CONTAINER_OF = new RegExp(String.raw`^${LEAD_WORDS}(?:loaf|loaves|packs?|packets?|bags?|box|boxes|tins?|cans?|bottles?|jars?|cartons?|tubs?|bunch|bunches|dozen|punnets?|slices?|trays?|tubes?|sachets?|rolls?|bars?|blocks?|pieces?|heads?|pots?|sacks?|multipacks?|sticks?|bulbs?|rashers?|joints?|cases?|crates?)\s+of\s+(?=\S)`, 'i');
/** A measure before "of": the size is kept after the thing ("2 pints of milk" -> "milk 2 pints"). */
const MEASURE_OF = new RegExp(String.raw`^(?:(?:a|an|the|some)\s+)?(?:(\d{1,4}(?:\.\d)?|half a|one|two|three|four|five|six)\s*)?(pints?|litres?|liters?|ltrs?|l|ml|cl|kgs?|kilos?|g|grams?|oz|lbs?)\s+of\s+(\S.*)$`, 'i');
const NUMBER_WORDS: Readonly<Record<string, string>> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', 'half a': '0.5' };

/**
 * The item with its container or measure taken off the front: "a loaf of bread" -> "bread", "tin of heinz beans" -> "heinz beans",
 * "2 pints of milk" -> "milk 2 pints". Left as it is when nothing follows "of". Without this the search tidy-up kept only the first
 * word ("loaf", "tin", "bag"), or nothing at all for "2 pints of milk", so the line was priced as something else or not at all.
 */
export function withoutContainer(item: string): string {
    const text = String(item ?? '').trim();
    const m = MEASURE_OF.exec(text);
    if (m) {
        const n = m[1] ? (NUMBER_WORDS[m[1].toLowerCase()] ?? m[1]) : '1';
        const unit = m[2].toLowerCase();
        // "500g" and "2l" are written closed up; "2 pints" and "2 litres" are not.
        return `${m[3].trim()} ${n}${unit.length <= 3 ? '' : ' '}${unit}`;
    }
    return text.replace(CONTAINER_OF, '');
}

/**
 * UK grocery brands written without a possessive (the possessive ones are prices/book.ts POSSESSIVE_BRANDS). Each is a brand only: a
 * word here never names a kind of food or an everyday word on its own (left out for that reason: Velvet, Plenty, Finish, Comfort,
 * Kettle, Birds, Clover, which a person may type meaning the plain word). Matched as whole words, case and punctuation aside ("coca cola" = "Coca-Cola").
 */
export const PLAIN_GROCERY_BRANDS: readonly string[] = [
    'heinz', 'lurpak', 'warburtons', 'hovis', 'kingsmill', 'cadbury', 'walkers', 'pringles', 'doritos', 'coca cola', 'pepsi', 'fanta',
    'sprite', 'tango', 'irn bru', 'red bull', 'lucozade', 'ribena', 'robinsons', 'tropicana', 'innocent', 'pg tips', 'yorkshire tea',
    'tetley', 'twinings', 'kenco', 'nescafe', 'nescafé', 'douwe egberts', 'lavazza', 'yeo valley', 'muller', 'müller', 'activia',
    'danone', 'cathedral city', 'philadelphia', 'anchor', 'flora', 'utterly butterly', 'country life', 'arla', 'cravendale', 'alpro',
    'oatly', 'weetabix', 'shreddies', 'cheerios', 'quaker', 'alpen', 'dorset cereals', 'nutella', 'marmite', 'bovril', 'oxo', 'bisto',
    'dolmio', 'loyd grossman', 'birds eye', 'mccain', 'goodfellas', 'chicago town', 'richmond', 'wall\'s', 'mars', 'galaxy', 'twix',
    'kitkat', 'nestle', 'nestlé', 'haribo', 'maltesers', 'andrex', 'cushelle', 'fairy', 'persil', 'ariel',
    'lenor', 'dettol', 'domestos', 'colgate', 'aquafresh', 'oral b', 'pampers', 'huggies', 'whiskas', 'felix',
    'pedigree', 'baxters', 'napolina', 'princes', 'john west', 'old el paso', 'schwartz', 'tilda', 'uncle bens', 'mutti', 'hartleys',
    'bonne maman', 'stork', 'silver spoon', 'tate & lyle', 'mr kipling', 'jaffa', 'fox\'s', 'hobnobs', 'oreo', 'ritz',
    'carr\'s', 'tyrrells', 'hula hoops', 'quavers', 'monster munch', 'mini cheddars', 'actimel', 'yakult', 'evian', 'volvic',
    'buxton', 'highland spring', 'schweppes', 'fever tree', 'dr pepper', 'vimto', 'bird\'s', 'colmans', 'hellmanns', 'branston',
];
const brandWordsOf = (text: string): string[] => text.toLowerCase().replace(/[^\p{L}\p{N}&\s-]/gu, '').split(/[\s-]+/).filter(Boolean);
const PLAIN_BRANDS: readonly string[][] = PLAIN_GROCERY_BRANDS.map(brandWordsOf);

/** The plain brands the item names, as their words ("heinz baked beans" -> [['heinz']]). */
function plainBrandsIn(item: string): string[][] {
    const words = brandWordsOf(item);
    return PLAIN_BRANDS.filter((b) => words.some((_, i) => b.every((w, k) => words[i + k] === w)));
}

/**
 * The item names a brand and the product's name does not carry it: another brand's product, or the shop's own. A brand written with a
 * possessive counts when it leads the item (prices/book.ts leadingBrand); a plain one (PLAIN_GROCERY_BRANDS) anywhere in it.
 */
function brandMissing(title: string, item: string): boolean {
    const possessive = leadingBrand(item).words;
    if (possessive.length > 0) {
        const have = new Set(title.split(/\s+/).map(brandKey));
        if (!possessive.every((w) => have.has(w))) return true;
    }
    const titleWords = brandWordsOf(title);
    return plainBrandsIn(item).some((b) => !titleWords.some((_, i) => b.every((w, k) => titleWords[i + k] === w)));
}

/** Pages of each kind that are read (one extract call, at most MAX_EXTRACT_URLS in all). */
const OWN_PAGES_TO_READ = 2;
const COMPARISON_PAGES_TO_READ = 2;
const MAX_GROCERY_PAGE_CHARS = 5_000;

/**
 * One product's key from its page address: the shop's product number when the path has one (Tesco lists one product at both
 * /groceries/en-GB/products/254889250 and /shop/en-GB/products/254889250; Asda at /product/x/x/5832636 and /product/<slug>/5832636),
 * else the path. Live check 17 Nov 2026: both of Kenco's two page reads went to one Tesco product this way.
 */
export function productPageKey(url: string): string {
    try {
        const u = new URL(url);
        const path = u.pathname.toLowerCase().replace(/\/+$/, '');
        const numbers = path.match(/\d{5,}/g);
        return `${hostOf(url)}|${numbers ? numbers[numbers.length - 1] : path}`;
    } catch {
        return url;
    }
}

/**
 * A comparison page for another shop's own-brand product ("ASDA British Whole Milk (6pts)" when the shop is Lidl): it cannot carry the
 * wanted shop's price for the item, so it is not read. Live check 17 Nov 2026: every Lidl milk and bread lookup spent its comparison
 * reads on Asda, Morrisons and Sainsbury's own brands.
 */
export function anotherShopsOwn(title: string | null, shop: GroceryShop): boolean {
    const t = (title ?? '').toLowerCase().replace(/[’`]/g, "'").trim();
    return GROCERY_SHOPS.some((g) => g.key !== shop.key && g.aliases.some((a) => t.startsWith(`${a} `)));
}

/** The search results in order, a product already listed under another address left out. */
function onePerProduct(pages: readonly ParallelPage[]): ParallelPage[] {
    const seen = new Set<string>();
    return pages.filter((p) => {
        const k = productPageKey(p.url);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
    });
}

/** Thrown for a provider failure the caller must see (auth, payment, the ceiling): never turned into "no price". */
export class GroceryLookupFailed extends Error {
    constructor(public kind: string, public status: number | null = null) {
        super(`grocery lookup ${kind}`);
        this.name = 'GroceryLookupFailed';
    }
}

/**
 * At most one PriceEvidence for `item` at `shop`, or null when no page proves one. Throws GroceryLookupFailed when the search
 * itself failed (so the caller can tell "no price" from "could not look"). Makes at most two Parallel requests (one search, one
 * extract) and one model call.
 */
export async function groceryPrice(input: GroceryPriceInput, deps: GroceryPriceDeps): Promise<PriceEvidence | null> {
    return (await groceryLookup(input, deps))?.evidence ?? null;
}

/** What groceryLookup found: the checked evidence, and the loyalty offer's end date when the page printed one (task 16.1). */
export interface GroceryFound {
    evidence: PriceEvidence;
    loyaltyEnds: IsoDay | null;
    /**
     * The matched page's OWN title and first heading (from the page Parallel read, never the model's words), so the caller keeps a
     * price only under an item key the page really names (prices/book.ts titleCoversItemKey). '' when the page has neither.
     */
    title: string;
}

/** A page's own title and its first '# ' heading, one per line (the words the shop prints for the product). */
export function pageTitleOf(src: Pick<GrocerySource, 'title' | 'text'>): string {
    const heading = /^#\s+(.+)$/m.exec(src.text)?.[1] ?? '';
    return [src.title ?? '', heading].map((t) => t.trim()).filter(Boolean).join('\n').slice(0, 400);
}

/** groceryPrice, with the loyalty offer's end date (task 16.1). The same requests, the same checks, the same evidence. */
export async function groceryLookup(input: GroceryPriceInput, deps: GroceryPriceDeps): Promise<GroceryFound | null> {
    const now = deps.now ?? Date.now;
    const trace = deps.trace ?? (() => {});
    const country = input.country.trim().toUpperCase();
    if (GROCERY_MARKETS[country] !== 'GBP') return null;
    const shop = findGroceryShop(input.shop);
    if (!shop) return null;
    const item = groceryQuery(input.item);
    if (!item) return null;
    // Security run A1: what may leave (the payloads, the model's wanted line). Nothing left of it: nothing is sent.
    const sendWords = groceryPayloadWords(item);
    if (!sendWords) return null;

    const startedAt = now();
    const deadlineAt = startedAt + (deps.deadlineMs ?? GROCERY_DEADLINE_MS);
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), Math.max(1, deadlineAt - now()));
    const left = () => deadlineAt - now();
    const parallel = { apiKey: deps.parallelKey, fetchImpl: deps.fetchImpl };
    try {
        // 1. One search, on the shop's own site and the comparison sites only.
        let found: ParallelPage[];
        try {
            const raw = await postJson(parallel, '/v1/search', buildGrocerySearchPayload(item, shop, country), {
                timeoutMs: Math.min(SEARCH_TIMEOUT_MS, left()), signal: abort.signal,
            });
            found = parsePages(raw, MAX_SEARCH_EXCERPT_CHARS);
            trace({ stage: 'search', ok: true, results: found.length });
        } catch (e) {
            const kind = e instanceof ParallelError ? e.kind : 'unknown';
            trace({ stage: 'search', ok: false, errorKind: kind });
            throw new GroceryLookupFailed(kind, e instanceof ParallelError ? e.status : null);
        }
        const usable = (p: ParallelPage) => !looksLikeNonProductUrl(p.url) && !urlIsNamedAfterQuery(p.url, item);
        const own = onePerProduct(found.filter((p) => onDomain(p.url, shop.domains) && usable(p))).slice(0, OWN_PAGES_TO_READ);
        const comparison = onePerProduct(found.filter((p) => onDomain(p.url, GROCERY_COMPARISON_DOMAINS) && usable(p) && !anotherShopsOwn(p.title, shop)))
            .slice(0, COMPARISON_PAGES_TO_READ);
        const wanted = [...own.map((p) => ({ url: p.url, kind: 'own' as const })), ...comparison.map((p) => ({ url: p.url, kind: 'comparison' as const }))];
        if (wanted.length === 0) return null;

        // 2. One extract call for those pages: a copy at most a day old, no cached fallback.
        const readMs = Math.min(GROCERY_PAGE_READ_TIMEOUT_MS, left() - PASS2_RESERVE_MS);
        if (readMs < MIN_STAGE_MS) return null;
        let pages: ParallelPage[];
        try {
            const raw = await postJson(parallel, '/v1/extract', buildGroceryExtractPayload(wanted.map((w) => w.url), item, shop, Math.max(1, Math.floor(readMs / 1000) - 1)), {
                timeoutMs: readMs, signal: abort.signal,
            });
            pages = parsePages(raw, EXTRACT_EXCERPT_CHARS);
            trace({ stage: 'extract', ok: true, pages: pages.length });
        } catch (e) {
            const kind = e instanceof ParallelError ? e.kind : 'unknown';
            trace({ stage: 'extract', ok: false, errorKind: kind });
            throw new GroceryLookupFailed(kind, e instanceof ParallelError ? e.status : null);
        }
        const nowIso = new Date(now()).toISOString();
        const sources: GrocerySource[] = [];
        for (const w of wanted) {
            const page = pages.find((p) => isSamePage(p.url, w.url));
            if (!page) continue;
            const body = page.fullContent || page.excerpts.join('\n');
            const text = productPageLines(body).join('\n').slice(0, MAX_GROCERY_PAGE_CHARS);
            if (!text.trim() || copyIsTooOld(page.acquiredDay, nowIso, MAX_COPY_AGE_DAYS)) continue;
            sources.push({ url: w.url, title: page.title, text, kind: w.kind, copyDay: page.acquiredDay });
        }
        if (sources.length === 0) return null;
        // No amount on any page (Lidl's "See in store for price"): nothing the model could quote, so it is not asked.
        if (!sources.some((src) => new RegExp(AMOUNT).test(src.text))) return null;

        // 3. One model call: which product, and the quotes. Everything it says is checked below.
        const modelMs = Math.min(PASS2_FAILOVER_TIMEOUT_MS, left());
        const nonce = randomUUID().replace(/-/g, '');
        const wantedBlock = `Wanted item: ${sendWords}\nWanted shop: ${shop.name}${shop.scheme ? ` (loyalty scheme: ${SCHEME_NAME[shop.scheme]})` : ''}\nCurrency: GBP. Country: ${country}.`;
        const data = sources.map((s, i) => `[SOURCE ${i}] ${s.kind === 'own' ? `${shop.name} page` : 'comparison page'}: ${neutralize(s.title ?? '', 160)}\n${neutralize(s.text, MAX_GROCERY_PAGE_CHARS)}`).join('\n\n');
        let readings: GroceryReading[];
        try {
            const out = await modelJson({
                llm: deps.llm, system: GROCERY_INSTRUCTION, prompt: `${wantedBlock}\n\n<data id="${nonce}">\n${data}\n</data>`,
                schema: GROCERY_SCHEMA, timeoutMs: modelMs, requiredKey: 'readings', signal: abort.signal,
            }) as { readings?: unknown };
            readings = Array.isArray(out.readings) ? (out.readings as unknown[]).slice(0, 8).map((r) => (r && typeof r === 'object' ? r : {}) as GroceryReading) : [];
            trace({ stage: 'model', ok: true, readings: readings.length });
        } catch {
            trace({ stage: 'model', ok: false });
            throw new GroceryLookupFailed('model');
        }

        // 4. Code: the shop's own page first, then a comparison page. The first reading that passes every check wins.
        for (let i = 0; i < sources.length; i++) {
            for (const r of readings.filter((x) => x.sourceIndex === i)) {
                const res = checkGroceryReading(r, sources[i], shop, item, input.today, nowIso);
                trace({ stage: 'reading', index: i, kind: sources[i].kind, outcome: res.ok ? 'price' : res.reason });
                if (res.ok) {
                    const loyaltyEnds = res.evidence.loyaltyMinor !== undefined
                        ? offerEndDay(`${sanitizeFreeText(r.loyaltyText, 160)}\n${sources[i].text}`, input.today)
                        : null;
                    return { evidence: res.evidence, loyaltyEnds, title: pageTitleOf(sources[i]) };
                }
            }
        }
        return null;
    } finally {
        clearTimeout(timer);
    }
}

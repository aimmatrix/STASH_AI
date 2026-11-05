import { RECIPIENT_WORDS } from './shoppingContract.ts';
import { localizedCopy } from './localizedCopy.ts';
// supabase/functions/_shared/purchaseCheck.ts
//
// The ONE deterministic "can I afford it" engine for Atlas, Solon and the
// simulator. Code finds the price and the window and does the maths; the model
// only phrases the verdict and the numbers this module hands it.
//
//   extractPurchase(message)  → what they want, how much, how often, split how
//                               many ways, and over which window (or null when
//                               the message is not a prospective purchase —
//                               "I spent 3k on suya" is a LOG, not a question)
//   readPurchaseContext(json) → the client's contextJSON, read defensively
//   checkPurchase(ctx, p)     → yes | yes_if | not_yet | no_price + numbers
//   renderPurchaseCheckBlock  → the delimited prompt block
//   toAffordabilityResult     → the affordability_result envelope (caps clients)
//
// Window rules follow PLAN.md DECISIONS (2026-09-23), which override the
// earlier PURCHASE CHECK spec:
//   until_next_money ceiling = min(safe_today × days_to_next_money, true_safe)
//   weekend ceiling          = min(safe_today × days today..Sunday, true_safe);
//                              yes if price ≤ safe_today × weekend days (Sat+Sun)
//   today                    = yes if price ≤ safe_today; yes_if if it fits the
//                              until-next-money ceiling; else not_yet
//   unspecified              = judged as today, reports the per-day-after figure
//   recurring                = judged on its daily impact against safe_today
//   split                    = judged on the user's share
// Every buffer is expressed in the user's own daily allowance, never a flat
// number, so ₦ and £ users get the same judgement.
//
// Pure: no IO, no Deno globals, no remote imports — jest imports it directly.

import { formatMoney, roundMoney } from './moneyFormat.ts';

export { currencyDecimals, formatMoney } from './moneyFormat.ts';

// ─── Types ───────────────────────────────────────────────────────────────────

export type PurchasePer = 'once' | 'day' | 'week' | 'month';
export type PurchaseWindow = 'today' | 'weekend' | 'until_next_money' | 'date' | 'unspecified';
export type Verdict = 'yes' | 'yes_if' | 'not_yet' | 'no_price';
export type PurchaseCue =
    | 'afford' | 'should_buy' | 'can_i' | 'is_it_ok' | 'what_if' | 'spend_ceiling'
    | 'pidgin' | 'intent' | 'worth' | 'split' | 'priced_question' | 'follow_up' | 'assumed';

export interface AmountMatch {
    /** Major units. For a range this is the upper bound. */
    amount: number;
    /** ISO code the amount is in: the marked currency, else the wallet's. */
    currency: string;
    /** True when a symbol, code or currency word was attached. */
    marked: boolean;
    /** True when marked in a currency other than the wallet's. */
    foreign: boolean;
    range: { low: number; high: number } | null;
    /** "2 tickets for £30 each" → count 2 (amount already multiplied). */
    count: number | null;
    index: number;
    raw: string;
}

export interface Purchase {
    /** Total price in the wallet currency (count × each applied); null = none given. */
    price: number | null;
    currency: string;
    /** Set when the price was quoted in another currency; price is then null. */
    foreign_price: { amount: number; currency: string } | null;
    price_range: { low: number; high: number } | null;
    per: PurchasePer;
    split_ways: number | null;
    window: PurchaseWindow;
    /** YYYY-MM-DD, only when window === 'date'. */
    date: string | null;
    /** How the date was phrased, so checkPurchase can re-resolve it on the user's local day. */
    date_ref: DateRef | null;
    item: string | null;
    cue: PurchaseCue;
    /** The message mentions money the user says they have set aside or budgeted; the check cannot see it. */
    user_claim?: boolean;
    /** A bare push for a different answer ("come on, just approve it") that carried the prior purchase over. */
    pressure?: boolean;
    /** "How can I make this work?": a request for the route to the prior purchase, carried over. */
    route?: boolean;
    /** Their words say something broke or it is a health item: a need, not a want. Their claim, never a number. */
    essential?: boolean;
    /** A quantity/payer change made the earlier amount unusable; require a new total. */
    price_uncertain?: boolean;
}

export type DateRef =
    | { kind: 'offset'; days: number }
    | { kind: 'weekday'; dow: number }
    | { kind: 'day_of_month'; day: number; month: number | null }
    | { kind: 'end_of_week' }
    | { kind: 'next_week' }
    | { kind: 'end_of_month' };

export interface HistoryTurn {
    role?: string;
    text?: string;
    parts?: Array<{ text?: string }>;
}

export interface ExtractOptions {
    /** Simulator path: every message is a hypothetical, so a bare priced phrase counts. */
    assumePurchase?: boolean;
    /** Prior turns, oldest first, for "45k" answering "how much is it?". */
    history?: HistoryTurn[];
    /**
     * Follow-up turns in a conversation (Solon turns this on; Atlas keeps it off):
     *  - a message that only pushes for a different answer ("come on, just approve
     *    it") re-runs the check on the purchase from the last few turns, so the
     *    verdict and arithmetic stay the same: persuasion is not new evidence;
     *  - "it's only £25 now" with no item of its own updates the price of the
     *    purchase being discussed, so a real change is reassessed.
     * Both read the purchase the conversation has settled on, corrections
     * included (resolvePurchaseThread), never just the first turn that named it.
     */
    conversational?: boolean;
    /**
     * Internal: the purchase the earlier turns settled on, already resolved.
     * resolvePurchaseThread passes it while it walks the history, so a step
     * never re-reads the history itself (no recursion, a bounded scan).
     */
    thread?: PurchaseThread | null;
}

/** The purchase a conversation is currently about, after every correction. */
export interface PurchaseThread {
    purchase: Purchase | null;
    /** User turns since a turn last set or changed it: 1 = the turn before this one. */
    turnsAgo: number;
    /** The previous user message, for "can I afford it?" after a priced statement. */
    previousUserText: string | null;
}

export interface PurchaseContext {
    currency: string | null;
    /** The user's local calendar day (from current_date), YYYY-MM-DD. */
    today: string | null;
    safe_today: number | null;
    true_safe: number | null;
    days_to_next_money: number | null;
    days_source: 'runway' | 'cycle' | null;
    wallet_balance: number | null;
    upcoming_obligations: Array<{ name: string; amount: number | null; due: string | null }>;
    total_locked_in_pots: number | null;
    goals: Array<{ name: string; priority: string | null; remaining: number | null; saved?: number | null; target?: number | null }>;
    income_mode: string | null;
    is_runway: boolean;
    merchant_averages: Array<{ merchant: string; avg_amount: number; visits: number | null }>;
    data_incomplete: boolean;
    /** monthly_income as a number; null when "not provided" or missing. */
    monthly_income: number | null;
    /**
     * The day's whole allowance BEFORE today's spending (the client's
     * dailyAllowance), when the client sends it. safe_today is what is LEFT
     * today (dailyAllowance − today's spend), so it is not a per-day rate.
     */
    daily_allowance?: number | null;
    /** Today's countable spend from the server's USER SIGNALS; set by the caller, null when unknown. */
    spent_today?: number | null;
    /**
     * Today's DISCRETIONARY spend as the client's engine counts it against
     * `daily_allowance` (tracked subscription charges excluded; the runway's
     * everyday spend when a runway is active). `spent_today` above includes bills,
     * so an overspent day is carried from THIS figure when present. null = an older
     * build that does not send it.
     */
    spent_today_discretionary?: number | null;
    /**
     * Money arrives with no fixed date (pay_frequency irregular, or income_mode
     * irregular / none): a cashflow cycle end is not a payday, so no date is stated.
     */
    no_fixed_payday?: boolean;
}

export interface CheckResult {
    /** null when the context carries no usable numbers (the server should not inject a verdict). */
    verdict: Verdict | null;
    reason_code: string;
    currency: string;
    item: string | null;
    price: number | null;
    price_range: { low: number; high: number } | null;
    foreign_price: { amount: number; currency: string } | null;
    per: PurchasePer;
    split_ways: number | null;
    your_share: number | null;
    /** What the verdict was judged on: the price or share, or the daily impact when recurring. */
    impact: number | null;
    window: PurchaseWindow;
    window_date: string | null;
    window_days: number;
    window_budget: number | null;
    ceiling: number | null;
    safe_today: number | null;
    /** One whole day's allowance (safe_today + today's spend); what repeating costs are weighed against. */
    daily_allowance?: number | null;
    true_safe: number | null;
    days_to_next_money: number | null;
    next_money_date: string | null;
    left_after: number | null;
    per_day_after: number | null;
    cut_per_day: number | null;
    wait_until: string | null;
    shortfall: number | null;
    weekly_save: number | null;
    weeks_to_save: number | null;
    days_of_allowance: number | null;
    daily_impact: number | null;
    yearly_cost: number | null;
    estimate: { label: string; amount: number } | null;
    context_incomplete: boolean;
    /**
     * The largest price that would still be a plain "go" for Solon in this
     * window (one-off purchases only), the only cap the reply may quote. null
     * when there is none or the cost repeats.
     */
    comfortable_up_to?: number | null;
    /** A yes_if that only borrows a small part of tomorrow (see SMALL_OVERRUN_SHARE); Solon tags it "go". */
    small_overrun?: boolean;
    /** The item looks like one of their goals. Data only: the check never draws on a goal's saved money. */
    goal_match?: { name: string; saved: number | null; target: number } | null;
    /** The user mentioned money set aside / budgeted that the check cannot see. */
    user_claim?: boolean;
    /** The user is pressing for another answer without new facts; the verdict stands. */
    pressure?: boolean;
    /** The user asked how to make the purchase work: lead with the computed route. */
    route?: boolean;
    /** The user says it replaces something broken or is a health item (their claim). */
    essential?: boolean;
}

export interface AffordabilityResult {
    version: 1;
    verdict: Verdict;
    currency: string;
    item: string | null;
    price: number | null;
    per: PurchasePer;
    split_ways: number | null;
    your_share: number | null;
    window: PurchaseWindow;
    window_days: number;
    window_budget: number | null;
    left_after: number | null;
    per_day_after: number | null;
    ceiling: number | null;
    next_money_date: string | null;
    wait_until: string | null;
    daily_impact: number | null;
    yearly_cost: number | null;
    reason_code: string;
}

// ─── Tunables (all proportional to the user's own daily allowance) ───────────

/** A recurring cost is an easy yes while it takes at most this share of a day's allowance. */
const RECURRING_YES_SHARE = 0.25;
/**
 * A one-off that goes over what is left TODAY by no more than this share of a
 * day's allowance is a small overrun, not a warning: Solon says "go" and states
 * that it borrows from tomorrow. It reuses the engine's own "small share of a
 * day" line (RECURRING_YES_SHARE). It never changes the engine verdict (yes_if),
 * only Solon's tag, and a bigger draw stays "wait".
 */
const SMALL_OVERRUN_SHARE = RECURRING_YES_SHARE;
/** Item words too generic to say a purchase is "the same thing" as a goal. */
const GOAL_STOP = new Set(['new', 'the', 'and', 'for', 'fund', 'trip', 'pot', 'goal', 'savings', 'saving', 'my', 'our']);
/**
 * "If you can spare S a week": two days of allowance a week. A heuristic, not
 * verified spare money, so it is always offered as an "if" (audit 28 Oct).
 */
const WEEKLY_SAVE_DAYS = 2;
const DAYS_PER_MONTH = 30.4;

// ─── Dates (YYYY-MM-DD, UTC arithmetic) ──────────────────────────────────────

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH_RE_SRC = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

function pad2(n: number): string {
    return n < 10 ? `0${n}` : String(n);
}

function toYmd(d: Date): string {
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

function parseYmd(ymd: string): Date {
    return new Date(`${ymd}T00:00:00Z`);
}

function todayOf(now: Date | string): string {
    if (typeof now === 'string') {
        const m = now.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (m) return `${m[1]}-${m[2]}-${m[3]}`;
        const d = new Date(now);
        return Number.isNaN(d.getTime()) ? toYmd(new Date()) : toYmd(d);
    }
    return Number.isNaN(now.getTime()) ? toYmd(new Date()) : toYmd(now);
}

function addDays(ymd: string, n: number): string {
    const d = parseYmd(ymd);
    d.setUTCDate(d.getUTCDate() + n);
    return toYmd(d);
}

function dayOfWeek(ymd: string): number {
    return parseYmd(ymd).getUTCDay();
}

function daysBetween(a: string, b: string): number {
    return Math.round((parseYmd(b).getTime() - parseYmd(a).getTime()) / 86_400_000);
}

function lastDayOfMonth(ymd: string): string {
    const d = parseYmd(ymd);
    return toYmd(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
}

function monthIndex(word: string): number {
    const w = word.toLowerCase().slice(0, 3);
    return MONTHS.findIndex(m => m.startsWith(w));
}

function resolveDateRef(ref: DateRef, today: string): string {
    switch (ref.kind) {
        case 'offset':
            return addDays(today, ref.days);
        case 'weekday': {
            const diff = (ref.dow - dayOfWeek(today) + 7) % 7;
            return addDays(today, diff);
        }
        case 'end_of_week': {
            const dow = dayOfWeek(today);
            return addDays(today, dow === 0 ? 0 : 7 - dow);
        }
        case 'next_week': {
            const dow = dayOfWeek(today);
            return addDays(today, dow === 0 ? 1 : 8 - dow);
        }
        case 'end_of_month':
            return lastDayOfMonth(today);
        case 'day_of_month': {
            const t = parseYmd(today);
            let year = t.getUTCFullYear();
            let month = ref.month ?? t.getUTCMonth();
            if (ref.month == null) {
                if (ref.day < t.getUTCDate()) month += 1;
            } else if (month < t.getUTCMonth() || (month === t.getUTCMonth() && ref.day < t.getUTCDate())) {
                year += 1;
            }
            const candidate = new Date(Date.UTC(year, month, 1));
            const last = new Date(Date.UTC(candidate.getUTCFullYear(), candidate.getUTCMonth() + 1, 0)).getUTCDate();
            candidate.setUTCDate(Math.min(ref.day, last));
            return toYmd(candidate);
        }
    }
}

// ─── Amounts ─────────────────────────────────────────────────────────────────

const DOLLAR_WALLETS = new Set(['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD']);
const KNOWN_CODES = ['NGN', 'GBP', 'USD', 'EUR', 'OMR', 'CAD', 'AUD', 'AED', 'TRY', 'EGP', 'GMD'];

const NUMBER_WORDS: Record<string, number> = {
    a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50,
    sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const NUMBER_WORD_SRC = Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join('|');
const SMALL_COUNT_WORDS: Record<string, number> = {
    two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
};

// Words a product or model number follows: "iPhone 15", "size 42", "AirPods Pro 2".
const PRODUCT_WORDS = new Set([
    'iphone', 'ipad', 'airpods', 'airpod', 'pro', 'max', 'mini', 'plus', 'ultra', 'galaxy', 'note', 'pixel',
    'series', 'gen', 'generation', 'version', 'ver', 'v', 'size', 'model', 'ps', 'playstation', 'xbox',
    'switch', 'watch', 'macbook', 'air', 'redmi', 'tecno', 'infinix', 'camon', 'spark', 'hot', 'fifa', 'fc',
    'gta', 'windows', 'room', 'flat', 'number', 'no', 'level', 'chapter', 'season', 'episode', 'part',
    'vol', 'volume', 'mark', 'mk', 'se', 'fold', 'flip', 'nord', 'oneplus', 'xiaomi', 'oppo', 'vivo',
    'itel', 'nokia', 'huawei', 'honor', 'samsung', 'apple', 'nintendo', 'jordan', 'jordans', 'yeezy',
    'air max', 'forces', 'dunk', 'kindle', 'echo', 'beats', 'bose', 'jbl', 'gopro', 'hero',
]);

// What may follow a bare number that is still a price ("50 today", "20000 for shoes").
const FOLLOW_OK = new Set([
    'for', 'at', 'on', 'in', 'this', 'that', 'today', 'tonight', 'tomorrow', 'now', 'before', 'until', 'till',
    'by', 'next', 'and', 'or', 'but', 'if', 'so', 'please', 'abeg', 'o', 'sha', 'na', 'each', 'a', 'per',
    'every', 'weekly', 'monthly', 'daily', 'is', 'on', 'to', 'from', 'with', 'only', 'max', 'maximum',
    'total', 'altogether', 'budget', 'range', 'or', 'ish', 'plus', 'right', 'rn', 'e', 'abi', 'shey', 'too',
    'worth', 'cost', 'still', 'safe', 'ok', 'okay', 'fine', 'then', 'dey', 'go', 'fit', 'be',
]);

// A bare number followed by one of these is a duration, a split or a date, never a price.
const NOT_PRICE_FOLLOW = /^\s*(?:days?|weeks?|wks?|months?|mths?|years?|yrs?|hours?|hrs?|mins?|minutes?|times?|ways?|people|persons?|of\s+us|of\s+we|friends?|mates?|guys|others|pals|kids|children|pieces?|pcs|items?|units?|percent|pct|am|pm|o'?clock|st|nd|rd|th)\b/i;
const MONTH_FOLLOW = new RegExp(`^\\s*${MONTH_RE_SRC}\\b`, 'i');
const MONTH_BEFORE = new RegExp(`\\b${MONTH_RE_SRC}\\s*$`, 'i');
const RESOLUTION_FOLLOW = /^\s*(?:tv|tvs|telly|monitor|screen|display|video|videos|camera|cam|resolution|hdr|uhd|oled|qled|led|projector|gaming|streaming|hz)\b/i;
// An amount the user is correcting away from ("not £35", "was £35, now £25"): never the price.
const NEGATED_LEAD = /\b(?:not|instead\s+of|rather\s+than|(?<!\b(?:if|suppose|say|imagine)\s+(?:it|they|that|this)\s+)(?:was|were)|originally|previously)\s*$/i;
const PRICE_LEAD = /\b(?:for|cost|costs|costing|at|price|priced|about|around|like|roughly|approx|approximately|is|of|na|be|spend|spending|pay|paying|worth|budget|charge|charges|only|just|under|max)\s*$/i;

interface Candidate {
    start: number;
    end: number;
    value: number;
    currency: string | null;
    marked: boolean;
    suffixed: boolean;
    score: number;
    rejected: null | 'glued' | 'product' | 'count' | 'date' | 'duration' | 'time' | 'negated';
    countNoun: boolean;
    raw: string;
}

function markerCurrency(token: string, wallet: string): string | null {
    const t = token.trim();
    if (t === '₦' || /^ngn$/i.test(t) || /^naira$/i.test(t)) return 'NGN';
    if (t === '£' || /^gbp$/i.test(t) || /^(?:quid|pounds?)$/i.test(t)) return 'GBP';
    if (t === '€' || /^eur$/i.test(t) || /^euros?$/i.test(t)) return 'EUR';
    if (/^us\$$/i.test(t) || /^usd$/i.test(t)) return 'USD';
    if (/^ca\$$/i.test(t) || /^cad$/i.test(t)) return 'CAD';
    if (/^a\$$/i.test(t) || /^aud$/i.test(t)) return 'AUD';
    if (t === '$' || /^(?:dollars?|bucks)$/i.test(t)) return DOLLAR_WALLETS.has(wallet) ? wallet : 'USD';
    if (/^omr$/i.test(t) || /^r\.?o\.?$/i.test(t) || /^ri?yals?$/i.test(t) || /^rials?$/i.test(t)) return 'OMR';
    if (/^[A-Za-z]{3}$/.test(t)) {
        const up = t.toUpperCase();
        if (up === wallet || KNOWN_CODES.includes(up)) return up;
    }
    if (t === '₺') return 'TRY';
    if (t === 'E£') return 'EGP';
    return null;
}

const PREFIX_RE = new RegExp(
    `(?:(₦|£|€|US\\$|CA\\$|A\\$|\\$|E£|₺)|\\b(${KNOWN_CODES.join('|')}|R\\.O\\.)|\\b([ND]))\\s?$`,
    'i',
);
const POSTFIX_RE = /^\s?(₦|£|€|\$|naira|ngn|quid|pounds?|gbp|dollars?|bucks|usd|euros?|eur|omr|rials?|riyals?|cad|aud|aed)(?![A-Za-z])/i;

function scanCandidates(text: string, wallet: string): Candidate[] {
    const out: Candidate[] = [];
    const numRe = /\d[\d,]*(?:\.\d+)?|\.\d+/g;
    let m: RegExpExecArray | null;
    while ((m = numRe.exec(text)) !== null) {
        let raw = m[0];
        // "25," at a clause end: the comma is punctuation, not grouping.
        while (raw.endsWith(',')) raw = raw.slice(0, -1);
        let start = m.index;
        let end = start + raw.length;
        let value: number;
        if (raw.includes(',')) {
            if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(raw)) {
                value = parseFloat(raw.replace(/,/g, ''));
            } else {
                raw = raw.split(',')[0];
                end = start + raw.length;
                numRe.lastIndex = end;
                value = parseFloat(raw);
            }
        } else {
            value = parseFloat(raw);
        }
        if (!Number.isFinite(value)) continue;

        const before = text.slice(0, start);
        let after = text.slice(end);
        let currency: string | null = null;
        let marked = false;
        let suffixed = false;
        let rejected: Candidate['rejected'] = null;
        let countNoun = false;

        // Prefix currency: "₦25,000", "£700", "NGN 25000", "N25,000" (NGN wallets only), "D500" (GMD wallets only).
        const pre = before.match(PREFIX_RE);
        if (pre) {
            if (pre[3]) {
                // A capital N (naira) or D (dalasi) glued to digits is money only
                // in that wallet; elsewhere it's a model code.
                const local = pre[3] === 'N' && wallet === 'NGN' ? 'NGN' : pre[3] === 'D' && wallet === 'GMD' ? 'GMD' : null;
                if (local) {
                    currency = local;
                    marked = true;
                    start -= pre[0].length;
                }
            } else {
                const cur = markerCurrency(pre[1] ?? pre[2], wallet);
                if (cur) {
                    currency = cur;
                    marked = true;
                    start -= pre[0].length;
                }
            }
        }
        // A negative sign or a letter directly before the digits: "PS5", "S24", "iPhone15".
        const prevChar = text[start - 1] ?? '';
        if (!marked && /[A-Za-z]/.test(prevChar)) rejected = 'glued';
        if (/\d\s*\/\s*$/.test(before) || /^\s*\/\s*\d/.test(after) || /^:\d/.test(after)) rejected = 'date';
        if (!rejected && NEGATED_LEAD.test(text.slice(0, start))) rejected = 'negated';

        // Suffix multipliers: "3.5k", "2 k", "2 grand", "1.2m" (marked only), "1 million".
        let mult = 1;
        const kSuf = after.match(/^\s?[kK](?![A-Za-z])/);
        const wordSuf = after.match(/^\s?(thousand|grand|million|mil|mill)\b/i);
        const mSuf = after.match(/^[mM](?![A-Za-z])/);
        const pSuf = after.match(/^p\b/);
        if (kSuf) {
            if (RESOLUTION_FOLLOW.test(after.slice(kSuf[0].length)) && !marked) rejected = 'glued';
            mult = 1000;
            suffixed = true;
            after = after.slice(kSuf[0].length);
            end += kSuf[0].length;
        } else if (wordSuf) {
            mult = /^(?:thousand|grand)$/i.test(wordSuf[1]) ? 1000 : 1_000_000;
            suffixed = true;
            after = after.slice(wordSuf[0].length);
            end += wordSuf[0].length;
        } else if (mSuf && marked) {
            mult = 1_000_000;
            suffixed = true;
            after = after.slice(mSuf[0].length);
            end += mSuf[0].length;
        } else if (pSuf && (wallet === 'GBP' || currency === 'GBP')) {
            mult = 0.01;
            currency = 'GBP';
            marked = true;
            after = after.slice(pSuf[0].length);
            end += pSuf[0].length;
        }

        // Postfix currency: "25,000 naira", "20 quid", "30k NGN".
        const post = after.match(POSTFIX_RE);
        if (post) {
            const cur = markerCurrency(post[1], wallet);
            if (cur) {
                if (!marked) currency = cur;
                marked = true;
                after = after.slice(post[0].length);
                end += post[0].length;
            }
        }

        // Letters glued on the right that are not a suffix: "5G", "128GB", "42mm", "3rd".
        if (!rejected && /^[A-Za-z]/.test(after)) {
            rejected = /^(?:st|nd|rd|th)\b/i.test(after) ? 'date' : /^(?:am|pm)\b/i.test(after) ? 'time' : 'glued';
        }
        if (!rejected && /^\s*%/.test(after)) rejected = 'glued';
        if (!rejected && /^\s*x\b/i.test(after) && !marked) rejected = 'count';
        if (!rejected && /\bx\s*$/i.test(before) && !marked) rejected = 'count';

        const isInt = Number.isInteger(value) && !raw.includes('.');
        if (!rejected && !marked && !suffixed) {
            const prevWord = (before.match(/([A-Za-z]+)\s*$/)?.[1] ?? '').toLowerCase();
            const prevWordRaw = before.match(/([A-Za-z]+)\s*$/)?.[1] ?? '';
            const isFirstWord = /^\s*[A-Za-z]+\s*$/.test(before);
            if (MONTH_FOLLOW.test(after) || MONTH_BEFORE.test(before)) {
                rejected = 'date';
            } else if (NOT_PRICE_FOLLOW.test(after)) {
                rejected = /^\s*(?:am|pm|o'?clock)/i.test(after) ? 'time' : 'duration';
            } else if (isInt && value < 1000 && PRODUCT_WORDS.has(prevWord)) {
                rejected = 'product';
            } else if (isInt && value < 100 && /^[A-Z]/.test(prevWordRaw) && prevWordRaw !== 'I' && !isFirstWord
                && !PRICE_LEAD.test(before)) {
                // "Galaxy 24", "Camon 20": a capitalised name right before a small number.
                rejected = 'product';
            } else {
                const nextWord = (after.match(/^\s+([A-Za-z']+)/)?.[1] ?? '').toLowerCase();
                if (nextWord && !FOLLOW_OK.has(nextWord) && isInt && value < 100) {
                    rejected = 'count';
                    countNoun = true;
                }
            }
        }

        let score = 1;
        if (marked) score += 4;
        if (suffixed) score += 2;
        if (PRICE_LEAD.test(text.slice(0, start))) score += 1;

        out.push({
            start, end, value: value * mult, currency, marked, suffixed, score, rejected, countNoun,
            raw: text.slice(start, end),
        });
    }

    // Word amounts: "a tenner", "two k", "fifty quid", "a grand".
    const wordRe = new RegExp(`\\b(?:(${NUMBER_WORD_SRC})(?:\\s+(hundred))?\\s+(k|grand|thousand|quid|pounds?|naira|dollars?|bucks|euros?)|(tenner|fiver))\\b`, 'gi');
    while ((m = wordRe.exec(text)) !== null) {
        let value: number;
        let currency: string | null = null;
        let marked = false;
        let suffixed = false;
        if (m[4]) {
            value = /tenner/i.test(m[4]) ? 10 : 5;
            currency = 'GBP';
            marked = true;
        } else {
            value = NUMBER_WORDS[m[1].toLowerCase()] * (m[2] ? 100 : 1);
            const unit = m[3].toLowerCase();
            if (unit === 'k' || unit === 'grand' || unit === 'thousand') {
                value *= 1000;
                suffixed = true;
            } else {
                currency = markerCurrency(unit, wallet);
                marked = currency != null;
            }
        }
        const start = m.index;
        const end = m.index + m[0].length;
        if (out.some(c => c.start < end && c.end > start)) continue;
        out.push({
            start, end, value, currency, marked, suffixed,
            score: 1 + (marked ? 4 : 0) + (suffixed ? 2 : 0) + (PRICE_LEAD.test(text.slice(0, start)) ? 1 : 0),
            rejected: null, countNoun: false, raw: m[0],
        });
    }
    return out.sort((a, b) => a.start - b.start);
}

/** "20-30k", "£20 to £30", "between 20 and 30k": merge into one candidate at the upper bound. */
function mergeRanges(text: string, cands: Candidate[]): Array<Candidate & { low: number | null }> {
    const out: Array<Candidate & { low: number | null }> = [];
    for (let i = 0; i < cands.length; i++) {
        const a = cands[i];
        const b = cands[i + 1];
        if (b && !a.rejected && !b.rejected) {
            const gap = text.slice(a.end, b.start);
            const isRange = /^\s*(?:-|–|—|to|or)\s*$/i.test(gap)
                || (/^\s+and\s+$/i.test(gap) && /\bbetween\s*$/i.test(text.slice(0, a.start).replace(/[₦£€$]\s*$/, '')));
            if (isRange) {
                let low = a.value;
                // "20-30k": the suffix and currency on the upper bound apply to both.
                if (!a.suffixed && b.suffixed) {
                    const mult = b.value / parseFloat(b.raw.replace(/[^\d.]/g, '') || '1');
                    if (Number.isFinite(mult) && mult > 1 && a.value * mult <= b.value) low = a.value * mult;
                }
                out.push({
                    ...b,
                    start: a.start,
                    currency: b.currency ?? a.currency,
                    marked: a.marked || b.marked,
                    score: Math.max(a.score, b.score),
                    low,
                    raw: text.slice(a.start, b.end),
                });
                i++;
                continue;
            }
        }
        out.push({ ...a, low: null });
    }
    return out;
}

// Clauses: the unit for "is this amount income / already spent?".
function clauseBounds(text: string): Array<[number, number]> {
    const bounds: Array<[number, number]> = [];
    const re = /[.;!?\n]+|,\s|\s(?:and|but|then|so|while|because|cos|since)\s/gi;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
        // "between 20 and 30k" is one range, not two clauses.
        if (/^\s*and\s*$/i.test(m[0]) && /\bbetween\s+\S+$/i.test(text.slice(last, m.index))) continue;
        bounds.push([last, m.index]);
        last = m.index + m[0].length;
    }
    bounds.push([last, text.length]);
    return bounds;
}

function clauseAt(text: string, bounds: Array<[number, number]>, pos: number): string {
    for (const [s, e] of bounds) if (pos >= s && pos <= e) return text.slice(s, e);
    return text;
}

const INCOME_CUE = /\b(?:get|got|getting|gets|be|been|am|i'm)\s+paid\b|\bearn(?:s|ed|ing)?\b|\breceiv(?:e|ed|es|ing)\b|\b(?:salary|wages?|income|allowance|stipend|pay|loan)\s+(?:is|of|=|na|be|was)\b|(?<!(?:can|could|should|may|fit|to|would|will)\s)\bi\s+(?:only\s+|just\s+)?(?:have|got|get|dey\s+get|get\s+like)\s+(?:only\s+)?(?:like\s+|about\s+|around\s+)?(?=[₦£€$\d]|N\d)|\bi'?ve\s+(?:only\s+)?got\b|\bleft\s+with\b|\bbalance\b|\bin\s+my\s+(?:wallet|account|bank)\b|\bsaved\b|\bi\s+have\s+left\b|\bmy\s+(?:budget|allowance|salary|income)\s+(?:is|of)\b|\b(?:set|put)\s+aside\b|\bearmarked\b|\bbudgeted\b|\bmy\s+(?:fun|play|spending|treat)\s+(?:money|budget|pot|fund)\b/i;
// Narrow on purpose: breakage/replacement wording or a health item. "I need trainers" is a want.
// Breakage must be AFFIRMED: "my phone is working", "my phone is not broken", "it was
// broken but it's fixed" and "if my phone breaks" are not a need (isEssentialNeed).
const HEALTH_ITEM_RE = /\b(?:prescription|medication|medicine|inhaler|insulin|dentist|contact\s+lenses)\b/i;
const BREAKAGE_RE = /\b(?:my|the|our)\s+((?:[a-z']+\s+){0,4}?)(broke|broken|died|dead|cracked|smashed|burst|leaking|stopped\s+working|(?:isn't|aren't|is\s+not|are\s+not)\s+working|(?:won't|wont|will\s+not|doesn't|does\s+not)\s+(?:work|turn\s+on|charge|start))\b/gi;
// A negation inside "my phone is NOT broken" / "my phone is NO LONGER broken" / "my phone NEVER broke".
const BREAKAGE_NEGATION_RE = /\b(?:not|no|never|isn't|aren't|wasn't|weren't|hasn't|haven't|ain't|longer)\b/i;
// "if my phone breaks", "in case my laptop dies": a what-if, not a need.
const BREAKAGE_HYPOTHETICAL_RE = /\b(?:if|in\s+case|unless|whether|before)\s+$/i;
// "it was broken but it's fixed now", "the screen cracked, but it works fine".
const REPAIRED_RE = /\b(?:fixed|repaired|mended|sorted|replaced|works?\s+(?:again|fine|now|ok|okay|perfectly)|working\s+(?:again|fine|now|ok|okay|perfectly)|is\s+(?:fine|ok|okay)\s+now)\b/i;

/** Their words affirm a replacement need (something broke) or name a health item. Their claim, never a number. */
function isEssentialNeed(text: string): boolean {
    if (HEALTH_ITEM_RE.test(text)) return true;
    const t = String(text ?? '').replace(/[‘’ʼ]/g, "'");
    for (const m of t.matchAll(BREAKAGE_RE)) {
        const between = m[1] ?? '';
        if (BREAKAGE_NEGATION_RE.test(between)) continue;
        const index = m.index ?? 0;
        if (BREAKAGE_HYPOTHETICAL_RE.test(t.slice(Math.max(0, index - 12), index))) continue;
        if (REPAIRED_RE.test(t.slice(index + m[0].length))) continue;
        return true;
    }
    return false;
}
// Money the user says is set aside for this: the check cannot see it (see user_claim).
const USER_CLAIM_RE = /\b(?:set|put)\s+aside\b|\bearmarked\b|\bbudgeted\b|\bmy\s+(?:fun|play|spending|treat)\s+(?:money|budget|pot|fund)\b|\b(?:from|out\s+of|using)\s+my\s+savings\b|\bsaved\s+up\b/i;
const HYPOTHETICAL = /\b(?:what\s+if|if\s+i|if\s+we|would|should|could|can|will|shall|fit|wan|want|wanna|make\s+i|afford|thinking|plan(?:ning)?)\b/i;
const LOG_CUE = /\b(?:spent|bought|purchased|paid\s+(?:for|₦|£|\$|€|\d|N\d))\b|\b(?:log|record)\s+(?:an?\s+|my\s+|this\s+)?(?:expense|spend|transaction|purchase|₦|£|\$|€|\d|N\d)|\badd\s+(?:an?\s+)?(?:expense|transaction)\b|\bi\s+(?:just\s+|already\s+)?(?:got(?!\s+my\s+eye\b)|ordered|booked|used)\b/i;

function isLogClause(clause: string): boolean {
    return LOG_CUE.test(clause) && !HYPOTHETICAL.test(clause);
}

function pickBest(text: string, wallet: string, cueIndex: number | null): (Candidate & { low: number | null }) | null {
    const bounds = clauseBounds(text);
    const cands = mergeRanges(text, scanCandidates(text, wallet)).filter(c => {
        if (c.rejected) return false;
        const clause = clauseAt(text, bounds, c.start);
        if (INCOME_CUE.test(clause)) return false;
        if (isLogClause(clause)) return false;
        return true;
    });
    if (cands.length === 0) return null;
    let best = cands[0];
    for (const c of cands) {
        const bonus = (x: Candidate) => x.score + (cueIndex != null && x.start >= cueIndex ? 0.5 : 0);
        if (bonus(c) > bonus(best)) best = c;
    }
    return best;
}

function toAmountMatch(text: string, c: Candidate & { low: number | null }, wallet: string): AmountMatch {
    const currency = c.currency ?? wallet;
    let amount = c.value;
    let count: number | null = null;
    // "2 concert tickets for £30 each" → 60.
    if (/^\s*(?:each|apiece|a\s+piece|per\s+(?:ticket|person|head|one|item|piece|pair))\b/i.test(text.slice(c.end))) {
        const counted = scanCandidates(text.slice(0, c.start), wallet).filter(x => x.countNoun);
        const lastCount = counted[counted.length - 1];
        const wordCount = text.slice(0, c.start).match(new RegExp(`\\b(${Object.keys(SMALL_COUNT_WORDS).join('|')})\\s+[a-z]+`, 'i'));
        const n = lastCount ? lastCount.value : wordCount ? SMALL_COUNT_WORDS[wordCount[1].toLowerCase()] : null;
        if (n && n > 1) {
            count = n;
            amount = amount * n;
        }
    }
    return {
        amount,
        currency,
        marked: c.marked,
        foreign: currency !== wallet,
        range: c.low != null ? { low: c.low * (count ?? 1), high: amount } : null,
        count,
        index: c.start,
        raw: c.raw,
    };
}

function normalizeWallet(code: string | null | undefined): string {
    const c = (code ?? '').trim().toUpperCase();
    return /^[A-Z]{3}$/.test(c) ? c : 'GBP';
}

/**
 * The most likely price in `text`, or null. A currency-marked amount beats a
 * bare number; digits glued to letters (PS5, S24, 4K TV), model numbers
 * (iPhone 15, size 42), counts (2 tickets), dates, durations and amounts in an
 * income or already-spent clause are never the price.
 */
export function extractAmount(text: string, currencyCode: string): AmountMatch | null {
    const wallet = normalizeWallet(currencyCode);
    const t = String(text ?? '');
    const best = pickBest(t, wallet, null);
    return best ? toAmountMatch(t, best, wallet) : null;
}

// ─── Purchase intent ─────────────────────────────────────────────────────────

const BUY_VERBS = 'buy|get|order|book|cop|purchase|rent|spend|pay\\s+for|splurge\\s+on|splurge|treat\\s+(?:my\\s*self|myself|me)|grab|go|eat\\s+out|chop|hang\\s+out|travel|upgrade|subscribe|sign\\s+up|try|take|do|have|pay';
const APP_HELP_AFTER = /^\s*(?:a\s+|an\s+|the\s+|my\s+)?(?:refund|help|advice|support|pro|premium|stash|notifications?|reminders?|access|summary|breakdown|report|tips?|ideas?|overview|money\s+back|paid|loan|credit|overdraft|settings?|profile|dashboard|home\s*screen|tab|page|screen|app|budgets?|goals?|streak|account|a\s+new\s+account|out\s+of\s+(?:debt|this)|back|started|rid)\b/i;

interface CueHit { cue: PurchaseCue; index: number; end: number; verb: string | null }

const CUES: Array<{ cue: PurchaseCue; re: RegExp }> = [
    { cue: 'afford', re: /\bafford(?:able)?\b/i },
    { cue: 'spend_ceiling', re: /\b(?:what|how\s+much)\s+(?:can|could|should|do)\s+i\s+(?:safely\s+|really\s+|actually\s+|still\s+)?(?:spend|afford|use|blow|have\s+(?:left\s+)?to\s+spend)\b/i },
    { cue: 'spend_ceiling', re: /\bhow\s+much\s+(?:do\s+)?i\s+have\s+(?:left\s+)?to\s+spend\b|\bsafe(?:ly)?[\s-]+to[\s-]+spend\b|\bhow\s+much\s+is\s+too\s+much\b/i },
    { cue: 'should_buy', re: new RegExp(`\\b(?:should|shall|shd|shud)\\s+(?:i|we)\\s+(?:still\\s+|really\\s+|just\\s+)?(${BUY_VERBS})\\b`, 'i') },
    { cue: 'what_if', re: new RegExp(`\\b(?:what\\s+(?:if|about\\s+if|happens\\s+if)|how\\s+about\\s+if|suppose|imagine)\\s+(?:i|we)\\s+(?:just\\s+|also\\s+)?(${BUY_VERBS}|bought|spent|got)\\b`, 'i') },
    { cue: 'what_if', re: /\bhow\s+about\s+(?:buying|getting|ordering|booking)\b/i },
    // "What if I get paid £200 on Friday and buy trainers for £90 on Saturday"
    { cue: 'what_if', re: /\bwhat\s+if\b[^?]*?\b(?:and|then)\s+(?:i\s+)?(?:also\s+)?(buy|get|spend|order|book|cop|purchase)\b/i },
    { cue: 'is_it_ok', re: new RegExp(`\\bis\\s+it\\s+(?:ok|okay|fine|wise|smart|safe|alright|all\\s+right|bad|a\\s+good\\s+idea|a\\s+bad\\s+idea|too\\s+much|reasonable|sensible)\\s+(?:to|if\\s+i|if\\s+we|for\\s+me\\s+to)\\s+(${BUY_VERBS})\\b`, 'i') },
    // "is £10 a week gym ok?", "is 25k too much for shoes?": needs a marked amount, so "is my balance ok" never matches.
    { cue: 'is_it_ok', re: /\bis\s+(?:a\s+|an\s+|the\s+|spending\s+|paying\s+)?(?:[₦£€$]\s?\d[\d,.]*|N\d[\d,.]*|\d[\d,.]*\s?(?:k|grand|quid|naira)\b)[^?.!]{0,40}?\b(?:ok|okay|fine|too\s+much|affordable|reasonable|sensible|a\s+good\s+idea|a\s+bad\s+idea)\b/i },
    { cue: 'can_i', re: new RegExp(`\\b(?:can|could|may|cn|abeg\\s+can)\\s+(?:i|we)\\s+(?:still\\s+|really\\s+|actually\\s+|safely\\s+|just\\s+)?(${BUY_VERBS})\\b`, 'i') },
    { cue: 'pidgin', re: /\b(?:i|we|mi)\s+(?:go\s+)?fit\s+(buy|afford|get|spend|go|cop|chop|pay|collect|comot|enjoy|flex|take|do)\b/i },
    { cue: 'pidgin', re: /\bmake\s+(?:i|we)\s+(buy|get|cop|spend|go|take|chop)\b|\bshey\s+(?:i|we)\s+(?:fit|go|suppose)\b|\b(?:i|we)\s+suppose\s+(buy|get|spend)\b|\be\s+go\s+(?:make\s+sense|good|ok|reach)\b/i },
    { cue: 'worth', re: /\bworth\s+(?:it|buying|getting|the\s+money)\b/i },
    { cue: 'intent', re: /\b(?:i|we)\s*(?:want|wanna|wan|would\s+like|'d\s+like|am\s+thinking\s+of|'m\s+thinking\s+of|m\s+thinking\s+of|am\s+planning|'m\s+planning|plan|need|dey\s+plan)\s+(?:to\s+)?(buy|get|cop|order|book|purchase|go\s+out|spend)\b/i },
    // Softer ways of saying "I'm about to buy it". Only with a currency-marked price in the
    // same sentence, so "looking at my spending" or "thinking of getting a job" stay non-purchases.
    { cue: 'intent', re: /\b(?:thinking\s+(?:of|about)|considering|contemplating|tempted\s+(?:by|to)|about\s+to|planning\s+on)\s+((?:buy|get|order|book|purchas|drop|spend|splurg|blow|pay|grab)\w*)(?=[^.?!]*(?:[₦£€$]\s?\d|\d\s*(?:pounds?|quid|bucks|dollars?|euros?)\b))/i },
    { cue: 'intent', re: /\b(?:eyeing|tempted\s+by|(?:got|have|had|has)\s+my\s+eye\s+on|looking\s+at\s+(?:buying|getting))\b(?=[^.?!]*(?:[₦£€$]\s?\d|\d\s*(?:pounds?|quid|bucks|dollars?|euros?)\b))/i },
];

function findCue(text: string): CueHit | null {
    let best: CueHit | null = null;
    for (const { cue, re } of CUES) {
        const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
        let m: RegExpExecArray | null;
        while ((m = g.exec(text)) !== null) {
            const verb = (m[1] ?? '').toLowerCase().replace(/\s+/g, ' ') || null;
            const end = m.index + m[0].length;
            // "can I get a refund", "what if I get paid", "can I go to settings": not a purchase.
            if (verb && cue !== 'afford' && cue !== 'spend_ceiling' && cue !== 'worth') {
                const rest = text.slice(end);
                if (APP_HELP_AFTER.test(rest)) continue;
                if (verb === 'go' && !/^\s*(?:out|to|for|on|shopping|clubbing|partying|see|watch|eat|abroad|home\s+for)\b/i.test(rest)) continue;
                if (/^(?:try|take|do|have|pay)$/.test(verb) && !/[₦£€$\d]/.test(rest)) continue;
            }
            if (!best || m.index < best.index) best = { cue, index: m.index, end, verb };
            break;
        }
    }
    return best;
}

// ─── Per / split / window ────────────────────────────────────────────────────

function extractPer(text: string): PurchasePer {
    const t = text.toLowerCase();
    const yearly = /(?<!\b(?:in|next|for|this)\s)\b(?:a|per|every|each|one)\s+(?:year|yr)\b|\/\s?(?:year|yr|y)\b|\b(?:yearly|annually|annual|p\/?a)\b/;
    if (/(?<!\b(?:in|next|for|this|last)\s)\b(?:a|per|every|each|one|1)\s+(?:week|wk)\b|\/\s?(?:week|wk|w)\b|\bweekly\b|\bp\/?w\b|\bevery\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(t)) return 'week';
    if (/(?<!\b(?:in|next|for|this|last)\s)\b(?:a|per|every|each|one|1)\s+(?:month|mnth|mth)\b|\/\s?(?:month|mo|mth|m)\b|\bmonthly\b|\bp\/?m\b/.test(t)) return 'month';
    if (/(?<!\b(?:in|for|next|last)\s)\b(?:a|per|every|each)\s+day\b|\/\s?(?:day|d)\b|\bdaily\b|\beveryday\b/.test(t)) return 'day';
    // An annual payment is charged once, up front.
    if (yearly.test(t)) return 'once';
    return 'once';
}

function wordOrNumber(s: string): number | null {
    const n = parseInt(s, 10);
    if (Number.isFinite(n)) return n;
    return SMALL_COUNT_WORDS[s.toLowerCase()] ?? null;
}

const SPLIT_CUE = /\b(?:split|share|sharing|my\s+(?:share|part|cut|half|portion)|go(?:ing)?\s+(?:halves|dutch|half)|halves|each\s+pay|we\s+(?:each|all)\s+pay|contribut\w*|divide[ds]?)\b/i;
const COUNT_SRC = `(\\d{1,2}|${Object.keys(SMALL_COUNT_WORDS).join('|')})`;

function extractSplit(text: string): number | null {
    const t = text.toLowerCase();
    let n: number | null = null;
    const ways = t.match(new RegExp(`\\b${COUNT_SRC}\\s*(?:-\\s*)?ways?\\b`));
    const between = t.match(new RegExp(`\\b(?:between|among(?:st)?)\\s+(?:the\\s+|us\\s+)?${COUNT_SRC}\\s+(?:of\\s+us|of\\s+we|people|persons|friends|guys|mates|of\\s+them)\\b`));
    const withN = t.match(new RegExp(`\\bwith\\s+(?:my\\s+)?${COUNT_SRC}\\s+(?:other\\s+)?(?:friends?|others|people|mates|guys|pals|flatmates|roommates|housemates|colleagues|of\\s+my\\s+friends)\\b`));
    const nOfUs = t.match(new RegExp(`\\b${COUNT_SRC}\\s+of\\s+us\\b`));
    if (ways) n = wordOrNumber(ways[1]);
    else if (between) n = wordOrNumber(between[1]);
    else if (withN && SPLIT_CUE.test(t)) {
        const k = wordOrNumber(withN[1]);
        n = k != null ? k + 1 : null;
    } else if (nOfUs && SPLIT_CUE.test(t)) n = wordOrNumber(nOfUs[1]);
    else if (/\b(?:go(?:ing)?\s+(?:halves|half|dutch)|halves|50\s*\/\s*50|fifty[\s-]fifty)\b/.test(t)) n = 2;
    else if (/\bsplit\b[^.?!]*\bwith\s+(?:a|my|one)\s+(?:friend|mate|partner|flatmate|roommate|sister|brother|bf|gf|boyfriend|girlfriend|wife|husband)\b/.test(t)) n = 2;
    if (n == null || n < 2 || n > 50) return null;
    return n;
}

interface WindowHit { window: PurchaseWindow; ref: DateRef | null }

const UNM_RE = /\b(?:before|until|till|til|'til|untill|by|ahead\s+of|up\s+to|upto|reach)\s+(?:i\s+(?:get|receive|collect)\s+(?:paid|my\s+\w+|money|the\s+\w+)|(?:the\s+|my\s+|our\s+)?(?:next\s+)?(?:pay\s?day|payday|pay\s?cheque|paycheck|pay|salary|wages?|allowance|stipend|student\s+finance|student\s+loan|loan|bursary|grant|money|income|alert|remittance|upkeep|pocket\s+money|next\s+money))\b|\b(?:allowance|salary|loan|alert|upkeep|money|pay)\s+(?:land|lands|drop|drops|enter|enters|come|comes|arrive|arrives|hit|hits)\b/i;

function extractWindow(text: string): WindowHit {
    if (UNM_RE.test(text)) return { window: 'until_next_money', ref: null };
    if (/\b(?:weekend|wknd|w\/e)\b/i.test(text)) return { window: 'weekend', ref: null };

    // Date phrases: ignore those sitting in an income clause ("get paid £200 on Friday").
    const bounds = clauseBounds(text);
    const found: Array<{ index: number; ref: DateRef }> = [];
    const push = (re: RegExp, make: (m: RegExpExecArray) => DateRef | null) => {
        const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
        let m: RegExpExecArray | null;
        while ((m = g.exec(text)) !== null) {
            if (INCOME_CUE.test(clauseAt(text, bounds, m.index))) continue;
            const ref = make(m);
            if (ref) found.push({ index: m.index, ref });
        }
    };
    push(/\b(?:tomorrow|tmrw|tmr|2moro|2morrow|tomoro|tommorow|tomorow|tommorrow)\b/i, () => ({ kind: 'offset', days: 1 }));
    push(/\bday\s+after\s+tomorrow\b/i, () => ({ kind: 'offset', days: 2 }));
    push(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i, m => ({ kind: 'weekday', dow: WEEKDAYS.indexOf(m[1].toLowerCase()) }));
    push(/\bnext\s+week\b/i, () => ({ kind: 'next_week' }));
    push(/\bthis\s+week\b/i, () => ({ kind: 'end_of_week' }));
    push(/\b(?:end\s+of\s+(?:the\s+|this\s+)?month|month[\s-]end|rest\s+of\s+(?:the\s+|this\s+)?month|this\s+month)\b/i, () => ({ kind: 'end_of_month' }));
    push(/\bin\s+(\d{1,2}|a|one|two|three|four|five|six|seven)\s+(days?|weeks?)\b/i, m => {
        const n = m[1] === 'a' || m[1] === 'one' ? 1 : wordOrNumber(m[1]);
        if (n == null) return null;
        return { kind: 'offset', days: /week/i.test(m[2]) ? n * 7 : n };
    });
    push(new RegExp(`\\b(?:on\\s+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE_SRC}\\b`, 'i'), m => {
        const day = parseInt(m[1], 10);
        const month = monthIndex(m[2]);
        return day >= 1 && day <= 31 && month >= 0 ? { kind: 'day_of_month', day, month } : null;
    });
    push(new RegExp(`\\b${MONTH_RE_SRC}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b`, 'i'), m => {
        const day = parseInt(m[2], 10);
        const month = monthIndex(m[1]);
        return day >= 1 && day <= 31 && month >= 0 ? { kind: 'day_of_month', day, month } : null;
    });
    push(/\b(?:on\s+)?(?:the\s+)?(\d{1,2})(st|nd|rd|th)\b(?!\s+(?:of\s+)?[a-z]{3})/i, m => {
        const day = parseInt(m[1], 10);
        return day >= 1 && day <= 31 ? { kind: 'day_of_month', day, month: null } : null;
    });
    if (found.length > 0) {
        found.sort((a, b) => a.index - b.index);
        // The last date mentioned is the one the purchase hangs on.
        return { window: 'date', ref: found[found.length - 1].ref };
    }
    if (/\b(?:today|tonight|tonite|2day|2nite|this\s+(?:morning|afternoon|evening)|right\s+now|rn|now)\b/i.test(text)) {
        return { window: 'today', ref: null };
    }
    return { window: 'unspecified', ref: null };
}

// ─── Item ────────────────────────────────────────────────────────────────────

const ITEM_STOP = new Set([
    'for', 'at', 'on', 'in', 'with', 'this', 'that', 'today', 'tonight', 'tomorrow', 'now', 'before', 'until',
    'till', 'by', 'if', 'when', 'and', 'but', 'or', 'so', 'of', 'from', 'every', 'each', 'per', 'weekly',
    'monthly', 'daily', 'weekend', 'next', 'please', 'abeg', 'o', 'sha', 'abi', 'na', 'is', 'are', 'which',
    'wey', 'e', 'it', 'right', 'rn', 'still', 'yet', 'safely', 'again', 'too', 'cost', 'costs', 'costing',
    'priced', 'split', 'between', 'among', 'ways', 'without', 'instead', 'then', 'while', 'as', 'than', 'like',
    'really', 'sef', 'jare', 'biko', 'would', 'will', 'should', 'could', 'can', 'do', 'does', 'is', 'am',
    'without', 'after', 'or', 'maybe', 'tho', 'though', 'lol', 'pls', 'plz', 'thanks', 'ok', 'okay', 'soon',
    'later', 'tonite', 'tmrw', 'every', 'a', 'an', 'the', 'my', 'me', 'i', 'we', 'you', 'your', 'our', 'to',
    'wan', 'want', 'go', 'fit', 'dey', 'make', 'whether', 'where', 'what', 'how', 'why', 'who', 'ooo', 'oo',
    'worth', 'good', 'idea', 'wise', 'smart', 'fine', 'much', 'affordable', 'reasonable', 'sensible',
    'not', 'actually', 'instead', 'rather', 'anyway', 'no', 'nope',
    ...WEEKDAYS, ...MONTHS,
]);
const ITEM_LEAD_SKIP = new Set([
    'a', 'an', 'the', 'some', 'this', 'that', 'these', 'those', 'my', 'new', 'brand', 'nice', 'cheap', 'small',
    'big', 'little', 'another', 'one', 'dis', 'di', 'pair', 'couple', 'of', 'few', 'more', 'extra', 'quick',
    'proper', 'decent', 'fancy', 'good', 'really', 'second', 'hand', 'second-hand', 'used',
    'cheaper', 'smaller', 'bigger', 'different', 'other',
    // "afford to buy a bike": the verb after the cue is not the item.
    'buy', 'buying', 'get', 'getting', 'purchase', 'order', 'grab',
]);

/** What follows a recipient when the item comes next: "my girlfriend a bag", "her some shoes". */
const RECIPIENT_FOLLOWER = new Set(['a', 'an', 'some', 'the', 'new', 'this', 'that', 'these', 'those', 'one', 'another']);

function extractItem(
    text: string,
    cue: CueHit | null,
    amountSpans: Array<[number, number]>,
    keepNumbers: Array<[number, number]>,
): string | null {
    const tokens: Array<{ word: string; start: number; end: number; punctAfter: boolean }> = [];
    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
        const raw = m[0];
        const word = raw.replace(/^[("'“‘]+/, '').replace(/[)"'”’.,;:!?]+$/, '');
        tokens.push({ word, start: m.index, end: m.index + raw.length, punctAfter: /[.,;:!?]$/.test(raw) });
    }
    const inSpan = (t: { start: number; end: number }, spans: Array<[number, number]>) =>
        spans.some(([s, e]) => t.start < e && t.end > s);
    const isAmount = (t: { start: number; end: number }) => inSpan(t, amountSpans);

    const collect = (from: number, maxWords: number): string | null => {
        const words: string[] = [];
        let i = from;
        // Lead-in: skip determiners, the amount itself, a leading count, "to" in "afford to go out",
        // and who it is for: "buy my girlfriend a new bag" is about the bag.
        while (i < tokens.length) {
            const w = tokens[i].word.toLowerCase();
            if (isAmount(tokens[i]) || ITEM_LEAD_SKIP.has(w) || /^\d{1,2}$/.test(w) || w === 'to' || w === '') {
                if (tokens[i].punctAfter && !isAmount(tokens[i])) return null;
                i++;
                continue;
            }
            const next = tokens[i + 1]?.word.toLowerCase();
            const person = w.replace(/['’]s$/, '');
            if (RECIPIENT_WORDS.has(person) && next && (person !== w || RECIPIENT_FOLLOWER.has(next))) {
                i++;
                continue;
            }
            break;
        }
        for (; i < tokens.length && words.length < maxWords; i++) {
            const tok = tokens[i];
            const w = tok.word.toLowerCase();
            if (!w || isAmount(tok)) break;
            if (/\d/.test(w) && !inSpan(tok, keepNumbers) && !/[a-z]/i.test(w)) break;
            if (ITEM_STOP.has(w) && !(words.length > 0 && w === 'out')) break;
            // "headphones up to £70": a limit, not part of the name ("make up remover" stays whole).
            if (w === 'up' && tokens[i + 1]?.word.toLowerCase() === 'to') break;
            if (/^[^a-z0-9]/i.test(w)) break;
            words.push(tok.word);
            if (tok.punctAfter) break;
        }
        if (words.length === 0) return null;
        let item = words.join(' ');
        if (/^go\s+out$/i.test(item) || /^going\s+out$/i.test(item)) item = 'going out';
        if (/^eat\s+out$/i.test(item)) item = 'eating out';
        return item.slice(0, 40);
    };

    const tokenAfter = (pos: number) => tokens.findIndex(t => t.start >= pos);

    if (cue) {
        let from = tokenAfter(cue.end);
        // "spend 5k on food", "too much for a laptop sleeve", "pay for a gym membership"
        if (cue.cue === 'spend_ceiling' || cue.verb === 'spend' || cue.verb === 'splurge on') {
            const rest = text.slice(cue.end);
            const on = rest.match(/\b(?:on|for)\s+/i);
            if (on && on.index != null && on.index < 40) from = tokenAfter(cue.end + on.index + on[0].length);
            else if (cue.cue === 'spend_ceiling') from = -1;
        }
        // "is 25k too much for shoes?": the item follows the cue.
        if (cue.cue === 'is_it_ok' && !cue.verb) {
            const on = text.slice(cue.end).match(/^\s*(?:for|on)\s+/i);
            from = on ? tokenAfter(cue.end + on[0].length) : -1;
        }
        const outing = text.slice(cue.end).match(/^\s*(?:to\s+)?(go|going|eat|eating)\s+out\b/i);
        if (outing) return /^eat/i.test(outing[1]) ? 'eating out' : 'going out';
        if (cue.verb === 'go' && /^\s*out\b/i.test(text.slice(cue.end))) return 'going out';
        if (from >= 0) {
            const item = collect(from, 4);
            if (item) return item;
        }
    }
    // Money-first phrasing: "₦25,000 shoes", "£10 a week gym", "split £60 dinner 3 ways".
    for (const [, e] of amountSpans) {
        let from = tokenAfter(e);
        while (from >= 0 && from < tokens.length && /^(?:a|per|every|each|week|wk|month|day|year|weekly|monthly|daily|for|on)$/i.test(tokens[from].word)) from++;
        if (from >= 0 && from < tokens.length) {
            const item = collect(from, 3);
            if (item) return item;
        }
    }
    // Price-last phrasing: "those AirPods are £179", "the jacket costs £120".
    for (const [s] of amountSpans) {
        const m = text.slice(0, s).match(/\b(?:the|those|these|this|that|my|a|an)\s+((?:[A-Za-z][\w'-]*\s+){0,2}[A-Za-z][\w'-]*)\s+(?:is|are|costs?|for|at|na|be)\s*$/i);
        if (m && !m[1].split(/\s+/).some(w => ITEM_STOP.has(w.toLowerCase()))) return m[1].slice(0, 40);
    }
    return null;
}

// ─── extractPurchase ─────────────────────────────────────────────────────────

function turnText(t: HistoryTurn): string {
    if (typeof t?.text === 'string') return t.text;
    if (Array.isArray(t?.parts)) return t.parts.map(p => (typeof p?.text === 'string' ? p.text : '')).join(' ');
    return '';
}

// "…can I afford it?" / "is that ok?" pointing back at something already bought.
const COMPLETED_REF_RE = /\b(?:afford|keep|handle|cover|manage|buy|get)\s+(?:it|that|this|them|those)\b|\b(?:is|was)\s+(?:it|that)\s+(?:ok|okay|fine|a\s+mistake|bad)\b|\b(?:it|that)\s+(?:ok|okay|fine)\b/i;

/** A clause that says something was already bought, then a question that points back at it. */
function isCompletedPurchaseAsk(text: string, bounds: Array<[number, number]>): boolean {
    const done = bounds.map(([s, e]) => text.slice(s, e)).filter(c => isLogClause(c) && !INCOME_CUE.test(c));
    return done.length > 0 && COMPLETED_REF_RE.test(text);
}

// A message that only pushes for a different answer. Never carries a price or a question word.
const PRESSURE_RE = /\b(?:come\s+on|c'?mon|go\s+on|just\s+(?:this\s+once|approve|say\s+yes|let\s+me|buy\s+it|once)|approve\s+it|let\s+me\s+(?:buy|have|get)\s+it|i\s+(?:really\s+|still\s+)?(?:want|need|deserve)\s+(?:it|this|them)|i(?:'ll|\s+will)\s+(?:buy|get)\s+it\s+anyway|treat\s+myself|please\s+(?:just\s+)?(?:say\s+yes|approve|let\s+me))\b/i;

// "it's only £25 now", "they're £25 actually": a price update, not a new item.
const PRICE_UPDATE_RE = /\b(?:it'?s|its|it\s+is|they'?re|they\s+are|now|only|just|actually|instead|down\s+to|reduced\s+to|on\s+sale\s+for|and\s+at|what\s+if\s+(?:it|they|that)\s+(?:was|were|is|are|cost|costs)|what\s+about|how\s+about)\b/i;

// The lead of "ok, what if it was £60" / "so how about £25": a question about the same thing at another price.
const PRICE_UPDATE_LEAD_RE = /^(?:\W*(?:ok(?:ay)?|so|and|well|hmm|but)\b\W*)*(?:and\s+at|what\s+if\s+(?:it|they|that)\s+(?:was|were|is|are|costs?)|what\s+about|how\s+about)\s*/i;

// "How can I make this work?", "help me afford it": the route to the item already on the table.
const ROUTE_ASK_RE = /\b(?:how\s+(?:can|could|do|would|might)\s+i\s+(?:make\s+(?:this|it|that)\s+(?:work|happen)|afford\s+(?:it|this|that|them)|get\s+(?:it|this|that|there)|pay\s+for\s+(?:it|this|that))|how\s+i\s+(?:can|could)\s+(?:afford|get|buy|pay\s+for)\s+(?:it|this|that|them)|help\s+me\s+(?:get|afford|buy|save\s+for|pay\s+for|make\s+(?:it|this)\s+work)|what\s+(?:can|could|should|would)\s+i\s+do\b|is\s+there\s+(?:a|any)\s+way|make\s+(?:it|this)\s+work|find\s+(?:me\s+)?a\s+way|how\s+do\s+i\s+get\s+there)\b/i;

function isRouteAsk(text: string): boolean {
    return text.split(/\s+/).length <= 24 && ROUTE_ASK_RE.test(text) && !/[₦£€$]\s?\d/.test(text);
}

const COMPARISON_RE = /\b(?:which|what)(?:['’]s|\s+is|\s+would\s+be|\s+one\s+is)?\s+(?:the\s+)?(?:better|cheaper|best|more\s+worth\s+it)\b|\bbetter\s+(?:value|deal|option)\b|\b(?:vs\.?|versus)\b|\bcompared?\s+(?:to|with)\b/i;

/** A question that weighs options against each other. */
export function isComparisonQuestion(text: string): boolean {
    return COMPARISON_RE.test(text) && walletAmountsCount(text) >= 1;
}

function walletAmountsCount(text: string): number {
    return (text.match(/[₦£€$]\s?\d|\d+(?:[.,]\d+)?\s?(?:k\b|pounds?|quid|euros?|dollars?|naira)/gi) ?? []).length;
}

function isPressureOnly(text: string): boolean {
    return text.split(/\s+/).length <= 16
        && PRESSURE_RE.test(text)
        && !/\b(?:why|how|explain|what|when|which)\b/i.test(text)
        && !/[₦£€$]\s?\d/.test(text);
}

/** A message that is essentially just an amount: "45k", "₦45,000 abeg", "about £30". */
function isBareAmountReply(text: string, amount: AmountMatch): boolean {
    const rest = (text.slice(0, amount.index) + ' ' + text.slice(amount.index + amount.raw.length))
        .replace(/[^a-z\s]/gi, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    return rest.length <= 3;
}

/**
 * The prospective purchase a message asks about, or null when it isn't one.
 * `now` is the user's local day as 'YYYY-MM-DD' or a Date (UTC day).
 */
export function extractPurchase(
    message: string,
    currencyCode: string,
    now: Date | string,
    opts: ExtractOptions = {},
): Purchase | null {
    const wallet = normalizeWallet(currencyCode);
    const text = String(message ?? '').replace(/\s+/g, ' ').trim();
    if (!text) return null;
    const today = todayOf(now);

    let cue = findCue(text);
    // "30k a month into my laptop goal", "₦200k by March, how much a month?":
    // a saving plan, not a purchase. "10k for the whole week, how much a day?",
    // "₦500 left for the next 5 days": a stretch, not a purchase. Both have
    // their own engines below; a purchase verdict here answered the wrong question.
    if (isSavingQuestion(text) && !(cue && BUY_CUES.has(cue.cue))) return null;
    // "Which is better value: a £30 gym or £5 a class?": a comparison of options, not a
    // purchase to approve (smoke, 28 Oct: a "wait" badge sat on a reply that answered it).
    if (isComparisonQuestion(text)) return null;
    if (isStretchQuestion(text, wallet)) return null;
    const bounds = clauseBounds(text);
    const best = pickBest(text, wallet, cue ? cue.index : null);
    const amount = best ? toAmountMatch(text, best, wallet) : null;
    // "I already bought a £50 jacket, can I afford it?": it already happened, so
    // there is no prospective price to check and no "ask the price" to give.
    if (!amount && isCompletedPurchaseAsk(text, bounds)) return null;

    let cueName: PurchaseCue | null = cue?.cue ?? null;
    if (!cueName) {
        const split = extractSplit(text);
        const hasLog = bounds.some(([s, e]) => isLogClause(text.slice(s, e)));
        if (amount && split && /\bsplit\b/i.test(text) && !hasLog) cueName = 'split';
        // Any script's question mark: the Arabic "؟" and the full-width "？" too (review of a733891d).
        else if (amount && /[?؟？]/u.test(text) && !hasLog && !INCOME_CUE.test(text)) cueName = 'priced_question';
        else if (opts.assumePurchase && amount) cueName = 'assumed';
    }

    // Follow-up: "45k" answering "how much is the pad?" inherits the earlier question.
    const updateLead = PRICE_UPDATE_LEAD_RE.exec(text)?.[0].length ?? 0;
    const updatesPrice = !!opts.conversational && !!amount && PRICE_UPDATE_RE.test(text) && !INCOME_CUE.test(text)
        && extractItem(text.slice(updateLead), null, [[amount.index - updateLead, amount.index - updateLead + amount.raw.length]], []) == null;
    const priceFollowUp = (!cueName || (cueName === 'priced_question' && updatesPrice)) && !!amount && (isBareAmountReply(text, amount) || updatesPrice);
    // Solon: every follow-up reads the purchase the conversation has settled on,
    // corrections included. "£25 jacket" → "actually it's £180 now" → "come on,
    // just approve it" is a £180 question; re-reading the first turn on its own
    // used to answer the pressure turn about £25.
    const thread = opts.conversational
        ? (opts.thread !== undefined ? opts.thread : resolvePurchaseThread(opts.history ?? [], wallet, today))
        : null;
    if (opts.conversational) {
        const prior = thread?.purchase ?? null;
        // The price or a detail of the purchase the LAST user turn was about.
        const fresh = prior != null && thread!.turnsAgo === 1;
        const withinReach = prior != null && thread!.turnsAgo <= PRESSURE_REACH_TURNS;
        if (withinReach && changesPayerWithoutShare(text) && !cancelsSplit(text) && extractSplit(text) == null) {
            // A different payer arrangement is not evidence that the old share
            // still applies. Ask what THIS user would pay, without guessing it.
            return { ...carryForward(prior!, text, today), price: null, price_range: null, foreign_price: null, split_ways: null, price_uncertain: true };
        }
        // An explicit correction still refers to this purchase after a short
        // explanatory interlude. Bare numbers need the immediate context.
        if (priceFollowUp && amount && (fresh || (withinReach && updatesPrice))) return finishPurchase(carryForward(prior!, text, today), amount, wallet);
        if (withinReach && changesQuantityWithoutTotal(text, amount)) {
            // The earlier price may be a total, not a unit price. Never multiply
            // it on a guess, and never leave it available to the pressure path.
            return { ...carryForward(prior!, text, today), price: null, price_range: null, foreign_price: null, price_uncertain: true };
        }
        if (withinReach && !cueName && amount?.marked && /\b(?:need|want|get|buy|order|take)\s+(?:two|three|four|five|\d+)\b/i.test(text) && /\b(?:total|each)\b/i.test(text)) {
            return finishPurchase(carryForward(prior!, text, today), amount, wallet);
        }
        // "come on, just approve it": no new price, no new item. The verdict stands
        // (persuasion is not evidence), on the purchase as it now stands.
        if (!cueName && !amount && isPressureOnly(text) && withinReach && (prior!.price != null || prior!.foreign_price || prior!.price_uncertain)) {
            return { ...prior, cue: 'follow_up', route: false, pressure: true };
        }
        // "how can I make this work?": same item and price; they want the route, not a new verdict.
        if ((!cueName || cueName === 'afford') && !amount && isRouteAsk(text) && withinReach && (prior!.price != null || prior!.foreign_price)) {
            return { ...prior, cue: 'follow_up', pressure: false, route: true };
        }
        // "what if we split it 3 ways?", "and if I wait till payday?": same item, same price, one detail changed.
        if (!cueName && !amount && withinReach && (prior!.price != null || prior!.foreign_price) && isDetailFollowUp(text)) {
            return carryForward(prior, text, today);
        }
    } else if (priceFollowUp && amount && opts.history && opts.history.length > 0) {
        const turns = opts.history.slice(-4);
        for (let i = turns.length - 1; i >= 0; i--) {
            const role = (turns[i].role ?? '').toLowerCase();
            if (role !== 'user') continue;
            const prior = extractPurchase(turnText(turns[i]), wallet, today, { assumePurchase: false });
            if (prior) {
                return finishPurchase({ ...prior, cue: 'follow_up' }, amount, wallet);
            }
            break;
        }
    }
    if (!cueName) return null;

    const win = extractWindow(text);
    const date = win.window === 'date' && win.ref ? resolveDateRef(win.ref, today) : null;
    const amountSpans: Array<[number, number]> = amount ? [[amount.index, amount.index + amount.raw.length]] : [];
    // Every other valid money amount is also a stop for the item phrase.
    for (const c of mergeRanges(text, scanCandidates(text, wallet))) {
        if (!c.rejected) amountSpans.push([c.start, c.end]);
    }
    const keepNumbers: Array<[number, number]> = scanCandidates(text, wallet)
        .filter(c => c.rejected === 'product' || c.rejected === 'glued')
        .map(c => [c.start, c.end]);

    let item = extractItem(text, cue, amountSpans, keepNumbers);
    let purchase: Purchase = {
        price: null,
        currency: wallet,
        foreign_price: null,
        price_range: null,
        per: extractPer(text),
        split_ways: extractSplit(text),
        window: win.window,
        date,
        date_ref: win.window === 'date' ? win.ref : null,
        item,
        cue: cueName,
        ...(USER_CLAIM_RE.test(text) ? { user_claim: true } : {}),
        ...(isEssentialNeed(text) ? { essential: true } : {}),
    };

    // "Can I afford it?" after naming the price in the turn before. On Solon the
    // purchase the conversation settled on (a corrected price included) comes
    // first; otherwise the previous message read as a priced statement.
    if (!amount && (opts.history || thread) && /\b(?:it|that|this|them|those|one)\b/i.test(text)) {
        const settled = thread?.purchase && thread.turnsAgo === 1 && (thread.purchase.price != null || thread.purchase.foreign_price)
            ? thread.purchase
            : null;
        const priorText = thread ? thread.previousUserText : lastUserText((opts.history ?? []).slice(-4));
        const prior = settled ?? (priorText != null ? pricedStatement(priorText, wallet, today) : null);
        if (prior) {
            if (!item) item = prior.item;
            purchase = {
                ...purchase,
                item,
                price: prior.price,
                foreign_price: prior.foreign_price,
                price_range: prior.price_range,
                per: purchase.per === 'once' ? prior.per : purchase.per,
                split_ways: purchase.split_ways ?? prior.split_ways,
            };
        }
        return purchase;
    }
    return amount ? finishPurchase(purchase, amount, wallet) : purchase;
}

// ─── The conversation's current purchase ─────────────────────────────────────

/** How many messages back a conversation is read for its current purchase (≈6 exchanges). Bounded on purpose. */
const THREAD_WINDOW_MESSAGES = 12;
/** A push for a different answer reaches back this many user turns to the purchase it is about. */
const PRESSURE_REACH_TURNS = 3;

function lastUserText(turns: HistoryTurn[]): string | null {
    for (let i = turns.length - 1; i >= 0; i--) {
        if ((turns[i].role ?? '').toLowerCase() === 'user') return turnText(turns[i]);
    }
    return null;
}

/** "I'm looking at a £60 jacket": a priced statement a later "can I afford it?" points back to. */
function pricedStatement(text: string, wallet: string, today: string): Purchase | null {
    if (clauseBounds(text).some(([s, e]) => isLogClause(text.slice(s, e)))) return null;
    const p = extractPurchase(text, wallet, today, { assumePurchase: true });
    return p && (p.price != null || p.foreign_price) ? p : null;
}

/** "ok I bought it", "just paid for it": nothing is pending any more. */
function saysAlreadyBought(text: string): boolean {
    return clauseBounds(text).some(([s, e]) => {
        const clause = text.slice(s, e);
        return isLogClause(clause) && !INCOME_CUE.test(clause);
    });
}

// "what if we split it 3 ways?", "and if I wait till payday?", "actually I'd get it next week".
const DETAIL_FOLLOW_UP_LEAD_RE = /^(?:\W*(?:ok(?:ay)?|so|and|well|hmm|but|actually|alright)\b\W*)*(?:what\s+if|what\s+about|how\s+about|and\s+if|if|suppose|actually|or)\b/i;

/** Changes only the split or the timing of the purchase on the table, with no item or price of its own. */
function isDetailFollowUp(text: string): boolean {
    if (cancelsSplit(text)) return true;
    if (!DETAIL_FOLLOW_UP_LEAD_RE.test(text) || isPressureOnly(text)) return false;
    return extractSplit(text) != null || extractWindow(text).window !== 'unspecified';
}

/** Their share is now the whole bill, not the previously proposed split. */
function cancelsSplit(text: string): boolean {
    return /\b(?:i(?:'m| am| will|'ll)?\s+(?:pay(?:ing)?|cover(?:ing)?|foot(?:ing)?)\s+(?:for\s+everyone|(?:the\s+)?(?:whole|entire|full)\s+(?:bill|cost|amount)|(?:for\s+)?all\s+of\s+it)|(?:we(?:'re| are)|i(?:'m| am)|it(?:'s| is))\s+not\s+split(?:ting)?|(?:no\s+(?:more\s+)?splitting|not\s+splitting|don'?t\s+split|(?:cancel|forget)\s+(?:the\s+)?split))\b/i.test(text)
        && !/\bnot\s+(?:paying|covering)|\bdon'?t\s+(?:pay|cover)|\b(?:he|she|they|someone)\s+(?:says?|said)\b/i.test(text);
}

/** A new count without an explicit total/unit amount makes the old price uncertain. */
function changesQuantityWithoutTotal(text: string, amount: AmountMatch | null): boolean {
    if (amount?.marked || /\b(?:costs?|price|total|each|per\s+(?:one|ticket|item))\b/i.test(text)) return false;
    return /\b(?:need|want|get|buy|order|take|make\s+it)\s+(?:another\s+one|an?\s+extra\s+one|both|two|three|four|five|six|seven|eight|nine|ten|\d+)\b/i.test(text);
}

function changesPayerWithoutShare(text: string): boolean {
    return /^(?:\W*(?:ok(?:ay)?|so|and|but|actually|instead)\b\W*)*(?:what\s+if\s+)?(?:i|we|my\s+friend|someone|they)\b.{0,45}\b(?:pay(?:ing)?|covers?|covering|split(?:ting)?|shar(?:e|ing))\b/i.test(text);
}

/** An explicit switch to another account topic cannot seed a later price reply. */
function changesFinancialSubject(text: string): boolean {
    return /^(?:ok(?:ay)?[,\s]+)?(?:what\s+about|how\s+(?:about|much\s+is|is))\s+my\s+(?:rent|balance|income|salary|savings|bills?|payday)\b/i.test(text);
}

/**
 * The purchase on the table, carried into a follow-up turn: same item, the
 * follow-up's own split / timing / recurrence when it states one, no
 * pressure flag (that belongs to the turn that pushed).
 */
function carryForward(prior: Purchase, text: string, today: string): Purchase {
    const { pressure: _pressure, route: _route, ...rest } = prior;
    const win = extractWindow(text);
    // "it's £180 now" says what it costs now, not that they are buying it today.
    const newWindow = win.window !== 'unspecified'
        && !(win.window === 'today' && !/\b(?:today|tonight|tonite|2day|2nite|this\s+(?:morning|afternoon|evening))\b/i.test(text));
    const split = extractSplit(text);
    const per = extractPer(text);
    return {
        ...rest,
        cue: 'follow_up',
        ...(newWindow
            ? {
                window: win.window,
                date_ref: win.window === 'date' ? win.ref : null,
                date: win.window === 'date' && win.ref ? resolveDateRef(win.ref, today) : null,
            }
            : {}),
        ...(cancelsSplit(text) ? { split_ways: null } : split != null ? { split_ways: split } : {}),
        ...(per !== 'once' ? { per } : {}),
        ...(isEssentialNeed(text) ? { essential: true } : {}),
        ...(USER_CLAIM_RE.test(text) ? { user_claim: true } : {}),
    };
}

/**
 * The purchase the conversation has settled on, read IN ORDER over the last
 * THREAD_WINDOW_MESSAGES messages: a new purchase question replaces it, a
 * price correction ("actually it's £180 now", a bare "£60", "only £20") or a
 * changed detail updates it, a push for a different answer leaves it as it is,
 * and "I bought it" clears it. Each step reads one message with the result so
 * far, never the history again, so the work is bounded and cannot loop.
 */
export function resolvePurchaseThread(history: HistoryTurn[], currencyCode: string, now: Date | string): PurchaseThread {
    const wallet = normalizeWallet(currencyCode);
    const today = todayOf(now);
    const users = (Array.isArray(history) ? history.slice(-THREAD_WINDOW_MESSAGES) : [])
        .filter(t => (t?.role ?? '').toLowerCase() === 'user')
        .map(t => String(turnText(t) ?? '').replace(/\s+/g, ' ').trim())
        .filter(Boolean);
    let purchase: Purchase | null = null;
    let touched = -1;
    let previous: string | null = null;
    for (let i = 0; i < users.length; i++) {
        const step: PurchaseThread = { purchase, turnsAgo: purchase ? i - touched : Number.POSITIVE_INFINITY, previousUserText: previous };
        const found = extractPurchase(users[i], wallet, today, { conversational: true, thread: step });
        if (found) {
            purchase = found;
            touched = i;
        } else if (saysAlreadyBought(users[i]) || changesFinancialSubject(users[i])) {
            purchase = null;
            touched = -1;
        }
        previous = users[i];
    }
    return { purchase, turnsAgo: purchase ? users.length - touched : Number.POSITIVE_INFINITY, previousUserText: previous };
}

function finishPurchase(p: Purchase, amount: AmountMatch, wallet: string): Purchase {
    const { price_uncertain: _uncertain, ...known } = p;
    if (amount.foreign) {
        return { ...known, price: null, price_range: null, foreign_price: { amount: amount.amount, currency: amount.currency } };
    }
    return {
        ...known,
        price: roundMoney(amount.amount, wallet),
        currency: wallet,
        foreign_price: null,
        price_range: amount.range
            ? { low: roundMoney(amount.range.low, wallet), high: roundMoney(amount.range.high, wallet) }
            : null,
    };
}

// ─── Context ─────────────────────────────────────────────────────────────────

/** "₦48000.00", "£20.41", "ر.ع.1.250", "-£5.00", "£-5.00", 20.41 → number; anything else → null. */
export function parseMoneyValue(v: unknown): number | null {
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    if (typeof v !== 'string') return null;
    const s = v.trim();
    if (!s || /not\s+provided|unknown|n\/a/i.test(s)) return null;
    const m = s.match(/(-?)\s*(\d[\d,]*(?:\.\d+)?)/);
    if (!m) return null;
    const n = parseFloat(m[2].replace(/,/g, ''));
    if (!Number.isFinite(n)) return null;
    const negative = m[1] === '-' || /^-/.test(s);
    return negative ? -n : n;
}

function parseLocalDate(v: unknown): string | null {
    if (typeof v !== 'string' || !v.trim()) return null;
    const iso = v.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    // "Thursday, 24 September 2026" (en-GB) or "September 24, 2026".
    const a = v.match(new RegExp(`(\\d{1,2})\\s+${MONTH_RE_SRC}\\w*,?\\s+(\\d{4})`, 'i'));
    const b = v.match(new RegExp(`${MONTH_RE_SRC}\\w*\\s+(\\d{1,2}),?\\s+(\\d{4})`, 'i'));
    let day: number | null = null;
    let month = -1;
    let year: number | null = null;
    if (a) { day = parseInt(a[1], 10); month = monthIndex(a[2]); year = parseInt(a[3], 10); }
    else if (b) { month = monthIndex(b[1]); day = parseInt(b[2], 10); year = parseInt(b[3], 10); }
    if (day == null || year == null || month < 0 || day < 1 || day > 31) return null;
    return `${year}-${pad2(month + 1)}-${pad2(day)}`;
}

function asObject(v: unknown): Record<string, unknown> | null {
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function asArray(v: unknown): unknown[] {
    return Array.isArray(v) ? v : [];
}

function str(v: unknown): string | null {
    return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/** "User is on day 10/117 of making …" → 108 days left including today. */
function runwayDaysLeft(line: string | null): number | null {
    if (!line) return null;
    const m = line.match(/\bday\s+(\d+)\s*\/\s*(\d+)\b/i);
    if (!m) return null;
    const day = parseInt(m[1], 10);
    const total = parseInt(m[2], 10);
    const left = total - day + 1;
    return left >= 1 ? left : null;
}

/** The client's contextJSON (string or object) → the fields the engine needs. Never throws. */
export function readPurchaseContext(contextJSON: string | object | null | undefined): PurchaseContext {
    let raw: Record<string, unknown> | null = null;
    try {
        raw = typeof contextJSON === 'string' ? asObject(JSON.parse(contextJSON)) : asObject(contextJSON);
    } catch {
        raw = null;
    }
    const c = raw ?? {};
    const runwayLine = str(c.runway_instruction);
    const runwayDays = runwayDaysLeft(runwayLine);
    const cashflow = asObject(c.cashflow);
    const cycleRaw = cashflow ? cashflow.cycle_days_remaining : undefined;
    const cycleDays = typeof cycleRaw === 'number' && Number.isFinite(cycleRaw) && cycleRaw >= 1
        ? Math.round(cycleRaw)
        : parseMoneyValue(cycleRaw) != null && (parseMoneyValue(cycleRaw) as number) >= 1
            ? Math.round(parseMoneyValue(cycleRaw) as number)
            : null;
    const currency = str(c.currency);
    const incomeMode = str(c.income_mode);
    const noFixedPayday = str(c.pay_frequency) === 'irregular' || incomeMode === 'irregular' || incomeMode === 'none';
    // Stretch mode (irregular, no income estimate) spreads cash over this
    // horizon, not over the days to the 1st of next month.
    const horizonRaw = c.stretch_horizon_days;
    const horizon = typeof horizonRaw === 'number' && Number.isFinite(horizonRaw) && horizonRaw >= 1 ? Math.round(horizonRaw) : null;
    const days = runwayDays ?? (noFixedPayday && horizon != null ? horizon : cycleDays);

    return {
        currency: currency && /^[A-Za-z]{3}$/.test(currency) ? currency.toUpperCase() : null,
        today: parseLocalDate(c.current_date),
        safe_today: parseMoneyValue(c.safe_to_spend_today),
        true_safe: parseMoneyValue(c.true_safe_to_spend),
        days_to_next_money: days,
        days_source: runwayDays != null ? 'runway' : days != null ? 'cycle' : null,
        wallet_balance: parseMoneyValue(c.wallet_balance),
        upcoming_obligations: asArray(c.upcoming_obligations_30d).map(o => {
            const r = asObject(o) ?? {};
            return { name: str(r.name) ?? '', amount: parseMoneyValue(r.amount), due: parseLocalDate(r.due) };
        }),
        total_locked_in_pots: parseMoneyValue(c.total_locked_in_pots),
        goals: asArray(c.goals).map(g => {
            const r = asObject(g) ?? {};
            return {
                name: str(r.name) ?? '',
                priority: str(r.priority),
                remaining: parseMoneyValue(r.remaining),
                saved: parseMoneyValue(r.saved),
                target: parseMoneyValue(r.target),
            };
        }),
        income_mode: str(c.income_mode),
        is_runway: runwayLine != null,
        merchant_averages: asArray(c.merchant_averages).flatMap(x => {
            const r = asObject(x) ?? {};
            const merchant = str(r.merchant);
            const avg = parseMoneyValue(r.avg_amount);
            if (!merchant || avg == null) return [];
            return [{ merchant, avg_amount: avg, visits: typeof r.visits === 'number' ? r.visits : null }];
        }),
        data_incomplete: c.data_incomplete === true,
        monthly_income: (() => {
            const n = parseMoneyValue(c.monthly_income);
            return n != null && n > 0 ? n : null;
        })(),
        daily_allowance: (() => {
            const n = parseMoneyValue(c.daily_allowance);
            return n != null && n >= 0 ? n : null;
        })(),
        spent_today: null,
        spent_today_discretionary: (() => {
            const n = parseMoneyValue(c.spent_today_discretionary);
            return n != null && n >= 0 ? n : null;
        })(),
        no_fixed_payday: runwayDays == null && noFixedPayday,
    };
}

/** No real date for their next money: a cycle end for someone with no payday. */
function hasNextMoneyDate(ctx: PurchaseContext): boolean {
    return !(ctx.no_fixed_payday && ctx.days_source !== 'runway');
}

/**
 * The day's whole allowance, before today's spending. safe_today is the part
 * LEFT today, so multiplying it by the days ahead reads one lunch as "nothing
 * left until payday". Order: the client's own daily_allowance; else rebuilt
 * from today's spend (USER SIGNALS); else safe_today.
 *
 * With something left today the rebuild is exact: safe_today + spent, capped
 * at the start-of-day pool over the days left (the runway maths, and the cash
 * cap of the budget maths). With nothing left the day may be overspent, so its
 * size is unknown: take what they spent, at most the pool over the days left,
 * so a big one-off (rent paid today) never reads as a big daily allowance.
 */
export function dailyAllowanceOf(ctx: PurchaseContext, safe: number | null, trueSafe: number | null, days: number | null): number | null {
    if (safe == null) return null;
    if (ctx.daily_allowance != null && Number.isFinite(ctx.daily_allowance)) return Math.max(safe, ctx.daily_allowance);
    const spent = ctx.spent_today != null && Number.isFinite(ctx.spent_today) && ctx.spent_today > 0 ? ctx.spent_today : 0;
    if (spent <= 0) return safe;
    const perDay = trueSafe != null && days != null && days >= 1;
    if (safe > 0) {
        const allowance = perDay ? Math.min(safe + spent, (trueSafe + spent) / days) : safe + spent;
        return Math.max(safe, allowance);
    }
    return perDay ? Math.min(spent, trueSafe / days) : spent;
}

// ─── checkPurchase ───────────────────────────────────────────────────────────

function findEstimate(ctx: PurchaseContext, item: string | null): { label: string; amount: number } | null {
    if (!item) return null;
    const words = item.toLowerCase().split(/\s+/).filter(w => w.length >= 3);
    for (const m of ctx.merchant_averages) {
        const name = m.merchant.toLowerCase();
        if (words.some(w => name.includes(w)) || (name.length >= 3 && item.toLowerCase().includes(name))) {
            return { label: m.merchant, amount: m.avg_amount };
        }
    }
    return null;
}

/**
 * The goal this purchase looks like: a shared item word AND a price near the
 * goal's target, so "laptop sleeve £25" is not the £450 laptop goal. Data only.
 */
function findGoalMatch(ctx: PurchaseContext, purchase: Purchase): CheckResult['goal_match'] {
    if (!purchase.item || purchase.price == null) return null;
    const words = purchase.item.toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3 && !GOAL_STOP.has(w));
    if (words.length === 0) return null;
    for (const g of ctx.goals) {
        const target = g.target ?? null;
        if (!g.name || target == null || target <= 0) continue;
        const name = g.name.toLowerCase();
        if (!words.some(w => name.includes(w))) continue;
        if (purchase.price < target * 0.6 || purchase.price > target * 1.5) continue;
        return { name: g.name, saved: g.saved ?? null, target };
    }
    return null;
}

export function checkPurchase(ctx: PurchaseContext, purchase: Purchase, now: Date | string): CheckResult {
    const currency = normalizeWallet(ctx.currency ?? purchase.currency);
    const r = (n: number | null): number | null => (n == null || !Number.isFinite(n) ? null : roundMoney(n, currency));
    const today = ctx.today ?? todayOf(now);

    const days = ctx.days_to_next_money != null && ctx.days_to_next_money >= 1 ? Math.round(ctx.days_to_next_money) : null;
    const trueSafe = ctx.true_safe != null ? Math.max(0, ctx.true_safe) : null;
    let safe = ctx.safe_today != null ? Math.max(0, ctx.safe_today) : null;
    if (safe == null && trueSafe != null && days != null) safe = trueSafe / days;
    // safe = what is left TODAY; allowance = one whole day, for every day after today.
    const allowance = dailyAllowanceOf(ctx, safe, trueSafe, days);
    // safe is clamped at 0, so an OVERSPENT day would lose its overspend and
    // hand the days ahead a full allowance each (£1,000 over 10 days, £900 spent
    // today: £100 left, not £900). When the client sent its own whole-day
    // allowance and nothing is left today, carry the overspend (server-read
    // spend − allowance) across the days ahead. Without the client's allowance
    // the day's size is only a rebuilt guess (dailyAllowanceOf), so no carry.
    // The overspend pairs with the allowance, so it is measured the way the
    // allowance is: the client's discretionary spend (bills excluded). The
    // server-read spent_today counts tracked subscription charges, which the
    // engine keeps out of today's drain — using it would carry a £500 bill as
    // "overspend" (£100 allowance, £100 spent, £500 bill: ceiling £400, not £900).
    // Builds that do not send the figure fall back to the server-read spend: it
    // can over-state the overspend on a day a tracked bill posted, which errs
    // towards caution (a smaller ceiling), never towards approving money that
    // is not there; those builds age out as the client update rolls out.
    const discretionary = ctx.spent_today_discretionary != null && Number.isFinite(ctx.spent_today_discretionary)
        ? ctx.spent_today_discretionary
        : null;
    const spentToday = discretionary != null
        ? Math.max(0, discretionary)
        : (ctx.spent_today != null && Number.isFinite(ctx.spent_today) && ctx.spent_today > 0 ? ctx.spent_today : 0);
    const overspend = safe === 0 && allowance != null && ctx.daily_allowance != null && Number.isFinite(ctx.daily_allowance)
        ? Math.max(0, spentToday - allowance)
        : 0;
    const through = (n: number): number | null => (safe != null && allowance != null ? Math.max(0, safe + allowance * Math.max(0, n - 1) - overspend) : null);

    const cap = (n: number) => (trueSafe != null ? Math.min(n, trueSafe) : n);
    const unmCeiling = safe != null && days != null ? cap(through(days) as number) : trueSafe ?? safe;
    const nextMoneyDate = days != null && hasNextMoneyDate(ctx) ? addDays(today, days) : null;

    // Window size and budget.
    let windowDate: string | null = null;
    let windowDays = 1;
    let windowBudget: number | null = safe;
    let yesLimit: number | null = safe;
    const dow = dayOfWeek(today);
    switch (purchase.window) {
        case 'weekend': {
            const throughSunday = dow === 0 ? 1 : 8 - dow;
            const weekendDays = dow === 0 ? 1 : 2;
            windowDays = throughSunday;
            windowBudget = safe != null ? cap(through(throughSunday) as number) : trueSafe;
            // On Sat/Sun today is one of the weekend days (only safe left); on a weekday both are whole days.
            const weekendRoom = safe != null && allowance != null
                ? (dow === 6 || dow === 0 ? safe + allowance * (weekendDays - 1) : allowance * weekendDays)
                : null;
            yesLimit = weekendRoom != null ? Math.min(weekendRoom, windowBudget ?? Infinity) : null;
            break;
        }
        case 'date': {
            windowDate = purchase.date_ref ? resolveDateRef(purchase.date_ref, today) : purchase.date;
            const n = windowDate ? Math.max(1, daysBetween(today, windowDate) + 1) : 1;
            windowDays = n;
            windowBudget = safe != null ? cap(through(n) as number) : trueSafe;
            // That day's room: what is left today, or a whole day's allowance on a later day.
            const dayRoom = n > 1 ? allowance : safe;
            yesLimit = dayRoom != null ? Math.min(dayRoom, windowBudget ?? Infinity) : null;
            break;
        }
        case 'until_next_money':
            windowDays = days ?? 0;
            windowBudget = unmCeiling;
            // Leave a day's allowance of buffer, except the day before the
            // money comes in: then what is left today is the whole window.
            yesLimit = unmCeiling != null && allowance != null
                ? (days != null && days <= 1 ? unmCeiling : unmCeiling - allowance)
                : null;
            break;
        default:
            windowDays = 1;
            windowBudget = safe;
            yesLimit = safe;
    }
    // Today and unspecified are judged against today, but may borrow until next money.
    const judgedAsToday = purchase.window === 'today' || purchase.window === 'unspecified';
    const ceiling = judgedAsToday && purchase.price != null ? unmCeiling : windowBudget;

    const split = purchase.split_ways != null && purchase.split_ways >= 2 ? purchase.split_ways : null;
    const share = purchase.price != null ? (split ? purchase.price / split : purchase.price) : null;
    const recurring = purchase.per !== 'once' && share != null;
    const dailyImpact = recurring
        ? purchase.per === 'week' ? share / 7 : purchase.per === 'month' ? share / DAYS_PER_MONTH : share
        : null;
    const yearlyCost = recurring
        ? share * (purchase.per === 'week' ? 52 : purchase.per === 'month' ? 12 : 365)
        : null;
    const impact = recurring ? dailyImpact : share;

    const base: CheckResult = {
        verdict: null,
        reason_code: 'no_context',
        currency,
        item: purchase.item,
        price: r(purchase.price),
        price_range: purchase.price_range,
        foreign_price: purchase.foreign_price,
        per: purchase.per,
        split_ways: split,
        your_share: split ? r(share) : null,
        impact: r(impact),
        window: purchase.window,
        window_date: windowDate,
        window_days: windowDays,
        window_budget: r(windowBudget),
        ceiling: r(ceiling),
        safe_today: r(safe),
        daily_allowance: r(allowance),
        true_safe: r(trueSafe),
        days_to_next_money: days,
        next_money_date: nextMoneyDate,
        left_after: null,
        per_day_after: null,
        cut_per_day: null,
        wait_until: null,
        shortfall: null,
        weekly_save: null,
        weeks_to_save: null,
        days_of_allowance: null,
        daily_impact: r(dailyImpact),
        yearly_cost: r(yearlyCost),
        estimate: null,
        context_incomplete: ctx.data_incomplete,
        comfortable_up_to: null,
        small_overrun: false,
        goal_match: findGoalMatch(ctx, purchase),
        user_claim: purchase.user_claim === true,
        pressure: purchase.pressure === true,
        route: purchase.route === true,
        essential: purchase.essential === true,
    };

    if (safe == null && trueSafe == null) return base;

    if (purchase.foreign_price) {
        return { ...base, verdict: 'no_price', reason_code: 'foreign_currency_price', ceiling: r(windowBudget) };
    }
    if (share == null || impact == null) {
        return {
            ...base,
            verdict: 'no_price',
            reason_code: (windowBudget ?? 0) <= 0 ? 'no_price_nothing_left' : 'no_price',
            ceiling: r(windowBudget),
            estimate: findEstimate(ctx, purchase.item),
        };
    }

    const perDayAfter = (spent: number): number | null => {
        if (unmCeiling == null || days == null) return null;
        const left = (unmCeiling - spent) / days;
        return left >= 0 ? r(left) : null;
    };

    if (recurring && dailyImpact != null) {
        // A repeating cost is weighed against a whole day, not what is left of today.
        const perDay = allowance;
        if (perDay == null) return base;
        const after = perDay - dailyImpact;
        const verdict: Verdict = dailyImpact <= perDay * RECURRING_YES_SHARE ? 'yes'
            : (r(dailyImpact) as number) <= (r(perDay) as number) ? 'yes_if' : 'not_yet';
        return {
            ...base,
            verdict,
            reason_code: verdict === 'yes' ? 'recurring_small' : verdict === 'yes_if' ? 'recurring_needs_cut' : 'recurring_over_daily',
            per_day_after: after >= 0 ? r(after) : null,
            cut_per_day: verdict === 'yes_if' ? r(dailyImpact) : null,
            shortfall: verdict === 'not_yet' ? r(dailyImpact - perDay) : null,
            days_of_allowance: perDay > 0 ? Math.round((dailyImpact / perDay) * 10) / 10 : null,
        };
    }

    // Judged on the rounded figures the user is shown, so a price equal to
    // the quoted ceiling is never "short by ₦0".
    const limit = r(ceiling) ?? 0;
    const roundedYes = r(yesLimit);
    const daysOfAllowance = allowance != null && allowance > 0 ? Math.round((impact / allowance) * 10) / 10 : null;
    let verdict: Verdict;
    let reason: string;
    if (roundedYes != null && (r(impact) as number) <= roundedYes) {
        verdict = 'yes';
        reason = purchase.window === 'weekend' ? 'fits_weekend'
            : purchase.window === 'date' ? 'fits_on_date'
                : purchase.window === 'until_next_money' ? 'fits_until_next_money'
                    : 'fits_today';
    } else if ((r(impact) as number) <= limit) {
        verdict = 'yes_if';
        reason = judgedAsToday ? 'uses_future_days'
            : purchase.window === 'until_next_money' ? 'tight_until_next_money'
                : 'fits_if_spend_low_until_then';
    } else {
        verdict = 'not_yet';
        reason = limit <= 0 ? 'nothing_left' : 'over_ceiling';
    }

    // What the purchase goes over today's remainder by, counting any overspend
    // already carried: the part tomorrow has to absorb.
    const overrun = safe != null ? Math.max(0, impact - safe + overspend) : null;
    // Only when the day's size is actually known (the client's daily_allowance, or
    // today's spend read server-side). dailyAllowanceOf falls back to "what is left"
    // otherwise, which is a placeholder: unknown means a plain wait, never a go.
    const allowanceKnown = ctx.daily_allowance != null || ctx.spent_today != null;
    const smallOverrun = verdict === 'yes_if' && reason === 'uses_future_days' && allowanceKnown
        && safe != null && allowance != null && allowance > 0 && overrun != null
        && (r(overrun) as number) <= (r(allowance * SMALL_OVERRUN_SHARE) as number);
    // The biggest price that is still a plain "go" here: the engine's yes limit,
    // or today's remainder plus a small overrun when judged as today.
    const goLimit = judgedAsToday && allowanceKnown && safe != null && allowance != null && allowance > 0
        ? Math.min(Math.max(yesLimit ?? 0, safe + allowance * SMALL_OVERRUN_SHARE - overspend), limit)
        : yesLimit;
    const comfortableUpTo = goLimit != null && (r(goLimit) as number) > 0 ? r(goLimit) : null;

    const out: CheckResult = {
        ...base,
        verdict,
        reason_code: reason,
        left_after: (r(impact) as number) <= limit ? r(limit - impact) : null,
        per_day_after: perDayAfter(impact),
        days_of_allowance: daysOfAllowance,
        comfortable_up_to: comfortableUpTo,
        small_overrun: smallOverrun,
    };
    if (verdict === 'yes_if' && judgedAsToday && safe != null && allowance != null && allowance > 0) {
        // Today's remainder, then whole days: the day it has been covered.
        const laterDays = Math.max(0, Math.ceil((impact - safe + overspend) / allowance - 1e-9));
        out.wait_until = addDays(today, laterDays);
        const pda = out.per_day_after;
        out.cut_per_day = pda != null ? r(Math.max(0, allowance - pda)) : null;
    }
    if (verdict === 'not_yet') {
        out.shortfall = r(impact - limit);
        if (allowance != null && allowance > 0) {
            const weekly = allowance * WEEKLY_SAVE_DAYS;
            out.weekly_save = r(weekly);
            out.weeks_to_save = Math.ceil(impact / weekly);
        }
    }
    return out;
}

// ─── Rendering ───────────────────────────────────────────────────────────────

function prettyDate(ymd: string): string {
    const d = parseYmd(ymd);
    const wd = WEEKDAYS[d.getUTCDay()];
    const mo = MONTHS[d.getUTCMonth()];
    return `${wd[0].toUpperCase()}${wd.slice(1)} ${d.getUTCDate()} ${mo[0].toUpperCase()}${mo.slice(1)}`;
}

function windowPhrase(res: CheckResult, language?: string): string {
    const t = (text: string, values?: Record<string, string>) => localizedCopy(text, language, values);
    switch (res.window) {
        case 'weekend':
            return t('this weekend');
        case 'date':
            return res.window_date ? t('by {date}', { date: language && language !== 'en' ? new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short', weekday: 'short', timeZone: 'UTC' }).format(parseYmd(res.window_date)) : prettyDate(res.window_date) }) : t('by then');
        case 'until_next_money':
            return t('before your next money comes in');
        default:
            return t('today');
    }
}

/** User text going into a prompt: one line, no quotes or delimiters, short. */
function quoteData(s: string): string {
    return `"${s.replace(/[\r\n]+/g, ' ').replace(/["“”<>=`]/g, '').slice(0, 40).trim()}"`;
}

export interface VerdictTextOptions {
    /** Resolved reply language; does not change currency or the computed verdict. */
    language?: string;
    /**
     * Solon's tag for a yes_if is "wait" (decision 2026-09-23), so his line
     * states the condition first ("Only if…") and never opens with "Yes".
     */
    persona?: 'atlas' | 'solon';
}

/**
 * Solon's verdict tag for a purchase check (orchestrator decision 2026-09-23,
 * refined 2026-10-12): yes → go, yes_if → wait (the text states the condition),
 * not_yet → skip, no_price → no forced tag.
 *
 * Given the whole CheckResult, one yes_if is a "go": a one-off that only goes
 * over today's remainder by a small share of a day (SMALL_OVERRUN_SHARE), where
 * "wait" read as a warning on a £12 lunch. Given just the verdict string (old
 * callers) the plain table applies. The engine verdict itself never changes.
 */
export function solonVerdictFor(verdict: Verdict | null | undefined): 'go' | 'wait' | 'skip' | null;
export function solonVerdictFor(check: CheckResult | null | undefined): 'go' | 'wait' | 'skip' | null;
export function solonVerdictFor(input: Verdict | CheckResult | null | undefined): 'go' | 'wait' | 'skip' | null {
    const check = input != null && typeof input === 'object' ? input : null;
    const verdict = check ? check.verdict : (input as Verdict | null | undefined);
    if (verdict === 'yes_if' && check?.small_overrun === true) return 'go';
    // A claimed need the money does not cover is not "don't buy it": it is a gap
    // with a route (the computed shortfall and saving plan). Never turns into a go.
    if (verdict === 'not_yet' && check?.essential === true) return 'wait';
    return verdict === 'yes' ? 'go' : verdict === 'yes_if' ? 'wait' : verdict === 'not_yet' ? 'skip' : null;
}

/**
 * The saving route as a conditional sentence, localized: "If you can spare £20 a
 * week, you'd have it in 9 weeks." The weekly figure is a heuristic, never
 * verified spare money, so it is only ever offered as an "if". null without one.
 */
export function savingPlanSentence(res: Pick<CheckResult, 'currency' | 'weekly_save' | 'weeks_to_save'>, currencyCode?: string, language?: string): string | null {
    if (res.weeks_to_save == null || res.weekly_save == null) return null;
    const cur = normalizeWallet(currencyCode ?? res.currency);
    return localizedCopy(res.weeks_to_save === 1 ? "If you can spare {amount} a week, you'd have it in {weeks} week." : "If you can spare {amount} a week, you'd have it in {weeks} weeks.", language, { amount: formatMoney(res.weekly_save, cur), weeks: res.weeks_to_save });
}

/** A short English verdict line the server can fall back on when the model fails. */
export function purchaseVerdictSentence(res: CheckResult, currencyCode?: string, opts: VerdictTextOptions = {}): string {
    const cur = normalizeWallet(currencyCode ?? res.currency);
    const t = (text: string, values?: Record<string, string | number>) => localizedCopy(text, opts.language, values);
    const window = () => windowPhrase(res, opts.language);
    const yesIf = opts.persona === 'solon' ? 'Only if' : 'Yes, if';
    const f = (n: number | null) => (n == null ? '' : formatMoney(n, cur));
    const what = res.item ? (opts.language && opts.language !== 'en' ? res.item : `the ${res.item}`) : opts.language && opts.language !== 'en' ? t('that purchase') : 'that';
    if (res.verdict == null) return t("I can't see your numbers right now, so I can't check that yet.");
    if (res.verdict === 'no_price') {
        if (res.foreign_price) {
            return t('I can only check prices in your own currency. You can spend up to {ceiling} {window}.', { ceiling: f(res.ceiling), window: window() });
        }
        return t('You can spend up to {ceiling} {window}.', { ceiling: f(res.ceiling), window: window() });
    }
    if (res.per !== 'once') {
        const perDay = f(res.daily_impact);
        const allowance = f(res.daily_allowance ?? res.safe_today);
        if (res.verdict === 'yes') return t("Yes, {item} is about {daily} a day, which fits in your {allowance} a day. That's {yearly} a year.", { item: what, daily: perDay, allowance, yearly: f(res.yearly_cost) });
        if (res.verdict === 'yes_if') return t('Only if you cut {daily} a day elsewhere: it takes {daily} of your {allowance} a day, {yearly} a year.', { daily: perDay, allowance, yearly: f(res.yearly_cost) });
        return t('Not yet: {daily} a day is more than your {allowance} a day.', { daily: perDay, allowance });
    }
    const cost = f(res.your_share ?? res.price);
    if (res.verdict === 'yes') {
        return res.per_day_after != null
            ? t("Yes, {cost} fits. You'd still have {daily} a day until your next money.", { cost, daily: f(res.per_day_after) })
            : t('Yes, {cost} fits in what you can spend {window}.', { cost, window: window() });
    }
    if (res.verdict === 'yes_if') {
        if (res.reason_code === 'uses_future_days') {
            // Atlas's card for this check reads "Yes, if you wait until {date}" (wait_until is
            // set for a yes_if judged as today), so the sentence names that condition and
            // date, never a second one: "go easy after" under a wait-until card (14 Oct).
            if (opts.persona !== 'solon' && res.wait_until) {
                return `Yes, if you wait until ${prettyDate(res.wait_until)}: ${cost} is more than today's ${f(res.safe_today)}, and your daily allowance covers it by then.`;
            }
            // Solon tags a small overrun "go": a plain yes that says what it borrows.
            if (opts.persona === 'solon' && res.small_overrun && res.safe_today != null) {
                const over = f(Math.max(0, roundMoney((res.your_share ?? res.price ?? 0) - res.safe_today, cur)));
                return res.per_day_after != null
                    ? t("Yes, {cost} fits. It's {over} more than today's {today}, which tomorrow's allowance absorbs, and you'd still have {daily} a day until your next money.", { cost, over, today: f(res.safe_today), daily: f(res.per_day_after) })
                    : t("Yes, {cost} fits. It's {over} more than today's {today}, which tomorrow's allowance absorbs.", { cost, over, today: f(res.safe_today) });
            }
            return res.per_day_after != null
                ? t(`${yesIf} you go easy after: {cost} is more than today's {today}, so you'd have {daily} a day until your next money.`, { cost, today: f(res.safe_today), daily: f(res.per_day_after) })
                : t(`${yesIf} you go easy after: {cost} is more than today's {today}.`, { cost, today: f(res.safe_today) });
        }
        if (res.reason_code === 'tight_until_next_money') {
            return t('Just about: it fits, but leaves {left} until your next money comes in.', { left: f(res.left_after) });
        }
        return t(`${yesIf} you keep spending low until then: you can spend up to {ceiling} {window}.`, { ceiling: f(res.ceiling), window: window() });
    }
    const plan = savingPlanSentence(res, currencyCode, opts.language);
    const save = plan ? ` ${plan}` : '';
    // Judged as today but measured against the days until next money: say so, not "today".
    const borrowsAhead = (res.window === 'today' || res.window === 'unspecified') && res.ceiling !== res.window_budget;
    return t("Not yet: that's {shortfall} more than the {ceiling} you can spend {window}.", { shortfall: f(res.shortfall), ceiling: f(res.ceiling), window: borrowsAhead ? t('before your next money comes in') : window() }) + save;
}

export const PURCHASE_CHECK_HEADER =
    'PURCHASE CHECK (computed by Stash; state the verdict and at most two of these numbers exactly; do not recompute)';

/**
 * Solon's header: the same authority, but the numbers are facts to draw on, not a
 * quota to recite. "State ... two of these numbers" made every character read the
 * same allowance and per-day figure back after the verdict.
 */
export const SOLON_PURCHASE_CHECK_HEADER =
    'PURCHASE CHECK (computed by Stash; the decision and these numbers are facts, not a script: keep the decision exactly, quote only the numbers the reply needs (at most two, possibly none) and quote them exactly; do not recompute)';

/**
 * Why the check came out as it did, as a plain fact for the model to put in its own
 * words. Solon's block carries this INSTEAD of the ready-made summary sentence
 * (purchaseVerdictSentence stays the deterministic fallback), so there is no
 * reply-shaped line to copy. It states no number: every number has its own line.
 */
function solonReasonFact(res: CheckResult): string | null {
    switch (res.reason_code) {
        case 'fits_today': case 'fits_weekend': case 'fits_on_date': case 'fits_until_next_money':
            return 'fits inside what they can spend in this window';
        case 'uses_future_days':
            return res.small_overrun
                ? "a little over what is left today; the next day's allowance absorbs it"
                : 'more than is left today; it borrows from the days until next money (see "the trade")';
        case 'tight_until_next_money':
            return 'fits, but leaves little until next money';
        case 'fits_if_spend_low_until_then':
            return 'requires spending to stay low until the date it is judged for';
        case 'over_ceiling':
            return 'more than they can spend in this window';
        case 'nothing_left':
            return 'nothing is spendable in this window';
        case 'recurring_small':
            return 'a repeating cost that takes a small share of the daily allowance';
        case 'recurring_needs_cut':
            return 'a repeating cost requiring an equivalent cut elsewhere each day';
        case 'recurring_over_daily':
            return 'a repeating cost bigger than the daily allowance';
        case 'no_price': case 'no_price_nothing_left':
            return 'no price given yet';
        case 'foreign_currency_price':
            return 'the price is in a different currency, so it cannot be checked';
        default:
            return null;
    }
}

/**
 * What a conditional yes costs, as one fact with its size: "£4.43 a day to spend
 * until next money instead of the usual £9 a day (about half)". Round six (12 Oct)
 * gave only "requires spending to stay low" plus a bare per-day figure, and every
 * character paraphrased it into the same "only if you're ready to live on £4.43 a
 * day" line, often as deprivation ("monastic rations", "live on basically
 * nothing"). The size word is computed, so no voice has to guess how bad it is.
 */
function solonTradeFact(res: CheckResult, f: (n: number | null) => string | null): string | null {
    if (res.verdict !== 'yes_if' || res.small_overrun || res.per_day_after == null) return null;
    const after = f(res.per_day_after);
    const usual = res.daily_allowance != null && res.daily_allowance > 0 ? res.daily_allowance : null;
    // No usual figure, or one the per-day figure is not below: no comparison to make.
    if (usual == null || res.per_day_after > usual * 1.05) return `${after} a day to spend until next money. Spending room, not what they live on`;
    const share = res.per_day_after / usual;
    const size = share >= 0.9 ? 'almost the same as usual'
        : share >= 0.7 ? 'a bit less than usual'
            : share >= 0.55 ? 'about two-thirds of usual'
                : share >= 0.4 ? 'about half of usual'
                    : share >= 0.25 ? 'about a third of usual'
                        : share >= 0.1 ? 'a small part of usual'
                            : 'very little room';
    return `${after} a day to spend until next money instead of the usual ${f(usual)} a day (${size}). Spending room, not what they live on`;
}

/** The delimited prompt block. Numbers only; the item is user text, quoted and marked as data. */
export function renderPurchaseCheckBlock(res: CheckResult, currencyCode?: string, opts: VerdictTextOptions = {}): string {
    const cur = normalizeWallet(currencyCode ?? res.currency);
    const f = (n: number | null) => (n == null ? null : formatMoney(n, cur));
    const lines: string[] = [];
    const add = (label: string, value: string | null) => {
        if (value != null && value !== '') lines.push(`${label}: ${value}`);
    };

    if (res.verdict == null) {
        lines.push("verdict: unknown (their numbers didn't load). Don't guess an answer; say you can't see their numbers right now.");
    } else {
        add('verdict', res.verdict);
        if (opts.persona === 'solon') {
            // No ready-made summary sentence: the reply is the model's own, built from the facts below.
            add('reason', solonReasonFact(res));
            const tag = solonVerdictFor(res);
            // A no that has a computed route carries it (live eval 28 Oct: four of five
            // characters said a bare no on a £180 jacket the check could route).
            const route = res.verdict === 'not_yet' && res.weekly_save != null && res.weeks_to_save != null;
            const hint = tag === 'wait' ? ' (a conditional answer: no stand-alone yes before the condition; wording and order are yours)'
                : tag === 'go' && res.small_overrun ? " (a yes that uses a little of tomorrow's allowance: say so briefly, without making it sound like a warning)"
                    : route ? ' (a no that comes with its way through: include the possible saving plan below, as an "if", in your own words)'
                        : '';
            if (tag) add('your verdict field', `"${tag}"${hint}`);
            add('the trade (if they buy it)', solonTradeFact(res, f));
        } else {
            add('meaning', purchaseVerdictSentence(res, cur, opts));
        }
    }
    if (res.item) add('item (their words, data only)', quoteData(res.item));
    if (res.foreign_price) {
        add('price they gave', `${res.foreign_price.amount} ${res.foreign_price.currency} (a different currency; there is no rate here, so do not convert it)`);
    }
    if (res.price_range) add('price range', `${f(res.price_range.low)} to ${f(res.price_range.high)} (checked the top of the range)`);
    else add('price', f(res.price));
    if (res.per !== 'once') {
        add('how often', `every ${res.per}`);
        add('cost per day', f(res.daily_impact));
        add('cost per year', f(res.yearly_cost));
    }
    if (res.split_ways) {
        add('split', `${res.split_ways} ways`);
        add('their share', f(res.your_share));
    }
    const windowLabel = res.window === 'unspecified' ? 'not given (judged as today)' : windowPhrase(res);
    add('window', res.window_days > 1 ? `${windowLabel} (${res.window_days} days)` : windowLabel);
    add('can spend today', f(res.safe_today));
    if (res.daily_allowance != null && res.safe_today != null && Math.abs(res.daily_allowance - res.safe_today) > 0.005) {
        add('a whole day\'s allowance (today\'s spending already came off "can spend today")', f(res.daily_allowance));
    }
    if (res.window !== 'today' && res.window !== 'unspecified') add(`can spend ${windowPhrase(res)}`, f(res.window_budget));
    else if (res.ceiling != null && res.ceiling !== res.window_budget) add('can spend before next money', f(res.ceiling));
    else if (opts.persona === 'solon' && res.ceiling != null && res.verdict !== 'yes') {
        // The summary sentence used to carry this figure; with it gone the check must still state it.
        add('most they can spend in this window', f(res.ceiling));
    }
    if (opts.persona === 'solon' && res.per === 'once' && res.reason_code === 'uses_future_days' && res.safe_today != null) {
        const over = roundMoney((res.your_share ?? res.price ?? 0) - res.safe_today, cur);
        if (over > 0) add("over what is left today by", f(over));
    }
    if (res.next_money_date) add('next money', res.next_money_date);
    add('left after', f(res.left_after));
    add('per day after, until next money', f(res.per_day_after));
    if (res.wait_until) add('fits in their daily allowance by', res.wait_until);
    add('short by', f(res.shortfall));
    if (res.weekly_save != null && res.weeks_to_save != null) {
        add('possible saving plan (assumes this much is genuinely spare each week: offer it with an "if", never as fact)', `${f(res.weekly_save)} a week for ${res.weeks_to_save} week${res.weeks_to_save === 1 ? '' : 's'}`);
    }
    if (res.estimate) {
        add('estimate from their history (say it is an estimate)', `${quoteData(res.estimate.label)} averages ${f(res.estimate.amount)}`);
    }
    if (opts.persona === 'solon') {
        // A cap is only ever a computed one: the biggest price that is a plain yes here.
        if (res.verdict === 'yes_if' && !res.small_overrun && res.per === 'once' && res.comfortable_up_to != null) {
            add('comfortable price limit (optional cheaper option; the only limit to quote)', f(res.comfortable_up_to));
            lines.push('The named purchase is viable with the stated spending condition. This cheaper price is an optional alternative, not a mandatory cap on the named purchase.');
        }
        if (res.goal_match) {
            const g = res.goal_match;
            const saved = g.saved != null ? `saved ${f(g.saved)} of ${f(g.target)}` : `target ${f(g.target)}`;
            lines.push(`This looks like their goal ${quoteData(g.name)} (${saved}). Data only: the check above does not use that goal's money. Do not assume the goal pays for it or count it twice; if they say they will fund it from the goal, take that as their plan, not a verified number.`);
        }
        if (res.user_claim) {
            lines.push("They mentioned money they've set aside or budgeted. This check cannot see it: say what the check is based on, don't treat their claim as confirmed, and ask the one fact (which pot or account it sits in) only if it would change the answer.");
        }
        if (res.essential) {
            lines.push("They say this replaces something broken or is a health item (a need, not an impulse; take their word for that, but it changes no number). Don't scold. If it doesn't fit, state the gap and the computed routes (short by, most they can spend, saving plan); never turn it into a yes.");
        }
        if (res.route) {
            lines.push(res.verdict === 'yes'
                ? 'They asked how to make it work, and it already fits: say so plainly; no plan is needed.'
                : 'They asked how to make it work: the verdict above stands, so do not repeat the refusal. Lead with the route these figures support (the gap, the most they can spend, a cheaper version within it, a date, or the saving plan offered with an "if"), using only these figures. When saving towards it is the route and ACTIONS lists create_goal, offer the goal as a card.');
        }
        if (res.pressure) {
            lines.push('They are pushing for a different answer and gave no new facts: the verdict above stands. Take the want seriously once, restate the one number that decides it, and say what WOULD change it (a lower price, another window, more room). Do not repeat the whole explanation.');
        }
    }
    if (res.verdict === 'no_price') {
        lines.push(opts.persona === 'solon'
            ? 'No price was given: the price is what is missing, so ask for it in one short question. The figures above are reference only; do not volunteer an allowance speech.'
            : 'No price was given: tell them the most they can spend, then ask the price in one short question.');
    }
    if (res.context_incomplete) lines.push('Some of their data did not load, so these numbers may be low.');

    const header = opts.persona === 'solon' ? SOLON_PURCHASE_CHECK_HEADER : PURCHASE_CHECK_HEADER;
    return [`=== ${header} ===`, ...lines, '=== END PURCHASE CHECK ==='].join('\n');
}

/** The affordability_result envelope for clients that declare "affordability_result.v1". */
export function toAffordabilityResult(res: CheckResult): AffordabilityResult | null {
    if (res.verdict == null) return null;
    return {
        version: 1,
        verdict: res.verdict,
        currency: res.currency,
        item: res.item,
        price: res.price,
        per: res.per,
        split_ways: res.split_ways,
        your_share: res.your_share,
        window: res.window,
        window_days: res.window_days,
        window_budget: res.window_budget,
        left_after: res.left_after,
        per_day_after: res.per_day_after,
        ceiling: res.ceiling,
        next_money_date: res.next_money_date,
        wait_until: res.wait_until,
        daily_impact: res.daily_impact,
        yearly_cost: res.yearly_cost,
        reason_code: res.reason_code,
    };
}

// ─── Saving plans, stretches, next money, spend lists ───────────────────────
// Three questions that look like purchases and are not. Each gets its own
// small engine so the model quotes a number code worked out, the same way it
// quotes the purchase check:
//   "₦200k for a laptop by March, how much a month?"   → saving plan (per month)
//   "30k a month into my laptop goal, when?"            → saving plan (months to go)
//   "10k for the whole week, how much a day?"           → stretch (per day)
//   "₦500 left for the next 5 days"                     → stretch (per day)
//   "how do I make it last till January?"               → stretch (their daily figure)

/** Purchase cues that mean "buy", so a saving word nearby does not cancel them. */
const BUY_CUES: ReadonlySet<PurchaseCue> = new Set<PurchaseCue>(['afford', 'should_buy', 'can_i', 'is_it_ok', 'worth', 'pidgin', 'spend_ceiling']);

const SAVING_WORDS_RE = /\b(?:goals?|save|saving|savings|put\s+(?:it\s+)?(?:aside|away)|set\s+aside|stash\s+away)\b/i;
const PER_PERIOD_ASK_RE = /\bhow\s+much\s+(?:do\s+i\s+need\s+(?:to\s+(?:save|put\s+aside)\s+)?|should\s+i\s+(?:save|put\s+aside)\s+|to\s+(?:save|put\s+aside)\s+)?(?:a|per|each|every)\s+(month|week)\b|\bhow\s+much\s+(?:monthly|weekly)\b/i;
const BY_DATE_RE = new RegExp(`\\bby\\s+(?:the\\s+)?(?:end\\s+of\\s+)?(?:(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?)?(?:next\\s+)?${MONTH_RE_SRC}(?:\\s+(\\d{1,2})(?:st|nd|rd|th)?)?(?:\\s+(20\\d\\d))?\\b`, 'i');

/** A question about saving towards something, not about buying it now. */
export function isSavingQuestion(text: string): boolean {
    const t = String(text ?? '');
    return SAVING_WORDS_RE.test(t) || (PER_PERIOD_ASK_RE.test(t) && BY_DATE_RE.test(t));
}

const STRETCH_PERIOD_SRC = '(?:\\d{1,3}|two|three|four|five|six|seven|eight|nine|ten|a|one)\\s+(?:days?|weeks?)';
const STRETCH_WITH_AMOUNT_RES: RegExp[] = [
    // "₦500 left for the next 5 days", "£40 left to last 2 weeks"
    new RegExp(`\\bleft\\s+(?:for|to\\s+last|to\\s+cover)\\s+(?:the\\s+|this\\s+)?(?:next\\s+|coming\\s+)?${STRETCH_PERIOD_SRC}\\b`, 'i'),
    // "use 10k for this whole week", "I have £60 for the next 3 days", "spend 20k over 2 weeks"
    /\b(?:use|spend|have|got|make|stretch|budget)\b[^.?!]{0,25}?\b(?:for|over|across|through)\s+(?:the\s+|this\s+|a\s+|one\s+)?(?:whole\s+|entire\s+|full\s+|next\s+|coming\s+)?(?:(?:\d{1,3}|two|three|four|five|six|seven|eight|nine|ten)\s+)?(?:weeks?|days)\b/i,
    // "make 10k last the week", "make £200 last till Friday"
    /\bmake\s+(?:[₦£€$]\s?)?\d[\d,.]*\s?k?\s+(?:naira\s+|pounds?\s+|quid\s+)?last\b/i,
    // "how much be that per day?", "what's that a day?"
    /\b(?:how\s+much|what)\s+(?:is|be|would\s+be|will\s+be|na|'?s)?\s*(?:that|dat|it|this)\s+(?:per|a|each)\s+day\b/i,
];
/** "Make it last till January", "how I go take budget?", "no fixed payday, how do I budget". */
const STRETCH_PLAN_RE = /\bmake\s+(?:it|this|that|them|my\s+money|the\s+money|my\s+\w+|the\s+\w+)\s+last\b|\bstretch\s+(?:it|this|that|my|the)\b|\blast\s+(?:me\s+)?(?:till|until|til|through)\b|\bhow\s+(?:do|can|should|will|go|fit|to)?\s*(?:i|we)?\s*(?:go\s+)?(?:take\s+)?budget\b/i;

/** Every valid amount in the wallet currency, in order (clause filters NOT applied). */
function walletAmounts(text: string, wallet: string): Array<{ value: number; start: number; end: number; marked: boolean }> {
    return mergeRanges(text, scanCandidates(text, wallet))
        .filter(c => !c.rejected && (c.currency == null || c.currency === wallet))
        .map(c => ({ value: c.value, start: c.start, end: c.end, marked: c.marked }));
}

/** Every money amount in `text` read in the wallet currency, with where it sits, in order. */
export function amountSpansInText(text: string, currencyCode: string): { value: number; start: number; end: number }[] {
    return walletAmounts(String(text ?? ''), normalizeWallet(currencyCode)).map(({ value, start, end }) => ({ value, start, end }));
}

/** Every money amount in `text` read in the wallet currency, in order (no clause filters). */
export function amountsInText(text: string, currencyCode: string): number[] {
    return walletAmounts(String(text ?? ''), normalizeWallet(currencyCode)).map(a => a.value);
}

/** A stretch question that names its own amount and period. */
export function isStretchQuestion(text: string, currencyCode: string): boolean {
    const t = String(text ?? '');
    const hit = STRETCH_WITH_AMOUNT_RES.findIndex(re => re.test(t));
    if (hit < 0) return false;
    // "how much is that a day?" is a stretch only when they also gave the period.
    if (hit === STRETCH_WITH_AMOUNT_RES.length - 1 && !/\b(?:\d{1,3}|two|three|four|five|six|seven|eight|nine|ten)\s+(?:days?|weeks?)\b|\bweek\b/i.test(t)) return false;
    return walletAmounts(t, normalizeWallet(currencyCode)).length > 0;
}

function stretchDays(text: string, today: string): number | null {
    const n = text.match(/\b(\d{1,3}|two|three|four|five|six|seven|eight|nine|ten)\s+(days?|weeks?)\b/i);
    if (n) {
        const count = wordOrNumber(n[1]);
        if (count != null && count > 0) return /week/i.test(n[2]) ? count * 7 : count;
    }
    if (/\b(?:whole|entire|full|this|the|a|one)\s+week\b|\bthe\s+week\b|\bfor\s+a\s+week\b/i.test(text)) return 7;
    if (/\b(?:whole|entire|full)\s+month\b/i.test(text)) return 30;
    const win = extractWindow(text);
    if (win.window === 'date' && win.ref) {
        const date = resolveDateRef(win.ref, today);
        const days = daysBetween(today, date) + 1;
        return days >= 1 ? days : null;
    }
    return null;
}

export interface StretchAsk {
    /** The amount they named, in the wallet currency; null when they named none. */
    amount: number | null;
    /** The period they named, in days; null when none. */
    days: number | null;
}

/** The stretch the message asks about, or null. */
export function extractStretch(message: string, currencyCode: string, now: Date | string): StretchAsk | null {
    const wallet = normalizeWallet(currencyCode);
    const text = String(message ?? '').replace(/\s+/g, ' ').trim();
    if (!text) return null;
    const today = todayOf(now);
    if (isStretchQuestion(text, wallet)) {
        const amounts = walletAmounts(text, wallet);
        const best = amounts.find(a => a.marked) ?? amounts[0];
        return { amount: roundMoney(best.value, wallet), days: stretchDays(text, today) };
    }
    if (STRETCH_PLAN_RE.test(text)) return { amount: null, days: null };
    return null;
}

export interface StretchResult {
    currency: string;
    amount: number | null;
    days: number | null;
    /** amount / days when both were given. */
    per_day: number | null;
    /** safe_to_spend_today: the daily number the dashboard shows. */
    daily_figure: number | null;
    /** true_safe_to_spend: what is left to stretch after bills. */
    pool: number | null;
    next_money_date: string | null;
    days_to_next_money: number | null;
    days_source: 'runway' | 'cycle' | null;
}

export function checkStretch(ctx: PurchaseContext, ask: StretchAsk, now: Date | string): StretchResult {
    const currency = normalizeWallet(ctx.currency);
    const r = (n: number | null): number | null => (n == null || !Number.isFinite(n) ? null : roundMoney(n, currency));
    const today = ctx.today ?? todayOf(now);
    const days = ctx.days_to_next_money != null && ctx.days_to_next_money >= 1 ? Math.round(ctx.days_to_next_money) : null;
    const safe = ctx.safe_today != null ? Math.max(0, ctx.safe_today) : null;
    const pool = ctx.true_safe != null ? Math.max(0, ctx.true_safe) : null;
    // The number to live on is a whole day's allowance, not what is left of today.
    const daily = dailyAllowanceOf(ctx, safe, pool, days);
    const dated = days != null && hasNextMoneyDate(ctx);
    return {
        currency,
        amount: ask.amount,
        days: ask.days,
        per_day: ask.amount != null && ask.days != null && ask.days > 0 ? r(ask.amount / ask.days) : null,
        daily_figure: r(daily),
        pool: r(pool),
        next_money_date: dated ? addDays(today, days as number) : null,
        days_to_next_money: dated ? days : null,
        days_source: dated ? ctx.days_source : null,
    };
}

export function renderStretchBlock(res: StretchResult, currencyCode?: string): string {
    const cur = normalizeWallet(currencyCode ?? res.currency);
    const f = (n: number) => formatMoney(n, cur);
    const lines: string[] = ['=== STRETCH CHECK (computed by Stash; quote these numbers exactly, do not recompute) ==='];
    if (res.per_day != null && res.amount != null && res.days != null) {
        lines.push(`their amount: ${f(res.amount)} over ${res.days} day${res.days === 1 ? '' : 's'}`);
        lines.push(`per day: ${f(res.per_day)}`);
        lines.push('Lead with the per-day figure, then one practical way to hold to it.');
    } else if (res.amount != null) {
        lines.push(`their amount: ${f(res.amount)} (no period given: ask how many days it must last, in one short question)`);
    } else {
        if (res.daily_figure != null) lines.push(`their daily figure: ${f(res.daily_figure)} a day (their daily safe-to-spend; bills already set aside)`);
        if (res.pool != null) lines.push(`money to stretch after bills: ${f(res.pool)}`);
        if (res.next_money_date && res.days_to_next_money != null) {
            lines.push(res.days_source === 'runway'
                ? `their Make your money last plan runs to: ${prettyDate(addDays(res.next_money_date, -1))} (${res.days_to_next_money} days including today)`
                : `next money: ${prettyDate(res.next_money_date)} (${res.days_to_next_money} days)`);
        }
        lines.push('Give them the daily figure as the number to live on, and point them to "Make your money last" on the Dashboard: it turns what they have and the date it must last until into one daily number.');
    }
    lines.push('=== END STRETCH CHECK ===');
    return lines.join('\n');
}

// Saving plans.

export interface SavingPlanResult {
    kind: 'by_date' | 'eta';
    currency: string;
    /** by_date: the target amount; eta: what is left on the goal. */
    target: number;
    /** The goal's name from context, or the thing they named. */
    label: string | null;
    /** by_date: the date they gave (last day of that month when only a month). */
    target_date: string | null;
    /** by_date: whole months from next month through the target month; eta: months to reach it. */
    months: number;
    per: 'month' | 'week';
    /** by_date: what to put aside per `per`; eta: what they said they'd put aside per `per`. */
    amount: number;
    /** eta: roughly when they reach it (YYYY-MM). */
    reach_month: string | null;
    /** amount per month as a share of monthly_income, when income is known. */
    income_share_pct: number | null;
}

function addMonths(ymd: string, n: number): string {
    const d = parseYmd(ymd);
    return toYmd(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1)));
}

function monthName(ymd: string): string {
    const d = parseYmd(ymd);
    const mo = MONTHS[d.getUTCMonth()];
    return `${mo[0].toUpperCase()}${mo.slice(1)} ${d.getUTCFullYear()}`;
}

function perOf(text: string): 'month' | 'week' | null {
    const per = extractPer(text);
    return per === 'month' || per === 'week' ? per : null;
}

function matchGoal(ctx: PurchaseContext, text: string): { name: string; remaining: number } | null {
    const t = text.toLowerCase();
    const goals = ctx.goals.filter(g => g.name && g.remaining != null && g.remaining > 0) as Array<{ name: string; remaining: number }>;
    for (const g of goals) {
        const words = g.name.toLowerCase().split(/\s+/).filter(w => w.length >= 3);
        if (t.includes(g.name.toLowerCase()) || words.some(w => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(t))) return g;
    }
    if (goals.length === 1 && /\b(?:my|the)\s+goal\b/i.test(text)) return goals[0];
    return null;
}

/**
 * The saving plan a message asks about, worked out in code, or null.
 * "₦200k for a laptop by end of March, how much a month?" → per month;
 * "30k a month into my laptop goal, when will I reach it?" → months to go;
 * "what if I do 45k instead?" after that → the same goal at 45k.
 */
export function extractSavingPlan(
    message: string,
    currencyCode: string,
    now: Date | string,
    ctx: PurchaseContext,
    history: HistoryTurn[] = [],
): SavingPlanResult | null {
    const wallet = normalizeWallet(ctx.currency ?? currencyCode);
    const text = String(message ?? '').replace(/\s+/g, ' ').trim();
    if (!text) return null;
    const today = ctx.today ?? todayOf(now);
    const r = (n: number) => roundMoney(n, wallet);
    const incomeShare = (perMonth: number) => (ctx.monthly_income ? Math.round((perMonth / ctx.monthly_income) * 100) : null);
    const amounts = walletAmounts(text, wallet);

    // Target by a date: "₦200k … by end of March … how much a month?"
    const by = text.match(BY_DATE_RE);
    if (by && amounts.length > 0 && (PER_PERIOD_ASK_RE.test(text) || SAVING_WORDS_RE.test(text) || /\bhow\s+much\b/i.test(text))) {
        const target = Math.max(...amounts.map(a => a.value));
        const month = monthIndex(by[2]);
        if (month >= 0 && target > 0) {
            const t = parseYmd(today);
            const dayGiven = by[1] ? parseInt(by[1], 10) : by[3] ? parseInt(by[3], 10) : null;
            const dateIn = (y: number): string => {
                const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
                return toYmd(new Date(Date.UTC(y, month, Math.min(dayGiven ?? last, last))));
            };
            let year = by[4] ? parseInt(by[4], 10) : t.getUTCFullYear();
            // "by end of September" asked in September is THIS September; only a
            // date already gone rolls to next year. "by next September" always rolls.
            if (!by[4]) {
                if (/\bnext\s+[a-z]/i.test(by[0])) {
                    if (month <= t.getUTCMonth()) year += 1;
                } else if (month < t.getUTCMonth() || daysBetween(today, dateIn(year)) < 0) {
                    year += 1;
                }
            }
            const targetDate = dateIn(year);
            const months = Math.max(1, (year * 12 + month) - (t.getUTCFullYear() * 12 + t.getUTCMonth()));
            const askWeek = /\b(?:a|per|each|every)\s+week\b|\bweekly\b/i.test(text) && !/\b(?:a|per|each|every)\s+month\b|\bmonthly\b/i.test(text);
            const weeks = Math.max(1, Math.floor((daysBetween(today, targetDate) + 1) / 7));
            const perMonth = target / months;
            return {
                kind: 'by_date',
                currency: wallet,
                target: r(target),
                label: extractItem(text, findCue(text), amounts.map(a => [a.start, a.end]), []),
                target_date: targetDate,
                months: askWeek ? weeks : months,
                per: askWeek ? 'week' : 'month',
                amount: r(askWeek ? target / weeks : perMonth),
                reach_month: null,
                income_share_pct: incomeShare(perMonth),
            };
        }
    }

    // A monthly/weekly amount into a goal: "30k a month into my laptop goal".
    const etaFrom = (amount: number, per: 'month' | 'week', goal: { name: string; remaining: number }): SavingPlanResult | null => {
        if (!(amount > 0)) return null;
        const periods = Math.ceil(goal.remaining / amount - 1e-9);
        const monthsEq = per === 'month' ? periods : Math.ceil((periods * 7) / DAYS_PER_MONTH);
        return {
            kind: 'eta',
            currency: wallet,
            target: r(goal.remaining),
            label: goal.name,
            target_date: null,
            months: periods,
            per,
            amount: r(amount),
            reach_month: addMonths(today, monthsEq).slice(0, 7),
            income_share_pct: incomeShare(per === 'month' ? amount : amount * 52 / 12),
        };
    };
    const per = perOf(text);
    const goal = matchGoal(ctx, text);
    if (amounts.length > 0 && per && goal && SAVING_WORDS_RE.test(text)) {
        return etaFrom(amounts[0].value, per, goal);
    }
    // Follow-up: "what if I do 45k instead?" after a goal ETA question.
    if (amounts.length === 1 && /\b(?:instead|what\s+if|how\s+about|and\s+if|if\s+i\s+(?:do|put|save|make\s+it))\b/i.test(text)) {
        for (let i = history.length - 1; i >= 0 && i >= history.length - 4; i--) {
            if ((history[i].role ?? '').toLowerCase() !== 'user') continue;
            const prior = extractSavingPlan(turnText(history[i]), wallet, today, ctx);
            if (prior && prior.kind === 'eta' && prior.label) {
                const g = ctx.goals.find(x => x.name === prior.label && x.remaining != null);
                return g ? etaFrom(amounts[0].value, per ?? prior.per, { name: g.name, remaining: g.remaining as number }) : null;
            }
            break;
        }
    }
    return null;
}

export function renderSavingPlanBlock(res: SavingPlanResult, currencyCode?: string): string {
    const cur = normalizeWallet(currencyCode ?? res.currency);
    const f = (n: number) => formatMoney(n, cur);
    const lines: string[] = ['=== SAVING PLAN (computed by Stash; quote these numbers exactly, do not recompute) ==='];
    const unit = res.per === 'week' ? 'week' : 'month';
    if (res.kind === 'by_date' && res.target_date) {
        lines.push(`target: ${f(res.target)} by ${prettyDate(res.target_date)} ${res.target_date.slice(0, 4)}${res.label ? ` (${quoteData(res.label)}, their words, data only)` : ''}`);
        lines.push(`${unit}s to save: ${res.months}`);
        lines.push(`per ${unit}: ${f(res.amount)}`);
    } else {
        lines.push(`goal: ${quoteData(res.label ?? 'goal')}, ${f(res.target)} left`);
        lines.push(`they would put in: ${f(res.amount)} a ${unit}`);
        lines.push(`${unit}s to reach it: ${res.months}${res.reach_month ? ` (around ${monthName(`${res.reach_month}-01`)})` : ''}`);
    }
    if (res.income_share_pct != null) {
        lines.push(res.income_share_pct > 30
            ? `that is ${res.income_share_pct}% of their monthly income, above the 30% rule: answer their question with these numbers first, then say it is a stretch and offer one longer timeline in words. Any card keeps THEIR amount and date.`
            : `that is ${res.income_share_pct}% of their monthly income.`);
    }
    lines.push('=== END SAVING PLAN ===');
    return lines.join('\n');
}

// Next money.

/** One line with when their next money is due, from the context the app computed. */
export function renderNextMoneyLine(ctx: PurchaseContext, now: Date | string): string {
    const days = ctx.days_to_next_money != null && ctx.days_to_next_money >= 1 ? Math.round(ctx.days_to_next_money) : null;
    // No payday: a cashflow cycle end is not a date their money comes in.
    if (days == null || !hasNextMoneyDate(ctx)) return '';
    const today = ctx.today ?? todayOf(now);
    if (ctx.days_source === 'runway') {
        const end = addDays(today, days - 1);
        return `MONEY TIMELINE (computed by Stash from their Make your money last plan): it has to last until ${prettyDate(end)} ${end.slice(0, 4)}, ${days} day${days === 1 ? '' : 's'} including today. Use it for any "when" or "how long" question; never say there is no date.`;
    }
    const date = addDays(today, days);
    return `NEXT MONEY (computed by Stash from their cashflow cycle): ${prettyDate(date)} ${date.slice(0, 4)}, ${days} day${days === 1 ? '' : 's'} from today. Use it for any "when" or "how long until" question about their next money; never say there is no date.`;
}

// Spend plans (bigger days and comebacks).

/** A planned big day, as the client sends it in the context. */
export interface PlannedDayContext {
    date: string;
    label: string | null;
    amount: number;
}

/** The safe-to-spend plan fields of the atlas_chat context. Every one is optional. */
export interface PlansContext {
    /** Planned days from today on; null = the field was not sent. */
    planned_days: PlannedDayContext[] | null;
    /** The most they can plan in total for today; null = not sent. */
    plan_room_today: number | null;
    /** Their usual daily safe-to-spend, without any plan; null = not sent. */
    usual_daily: number | null;
    /** The comeback they started: day `day` of `of`, `kept` days held; null = none or invalid. */
    comeback: { day: number; of: number; kept: number; daily_amount: number | null } | null;
    /** false = no plan entry for this user (no payday cadence); null = not sent. */
    plans_supported: boolean | null;
}

/** Most planned days the prompt lists (the client sends at most a cycle's worth). */
const MAX_PLANNED_DAYS_RENDERED = 8;

function wholeCount(v: unknown, min: number): number | null {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
    return Number.isInteger(n) && n >= min ? n : null;
}

/**
 * The plan fields of the client's context (string or object), read
 * defensively: a field that is missing or malformed is null, never 0. Null when
 * none of the five fields carries anything, so an old client's prompt is
 * unchanged. Never throws.
 */
export function readPlansContext(contextJSON: string | object | null | undefined): PlansContext | null {
    let raw: Record<string, unknown> | null = null;
    try {
        raw = typeof contextJSON === 'string' ? asObject(JSON.parse(contextJSON)) : asObject(contextJSON);
    } catch {
        raw = null;
    }
    if (!raw) return null;

    let plannedDays: PlannedDayContext[] | null = null;
    if (Array.isArray(raw.planned_days)) {
        plannedDays = raw.planned_days.flatMap((entry): PlannedDayContext[] => {
            const r = asObject(entry);
            if (!r) return [];
            const date = typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date.trim()) ? r.date.trim() : null;
            const amount = parseMoneyValue(r.amount);
            if (!date || amount == null || amount <= 0) return [];
            return [{ date, label: str(r.label), amount }];
        }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    }

    const nonNegative = (v: unknown): number | null => {
        const n = parseMoneyValue(v);
        return n != null && n >= 0 ? n : null;
    };

    let comeback: PlansContext['comeback'] = null;
    const cb = asObject(raw.comeback);
    if (cb) {
        const day = wholeCount(cb.day, 1);
        const of = wholeCount(cb.of, 1);
        const kept = wholeCount(cb.kept, 0);
        if (day != null && of != null && kept != null && day <= of && kept <= day) {
            comeback = { day, of, kept, daily_amount: nonNegative(cb.daily_amount) };
        }
    }

    const ctx: PlansContext = {
        planned_days: plannedDays,
        plan_room_today: nonNegative(raw.plan_room_today),
        usual_daily: nonNegative(raw.usual_daily),
        comeback,
        plans_supported: typeof raw.plans_supported === 'boolean' ? raw.plans_supported : null,
    };
    const anything = ctx.planned_days !== null || ctx.plan_room_today !== null || ctx.usual_daily !== null
        || ctx.comeback !== null || ctx.plans_supported !== null;
    return anything ? ctx : null;
}

/**
 * The PLANS block: the plan fields the app sent, in the same money format as
 * every other line, so the model quotes them exactly. A field that was not
 * sent has no line. Empty string when there is nothing to say. `today` is the
 * user's local calendar day (YYYY-MM-DD) when known: a plan_day date must be
 * written against it. `canPropose` false (Solon, voice, a build without the
 * plan_day cap) drops the instruction to the model, keeping only the fact.
 */
export function renderPlansBlock(
    plans: PlansContext | null,
    currencyCode?: string | null,
    today?: string | null,
    opts: { canPropose?: boolean } = {},
): string {
    if (!plans) return '';
    const cur = normalizeWallet(currencyCode);
    const f = (n: number) => formatMoney(n, cur);
    const lines: string[] = ['PLANS (computed by Stash from the user\'s own plans; state these numbers exactly and do not recompute them. A line that is missing was not sent, it is not zero.)'];
    const day = typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today) ? today : null;
    if (day) lines.push(`- Today: ${day} (${prettyDate(day).split(' ')[0]}).`);
    if (plans.plans_supported === false) {
        lines.push(opts.canPropose === false
            ? '- Plans are not available for this user (no payday set).'
            : '- Plans are NOT available for this user (no payday set): propose no plan_day and say in one line that plans need a payday set.');
    } else if (plans.plans_supported === true) {
        lines.push('- Plans are available for this user.');
    }
    if (plans.usual_daily !== null) lines.push(`- Their usual daily safe-to-spend, with no plan in it: ${f(plans.usual_daily)}.`);
    if (plans.plan_room_today !== null) lines.push(`- The most they can plan for today, in total: ${f(plans.plan_room_today)}.`);
    if (plans.planned_days !== null) {
        if (!plans.planned_days.length) lines.push('- Days they have planned: none.');
        else {
            const shown = plans.planned_days.slice(0, MAX_PLANNED_DAYS_RENDERED);
            const rows = shown.map((d) => `${prettyDate(d.date)} (${d.date}) ${f(d.amount)}${d.label ? ` for ${JSON.stringify(d.label.slice(0, 40))}` : ''}`);
            const more = plans.planned_days.length - shown.length;
            lines.push(`- Days they have planned (the most they will spend that day): ${rows.join('; ')}${more > 0 ? `; and ${more} more` : ''}.`);
        }
    }
    if (plans.comeback) {
        const c = plans.comeback;
        lines.push(`- Comeback in progress: day ${c.day} of ${c.of}, ${c.kept} ${c.kept === 1 ? 'day' : 'days'} kept${c.daily_amount !== null ? `, ${f(c.daily_amount)} a day` : ''}.`);
    }
    return lines.length > 1 ? lines.join('\n') : '';
}

// Spend lists ("suya 2k, keke 500, data 1.5k").

const SPEND_FILLER = new Set(['i', 'just', 'spent', 'spend', 'paid', 'pay', 'bought', 'buy', 'on', 'for', 'the', 'a', 'an', 'my', 'some', 'and', 'also', 'then', 'plus', 'log', 'add', 'today', 'yesterday', 'naira', 'pounds', 'quid', 'k', 'n', 'of', 'at', 'to', 'abeg', 'pls', 'please', 'got', 'na', 'e', 'for', 'we', 'it', 'was']);

/**
 * The separate spends in one message, in order, or [] when there are fewer
 * than two. Each segment ("keke 500") must carry exactly one amount and a word.
 */
export function parseSpendList(message: string, currencyCode: string): Array<{ description: string; amount: number }> {
    const wallet = normalizeWallet(currencyCode);
    const text = String(message ?? '').trim();
    if (!text) return [];
    const segments = text.split(/\s*(?:,|;|\n|\+|&|\band\b|\bplus\b|\bthen\b)\s*/i).filter(Boolean);
    if (segments.length < 2) return [];
    const items: Array<{ description: string; amount: number }> = [];
    for (const seg of segments) {
        const amounts = walletAmounts(seg, wallet);
        if (amounts.length !== 1) continue;
        const a = amounts[0];
        const words = (seg.slice(0, a.start) + ' ' + seg.slice(a.end))
            .replace(/[^A-Za-zÀ-ɏ\s'-]/g, ' ')
            .split(/\s+/)
            .filter(w => w && !SPEND_FILLER.has(w.toLowerCase()));
        if (words.length === 0 || words.length > 4) continue;
        items.push({ description: words.join(' ').slice(0, 40), amount: roundMoney(a.value, wallet) });
    }
    return items.length >= 2 ? items : [];
}

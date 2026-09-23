/**
 * lib/affordabilityResult.ts
 *
 * The server's "can I afford it?" verdict, as data. gemini-proxy computes it
 * in code (supabase/functions/_shared/purchaseCheck.ts) and, for clients that
 * declare the `affordability_result.v1` capability, ships it inside the
 * atlas_chat envelope next to text_reply. lib/gemini_v2.ts passes the raw
 * object through untouched; this module is the only place it is trusted.
 *
 * Two jobs, both pure:
 *   • parseAffordabilityResult: validate the shape. Anything malformed, from
 *     a future version, or internally inconsistent becomes null, and a null
 *     result means "no card" (the verdict is always in text_reply too).
 *   • affordabilityCardCopy: decide what the card says. One verdict line, one
 *     number with the few words that make it mean something, at most one extra
 *     reason, and whether a "Log it" button would help. The component only
 *     translates and formats; every decision lives here, where it is tested.
 */

export type AffordabilityVerdict = 'yes' | 'yes_if' | 'not_yet' | 'no_price';
export type AffordabilityPer = 'once' | 'day' | 'week' | 'month';
export type AffordabilityWindow = 'today' | 'weekend' | 'until_next_money' | 'date' | 'unspecified';

export interface AffordabilityResultV1 {
    version: 1;
    verdict: AffordabilityVerdict;
    /** ISO 4217 code the amounts are in, upper-cased. */
    currency: string;
    item: string | null;
    price: number | null;
    per: AffordabilityPer;
    split_ways: number | null;
    your_share: number | null;
    window: AffordabilityWindow;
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

const VERDICTS: readonly AffordabilityVerdict[] = ['yes', 'yes_if', 'not_yet', 'no_price'];
const PERS: readonly AffordabilityPer[] = ['once', 'day', 'week', 'month'];
const WINDOWS: readonly AffordabilityWindow[] = ['today', 'weekend', 'until_next_money', 'date', 'unspecified'];

/** Far above any real balance in any supported currency; guards against garbage, not budgets. */
const MAX_ABS_MONEY = 1e11;
const MAX_ITEM_CHARS = 80;
const MAX_REASON_CODE_CHARS = 64;

const isRecord = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === 'object' && !Array.isArray(v);

/** undefined = invalid (kills the card); null = legitimately absent. */
function money(v: unknown, opts: { positive?: boolean; allowNegative?: boolean } = {}): number | null | undefined {
    if (v === null || v === undefined) return null;
    if (typeof v !== 'number' || !Number.isFinite(v)) return undefined;
    if (Math.abs(v) > MAX_ABS_MONEY) return undefined;
    if (opts.positive && v <= 0) return undefined;
    if (!opts.allowNegative && v < 0) return undefined;
    return v;
}

function isoDate(v: unknown): string | null | undefined {
    if (v === null || v === undefined) return null;
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
    const parsed = Date.parse(`${v}T00:00:00Z`);
    if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== v) return undefined;
    return v;
}

function oneOf<T extends string>(v: unknown, allowed: readonly T[]): T | undefined {
    return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : undefined;
}

/**
 * Validate an `affordability_result` payload. Returns null for anything that
 * is not a complete, internally consistent version-1 result.
 */
export function parseAffordabilityResult(raw: unknown): AffordabilityResultV1 | null {
    if (!isRecord(raw) || raw.version !== 1) return null;

    const verdict = oneOf(raw.verdict, VERDICTS);
    const per = oneOf(raw.per, PERS);
    const window = oneOf(raw.window, WINDOWS);
    if (!verdict || !per || !window) return null;

    const currency = typeof raw.currency === 'string' && /^[A-Za-z]{3}$/.test(raw.currency.trim())
        ? raw.currency.trim().toUpperCase()
        : null;
    if (!currency) return null;

    const windowDays = raw.window_days;
    if (typeof windowDays !== 'number' || !Number.isInteger(windowDays) || windowDays < 0 || windowDays > 400) return null;

    const splitWays = raw.split_ways;
    if (splitWays != null && (typeof splitWays !== 'number' || !Number.isInteger(splitWays) || splitWays < 2 || splitWays > 50)) return null;

    const price = money(raw.price, { positive: true });
    const yourShare = money(raw.your_share, { positive: true });
    const windowBudget = money(raw.window_budget, { allowNegative: true });
    const leftAfter = money(raw.left_after, { allowNegative: true });
    const perDayAfter = money(raw.per_day_after, { allowNegative: true });
    const ceiling = money(raw.ceiling, { allowNegative: true });
    const dailyImpact = money(raw.daily_impact);
    const yearlyCost = money(raw.yearly_cost);
    const nextMoneyDate = isoDate(raw.next_money_date);
    const waitUntil = isoDate(raw.wait_until);
    if ([price, yourShare, windowBudget, leftAfter, perDayAfter, ceiling, dailyImpact, yearlyCost, nextMoneyDate, waitUntil]
        .some((v) => v === undefined)) return null;

    // Consistency: a priced verdict needs its price; "no price" needs the
    // ceiling it exists to report and must not smuggle a price in.
    if (verdict === 'no_price') {
        if (price !== null || ceiling === null) return null;
    } else if (price === null) {
        return null;
    }

    // An item is display text taken from the user's own message. A bad one
    // costs the card its label, never the verdict.
    const itemRaw = typeof raw.item === 'string' ? raw.item.trim() : '';
    const item = itemRaw && itemRaw.length <= MAX_ITEM_CHARS ? itemRaw : null;

    const reasonRaw = typeof raw.reason_code === 'string' ? raw.reason_code.trim() : '';
    const reason_code = reasonRaw && reasonRaw.length <= MAX_REASON_CODE_CHARS ? reasonRaw : 'unknown';

    return {
        version: 1,
        verdict,
        currency,
        item,
        price: price as number | null,
        per,
        split_ways: (splitWays as number | null | undefined) ?? null,
        your_share: yourShare as number | null,
        window,
        window_days: windowDays,
        window_budget: windowBudget as number | null,
        left_after: leftAfter as number | null,
        per_day_after: perDayAfter as number | null,
        ceiling: ceiling as number | null,
        next_money_date: nextMoneyDate as string | null,
        wait_until: waitUntil as string | null,
        daily_impact: dailyImpact as number | null,
        yearly_cost: yearlyCost as number | null,
        reason_code,
    };
}

/**
 * What the card says. Every string is an English catalogue key (translated by
 * the component with translateUiString, then filled with fillTokens); every
 * number is raw, in `result.currency`, for the component to format.
 */
export interface AffordabilityCardCopy {
    /** Verdict line. May contain `{date}`. */
    headline: string;
    /** ISO date for `{date}` in the headline, when it has one. */
    headlineDate: string | null;
    /** The one number, or null when the verdict line says it all. */
    amount: number | null;
    /** Words under the number that say what it is. */
    caption: string | null;
    /** At most one extra reason line. Contains `{amount}`, filled with reasonAmount. */
    reason: string | null;
    reasonAmount: number | null;
    /**
     * Amount for the "Log {amount}" button, or null when logging would not
     * help: only a "yes" for a one-off, named purchase gets the button.
     */
    logAmount: number | null;
}

/**
 * Read as one line with the headline: "You can spend up to £40 this weekend".
 * An unspecified window is today's figure (purchaseCheck judges it as today).
 */
const NO_PRICE_CAPTION: Record<AffordabilityWindow, string> = {
    today: 'today',
    weekend: 'this weekend',
    until_next_money: 'until your next money',
    unspecified: 'today',
    date: 'before then',
};

export function affordabilityCardCopy(result: AffordabilityResultV1): AffordabilityCardCopy {
    const split = result.split_ways != null && result.your_share != null;
    const recurring = result.per !== 'once';
    // One extra line, only when it changes what the number means: a split
    // price is judged on the user's share, a repeat cost on its daily bite.
    const reason = split ? 'Your share is {amount}.'
        : recurring && result.yearly_cost != null ? 'That is {amount} a year.'
            : null;
    const reasonAmount = split ? result.your_share : reason ? result.yearly_cost : null;

    if (result.verdict === 'no_price') {
        return {
            headline: 'You can spend up to',
            headlineDate: null,
            amount: result.ceiling,
            caption: NO_PRICE_CAPTION[result.window],
            reason: null,
            reasonAmount: null,
            logAmount: null,
        };
    }

    const cost = split ? result.your_share : result.price;

    if (result.verdict === 'not_yet') {
        // A repeat cost is judged on its daily bite, so that is the number.
        if (recurring) {
            return {
                headline: 'Not yet.',
                headlineDate: null,
                amount: result.daily_impact,
                caption: result.daily_impact != null ? 'a day, more than you have each day' : null,
                reason,
                reasonAmount,
                logAmount: null,
            };
        }
        // A one-off: how far short the window is. The ceiling is what the
        // window can give, so the gap is the cost above it.
        const short = cost != null ? cost - Math.max(0, result.ceiling ?? 0) : null;
        const shown = short != null && short > 0 ? short : null;
        return {
            headline: 'Not yet.',
            headlineDate: null,
            amount: shown,
            caption: shown != null ? 'short right now' : null,
            reason,
            reasonAmount,
            logAmount: null,
        };
    }

    // yes / yes_if: what the user lives on afterwards. The daily figure is the
    // one the dashboard shows, so prefer it; otherwise what is left in total.
    const perDay = result.per_day_after != null && result.per_day_after >= 0 ? result.per_day_after : null;
    const left = result.left_after != null && result.left_after >= 0 ? result.left_after : null;
    // yes_if with a date: saving that many days of allowance covers it.
    const headline = result.verdict === 'yes' ? 'Yes, you can afford it.'
        : result.wait_until ? 'Yes, if you wait until {date}.'
            : 'Yes, if you spend less until then.';
    return {
        headline,
        headlineDate: result.verdict === 'yes_if' ? result.wait_until : null,
        amount: perDay ?? left,
        caption: perDay != null ? 'a day to spend after this' : left != null ? 'left after this' : null,
        reason,
        reasonAmount,
        logAmount: result.verdict === 'yes' && !recurring && result.item && cost != null ? cost : null,
    };
}

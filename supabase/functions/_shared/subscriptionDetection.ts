// supabase/functions/_shared/subscriptionDetection.ts
//
// Pure, dependency-free recurring-charge classification shared by
// analyze-bank-statement (Deno edge runtime) and the jest unit tests.
//
// The problem this solves: "I ordered Deliveroo four times last month and the
// scanner told me it's a subscription." A real subscription has a FIXED price
// on a REGULAR cycle; repeated discretionary spending (takeaways, rides,
// supermarket shops) has neither. The old check accepted any two charges whose
// amounts were within 20% and whose gap fell anywhere in 5–40 days — which is
// most people's takeaway habit.

export type Cadence = 'weekly' | 'biweekly' | 'monthly' | 'yearly';

export interface ChargeRow {
    /** Statement date of the charge; null when the row had no parseable date. */
    date: Date | null;
    /** Charge magnitude — sign is ignored, expenses may arrive negative. */
    amount: number;
}

/** Merchants that are nearly always genuine subscriptions even seen once. */
export const SUBSCRIPTION_KEYWORDS =
    /\b(netflix|spotify|disney|prime video|amazon prime|icloud|apple\.com\/bill|youtube|now tv|sky|adobe|canva|microsoft|google storage|google one|patreon|gym|o2|vodafone|ee|three|insurance|broadband|subscription|membership|chatgpt|openai|dropbox|audible|1password|lastpass|grammarly|amazon music)\b/i;

/**
 * Order-based merchants: food delivery, ride-hailing, fast food, coffee,
 * supermarkets, general retail. Frequent use of these is a habit, not a
 * subscription — unless the specific product is a membership (see
 * MEMBERSHIP_TOKENS below: "Deliveroo Plus", "Uber One", "Amazon Prime").
 */
export const DISCRETIONARY_MERCHANTS =
    /\b(deliveroo|uber\s*eats|just\s*eat|justeat|doordash|grubhub|bolt\s*food|mcdonald'?s?|kfc|burger\s*king|five\s*guys|greggs|nando'?s?|domino'?s?|pizza\s*hut|papa\s*john'?s?|wagamama|starbucks|costa|pret|caffe|cafe|coffee|restaurant|takeaway|kebab|chippy|uber|bolt|lyft|free\s*now|addison\s*lee|tesco|sainsbury'?s?|asda|aldi|lidl|morrisons|waitrose|co-?op|iceland|m&s|marks\s*&?\s*spencer|amazon|ebay|etsy|argos|primark|zara|asos|shein|temu|vinted)\b/i;

/**
 * Tokens that mark a discretionary merchant's charge as its MEMBERSHIP product
 * rather than an order. Only consulted for names that already matched
 * DISCRETIONARY_MERCHANTS, so short generic words ("one", "plus") are safe.
 */
export const MEMBERSHIP_TOKENS =
    /\b(plus|premium|one|pass|club(?:card)?|prime|member(?:ship)?|unlimited|delivery\s*(?:plan|pass|saver)|gold|pro|max|rewards?\s*plus)\b/i;

/**
 * Statement categories that are spending, never a subscription however regular:
 * rent and mortgage, groceries/coffee/takeaway, travel, retail, and money moved
 * to savings. Rent is the case that matters most: it repeats to the penny on the
 * same day every month, which is exactly what the generic tier accepts.
 */
export const NON_SUBSCRIPTION_CATEGORIES: ReadonlySet<string> = new Set(['Housing', 'Food', 'Transport', 'Shopping', 'Savings']);

/** Discretionary merchant with no membership token in the name. */
export function isDiscretionaryMerchant(name: string): boolean {
    return DISCRETIONARY_MERCHANTS.test(name) && !MEMBERSHIP_TOKENS.test(name);
}

/**
 * A discretionary brand's own membership product: "Deliveroo Plus", "Uber *One",
 * "Tesco Clubcard Plus". Needs BOTH regexes — the short tokens ("one", "plus")
 * are only safe after a discretionary match, so "One Stop" must not count.
 */
export function isMembershipProduct(name: string): boolean {
    return DISCRETIONARY_MERCHANTS.test(name) && MEMBERSHIP_TOKENS.test(name);
}

/** Day gaps between consecutive charges, oldest→newest. */
export function gapsInDays(dates: Date[]): number[] {
    const sorted = dates.map((d) => d.getTime()).sort((a, b) => a - b);
    return sorted.slice(1).map((time, i) => Math.round((time - sorted[i]) / 86_400_000));
}

function median(values: number[]): number {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
}

/** Map a single inter-charge gap onto a billing cycle, or null if it fits none. */
function cadenceForGap(gap: number): Cadence | null {
    if (gap >= 6 && gap <= 8) return 'weekly';
    if (gap >= 13 && gap <= 15) return 'biweekly';
    if (gap >= 26 && gap <= 35) return 'monthly';
    if (gap >= 350 && gap <= 380) return 'yearly';
    return null;
}

/**
 * Best-guess billing cycle from observed charge dates (median gap). Falls back
 * to monthly when there is not enough signal — matching the historical
 * behaviour the client already depends on.
 */
export function detectFrequency(dates: Date[]): Cadence {
    if (dates.length < 2) return 'monthly';
    const gaps = gapsInDays(dates);
    const med = median(gaps);
    if (med >= 5 && med <= 9) return 'weekly';
    if (med >= 12 && med <= 18) return 'biweekly';
    if (med >= 25 && med <= 40) return 'monthly';
    if (med >= 330) return 'yearly';
    return 'monthly';
}

/**
 * True when the charge dates look like an automated billing schedule.
 *
 * - 2 charges: the single gap must land cleanly in a cycle band (6–8 weekly,
 *   13–15 biweekly, 26–35 monthly, 350–380 yearly). The old rule accepted ANY
 *   gap from 5 to 40 days.
 * - 3+ charges: every gap must sit within a tight tolerance of the median gap
 *   (15%, clamped to 1–10 days). Takeaway habits produce gaps like 4/12/7 —
 *   irregular — while direct debits produce 30/31/30.
 */
export function hasStableCadence(dates: Date[]): boolean {
    if (dates.length < 2) return false;
    const gaps = gapsInDays(dates);
    if (gaps.length === 1) return cadenceForGap(gaps[0]) !== null;
    const med = median(gaps);
    if (cadenceForGap(med) === null) return false;
    const tolerance = Math.min(10, Math.max(1, med * 0.15));
    return gaps.every((gap) => Math.abs(gap - med) <= tolerance);
}

/**
 * True when the amounts look like a fixed price. `tolerancePct` of the average
 * (with an absolute floor) — subscriptions bill the same figure every cycle;
 * takeaway orders drift by pounds.
 */
export function amountsAreStable(
    amounts: number[],
    tolerancePct: number,
    toleranceAbs: number,
): boolean {
    if (amounts.length === 0) return false;
    const magnitudes = amounts.map((a) => Math.abs(a));
    const avg = magnitudes.reduce((sum, a) => sum + a, 0) / magnitudes.length;
    const spread = Math.max(...magnitudes) - Math.min(...magnitudes);
    return spread <= Math.max(toleranceAbs, avg * tolerancePct);
}

export interface RecurringClassification {
    isSubscription: boolean;
    frequency: Cadence;
}

/**
 * Classify one merchant's charges as subscription / not.
 *
 * `category` is the statement category the row was already filed under. Only the
 * deterministic CSV path passes it; the Gemini backstop (shouldKeepAiSubscription)
 * passes none, so its behaviour is unchanged.
 *
 * Four tiers, in order:
 * - Category gate (when a category is given): housing, groceries/coffee/takeaway,
 *   travel, retail and savings are never subscriptions, however regular — unless
 *   the name is a discretionary brand's own membership ("Deliveroo Plus"), and a
 *   name that names a known subscription product — Audible, Netflix,
 *   'membership' — is never gated. A discretionary brand the categoriser left in
 *   'Other' (Papa John's, Vinted) is out too.
 * - Known subscription merchants (Netflix, Spotify, phone, insurance…): kept
 *   even from a single charge, with a loose amount tolerance (phone bills
 *   drift with usage).
 * - Discretionary merchants (Deliveroo, Uber, Tesco…): only kept when the
 *   charges have the exact signature of a membership — near-identical amounts
 *   (1% / £0.50) on a clean billing cadence. Ordinary ordering never has both.
 * - Everything else: 2+ charges, stable amounts (10% / £1) and a clean cadence
 *   when dates are available; with undated rows the amounts must be identical.
 */
export function classifyRecurringMerchant(
    name: string,
    rows: ChargeRow[],
    category?: string | null,
): RecurringClassification {
    const dates = rows.map((row) => row.date).filter((d): d is Date => !!d);
    const amounts = rows.map((row) => Math.abs(row.amount));
    const frequency = detectFrequency(dates);

    // The category is only passed by the deterministic statement path. A
    // discretionary brand's own membership product skips the gate and is judged
    // on price and cadence below; so is a name that names a known subscription
    // product (Audible, Netflix, "membership") - it is never gated.
    if (category != null && !isMembershipProduct(name) && !SUBSCRIPTION_KEYWORDS.test(name)) {
        if (NON_SUBSCRIPTION_CATEGORIES.has(category)) return { isSubscription: false, frequency };
        // Discretionary brands the categoriser had no Food/Shopping rule for
        // (Papa John's, Vinted, kebab shops) land in Other. With no membership
        // word in the name, two matching prices are a habit, not a membership.
        // A discretionary brand filed as a bill (Tesco Mobile, Tesco Insurance
        // → Bills) still goes on to the membership-signature tier unchanged.
        if (category === 'Other' && isDiscretionaryMerchant(name)) return { isSubscription: false, frequency };
    }

    if (isDiscretionaryMerchant(name)) {
        const isSubscription = rows.length >= 2 &&
            amountsAreStable(amounts, 0.01, 0.5) &&
            dates.length >= 2 &&
            hasStableCadence(dates);
        return { isSubscription, frequency };
    }

    if (SUBSCRIPTION_KEYWORDS.test(name)) {
        // Known subscription brand — a single sighting still counts, and the
        // amount tolerance stays loose (usage-based phone/utility drift).
        const isSubscription = rows.length < 2 || amountsAreStable(amounts, 0.2, 2);
        return { isSubscription, frequency };
    }

    if (rows.length < 2 || !amountsAreStable(amounts, 0.1, 1)) {
        return { isSubscription: false, frequency };
    }
    const isSubscription = dates.length >= 2
        ? hasStableCadence(dates)
        : amountsAreStable(amounts, 0.01, 0.5);
    return { isSubscription, frequency };
}

/**
 * Server-side check on a subscription CLAIMED BY THE MODEL.
 *
 * `matchedRows` are the statement rows we matched to the claimed name (null
 * when the run had no parsed rows to match against, i.e. PDF-only).
 *
 * Deliberately narrow: only discretionary-named claims are second-guessed —
 * for those, either the real rows prove a membership signature, or the claim
 * is dropped (including the no-rows case: a bare "Deliveroo" from a PDF run is
 * far more likely repeated orders than an unlabelled membership). Everything
 * else passes through, so a legitimate "Netflix" is never lost to a fuzzy
 * row-match pulling in unrelated charges.
 */
export function shouldKeepAiSubscription(name: string, matchedRows: ChargeRow[] | null): boolean {
    if (!isDiscretionaryMerchant(name)) return true;
    if (!matchedRows || matchedRows.length === 0) return false;
    return classifyRecurringMerchant(name, matchedRows).isSubscription;
}

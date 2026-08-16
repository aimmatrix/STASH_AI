// supabase/functions/_shared/familyLimits.ts
//
// Pure helpers for the Family Monitoring spending-limit sweep
// (notify-family-limits). Kept free of Deno/Supabase imports so the maths can
// be reasoned about (and ported) on its own.
//
// Everything here is UTC. The cron runs on server time and a limit period must
// mean the same window for every family in every timezone, otherwise the same
// spend crosses a threshold twice as the day rolls around the globe.

// ─────────────────────────────────────────────────────────────────────────────
// Period windows
// ─────────────────────────────────────────────────────────────────────────────

export type LimitPeriod = 'weekly' | 'monthly';

export interface PeriodWindow {
    /** Inclusive start of the window (UTC midnight). */
    start: Date;
    /** Exclusive end of the window (UTC midnight of the next period). */
    end: Date;
    /** 'YYYY-MM-DD' of `start` — the dedup key stored on family_limit_alerts. */
    periodStartISO: string;
}

/**
 * The period window containing `now`, in UTC.
 *
 * Weekly is Monday-first, mirroring lib/budgetPeriod.ts getWeekWindow (which
 * defaults to weekStartsOn = 1) — the app is UK-first and a Sunday reset
 * confused every budget bar. The client computes that window in LOCAL time;
 * here it is deliberately UTC (see file header).
 *
 * Monthly is the calendar month in UTC.
 */
export function getPeriodWindow(period: LimitPeriod, now: Date): PeriodWindow {
    let start: Date;
    let end: Date;

    if (period === 'weekly') {
        start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
        // Monday = 1 … Sunday = 0 → how many days back the week start is.
        const offset = (start.getUTCDay() - 1 + 7) % 7;
        start.setUTCDate(start.getUTCDate() - offset);
        end = new Date(start);
        end.setUTCDate(start.getUTCDate() + 7);
    } else {
        start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
        end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
    }

    return { start, end, periodStartISO: start.toISOString().slice(0, 10) };
}

// ─────────────────────────────────────────────────────────────────────────────
// Category canonicalization
// ─────────────────────────────────────────────────────────────────────────────

// Mirror of lib/budgetCategories.ts canonicalizeTransactionCategory — keep in
// lockstep. (Same precedent as countActionable/actionableCountFor in
// notify-chore: edge functions cannot import from the RN client tree, so the
// rule set is duplicated here and any change must land in BOTH files.)

/** Mirror of constants/Categories.ts CATEGORY_NAMES — keep in lockstep. */
const CATEGORY_NAMES: string[] = [
    'Food',
    'Transport',
    'Housing',
    'Bills',
    'Shopping',
    'Entertainment',
    'Health',
    'Subscriptions',
    'Savings',
    'Other',
];

const CANONICAL_BY_LOWER: Record<string, string> = Object.fromEntries(
    CATEGORY_NAMES.map((name) => [name.toLowerCase(), name]),
);

/**
 * Conservative mapper for RAW TRANSACTIONS. Budget suggestions can safely use
 * broad terms such as "house deposit" or "holiday fund"; transaction rows
 * cannot — a real security deposit is Housing spend, not Savings. Keep this
 * rule set intentionally narrower so categorization never hides real outflows.
 */
export function canonicalizeTransactionCategory(raw: string): string {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) return 'Other';
    const exact = CANONICAL_BY_LOWER[trimmed.toLowerCase()];
    if (exact) return exact;

    const lower = trimmed.toLowerCase().replace(/[_-]+/g, ' ');
    const rules: [RegExp, string][] = [
        [/\bdebt payment\b|loan repayment/, 'Bills'],
        [/subscript|streaming/, 'Subscriptions'],
        [/health|medical|dental|gym|fitness|wellness|pharmacy|doctor|therapy/, 'Health'],
        [/\bbills?\b|utilit|insurance|electric|\bgas\b|water|internet|broadband|phone|mobile|energy|council tax|wifi/, 'Bills'],
        [/security deposit|rent|mortgage|housing|\bhome\b|property|\bboard\b|accommodation/, 'Housing'],
        [/food|grocer|dining|restaurant|takeaway|takeout|take-out|coffee|cafe|café|eating|meal|supermarket|snack/, 'Food'],
        [/transport|commut|fuel|petrol|gasoline|\bcar\b|uber|taxi|train|\bbus\b|parking|vehicle|toll/, 'Transport'],
        [/shop|cloth|grooming|personal care|beauty|apparel|wardrobe|luxury good|cosmetic/, 'Shopping'],
        [/entertain|hobb|leisure|social|going out|night|cinema|movie|music|sport|recreation|holiday|vacation|travel|experience|event|\bfun\b/, 'Entertainment'],
    ];
    for (const [pattern, canonical] of rules) {
        if (pattern.test(lower)) return canonical;
    }
    return 'Other';
}

// ─────────────────────────────────────────────────────────────────────────────
// Countable spend
// ─────────────────────────────────────────────────────────────────────────────

// Mirror of lib/transactionFilters.ts isCountableSpend — keep in lockstep.
// Internal-transfer rows ('Manual Stash' / 'Goal') are audit rows for money
// moved into a pot or goal, and 'Adjustment' rows are manual wallet
// reconciliations; counting either as spend would push a kid over a limit
// without them having spent anything.

export const INTERNAL_TRANSFER_CATEGORIES: ReadonlySet<string> = new Set([
    'Manual Stash',
    'Goal',
]);

export function isInternalTransfer(category: string | null | undefined): boolean {
    if (!category) return false;
    return INTERNAL_TRANSFER_CATEGORIES.has(category);
}

export interface SpendTransaction {
    amount: number | string | null | undefined;
    category?: string | null;
    bank_account_id?: string | null;
    currency_code?: string | null;
    merchant?: string | null;
    description?: string | null;
}

/**
 * A payment between linked accounts and a credit card settles previously
 * counted card purchases; it is not fresh spending or income.
 */
export function isLinkedCreditCardRepayment(tx: SpendTransaction): boolean {
    if (!tx.bank_account_id) return false;
    const text = `${tx.category ?? ''} ${tx.merchant ?? ''} ${tx.description ?? ''}`;
    return /\bcredit[\s-]*card\s+(payment|repayment)\b|\bcard\s+repayment\b|\bpayment\s+to\s+(my\s+)?credit[\s-]*card\b/i.test(text);
}

/**
 * Mirror of lib/transactionFilters.ts isForeignLinkedTxn — keep in lockstep.
 *
 * True when a row is a LINKED-account (open-banking) transaction denominated in
 * a currency other than the member's home currency. It cannot be summed into a
 * home-currency total without an FX rate we don't carry on the row (a €50
 * charge is NOT £50), and a limit is set in the member's own money — so such a
 * row must not push them over one.
 *
 * Only bank_account_id rows are ever excluded: manual entries are single-
 * currency by construction and their currency_code merely inherits a default.
 * Falsy homeCurrency → excludes nothing (legacy-safe).
 */
export function isForeignLinkedTxn(
    tx: { currency_code?: string | null; bank_account_id?: string | null },
    homeCurrency?: string | null,
): boolean {
    if (!homeCurrency) return false;
    if (!tx.bank_account_id) return false;
    if (!tx.currency_code) return false;
    return tx.currency_code.toUpperCase() !== homeCurrency.toUpperCase();
}

/** True when the row represents a real outflow (negative amount, not a transfer). */
export function isCountableSpend(tx: SpendTransaction, homeCurrency?: string | null): boolean {
    const amt = Number(tx.amount);
    if (!Number.isFinite(amt) || amt >= 0) return false;
    if (tx.category === 'Adjustment') return false;
    if (isForeignLinkedTxn(tx, homeCurrency)) return false;
    return !isInternalTransfer(tx.category ?? null) && !isLinkedCreditCardRepayment(tx);
}

// ─────────────────────────────────────────────────────────────────────────────
// Limit maths
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Total spend (as a positive number) that counts against a limit.
 *
 * `category === null` means an OVERALL limit — every countable outflow counts.
 * Otherwise only transactions whose canonicalized category matches count, so a
 * freeform "Dining out" row lands under a "Food" limit the way it does on the
 * client's category cards.
 *
 * Callers must pass transactions already filtered to the limit's own period
 * window; this function does no date filtering.
 *
 * `homeCurrency` is the MEMBER's profile currency — the money the limit is set
 * in. Passing it excludes foreign-currency linked-account rows (see
 * isForeignLinkedTxn); omitting it excludes nothing, which is legacy-safe.
 */
export function computeLimitSpend(
    limit: { category: string | null },
    transactions: SpendTransaction[],
    homeCurrency?: string | null,
): number {
    const target = limit.category ? canonicalizeTransactionCategory(limit.category) : null;
    let total = 0;
    for (const tx of transactions ?? []) {
        if (!isCountableSpend(tx, homeCurrency)) continue;
        if (target && canonicalizeTransactionCategory(tx.category ?? '') !== target) continue;
        total += -Number(tx.amount);
    }
    return total;
}

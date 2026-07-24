// lib/budgetCategories.ts
//
// Canonicalizes AI-generated budget category names onto the app's canonical
// category list (constants/Categories.ts).
//
// Why this exists: the gemini-proxy `budget` action (and, defensively, the
// bank-statement analyzer) can return freeform breakdown categories like
// "Rent/Mortgage", "Dining Out & Takeaways" or "Emergency Fund (Topping up)".
// Transactions, the dashboard's Weekly Budgets card and EditBudgetModal all
// operate on the canonical 10 names — a budget saved under a freeform name can
// never track spend and never shows in the editor. Every write into
// `category_budgets` must go through this module.

import { CATEGORY_NAMES } from '../constants/Categories';
import { roundMoney } from '../constants/Currencies';

const CANONICAL_BY_LOWER: Record<string, string> = Object.fromEntries(
    CATEGORY_NAMES.map(name => [name.toLowerCase(), name]),
);

/**
 * Keyword rules, evaluated in order — first match wins. Ordering is load-
 * bearing for overlapping names:
 *  - Savings first: "Emergency Fund", "Retirement Contributions" etc. must be
 *    identified as savings so spend-budget writers can exclude them. The bare
 *    `funds?` stem is deliberately greedy — every "* Fund" name observed in
 *    prod is a genuine savings/sinking fund; a hypothetical spend-side "X
 *    Fund" line folding into Savings is the accepted tradeoff.
 *  - Debt payments are fixed outgoings in the current 10-category model, so
 *    they fold into Bills rather than disappearing into an untracked freeform
 *    category or being treated as discretionary spend.
 *  - Health before Bills: "Health Insurance" → Health, not Bills.
 *  - Bills before Housing: "Home/Contents Insurance" → Bills, not Housing.
 *  - Shopping before Entertainment: "Clothing & Grooming (… Social)" →
 *    Shopping despite the "social" keyword.
 */
const KEYWORD_RULES: [RegExp, string][] = [
    [/\b(sav(e|ing)|invest|pension|retir|emergen|sinking|rainy|deposit|portfolio|nest egg)|\b(isa|lisa|funds?)\b/, 'Savings'],
    [/subscript|streaming/, 'Subscriptions'],
    [/health|medical|dental|gym|fitness|wellness|pharmacy|doctor|therapy/, 'Health'],
    [/\bdebt\b|loan repayment|credit card payment|minimum payment/, 'Bills'],
    [/\bbills?\b|utilit|insurance|electric|\bgas\b|water|internet|broadband|phone|mobile|energy|council tax|wifi/, 'Bills'],
    [/rent|mortgage|housing|\bhome\b|property|\bboard\b|accommodation/, 'Housing'],
    [/food|grocer|dining|restaurant|takeaway|takeout|take-out|coffee|cafe|café|eating|meal|supermarket|snack/, 'Food'],
    [/transport|commut|fuel|petrol|gasoline|\bcar\b|uber|taxi|train|\bbus\b|parking|vehicle|toll/, 'Transport'],
    [/shop|cloth|grooming|personal care|beauty|apparel|wardrobe|luxury good|cosmetic/, 'Shopping'],
    [/entertain|hobb|leisure|social|going out|night|cinema|movie|music|sport|recreation|holiday|vacation|travel|experience|event|\bfun\b/, 'Entertainment'],
];

/**
 * Map a (possibly freeform, AI-generated) budget category name onto one of the
 * canonical categories. Exact (case-insensitive) canonical names pass through
 * untouched; everything else goes through keyword matching; no match → Other.
 */
export function canonicalizeBudgetCategory(name: string): string {
    const trimmed = String(name ?? '').trim();
    if (!trimmed) return 'Other';

    const lower = trimmed.toLowerCase();
    const exact = CANONICAL_BY_LOWER[lower];
    if (exact) return exact;

    for (const [pattern, canonical] of KEYWORD_RULES) {
        if (pattern.test(lower)) return canonical;
    }
    return 'Other';
}

/**
 * Keyword rules for RAW TRANSACTIONS, evaluated in order — first match wins.
 * Hoisted to module scope exactly like `KEYWORD_RULES` above so this table is
 * built ONCE, not re-allocated on every `canonicalizeTransactionCategory`
 * call (previously rebuilt per call × 2 call sites × every transaction in a
 * dashboard fetch — dashboard-freeze fix 1a).
 */
const TRANSACTION_KEYWORD_RULES: [RegExp, string][] = [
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

/**
 * Conservative mapper for RAW TRANSACTIONS. Budget suggestions can safely use
 * broad terms such as "house deposit" or "holiday fund"; transaction rows
 * cannot — a real security deposit is Housing spend, not Savings. Keep this
 * rule set intentionally narrower so categorization never hides real outflows.
 */
export function canonicalizeTransactionCategory(name: string): string {
    const trimmed = String(name ?? '').trim();
    if (!trimmed) return 'Other';
    const exact = CANONICAL_BY_LOWER[trimmed.toLowerCase()];
    if (exact) return exact;

    const lower = trimmed.toLowerCase().replace(/[_-]+/g, ' ');
    for (const [pattern, canonical] of TRANSACTION_KEYWORD_RULES) {
        if (pattern.test(lower)) return canonical;
    }
    return 'Other';
}

export function isCanonicalBudgetCategory(name: string): boolean {
    return CATEGORY_NAMES.includes(name);
}

/**
 * The canonical category that holds money set aside, not spent. It is excluded
 * from the *spendable* budget everywhere — the dashboard "Monthly budget" card,
 * the Weekly Budgets card, the budget editor headline, and the safe-to-spend
 * maths — and surfaced separately so the two never silently disagree.
 */
export const SAVINGS_CATEGORY = 'Savings';

export function isSavingsCategory(name: string): boolean {
    return canonicalizeBudgetCategory(name) === SAVINGS_CATEGORY;
}

export interface BudgetSplit {
    /** Needs + wants — everything except Savings. The headline "budget". */
    spendable: number;
    /** Money set aside (the Savings category). Shown separately, never spent. */
    savings: number;
    /** spendable + savings. */
    total: number;
}

/**
 * Split a category → monthly-limit map into spendable vs savings. This is the
 * single source of truth for "what counts as your spend budget": every surface
 * shows `spendable` as the headline and surfaces `savings` on its own, so the
 * dashboard, weekly card and editor can never drift apart again (the bug where
 * the editor totalled £2,000 incl. savings while the dashboard showed £1,700).
 * Keys are canonicalized defensively so a raw or legacy map works too; non-
 * positive amounts are ignored.
 */
export function splitBudgetBySpendable(limits: Record<string, number>): BudgetSplit {
    let spendable = 0;
    let savings = 0;
    for (const [category, amount] of Object.entries(limits ?? {})) {
        const value = Number(amount) || 0;
        if (value <= 0) continue;
        if (canonicalizeBudgetCategory(category) === SAVINGS_CATEGORY) savings += value;
        else spendable += value;
    }
    return { spendable, savings, total: spendable + savings };
}

export interface BudgetBreakdownLine {
    category: string;
    amount: number;
}

/**
 * Fold freeform budget breakdown lines into per-canonical-category sums.
 * Lines that canonicalize to the same category are summed; non-positive
 * amounts are dropped.
 *
 * `excludeSavings` drops everything that canonicalizes to Savings — used by
 * the spend-budget writers (onboarding, statement import): Savings is a goal,
 * not a spending ceiling, so it never becomes a category_budgets card and
 * monthly_budget (needs + wants) already excludes it.
 */
export function foldBudgetLinesToCanonical(
    lines: BudgetBreakdownLine[],
    opts: { excludeSavings?: boolean; currencyCode?: string } = {},
): Record<string, number> {
    const folded: Record<string, number> = {};
    for (const line of lines ?? []) {
        const raw = Number(line?.amount) || 0;
        const amount = opts.currencyCode ? roundMoney(raw, opts.currencyCode) : Math.round(raw);
        if (amount <= 0) continue;
        const canonical = canonicalizeBudgetCategory(line.category);
        if (opts.excludeSavings && canonical === 'Savings') continue;
        folded[canonical] = (folded[canonical] || 0) + amount;
    }
    return folded;
}

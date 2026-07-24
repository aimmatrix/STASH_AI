/**
 * __tests__/budgetCategories.test.ts
 *
 * Regression coverage for lib/budgetCategories.ts — the canonicalizer that
 * folds AI-generated budget category names onto the canonical category list.
 *
 * Background bug: the gemini-proxy `budget` action returned freeform breakdown
 * categories ("Rent/Mortgage", "Dining Out & Takeaways", "Emergency Fund…")
 * and onboarding saved them RAW into category_budgets. Transactions and the
 * Weekly Budgets card match on canonical names only, and EditBudgetModal only
 * renders canonical categories — so AI budgets looked like they never saved.
 *
 * The freeform fixture names below are REAL values observed in the production
 * category_budgets table on 2026-06-12. If the mapper regresses on any of
 * them, live accounts break again.
 */

import {
    canonicalizeBudgetCategory,
    canonicalizeTransactionCategory,
    foldBudgetLinesToCanonical,
    isCanonicalBudgetCategory,
    isSavingsCategory,
    splitBudgetBySpendable,
    SAVINGS_CATEGORY,
} from '../lib/budgetCategories';
import { CATEGORY_NAMES } from '../constants/Categories';

describe('canonicalizeBudgetCategory', () => {
    it('passes canonical names through untouched (any casing)', () => {
        for (const name of CATEGORY_NAMES) {
            expect(canonicalizeBudgetCategory(name)).toBe(name);
            expect(canonicalizeBudgetCategory(name.toUpperCase())).toBe(name);
            expect(canonicalizeBudgetCategory(`  ${name.toLowerCase()}  `)).toBe(name);
        }
    });

    it('always returns a canonical category', () => {
        const weird = ['', '   ', 'xyzzy', '12345', 'Zorp & Blorp', null as any, undefined as any];
        for (const name of weird) {
            expect(isCanonicalBudgetCategory(canonicalizeBudgetCategory(name))).toBe(true);
        }
    });

    // Real production names → expected canonical category.
    const PROD_CASES: Array<[string, string]> = [
        // Housing
        ['Rent/Mortgage', 'Housing'],
        ['Contribution to Family/Board', 'Housing'],
        ['Family Contribution/Board', 'Housing'],
        // Food
        ['Groceries', 'Food'],
        ['Groceries (Personal Portion)', 'Food'],
        ['Dining Out', 'Food'],
        ['Dining Out & Coffee', 'Food'],
        ['Dining Out & Takeaways', 'Food'],
        ['Dining Out/Takeaways', 'Food'],
        // Transport
        ['Transportation', 'Transport'],
        ['Essential Transport', 'Transport'],
        // Bills
        ['Home/Contents Insurance', 'Bills'],
        ['Insurance (Life, Umbrella, etc.)', 'Bills'],
        // Health
        ['Health Insurance', 'Health'],
        ['Advanced Health & Wellness', 'Health'],
        ['Medical (Minor)', 'Health'],
        // Shopping
        ['Clothing/Personal Care', 'Shopping'],
        ['Clothing & Grooming (Professional & Essential Social)', 'Shopping'],
        ['Essential Clothing/Replacements', 'Shopping'],
        ['Essential Personal Care', 'Shopping'],
        ['Luxury Goods & Shopping', 'Shopping'],
        // Entertainment
        ['Entertainment & Events', 'Entertainment'],
        ['Entertainment & Social', 'Entertainment'],
        ['Entertainment & Socializing', 'Entertainment'],
        ['Entertainment/Socialising', 'Entertainment'],
        ['Entertainment/Hobbies', 'Entertainment'],
        ['Hobbies & Leisure', 'Entertainment'],
        ['Hobbies & Recreation', 'Entertainment'],
        ['Hobbies/Leisure', 'Entertainment'],
        ['Hobbies/Personal Development', 'Entertainment'],
        ['High-End Hobbies & Leisure', 'Entertainment'],
        ['Luxury Travel & Experiences', 'Entertainment'],
        // Savings-like (must be identified so spend-budget writers can exclude)
        ['Emergency Fund', 'Savings'],
        ['Emergency Fund (Topping up / maintaining)', 'Savings'],
        ['Retirement Contributions', 'Savings'],
        ['Contingency Fund (Essential High-Cost Items)', 'Savings'],
        ['Future Investments', 'Savings'],
        ['Investments', 'Savings'],
        ['Investments (Non-Retirement)', 'Savings'],
        ['Investment Portfolio Growth', 'Savings'],
        ['General Savings/Future Goals', 'Savings'],
        ['Long-Term Investment (e.g., LISA/Pension)', 'Savings'],
        ['Long-Term Savings (e.g., Deposit)', 'Savings'],
        ['Long-Term Savings (e.g., House Deposit)', 'Savings'],
        ['Home Furnishing/Appliance Replacements Fund', 'Savings'],
        // No signal → Other
        ['Discretionary Spending', 'Other'],
        ['Miscellaneous Essential Expenses', 'Other'],
        ['Miscellaneous Needs Buffer', 'Other'],
        ['Gifts & Charitable Donations', 'Other'],
        ['Gifts & Philanthropy (Discretionary)', 'Other'],
        ['Essential Professional & Personal Development', 'Other'],
    ];

    it.each(PROD_CASES)('maps prod name %j → %s', (input, expected) => {
        expect(canonicalizeBudgetCategory(input)).toBe(expected);
    });

    it('orders overlapping keywords correctly', () => {
        // "insurance" alone is Bills, but health wins for health insurance…
        expect(canonicalizeBudgetCategory('Car Insurance')).toBe('Bills');
        // …and savings stems win over everything.
        expect(canonicalizeBudgetCategory('Holiday Fund')).toBe('Savings');
        // "social" must not pull clothing into Entertainment.
        expect(canonicalizeBudgetCategory('Clothing for social events')).toBe('Shopping');
        // Utilities is the classic AI needs-line.
        expect(canonicalizeBudgetCategory('Utilities')).toBe('Bills');
        // Debt service is a fixed outgoing in the current category model.
        expect(canonicalizeBudgetCategory('Debt Payment')).toBe('Bills');
        expect(canonicalizeBudgetCategory('Credit card minimum payment')).toBe('Bills');
    });
});

describe('canonicalizeTransactionCategory', () => {
    it('uses conservative transaction rules instead of AI-budget fund rules', () => {
        expect(canonicalizeTransactionCategory('Food & Drink')).toBe('Food');
        expect(canonicalizeTransactionCategory('Debt Payment')).toBe('Bills');
        expect(canonicalizeTransactionCategory('Security Deposit')).toBe('Housing');
        expect(canonicalizeTransactionCategory('Holiday Fund')).toBe('Entertainment');
    });

    // Regression guard for dashboard-freeze fix 1a: the keyword table was
    // hoisted to module scope (built once) instead of being rebuilt inside
    // the function on every call. Repeated calls — including interleaved
    // calls with different inputs, which would surface any accidental
    // shared-array mutation (sort/push/splice) on the hoisted table — must
    // keep returning identical, correct results.
    it('returns identical results across many repeated/interleaved calls (shared table is never mutated)', () => {
        const cases: Array<[string, string]> = [
            ['Debt Payment', 'Bills'],
            ['Groceries', 'Food'],
            ['Holiday Fund', 'Entertainment'],
            ['Security Deposit', 'Housing'],
            ['Utilities', 'Bills'],
            ['xyzzy-unmatched', 'Other'],
        ];
        for (let i = 0; i < 25; i += 1) {
            for (const [input, expected] of cases) {
                expect(canonicalizeTransactionCategory(input)).toBe(expected);
            }
        }
    });
});

describe('foldBudgetLinesToCanonical', () => {
    it('sums lines that fold into the same canonical category', () => {
        const folded = foldBudgetLinesToCanonical([
            { category: 'Groceries', amount: 200 },
            { category: 'Dining Out', amount: 100 },
            { category: 'Food', amount: 50 },
            { category: 'Rent/Mortgage', amount: 900 },
        ]);
        expect(folded).toEqual({ Food: 350, Housing: 900 });
    });

    it('drops zero/negative/NaN amounts and rounds the rest', () => {
        const folded = foldBudgetLinesToCanonical([
            { category: 'Food', amount: 0 },
            { category: 'Transport', amount: -10 },
            { category: 'Bills', amount: Number.NaN },
            { category: 'Shopping', amount: 99.6 },
        ]);
        expect(folded).toEqual({ Shopping: 100 });
    });

    it('preserves the configured currency minor unit when supplied', () => {
        expect(foldBudgetLinesToCanonical(
            [{ category: 'Food', amount: 1.2346 }],
            { currencyCode: 'OMR' },
        )).toEqual({ Food: 1.235 });
    });

    it('excludeSavings drops everything savings-like (the onboarding writer path)', () => {
        const folded = foldBudgetLinesToCanonical(
            [
                { category: 'Emergency Fund', amount: 150 },
                { category: 'Savings', amount: 300 },
                { category: 'Retirement Contributions', amount: 50 },
                { category: 'Groceries', amount: 200 },
            ],
            { excludeSavings: true },
        );
        expect(folded).toEqual({ Food: 200 });
    });

    it('keeps savings when not excluded (EditBudgetModal fold-on-load path)', () => {
        const folded = foldBudgetLinesToCanonical([
            { category: 'Emergency Fund', amount: 150 },
            { category: 'Savings', amount: 300 },
        ]);
        expect(folded).toEqual({ Savings: 450 });
    });

    it('tolerates an empty/missing list', () => {
        expect(foldBudgetLinesToCanonical([])).toEqual({});
        expect(foldBudgetLinesToCanonical(undefined as any)).toEqual({});
    });
});

// ─── splitBudgetBySpendable ───────────────────────────────────────────────────
// Regression guard for the dashboard-vs-editor mismatch: the editor totalled
// £2,000 (incl. Savings) while the dashboard showed £1,700 (monthly_budget,
// excl. Savings). Both now derive their headline from this one splitter.

describe('isSavingsCategory', () => {
    it('matches the canonical Savings category and savings-like freeform names', () => {
        expect(isSavingsCategory('Savings')).toBe(true);
        expect(isSavingsCategory('Emergency Fund')).toBe(true);
        expect(isSavingsCategory('Pension contributions')).toBe(true);
        expect(SAVINGS_CATEGORY).toBe('Savings');
    });

    it('does not match spend categories', () => {
        expect(isSavingsCategory('Food')).toBe(false);
        expect(isSavingsCategory('Bills')).toBe(false);
        expect(isSavingsCategory('Entertainment')).toBe(false);
    });
});

describe('splitBudgetBySpendable', () => {
    it('reproduces the reported case: £2,000 total splits into £1,700 spendable + £300 savings', () => {
        const split = splitBudgetBySpendable({
            Housing: 800, Food: 400, Bills: 300, Entertainment: 200, Savings: 300,
        });
        expect(split.spendable).toBe(1700);
        expect(split.savings).toBe(300);
        expect(split.total).toBe(2000);
    });

    it('spendable + savings always equals total', () => {
        const split = splitBudgetBySpendable({ Food: 250, Transport: 120, Savings: 500 });
        expect(split.spendable + split.savings).toBe(split.total);
    });

    it('folds savings-like freeform names into the savings bucket', () => {
        const split = splitBudgetBySpendable({ Food: 200, 'Emergency Fund': 150, 'Pension': 100 });
        expect(split.spendable).toBe(200);
        expect(split.savings).toBe(250);
    });

    it('treats a budget with no savings as fully spendable', () => {
        const split = splitBudgetBySpendable({ Food: 300, Bills: 200 });
        expect(split).toEqual({ spendable: 500, savings: 0, total: 500 });
    });

    it('ignores zero / negative / missing amounts and an empty map', () => {
        expect(splitBudgetBySpendable({ Food: 0, Savings: -10, Bills: 100 }))
            .toEqual({ spendable: 100, savings: 0, total: 100 });
        expect(splitBudgetBySpendable({})).toEqual({ spendable: 0, savings: 0, total: 0 });
        expect(splitBudgetBySpendable(undefined as any)).toEqual({ spendable: 0, savings: 0, total: 0 });
    });
});

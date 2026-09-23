// Maps a transaction's (category, merchant, type) to a meaningful emoji.
// Source of truth for the canonical 10 categories is constants/Categories.ts.
// This file extends that with the system categories the app writes
// (Manual Stash, Goal, TRANSFER, Income, Split bill, Debt Payment, Adjustment,
// Initial Setup) and falls back to a merchant-keyword heuristic when the
// category itself is generic.

import { CATEGORY_EMOJIS } from '../constants/Categories';
import { MERCHANT_CATEGORY_RULES } from '../supabase/functions/_shared/merchantCategoryRules';

// System categories the app writes that aren't in CATEGORIES.
const SYSTEM_EMOJIS: Record<string, string> = {
    'Manual Stash': '🏦',
    'Goal': '🎯',
    'TRANSFER': '🔄',
    'Transfer': '🔄',
    'Income': '💵',
    'Split bill': '🧾',
    'Split Bill': '🧾',
    'Debt Payment': '💳',
    'Adjustment': '⚖️',
    'Initial Setup': '🌱',
};

// Merchant keyword → category, first match wins. The canonical rules are
// shared with the bank import; the app alone also reads an Income rule for
// the feed's emoji (voice logging filters it out, it is never an expense).
const MERCHANT_RULES: readonly { pattern: RegExp; category: string }[] = [
    ...MERCHANT_CATEGORY_RULES,
    { pattern: /payroll|salary|wages|payment from|hmrc.*refund|stripe payouts/i, category: 'Income' },
];

const TYPE_EMOJIS: Record<string, string> = {
    goal: '🎯',
    pot: '🏦',
    transaction: '📦',
};

// Resolve a category string to an emoji, checking system extras first then the
// canonical CATEGORY_EMOJIS. Returns null if nothing matches.
export function emojiForCategory(category: string | null | undefined): string | null {
    if (!category) return null;
    if (SYSTEM_EMOJIS[category]) return SYSTEM_EMOJIS[category];
    if (CATEGORY_EMOJIS[category]) return CATEGORY_EMOJIS[category];
    return null;
}

// Infer a canonical category from a merchant string using keyword rules.
// Returns null when no rule matches. Cheap, deterministic, no API calls.
export function inferCategoryFromMerchant(merchant: string | null | undefined): string | null {
    if (!merchant) return null;
    const m = merchant.toLowerCase();
    for (const rule of MERCHANT_RULES) {
        if (rule.pattern.test(m)) return rule.category;
    }
    return null;
}

export interface TransactionEmojiInput {
    category?: string | null;
    merchant?: string | null;
    description?: string | null;
    type?: string | null;
    amount?: number | null;
}

// Single entry point for the activity feed renderer. Picks the best emoji
// available for a given transaction, with this precedence:
//   1. Concrete category match (system or canonical)
//   2. Merchant-keyword inference → canonical category emoji
//   3. Type-based default (goal/pot/transaction)
//   4. Plain tag fallback
export function emojiForTransaction(input: TransactionEmojiInput): string {
    const direct = emojiForCategory(input.category);
    if (direct) return direct;

    const inferred = inferCategoryFromMerchant(input.merchant || input.description || null);
    if (inferred) {
        const emoji = emojiForCategory(inferred);
        if (emoji) return emoji;
    }

    if (input.type && TYPE_EMOJIS[input.type]) return TYPE_EMOJIS[input.type];

    return '🏷️';
}

// Returns true when neither category nor merchant keyword resolves to a
// meaningful emoji. Caller can use this signal to invoke an AI categorizer.
export function isUncategorized(input: TransactionEmojiInput): boolean {
    if (emojiForCategory(input.category)) return false;
    if (inferCategoryFromMerchant(input.merchant || input.description || null)) return false;
    return true;
}

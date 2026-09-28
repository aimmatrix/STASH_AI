import { CATEGORIES } from '../constants/Categories';
import { getCachedCategory } from './merchantCategoryCache';
import type { RecentMerchant } from './recentMerchants';
import { inferCategoryFromMerchant } from './transactionEmoji';

/**
 * Category suggestion for a typed merchant name in the Quick Expense sheet and
 * the dashboard's "Add expense" (which opens Quick Expense too).
 *
 * Signal order, strongest first:
 *   1. recent   — the user logged exactly this name before: reuse its category.
 *   2. learned  — merchantCategoryCache: their own past choice for this name
 *                 (written on every save from either sheet) or an AI enrichment.
 *   3. recent   — a recent name that starts with what they've typed so far.
 *   4. rule     — keyword rules (costa → Food, uber → Transport, ...).
 */
export type CategorySuggestion = { category: string; source: 'recent' | 'learned' | 'rule' };

const KNOWN = new Set<string>(CATEGORIES.map((c) => c.name));
// Don't guess off one or two characters — too many false positives.
const MIN_CHARS = 3;

export function isKnownCategory(category: string | null | undefined): category is string {
    return !!category && KNOWN.has(category);
}

const norm = (s: string) => s.trim().toLowerCase();

function fromRecentsExact(q: string, recents: RecentMerchant[]): CategorySuggestion | null {
    const hit = recents.find((r) => norm(r.merchant) === q);
    return hit && isKnownCategory(hit.category) ? { category: hit.category, source: 'recent' } : null;
}

function fromRecentsPrefix(q: string, recents: RecentMerchant[]): CategorySuggestion | null {
    if (q.length < MIN_CHARS) return null;
    const hit = recents.find((r) => norm(r.merchant).startsWith(q));
    return hit && isKnownCategory(hit.category) ? { category: hit.category, source: 'recent' } : null;
}

function fromRules(q: string): CategorySuggestion | null {
    if (q.length < MIN_CHARS) return null;
    const category = inferCategoryFromMerchant(q);
    return isKnownCategory(category) ? { category, source: 'rule' } : null;
}

/** Synchronous part (no storage): recents + keyword rules. */
export function suggestCategorySync(merchant: string, recents: RecentMerchant[]): CategorySuggestion | null {
    const q = norm(merchant);
    if (!q) return null;
    return fromRecentsExact(q, recents) ?? fromRecentsPrefix(q, recents) ?? fromRules(q);
}

export async function suggestCategory(
    merchant: string,
    recents: RecentMerchant[],
    lookupLearned: (merchant: string) => Promise<string | null> = getCachedCategory,
): Promise<CategorySuggestion | null> {
    const q = norm(merchant);
    if (!q) return null;
    const exact = fromRecentsExact(q, recents);
    if (exact) return exact;
    if (q.length >= MIN_CHARS) {
        const learned = await lookupLearned(q).catch(() => null);
        if (isKnownCategory(learned)) return { category: learned, source: 'learned' };
    }
    return fromRecentsPrefix(q, recents) ?? fromRules(q);
}

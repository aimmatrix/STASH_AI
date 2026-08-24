// Helpers for useActivityFeed kept in their own file so Metro Fast Refresh
// doesn't drop them when the hook itself is edited. computeCategoryPie is the
// pie-chart aggregator; enrichWithAI fans out rule-unmatched items to the
// merchant cache and (on cache miss) Gemini.

import type { ActivityItem, CategorySpending } from '../hooks/useActivityFeed';
import { emojiForCategory, isUncategorized } from './transactionEmoji';
import { categorizeMerchantsWithAI } from './gemini_v2';
import { cacheCategoryBatch, getCachedCategory } from './merchantCategoryCache';
import { isCountableSpend } from './transactionFilters';

const CHART_COLORS = [
    '#10B981', // Emerald 500
    '#059669', // Emerald 600
    '#047857', // Emerald 700
    '#64748B', // Slate 500
    '#475569', // Slate 600
    '#334155', // Slate 700
    '#0D9488', // Teal 600
    '#0F766E', // Teal 700
];

export function computeCategoryPie(items: ActivityItem[]): CategorySpending[] {
    const categoryTotals: Record<string, number> = {};
    items
        // Spending pie — exclude internal transfers, manual balance Adjustment
        // rows, and user-excluded rows. Pass the flag through explicitly: a
        // narrowed literal that drops it silently re-counts excluded rows.
        .filter(item => isCountableSpend({
            amount: item.amount,
            category: item.category,
            exclude_from_budget: item.exclude_from_budget,
        }))
        .forEach(item => {
            const category = item.category || 'Other';
            categoryTotals[category] = (categoryTotals[category] || 0) + Math.abs(item.amount);
        });

    return Object.entries(categoryTotals)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name, amount], index) => ({
            name,
            amount,
            color: CHART_COLORS[index % CHART_COLORS.length],
            legendFontColor: '#FFFFFF',
            legendFontSize: 12,
        }));
}

// Upgrades any items still rule-unmatched (category resolves to 'Other' and no
// merchant keyword matched) by consulting the per-merchant cache, then asking
// Gemini for the rest in a single batched call. Cached results live in
// AsyncStorage for 30 days so the cost stays bounded across sessions.
export async function enrichWithAI(
    items: ActivityItem[],
): Promise<{ items: ActivityItem[]; changed: boolean }> {
    const unmatched = items.filter(it =>
        isUncategorized({ category: it.category, merchant: it.description, description: it.description, type: it.type }),
    );
    if (unmatched.length === 0) return { items, changed: false };

    const updates = new Map<string, string>(); // description → category

    // 1. Try local cache first to avoid network calls.
    const cacheMisses: string[] = [];
    for (const it of unmatched) {
        const cached = await getCachedCategory(it.description);
        if (cached) {
            updates.set(it.description, cached);
        } else {
            cacheMisses.push(it.description);
        }
    }

    // 2. Batch any misses into a single Gemini call.
    if (cacheMisses.length > 0) {
        const uniqueMisses = Array.from(new Set(cacheMisses));
        const aiResult = await categorizeMerchantsWithAI(uniqueMisses);
        for (const [merchant, category] of Object.entries(aiResult)) {
            updates.set(merchant, category);
        }
        if (Object.keys(aiResult).length > 0) {
            void cacheCategoryBatch(aiResult);
        }
    }

    if (updates.size === 0) return { items, changed: false };

    let changed = false;
    const next = items.map(it => {
        const newCategory = updates.get(it.description);
        if (!newCategory || newCategory === it.category) return it;
        const newEmoji = emojiForCategory(newCategory) ?? it.emoji;
        changed = true;
        return { ...it, category: newCategory, emoji: newEmoji };
    });

    return { items: next, changed };
}

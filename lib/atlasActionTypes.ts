// lib/atlasActionTypes.ts
//
// PURE layer of the Atlas agentic-actions feature: the action types and the
// defensive normalizer for the raw `actions` field of an atlas_chat reply.
//
// Deliberately free of supabase/expo imports so parse-side consumers
// (lib/gemini_v2.ts, jest suites) can load it without dragging in
// expo-secure-store's native module chain. Execution (which DOES touch
// supabase, wallet, entitlements) lives in lib/atlasActions.ts.

import { canonicalizeBudgetCategory, isCanonicalBudgetCategory } from './budgetCategories';

export type AtlasAction =
    | { type: 'create_pot'; name: string; amount: number }
    | {
          type: 'create_goal';
          name: string;
          emoji: string;
          target_amount: number;
          target_date: string | null;
      }
    | { type: 'set_budget'; limits: Record<string, number> };

export const MAX_ACTIONS_PER_REPLY = 3;
const MAX_MONEY = 1_000_000; // sanity ceiling on any single model-supplied amount

function cleanMoney(raw: unknown, { allowZero }: { allowZero: boolean }): number | null {
    const n = typeof raw === 'number' ? raw : NaN;
    if (!Number.isFinite(n) || n < 0 || n > MAX_MONEY) return null;
    if (!allowZero && n <= 0) return null;
    return Math.round(n * 100) / 100;
}

function cleanName(raw: unknown, maxLen: number): string | null {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim().replace(/\s+/g, ' ');
    if (!trimmed || trimmed.length > maxLen) return null;
    return trimmed;
}

/**
 * Defensive narrowing of the raw `actions` field from an atlas_chat reply.
 * Malformed entries are dropped silently (mirrors normalizeNearbyPlacesData /
 * normalizeCheckRequest in gemini_v2) — a garbage action must never execute
 * and never crash the chat screen.
 */
export function normalizeAtlasActions(raw: unknown): AtlasAction[] {
    try {
        if (!Array.isArray(raw)) return [];
        const out: AtlasAction[] = [];
        for (const entry of raw.slice(0, MAX_ACTIONS_PER_REPLY * 2)) {
            if (out.length >= MAX_ACTIONS_PER_REPLY) break;
            if (!entry || typeof entry !== 'object') continue;
            const type = (entry as { type?: unknown }).type;

            if (type === 'create_pot') {
                const name = cleanName((entry as any).name, 40);
                const amount = cleanMoney((entry as any).amount, { allowZero: true });
                if (!name || amount === null) continue;
                out.push({ type: 'create_pot', name, amount });
            } else if (type === 'create_goal') {
                const name = cleanName((entry as any).name, 60);
                const target = cleanMoney((entry as any).target_amount, { allowZero: false });
                if (!name || target === null) continue;
                const rawEmoji = (entry as any).emoji;
                const emoji =
                    typeof rawEmoji === 'string' && rawEmoji.trim() && rawEmoji.trim().length <= 8
                        ? rawEmoji.trim()
                        : '🎯';
                const rawDate = (entry as any).target_date;
                let target_date: string | null = null;
                if (typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
                    const parsed = new Date(`${rawDate}T00:00:00Z`);
                    if (!Number.isNaN(parsed.getTime()) && parsed.getTime() > Date.now()) {
                        target_date = rawDate;
                    }
                }
                out.push({ type: 'create_goal', name, emoji, target_amount: target, target_date });
            } else if (type === 'set_budget') {
                const rawLimits = (entry as any).limits;
                if (!rawLimits || typeof rawLimits !== 'object' || Array.isArray(rawLimits)) continue;
                const limits: Record<string, number> = {};
                for (const [key, value] of Object.entries(rawLimits as Record<string, unknown>)) {
                    if (typeof key !== 'string' || !key.trim()) continue;
                    const canonical = canonicalizeBudgetCategory(key);
                    if (!isCanonicalBudgetCategory(canonical)) continue;
                    const amount = cleanMoney(value, { allowZero: true });
                    if (amount === null) continue;
                    limits[canonical] = amount;
                }
                if (Object.keys(limits).length === 0) continue;
                out.push({ type: 'set_budget', limits });
            }
        }
        return out;
    } catch {
        return [];
    }
}

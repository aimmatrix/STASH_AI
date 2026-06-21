/**
 * lib/merchantInsights.ts — PURE, no I/O
 *
 * Computes per-merchant spend stats and identifies a "smart swap" nudge
 * candidate: a category where the user shops at a pricier merchant AND visits
 * a cheaper alternative often enough that switching could save real money.
 *
 * All numbers are deterministic — no LLM calls.
 */

import { normalizeMerchant, getMerchantGroup, MERCHANT_GROUP_LABEL } from './merchantNormalize';

// ─── Local helpers (no dep on any non-pure module) ────────────────────────────

function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

// Internal money movements (pot locks, goal savings, withdrawals, transfers) are
// stored as type='expense' transactions so they move the balance — but they are
// NOT retail spend and must never be compared as "merchants" (otherwise the nudge
// says nonsense like "your average Manual Stash trip is £34 at Locked vs £6 at
// Withdrawn From Saving"). Exclude them by category and by merchant/category name.
const EXCLUDED_CATEGORIES = new Set(['savings', 'transfer', 'transfers', 'income', 'savings ']);
const INTERNAL_NAME_RE = /(locked|unlock|withdraw|manual stash|auto[- ]?stash|round[- ]?up|top[- ]?up|transfer|savings?|stashed|pot top|goal contribution|reimburs)/i;

function isInternalTransferRow(category: string, rawMerchant: string, normMerchant: string): boolean {
    const cat = (category || '').trim().toLowerCase();
    if (EXCLUDED_CATEGORIES.has(cat)) return true;
    if (INTERNAL_NAME_RE.test(cat)) return true;             // e.g. category "Manual Stash"
    if (INTERNAL_NAME_RE.test(rawMerchant || '')) return true;
    if (INTERNAL_NAME_RE.test(normMerchant || '')) return true;
    return false;
}

// ─── Public types ─────────────────────────────────────────────────────────────

export interface MerchantTxn {
    merchant: string;
    category: string;
    amount: number;  // always positive (abs already applied upstream) OR raw signed — we abs here too
    date: string | Date;
}

export interface MerchantStat {
    merchant: string;
    category: string;
    avgBasket: number;
    visits: number;
    total: number;
    lastDate: string;  // ISO string of most recent transaction
}

export interface MerchantNudgeCandidate {
    category: string;
    pricier: string;
    cheaper: string;
    avgPricier: number;
    avgCheaper: number;
    visitsPricier: number;
    visitsCheaper: number;
    estMonthlySaving: number;
    softerHint: boolean;  // always false for own-data nudges
}

export interface MerchantInsightOptions {
    windowDays?: number;
    minVisits?: number;
    minPctGap?: number;
    minAbsGap?: number;
    minMonthlySaving?: number;
    now?: Date;
}

export const MERCHANT_NUDGE_DEFAULTS = {
    windowDays: 90,
    minVisits: 3,
    minPctGap: 0.15,
    minAbsGap: 5,
    minMonthlySaving: 5,
};

// ─── computeMerchantStats ─────────────────────────────────────────────────────

/**
 * Groups transactions by (category, normalizedMerchant) within the window,
 * returning stats for every group (no minVisits filter here).
 */
export function computeMerchantStats(
    txns: MerchantTxn[],
    opts?: MerchantInsightOptions,
): MerchantStat[] {
    const {
        windowDays = MERCHANT_NUDGE_DEFAULTS.windowDays,
        now: nowOpt,
    } = opts ?? {};

    const now = nowOpt ?? new Date();
    const windowStart = new Date(now.getTime() - windowDays * 24 * 60 * 60 * 1000);

    // Filter to window
    const inWindow = txns.filter((t) => {
        const d = t.date instanceof Date ? t.date : new Date(t.date);
        return d >= windowStart;
    });

    // Accumulate per (category, merchant)
    const map = new Map<string, { total: number; visits: number; lastDate: string; category: string; merchant: string }>();

    for (const t of inWindow) {
        const merchant = normalizeMerchant(t.merchant);
        const category = t.category || 'Other';
        // Skip internal savings/transfer movements — not real merchant spend.
        if (isInternalTransferRow(category, t.merchant, merchant)) continue;
        const amount = Math.abs(Number(t.amount));
        const dateStr = (t.date instanceof Date ? t.date : new Date(t.date)).toISOString();
        const key = `${category}|||${merchant}`;

        const existing = map.get(key);
        if (existing) {
            existing.total += amount;
            existing.visits += 1;
            if (dateStr > existing.lastDate) existing.lastDate = dateStr;
        } else {
            map.set(key, { total: amount, visits: 1, lastDate: dateStr, category, merchant });
        }
    }

    const stats: MerchantStat[] = [];
    for (const v of map.values()) {
        stats.push({
            merchant: v.merchant,
            category: v.category,
            avgBasket: round2(v.total / v.visits),
            visits: v.visits,
            total: round2(v.total),
            lastDate: v.lastDate,
        });
    }
    return stats;
}

// ─── findMerchantNudges ────────────────────────────────────────────────────────

/**
 * From merchant stats, find categories where the user visits a pricier merchant
 * often enough that switching to a cheaper alternative (they also use) would
 * save meaningful money.
 *
 * Returns candidates sorted by estMonthlySaving descending (one per category).
 */
export function findMerchantNudges(
    txns: MerchantTxn[],
    opts?: MerchantInsightOptions,
): MerchantNudgeCandidate[] {
    const {
        windowDays = MERCHANT_NUDGE_DEFAULTS.windowDays,
        minVisits = MERCHANT_NUDGE_DEFAULTS.minVisits,
        minPctGap = MERCHANT_NUDGE_DEFAULTS.minPctGap,
        minAbsGap = MERCHANT_NUDGE_DEFAULTS.minAbsGap,
        minMonthlySaving = MERCHANT_NUDGE_DEFAULTS.minMonthlySaving,
    } = opts ?? {};

    const stats = computeMerchantStats(txns, opts);

    // Keep only groups with enough visits
    const qualified = stats.filter((s) => s.visits >= minVisits);

    // Group by COMPARABILITY GROUP (not auto-category). A merchant whose
    // canonical brand has no curated group is dropped — substitutability is
    // proven only by co-membership in a hand-curated competitive set.
    const byGroup = new Map<string, MerchantStat[]>();
    for (const s of qualified) {
        const groupKey = getMerchantGroup(s.merchant);   // s.merchant is already canonical
        if (groupKey === undefined) continue;            // no group => not comparable => skip
        const existing = byGroup.get(groupKey);
        if (existing) existing.push(s);
        else byGroup.set(groupKey, [s]);
    }

    const candidates: MerchantNudgeCandidate[] = [];

    for (const [groupKey, merchants] of byGroup.entries()) {
        // Need at least 2 merchants in the group
        if (merchants.length < 2) continue;

        // Find cheapest and priciest
        let cheaperStat = merchants[0];
        let pricierStat = merchants[0];
        for (const m of merchants) {
            if (m.avgBasket < cheaperStat.avgBasket) cheaperStat = m;
            if (m.avgBasket > pricierStat.avgBasket) pricierStat = m;
        }

        // Must be different merchants
        if (pricierStat.merchant === cheaperStat.merchant) continue;

        const avgPricier = pricierStat.avgBasket;
        const avgCheaper = cheaperStat.avgBasket;

        // % gap check
        if (avgPricier < avgCheaper * (1 + minPctGap)) continue;

        // Absolute gap check
        if ((avgPricier - avgCheaper) < minAbsGap) continue;

        // Estimated monthly saving
        const monthlyVisitsPricier = pricierStat.visits / (windowDays / 30);
        const estMonthlySaving = round2((avgPricier - avgCheaper) * monthlyVisitsPricier);

        if (estMonthlySaving < minMonthlySaving) continue;

        candidates.push({
            category: MERCHANT_GROUP_LABEL[groupKey],
            pricier: pricierStat.merchant,
            cheaper: cheaperStat.merchant,
            avgPricier,
            avgCheaper,
            visitsPricier: pricierStat.visits,
            visitsCheaper: cheaperStat.visits,
            estMonthlySaving,
            softerHint: false,
        });
    }

    // Sort by estimated monthly saving, highest first
    candidates.sort((a, b) => b.estMonthlySaving - a.estMonthlySaving);

    return candidates;
}

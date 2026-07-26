// lib/financialHealth.ts
//
// The app has exactly ONE financial-health number, and this is its vocabulary.
//
// It used to have two. The Strategic Audit asked Gemini for its own 0–100
// "financial health" score against a prose rubric, over a 30-day window, graded
// Excellent · Strong · Steady · Fragile · At Risk. Money Profile computed
// `money_form_score` deterministically from savings (40%), stability (30%) and
// control (30%) over three months, banded Peak · Solid · Building · Strained ·
// Reset. The two routinely disagreed by 40 points on the same day, and the AI
// one moved between generations without the user's money moving at all.
//
// So: the score is arithmetic and belongs to `computeMoneyForm`
// (supabase/functions/_shared/personality.ts); the model writes the verdict and
// the insight cards. Every scored surface bands through `moneyFormBand` here.
//
// This module is deliberately free of I/O imports — no supabase, no storage —
// so any screen can render the shared vocabulary without pulling the
// personality engine's network layer in behind it. `lib/financialPersonality`
// re-exports these for existing callers.

export type MoneyFormBand = 'peak' | 'solid' | 'building' | 'strained' | 'reset' | 'learning';

export const MONEY_FORM_BAND_META: Record<MoneyFormBand, { label: string; color: string }> = {
    peak: { label: 'Peak', color: '#10B981' },
    solid: { label: 'Solid', color: '#10B981' },
    building: { label: 'Building', color: '#F59E0B' },
    strained: { label: 'Strained', color: '#F97316' },
    reset: { label: 'Reset', color: '#EF4444' },
    learning: { label: 'Learning', color: '#64748B' },
};

/**
 * Band a 0–100 Money Form score.
 *
 * `null`/non-finite is 'learning', not a zero — an unknown score and a bad score
 * are different things, and rendering "Reset" at someone whose data hasn't
 * landed yet is the kind of wrong that loses trust.
 */
export function moneyFormBand(score: number | null | undefined): MoneyFormBand {
    if (score == null || !Number.isFinite(score)) return 'learning';
    if (score >= 85) return 'peak';
    if (score >= 70) return 'solid';
    if (score >= 50) return 'building';
    if (score >= 30) return 'strained';
    return 'reset';
}

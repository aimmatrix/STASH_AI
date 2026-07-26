// lib/scoreBands.ts
//
// THE canonical Spending Score band scale (Onboarding Batch 2 · Part 1).
//
// Before this module the same 0–100 score had three contradictory scales:
//   · defaultScoreColor()  in components/ScoreRing.tsx   75 / 50
//   · scoreGrade()         in lib/onboardingSteps.ts     80 / 60 / 40
//   · band                 in lib/statementScore.ts      80 / 65 / 45
// …so a 62 rendered an amber ring, the word "Solid", and an internal band of
// "mixed". The statementScore thresholds (80/65/45) won and the other two are
// deleted; every surface that shows a score now derives colour AND word here.
//
// Colour: green when the score is good, amber when it's average, red when it's
// bad — on EVERY surface, onboarding included (owner call, 2026-07-26).
//
// The design had onboarding stay emerald in all four bands, on the grounds that
// a red ring 90 seconds into signup reads as a verdict on the person rather
// than on the month. That is now overridden, but `allowRed` stays as the switch
// that turns it back off, and red is still reserved for the BOTTOM band only —
// a colour that fires at 64 is a mood light; one that fires below 45 is
// information. Money Scan additionally pairs red with a delta chip ("No change
// since your first scan") so an unchanged score never reads as a decline.
//
// Pillar bars never go red on either surface: the pillar layer is identical
// across both, and red there would double the alarm the ring already carries.

export type ScoreBand = 'excellent' | 'solid' | 'mixed' | 'rebuild';

/** Canonical thresholds. 80 / 65 / 45 — the only set in the codebase. */
export function scoreBand(score: number): ScoreBand {
    if (score >= 80) return 'excellent';
    if (score >= 65) return 'solid';
    if (score >= 45) return 'mixed';
    return 'rebuild';
}

/**
 * English band word. Callers pass this through translateUiString — this module
 * is a pure-data leaf with no i18n dependency (same contract the old
 * scoreGrade() had in lib/onboardingSteps.ts).
 *
 * "Under pressure" replaces "At risk": it describes the money, not the person.
 */
export function scoreBandWord(band: ScoreBand): string {
    switch (band) {
        case 'excellent':
            return 'Excellent';
        case 'solid':
            return 'Solid';
        case 'mixed':
            return 'Needs attention';
        case 'rebuild':
            return 'Under pressure';
    }
}

export const SCORE_BAND_COLORS = {
    excellent: '#34d399',
    solid: '#10b981',
    mixed: '#fbbf24',
    /** The amber fallback, for any surface that passes allowRed={false}. */
    rebuild: '#f59e0b',
    /** Bottom band with allowRed — the default on both surfaces since 2026-07-26. */
    rebuildRed: '#ef4444',
} as const;

/**
 * @param allowRed true on both live surfaces; false falls the bottom band back
 * to amber for anywhere that wants to soften it.
 */
export function scoreBandColor(band: ScoreBand, allowRed = false): string {
    if (band === 'rebuild') {
        return allowRed ? SCORE_BAND_COLORS.rebuildRed : SCORE_BAND_COLORS.rebuild;
    }
    return SCORE_BAND_COLORS[band];
}

/** Convenience: score → colour in one hop. */
export function scoreColor(score: number, allowRed = false): string {
    return scoreBandColor(scoreBand(score), allowRed);
}

/** Convenience: score → English band word in one hop. */
export function scoreWord(score: number): string {
    return scoreBandWord(scoreBand(score));
}

/**
 * Pillar bars share the band ramp so a 62-scoring pillar and a 62 score read
 * the same, but they never take the red variant (see header).
 */
export function pillarColor(pillarScore: number): string {
    return scoreBandColor(scoreBand(pillarScore), false);
}

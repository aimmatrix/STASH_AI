/**
 * Solon's machine-readable decision on a spend, carried on the atlas_chat
 * envelope as `verdict` and rendered as a coloured tag on the reply bubble.
 *
 * Pure module (no React Native imports) so it can be unit-tested and shared
 * between the envelope parser and the chat UI. The server clamps the field
 * to the same three words (gemini-proxy `sanitizeSolonVerdict`); this is the
 * client-side belt to its braces — a malformed value must render NO tag,
 * never a wrong one.
 */
export type SolonVerdictSignal = 'go' | 'wait' | 'skip';

const SIGNALS: readonly SolonVerdictSignal[] = ['go', 'wait', 'skip'];

/** Validate a raw envelope field. Anything but the three known words → null. */
export function parseSolonVerdict(raw: unknown): SolonVerdictSignal | null {
    if (typeof raw !== 'string') return null;
    const v = raw.trim().toLowerCase();
    return (SIGNALS as readonly string[]).includes(v) ? (v as SolonVerdictSignal) : null;
}

/**
 * Presentation for each signal. Labels are English source strings — the UI
 * runs them through translateUiString like every other chip and banner.
 */
export interface SolonVerdictPresentation {
    /** Short tag copy. */
    label: string;
    /** Screen-reader sentence. */
    a11yLabel: string;
    /** Accent used for the tag's border, text and dot. */
    color: string;
    /** Soft tint behind the tag. */
    background: string;
}

// Colours follow components/chat/chatTokens.ts (mintDim / amber / danger) so
// the tag sits inside the existing chat palette rather than beside it.
export const SOLON_VERDICT_PRESENTATION: Record<SolonVerdictSignal, SolonVerdictPresentation> = {
    go: {
        label: 'Go for it',
        a11yLabel: 'Solon says go for it',
        color: '#34D399',
        background: 'rgba(52, 211, 153, 0.14)',
    },
    wait: {
        label: 'Wait',
        a11yLabel: 'Solon says wait',
        color: '#FBBF24',
        background: 'rgba(251, 191, 36, 0.14)',
    },
    skip: {
        label: 'Skip it',
        a11yLabel: 'Solon says skip it',
        color: '#F87171',
        background: 'rgba(248, 113, 113, 0.14)',
    },
};

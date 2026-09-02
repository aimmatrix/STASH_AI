// components/score/ScoreBlock.tsx
//
// The Spending Score hero — "Spending Score - Part 1 Locked" frames 1a–1g
// (component `ScoreHero`). A COMPONENT, not a composition: it owns its own
// panel (#101b2a, pad 20, radius 20, hairline border) so the onboarding finale
// and the in-app Money Scan drop it in unchanged and differ only in page
// padding.
//
// Three things changed with Part 1, all deliberate:
//
//   · The hero IS the title. The screen no longer carries "Get your Spending
//     Score" above it — that headline described the upload, which is over by
//     the time this renders. The eyebrow inside the card carries the label.
//   · Colour follows the band: green when the score is good, amber when it's
//     average, red at the bottom band (owner call, 2026-07-26 — both live
//     surfaces pass colorMode="band" allowRed). `colorMode="mono"` is still the
//     default and still renders one emerald in every band with an uncoloured
//     grade word, which is what the design specified; keep it for any surface
//     where the arc LENGTH should carry the news on its own.
//   · A confidence chip. A 90 built on three weeks of one account cannot
//     present identically to a 90 built on six months — so the chip states
//     the evidence. `variant="provisional"` swaps the grade word for a small
//     "Provisional" pill and keeps the reassurance line; it no longer dims
//     the arc, dots an inner ring or prefixes the numeral with "~" (owner
//     call, 2026-09-01: the number itself should read clean — the words
//     around it carry the uncertainty).
//
// Layout is a centred column: score, grade word, optional sub, meta, chip.
// That stack is what lets a long localised grade word ("Muss beachtet werden")
// wrap to two centred lines without shoving anything sideways.

import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Clock3, FileQuestion } from 'lucide-react-native';
import { Text } from '../Text';
import { ScoreRing } from '../ScoreRing';
import { scoreBand, scoreBandColor, scoreBandWord, type ScoreBand } from '../../lib/scoreBands';
import { translateUiString } from '../../lib/i18n/translationStore';

// Ring geometry: 152 box · r 66 · stroke 10 · round cap (stroke was 12; the
// thinner arc leaves the numeral as the only heavy element).
const RING_SIZE = 152;
const RING_RADIUS = 66;
const RING_STROKE = 10;

export const SCORE_PANEL = '#101b2a';
export const SCORE_SURFACE = '#121b2c';
export const SCORE_HAIRLINE = 'rgba(148,163,184,0.10)';
export const SCORE_ROW_RULE = 'rgba(148,163,184,0.07)';
export const SCORE_TRACK = 'rgba(148,163,184,0.12)';
export const SCORE_SUBTLE_FILL = 'rgba(148,163,184,0.07)';
export const SCORE_VEIL_BAR = 'rgba(148,163,184,0.14)';
export const SCORE_TEXT_PRIMARY = '#f2f0ea';
export const SCORE_TEXT_SECONDARY = '#8493a8';
export const SCORE_TEXT_MUTED = '#7c8aa0';
export const SCORE_EMERALD_FILL = '#10b981';
export const SCORE_EMERALD_MARK = '#34d399';
export const SCORE_EMERALD_PILL = 'rgba(16,185,129,0.12)';
export const SCORE_AMBER_FILL = '#f59e0b';
export const SCORE_AMBER_MARK = '#fbbf24';
export const SCORE_STEPS_MARK = '#93a4bb';
export const SCORE_ON_EMERALD = '#04160f';

export interface ScoreBlockProps {
    /** null renders the "no score yet" variant (frame 1d). */
    score: number | null;
    /**
     * 'mono'  — arc and grade word are emerald in every band (onboarding).
     * 'band'  — the lib/scoreBands ramp (in-app Money Scan).
     */
    colorMode?: 'mono' | 'band';
    /**
     * Money Scan passes true so the bottom band may render red. Only consulted
     * under colorMode="band" — see the header of lib/scoreBands.
     */
    allowRed?: boolean;
    /** "7 subscriptions · ~£131/mo". Already localised and formatted. */
    metaLine?: string | null;
    /**
     * One line under the grade word. The low band's "A starting line, not a
     * verdict…", or the provisional variant's "Three weeks of one account…".
     */
    reassurance?: string | null;
    /** "Based on 2 months · 486 transactions". Renders the chip when present. */
    confidence?: string | null;
    /** 'provisional' = too little statement to be sure: dimmed arc, "~", dotted ring. */
    variant?: 'normal' | 'provisional';
    /** Overrides the band word. The provisional variant passes "Provisional". */
    gradeWord?: string | null;
    /** Money Scan only: "No change since your first scan" — licenses the red ring. */
    deltaLabel?: string | null;
    /** 1d: how many of the three pillars we could compute. */
    pillarsReady?: number;
    pillarsTotal?: number;
    /**
     * Replaces the "n / 3 PILLARS READY" fraction — used when we could not read
     * the statement's spending at all, where claiming two ready pillars would
     * be a lie.
     */
    ringGlyph?: 'pillars' | 'unreadable';
    /** 1d headline + subtext. */
    title?: string | null;
    subtitle?: string | null;
    accessibilityLabel?: string;
}

/**
 * Dotted "nothing measured yet" track for the no-score variant (1d).
 *
 * Deliberately ONE even dotted circle. The earlier version drew a second
 * two-thirds arc over it to suggest progress, and because a round-capped arc
 * starts and stops mid-dash it read as a misaligned ring rather than as
 * progress. The fraction in the middle already says "2 of 3".
 */
const DottedRing = memo(function DottedRing() {
    const center = RING_SIZE / 2;
    // Dash pattern divided into the circumference so the ring closes cleanly
    // instead of leaving a long or clipped final dash at the 12 o'clock seam.
    const circumference = 2 * Math.PI * RING_RADIUS;
    const dashCount = Math.round(circumference / 12);
    const unit = circumference / dashCount;
    return (
        <Svg width={RING_SIZE} height={RING_SIZE}>
            <Circle
                cx={center}
                cy={center}
                r={RING_RADIUS}
                fill="none"
                stroke={SCORE_TRACK}
                strokeWidth={RING_STROKE}
                strokeLinecap="butt"
                strokeDasharray={`${(unit * 0.34).toFixed(3)} ${(unit * 0.66).toFixed(3)}`}
                transform={`rotate(-90 ${center} ${center})`}
            />
        </Svg>
    );
});

export const ScoreBlock = memo(function ScoreBlock({
    score,
    colorMode = 'mono',
    allowRed = false,
    metaLine,
    reassurance,
    confidence,
    variant = 'normal',
    gradeWord,
    deltaLabel,
    pillarsReady = 2,
    pillarsTotal = 3,
    ringGlyph = 'pillars',
    title,
    subtitle,
    accessibilityLabel,
}: ScoreBlockProps) {
    const hasScore = score != null && Number.isFinite(score);
    const provisional = variant === 'provisional';

    if (!hasScore) {
        return (
            <View style={styles.card}>
                <Text style={styles.eyebrow}>{translateUiString('SPENDING SCORE')}</Text>
                <View style={styles.ringBox}>
                    <DottedRing />
                    <View style={styles.ringCenter} pointerEvents="none">
                        {ringGlyph === 'unreadable' ? (
                            <FileQuestion size={44} color={SCORE_TEXT_MUTED} strokeWidth={1.25} />
                        ) : (
                            <>
                                <Text style={styles.pillarsReadyNumeral}>
                                    {`${pillarsReady} / ${pillarsTotal}`}
                                </Text>
                                <Text style={styles.ringCaption}>{translateUiString('PILLARS READY')}</Text>
                            </>
                        )}
                    </View>
                </View>
                {title ? <Text style={styles.noScoreTitle}>{title}</Text> : null}
                {subtitle ? <Text style={styles.noScoreSubtitle}>{subtitle}</Text> : null}
            </View>
        );
    }

    const band: ScoreBand = scoreBand(score);
    // One emerald in every band unless the caller explicitly opts into the ramp.
    const arcColor = colorMode === 'band' ? scoreBandColor(band, allowRed) : SCORE_EMERALD_FILL;
    const word = gradeWord ?? translateUiString(scoreBandWord(band));
    const wordColor = colorMode === 'band' ? scoreBandColor(band, allowRed) : SCORE_TEXT_PRIMARY;

    return (
        <View style={styles.card}>
            <Text style={styles.eyebrow}>{translateUiString('SPENDING SCORE')}</Text>

            <View style={styles.ringBox}>
                <ScoreRing
                    score={score}
                    color={arcColor}
                    size={RING_SIZE}
                    radius={RING_RADIUS}
                    strokeWidth={RING_STROKE}
                    trackColor={SCORE_TRACK}
                    showGlow={false}
                    caption={translateUiString('OUT OF 100')}
                    numeralFontFamily="Inter_800ExtraBold"
                    numeralSize={58}
                    numeralColor={SCORE_TEXT_PRIMARY}
                    captionSize={10}
                    captionColor={SCORE_TEXT_MUTED}
                    captionLetterSpacing={1.4}
                    accessibilityLabel={accessibilityLabel ?? translateUiString('Spending Score')}
                />
            </View>

            {/* Provisional: a quiet pill, so the numeral stays the only loud
                thing. Otherwise the band word — coloured wherever the caller
                opts in; under "mono" it stays text-primary and the arc length
                carries the news alone. */}
            {provisional ? (
                <View style={styles.provisionalPill}>
                    <View style={[styles.provisionalDot, { backgroundColor: arcColor }]} />
                    <Text style={styles.provisionalText}>{word}</Text>
                </View>
            ) : (
                <Text style={[styles.gradeWord, { color: wordColor }]}>{word}</Text>
            )}

            {reassurance ? <Text style={styles.reassurance}>{reassurance}</Text> : null}

            {metaLine ? <Text style={styles.metaLine}>{metaLine}</Text> : null}

            {confidence ? (
                <View style={styles.confidenceChip}>
                    <Clock3 size={13} color={provisional ? SCORE_TEXT_SECONDARY : SCORE_TEXT_MUTED} />
                    <Text style={styles.confidenceText} numberOfLines={1}>
                        {confidence}
                    </Text>
                </View>
            ) : null}

            {deltaLabel ? (
                <View style={styles.deltaChip}>
                    <View style={styles.deltaDash} />
                    <Text style={styles.deltaText}>{deltaLabel}</Text>
                </View>
            ) : null}
        </View>
    );
});

const styles = StyleSheet.create({
    card: {
        backgroundColor: SCORE_PANEL,
        borderWidth: 1,
        borderColor: SCORE_HAIRLINE,
        borderRadius: 20,
        padding: 20,
        alignItems: 'center',
        width: '100%',
    },
    eyebrow: {
        fontFamily: 'Inter_700Bold',
        fontSize: 11,
        letterSpacing: 0.9,
        color: SCORE_TEXT_SECONDARY,
    },
    ringBox: {
        marginTop: 14,
        width: RING_SIZE,
        height: RING_SIZE,
        alignItems: 'center',
        justifyContent: 'center',
    },
    ringCenter: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
    },
    pillarsReadyNumeral: {
        fontFamily: 'Inter_800ExtraBold',
        fontSize: 40,
        lineHeight: 42,
        letterSpacing: -1,
        color: SCORE_TEXT_MUTED,
    },
    ringCaption: {
        fontFamily: 'Inter_600SemiBold',
        fontSize: 10,
        letterSpacing: 1.4,
        color: SCORE_TEXT_MUTED,
    },
    gradeWord: {
        marginTop: 16,
        fontFamily: 'Inter_700Bold',
        fontSize: 20,
        lineHeight: 26,
        letterSpacing: -0.2,
        color: SCORE_TEXT_PRIMARY,
        textAlign: 'center',
    },
    provisionalPill: {
        marginTop: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: SCORE_SUBTLE_FILL,
        borderWidth: 1,
        borderColor: SCORE_HAIRLINE,
        borderRadius: 999,
        paddingVertical: 6,
        paddingHorizontal: 12,
    },
    provisionalDot: { width: 6, height: 6, borderRadius: 3 },
    provisionalText: {
        fontFamily: 'Inter_600SemiBold',
        fontSize: 12.5,
        letterSpacing: 0.2,
        color: SCORE_TEXT_PRIMARY,
    },
    reassurance: {
        marginTop: 6,
        fontFamily: 'Inter_400Regular',
        fontSize: 13,
        lineHeight: 19,
        color: SCORE_TEXT_SECONDARY,
        textAlign: 'center',
        maxWidth: 280,
    },
    metaLine: {
        marginTop: 10,
        fontFamily: 'Inter_500Medium',
        fontSize: 13,
        letterSpacing: -0.1,
        color: SCORE_TEXT_SECONDARY,
        textAlign: 'center',
    },
    confidenceChip: {
        marginTop: 18,
        maxWidth: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        backgroundColor: SCORE_SUBTLE_FILL,
        borderWidth: 1,
        borderColor: SCORE_HAIRLINE,
        borderRadius: 999,
        paddingVertical: 7,
        paddingHorizontal: 12,
    },
    confidenceText: {
        flexShrink: 1,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 11.5,
        letterSpacing: -0.1,
        color: SCORE_TEXT_SECONDARY,
    },
    deltaChip: {
        marginTop: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: SCORE_SUBTLE_FILL,
        borderRadius: 999,
        paddingVertical: 5,
        paddingHorizontal: 12,
    },
    deltaDash: { width: 12, height: 1.5, borderRadius: 1, backgroundColor: SCORE_TEXT_SECONDARY },
    deltaText: {
        fontFamily: 'Inter_400Regular',
        fontSize: 12,
        color: SCORE_TEXT_SECONDARY,
    },
    noScoreTitle: {
        marginTop: 16,
        fontFamily: 'Inter_700Bold',
        fontSize: 20,
        lineHeight: 26,
        letterSpacing: -0.2,
        color: SCORE_TEXT_PRIMARY,
        textAlign: 'center',
    },
    noScoreSubtitle: {
        marginTop: 8,
        fontFamily: 'Inter_400Regular',
        fontSize: 13,
        lineHeight: 19,
        color: SCORE_TEXT_SECONDARY,
        textAlign: 'center',
    },
});

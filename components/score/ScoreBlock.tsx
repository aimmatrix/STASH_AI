// components/score/ScoreBlock.tsx
//
// The Spending Score hero, ported from "Onboarding Batch 2 · Part 1 — The
// Score Reveal" (frames 1a–1g). A COMPONENT, not a composition: it owns its
// own card (padding 22, radius 20, #121b2c on a rgba(148,163,184,0.10)
// hairline) so the onboarding finale and the in-app Money Scan can drop it in
// unchanged and differ only in their page padding.
//
// The score, the grade word and the meta line are one visual unit and stack as
// a COLUMN — that is what lets a long localised grade word ("Muss beachtet
// werden") wrap to two centred lines without shoving the meta line sideways.
//
// Gaps, from the spec: ring→word 12 · word→meta 8 · meta→reassurance 12.
//
// Three variants:
//   · scored          — 1a/1b/1c/1f. Ring sweeps, numeral counts up.
//   · low-band scored — adds `reassurance` INSIDE the card, so it reads as
//     part of the score rather than an apology bolted underneath.
//   · pillarsReady    — 1d. No score yet: the ring reports progress ("2 / 3
//     PILLARS READY") against a dotted track instead of reporting absence.

import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Text } from '../Text';
import { ScoreRing } from '../ScoreRing';
import { scoreBand, scoreBandColor, scoreBandWord, type ScoreBand } from '../../lib/scoreBands';
import { translateUiString } from '../../lib/i18n/translationStore';

// Ring geometry — 164 box, r 73, stroke 14, round cap. r 73 (not the flush 75)
// leaves the 4px inset the design draws.
const RING_SIZE = 164;
const RING_RADIUS = 73;
const RING_STROKE = 14;

export const SCORE_SURFACE = '#121b2c';
export const SCORE_HAIRLINE = 'rgba(148,163,184,0.10)';
export const SCORE_TRACK = 'rgba(148,163,184,0.12)';
export const SCORE_SUBTLE_FILL = 'rgba(148,163,184,0.07)';
export const SCORE_TEXT_PRIMARY = '#f2f0ea';
export const SCORE_TEXT_SECONDARY = '#8493a8';
export const SCORE_TEXT_MUTED = '#7c8aa0';
const NUMERAL_COLOR = '#f5f3ee';

export interface ScoreBlockProps {
    /** null renders the "no score yet" variant (frame 1d). */
    score: number | null;
    /**
     * Money Scan (in-app) passes true so the bottom band renders red. Onboarding
     * never does — see the header of lib/scoreBands.
     */
    allowRed?: boolean;
    /** "7 subscriptions · ~£131/mo". Already localised and formatted. */
    metaLine?: string | null;
    /** Low-band only: the "starting number, not a verdict" line, inside the card. */
    reassurance?: string | null;
    /** Money Scan only: "No change since your first scan" — licenses the red ring. */
    deltaLabel?: string | null;
    /** 1d: how many of the three pillars we could compute. */
    pillarsReady?: number;
    pillarsTotal?: number;
    /** 1d headline + subtext. */
    title?: string | null;
    subtitle?: string | null;
    accessibilityLabel?: string;
}

/** Dotted "nothing measured yet" track for the no-score variant (1d). */
const DottedRing = memo(function DottedRing() {
    const center = RING_SIZE / 2;
    const circumference = 2 * Math.PI * RING_RADIUS;
    // 2/3 of the way round at 28% opacity — progress, not absence.
    const readyDash = circumference * (2 / 3);
    return (
        <Svg width={RING_SIZE} height={RING_SIZE}>
            <Circle
                cx={center}
                cy={center}
                r={RING_RADIUS}
                fill="none"
                stroke={SCORE_TRACK}
                strokeWidth={RING_STROKE}
                strokeLinecap="round"
                strokeDasharray="3 9"
            />
            <Circle
                cx={center}
                cy={center}
                r={RING_RADIUS}
                fill="none"
                stroke={SCORE_TEXT_MUTED}
                strokeWidth={RING_STROKE}
                strokeLinecap="round"
                strokeDasharray={`${readyDash} ${circumference}`}
                opacity={0.28}
                transform={`rotate(-90 ${center} ${center})`}
            />
        </Svg>
    );
});

export const ScoreBlock = memo(function ScoreBlock({
    score,
    allowRed = false,
    metaLine,
    reassurance,
    deltaLabel,
    pillarsReady = 2,
    pillarsTotal = 3,
    title,
    subtitle,
    accessibilityLabel,
}: ScoreBlockProps) {
    const hasScore = score != null && Number.isFinite(score);

    if (!hasScore) {
        return (
            <View style={styles.card}>
                <View style={styles.ringBox}>
                    <DottedRing />
                    <View style={styles.ringCenter} pointerEvents="none">
                        <Text style={styles.pillarsReadyNumeral}>
                            {`${pillarsReady} / ${pillarsTotal}`}
                        </Text>
                        <Text style={styles.ringCaption}>{translateUiString('PILLARS READY')}</Text>
                    </View>
                </View>
                {title ? <Text style={styles.noScoreTitle}>{title}</Text> : null}
                {subtitle ? <Text style={styles.noScoreSubtitle}>{subtitle}</Text> : null}
            </View>
        );
    }

    const band: ScoreBand = scoreBand(score);
    const color = scoreBandColor(band, allowRed);

    return (
        <View style={styles.card}>
            <ScoreRing
                score={score}
                color={color}
                size={RING_SIZE}
                radius={RING_RADIUS}
                strokeWidth={RING_STROKE}
                trackColor={SCORE_TRACK}
                showGlow={false}
                caption={translateUiString('SPENDING SCORE')}
                numeralFontFamily="JetBrainsMono_700Bold"
                numeralSize={54}
                numeralColor={NUMERAL_COLOR}
                captionSize={10}
                captionColor={SCORE_TEXT_MUTED}
                captionLetterSpacing={1.4}
                accessibilityLabel={accessibilityLabel ?? translateUiString('Spending Score')}
            />

            <Text style={[styles.gradeWord, { color }]}>
                {translateUiString(scoreBandWord(band))}
            </Text>

            {metaLine ? <Text style={styles.metaLine}>{metaLine}</Text> : null}

            {reassurance ? <Text style={styles.reassurance}>{reassurance}</Text> : null}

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
        backgroundColor: SCORE_SURFACE,
        borderWidth: 1,
        borderColor: SCORE_HAIRLINE,
        borderRadius: 20,
        padding: 22,
        alignItems: 'center',
        width: '100%',
    },
    ringBox: {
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
        fontFamily: 'JetBrainsMono_700Bold',
        fontSize: 40,
        lineHeight: 42,
        color: SCORE_TEXT_MUTED,
    },
    ringCaption: {
        fontFamily: 'Inter_600SemiBold',
        fontSize: 10,
        letterSpacing: 1.4,
        color: SCORE_TEXT_MUTED,
    },
    // ring → word
    gradeWord: {
        marginTop: 12,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 22,
        // 28 (not 26) so a two-line German grade word breathes; a single line
        // is visually identical either way.
        lineHeight: 28,
        textAlign: 'center',
    },
    // word → meta
    metaLine: {
        marginTop: 8,
        fontFamily: 'Inter_500Medium',
        fontSize: 13,
        lineHeight: 18,
        color: SCORE_TEXT_SECONDARY,
        textAlign: 'center',
    },
    // meta → reassurance (low band only)
    reassurance: {
        marginTop: 12,
        fontFamily: 'Inter_400Regular',
        fontSize: 13,
        lineHeight: 19,
        color: SCORE_TEXT_SECONDARY,
        textAlign: 'center',
    },
    deltaChip: {
        marginTop: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: SCORE_SUBTLE_FILL,
        borderRadius: 20,
        paddingVertical: 5,
        paddingHorizontal: 12,
    },
    deltaDash: { width: 12, height: 1.5, borderRadius: 1, backgroundColor: SCORE_TEXT_SECONDARY },
    deltaText: {
        fontFamily: 'Inter_500Medium',
        fontSize: 12,
        color: SCORE_TEXT_SECONDARY,
    },
    noScoreTitle: {
        marginTop: 12,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 20,
        lineHeight: 26,
        color: NUMERAL_COLOR,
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

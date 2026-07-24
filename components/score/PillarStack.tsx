// components/score/PillarStack.tsx
//
// "What went into it" — the three weighted pillars behind the Spending Score,
// ported from "Onboarding Batch 2 · Part 1" (frames 1b/1e). Card padding 16/18,
// radius 20, same surface as ScoreBlock.
//
// This layer is FREE, deliberately. The pillars already existed in
// lib/statementScore and were thrown away before reaching the screen. A bare
// number invites "why?", and answering it for nothing is what makes the Pro
// breakdown read as more of something real rather than the only real thing.
//
// Two details that carry the design:
//   · A null pillar (savings rate, when we don't know their income) keeps its
//     row at 55% opacity with an EMPTY track. The score stays explainable and
//     the missing input stays visible instead of silently vanishing.
//   · Redistributed weights are rendered ONLY when a pillar is null. With all
//     three present the weight numbers are noise.
//
// Layout: the label takes flex:1 and the value is right-aligned, so a long
// localised label ("Ausgabenverhältnis") can never collide with its number.

import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../Text';
import { pillarColor } from '../../lib/scoreBands';
import { translateUiString } from '../../lib/i18n/translationStore';
import {
    SCORE_HAIRLINE,
    SCORE_SUBTLE_FILL,
    SCORE_SURFACE,
    SCORE_TEXT_MUTED,
    SCORE_TEXT_PRIMARY,
    SCORE_TEXT_SECONDARY,
    SCORE_TRACK,
} from './ScoreBlock';

export interface Pillar {
    label: string;
    /** "22% kept · target 20%" — already localised and formatted. */
    detail: string;
    /** 0–100, or null for the "needs income" state. */
    score: number | null;
    /** Effective weight after redistribution; only rendered when some pillar is null. */
    weightPct?: number;
}

export interface PillarStackProps {
    pillars: Pillar[];
    /** Section header. Defaults to "What went into it". */
    title?: string;
    /** The FREE pill. Off in-app, where everything on screen is already paid for. */
    showFreeBadge?: boolean;
}

const PillarRow = memo(function PillarRow({
    pillar,
    showWeight,
}: {
    pillar: Pillar;
    showWeight: boolean;
}) {
    const isNull = pillar.score == null;
    const detail =
        showWeight && !isNull && pillar.weightPct != null
            ? `${pillar.detail} · ${translateUiString('weight {n}%').replace('{n}', String(pillar.weightPct))}`
            : pillar.detail;

    return (
        <View style={[styles.row, isNull && styles.rowNull]}>
            <View style={styles.rowTop}>
                <Text style={[styles.rowLabel, isNull && styles.rowLabelNull]} numberOfLines={2}>
                    {pillar.label}
                </Text>
                <Text style={[styles.rowValue, isNull && styles.rowValueNull]}>{detail}</Text>
            </View>
            <View style={styles.track}>
                {!isNull && (
                    <View
                        style={[
                            styles.fill,
                            {
                                width: `${Math.max(0, Math.min(100, pillar.score as number))}%`,
                                backgroundColor: pillarColor(pillar.score as number),
                            },
                        ]}
                    />
                )}
            </View>
        </View>
    );
});

export const PillarStack = memo(function PillarStack({
    pillars,
    title,
    showFreeBadge = false,
}: PillarStackProps) {
    if (pillars.length === 0) return null;
    // Weights are only meaningful — and only shown — once something is missing.
    const showWeight = pillars.some((p) => p.score == null);

    return (
        <View style={styles.card}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>{title ?? translateUiString('WHAT WENT INTO IT')}</Text>
                {showFreeBadge && (
                    <View style={styles.freePill}>
                        <Text style={styles.freePillText}>{translateUiString('FREE')}</Text>
                    </View>
                )}
            </View>
            {pillars.map((pillar, idx) => (
                <PillarRow key={`${pillar.label}-${idx}`} pillar={pillar} showWeight={showWeight} />
            ))}
        </View>
    );
});

const styles = StyleSheet.create({
    card: {
        backgroundColor: SCORE_SURFACE,
        borderWidth: 1,
        borderColor: SCORE_HAIRLINE,
        borderRadius: 20,
        paddingVertical: 16,
        paddingHorizontal: 18,
        gap: 12,
        width: '100%',
    },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    headerTitle: {
        flex: 1,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 11,
        letterSpacing: 1.2,
        color: SCORE_TEXT_MUTED,
    },
    freePill: {
        backgroundColor: SCORE_SUBTLE_FILL,
        borderWidth: 1,
        borderColor: SCORE_HAIRLINE,
        borderRadius: 20,
        paddingVertical: 3,
        paddingHorizontal: 8,
    },
    freePillText: {
        fontFamily: 'Inter_600SemiBold',
        fontSize: 10,
        letterSpacing: 0.8,
        color: SCORE_TEXT_SECONDARY,
    },
    row: { gap: 5 },
    rowNull: { opacity: 0.55 },
    rowTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 },
    rowLabel: {
        flex: 1,
        fontFamily: 'Inter_500Medium',
        fontSize: 13,
        color: SCORE_TEXT_PRIMARY,
    },
    rowLabelNull: { color: SCORE_TEXT_SECONDARY },
    rowValue: {
        fontFamily: 'JetBrainsMono_500Medium',
        fontSize: 12,
        color: SCORE_TEXT_SECONDARY,
        textAlign: 'right',
    },
    rowValueNull: { color: SCORE_TEXT_MUTED },
    track: { height: 4, borderRadius: 2, backgroundColor: SCORE_TRACK, overflow: 'hidden' },
    fill: { height: 4, borderRadius: 2 },
});

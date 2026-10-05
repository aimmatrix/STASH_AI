// components/score/PillarStack.tsx
//
// "What went into it" — the three weighted pillars behind the Spending Score.
// Ported from "Spending Score - Part 1 Locked" (component `PillarCard`,
// frames 1a–1g). Card pad 18, radius 18, row gap 18, bar h 6 / r 3.
//
// This layer is FREE, deliberately. The pillars already existed in
// lib/statementScore and were thrown away before reaching the screen. A bare
// number invites "why?", and answering it for nothing is what makes the Pro
// breakdown read as more of something real rather than the only real thing.
//
// Three details carry the design:
//
//   · Weights are ALWAYS visible ("Savings rate 40%"). It is the cheapest
//     trust signal we have, and it makes the null-pillar redistribution
//     self-explanatory instead of magic — 1d reads 58% / 42% and the user can
//     see where the missing 40 went.
//   · A null pillar does not dim into a half-row. It leaves the bar stack
//     entirely and becomes a dashed slot with "no income found", the note
//     explaining the redistribution, and one tap that fixes it.
//   · `estimate` renders the bar at 45% and the value in secondary — thin-data
//     scans (1e) show the same three pillars without claiming to be sure.
//
// Bars are emerald in every band, matching the hero: red on a pillar would
// double the alarm the arc already carries.

import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Info, Plus } from 'lucide-react-native';
import { Pressable } from '../Pressable';
import { Text } from '../Text';
import { pillarColor } from '../../lib/scoreBands';
import { translateUiString } from '../../lib/i18n/translationStore';
import {
    SCORE_AMBER_MARK,
    SCORE_EMERALD_FILL,
    SCORE_EMERALD_MARK,
    SCORE_EMERALD_PILL,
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
    /** 0–100, or null for the "needs income" dashed slot. */
    score: number | null;
    /** Effective weight after redistribution. Always rendered. */
    weightPct?: number;
    /** Thin data: the number is a read, not a measurement. Dims bar + value. */
    estimate?: boolean;
    /**
     * Score v2: the evidence behind the points, one sentence per line under
     * the bar ("Overdrawn on 4 of 31 days"). Already localised and formatted.
     */
    lines?: string[];
}

export interface PillarStackProps {
    pillars: Pillar[];
    /** Section header. Defaults to "What went into it". */
    title?: string;
    /** The FREE pill. Off in-app, where everything on screen is already paid for. */
    showFreeBadge?: boolean;
    /** Explains the redistribution. Rendered inside the dashed null slot. */
    nullNote?: string | null;
    /** Tap target on the null slot ("Add your monthly income"). */
    nullCtaLabel?: string | null;
    onNullCtaPress?: () => void;
    /** Caveat under a rule at the foot of the card (thin data, 1e). */
    footnote?: string | null;
    /** Money Scan opts into the band ramp; onboarding stays emerald. */
    colorMode?: 'mono' | 'band';
    /**
     * Score v2: why a hard cap is holding the number down ("Why it can't go
     * higher" and one sentence per cap). Rendered first, above the pillars.
     */
    capsTitle?: string | null;
    capLines?: string[];
}

const PillarRow = memo(function PillarRow({
    pillar,
    colorMode,
}: {
    pillar: Pillar;
    colorMode: 'mono' | 'band';
}) {
    const value = Math.max(0, Math.min(100, pillar.score ?? 0));
    return (
        <View style={styles.row}>
            <View style={styles.rowTop}>
                <View style={styles.rowLabelGroup}>
                    <Text style={styles.rowLabel} numberOfLines={2}>
                        {pillar.label}
                    </Text>
                    {pillar.weightPct != null && (
                        <Text style={styles.rowWeight}>{`${pillar.weightPct}%`}</Text>
                    )}
                </View>
                <Text style={[styles.rowValue, pillar.estimate && styles.rowValueEstimate]}>
                    {pillar.detail}
                </Text>
            </View>
            <View style={styles.track}>
                <View
                    style={[
                        styles.fill,
                        {
                            // Floor of 3% so a zero-scoring pillar still reads as
                            // a bar at zero rather than an empty track.
                            width: `${Math.max(3, value)}%`,
                            backgroundColor:
                                colorMode === 'band' ? pillarColor(value) : SCORE_EMERALD_FILL,
                            opacity: pillar.estimate ? 0.45 : 1,
                        },
                    ]}
                />
            </View>
            {pillar.lines && pillar.lines.length > 0 ? (
                <View style={styles.evidence}>
                    {pillar.lines.map((line, idx) => (
                        <Text key={`${idx}-${line}`} style={styles.evidenceLine}>
                            {line}
                        </Text>
                    ))}
                </View>
            ) : null}
        </View>
    );
});

export const PillarStack = memo(function PillarStack({
    pillars,
    title,
    showFreeBadge = false,
    nullNote,
    nullCtaLabel,
    onNullCtaPress,
    footnote,
    colorMode = 'mono',
    capsTitle,
    capLines,
}: PillarStackProps) {
    if (pillars.length === 0) return null;
    const measured = pillars.filter((p) => p.score != null);
    const missing = pillars.find((p) => p.score == null) ?? null;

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

            {capLines && capLines.length > 0 ? (
                <View style={styles.caps}>
                    {capsTitle ? <Text style={styles.capsTitle}>{capsTitle}</Text> : null}
                    {capLines.map((line, idx) => (
                        <Text key={`${idx}-${line}`} style={styles.capLine}>
                            {line}
                        </Text>
                    ))}
                </View>
            ) : null}

            {measured.map((pillar, idx) => (
                <PillarRow key={`${pillar.label}-${idx}`} pillar={pillar} colorMode={colorMode} />
            ))}

            {missing && (
                <View style={styles.nullSlot}>
                    <View style={styles.nullTop}>
                        <Text style={styles.nullLabel}>{missing.label}</Text>
                        <Text style={styles.nullValue}>{translateUiString('no income found')}</Text>
                    </View>
                    {nullNote ? <Text style={styles.nullNote}>{nullNote}</Text> : null}
                    {nullCtaLabel && onNullCtaPress ? (
                        <Pressable
                            style={({ pressed }) => [styles.nullCta, pressed && styles.pressed]}
                            onPress={onNullCtaPress}
                            accessibilityRole="button"
                            accessibilityLabel={nullCtaLabel}
                        >
                            <Plus size={15} color={SCORE_EMERALD_MARK} />
                            <Text style={styles.nullCtaText}>{nullCtaLabel}</Text>
                        </Pressable>
                    ) : null}
                </View>
            )}

            {footnote ? (
                <View style={styles.footnoteRow}>
                    <Info size={14} color={SCORE_TEXT_MUTED} style={{ marginTop: 1 }} />
                    <Text style={styles.footnoteText}>{footnote}</Text>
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
        borderRadius: 18,
        padding: 18,
        gap: 18,
        width: '100%',
    },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    headerTitle: {
        flex: 1,
        fontFamily: 'Inter_700Bold',
        fontSize: 11,
        letterSpacing: 0.9,
        color: SCORE_TEXT_SECONDARY,
    },
    freePill: {
        backgroundColor: SCORE_EMERALD_PILL,
        borderRadius: 999,
        paddingVertical: 3,
        paddingHorizontal: 8,
    },
    freePillText: {
        fontFamily: 'Inter_800ExtraBold',
        fontSize: 9,
        letterSpacing: 0.7,
        color: SCORE_EMERALD_MARK,
    },
    row: { gap: 9 },
    evidence: { gap: 3 },
    evidenceLine: {
        fontFamily: 'Inter_400Regular',
        fontSize: 12,
        lineHeight: 17,
        color: SCORE_TEXT_SECONDARY,
    },
    caps: {
        gap: 6,
        borderRadius: 14,
        backgroundColor: SCORE_SUBTLE_FILL,
        borderWidth: 1,
        borderColor: SCORE_HAIRLINE,
        padding: 14,
    },
    capsTitle: {
        fontFamily: 'Inter_700Bold',
        fontSize: 12.5,
        letterSpacing: -0.1,
        color: SCORE_AMBER_MARK,
    },
    capLine: {
        fontFamily: 'Inter_500Medium',
        fontSize: 13,
        lineHeight: 18,
        color: SCORE_TEXT_PRIMARY,
    },
    rowTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 },
    rowLabelGroup: { flexShrink: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
    rowLabel: {
        flexShrink: 1,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 13.5,
        letterSpacing: -0.1,
        color: SCORE_TEXT_PRIMARY,
    },
    rowWeight: {
        fontFamily: 'JetBrainsMono_500Medium',
        fontSize: 10,
        color: SCORE_TEXT_MUTED,
    },
    rowValue: {
        flexShrink: 1,
        fontFamily: 'JetBrainsMono_700Bold',
        fontSize: 11.5,
        letterSpacing: -0.2,
        color: SCORE_TEXT_PRIMARY,
        textAlign: 'right',
    },
    rowValueEstimate: { color: SCORE_TEXT_SECONDARY },
    track: { height: 6, borderRadius: 3, backgroundColor: SCORE_TRACK, overflow: 'hidden' },
    fill: { height: 6, borderRadius: 3 },
    nullSlot: {
        gap: 10,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: 'rgba(148,163,184,0.28)',
        borderRadius: 14,
        padding: 14,
    },
    nullTop: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10 },
    nullLabel: {
        flexShrink: 1,
        fontFamily: 'Inter_600SemiBold',
        fontSize: 13.5,
        letterSpacing: -0.1,
        color: SCORE_TEXT_SECONDARY,
    },
    nullValue: {
        fontFamily: 'JetBrainsMono_700Bold',
        fontSize: 11.5,
        color: SCORE_TEXT_MUTED,
    },
    nullNote: {
        fontFamily: 'Inter_400Regular',
        fontSize: 12,
        lineHeight: 17,
        color: SCORE_TEXT_MUTED,
    },
    nullCta: {
        marginTop: 2,
        height: 40,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: SCORE_EMERALD_PILL,
        borderRadius: 14,
    },
    nullCtaText: {
        fontFamily: 'Inter_700Bold',
        fontSize: 13,
        letterSpacing: -0.1,
        color: SCORE_EMERALD_MARK,
    },
    pressed: { opacity: 0.7 },
    footnoteRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        borderTopWidth: 1,
        borderTopColor: SCORE_HAIRLINE,
        paddingTop: 14,
    },
    footnoteText: {
        flex: 1,
        fontFamily: 'Inter_400Regular',
        fontSize: 12,
        lineHeight: 17,
        color: SCORE_TEXT_MUTED,
    },
});

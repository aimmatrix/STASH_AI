// components/onboarding/steps/OnboardingScoreIntroStep.tsx
//
// The opening hook (item 7, 2026-08-27): a locked Money Score shown as the
// SECOND screen, so the questions that follow read as "unlocking my score"
// rather than a form. Same visual language as OnboardingScoreTeaseStep and
// the same honesty rule — NO digits, ever: the real score is computed from
// the post-auth statement scan, and a teased number would be a lie the
// results screen then contradicts. Not a file picker — just the promise.
//
// No network, no auth — must render in airplane mode (phase A rule).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Lock } from 'lucide-react-native';
import { Text } from '../../Text';
import { accent, border, surface, text as textToken } from '../../../constants/designTokens';

const RING = 160;
const R = 69;
const C = 2 * Math.PI * R;

const MEASURES: { label: string; detail: string; color: string }[] = [
    { label: 'Spending', detail: 'How your money actually leaves', color: '#10B981' },
    { label: 'Bills', detail: 'What subscriptions quietly take', color: '#F59E0B' },
    { label: 'Saving', detail: 'What you keep for future you', color: '#3B82F6' },
];

export function OnboardingScoreIntroStep() {
    return (
        <View style={styles.wrap}>
            <View style={styles.ringWrap}>
                <Svg width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} style={styles.ringSvg}>
                    <Circle
                        cx={RING / 2}
                        cy={RING / 2}
                        r={R}
                        fill="none"
                        stroke="rgba(148,163,184,0.12)"
                        strokeWidth={10}
                    />
                    <Circle
                        cx={RING / 2}
                        cy={RING / 2}
                        r={R}
                        fill="none"
                        stroke={accent.base}
                        strokeWidth={10}
                        strokeLinecap="round"
                        strokeDasharray={`${C}`}
                        strokeDashoffset={C * 0.32}
                        opacity={0.85}
                    />
                </Svg>
                <View style={styles.ringCenter}>
                    <View style={styles.lockBadge}>
                        <Lock size={20} color={accent.light} strokeWidth={2.2} />
                    </View>
                </View>
            </View>

            <View style={styles.measureList}>
                {MEASURES.map(m => (
                    <View key={m.label} style={styles.measureRow}>
                        <View style={[styles.measureDot, { backgroundColor: m.color }]} />
                        <Text style={styles.measureLabel}>{m.label}</Text>
                        <Text style={styles.measureDetail}>{m.detail}</Text>
                    </View>
                ))}
            </View>

            <View style={styles.footnoteWrap}>
                <Text style={styles.footnote}>
                    A few questions is all it takes.
                </Text>
                {/* Reason-giving up front (Cleo pattern, 2026-09-01): honest —
                    phase A is offline by contract, nothing is sent anywhere. */}
                <Text style={styles.footnote}>
                    Answer freely — nothing leaves this phone until you choose to save.
                </Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        alignItems: 'center',
        gap: 22,
        paddingTop: 12,
    },
    ringWrap: {
        width: RING,
        height: RING,
    },
    ringSvg: {
        transform: [{ rotate: '-90deg' }],
    },
    ringCenter: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
    },
    lockBadge: {
        width: 48,
        height: 48,
        borderRadius: 999,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.accentStrong,
        alignItems: 'center',
        justifyContent: 'center',
    },
    measureList: {
        alignSelf: 'stretch',
        gap: 10,
    },
    measureRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    measureDot: {
        width: 7,
        height: 7,
        borderRadius: 999,
    },
    measureLabel: {
        fontSize: 13.5,
        fontWeight: '600',
        color: textToken.primary,
    },
    measureDetail: {
        flex: 1,
        fontSize: 12,
        color: textToken.secondary,
        textAlign: 'right',
    },
    footnoteWrap: {
        gap: 4,
        paddingHorizontal: 12,
    },
    footnote: {
        fontSize: 12.5,
        lineHeight: 18,
        color: textToken.muted,
        textAlign: 'center',
    },
});

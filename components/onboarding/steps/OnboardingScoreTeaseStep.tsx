// components/onboarding/steps/OnboardingScoreTeaseStep.tsx
//
// The pre-wall activation hook (canvas 2026-08-27): a locked Money Score.
// Deliberately shows NO digits — the real score is computed from the
// statement scan after the wall, and teasing a made-up number would be a
// lie the results screen then contradicts. The ring + lock promise the
// artifact; the smart-import step delivers it.
//
// No network, no auth — must render in airplane mode (phase A rule).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Lock } from 'lucide-react-native';
import { Text } from '../../Text';
import { accent, border, surface, text as textToken } from '../../../constants/designTokens';

const RING = 180;
const R = 78;
const C = 2 * Math.PI * R;

const PILLARS: { label: string; color: string }[] = [
    { label: 'Spending', color: '#10B981' },
    { label: 'Bills', color: '#F59E0B' },
    { label: 'Saving', color: '#3B82F6' },
];

export function OnboardingScoreTeaseStep() {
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
                        strokeWidth={11}
                    />
                    <Circle
                        cx={RING / 2}
                        cy={RING / 2}
                        r={R}
                        fill="none"
                        stroke={accent.base}
                        strokeWidth={11}
                        strokeLinecap="round"
                        strokeDasharray={`${C}`}
                        strokeDashoffset={C * 0.32}
                        opacity={0.85}
                    />
                </Svg>
                <View style={styles.ringCenter}>
                    <View style={styles.lockBadge}>
                        <Lock size={22} color={accent.light} strokeWidth={2.2} />
                    </View>
                </View>
            </View>

            <View style={styles.pillarRow}>
                {PILLARS.map(p => (
                    <View key={p.label} style={styles.pillarChip}>
                        <View style={[styles.pillarDot, { backgroundColor: p.color }]} />
                        <Text style={styles.pillarText}>{p.label}</Text>
                    </View>
                ))}
            </View>

            <Text style={styles.footnote}>
                One step left — save your plan to unlock it.
            </Text>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        alignItems: 'center',
        gap: 22,
        paddingTop: 18,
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
        width: 52,
        height: 52,
        borderRadius: 999,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.accentStrong,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pillarRow: {
        flexDirection: 'row',
        gap: 8,
        justifyContent: 'center',
    },
    pillarChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 6,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    pillarDot: {
        width: 6,
        height: 6,
        borderRadius: 999,
    },
    pillarText: {
        fontSize: 12,
        fontWeight: '500',
        color: textToken.secondary,
    },
    footnote: {
        fontSize: 12.5,
        lineHeight: 18,
        color: textToken.muted,
        textAlign: 'center',
    },
});

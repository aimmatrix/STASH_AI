// components/onboarding/steps/OnboardingRevealCrunch.tsx
//
// The "labor illusion" beat before the reveal (Cal AI-style, adopted
// 2026-09-01): a ~2.5s staged checklist + percentage counter that makes the
// on-device forecast feel computed rather than instant, so the number that
// follows reads as earned. Purely theatrical pacing — the preview is already
// built by the time this mounts; every listed stage is something
// lib/onboardingPreview genuinely does, so the checklist never lies about
// the work.
//
// No network, no auth — must render in airplane mode (phase A rule). Runs
// only on FORWARD entry to the reveal step; back-navigation skips it.

import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Check } from 'lucide-react-native';
import { Text } from '../../Text';
import { accent, border, moneyFont, surface, text as textToken, radius } from '../../../constants/designTokens';

const STAGES: string[] = [
    'Reading your income',
    'Mapping rent and bills',
    'Running your dates forward',
    'Drawing your forecast',
];

const STAGE_MS = 560;      // one stage completes this often
const FINISH_HOLD_MS = 380; // pause on the fully-checked list before the reveal

interface Props {
    /** Fired once the staged checklist has fully played out. */
    onDone: () => void;
}

export function OnboardingRevealCrunch({ onDone }: Props) {
    // How many stages are complete (0..STAGES.length).
    const [stage, setStage] = useState(0);
    const [percent, setPercent] = useState(0);
    const doneRef = useRef(false);

    useEffect(() => {
        const totalMs = STAGES.length * STAGE_MS + FINISH_HOLD_MS;
        const startedAt = Date.now();

        // Percentage counter — linear over the whole run. Driven by wall
        // clock, not tick count, so a dropped frame never stalls it at 97%.
        const percentTimer = setInterval(() => {
            const p = Math.min(100, Math.round(((Date.now() - startedAt) / totalMs) * 100));
            setPercent(p);
        }, 50);

        const stageTimers = STAGES.map((_, i) =>
            setTimeout(() => {
                setStage(i + 1);
                void Haptics.selectionAsync().catch(() => {});
            }, (i + 1) * STAGE_MS),
        );

        const finishTimer = setTimeout(() => {
            if (doneRef.current) return;
            doneRef.current = true;
            setPercent(100);
            onDone();
        }, totalMs);

        return () => {
            clearInterval(percentTimer);
            stageTimers.forEach(clearTimeout);
            clearTimeout(finishTimer);
        };
        // Intentionally mount-only: the run never restarts mid-flight.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <View style={styles.wrap}>
            <Text style={styles.percent} translate={false}>{percent}%</Text>
            <View style={styles.barBg}>
                <View style={[styles.barFill, { width: `${percent}%` }]} />
            </View>

            <View style={styles.list}>
                {STAGES.map((label, i) => {
                    const done = stage > i;
                    const active = stage === i;
                    return (
                        <Animated.View
                            key={label}
                            entering={FadeInDown.delay(i * 90).duration(260)}
                            style={[styles.row, done && styles.rowDone]}
                        >
                            <View style={[styles.tick, done && styles.tickDone]}>
                                {done ? <Check size={12} color="#0B1220" strokeWidth={3} /> : null}
                            </View>
                            <Text style={[styles.rowText, (done || active) && styles.rowTextActive]}>
                                {label}
                            </Text>
                        </Animated.View>
                    );
                })}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        alignItems: 'center',
        gap: 18,
        paddingTop: 28,
    },
    percent: {
        fontFamily: moneyFont,
        fontSize: 56,
        lineHeight: 62,
        letterSpacing: -1,
        color: textToken.bright,
    },
    barBg: {
        alignSelf: 'stretch',
        height: 6,
        borderRadius: 3,
        backgroundColor: 'rgba(148,163,184,0.16)',
        overflow: 'hidden',
    },
    barFill: {
        height: '100%',
        borderRadius: 3,
        backgroundColor: accent.base,
    },
    list: {
        alignSelf: 'stretch',
        gap: 10,
        marginTop: 8,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 13,
        borderRadius: radius.control,
        backgroundColor: surface.subtle,
        borderWidth: 1,
        borderColor: border.hairline,
    },
    rowDone: {
        borderColor: border.accentStrong,
    },
    tick: {
        width: 20,
        height: 20,
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: 'rgba(148,163,184,0.4)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    tickDone: {
        backgroundColor: accent.base,
        borderColor: accent.base,
    },
    rowText: {
        fontSize: 14,
        fontWeight: '500',
        color: textToken.muted,
    },
    rowTextActive: {
        color: textToken.primary,
    },
});

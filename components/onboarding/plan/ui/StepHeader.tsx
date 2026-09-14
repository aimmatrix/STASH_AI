// components/onboarding/plan/ui/StepHeader.tsx
//
// Back button on the left, "N of 3" plus three progress bars on the right.
//
// Every screen after Welcome gets its own back button — a recurring regression
// in this app is a pushed screen that relies on a navigator header it does not
// have. Back never clears an input; the flow owns the draft.

import { ChevronLeft } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import {
    accent,
    surface,
    text as textToken,
    type as typeToken,
} from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { Text } from '../../../Text';
import { tf } from './format';
import { useReducedMotion } from './useReducedMotion';

/** How long the bar for the step you just reached takes to fill. */
const BAR_FILL_MS = 420;
const BAR_WIDTH = 18;

export interface StepHeaderProps {
    onBack: () => void;
    /** 1, 2 or 3 — omit on the reveal and save screens, which show back only. */
    step?: 1 | 2 | 3;
    /** Optional trailing control (the locale chip on Welcome). */
    trailing?: React.ReactNode;
}

export function StepHeader({ onBack, step, trailing }: StepHeaderProps) {
    return (
        <View style={styles.row}>
            <Pressable
                style={styles.iconButton}
                onPress={onBack}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Back"
            >
                <ChevronLeft size={20} color={textToken.primary} />
            </Pressable>

            {step ? (
                <View style={styles.progress}>
                    <Text style={styles.stepLabel} translate={false}>
                        {tf('{step} of 3', { '{step}': String(step) })}
                    </Text>
                    <View style={styles.bars}>
                        {[1, 2, 3].map((n) => (
                            <Bar key={n} filled={n <= step} animate={n === step} />
                        ))}
                    </View>
                </View>
            ) : null}

            {trailing}
        </View>
    );
}

/**
 * One progress bar. Steps already behind you are simply full; the step you have
 * just arrived at fills left to right, so the header answers "did that count?"
 * without a number changing.
 */
function Bar({ filled, animate }: { filled: boolean; animate: boolean }) {
    const reduceMotion = useReducedMotion();
    const grow = useSharedValue(filled && !animate ? 1 : 0);

    React.useEffect(() => {
        if (!filled) { grow.value = 0; return; }
        if (reduceMotion || !animate) { grow.value = 1; return; }
        grow.value = withTiming(1, { duration: BAR_FILL_MS });
    }, [filled, animate, reduceMotion, grow]);

    const fillStyle = useAnimatedStyle(() => ({ width: grow.value * BAR_WIDTH }));

    return (
        <View style={styles.bar}>
            <Animated.View style={[styles.barFill, fillStyle]} />
        </View>
    );
}

const styles = StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        height: 44,
        paddingHorizontal: 24,
    },
    iconButton: {
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: surface.subtle,
    },
    progress: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    stepLabel: { ...typeToken.label, color: textToken.muted },
    bars: { flexDirection: 'row', gap: 4 },
    bar: {
        width: BAR_WIDTH,
        height: 3,
        borderRadius: 2,
        backgroundColor: 'rgba(148,163,184,0.18)',
        overflow: 'hidden',
    },
    barFill: { height: 3, borderRadius: 2, backgroundColor: accent.base },
});

export default StepHeader;

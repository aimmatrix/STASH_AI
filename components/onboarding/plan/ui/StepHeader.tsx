// components/onboarding/plan/ui/StepHeader.tsx
//
// Back button on the left, three progress bars on the right.
//
// The bars are the whole indicator: three segments with one lit read as "one
// of three" without a caption, so the "N of 3" text is only the screen
// reader's label now.
//
// Every screen after Welcome gets its own back button — a recurring regression
// in this app is a pushed screen that relies on a navigator header it does not
// have. Back never clears an input; the flow owns the draft.

import { ChevronLeft, ChevronRight } from 'lucide-react-native';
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
} from '../../../../constants/designTokens';
import { Pressable } from '../../../Pressable';
import { tf } from './format';
import { useIsRtl } from './useIsRtl';
import { useReducedMotion } from './useReducedMotion';

/** How long the bar for the step you just reached takes to fill. */
const BAR_FILL_MS = 420;
const BAR_WIDTH = 20;
const BAR_HEIGHT = 4;

export interface StepHeaderProps {
    onBack: () => void;
    /** 1, 2 or 3 — omit on the reveal and save screens, which show back only. */
    step?: 1 | 2 | 3;
    /** Optional trailing control (the locale chip on Welcome). */
    trailing?: React.ReactNode;
}

export function StepHeader({ onBack, step, trailing }: StepHeaderProps) {
    // RTL: Back sits on the right, pointing right, and the bars fill from the right
    // (the app does not force-mirror, so the row does it here, as StageHeader does).
    const isRtl = useIsRtl();
    const Back = isRtl ? ChevronRight : ChevronLeft;
    return (
        <View style={[styles.row, isRtl && styles.reverse]}>
            <Pressable
                style={styles.iconButton}
                onPress={onBack}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Back"
            >
                <Back size={20} color={textToken.primary} />
            </Pressable>

            {step ? (
                <View
                    style={[styles.bars, isRtl && styles.reverse]}
                    accessible
                    accessibilityLabel={tf('{step} of 3', { '{step}': String(step) })}
                >
                    {[1, 2, 3].map((n) => (
                        <Bar key={n} filled={n <= step} animate={n === step} rtl={isRtl} />
                    ))}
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
function Bar({ filled, animate, rtl }: { filled: boolean; animate: boolean; rtl: boolean }) {
    const reduceMotion = useReducedMotion();
    const grow = useSharedValue(filled && !animate ? 1 : 0);

    React.useEffect(() => {
        if (!filled) { grow.value = 0; return; }
        if (reduceMotion || !animate) { grow.value = 1; return; }
        grow.value = withTiming(1, { duration: BAR_FILL_MS });
    }, [filled, animate, reduceMotion, grow]);

    const fillStyle = useAnimatedStyle(() => ({ width: grow.value * BAR_WIDTH }));

    return (
        <View style={[styles.bar, rtl && styles.reverse]}>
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
    bars: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    reverse: { flexDirection: 'row-reverse' },
    bar: {
        width: BAR_WIDTH,
        height: BAR_HEIGHT,
        borderRadius: BAR_HEIGHT / 2,
        backgroundColor: 'rgba(148,163,184,0.18)',
        overflow: 'hidden',
    },
    barFill: { height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2, backgroundColor: accent.base },
});

export default StepHeader;

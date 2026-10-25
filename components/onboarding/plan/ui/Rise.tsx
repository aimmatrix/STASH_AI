// components/onboarding/plan/ui/Rise.tsx
//
// The one entrance animation the plan flow uses: 240ms fade from 10px below,
// staggered down the screen in reading order. It started life inside
// RevealScreen; every screen uses it now, so it lives here and nowhere else.
//
// Two rules it exists to hold:
//  · Reduce Motion is respected by starting AND staying at the final state —
//    never by playing a shorter version.
//  · It animates opacity and translateY only. No shadow, no scale on anything
//    that could contain a TextInput (an ancestor shadow toggle drops the iOS
//    keyboard — the "frozen budget editor" regression).

import React from 'react';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withTiming,
} from 'react-native-reanimated';
import { RISE_MS, STAGGER_MS } from './motion';
import { useReducedMotion } from './useReducedMotion';

// The numbers live in ./motion with the rest of the journey's timing. Re-exported
// under the names callers already import; the values are unchanged.
export { RISE_MS };
/** Gap between one block and the next, down the screen. */
export const RISE_STEP_MS = STAGGER_MS;

/** `delay` for the nth block on a screen, counting from 0. */
export function riseDelay(index: number): number {
    return index * RISE_STEP_MS;
}

export interface RiseProps {
    children: React.ReactNode;
    /** Milliseconds to wait before starting. Use `riseDelay(n)`. */
    delay?: number;
    /** Passed through to the animated wrapper — layout only, never shadows. */
    style?: React.ComponentProps<typeof Animated.View>['style'];
}

/** 240ms fade-and-lift, skipped entirely under Reduce Motion. */
export function Rise({ children, delay = 0, style }: RiseProps) {
    const reduceMotion = useReducedMotion();
    const progress = useSharedValue(reduceMotion ? 1 : 0);

    React.useEffect(() => {
        if (reduceMotion) { progress.value = 1; return; }
        progress.value = withDelay(delay, withTiming(1, { duration: RISE_MS }));
    }, [reduceMotion, delay, progress]);

    const animatedStyle = useAnimatedStyle(() => ({
        opacity: progress.value,
        transform: [{ translateY: (1 - progress.value) * 10 }],
    }));

    return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

export default Rise;

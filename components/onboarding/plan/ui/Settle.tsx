// components/onboarding/plan/ui/Settle.tsx
//
// The hero number's one entrance: it fades in while lifting 12px into place over
// 320ms on the journey's easing. Used by the Welcome example and the plan
// reveal, so the figure arrives the same way on both. No count-up: the number
// is the number from the first frame it is readable.
//
// Same two rules as Rise: Reduce Motion starts AND stays at the final state,
// and it only moves opacity and translateY, so it is safe around anything
// except a TextInput that must keep the keyboard (never wrap one).

import React from 'react';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withTiming,
} from 'react-native-reanimated';
import { EASE, SETTLE_MS } from './motion';
import { useReducedMotion } from './useReducedMotion';

export interface SettleProps {
    children: React.ReactNode;
    /** False draws the settled state at once (Back, edits, returning from Save). */
    play?: boolean;
    /** Milliseconds to wait before starting. */
    delay?: number;
    /** Layout only, never shadows. */
    style?: React.ComponentProps<typeof Animated.View>['style'];
}

/** 320ms fade-and-lift, skipped entirely under Reduce Motion or when `play` is false. */
export function Settle({ children, play = true, delay = 0, style }: SettleProps) {
    const reduceMotion = useReducedMotion();
    const still = !play || reduceMotion;
    const progress = useSharedValue(still ? 1 : 0);

    React.useEffect(() => {
        if (still) { progress.value = 1; return; }
        progress.value = withDelay(delay, withTiming(1, { duration: SETTLE_MS, easing: EASE }));
    }, [still, delay, progress]);

    const animatedStyle = useAnimatedStyle(() => ({
        opacity: progress.value,
        transform: [{ translateY: (1 - progress.value) * 12 }],
    }));

    return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

export default Settle;

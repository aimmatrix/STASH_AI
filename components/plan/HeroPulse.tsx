// components/plan/HeroPulse.tsx
//
// The day-1 aha's second half (BUILD-SPEC H4): when the person's first saved
// scan or expense has just moved their daily number, Home's hero pulses once on
// the way back, so the change is seen as well as read.
//
// A 2.5% scale up (160 ms) and back (260 ms) on the journey's easing, once per
// mount, on `pulse` turning true. Reduce Motion: no pulse at all. Nothing in the
// hero is a text input, so a transform here is safe (the Fabric rule is about
// TextInput ancestors); it is identity the rest of the time.

import React, { useEffect, useRef } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { EASE } from '../onboarding/plan/ui/motion';
import { useReducedMotion } from '../onboarding/plan/ui/useReducedMotion';

export const HERO_PULSE_SCALE = 1.025;
export const HERO_PULSE_UP_MS = 160;
export const HERO_PULSE_DOWN_MS = 260;

export function HeroPulse({ pulse, children }: { pulse: boolean; children: React.ReactNode }) {
    const reduceMotion = useReducedMotion();
    const scale = useSharedValue(1);
    const played = useRef(false);

    useEffect(() => {
        if (!pulse || played.current) return;
        played.current = true; // once per mount, with or without motion
        if (reduceMotion) return;
        scale.value = withSequence(
            withTiming(HERO_PULSE_SCALE, { duration: HERO_PULSE_UP_MS, easing: EASE }),
            withTiming(1, { duration: HERO_PULSE_DOWN_MS, easing: EASE }),
        );
    }, [pulse, reduceMotion, scale]);

    const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
    return <Animated.View style={style} testID="home-hero-pulse">{children}</Animated.View>;
}

export default HeroPulse;

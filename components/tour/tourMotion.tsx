// components/tour/tourMotion.tsx
//
// The motion the swipe tour's artwork is built from. One timeline per slide:
// a shared value that runs 0 → TIMELINE_MS each time the slide becomes active
// and rests at 0 while it is off screen, so swiping back replays it. Every
// element reads the timeline through <Reveal>, which fades/lifts/pops it in at
// its own start time.
//
// Reduce Motion follows components/onboarding/plan/ui/Rise.tsx: the timeline
// STARTS AND STAYS at its end, so everything is already in its final place and
// nothing loops. It never plays a shorter version.

import React, { useEffect } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
    Easing,
    Extrapolation,
    cancelAnimation,
    interpolate,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';

/** Long enough for the slowest element on any slide to land. */
export const TIMELINE_MS = 3400;

/** 0 → TIMELINE_MS while `active`; 0 while off screen; TIMELINE_MS under Reduce Motion. */
export function useTimeline(active: boolean, reduceMotion: boolean): SharedValue<number> {
    const t = useSharedValue(reduceMotion ? TIMELINE_MS : 0);
    useEffect(() => {
        cancelAnimation(t);
        if (reduceMotion) { t.value = TIMELINE_MS; return; }
        t.value = 0;
        if (active) t.value = withTiming(TIMELINE_MS, { duration: TIMELINE_MS, easing: Easing.linear });
    }, [active, reduceMotion, t]);
    return t;
}

/** 0 → 1 on repeat while `active`; parked at 0 otherwise and under Reduce Motion. */
export function useLoop(active: boolean, reduceMotion: boolean, ms: number): SharedValue<number> {
    const v = useSharedValue(0);
    useEffect(() => {
        cancelAnimation(v);
        v.value = 0;
        if (active && !reduceMotion) {
            v.value = withRepeat(withTiming(1, { duration: ms, easing: Easing.linear }), -1, false);
        }
        return () => cancelAnimation(v);
    }, [active, reduceMotion, ms, v]);
    return v;
}

export type RevealKind = 'rise' | 'pop' | 'drop' | 'fade';

interface RevealProps {
    t: SharedValue<number>;
    /** Milliseconds into the timeline when this element starts. */
    at: number;
    /** How long it takes to arrive. */
    dur?: number;
    kind?: RevealKind;
    style?: StyleProp<ViewStyle>;
    children?: React.ReactNode;
}

/** Fades in with a lift (rise), a spring-ish scale (pop) or a drop from above. */
export function Reveal({ t, at, dur = 480, kind = 'rise', style, children }: RevealProps) {
    const animated = useAnimatedStyle(() => {
        const p = interpolate(t.value, [at, at + dur], [0, 1], Extrapolation.CLAMP);
        const eased = 1 - (1 - p) * (1 - p) * (1 - p);
        if (kind === 'pop') {
            // Overshoots to 1.06 around 70% then settles at 1.
            const s = interpolate(p, [0, 0.7, 1], [0.6, 1.06, 1], Extrapolation.CLAMP);
            return { opacity: Math.min(1, p * 1.6), transform: [{ scale: s }] };
        }
        if (kind === 'drop') {
            const y = interpolate(p, [0, 0.65, 1], [-36, 4, 0], Extrapolation.CLAMP);
            return { opacity: Math.min(1, p * 1.8), transform: [{ translateY: y }] };
        }
        if (kind === 'fade') return { opacity: eased };
        return { opacity: eased, transform: [{ translateY: (1 - eased) * 16 }] };
    });
    return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}

interface GrowProps {
    t: SharedValue<number>;
    at: number;
    dur?: number;
    /** Final fill, 0..1. */
    to?: number;
    style?: StyleProp<ViewStyle>;
}

/** A bar fill that grows from the left edge: width is a share of its parent. */
export function Grow({ t, at, dur = 1200, to = 1, style }: GrowProps) {
    const animated = useAnimatedStyle(() => {
        const p = interpolate(t.value, [at, at + dur], [0, 1], Extrapolation.CLAMP);
        const eased = 1 - (1 - p) * (1 - p) * (1 - p);
        return { width: `${eased * to * 100}%` };
    });
    return <Animated.View style={[style, animated]} />;
}

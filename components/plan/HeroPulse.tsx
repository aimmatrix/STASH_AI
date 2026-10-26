// components/plan/HeroPulse.tsx
//
// The day-1 aha's second half (BUILD-SPEC H4): when the person's first saved
// scan or expense has just moved their daily number, the NUMBER (Home's ring
// and the figure inside it) pulses once on the way back, so the change is seen
// as well as read.
//
// A 2.5% scale up (160 ms) and back (260 ms) on the journey's easing, once per
// mount of the screen that calls useHeroPulse, on `pulse` turning true. Reduce
// Motion: no pulse at all. Nothing in the ring is a text input, so a transform
// here is safe (the Fabric rule is about TextInput ancestors); it is identity
// the rest of the time.
//
// Split in two on purpose. Home owns the hook (so "once" survives the ring being
// remounted by a loading or paging state) and hands the animated style to
// BalanceHeader, which puts HeroPulseView around the RING only. The first-use
// card is drawn in the same hero (BalanceHeader's `belowRing` slot, directly under
// the number) but is not a child of the pulsing view, so only the number scales:
// the card, its buttons and the rows below stay still (__tests__/homeFirstUseJourney.test.tsx).

import React, { useEffect, useRef } from 'react';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { EASE } from '../onboarding/plan/ui/motion';
import { useReducedMotion } from '../onboarding/plan/ui/useReducedMotion';

export const HERO_PULSE_SCALE = 1.025;
export const HERO_PULSE_UP_MS = 160;
export const HERO_PULSE_DOWN_MS = 260;

/** The animated style useHeroPulse returns (a reanimated style, applied by HeroPulseView). */
export type HeroPulseStyle = React.ComponentProps<typeof Animated.View>['style'];

/** Plays the pulse once, when `pulse` first turns true. Returns the style for HeroPulseView. */
export function useHeroPulse(pulse: boolean): HeroPulseStyle {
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

    return useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
}

/** The view that scales: put the number in it, and nothing else that should stay still. */
export function HeroPulseView({ style, children }: { style: HeroPulseStyle; children: React.ReactNode }) {
    return <Animated.View style={style} testID="home-hero-pulse">{children}</Animated.View>;
}

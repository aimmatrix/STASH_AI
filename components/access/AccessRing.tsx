// components/access/AccessRing.tsx
//
// The two rings of the free-Pro story, both react-native-svg:
//
//  · AccessProgressRing — 20px, on the Home "Free Pro until" line. A track and
//    an arc showing the share of the free days still ahead. It replaces the
//    green dot, which read as an "online" status rather than time.
//  · AccessStartingRing — 72px, on the start notice while the free Pro is being
//    started: a quarter arc turning round the ring (800ms linear loop) instead
//    of a bare spinner. When the start succeeds the arc completes the circle in
//    200ms and the notice swaps in the drawn check.
//
// Reduce Motion (the journey's useReducedMotion): start AND stay at the final
// state — the progress arc at its share, the starting ring a complete circle,
// nothing turning. Never a shorter animation.

import React, { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedProps,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';
import { accent, border, surface } from '../../constants/designTokens';
import { EASE } from '../onboarding/plan/ui/motion';
import { useReducedMotion } from '../onboarding/plan/ui/useReducedMotion';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** How long the Home ring takes to draw its arc on mount. */
export const PROGRESS_RING_MS = 400;
/** One turn of the starting arc. */
export const STARTING_TURN_MS = 800;
/** The arc closing into a full circle once the start has succeeded. */
export const STARTING_COMPLETE_MS = 200;

const circumference = (r: number) => 2 * Math.PI * r;

/* ------------------------------------------------------------ progress */

const PR = { size: 20, r: 8, stroke: 2.5 } as const;

export interface AccessProgressRingProps {
    /** The share of the free days still ahead, 0 to 1. */
    share: number;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}

export function AccessProgressRing({ share, style, testID }: AccessProgressRingProps) {
    const reduceMotion = useReducedMotion();
    const target = Math.min(1, Math.max(0, Number.isFinite(share) ? share : 0));
    const c = circumference(PR.r);
    const progress = useSharedValue(reduceMotion ? target : 0);

    useEffect(() => {
        if (reduceMotion) {
            cancelAnimation(progress);
            progress.value = target;
            return;
        }
        progress.value = withTiming(target, { duration: PROGRESS_RING_MS, easing: EASE });
    }, [reduceMotion, target, progress]);

    const arcProps = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - progress.value) }));
    const mid = PR.size / 2;

    return (
        <View
            style={[styles.progress, style]}
            testID={testID}
            importantForAccessibility="no"
            accessibilityElementsHidden
        >
            <Svg width={PR.size} height={PR.size} viewBox={`0 0 ${PR.size} ${PR.size}`}>
                <Circle cx={mid} cy={mid} r={PR.r} stroke={surface.track} strokeWidth={PR.stroke} fill="none" />
                {/* The arc starts at twelve o'clock and runs clockwise. */}
                <G rotation={-90} origin={`${mid}, ${mid}`}>
                    <AnimatedCircle
                        cx={mid}
                        cy={mid}
                        r={PR.r}
                        stroke={accent.base}
                        strokeWidth={PR.stroke}
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray={[c, c]}
                        animatedProps={arcProps}
                    />
                </G>
            </Svg>
        </View>
    );
}

/* ------------------------------------------------------------ starting */

const SR = { size: 72, r: 34.4, stroke: 3.2 } as const;
const QUARTER = 0.25;

export interface AccessStartingRingProps {
    /** True once the start has succeeded: the arc closes into a full circle. */
    complete?: boolean;
    style?: StyleProp<ViewStyle>;
    testID?: string;
}

export function AccessStartingRing({ complete = false, style, testID }: AccessStartingRingProps) {
    const reduceMotion = useReducedMotion();
    const c = circumference(SR.r);
    const turn = useSharedValue(0);
    // 0.25 while turning, 1 once complete (and always 1 under Reduce Motion).
    const arc = useSharedValue(reduceMotion || complete ? 1 : QUARTER);

    useEffect(() => {
        if (reduceMotion) {
            cancelAnimation(turn);
            turn.value = 0;
            arc.value = 1;
            return;
        }
        turn.value = withRepeat(withTiming(360, { duration: STARTING_TURN_MS, easing: Easing.linear }), -1, false);
        return () => cancelAnimation(turn);
    }, [reduceMotion, turn, arc]);

    useEffect(() => {
        if (reduceMotion) return;
        arc.value = withTiming(complete ? 1 : QUARTER, { duration: STARTING_COMPLETE_MS, easing: EASE });
    }, [complete, reduceMotion, arc]);

    const spinStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
    const arcProps = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - arc.value) }));
    const mid = SR.size / 2;

    return (
        <View style={[styles.starting, style]} testID={testID} importantForAccessibility="no" accessibilityElementsHidden>
            {/* The disc and its hairline are the drawn check's own, so the swap is seamless. */}
            <Svg style={StyleSheet.absoluteFill} width={SR.size} height={SR.size} viewBox={`0 0 ${SR.size} ${SR.size}`}>
                <Circle cx={mid} cy={mid} r={mid} fill={accent.washStrong} />
                <Circle cx={mid} cy={mid} r={mid - 0.75} stroke={border.accent} strokeWidth={1.5} fill="none" />
            </Svg>
            <Animated.View style={[StyleSheet.absoluteFill, spinStyle]}>
                <Svg width={SR.size} height={SR.size} viewBox={`0 0 ${SR.size} ${SR.size}`}>
                    <G rotation={-90} origin={`${mid}, ${mid}`}>
                        <AnimatedCircle
                            cx={mid}
                            cy={mid}
                            r={SR.r}
                            stroke={accent.base}
                            strokeWidth={SR.stroke}
                            strokeLinecap="round"
                            fill="none"
                            strokeDasharray={[c, c]}
                            animatedProps={arcProps}
                        />
                    </G>
                </Svg>
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    progress: { width: PR.size, height: PR.size },
    starting: { width: SR.size, height: SR.size },
});

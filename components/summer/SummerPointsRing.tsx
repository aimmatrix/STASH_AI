// components/summer/SummerPointsRing.tsx
//
// The hero ring on the Summer Challenge hub: today's points over the daily
// cap, with the arc sweeping 0 → value on mount.
//
// ScoreRing is deliberately not reused — it is a 0..100 score with one caption
// line, while this is a raw points/cap pair stacked over a TODAY eyebrow, and
// bending ScoreRing to take three centre lines would make it worse for its
// five existing callers.

import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    useAnimatedProps,
    useReducedMotion,
    useSharedValue,
    withDelay,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { Text } from '../Text';
import { accent, moneyFont, surface, text } from '../../constants/designTokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SIZE = 88;
const STROKE = 8;
const RADIUS = (SIZE - STROKE) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const SWEEP_MS = 750;
/** Beat before the arc moves, so the card is read before it animates. */
const SWEEP_DELAY_MS = 150;

interface Props {
    points: number;
    max: number;
    /** Eyebrow under the fraction. */
    label: string;
}

export function SummerPointsRing({ points, max, label }: Props) {
    const safeMax = Math.max(1, max);
    const fraction = Math.max(0, Math.min(1, points / safeMax));
    // The design counts all three totals up, the ring's included — the numeral
    // climbs with the arc rather than sitting final inside a filling ring.
    const shown = useCountUp(points);
    const progress = useSharedValue(0);
    const reduceMotion = useReducedMotion();

    useEffect(() => {
        if (reduceMotion) {
            progress.value = fraction;
            return;
        }
        progress.value = withDelay(
            SWEEP_DELAY_MS,
            withTiming(fraction, { duration: SWEEP_MS, easing: Easing.bezier(0.3, 1, 0.4, 1) }),
        );
    }, [fraction, progress, reduceMotion]);

    const animatedProps = useAnimatedProps(() => ({
        strokeDashoffset: CIRCUMFERENCE * (1 - progress.value),
    }));

    return (
        <View
            style={styles.wrap}
            accessibilityRole="progressbar"
            accessibilityLabel={`${points} of ${max} points today`}
        >
            <Svg width={SIZE} height={SIZE} style={styles.svg}>
                <Circle
                    cx={SIZE / 2}
                    cy={SIZE / 2}
                    r={RADIUS}
                    fill="none"
                    stroke={surface.track}
                    strokeWidth={STROKE}
                />
                <AnimatedCircle
                    cx={SIZE / 2}
                    cy={SIZE / 2}
                    r={RADIUS}
                    fill="none"
                    stroke={accent.base}
                    strokeWidth={STROKE}
                    strokeLinecap="round"
                    strokeDasharray={CIRCUMFERENCE}
                    animatedProps={animatedProps}
                />
            </Svg>
            <View style={styles.centre} pointerEvents="none">
                <Text style={styles.value}>{shown}</Text>
                <Text style={styles.max}>/ {max}</Text>
                <Text style={styles.label}>{label}</Text>
            </View>
        </View>
    );
}

/**
 * Counts a number up over `duration`, honouring Reduce Motion.
 *
 * Counts from the value it was last showing, not from zero: on mount that is 0
 * (the full sweep the design asks for), but when a task is approved mid-session
 * the total ticks 371 → 394 rather than collapsing to zero and re-climbing.
 *
 * Driven by requestAnimationFrame so it lands with the ring's arc instead of
 * stepping at a fixed interval beside it.
 */
export function useCountUp(value: number, duration = 900): number {
    const reduceMotion = useReducedMotion();
    const [display, setDisplay] = useState(reduceMotion ? value : 0);
    // Read inside the effect without re-triggering it — depending on `display`
    // would restart the animation on every frame it sets.
    const displayRef = useRef(display);
    displayRef.current = display;

    useEffect(() => {
        if (reduceMotion) {
            setDisplay(value);
            return;
        }
        const from = displayRef.current;
        if (from === value) return;

        const startedAt = Date.now();
        let raf: number | null = null;
        const step = () => {
            const p = Math.min(1, (Date.now() - startedAt) / duration);
            const eased = 1 - Math.pow(1 - p, 3);
            setDisplay(Math.round(from + (value - from) * eased));
            if (p < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        return () => {
            if (raf != null) cancelAnimationFrame(raf);
        };
    }, [value, duration, reduceMotion]);

    return display;
}

const styles = StyleSheet.create({
    wrap: { width: SIZE, height: SIZE },
    // The arc must start at 12 o'clock; SVG angles start at 3.
    svg: { transform: [{ rotate: '-90deg' }] },
    centre: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
    value: { color: text.primary, fontFamily: moneyFont, fontSize: 22 },
    max: { color: text.weekday, fontFamily: moneyFont, fontSize: 9.5, marginTop: 2 },
    label: {
        color: text.weekday, fontSize: 7.5, fontWeight: '700',
        letterSpacing: 1.05, marginTop: 3,
    },
});

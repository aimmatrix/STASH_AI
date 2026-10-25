// components/ui/DrawnCheck.tsx
//
// A tick that draws itself inside a ring that pops into place: the journey's
// one success mark. It is used at exactly three moments (free Pro started, plan
// saved, first expense saved) so it keeps its meaning.
//
// Two sizes, each with its own look because the pixels differ:
//  · 72 — the notice badge. A washed green disc with a hairline border and a
//    32px green tick, stroke 3.2, round caps.
//  · 20 — the inline mark beside a line of text ("Plan saved."). A solid green
//    disc with a dark tick, because a wash is too faint at 20px.
//
// Motion (components/onboarding/plan/ui/motion.ts): the ring scales 0.9 → 1 with
// the POP spring while the tick is drawn, strokeDashoffset 1 → 0, over DRAW_MS
// on the journey's easing, after `delay`. The tick is a real stroke (react-native-svg
// has no pathLength), so the "1 → 0" is progress applied to the measured length.
//
// Reduce Motion — or `animate={false}` for a mark that should simply be there
// on a later visit — starts AND stays at the final state: ring at full size,
// tick fully drawn. Never a shorter animation. The component fires no haptic;
// the screen that shows it owns that (lib/haptics.ts hapticSuccess, once).
//
// No shadow, and nothing here may wrap a TextInput.

import React, { useEffect } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
    cancelAnimation,
    useAnimatedProps,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { accent, border } from '../../constants/designTokens';
import { DRAW_MS, EASE, POP } from '../onboarding/plan/ui/motion';
import { useReducedMotion } from '../onboarding/plan/ui/useReducedMotion';

const AnimatedPath = Animated.createAnimatedComponent(Path);

/** The tick, in a 32 x 32 box: short stroke down-right, long stroke up-right. */
const CHECK_PATH = 'M4 17 L12.5 25.5 L28 7';
const CHECK_VIEWBOX = 32;
/** Measured once: 12.02 + 24.14. */
const CHECK_LENGTH = Math.hypot(8.5, 8.5) + Math.hypot(15.5, 18.5);
/** Gap longer than the path, so the dash pattern never repeats inside it. */
const DASH_GAP = CHECK_LENGTH + 2;

export type DrawnCheckSize = 20 | 72;

interface Geometry {
    /** Outer disc, px. */
    box: number;
    /** The square the tick is drawn in, px. */
    glyph: number;
    /** Tick stroke as it should look on screen, px. */
    strokePx: number;
    borderWidth: number;
    fill: string;
    borderColor: string;
    stroke: string;
}

const GEOMETRY: Readonly<Record<DrawnCheckSize, Geometry>> = {
    72: {
        box: 72,
        glyph: 32,
        strokePx: 3.2,
        borderWidth: 1.5,
        fill: accent.washStrong,
        borderColor: border.accent,
        stroke: accent.base,
    },
    20: {
        box: 20,
        glyph: 14,
        strokePx: 2.2,
        borderWidth: 0,
        fill: accent.base,
        borderColor: 'transparent',
        stroke: accent.onAccent,
    },
};

export interface DrawnCheckProps {
    /** 72 (default) for the notice badge, 20 for the inline mark. */
    size?: DrawnCheckSize;
    /**
     * Play the pop and the draw. Default true. Pass false for a mark that should
     * simply be there (a later visit): it renders its final state at once.
     * Reduce Motion forces the same.
     */
    animate?: boolean;
    /** Milliseconds before the tick starts drawing. Default 120. */
    delay?: number;
    /**
     * Spoken label ("Plan saved"). Omit when the mark sits beside text that says
     * the same thing: it is then hidden from screen readers as decoration.
     */
    accessibilityLabel?: string;
    /** Layout only (margins). */
    style?: StyleProp<ViewStyle>;
    testID?: string;
}

export function DrawnCheck({
    size = 72,
    animate = true,
    delay = 120,
    accessibilityLabel,
    style,
    testID,
}: DrawnCheckProps) {
    const reduceMotion = useReducedMotion();
    const play = animate && !reduceMotion;
    const geometry = GEOMETRY[size];

    // 0 → 1 for both: the ring's pop and the tick's draw.
    const pop = useSharedValue(play ? 0 : 1);
    const draw = useSharedValue(play ? 0 : 1);

    useEffect(() => {
        if (!play) {
            cancelAnimation(pop);
            cancelAnimation(draw);
            pop.value = 1;
            draw.value = 1;
            return;
        }
        pop.value = 0;
        draw.value = 0;
        pop.value = withSpring(1, POP);
        draw.value = withDelay(delay, withTiming(1, { duration: DRAW_MS, easing: EASE }));
    }, [play, delay, pop, draw]);

    const ringStyle = useAnimatedStyle(() => ({
        transform: [{ scale: 0.9 + 0.1 * pop.value }],
    }));

    const pathProps = useAnimatedProps(() => ({
        strokeDashoffset: CHECK_LENGTH * (1 - draw.value),
        // A round cap would leave a dot at the start while nothing is drawn yet.
        strokeOpacity: draw.value > 0 ? 1 : 0,
    }));

    const a11y = accessibilityLabel
        ? ({ accessible: true, accessibilityRole: 'image', accessibilityLabel } as const)
        : ({ importantForAccessibility: 'no' } as const);

    return (
        <Animated.View
            testID={testID}
            {...a11y}
            style={[
                styles.disc,
                {
                    width: geometry.box,
                    height: geometry.box,
                    borderRadius: geometry.box / 2,
                    backgroundColor: geometry.fill,
                    borderWidth: geometry.borderWidth,
                    borderColor: geometry.borderColor,
                },
                style,
                ringStyle,
            ]}
        >
            <Svg width={geometry.glyph} height={geometry.glyph} viewBox={`0 0 ${CHECK_VIEWBOX} ${CHECK_VIEWBOX}`}>
                <AnimatedPath
                    d={CHECK_PATH}
                    fill="none"
                    stroke={geometry.stroke}
                    // Stroke widths are in viewBox units; scale so it is `strokePx` on screen.
                    strokeWidth={(geometry.strokePx * CHECK_VIEWBOX) / geometry.glyph}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray={[CHECK_LENGTH, DASH_GAP]}
                    animatedProps={pathProps}
                />
            </Svg>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    disc: { alignItems: 'center', justifyContent: 'center' },
});

// Exported for tests and for screens that need to reserve the space.
export const DRAWN_CHECK_GEOMETRY = GEOMETRY;
export const DRAWN_CHECK_PATH_LENGTH = CHECK_LENGTH;

export default DrawnCheck;

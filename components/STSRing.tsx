import React, { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    useAnimatedProps,
    useReducedMotion,
    useSharedValue,
    withSpring,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { SPRING } from '../lib/motion';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// Attention tiers — same fractions of the full daily allowance that drive the
// hero number's color in BalanceHeader, so the arc and the figure always agree.
const WARN_BELOW = 0.4;
const LOW_BELOW = 0.15;

const FILL_OK = '#10B981';
const FILL_WARN = '#FBBF24';
const FILL_LOW = '#EF4444';
const FILL_NEUTRAL = '#9CA3AF';
const TRACK = 'rgba(156,163,175,0.22)';

interface STSRingProps {
    /** Amount left today, major units. */
    remaining: number;
    /** Full daily allowance — <= 0 renders the full neutral ring. */
    dailyAllowance: number;
    /** Force the full neutral ring (stretch mode: the fraction has no meaning). */
    neutral?: boolean;
    size?: number;
    strokeWidth?: number;
    /** Center content (hero number / HiddenAmount) — the caller owns the text. */
    children?: React.ReactNode;
}

/**
 * The Daily Safe to Spend ring — an arc that drains as the day's allowance is
 * spent. Fill = clamp(remaining / dailyAllowance, 0, 1), springing to each new
 * fraction with the money-figures preset (SPRING.stiff, never a partial inline
 * spring — Reanimated 4 inherits mass:4).
 */
export const STSRing = memo(function STSRing({
    remaining,
    dailyAllowance,
    neutral,
    size = 210,
    strokeWidth = 12,
    children,
}: STSRingProps) {
    const isNeutral = !!neutral || dailyAllowance <= 0;
    const fraction = isNeutral ? 1 : Math.max(0, Math.min(1, remaining / dailyAllowance));
    const fillColor = isNeutral
        ? FILL_NEUTRAL
        : fraction < LOW_BELOW ? FILL_LOW
            : fraction < WARN_BELOW ? FILL_WARN
                : FILL_OK;

    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const progress = useSharedValue(0);
    const reduceMotion = useReducedMotion();

    useEffect(() => {
        if (reduceMotion) {
            progress.value = fraction;
            return;
        }
        progress.value = withSpring(fraction, SPRING.stiff);
    }, [progress, fraction, reduceMotion]);

    const animatedProps = useAnimatedProps(() => ({
        strokeDashoffset: circumference * (1 - progress.value),
    }));

    return (
        <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
            <Svg
                width={size}
                height={size}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
            >
                <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={TRACK}
                    strokeWidth={strokeWidth}
                    fill="none"
                />
                <AnimatedCircle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={fillColor}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={circumference}
                    animatedProps={animatedProps}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                />
            </Svg>
            <View style={styles.center} pointerEvents="box-none">
                {children}
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    center: {
        ...StyleSheet.absoluteFillObject,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
    },
});

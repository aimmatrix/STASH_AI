import React, { memo, useEffect, useId, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    useAnimatedProps,
    useReducedMotion,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { Text } from './Text';
import { scoreColor as canonicalScoreColor } from '../lib/scoreBands';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface ScoreRingProps {
    /** 0..100, or null for a "not available yet" empty ring (shows an em dash). */
    score: number | null;
    color?: string;
    size?: number;
    strokeWidth?: number;
    /**
     * Ring radius override. The design's hero ring is r 73 inside a 164 box
     * with a 14 stroke — a 4px inset the default (size − stroke) / 2 can't
     * express. Defaults to the flush geometry every other caller uses.
     */
    radius?: number;
    /** Small caption under the number. Defaults to 'of 100'. */
    caption?: string;
    /**
     * Prefixes the numeral — "~" for a provisional score. Deliberately part of
     * the numeral rather than a separate node so it counts up with it and
     * inherits the tabular metrics.
     */
    numeralPrefix?: string;
    /** Type overrides for the hero variant (JetBrains Mono 700, 54/56). */
    numeralFontFamily?: string;
    numeralSize?: number;
    numeralColor?: string;
    captionSize?: number;
    captionColor?: string;
    captionLetterSpacing?: number;
    /** Unfilled track. Defaults to the app-standard faint white. */
    trackColor?: string;
    /** The soft radial bloom behind the ring. Off for the flatter card hero. */
    showGlow?: boolean;
    accessibilityLabel?: string;
}

export const ScoreRing = memo(function ScoreRing({
    score,
    color,
    size = 124,
    strokeWidth = 10,
    radius: radiusProp,
    caption = 'of 100',
    numeralPrefix,
    numeralFontFamily,
    numeralSize,
    numeralColor,
    captionSize,
    captionColor,
    captionLetterSpacing,
    trackColor = 'rgba(255,255,255,0.07)',
    showGlow = true,
    accessibilityLabel = 'Score',
}: ScoreRingProps) {
    const hasScore = score != null && Number.isFinite(Number(score));
    const safeScore = hasScore ? Math.round(Math.max(0, Math.min(100, Number(score)))) : 0;
    const ringColor = hasScore ? (color ?? canonicalScoreColor(safeScore)) : 'rgba(255,255,255,0.25)';
    const radius = radiusProp ?? (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const progress = useSharedValue(0);
    const [display, setDisplay] = useState(0);
    const reduceMotion = useReducedMotion();
    const glowId = `scoreRingGlow${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;

    useEffect(() => {
        if (reduceMotion || !hasScore) {
            progress.value = safeScore / 100;
            setDisplay(safeScore);
            return;
        }

        progress.value = 0;
        setDisplay(0);
        progress.value = withTiming(safeScore / 100, {
            duration: 1100,
            easing: Easing.out(Easing.cubic),
        });
        const startedAt = Date.now();
        const timer = setInterval(() => {
            const elapsed = Math.min(1, (Date.now() - startedAt) / 1100);
            const eased = 1 - Math.pow(1 - elapsed, 3);
            setDisplay(Math.round(eased * safeScore));
            if (elapsed >= 1) clearInterval(timer);
        }, 32);
        return () => clearInterval(timer);
    }, [progress, reduceMotion, safeScore, hasScore]);

    const animatedProps = useAnimatedProps(() => ({
        strokeDashoffset: circumference * (1 - progress.value),
    }));

    return (
        <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={accessibilityLabel}
            accessibilityValue={{ min: 0, max: 100, now: safeScore, text: hasScore ? `${safeScore} out of 100` : '—' }}
            style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
        >
            <Svg width={size} height={size} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Defs>
                    <RadialGradient id={glowId} cx="50%" cy="50%" r="50%">
                        <Stop offset="0%" stopColor={ringColor} stopOpacity={0.22} />
                        <Stop offset="70%" stopColor={ringColor} stopOpacity={0.06} />
                        <Stop offset="100%" stopColor={ringColor} stopOpacity={0} />
                    </RadialGradient>
                </Defs>
                {showGlow && <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#${glowId})`} />}
                <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={trackColor}
                    strokeWidth={strokeWidth}
                    fill="none"
                />
                <AnimatedCircle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={ringColor}
                    strokeWidth={strokeWidth}
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray={circumference}
                    animatedProps={animatedProps}
                    transform={`rotate(-90 ${size / 2} ${size / 2})`}
                />
            </Svg>
            <View
                style={styles.center}
                pointerEvents="none"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
            >
                <Text
                    style={[
                        styles.score,
                        size < 110 && styles.scoreSmall,
                        numeralFontFamily ? { fontFamily: numeralFontFamily } : null,
                        numeralSize ? { fontSize: numeralSize, lineHeight: Math.round(numeralSize * 1.04) } : null,
                        numeralColor ? { color: numeralColor } : null,
                    ]}
                >
                    {hasScore ? `${numeralPrefix ?? ''}${display}` : '—'}
                </Text>
                {hasScore && (
                    <Text
                        style={[
                            styles.outOf,
                            size < 110 && styles.outOfSmall,
                            captionSize ? { fontSize: captionSize } : null,
                            captionColor ? { color: captionColor } : null,
                            captionLetterSpacing != null ? { letterSpacing: captionLetterSpacing } : null,
                        ]}
                    >
                        {caption}
                    </Text>
                )}
            </View>
        </View>
    );
});

const styles = StyleSheet.create({
    center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
    score: {
        fontSize: 36,
        fontWeight: '700',
        color: '#FFFFFF',
        fontFamily: 'Inter_700Bold',
        letterSpacing: -1,
        lineHeight: 40,
    },
    scoreSmall: { fontSize: 26, lineHeight: 30, letterSpacing: -0.5 },
    outOf: {
        fontSize: 11,
        color: '#6B7280',
        fontFamily: 'Inter_500Medium',
        fontWeight: '500',
        marginTop: -1,
    },
    outOfSmall: { fontSize: 9, marginTop: -2 },
});

// components/onboarding/plan/ui/Timeline.tsx
//
// The one recurring picture in the flow: today → the date the money has to
// reach, with an amber tick for every payment due in between.
//
// Built from Views only (StyleSheet.dc.html): a 2px track, a fill View scaled
// with a transform, 12px dots, and 2 × 10px ticks positioned by
// (daysFromToday ÷ totalDays). No SVG and no chart library.
//
// The fill grows once, over 420ms, the first time the timeline is shown with a
// chosen end date — and not at all under Reduce Motion, where it is simply
// drawn full width.

import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { accent, surface, text as textToken } from '../../../../constants/designTokens';
import { Text } from '../../../Text';
import { AMBER_LINE } from './Alert';
import { useReducedMotion } from './useReducedMotion';

const FILL_MS = 420;

export interface TimelineProps {
    /** Left label, e.g. "Today" or "Today · £1,200". Already translated/filled. */
    startLabel: string;
    /** Right label, e.g. "5 Oct". Already translated/filled. */
    endLabel: string;
    /** False before a date is chosen: the end dot is a dashed ghost, no fill. */
    hasEnd: boolean;
    /** Payment positions as fractions of the period, 0..1. */
    ticks?: number[];
    /** Shortfall: the whole line turns amber. Nothing celebratory. */
    amber?: boolean;
    /** Play the 420ms grow. Off for the static timelines further down a screen. */
    animate?: boolean;
    /** Render the end label as unreachable grey ("Next money" before Q2). */
    endLabelMuted?: boolean;
}

export function Timeline({
    startLabel,
    endLabel,
    hasEnd,
    ticks = [],
    amber = false,
    animate = false,
    endLabelMuted = false,
}: TimelineProps) {
    const reduceMotion = useReducedMotion();
    const shouldAnimate = animate && hasEnd && !reduceMotion;
    const grow = useSharedValue(shouldAnimate ? 0 : 1);

    useEffect(() => {
        if (!hasEnd) { grow.value = 0; return; }
        if (shouldAnimate) grow.value = withTiming(1, { duration: FILL_MS });
        else grow.value = 1;
    }, [hasEnd, shouldAnimate, grow]);

    const fillStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: grow.value }] }));
    const lineColor = amber ? AMBER_LINE : accent.base;

    return (
        <View style={styles.root} accessibilityRole="image" accessibilityLabel={startLabel}>
            <View style={styles.track} />
            {hasEnd ? (
                <Animated.View
                    style={[styles.fill, { backgroundColor: lineColor }, fillStyle]}
                />
            ) : null}

            {ticks.map((fraction, i) => (
                <View
                    key={`${String(i)}-${String(fraction)}`}
                    style={[styles.tick, { left: tickLeft(fraction) }]}
                />
            ))}

            <View style={[styles.dot, styles.dotStart, { borderColor: lineColor }]} />
            {hasEnd ? (
                <View
                    style={[styles.dot, styles.dotEnd, { borderColor: lineColor, backgroundColor: lineColor }]}
                />
            ) : (
                <View style={[styles.dot, styles.dotEnd, styles.dotGhost]} />
            )}

            {/* Axis labels: capped and half-width each, so the largest text sizes
                can't push "Today" and the end date into each other. */}
            <Text
                style={[styles.label, styles.labelStart]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
                translate={false}
            >
                {startLabel}
            </Text>
            <Text
                style={[styles.label, styles.labelEnd, endLabelMuted && styles.labelUnreached]}
                numberOfLines={1}
                maxFontSizeMultiplier={1.4}
                translate={false}
            >
                {endLabel}
            </Text>
        </View>
    );
}

/**
 * A payment's position along the track. The track is inset 6px at each end for
 * the dots, so a tick sits between 2% and 96% rather than 0% and 100% — the
 * design's `2 + fraction * 94`.
 */
function tickLeft(fraction: number): `${number}%` {
    const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
    return `${2 + clamped * 94}%`;
}

const styles = StyleSheet.create({
    root: { position: 'relative', height: 34 },
    track: {
        position: 'absolute',
        left: 6,
        right: 6,
        top: 8,
        height: 2,
        borderRadius: 1,
        backgroundColor: 'rgba(148,163,184,0.18)',
    },
    fill: {
        position: 'absolute',
        left: 6,
        right: 6,
        top: 8,
        height: 2,
        borderRadius: 1,
        transformOrigin: 'left center',
    },
    tick: {
        position: 'absolute',
        top: 4,
        width: 2,
        height: 10,
        marginLeft: -1,
        borderRadius: 1,
        backgroundColor: AMBER_LINE,
    },
    dot: {
        position: 'absolute',
        top: 3,
        width: 12,
        height: 12,
        borderRadius: 6,
        borderWidth: 2,
        backgroundColor: surface.screen,
    },
    dotStart: { left: 0 },
    dotEnd: { right: 0 },
    dotGhost: { borderColor: 'rgba(148,163,184,0.35)', borderStyle: 'dashed' },
    label: {
        position: 'absolute',
        top: 20,
        fontSize: 11,
        lineHeight: 14,
        fontWeight: '600',
        color: textToken.muted,
        maxWidth: '48%',
    },
    labelStart: { left: 0 },
    labelEnd: { right: 0 },
    labelUnreached: { color: textToken.dayMuted },
});

export default Timeline;

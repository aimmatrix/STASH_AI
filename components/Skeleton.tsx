/**
 * Skeleton — base loading-placeholder primitive.
 *
 * Renders an animated grey block that pulses opacity 0.3 → 0.7 → 0.3.
 * Reuses the same animation tempo as `SkeletonCarousel` for consistency.
 *
 * Usage:
 *   <Skeleton width={120} height={16} radius={4} />
 *   <SkeletonText lines={3} />
 *   <SkeletonCircle size={40} />
 *
 * Designed to be composed inside screen-specific skeleton components that
 * mirror the real layout (e.g. HomeSkeleton mirrors HomeScreen JSX).
 */
import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View, ViewStyle, StyleProp } from 'react-native';

const PULSE_LOW = 0.3;
const PULSE_HIGH = 0.7;
const PULSE_DURATION_MS = 800;
const FILL = '#1A1A1A';
const FILL_DIM = '#161616';

/**
 * One Animated.Value drives every Skeleton in the tree via a shared module-level
 * loop. Cheaper than spawning one per block and keeps pulses in phase.
 */
const sharedPulse = new Animated.Value(PULSE_LOW);
let pulseStarted = false;
function ensurePulseStarted() {
    if (pulseStarted) return;
    pulseStarted = true;
    Animated.loop(
        Animated.sequence([
            Animated.timing(sharedPulse, {
                toValue: PULSE_HIGH,
                duration: PULSE_DURATION_MS,
                useNativeDriver: true,
            }),
            Animated.timing(sharedPulse, {
                toValue: PULSE_LOW,
                duration: PULSE_DURATION_MS,
                useNativeDriver: true,
            }),
        ]),
    ).start();
}

interface SkeletonProps {
    width?: number | string;
    height?: number | string;
    radius?: number;
    style?: StyleProp<ViewStyle>;
    dim?: boolean;
}

export function Skeleton({ width = '100%', height = 16, radius = 4, style, dim }: SkeletonProps) {
    useEffect(ensurePulseStarted, []);
    return (
        <Animated.View
            style={[
                {
                    width: width as any,
                    height: height as any,
                    borderRadius: radius,
                    backgroundColor: dim ? FILL_DIM : FILL,
                    opacity: sharedPulse,
                },
                style,
            ]}
        />
    );
}

interface SkeletonTextProps {
    lines?: number;
    lineHeight?: number;
    gap?: number;
    lastLineWidth?: number | string;
    style?: StyleProp<ViewStyle>;
}

export function SkeletonText({
    lines = 3,
    lineHeight = 14,
    gap = 8,
    lastLineWidth = '60%',
    style,
}: SkeletonTextProps) {
    return (
        <View style={style}>
            {Array.from({ length: lines }).map((_, i) => {
                const isLast = i === lines - 1;
                return (
                    <Skeleton
                        key={i}
                        height={lineHeight}
                        width={isLast ? lastLineWidth : '100%'}
                        dim
                        style={{ marginTop: i === 0 ? 0 : gap }}
                    />
                );
            })}
        </View>
    );
}

export function SkeletonCircle({ size = 40, style }: { size?: number; style?: StyleProp<ViewStyle> }) {
    return <Skeleton width={size} height={size} radius={size / 2} style={style} />;
}

/**
 * SkeletonCard — common composition: a rounded card with optional icon/title/lines.
 * Used by per-screen skeletons for repeated row layouts.
 */
export function SkeletonCard({
    height = 80,
    style,
}: {
    height?: number;
    style?: StyleProp<ViewStyle>;
}) {
    return (
        <View style={[styles.card, { height }, style]}>
            <SkeletonCircle size={36} />
            <View style={{ flex: 1, marginLeft: 12 }}>
                <Skeleton width="60%" height={14} />
                <Skeleton width="40%" height={12} dim style={{ marginTop: 8 }} />
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1F2937',
        borderColor: '#222222',
        borderWidth: 1,
        borderRadius: 16,
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
});

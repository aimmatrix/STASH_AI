/**
 * Skeleton — base loading-placeholder primitive.
 *
 * Renders a grey block that pulses opacity 0.3 → 0.7 → 0.3. When Reduce
 * Motion is enabled, it stays at a calm static opacity instead.
 *
 * Usage:
 *   <Skeleton width={120} height={16} radius={4} />
 *   <SkeletonText lines={3} />
 *   <SkeletonCircle size={40} />
 *
 * Designed to be composed inside screen-specific skeleton components that
 * mirror the real layout (e.g. HomeSkeleton mirrors HomeScreen JSX).
 */
import React, { useEffect, useState } from 'react';
import {
    AccessibilityInfo,
    Animated,
    StyleSheet,
    View,
    ViewStyle,
    StyleProp,
} from 'react-native';

const PULSE_LOW = 0.3;
const PULSE_HIGH = 0.7;
const STATIC_OPACITY = 0.5;
const PULSE_DURATION_MS = 800;
const FILL = '#1A1A1A';
const FILL_DIM = '#161616';

/**
 * One Animated.Value and one Reduce Motion subscription are shared by all
 * mounted skeleton blocks. The loop exists only while at least one mounted
 * skeleton is allowed to animate.
 */
const sharedPulse = new Animated.Value(PULSE_LOW);
let sharedAnimation: ReturnType<typeof Animated.loop> | null = null;
let pulseConsumers = 0;

function startSharedPulse() {
    pulseConsumers += 1;
    if (sharedAnimation) return;

    sharedPulse.setValue(PULSE_LOW);
    sharedAnimation = Animated.loop(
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
    );
    sharedAnimation.start();
}

function stopSharedPulse() {
    sharedAnimation?.stop();
    sharedAnimation = null;
    sharedPulse.stopAnimation();
    sharedPulse.setValue(PULSE_LOW);
}

function releaseSharedPulse() {
    pulseConsumers = Math.max(0, pulseConsumers - 1);
    if (pulseConsumers === 0) stopSharedPulse();
}

type ReduceMotionListener = (enabled: boolean) => void;

let reduceMotionPreference = true;
let reduceMotionSubscription: ReturnType<typeof AccessibilityInfo.addEventListener> | null = null;
let reduceMotionObserverGeneration = 0;
const reduceMotionListeners = new Set<ReduceMotionListener>();

function updateReduceMotionPreference(enabled: boolean) {
    if (reduceMotionPreference === enabled) return;
    reduceMotionPreference = enabled;
    reduceMotionListeners.forEach((listener) => listener(enabled));
}

function startReduceMotionObserver() {
    const generation = ++reduceMotionObserverGeneration;
    let receivedChangeEvent = false;

    AccessibilityInfo.isReduceMotionEnabled()
        .then((enabled) => {
            if (
                generation === reduceMotionObserverGeneration
                && !receivedChangeEvent
                && reduceMotionListeners.size > 0
            ) {
                updateReduceMotionPreference(enabled);
            }
        })
        .catch(() => {
            if (generation === reduceMotionObserverGeneration && reduceMotionListeners.size > 0) {
                updateReduceMotionPreference(false);
            }
        });

    reduceMotionSubscription = AccessibilityInfo.addEventListener(
        'reduceMotionChanged',
        (enabled) => {
            receivedChangeEvent = true;
            updateReduceMotionPreference(enabled);
        },
    );
}

function stopReduceMotionObserver() {
    reduceMotionObserverGeneration += 1;
    reduceMotionSubscription?.remove();
    reduceMotionSubscription = null;
    reduceMotionPreference = true;
    pulseConsumers = 0;
    stopSharedPulse();
}

function subscribeToReduceMotion(listener: ReduceMotionListener) {
    reduceMotionListeners.add(listener);
    listener(reduceMotionPreference);
    if (reduceMotionListeners.size === 1) startReduceMotionObserver();

    return () => {
        reduceMotionListeners.delete(listener);
        if (reduceMotionListeners.size === 0) stopReduceMotionObserver();
    };
}

function useReduceMotionPreference() {
    const [reduceMotion, setReduceMotion] = useState(reduceMotionPreference);

    useEffect(() => subscribeToReduceMotion(setReduceMotion), []);

    return reduceMotion;
}

interface SkeletonProps {
    width?: number | string;
    height?: number | string;
    radius?: number;
    style?: StyleProp<ViewStyle>;
    dim?: boolean;
}

export function Skeleton({ width = '100%', height = 16, radius = 4, style, dim }: SkeletonProps) {
    const reduceMotion = useReduceMotionPreference();

    useEffect(() => {
        if (reduceMotion) return;
        startSharedPulse();
        return releaseSharedPulse;
    }, [reduceMotion]);

    return (
        <Animated.View
            style={[
                {
                    width: width as any,
                    height: height as any,
                    borderRadius: radius,
                    backgroundColor: dim ? FILL_DIM : FILL,
                    opacity: reduceMotion ? STATIC_OPACITY : sharedPulse,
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

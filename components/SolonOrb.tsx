import { Canvas, Circle, RadialGradient, Vertices } from '@shopify/react-native-skia';
import { memo, useEffect, useState } from 'react';
import { AccessibilityInfo, AppState, StyleSheet, View } from 'react-native';
import {
    cancelAnimation,
    Easing,
    useDerivedValue,
    useFrameCallback,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';

import { buildSculptureMesh, SCULPTURE_POSES, type SolonVisualState } from '../lib/solonSculpture';

/** Kept as an alias so existing voice-call consumers retain the same API. */
export type OrbState = SolonVisualState;
export interface SolonOrbProps {
    energy?: number;
    state?: OrbState;
    size?: number;
    reduceMotion?: boolean;
}

function SolonOrbInner({ energy = 0, state = 'listening', size = 240, reduceMotion = false }: SolonOrbProps) {
    const [foreground, setForeground] = useState(AppState.currentState === 'active');
    // Start still until the OS preference is known; this also protects consumers
    // that don't supply the optional Reduce Motion prop.
    const [systemReduceMotion, setSystemReduceMotion] = useState(true);
    const still = reduceMotion || systemReduceMotion;
    const pose = useSharedValue(SCULPTURE_POSES[state]);
    const level = useSharedValue(0);
    const time = useSharedValue(0);
    const turn = useSharedValue(-0.35);
    const elapsed = useSharedValue(0);

    useEffect(() => {
        const subscription = AppState.addEventListener('change', value => setForeground(value === 'active'));
        let mounted = true;
        void AccessibilityInfo.isReduceMotionEnabled().then(value => {
            if (mounted) setSystemReduceMotion(value);
        }).catch(() => {});
        const motionSubscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduceMotion);
        return () => { mounted = false; subscription.remove(); motionSubscription.remove(); };
    }, []);

    useEffect(() => {
        cancelAnimation(pose);
        pose.value = still
            ? SCULPTURE_POSES[state]
            : withTiming(SCULPTURE_POSES[state], { duration: 720, easing: Easing.inOut(Easing.cubic) });
    }, [state, still, pose]);

    useEffect(() => {
        const safeLevel = Number.isFinite(energy) ? Math.max(0, Math.min(1, energy)) : 0;
        // Reduced motion preserves the state silhouette without voice deformation.
        level.value = still ? 0 : withTiming(safeLevel, { duration: 160 });
    }, [energy, still, level]);

    const frame = useFrameCallback(info => {
        'worklet';
        // A restrained 30 fps sculpture, independent of the React voice-meter
        // updates. Cap resume deltas so backgrounding never jumps the rotation.
        elapsed.value += Math.min(info.timeSincePreviousFrame ?? 0, 64);
        if (elapsed.value < 1000 / 30) return;
        const dt = elapsed.value / 1000;
        elapsed.value = 0;
        const speed = pose.value.speed;
        if (speed <= 0.001) return;
        time.value += dt;
        turn.value += dt * speed;
    }, false);

    useEffect(() => {
        frame.setActive(foreground && !still && state !== 'idle' && state !== 'error');
        return () => frame.setActive(false);
    }, [foreground, still, state, frame]);

    const mesh = useDerivedValue(() => buildSculptureMesh(size, time.value, turn.value, pose.value, level.value));
    const vertices = useDerivedValue(() => mesh.value.vertices);
    const colors = useDerivedValue(() => mesh.value.colors);
    const indices = useDerivedValue(() => mesh.value.indices);
    const haloOpacity = useDerivedValue(() => (
        0.08 + pose.value.brightness * 0.08 + level.value * pose.value.response * 0.13
    ));
    const haloRadius = useDerivedValue(() => (
        size * (0.46 + level.value * pose.value.response * 0.035)
    ));

    return (
        <View
            style={{ width: size, height: size }}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
        >
            <Canvas style={StyleSheet.absoluteFill}>
                <Circle cx={size / 2} cy={size / 2} r={haloRadius} opacity={haloOpacity}>
                    <RadialGradient
                        c={{ x: size / 2, y: size / 2 }} r={size * 0.49}
                        colors={['#10b981', '#10b98100']} positions={[0, 1]}
                    />
                </Circle>
                <Vertices vertices={vertices} colors={colors} indices={indices} mode="triangles" />
            </Canvas>
        </View>
    );
}

export const SolonOrb = memo(SolonOrbInner);
SolonOrb.displayName = 'SolonOrb';
export default SolonOrb;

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
    // Frame budget in ms. Starts at 60 fps and backs off to 30 fps if the
    // device cannot keep up, so older phones stay smooth rather than stuttery.
    const budget = useSharedValue(1000 / 60);
    const slowFrames = useSharedValue(0);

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
            : withTiming(SCULPTURE_POSES[state], { duration: 560, easing: Easing.inOut(Easing.cubic) });
    }, [state, still, pose]);

    useEffect(() => {
        const safeLevel = Number.isFinite(energy) ? Math.max(0, Math.min(1, energy)) : 0;
        // Reduced motion preserves the state silhouette without voice deformation.
        // Voice rises fast and settles slowly, like a real meter: a syllable
        // lands immediately, and the fold eases back instead of snapping.
        const rising = safeLevel > level.value;
        cancelAnimation(level);
        level.value = still
            ? 0
            : withTiming(safeLevel, { duration: rising ? 70 : 260, easing: rising ? Easing.out(Easing.quad) : Easing.out(Easing.cubic) });
    }, [energy, still, level]);

    const frame = useFrameCallback(info => {
        'worklet';
        // Independent of the React voice-meter updates. Cap resume deltas so
        // backgrounding never jumps the rotation.
        const since = Math.min(info.timeSincePreviousFrame ?? 0, 64);
        // Three consecutive slow frames means the device is dropping frames at
        // 60 fps; settle at 30 fps for the rest of the mount.
        if (since > 24) { slowFrames.value += 1; if (slowFrames.value >= 3) budget.value = 1000 / 30; } else slowFrames.value = 0;
        elapsed.value += since;
        if (elapsed.value < budget.value) return;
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
    // The halo breathes with the voice in every state, not only while speaking,
    // so the user's own words visibly reach Solon while it listens.
    const haloOpacity = useDerivedValue(() => (
        0.07 + pose.value.brightness * 0.08 + level.value * (0.05 + pose.value.response * 0.16)
    ));
    const haloRadius = useDerivedValue(() => (
        size * (0.45 + level.value * (0.01 + pose.value.response * 0.04))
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

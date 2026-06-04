// components/ParticleOrb.tsx
// Jarvis-style particle sphere. ~60 particles evenly distributed on a unit
// sphere (Fibonacci lattice), rotating continuously around the Y axis. Each
// particle's screen depth (z after rotation) controls its size + opacity to
// fake a 3D sphere on a flat layer.
//
// Driven by two inputs:
//   color   — themed per call state (listening, speaking, processing…)
//   energy  — 0..1, increases the sphere radius and particle brightness so
//             the sphere "breathes" with the user's voice level / call state.

import { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';

const NUM_PARTICLES = 64;
const BASE_RADIUS = 92;
const PARTICLE_SIZE = 6;

interface ParticleOrbProps {
    color: string;
    /** 0..1 — drives radius expansion and brightness. Pass voice level or state-derived value. */
    energy?: number;
    /** Overall scale of the sphere (default 1). */
    size?: number;
    /** ms per full revolution (default 14000). Lower = faster spin. */
    spinDuration?: number;
    /** Respect Reduce Motion: drop the continuous spin + shimmer for a calm glow. */
    reduceMotion?: boolean;
}

interface UnitPoint { x: number; y: number; z: number; phase: number }

/** Fibonacci lattice — gives an even, organic-looking distribution on a sphere. */
function generateUnitPoints(n: number): UnitPoint[] {
    const phi = Math.PI * (3 - Math.sqrt(5)); // golden angle
    const out: UnitPoint[] = [];
    for (let i = 0; i < n; i++) {
        const y = 1 - (i / Math.max(1, n - 1)) * 2;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = phi * i;
        out.push({
            x: Math.cos(theta) * r,
            y,
            z: Math.sin(theta) * r,
            phase: (i * 0.37) % (Math.PI * 2),  // per-particle phase for shimmer
        });
    }
    return out;
}

export function ParticleOrb({
    color,
    energy = 0,
    size = 1,
    spinDuration = 14000,
    reduceMotion = false,
}: ParticleOrbProps) {
    const points = useMemo(() => generateUnitPoints(NUM_PARTICLES), []);
    const rotation = useSharedValue(0);
    const energyV = useSharedValue(0);
    const shimmer = useSharedValue(0);

    useEffect(() => {
        if (reduceMotion) {
            // Reduce Motion: no continuous spin/shimmer. Assigning a value cancels
            // any running animation; the orb settles into a fixed, calm pose and
            // still breathes gently via `energy`.
            rotation.value = 0;
            shimmer.value = 0;
            return;
        }
        rotation.value = withRepeat(
            withTiming(Math.PI * 2, { duration: spinDuration, easing: Easing.linear }),
            -1,
            false,
        );
        shimmer.value = withRepeat(
            withTiming(Math.PI * 2, { duration: 2500, easing: Easing.linear }),
            -1,
            false,
        );
    }, [rotation, shimmer, spinDuration, reduceMotion]);

    useEffect(() => {
        energyV.value = withTiming(energy, { duration: 220, easing: Easing.out(Easing.quad) });
    }, [energy, energyV]);

    const dimension = BASE_RADIUS * 2 * size;

    return (
        <View style={[styles.container, { width: dimension, height: dimension }]}>
            {/* Soft halo behind the particles for the bloom feel */}
            <View style={[
                styles.halo,
                {
                    width: dimension * 1.1,
                    height: dimension * 1.1,
                    borderRadius: dimension * 0.55,
                    backgroundColor: color,
                },
            ]} />
            {points.map((p, i) => (
                <Particle
                    key={i}
                    point={p}
                    rotation={rotation}
                    energy={energyV}
                    shimmer={shimmer}
                    color={color}
                    size={size}
                />
            ))}
        </View>
    );
}

function Particle({
    point,
    rotation,
    energy,
    shimmer,
    color,
    size,
}: {
    point: UnitPoint;
    rotation: SharedValue<number>;
    energy: SharedValue<number>;
    shimmer: SharedValue<number>;
    color: string;
    size: number;
}) {
    const style = useAnimatedStyle(() => {
        'worklet';
        const cos = Math.cos(rotation.value);
        const sin = Math.sin(rotation.value);

        // Rotate the unit vector around the Y axis.
        const rx = point.x * cos - point.z * sin;
        const ry = point.y;
        const rz = point.x * sin + point.z * cos;

        // Energy expands the radius (0..1 → +0..18%) and adds shimmer wobble.
        const wobble = Math.sin(shimmer.value + point.phase) * 0.03 * energy.value;
        const radius = (BASE_RADIUS * size) * (1 + energy.value * 0.18 + wobble);

        // z = +1 means closest to camera, -1 means behind. Map to [0..1] depth.
        const depth = (rz + 1) * 0.5;

        // Front particles bigger + brighter; back ones small + dim.
        const scale = 0.35 + depth * 0.95;
        const opacity = 0.18 + depth * 0.82;

        return {
            transform: [
                { translateX: rx * radius },
                { translateY: ry * radius },
                { scale },
            ],
            opacity,
        };
    }, [color]);

    return (
        <Animated.View
            pointerEvents="none"
            style={[
                styles.particle,
                {
                    backgroundColor: color,
                    shadowColor: color,
                },
                style,
            ]}
        />
    );
}

const styles = StyleSheet.create({
    container: { alignItems: 'center', justifyContent: 'center', position: 'relative' },
    halo: {
        position: 'absolute',
        opacity: 0.08,
    },
    particle: {
        position: 'absolute',
        width: PARTICLE_SIZE,
        height: PARTICLE_SIZE,
        borderRadius: PARTICLE_SIZE / 2,
        shadowOpacity: 0.9,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 0 },
    },
});

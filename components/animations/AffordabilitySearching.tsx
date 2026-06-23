// components/animations/AffordabilitySearching.tsx
//
// Shown in the Atlas chat WHILE the affordability engine is fetching product
// picks — the window after the text reply lands but before the
// AffordabilityCard resolves. Previously this window showed nothing (the
// message just sat as plain text), so the product cards "popped in" with no
// sense that work was happening. This fills that gap: a small green searching
// orb + status line + three shimmering placeholder rows that stand in for the
// product cards about to arrive.
//
// Reanimated, UI-thread clocks only (transform + opacity), matching the
// approach in AiThinkingDots. Ported from the Claude Design mockup
// "Atlas Product Search.dc.html".

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    interpolate,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';

const ACCENT = '#34E29A';
const SPIN_MS = 3600; // orbit period
const RING_MS = 2000; // expanding-ring period
const PULSE_MS = 1500; // core + shimmer period

// ─── Orb ─────────────────────────────────────────────────────────────────────

function OrbitDot({ t, i }: { t: SharedValue<number>; i: number }) {
    const style = useAnimatedStyle(() => {
        const angle = (t.value * 360 + i * 120) * (Math.PI / 180);
        const r = 11;
        return {
            transform: [
                { translateX: Math.cos(angle) * r },
                { translateY: Math.sin(angle) * r },
            ],
        };
    });
    return <Animated.View style={[styles.orbitDot, style]} />;
}

function Ring({ t, delay }: { t: SharedValue<number>; delay: number }) {
    const style = useAnimatedStyle(() => {
        const local = (t.value + delay) % 1;
        return {
            transform: [{ scale: interpolate(local, [0, 1], [0.5, 1.8]) }],
            opacity: interpolate(local, [0, 0.25, 1], [0, 0.5, 0]),
        };
    });
    return <Animated.View style={[styles.ring, style]} />;
}

function SearchOrb({ spin, ring, pulse }: {
    spin: SharedValue<number>;
    ring: SharedValue<number>;
    pulse: SharedValue<number>;
}) {
    const coreStyle = useAnimatedStyle(() => ({
        transform: [{ scale: interpolate(pulse.value, [0, 1], [1, 1.18]) }],
    }));
    return (
        <View style={styles.orb}>
            <Ring t={ring} delay={0} />
            <Ring t={ring} delay={0.5} />
            <OrbitDot t={spin} i={0} />
            <OrbitDot t={spin} i={1} />
            <OrbitDot t={spin} i={2} />
            <Animated.View style={[styles.core, coreStyle]} />
        </View>
    );
}

// ─── Shimmer placeholder rows ─────────────────────────────────────────────────

function Bar({ pulse, w, h = 12, r = 5, style }: {
    pulse: SharedValue<number>;
    w: number | `${number}%`;
    h?: number;
    r?: number;
    style?: object;
}) {
    const s = useAnimatedStyle(() => ({ opacity: interpolate(pulse.value, [0, 1], [0.35, 0.85]) }));
    return <Animated.View style={[{ width: w as any, height: h, borderRadius: r, backgroundColor: '#26303f' }, s, style]} />;
}

function SkeletonProductRow({ pulse }: { pulse: SharedValue<number> }) {
    return (
        <View style={styles.skelRow}>
            <View style={{ flex: 1 }}>
                <Bar pulse={pulse} w="70%" h={13} />
                <Bar pulse={pulse} w="40%" h={11} style={{ marginTop: 7 }} />
            </View>
            <View style={{ alignItems: 'flex-end', gap: 8 }}>
                <Bar pulse={pulse} w={48} h={13} />
                <Bar pulse={pulse} w={40} h={15} r={8} />
            </View>
        </View>
    );
}

// ─── Component ────────────────────────────────────────────────────────────────

export function AffordabilitySearching() {
    const spin = useSharedValue(0);
    const ring = useSharedValue(0);
    const pulse = useSharedValue(0);

    React.useEffect(() => {
        spin.value = withRepeat(withTiming(1, { duration: SPIN_MS, easing: Easing.linear }), -1, false);
        ring.value = withRepeat(withTiming(1, { duration: RING_MS, easing: Easing.linear }), -1, false);
        pulse.value = withRepeat(withTiming(1, { duration: PULSE_MS, easing: Easing.inOut(Easing.ease) }), -1, true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <View style={[styles.card, { borderColor: 'rgba(52,226,154,0.30)' }]}>
            <View style={styles.header}>
                <SearchOrb spin={spin} ring={ring} pulse={pulse} />
                <Text style={styles.status}>
                    {translateUiString('Finding options within your budget…')}
                </Text>
            </View>
            <View style={styles.divider} />
            <SkeletonProductRow pulse={pulse} />
            <SkeletonProductRow pulse={pulse} />
            <SkeletonProductRow pulse={pulse} />
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: '#161E2B',
        borderRadius: 12,
        borderWidth: 1,
        padding: 16,
        marginVertical: 8,
        width: '85%',
        alignSelf: 'flex-start',
    },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    orb: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
    ring: {
        position: 'absolute', width: 28, height: 28, borderRadius: 14,
        borderWidth: 1.4, borderColor: ACCENT,
    },
    orbitDot: {
        position: 'absolute', width: 4, height: 4, borderRadius: 2, backgroundColor: ACCENT,
    },
    core: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: ACCENT },
    status: { color: '#8B95A5', fontSize: 13, fontWeight: '500', flex: 1 },
    divider: { height: 1, backgroundColor: '#232d3d', marginVertical: 12 },
    skelRow: {
        flexDirection: 'row', alignItems: 'center', gap: 10,
        backgroundColor: '#1A2230', borderRadius: 8, padding: 10, marginBottom: 8,
    },
});

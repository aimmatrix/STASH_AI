// components/animations/PlanRevealCascade.tsx
//
// "Plan Reveal" — one-shot (~1400ms) choreography that plays when the AI
// budget appears in onboarding. An emerald spark traces the centerline; as
// it passes each bucket, the card's accent rail draws top→bottom and the
// card settles in with a 2–3% overshoot. Ported from the Claude Design
// export (onboard/Piece2-PlanReveal.dc.html) — but applied to the REAL
// budget cards (passed as children) so the final frame IS the live UI:
// rails full, scale 1, spark gone, cards interactive.
//
// Keyframes (DUR = 1400ms): spark fade-in 0–120 · travel 80–1080 · fade-out
// 1000–1200. Per bucket from railStart (230/520/810): rail scaleY 300ms
// easeOut · card opacity 220ms · card translateY 10→0 + settle 440ms.
// The animated rail also replaces the cards' borderLeft accent, which the
// RN 0.81 iOS Fabric renderer refuses to draw next to a borderRadius.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

const DUR = 1400;
const RAIL_STARTS = [230, 520, 810];
const RAIL_DUR = 300;
const CARD_FADE = 220;
const CARD_TRANS = 440;
const SPARK = { tStart: 80, tEnd: 1080, fadeIn: 120, fadeOut0: 1000, fadeOut1: 1200 };

function clamp01(x: number) { 'worklet'; return Math.max(0, Math.min(1, x)); }
function eOut(t: number) { 'worklet'; const p = clamp01(t); return 1 - Math.pow(1 - p, 3); }
// damped settle: 0.97 → ~1.022 → 1.0
function settle(t: number) {
    'worklet';
    const p = clamp01(t);
    return 0.97 + 0.03 * eOut(p) + 0.022 * Math.sin(p * Math.PI);
}

function RevealCard({ t, index, accent, children }: {
    t: SharedValue<number>; index: number; accent: string; children: React.ReactNode;
}) {
    const rs = RAIL_STARTS[index] ?? RAIL_STARTS[RAIL_STARTS.length - 1];
    const cardStyle = useAnimatedStyle(() => {
        const transP = clamp01((t.value - rs) / CARD_TRANS);
        return {
            opacity: clamp01((t.value - rs) / CARD_FADE),
            transform: [{ translateY: (1 - eOut(transP)) * 10 }, { scale: settle(transP) }],
        };
    });
    const railStyle = useAnimatedStyle(() => ({
        transform: [{ scaleY: eOut((t.value - rs) / RAIL_DUR) }],
    }));
    return (
        <Animated.View style={cardStyle}>
            {children}
            <Animated.View style={[styles.rail, { backgroundColor: accent }, railStyle]} pointerEvents="none" />
        </Animated.View>
    );
}

export interface PlanRevealCascadeProps {
    items: { accent: string; node: React.ReactNode }[];
}

export function PlanRevealCascade({ items }: PlanRevealCascadeProps) {
    const t = useSharedValue(0);
    const gridH = useSharedValue(380);
    React.useEffect(() => {
        t.value = withTiming(DUR, { duration: DUR, easing: Easing.linear });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const sparkTravel = useAnimatedStyle(() => {
        const time = t.value;
        const tp = clamp01((time - SPARK.tStart) / (SPARK.tEnd - SPARK.tStart));
        let so = 0;
        if (time < SPARK.fadeIn) so = time / SPARK.fadeIn;
        else if (time < SPARK.fadeOut0) so = 1;
        else if (time < SPARK.fadeOut1) so = 1 - (time - SPARK.fadeOut0) / (SPARK.fadeOut1 - SPARK.fadeOut0);
        return {
            opacity: clamp01(so),
            transform: [{ translateY: -20 + (gridH.value + 10) * tp }],
        };
    });

    return (
        <View
            style={styles.grid}
            onLayout={(e) => { gridH.value = e.nativeEvent.layout.height; }}
        >
            {items.map((item, i) => (
                <RevealCard key={i} t={t} index={i} accent={item.accent}>
                    {item.node}
                </RevealCard>
            ))}

            {/* spark overlay — pure transform/opacity, never interactive */}
            <View style={StyleSheet.absoluteFill} pointerEvents="none">
                <Animated.View style={[styles.sparkWrap, sparkTravel]}>
                    <Svg width={74} height={74} style={styles.sparkGlow}>
                        <Defs>
                            <RadialGradient id="prSparkGlow" cx="50%" cy="50%" r="50%">
                                <Stop offset="0%" stopColor="#34D8A4" stopOpacity={0.55} />
                                <Stop offset="70%" stopColor="#34D8A4" stopOpacity={0} />
                            </RadialGradient>
                        </Defs>
                        <Circle cx={37} cy={37} r={37} fill="url(#prSparkGlow)" />
                    </Svg>
                    <View style={styles.sparkDot} />
                </Animated.View>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    grid: {
        gap: 16,
    },
    // Inset top/bottom keeps the rail inside the card's 16px-radius corners.
    rail: {
        position: 'absolute',
        left: 0,
        top: 6,
        bottom: 6,
        width: 4,
        borderRadius: 2,
        transformOrigin: 'top',
    },
    sparkWrap: {
        position: 'absolute',
        left: '50%',
        top: 0,
        width: 0,
        height: 0,
        alignItems: 'center',
        justifyContent: 'center',
    },
    sparkGlow: {
        position: 'absolute',
        left: -37,
        top: -37,
    },
    sparkDot: {
        position: 'absolute',
        left: -5,
        top: -5,
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: '#5BE8B8',
        shadowColor: '#34D8A4',
        shadowOpacity: 0.9,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 0 },
    },
});

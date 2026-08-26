// components/animations/AiThinkingDots.tsx
//
// B9 — AI "thinking" indicator. "Three coins being weighed": a small inline
// pill where a chat bubble will appear, three dots lifting in a staggered wave
// with a soft glow following each lifted dot. Ported 1:1 from the Claude Design
// export (all-2/AI Thinking.dc.html). Transform + opacity only, one looping
// clock on the UI thread. LOOP = 1320ms.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';

const LOOP = 1320;
const LIFT = 480;
const STAGGER = 320;

function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }
function eIn(p: number) { 'worklet'; return p * p * p; }

/** Lift amount 0..1 for dot i at clock t (calm up, gravity down). */
function dotLift(t: number, i: number) {
    'worklet';
    const local = t - i * STAGGER;
    if (local < 0 || local > LIFT) return 0;
    const p = local / LIFT;
    if (p < 0.45) return eOut(p / 0.45);
    return 1 - eIn((p - 0.45) / 0.55);
}

export type ThinkingPersona = 'atlas' | 'solon' | 'simulator';

const ACCENTS: Record<ThinkingPersona, { accent: string; glow: string }> = {
    atlas: { accent: '#7C3AED', glow: 'rgba(124,58,237,0.55)' },
    solon: { accent: '#F59E0B', glow: 'rgba(245,158,11,0.55)' },
    simulator: { accent: '#22D3EE', glow: 'rgba(34,211,238,0.55)' },
};

function Dot({ t, i, accent, glow }: { t: SharedValue<number>; i: number; accent: string; glow: string }) {
    const dotStyle = useAnimatedStyle(() => {
        const lift = dotLift(t.value, i);
        return { transform: [{ translateY: -4 * lift }, { scale: 1 + 0.25 * lift }] };
    });
    const glowStyle = useAnimatedStyle(() => {
        const lift = dotLift(t.value, i);
        return { opacity: lift * 0.9, transform: [{ translateY: -4 * lift }] };
    });
    return (
        <View style={styles.dotSlot}>
            <Animated.View style={[styles.glow, { backgroundColor: glow }, glowStyle]} />
            <Animated.View style={[styles.dot, { backgroundColor: accent }, dotStyle]} />
        </View>
    );
}

export function AiThinkingDots({
    persona = 'atlas',
    tint,
    bare = false,
}: {
    persona?: ThinkingPersona;
    /**
     * Overrides the persona tint. The persona colours exist so a GROUP thread
     * can tell Atlas from Solon from Simulator at a glance — on a screen with
     * only one persona they carry no information, and violet dots under an
     * emerald header just look like a mistake.
     */
    tint?: { accent: string; glow: string };
    /**
     * Render the dots alone, with no pill around them. For callers that already
     * put the indicator inside a bubble of their own.
     */
    bare?: boolean;
}) {
    const t = useSharedValue(0);
    const { accent, glow } = tint ?? ACCENTS[persona];

    React.useEffect(() => {
        t.value = withRepeat(withTiming(LOOP, { duration: LOOP, easing: Easing.linear }), -1, false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <View style={bare ? styles.bare : styles.pill}>
            {[0, 1, 2].map((i) => <Dot key={i} t={t} i={i} accent={accent} glow={glow} />)}
        </View>
    );
}

const styles = StyleSheet.create({
    pill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        height: 28,
        paddingHorizontal: 13,
        borderRadius: 14,
        borderTopLeftRadius: 5,
        backgroundColor: '#16202E',
        borderWidth: 1,
        borderColor: '#374151',
        alignSelf: 'flex-start',
    },
    bare: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    dotSlot: { width: 7, height: 7, alignItems: 'center', justifyContent: 'center' },
    glow: { position: 'absolute', width: 20, height: 20, borderRadius: 10 },
    dot: { width: 7, height: 7, borderRadius: 3.5 },
});

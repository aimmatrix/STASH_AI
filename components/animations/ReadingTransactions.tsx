// components/animations/ReadingTransactions.tsx
//
// B2 — "Reading your transactions…" screenshot scan loop. A tilted screenshot
// of a transaction list; an emerald beam sweeps top→bottom, each row it crosses
// flashes emerald and a clean transaction chip detaches and stacks to the right;
// the stack pulses once and fades, then restart. Ported 1:1 from the Claude
// Design export (all-2/Reading Transactions.dc.html). Transform + opacity only,
// one looping clock. LOOP = 3000ms. Calm — no reward burst (that's B3).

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

const LOOP = 3000;
const EM = '#10B981';
const EM_L = '#34D8A4';

function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function seg(t: number, s: number, d: number) { 'worklet'; return clamp((t - s) / d, 0, 1); }
function lerp(a: number, b: number, p: number) { 'worklet'; return a + (b - a) * p; }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }

const LINE_Y = [74, 132, 190, 248];
const PAGE_TOP = 18;
const TCROSS = [688, 992, 1296, 1601];
const START_T = [728, 1032, 1336, 1641];
const SLOT_Y = [86, 128, 170, 212];

// Emerald row flash + icon overlay as the beam crosses a row (inside the page).
function RowGlow({ t, i }: { t: SharedValue<number>; i: number }) {
    const y = LINE_Y[i];
    const flash = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - Math.abs(t.value - TCROSS[i]) / 240) }));
    return (
        <>
            <Animated.View style={[{ position: 'absolute', left: 8, top: y - 5, width: 134, height: 27, borderRadius: 7, backgroundColor: 'rgba(16,185,129,0.16)' }, flash]} />
            <Animated.View style={[{ position: 'absolute', left: 16, top: y, width: 18, height: 18, borderRadius: 5, backgroundColor: 'rgba(52,216,164,0.75)' }, flash]} />
        </>
    );
}

// Extracted transaction chip: detaches from a row, arcs right, stacks; pulse+fade.
function Chip({ t, i }: { t: SharedValue<number>; i: number }) {
    const sy = PAGE_TOP + LINE_Y[i];
    const style = useAnimatedStyle(() => {
        const tr = eOut(seg(t.value, START_T[i], 520));
        const cx = lerp(150, 236, tr);
        const cy = lerp(sy, SLOT_Y[i], tr) - 10 * Math.sin(Math.PI * tr);
        const tick = 1 + 0.05 * Math.sin(Math.PI * clamp((t.value - 2300) / 260, 0, 1));
        const chipFade = 1 - clamp(seg(t.value, 2520, 320), 0, 1) ** 3;
        const ap = clamp(seg(t.value, START_T[i], 120), 0, 1) * chipFade;
        return {
            opacity: Math.max(0, ap),
            transform: [{ translateX: cx - 40 }, { translateY: cy - 10 }, { scale: tick }],
        };
    });
    return (
        <Animated.View style={[styles.chip, style]}>
            <View style={styles.chipDot} />
            <View style={styles.chipMerchant} />
            <View style={styles.chipAmount} />
        </Animated.View>
    );
}

// Emerald beam sweeping down the page.
function Beam({ t }: { t: SharedValue<number> }) {
    const style = useAnimatedStyle(() => {
        const beamY = lerp(PAGE_TOP, 304, seg(t.value, 300, 1500));
        const bo = clamp(seg(t.value, 300, 90), 0, 1) * (1 - clamp(seg(t.value, 1720, 90), 0, 1));
        return { opacity: Math.max(0, bo), transform: [{ translateY: beamY }] };
    });
    return (
        <Animated.View
            style={[{ position: 'absolute', left: 4, top: 0, width: 172, height: 2, backgroundColor: EM_L, shadowColor: EM_L, shadowOpacity: 0.72, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } }, style]}
        />
    );
}

export function ReadingTransactions() {
    const t = useSharedValue(0);
    React.useEffect(() => {
        t.value = withRepeat(withTiming(LOOP, { duration: LOOP, easing: Easing.linear }), -1, false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <View style={styles.stage} pointerEvents="none">
            {/* Tilted screenshot page (static frame + rows) */}
            <View style={styles.page}>
                <View style={{ position: 'absolute', left: 16, top: 18, width: 84, height: 9, borderRadius: 3, backgroundColor: 'rgba(156,163,175,0.20)' }} />
                <View style={{ position: 'absolute', right: 14, top: 15, width: 14, height: 14, borderRadius: 7, backgroundColor: 'rgba(156,163,175,0.13)' }} />
                {LINE_Y.map((y, i) => (
                    <React.Fragment key={`row${i}`}>
                        <View style={{ position: 'absolute', left: 16, top: y, width: 18, height: 18, borderRadius: 5, backgroundColor: 'rgba(156,163,175,0.16)' }} />
                        <View style={{ position: 'absolute', left: 42, top: y + 4, width: 70, height: 7, borderRadius: 4, backgroundColor: 'rgba(156,163,175,0.20)' }} />
                        <View style={{ position: 'absolute', left: 120, top: y + 4, width: 16, height: 7, borderRadius: 4, backgroundColor: 'rgba(156,163,175,0.15)' }} />
                    </React.Fragment>
                ))}
                {[0, 1, 2, 3].map((i) => <RowGlow key={`glow${i}`} t={t} i={i} />)}
            </View>
            <Beam t={t} />
            {[0, 1, 2, 3].map((i) => <Chip key={`chip${i}`} t={t} i={i} />)}
        </View>
    );
}

const styles = StyleSheet.create({
    stage: { width: 300, height: 360, alignSelf: 'center' },
    page: {
        position: 'absolute',
        left: 15,
        top: 18,
        width: 150,
        height: 286,
        transform: [{ rotate: '3deg' }],
        backgroundColor: '#1F2937',
        borderWidth: 1,
        borderColor: '#374151',
        borderRadius: 14,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOpacity: 0.38,
        shadowRadius: 17,
        shadowOffset: { width: 0, height: 14 },
    },
    chip: {
        position: 'absolute',
        left: 0,
        top: 0,
        width: 80,
        height: 20,
        borderRadius: 6,
        backgroundColor: '#16202E',
        borderWidth: 1,
        borderColor: '#374151',
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        gap: 7,
        shadowColor: '#000',
        shadowOpacity: 0.3,
        shadowRadius: 5,
        shadowOffset: { width: 0, height: 3 },
    },
    chipDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: EM },
    chipMerchant: { width: 24, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.8)' },
    chipAmount: { width: 14, height: 4, borderRadius: 2, backgroundColor: EM_L, marginLeft: 'auto' },
});

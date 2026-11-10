// components/animations/BuildingFinancialDNA.tsx
//
// B1 — "Building your financial DNA…" onboarding budget loader.
// Ported 1:1 from the Claude Design export (all-2/Building Financial DNA.dc.html):
// cream bills drift in → an emerald scanline dissolves them into data dots →
// the dots arc into budget bars → an emerald reward pulse → handback to dots →
// seamless restart. Transform + opacity only, driven by ONE linear clock on the
// UI thread (the splash-screen pattern), LOOP = 3500ms.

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
import { MAX_FONT_SCALE } from '../fontScaleCap';

const LOOP = 3500;

// ── Easing + utils (verbatim from the export, as worklets) ───────────────────
function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function seg(t: number, s: number, d: number) { 'worklet'; return clamp((t - s) / d, 0, 1); }
function lerp(a: number, b: number, p: number) { 'worklet'; return a + (b - a) * p; }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }       // settle
function eIn(p: number) { 'worklet'; return p * p * p; }                      // gravity
function eInOut(p: number) { 'worklet'; return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }

const CREAM = '#F5F0E6';
const EM = '#10B981';
const EM_L = '#34D8A4';
const BAR_Y = [210, 246, 282, 318];
const BAR_W = [150, 122, 94, 66];
const BAR_OPAC = [1, 0.82, 0.64, 0.48];
const LABELS = ['Food', 'Bills', 'Savings', 'Fun'];

type Bill = { cx: number; cy: number; rot: number; rotS: number; dx0: number; dy0: number; delay: number; d0: number; d1: number };
const BILLS: Bill[] = [
    { cx: 118, cy: 92, rot: -8, rotS: -16, dx0: -265, dy0: 0, delay: 0, d0: 920, d1: 1230 },
    { cx: 182, cy: 124, rot: 7, rotS: 15, dx0: 265, dy0: 0, delay: 120, d0: 1230, d1: 1560 },
    { cx: 150, cy: 104, rot: -3, rotS: -11, dx0: 0, dy0: -300, delay: 240, d0: 1060, d1: 1380 },
];
const SPX = [-14, 12, -5, 16];
const SPY = [-12, 9, 15, -7];

// ── Glow bloom (phase 4) ─────────────────────────────────────────────────────
function Glow({ t }: { t: SharedValue<number> }) {
    const style = useAnimatedStyle(() => {
        const g = seg(t.value, 2620, 500);
        const gs = lerp(0.4, 1.5, eOut(g));
        const go = Math.sin(Math.PI * g) * 0.85;
        return { opacity: Math.max(0, go), transform: [{ scale: gs }] };
    });
    return (
        <Animated.View
            pointerEvents="none"
            style={[{ position: 'absolute', left: 150 - 150, top: 264 - 150, width: 300, height: 300, borderRadius: 150, backgroundColor: 'rgba(16,185,129,0.18)' }, style]}
        />
    );
}

// ── Ring shockwave (phase 4) ─────────────────────────────────────────────────
function Ring({ t }: { t: SharedValue<number> }) {
    const style = useAnimatedStyle(() => {
        const r = seg(t.value, 2660, 520);
        const rs = lerp(0.3, 2.5, eOut(r));
        const ro = (1 - r) * clamp(r * 6, 0, 1) * 0.9;
        return { opacity: Math.max(0, ro), transform: [{ scale: rs }] };
    });
    return (
        <Animated.View
            pointerEvents="none"
            style={[{ position: 'absolute', left: 150 - 35, top: 264 - 35, width: 70, height: 70, borderRadius: 35, borderWidth: 2, borderColor: EM_L }, style]}
        />
    );
}

// ── Budget bar (phase 3) + its label ─────────────────────────────────────────
function Bar({ t, i }: { t: SharedValue<number>; i: number }) {
    const fs = 1700 + i * 150;
    const barStyle = useAnimatedStyle(() => {
        const fade = 1 - eIn(seg(t.value, 3150, 300));
        const fillP = eOut(seg(t.value, fs, 420));
        const pulse = 1 + 0.05 * Math.sin(Math.PI * clamp((t.value - 2600) / 240, 0, 1));
        const ap = clamp(seg(t.value, fs, 120), 0, 1);
        return {
            width: BAR_W[i] * fillP,
            opacity: BAR_OPAC[i] * ap * fade,
            transform: [{ scaleY: pulse }],
        };
    });
    const labelStyle = useAnimatedStyle(() => {
        const fade = 1 - eIn(seg(t.value, 3150, 300));
        const lap = clamp(seg(t.value, fs - 80, 220), 0, 1);
        return { opacity: lap * fade };
    });
    return (
        <>
            <Animated.View style={[{ position: 'absolute', left: 78, top: BAR_Y[i] - 7.5, height: 15, borderRadius: 8, backgroundColor: EM }, barStyle]} />
            <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[{ position: 'absolute', left: 0, width: 66, top: BAR_Y[i] - 7, textAlign: 'right', color: '#9CA3AF', fontSize: 11, fontWeight: '500', fontFamily: 'Inter_500Medium' }, labelStyle]}
            >
                {LABELS[i]}
            </Animated.Text>
        </>
    );
}

// ── Cream bill (phase 1 → dissolve in phase 2) ───────────────────────────────
function BillView({ t, b }: { t: SharedValue<number>; b: number }) {
    const B = BILLS[b];
    const style = useAnimatedStyle(() => {
        const eo = eOut(seg(t.value, B.delay, 560));
        const dis = seg(t.value, B.d0, B.d1 - B.d0);
        const dx = lerp(B.dx0, 0, eo);
        const dy = lerp(B.dy0, 0, eo);
        const rot = lerp(B.rotS, B.rot, eo);
        const sc = lerp(1, 0.5, eIn(dis));
        const op = clamp(seg(t.value, B.delay, 180), 0, 1) * (1 - dis);
        return {
            opacity: Math.max(0, op),
            transform: [{ translateX: dx }, { translateY: dy }, { rotate: `${rot}deg` }, { scale: sc }],
        };
    });
    return (
        <Animated.View
            pointerEvents="none"
            style={[{ position: 'absolute', left: B.cx - 43, top: B.cy - 27, width: 86, height: 54, borderRadius: 8, backgroundColor: CREAM, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 6 } }, style]}
        >
            <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 26, color: 'rgba(17,24,39,0.18)' }}>$</Animated.Text>
        </Animated.View>
    );
}

// ── Scanline (phase 2) ───────────────────────────────────────────────────────
function Scanline({ t }: { t: SharedValue<number> }) {
    const style = useAnimatedStyle(() => {
        const sp = eInOut(seg(t.value, 760, 940));
        const sy = lerp(55, 170, sp);
        const so = clamp(seg(t.value, 760, 90), 0, 1) * (1 - clamp(seg(t.value, 1620, 80), 0, 1));
        return { opacity: Math.max(0, so), transform: [{ translateY: sy }] };
    });
    return (
        <Animated.View
            pointerEvents="none"
            style={[{ position: 'absolute', left: 150 - 105, top: 0, width: 210, height: 2, backgroundColor: EM_L, shadowColor: EM_L, shadowOpacity: 0.75, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } }, style]}
        />
    );
}

// ── Data dot (phase 2→3): bill dissolves into a dot that arcs into a bar ──────
function Dot({ t, k }: { t: SharedValue<number>; k: number }) {
    const b = Math.floor(k / 4);
    const bar = k % 4;
    const B = BILLS[b];
    const sx = B.cx + SPX[bar];
    const sy = B.cy + SPY[bar];
    const ts = 1640 + bar * 60 + b * 25;
    const style = useAnimatedStyle(() => {
        const appear = clamp(seg(t.value, B.d0, 130), 0, 1);
        const tr = eInOut(seg(t.value, ts, 560));
        const pre = clamp((t.value - B.d0) / Math.max(1, ts - B.d0), 0, 1);
        const cx = lerp(sx, 82, tr);
        const cy = lerp(sy - 6 * pre, BAR_Y[bar], tr) - 34 * Math.sin(Math.PI * tr);
        const op = appear * (1 - clamp((tr - 0.72) / 0.28, 0, 1));
        return {
            opacity: Math.max(0, op),
            transform: [{ translateX: cx - 3.5 }, { translateY: cy - 3.5 }],
        };
    });
    return (
        <Animated.View
            pointerEvents="none"
            style={[{ position: 'absolute', left: 0, top: 0, width: 7, height: 7, borderRadius: 3.5, backgroundColor: EM_L, shadowColor: EM_L, shadowOpacity: 0.7, shadowRadius: 4, shadowOffset: { width: 0, height: 0 } }, style]}
        />
    );
}

// ── Handback dot (bars dissolve back to dots before restart) ─────────────────
const HANDBACK_DIRS = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
function HandbackDot({ t, i }: { t: SharedValue<number>; i: number }) {
    const style = useAnimatedStyle(() => {
        const d = seg(t.value, 3150, 300);
        const de = eOut(d);
        const op = clamp(d * 6, 0, 1) * (1 - d);
        return {
            opacity: Math.max(0, op),
            transform: [
                { translateX: 120 + HANDBACK_DIRS[i][0] * 46 * de - 3.5 },
                { translateY: BAR_Y[i] - 28 * de - 3.5 },
            ],
        };
    });
    return (
        <Animated.View
            pointerEvents="none"
            style={[{ position: 'absolute', left: 0, top: 0, width: 7, height: 7, borderRadius: 3.5, backgroundColor: EM_L }, style]}
        />
    );
}

/**
 * The looping budget-building stage. Renders into a fixed 300×360 box; the
 * caller stacks the title + cycling subtext beneath it (BudgetGeneratingLoader).
 */
export function BuildingFinancialDNA() {
    const t = useSharedValue(0);

    React.useEffect(() => {
        t.value = withRepeat(
            withTiming(LOOP, { duration: LOOP, easing: Easing.linear }),
            -1,
            false,
        );
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <View style={styles.stage} pointerEvents="none">
            <Glow t={t} />
            {[0, 1, 2, 3].map((i) => <Bar key={`bar${i}`} t={t} i={i} />)}
            {[0, 1, 2].map((b) => <BillView key={`bill${b}`} t={t} b={b} />)}
            <Scanline t={t} />
            {Array.from({ length: 12 }, (_, k) => <Dot key={`dot${k}`} t={t} k={k} />)}
            <Ring t={t} />
            {[0, 1, 2, 3].map((i) => <HandbackDot key={`hb${i}`} t={t} i={i} />)}
        </View>
    );
}

const styles = StyleSheet.create({
    stage: {
        width: 300,
        height: 360,
        alignSelf: 'center',
    },
});

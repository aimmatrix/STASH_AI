// components/animations/MonthlyAuditScan.tsx
//
// B4 — "Analysing Financial Data…" monthly-audit loader. An examination: an
// emerald ring lens glides an S-path over a month grid; squares brighten and
// scale under it; amber "leak" days pop a dot that docks into a findings row.
// Ported 1:1 from the Claude Design export (all-2/Monthly Audit.dc.html).
// Transform + opacity only, one looping clock. LOOP = 3600ms.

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

const LOOP = 3600;
const COLS = 5, ROWS = 6, GX = 54, GY = 96, CELL = 38, PAD = 5;
const SQ = CELL - 2 * PAD;
const SURF = '#1F2937';
const EM_L = '#34D8A4';
const AMBER = '#F59E0B';

const AMBER_CELLS = [{ c: 1, r: 1 }, { c: 3, r: 2 }, { c: 2, r: 4 }];
const INCOME_CELLS = [{ c: 0, r: 0 }, { c: 4, r: 1 }, { c: 4, r: 5 }, { c: 0, r: 3 }];
const FIND_SLOTS = [104, 140, 176];

function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function seg(t: number, s: number, d: number) { 'worklet'; return clamp((t - s) / d, 0, 1); }
function lerp(a: number, b: number, p: number) { 'worklet'; return a + (b - a) * p; }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }
function eInOut(p: number) { 'worklet'; return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }

function cellCenter(c: number, r: number) { return { x: GX + c * CELL + CELL / 2, y: GY + r * CELL + CELL / 2 }; }

// Lens S-path position for param u (worklet — used inside square styles).
function lensX(u: number) { 'worklet'; return lerp(73, 225, 0.5 - 0.5 * Math.cos(Math.PI * u * 3)); }
function lensY(u: number) { 'worklet'; return lerp(115, 305, u); }

// Precompute (plain JS) the ms each amber cell's leak-dot pops (lens nearest it).
const AMBER_POP_T = AMBER_CELLS.map((a) => {
    const ctr = cellCenter(a.c, a.r);
    let best = 1e9, bestT = 420;
    for (let tt = 420; tt <= 3000; tt += 30) {
        const u = eInOut(clamp((tt - 420) / 2580, 0, 1));
        const px = lerp(73, 225, 0.5 - 0.5 * Math.cos(Math.PI * u * 3));
        const py = lerp(115, 305, u);
        const dd = Math.hypot(px - ctr.x, py - ctr.y);
        if (dd < best) { best = dd; bestT = tt; }
    }
    return bestT;
});

function Square({ t, c, r }: { t: SharedValue<number>; c: number; r: number }) {
    const ctr = cellCenter(c, r);
    const isAmber = AMBER_CELLS.some((a) => a.c === c && a.r === r);
    const isInc = INCOME_CELLS.some((a) => a.c === c && a.r === r);
    const bg = isAmber ? 'rgba(245,158,11,0.32)' : isInc ? 'rgba(16,185,129,0.30)' : SURF;
    const style = useAnimatedStyle(() => {
        const gridFade = clamp(seg(t.value, 0, 520), 0, 1) * (1 - clamp(seg(t.value, 3300, 300), 0, 1));
        const appear = clamp(seg(t.value, (r * COLS + c) * 14, 240), 0, 1);
        const lensOn = t.value >= 360 && t.value <= 3120;
        const u = eInOut(seg(t.value, 420, 2580));
        const d = Math.hypot(ctr.x - lensX(u), ctr.y - lensY(u));
        const infl = lensOn ? clamp(1 - d / 30, 0, 1) : 0;
        const brighten = 0.62 + 0.38 * infl;
        return { opacity: gridFade * appear * brighten, transform: [{ scale: 1 + 0.15 * infl }] };
    });
    return (
        <Animated.View
            style={[{ position: 'absolute', left: ctr.x - SQ / 2, top: ctr.y - SQ / 2, width: SQ, height: SQ, borderRadius: 7, backgroundColor: bg, borderWidth: 1, borderColor: '#374151' }, style]}
        />
    );
}

function Lens({ t }: { t: SharedValue<number> }) {
    const glow = useAnimatedStyle(() => {
        const lensOn = t.value >= 360 && t.value <= 3120;
        const lop = lensOn ? clamp(seg(t.value, 360, 160), 0, 1) * (1 - clamp(seg(t.value, 2980, 140), 0, 1)) : 0;
        const u = eInOut(seg(t.value, 420, 2580));
        return { opacity: lop, transform: [{ translateX: lensX(u) - 44 }, { translateY: lensY(u) - 44 }] };
    });
    const ring = useAnimatedStyle(() => {
        const lensOn = t.value >= 360 && t.value <= 3120;
        const lop = lensOn ? clamp(seg(t.value, 360, 160), 0, 1) * (1 - clamp(seg(t.value, 2980, 140), 0, 1)) : 0;
        const u = eInOut(seg(t.value, 420, 2580));
        return { opacity: lop, transform: [{ translateX: lensX(u) - 26 }, { translateY: lensY(u) - 26 }] };
    });
    return (
        <>
            <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 88, height: 88, borderRadius: 44, backgroundColor: 'rgba(16,185,129,0.12)' }, glow]} />
            <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: EM_L, shadowColor: EM_L, shadowOpacity: 0.5, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } }, ring]} />
        </>
    );
}

function LeakDot({ t, i }: { t: SharedValue<number>; i: number }) {
    const ctr = cellCenter(AMBER_CELLS[i].c, AMBER_CELLS[i].r);
    const popT = AMBER_POP_T[i];
    const style = useAnimatedStyle(() => {
        const gridFade = clamp(seg(t.value, 0, 520), 0, 1) * (1 - clamp(seg(t.value, 3300, 300), 0, 1));
        const dp = seg(t.value, popT, 620);
        if (t.value < popT) return { opacity: 0, transform: [{ translateX: ctr.x - 4.5 }, { translateY: ctr.y - 4.5 }, { scale: 1 }] };
        if (dp < 1) {
            const e = eOut(dp);
            const x = lerp(ctr.x, FIND_SLOTS[i], e);
            const y = lerp(ctr.y, 64, e) - 18 * Math.sin(Math.PI * dp);
            return { opacity: gridFade, transform: [{ translateX: x - 4.5 }, { translateY: y - 4.5 }, { scale: lerp(1.3, 1, e) }] };
        }
        // docked in the findings row until the reset
        const docked = t.value < 3250 ? gridFade : 0;
        return { opacity: docked, transform: [{ translateX: FIND_SLOTS[i] - 4.5 }, { translateY: 64 - 4.5 }, { scale: 1 }] };
    });
    return (
        <Animated.View
            style={[{ position: 'absolute', left: 0, top: 0, width: 9, height: 9, borderRadius: 4.5, backgroundColor: AMBER, shadowColor: AMBER, shadowOpacity: 0.6, shadowRadius: 5, shadowOffset: { width: 0, height: 0 } }, style]}
        />
    );
}

export function MonthlyAuditScan() {
    const t = useSharedValue(0);
    React.useEffect(() => {
        t.value = withRepeat(withTiming(LOOP, { duration: LOOP, easing: Easing.linear }), -1, false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const labelStyle = useAnimatedStyle(() => ({
        opacity: clamp(seg(t.value, 200, 300), 0, 1) * (1 - clamp(seg(t.value, 3300, 250), 0, 1)),
    }));

    const cells: React.ReactNode[] = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) cells.push(<Square key={`sq${r}-${c}`} t={t} c={c} r={r} />);

    return (
        <View style={styles.stage} pointerEvents="none">
            <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.findLabel, labelStyle]}>Leaks found</Animated.Text>
            {cells}
            <Lens t={t} />
            {[0, 1, 2].map((i) => <LeakDot key={`leak${i}`} t={t} i={i} />)}
        </View>
    );
}

const styles = StyleSheet.create({
    stage: { width: 300, height: 360, alignSelf: 'center' },
    findLabel: {
        position: 'absolute', left: 54, top: 58, color: '#9CA3AF',
        fontFamily: 'Inter_600SemiBold', fontWeight: '600', fontSize: 11, letterSpacing: 0.4,
    },
});

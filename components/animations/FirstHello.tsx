// components/animations/FirstHello.tsx
//
// "First Hello" — onboarding step-1 header loop. A loose constellation of
// emerald/cream squares drifts in slow ambient motion, assembles every 6s
// into the stepping-bar trio (the Stash mark), holds a beat, and relaxes
// back into drift. Ported 1:1 from the Claude Design export
// (onboard/Piece1-FirstHello.dc.html). Transform + opacity only, one looping
// clock. LOOP = 6000ms.
//
// Envelope (global; per-node delay 0–380ms staggered bottom→top):
//   0–1500 ambient · 1500–2650 assemble (cubic in-out) · 2650–4050 hold ·
//   4050–5200 relax · 5200–6000 ambient → seamless wrap.
// Ambient drift = anchor + amp·sin(t·w + phase), w = 2π·k/LOOP (k integer)
// so the drift is continuous across the wrap.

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
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

const LOOP = 6000;
const TAU = Math.PI * 2;
const FRAME_W = 390;
const FRAME_H = 160;

const DEEP = '#0B8C63';
const EM = '#10B981';
const LITE = '#34D8A4';
const CREAM = '#F5F0E6';

function clamp01(x: number) { 'worklet'; return Math.max(0, Math.min(1, x)); }
function easeInOut(t: number) {
    'worklet';
    const p = clamp01(t);
    return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}
// 0→1 assemble envelope; <=0 input (delayed nodes before their start) stays 0.
function envelope(tt: number) {
    'worklet';
    if (tt <= 1500) return 0;
    if (tt < 2650) return easeInOut((tt - 1500) / 1150);
    if (tt < 4050) return 1;
    if (tt < 5200) return 1 - easeInOut((tt - 4050) / 1150);
    return 0;
}

// [cx, cy, size, bg, anchorX, anchorY, ambientOpacity, assembledOpacity, delay]
const DEFS: [number, number, number, string, number, number, number, number, number][] = [
    [177, 104, 14, DEEP, 70, 55, 0.70, 0.95, 0],
    [177, 86, 14, EM, 315, 40, 0.72, 1.00, 160],
    [195, 104, 14, DEEP, 120, 120, 0.68, 0.95, 20],
    [195, 86, 14, EM, 250, 30, 0.74, 1.00, 180],
    [195, 68, 14, LITE, 45, 95, 0.78, 1.00, 280],
    [213, 104, 14, DEEP, 340, 110, 0.66, 0.95, 40],
    [213, 86, 14, EM, 160, 35, 0.74, 1.00, 200],
    [213, 68, 14, LITE, 300, 130, 0.80, 1.00, 300],
    [213, 50, 16, LITE, 90, 30, 0.85, 1.00, 380],   // emerald cap (hero)
    [177, 121, 10, CREAM, 260, 125, 0.45, 0.55, 80], // cream "paper" baseline
    [195, 121, 10, CREAM, 130, 28, 0.50, 0.55, 100],
    [213, 121, 10, CREAM, 350, 60, 0.42, 0.55, 120],
];

const NODES = DEFS.map((d, i) => {
    const [cx, cy, size, bg, mx, my, ambO, asmO, delay] = d;
    return {
        w: size,
        h: size,
        r: size > 12 ? 3 : 2,
        bg,
        isCream: bg === CREAM,
        tx: cx - size / 2,
        ty: cy - size / 2,
        mx,
        my,
        axAmp: 6 + (i % 4) * 1.6,
        ayAmp: 5 + (i % 3) * 1.4,
        axW: TAU * ((i % 2) + 1) / LOOP,
        ayW: TAU * (i % 3 === 0 ? 2 : 1) / LOOP,
        axPh: i * 0.7,
        ayPh: i * 1.3 + 0.5,
        rot: ((i * 43) % 46) - 23,
        rotAmp: 3 + (i % 3),
        rotW: TAU / LOOP,
        rotPh: i * 1.1,
        ambScale: 0.9 + (i % 3) * 0.03,
        ambO,
        asmO,
        delay,
    };
});
type Node = typeof NODES[number];

function Square({ t, n }: { t: SharedValue<number>; n: Node }) {
    const style = useAnimatedStyle(() => {
        const time = t.value;
        const a = envelope(time - n.delay);
        const ax = n.mx + n.axAmp * Math.sin(time * n.axW + n.axPh);
        const ay = n.my + n.ayAmp * Math.sin(time * n.ayW + n.ayPh);
        const x = ax + (n.tx - ax) * a;
        const y = ay + (n.ty - ay) * a;
        const rot = (n.rot + n.rotAmp * Math.sin(time * n.rotW + n.rotPh)) * (1 - a);
        const s = n.ambScale + (1 - n.ambScale) * a;
        return {
            opacity: n.ambO + (n.asmO - n.ambO) * a,
            transform: [{ translateX: x }, { translateY: y }, { rotate: `${rot}deg` }, { scale: s }],
        };
    });
    return (
        <Animated.View
            style={[
                {
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    width: n.w,
                    height: n.h,
                    borderRadius: n.r,
                    backgroundColor: n.bg,
                    borderWidth: 1,
                    borderColor: n.isCream ? 'rgba(245,240,230,0.20)' : 'rgba(255,255,255,0.07)',
                },
                style,
            ]}
        />
    );
}

// Pre-blurred static radial glow; only its opacity animates.
function Glow({ t, x, y, size, color, stopOpacity, peak }: {
    t: SharedValue<number>; x: number; y: number; size: number;
    color: string; stopOpacity: number; peak: number;
}) {
    const style = useAnimatedStyle(() => ({ opacity: peak * envelope(t.value) }));
    return (
        <Animated.View style={[{ position: 'absolute', left: x, top: y, width: size, height: size }, style]} pointerEvents="none">
            <Svg width={size} height={size}>
                <Defs>
                    <RadialGradient id={`fhGlow${size}`} cx="50%" cy="50%" r="50%">
                        <Stop offset="0%" stopColor={color} stopOpacity={stopOpacity} />
                        <Stop offset="70%" stopColor={color} stopOpacity={0} />
                    </RadialGradient>
                </Defs>
                <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#fhGlow${size})`} />
            </Svg>
        </Animated.View>
    );
}

export function FirstHello() {
    const t = useSharedValue(0);
    React.useEffect(() => {
        t.value = withRepeat(withTiming(LOOP, { duration: LOOP, easing: Easing.linear }), -1, false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <View style={styles.stage} pointerEvents="none">
            <View style={styles.frame}>
                <Glow t={t} x={109} y={-6} size={172} color={EM} stopOpacity={0.5} peak={0.22} />
                <Glow t={t} x={167} y={4} size={92} color={LITE} stopOpacity={0.65} peak={0.85} />
                {NODES.map((n, i) => <Square key={i} t={t} n={n} />)}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    stage: {
        width: '100%',
        height: FRAME_H,
        overflow: 'hidden',
        alignItems: 'center',
    },
    frame: {
        width: FRAME_W,
        height: FRAME_H,
    },
});

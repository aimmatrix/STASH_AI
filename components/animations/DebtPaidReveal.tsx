// components/animations/DebtPaidReveal.tsx
//
// B8 — Debt paid off. ONE-SHOT (~2.0s) inline card: a red progress bar sits 92%
// full and trembles; an emerald coin drops on the gap filling it to 100%; an
// emerald bar sweeps left→right ON TOP (transform-only "recolor") with a glow +
// ring; the bar lifts and "Debt free" settles with particles. Red lives only in
// the first half; the end state is pure emerald. Ported 1:1 from the Claude
// Design export (all-2/Debt Paid Off.dc.html). Transform + opacity only.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import { Text } from '../Text';
import { MAX_FONT_SCALE } from '../fontScaleCap';

const END = 2000;
const BARW = 306;
const BY = 64;
const RED = '#EF4444';
const EM = '#10B981';
const EM_L = '#34D8A4';

function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function seg(t: number, s: number, d: number) { 'worklet'; return clamp((t - s) / d, 0, 1); }
function lerp(a: number, b: number, p: number) { 'worklet'; return a + (b - a) * p; }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }
function eIn(p: number) { 'worklet'; return p * p * p; }
function backOut(p: number) { 'worklet'; const s = 1.6, q = p - 1; return 1 + (s + 1) * q * q * q + s * q * q; }

function Particle({ t, i }: { t: SharedValue<number>; i: number }) {
    const style = useAnimatedStyle(() => {
        const rp = seg(t.value, 1420, 520);
        const e = eOut(rp);
        const op = clamp(rp * 5, 0, 1) * (1 - rp);
        const ang = -Math.PI / 2 + (i - 2) * 0.34;
        const x = lerp(0, Math.cos(ang) * 60, e);
        const y = Math.sin(ang) * 50 * e + 70 * rp * rp;
        return { opacity: Math.max(0, op), transform: [{ translateX: x }, { translateY: y }] };
    });
    return <Animated.View style={[{ position: 'absolute', right: 40, top: BY, width: 6, height: 6, borderRadius: 3, backgroundColor: i % 2 ? '#F5F0E6' : EM_L }, style]} />;
}

export function DebtPaidReveal({ onDone }: { onDone?: () => void }) {
    const t = useSharedValue(0);
    React.useEffect(() => {
        t.value = withTiming(END, { duration: END, easing: Easing.linear }, (finished) => {
            if (finished && onDone) runOnJS(onDone)();
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const trackStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -6 * eOut(seg(t.value, 1520, 360)) }] }));
    const redStyle = useAnimatedStyle(() => {
        const lift = -6 * eOut(seg(t.value, 1520, 360));
        const tremble = t.value < 720 ? Math.sin(t.value / 38) : 0;
        const redFill = lerp(0.92, 1, eOut(seg(t.value, 760, 280)));
        return { transform: [{ translateY: lift + tremble }, { scaleX: redFill }] };
    });
    const emStyle = useAnimatedStyle(() => {
        const lift = -6 * eOut(seg(t.value, 1520, 360));
        return { opacity: clamp(seg(t.value, 1060, 120), 0, 1), transform: [{ translateY: lift }, { scaleX: eOut(seg(t.value, 1060, 480)) }] };
    });
    const redCoinStyle = useAnimatedStyle(() => {
        const lift = -6 * eOut(seg(t.value, 1520, 360));
        const tremble = t.value < 720 ? Math.sin(t.value / 38) : 0;
        const cop = clamp(seg(t.value, 0, 200), 0, 1) * (1 - clamp(seg(t.value, 760, 200), 0, 1));
        return { opacity: Math.max(0, cop), transform: [{ translateY: lift + tremble }] };
    });
    const hitCoinStyle = useAnimatedStyle(() => {
        const dp = seg(t.value, 600, 320);
        let y = lerp(BY - 96, BY, eIn(clamp(dp / 0.86, 0, 1)));
        let sx = 1, sy = 1, op = clamp(seg(t.value, 600, 120), 0, 1);
        if (dp > 0.78 && dp < 1) { const q = Math.sin(Math.PI * ((dp - 0.78) / 0.22)); sy = 1 - 0.3 * q; sx = 1 + 0.26 * q; }
        if (t.value >= 920) { const sink = seg(t.value, 920, 160); op *= (1 - sink); sx = lerp(1, 0.5, sink); sy = sx; y = BY; }
        return { opacity: Math.max(0, op), transform: [{ translateY: y - BY }, { scaleX: sx }, { scaleY: sy }] };
    });
    const glowStyle = useAnimatedStyle(() => {
        const lift = -6 * eOut(seg(t.value, 1520, 360));
        const g = seg(t.value, 1380, 420);
        return { opacity: Math.max(0, Math.sin(Math.PI * g) * 0.55), transform: [{ translateY: lift }, { scale: lerp(0.5, 1.2, eOut(g)) }] };
    });
    const ringStyle = useAnimatedStyle(() => {
        const lift = -6 * eOut(seg(t.value, 1520, 360));
        const r = seg(t.value, 1400, 420);
        return { opacity: clamp(r * 6, 0, 1) * (1 - r) * 0.8, transform: [{ translateY: lift }, { scale: lerp(0.5, 2.2, eOut(r)) }] };
    });
    const freeStyle = useAnimatedStyle(() => ({
        opacity: clamp(seg(t.value, 1540, 180), 0, 1),
        transform: [{ scale: lerp(0.6, 1, backOut(seg(t.value, 1540, 360))) }],
    }));

    return (
        <View style={styles.stage} pointerEvents="none">
            <Animated.View style={[styles.track, trackStyle]} />
            <Animated.View style={[styles.redbar, redStyle]} />
            <Animated.View style={[styles.embar, emStyle]} />
            <Animated.View style={[styles.redcoin, redCoinStyle]} />
            <Animated.View style={[styles.hitcoin, hitCoinStyle]}>
                <Text style={styles.hitDollar} translate={false}>$</Text>
            </Animated.View>
            <Animated.View style={[styles.glow, glowStyle]} />
            <Animated.View style={[styles.ring, ringStyle]} />
            <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.free, freeStyle]}>Debt free</Animated.Text>
            {[0, 1, 2, 3, 4].map((i) => <Particle key={`p${i}`} t={t} i={i} />)}
        </View>
    );
}

const styles = StyleSheet.create({
    stage: { width: BARW, height: 120, alignSelf: 'center' },
    track: { position: 'absolute', left: 0, right: 0, top: BY - 8, height: 16, borderRadius: 8, backgroundColor: '#16202E', borderWidth: 1, borderColor: '#374151' },
    redbar: { position: 'absolute', left: 2, top: BY - 6, width: BARW - 4, height: 12, borderRadius: 6, backgroundColor: RED, transformOrigin: '0% 50%' },
    embar: { position: 'absolute', left: 2, top: BY - 6, width: BARW - 4, height: 12, borderRadius: 6, backgroundColor: EM, transformOrigin: '0% 50%' },
    redcoin: { position: 'absolute', left: BARW * 0.92 - 8, top: BY - 10, width: 20, height: 20, borderRadius: 10, backgroundColor: RED },
    hitcoin: { position: 'absolute', left: BARW * 0.94 - 12, top: BY - 12, width: 24, height: 24, borderRadius: 12, backgroundColor: EM, alignItems: 'center', justifyContent: 'center' },
    hitDollar: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 11, color: 'rgba(6,40,28,0.6)' },
    glow: { position: 'absolute', right: -6, top: BY - 60, width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(16,185,129,0.18)' },
    ring: { position: 'absolute', right: 12, top: BY - 26, width: 52, height: 52, borderRadius: 26, borderWidth: 2, borderColor: EM_L },
    free: { position: 'absolute', left: 0, top: 8, color: EM, fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 20, letterSpacing: -0.3, transformOrigin: '0% 50%' },
});

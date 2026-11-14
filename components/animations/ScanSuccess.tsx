// components/animations/ScanSuccess.tsx
//
// B3 — scan success ("N transactions added"). ONE-SHOT ~1.8s that holds its end
// state: chips drop in, a number ticks up, then the signature emerald reward
// (glow + ring shockwave + particle fan) while a circled checkmark draws itself,
// settling on the check + caption. Ported 1:1 from the Claude Design export
// (all-2/Scan Success.dc.html). Transform + opacity only, one clamped clock.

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
const CX = 150;
const CY = 110;
const EM = '#10B981';
const EM_L = '#34D8A4';

function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function seg(t: number, s: number, d: number) { 'worklet'; return clamp((t - s) / d, 0, 1); }
function lerp(a: number, b: number, p: number) { 'worklet'; return a + (b - a) * p; }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }
function eIn(p: number) { 'worklet'; return p * p * p; }
function backOut(p: number) { 'worklet'; const s = 1.7, q = p - 1; return 1 + (s + 1) * q * q * q + s * q * q; }

const SLOTS = [186, 218, 250];
const STARTS = [0, 360, 720];

function Chip({ t, i }: { t: SharedValue<number>; i: number }) {
    const style = useAnimatedStyle(() => {
        const dp = seg(t.value, STARTS[i], 360);
        const fall = eIn(clamp(dp / 0.82, 0, 1));
        let y = lerp(SLOTS[i] - 128, SLOTS[i], fall);
        if (dp > 0.82 && dp < 1) y += 2 * Math.sin(Math.PI * ((dp - 0.82) / 0.18));
        const chipFadeOut = 1 - eIn(seg(t.value, 1300, 360));
        const ap = clamp(seg(t.value, STARTS[i], 100), 0, 1) * chipFadeOut;
        return { opacity: Math.max(0, ap), transform: [{ translateY: y - 10 }] };
    });
    return (
        <Animated.View style={[styles.chip, style]}>
            <View style={styles.chipDot} />
            <View style={styles.chipMerchant} />
            <View style={styles.chipAmount} />
        </Animated.View>
    );
}

function Particle({ t, i }: { t: SharedValue<number>; i: number }) {
    const style = useAnimatedStyle(() => {
        const rp = seg(t.value, 1200, 580);
        const e = eOut(rp);
        const op = clamp(rp * 6, 0, 1) * (1 - rp);
        const ang = -Math.PI / 2 + (i - 3.5) * 0.30;
        const x = Math.cos(ang) * 72 * e;
        const y = Math.sin(ang) * 72 * e + 70 * rp * rp;
        const s = lerp(6, 3, rp);
        return {
            opacity: Math.max(0, op),
            transform: [{ translateX: x }, { translateY: y }, { scale: s / 6 }],
        };
    });
    return <Animated.View style={[styles.particle, style]} />;
}

function Number_({ t, count }: { t: SharedValue<number>; count: number }) {
    const [display, setDisplay] = React.useState(0);
    React.useEffect(() => {
        const id = setInterval(() => {
            const n = Math.round(clampJS(segJS(t.value, 280, 820), 0, 1) * count);
            setDisplay(Math.max(0, Math.min(count, n)));
        }, 40);
        return () => clearInterval(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [count]);
    const style = useAnimatedStyle(() => {
        const landT = [300, 660, 1020];
        let pop = 0;
        for (let i = 0; i < 3; i++) pop += Math.max(0, 1 - Math.abs(t.value - landT[i]) / 140) * 0.2;
        const numOp = clamp(seg(t.value, 280, 180), 0, 1) * (1 - clamp(seg(t.value, 1150, 200), 0, 1));
        return { opacity: Math.max(0, numOp), transform: [{ scale: 1 + pop }] };
    });
    return (
        <Animated.View style={[styles.numberWrap, style]} pointerEvents="none">
            <Text style={styles.number} translate={false}>{Math.max(1, display)}</Text>
        </Animated.View>
    );
}

// Plain-JS mirrors for the JS-thread interval (worklet fns can't run off-UI).
function clampJS(x: number, a: number, b: number) { return Math.max(a, Math.min(b, x)); }
function segJS(t: number, s: number, d: number) { return clampJS((t - s) / d, 0, 1); }

export function ScanSuccess({ count, onDone }: { count: number; onDone?: () => void }) {
    const t = useSharedValue(0);

    React.useEffect(() => {
        t.value = withTiming(END, { duration: END, easing: Easing.linear }, (finished) => {
            if (finished && onDone) runOnJS(onDone)();
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const glowStyle = useAnimatedStyle(() => {
        const g = seg(t.value, 1180, 520);
        const go = Math.sin(Math.PI * g) * 0.8;
        return { opacity: Math.max(0, go), transform: [{ scale: lerp(0.4, 1.4, eOut(g)) }] };
    });
    const shockStyle = useAnimatedStyle(() => {
        const r = seg(t.value, 1220, 520);
        const ro = clamp(r * 6, 0, 1) * (1 - r) * 0.85;
        return { opacity: Math.max(0, ro), transform: [{ scale: lerp(0.5, 2.6, eOut(r)) }] };
    });
    const ringStyle = useAnimatedStyle(() => {
        const ri = seg(t.value, 1180, 260);
        return { opacity: clamp(seg(t.value, 1180, 160), 0, 1), transform: [{ scale: lerp(0.5, 1, backOut(ri)) }] };
    });
    const leg1Style = useAnimatedStyle(() => ({
        opacity: clamp(seg(t.value, 1280, 120), 0, 1),
        transform: [{ rotate: '50.2deg' }, { scaleX: clamp(seg(t.value, 1280, 180), 0, 1) }],
    }));
    const leg2Style = useAnimatedStyle(() => ({
        opacity: clamp(seg(t.value, 1280, 120), 0, 1),
        transform: [{ rotate: '-45deg' }, { scaleX: clamp(seg(t.value, 1440, 220), 0, 1) }],
    }));
    const captionStyle = useAnimatedStyle(() => {
        const cap = clamp(seg(t.value, 1480, 300), 0, 1);
        return { opacity: cap, transform: [{ translateY: lerp(6, 0, cap) }] };
    });

    return (
        <View style={styles.stage} pointerEvents="none">
            <Animated.View style={[styles.glow, glowStyle]} />
            {[0, 1, 2].map((i) => <Chip key={`chip${i}`} t={t} i={i} />)}
            <Number_ t={t} count={count} />
            {Array.from({ length: 8 }, (_, i) => <Particle key={`p${i}`} t={t} i={i} />)}
            <Animated.View style={[styles.shock, shockStyle]} />
            <Animated.View style={[styles.ring, ringStyle]} />
            <Animated.View style={[styles.leg1, leg1Style]} />
            <Animated.View style={[styles.leg2, leg2Style]} />
            <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.caption, captionStyle]}>
                {count} transaction{count === 1 ? '' : 's'} added
            </Animated.Text>
        </View>
    );
}

const styles = StyleSheet.create({
    stage: { width: 300, height: 300, alignSelf: 'center' },
    glow: {
        position: 'absolute', left: CX - 130, top: CY - 130, width: 260, height: 260, borderRadius: 130,
        backgroundColor: 'rgba(16,185,129,0.22)',
    },
    chip: {
        position: 'absolute', left: CX - 40, top: 0, width: 80, height: 20, borderRadius: 6,
        backgroundColor: '#16202E', borderWidth: 1, borderColor: '#374151',
        flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 7,
    },
    chipDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: EM },
    chipMerchant: { width: 24, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.8)' },
    chipAmount: { width: 14, height: 4, borderRadius: 2, backgroundColor: EM_L, marginLeft: 'auto' },
    numberWrap: { position: 'absolute', left: CX - 50, top: CY - 35, width: 100, height: 70, alignItems: 'center', justifyContent: 'center' },
    number: { color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 58, lineHeight: 64 },
    particle: { position: 'absolute', left: CX - 3, top: CY - 3, width: 6, height: 6, borderRadius: 3, backgroundColor: EM_L },
    shock: { position: 'absolute', left: CX - 32, top: CY - 32, width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: EM_L },
    ring: { position: 'absolute', left: CX - 32, top: CY - 32, width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: EM },
    leg1: { position: 'absolute', left: 135, top: CY - 2, width: 15.6, height: 4, marginTop: 0, borderRadius: 2, backgroundColor: EM_L, transformOrigin: '0% 50%' },
    leg2: { position: 'absolute', left: 145, top: 120, width: 31.1, height: 4, borderRadius: 2, backgroundColor: EM_L, transformOrigin: '0% 50%' },
    caption: { position: 'absolute', left: 0, top: 192, width: 300, textAlign: 'center', color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 21, letterSpacing: -0.2 },
});

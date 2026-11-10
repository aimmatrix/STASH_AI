// components/animations/PaydayReveal.tsx
//
// B7 — Payday. ONE-SHOT (~1.7s) inside the payday modal: a cream bill floats in
// and folds into two coins — the larger slides left under "Spend", the smaller
// arcs right into the stash cup under "Stash" (recoil + single-ring reward) —
// while the salary amount ticks up. Ported 1:1 from the Claude Design export
// (all-2/Payday.dc.html). Transform + opacity only, one clamped clock.

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import { Text } from '../Text';
import { MAX_FONT_SCALE } from '../fontScaleCap';

const END = 1700;
const CX = 170, LEFTX = 104, RIGHTX = 236, PILEY = 206;
const CREAM = '#F5F0E6';
const EM = '#10B981';
const EM_L = '#34D8A4';

function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function seg(t: number, s: number, d: number) { 'worklet'; return clamp((t - s) / d, 0, 1); }
function lerp(a: number, b: number, p: number) { 'worklet'; return a + (b - a) * p; }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }
function eIn(p: number) { 'worklet'; return p * p * p; }
function eInOut(p: number) { 'worklet'; return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }

function Coin({ style, size }: { style: any; size: number }) {
    return (
        <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size, borderRadius: size / 2, backgroundColor: EM, alignItems: 'center', justifyContent: 'center' }, style]}>
            <Text style={{ fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: size * 0.42, color: 'rgba(6,40,28,0.6)' }} translate={false}>$</Text>
        </Animated.View>
    );
}

export function PaydayReveal({ amount, currencySymbol = '£', onDone }: { amount: number; currencySymbol?: string; onDone?: () => void }) {
    const t = useSharedValue(0);
    const [display, setDisplay] = React.useState(0);

    React.useEffect(() => {
        t.value = withTiming(END, { duration: END, easing: Easing.linear }, (finished) => {
            if (finished && onDone) runOnJS(onDone)();
        });
        const id = setInterval(() => {
            const np = Math.max(0, Math.min(1, (t.value - 120) / 900));
            const eased = 1 - Math.pow(1 - np, 3);
            setDisplay(Math.round((eased * amount) / 10) * 10);
        }, 40);
        return () => clearInterval(id);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const amtStyle = useAnimatedStyle(() => ({
        opacity: clamp(seg(t.value, 120, 160), 0, 1),
        transform: [{ scale: 1 + 0.06 * Math.max(0, 1 - Math.abs(t.value - 1040) / 160) }],
    }));
    const payLabel = useAnimatedStyle(() => ({ opacity: clamp(seg(t.value, 120, 200), 0, 1) }));
    const glowStyle = useAnimatedStyle(() => {
        const g = seg(t.value, 1080, 380);
        return { opacity: Math.max(0, Math.sin(Math.PI * g) * 0.6), transform: [{ scale: lerp(0.5, 1.3, eOut(g)) }] };
    });
    const ringStyle = useAnimatedStyle(() => {
        const r = seg(t.value, 1100, 420);
        return { opacity: clamp(r * 6, 0, 1) * (1 - r) * 0.85, transform: [{ scale: lerp(0.5, 2.3, eOut(r)) }] };
    });
    const labelStyle = useAnimatedStyle(() => ({ opacity: clamp(seg(t.value, 720, 300), 0, 1) }));
    const cupStyle = useAnimatedStyle(() => {
        const recoil = 2 * Math.max(0, 1 - Math.abs(t.value - 1080) / 90);
        return { opacity: clamp(seg(t.value, 700, 260), 0, 1), transform: [{ translateY: recoil }] };
    });
    const billStyle = useAnimatedStyle(() => {
        const dropP = seg(t.value, 0, 560);
        const by = lerp(-60, 170, eOut(dropP));
        const rot = lerp(-6, 0, eOut(dropP));
        const fold = seg(t.value, 480, 120);
        const bop = clamp(seg(t.value, 0, 120), 0, 1) * (1 - eIn(fold));
        const visible = t.value < 600;
        return { opacity: visible ? Math.max(0, bop) : 0, transform: [{ translateX: 0 }, { translateY: by - 170 }, { rotate: `${rot}deg` }, { scaleX: lerp(1, 0.5, fold) }] };
    });
    const coinLStyle = useAnimatedStyle(() => {
        const p = seg(t.value, 600, 420), e = eOut(p);
        const op = clamp(seg(t.value, 600, 120), 0, 1);
        return { opacity: Math.max(0, op), transform: [{ translateX: lerp(CX, LEFTX, e) - 17 }, { translateY: lerp(170, PILEY, e) - 17 }] };
    });
    const coinRStyle = useAnimatedStyle(() => {
        const p = seg(t.value, 680, 400), e = eInOut(p);
        const x = lerp(CX, RIGHTX, e);
        const y = lerp(170, PILEY, e) - 38 * Math.sin(Math.PI * p);
        let sx = 1, sy = 1, op = clamp(seg(t.value, 680, 120), 0, 1);
        if (p > 0.82) { const q = Math.sin(Math.PI * ((p - 0.82) / 0.18)); sy = 1 - 0.28 * q; sx = 1 + 0.24 * q; }
        if (t.value >= 1080) { const sink = seg(t.value, 1080, 160); op *= (1 - sink); sx = lerp(1, 0.5, sink); sy = sx; }
        return { opacity: Math.max(0, op), transform: [{ translateX: x - 13 }, { translateY: y - 13 }, { scaleX: sx }, { scaleY: sy }] };
    });

    return (
        <View style={styles.stage} pointerEvents="none">
            <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.amount, amtStyle]}>{currencySymbol}{display.toLocaleString()}</Animated.Text>
            <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.payLabel, payLabel]}>Salary received</Animated.Text>

            <Animated.View style={[styles.glow, glowStyle]} />
            <Animated.View style={[styles.ring, ringStyle]} />

            <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.lblSpend, labelStyle]}>Spend</Animated.Text>
            <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.lblStash, labelStyle]}>Stash</Animated.Text>

            {/* stash cup */}
            <Animated.View style={[styles.cup, cupStyle]}>
                <View style={[styles.chev, { left: 4, top: 10 - 3, transformOrigin: '100% 50%', transform: [{ rotate: '32deg' }] }]} />
                <View style={[styles.chev, { left: 26, top: 10 - 3, transformOrigin: '0% 50%', transform: [{ rotate: '-32deg' }] }]} />
                <View style={[styles.chev, { left: 4, top: 23 - 3, transformOrigin: '100% 50%', transform: [{ rotate: '32deg' }] }]} />
                <View style={[styles.chev, { left: 26, top: 23 - 3, transformOrigin: '0% 50%', transform: [{ rotate: '-32deg' }] }]} />
            </Animated.View>

            {/* bill */}
            <Animated.View style={[styles.bill, billStyle]}>
                <Text style={styles.billDollar} translate={false}>$</Text>
            </Animated.View>

            <Coin style={coinLStyle} size={34} />
            <Coin style={coinRStyle} size={26} />
        </View>
    );
}

const styles = StyleSheet.create({
    stage: { width: 340, height: 300, alignSelf: 'center' },
    amount: { position: 'absolute', left: 0, top: 56, width: 340, textAlign: 'center', color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 40, letterSpacing: -1 },
    payLabel: { position: 'absolute', left: 0, top: 102, width: 340, textAlign: 'center', color: '#9CA3AF', fontFamily: 'Inter_500Medium', fontWeight: '500', fontSize: 13 },
    glow: { position: 'absolute', left: RIGHTX - 60, top: PILEY - 60, width: 120, height: 120, borderRadius: 60, backgroundColor: 'rgba(16,185,129,0.18)' },
    ring: { position: 'absolute', left: RIGHTX - 28, top: PILEY - 28, width: 56, height: 56, borderRadius: 28, borderWidth: 2, borderColor: EM_L },
    lblSpend: { position: 'absolute', left: LEFTX - 40, top: PILEY + 30, width: 80, textAlign: 'center', color: '#9CA3AF', fontFamily: 'Inter_600SemiBold', fontWeight: '600', fontSize: 13 },
    lblStash: { position: 'absolute', left: RIGHTX - 40, top: PILEY + 30, width: 80, textAlign: 'center', color: EM, fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 13 },
    cup: { position: 'absolute', left: RIGHTX - 26, top: PILEY - 18, width: 52, height: 36 },
    chev: { position: 'absolute', width: 22, height: 6, borderRadius: 3, backgroundColor: CREAM },
    bill: { position: 'absolute', left: CX - 46, top: 170 - 28, width: 92, height: 56, borderRadius: 8, backgroundColor: CREAM, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 6 } },
    billDollar: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 26, color: 'rgba(17,24,39,0.18)' },
});

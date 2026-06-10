// components/animations/AddCashReveal.tsx
//
// B10 — "I just got paid" / add-cash success. FAST one-shot (~1.2s): an emerald
// coin pops in and arcs into the destination tile (which recoils + flashes), a
// "+amount" floats up, single small ring. Routine weekly action — snappy, not
// ceremonial, no particles. Ported 1:1 from the Claude Design export
// (all-2/Add Cash.dc.html). Transform + opacity only, one clamped clock.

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

const END = 1250;
const TX = 160, TY = 168;
const EM = '#10B981';
const EM_L = '#34D8A4';

function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function seg(t: number, s: number, d: number) { 'worklet'; return clamp((t - s) / d, 0, 1); }
function lerp(a: number, b: number, p: number) { 'worklet'; return a + (b - a) * p; }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }
function eIn(p: number) { 'worklet'; return p * p * p; }
function backOut(p: number) { 'worklet'; const s = 1.6, q = p - 1; return 1 + (s + 1) * q * q * q + s * q * q; }

export function AddCashReveal({ amountLabel, destinationLabel = 'Wallet', onDone }: { amountLabel: string; destinationLabel?: string; onDone?: () => void }) {
    const t = useSharedValue(0);
    React.useEffect(() => {
        t.value = withTiming(END, { duration: END, easing: Easing.linear }, (finished) => {
            if (finished && onDone) runOnJS(onDone)();
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const tileStyle = useAnimatedStyle(() => {
        const recoil = 2 * Math.max(0, 1 - Math.abs(t.value - 760) / 80);
        return { transform: [{ translateY: recoil }] };
    });
    const tileBorderStyle = useAnimatedStyle(() => {
        const flashing = clamp(seg(t.value, 720, 90), 0, 1) * (1 - clamp(seg(t.value, 900, 260), 0, 1));
        return { borderColor: flashing > 0.02 ? EM_L : '#374151' };
    });
    const ringStyle = useAnimatedStyle(() => {
        const r = seg(t.value, 740, 380);
        return { opacity: clamp(r * 6, 0, 1) * (1 - r) * 0.8, transform: [{ scale: lerp(0.5, 1.9, eOut(r)) }] };
    });
    const coinStyle = useAnimatedStyle(() => {
        let x = TX, y = 96, op = 1, sc = 1;
        if (t.value < 300) {
            sc = lerp(0.4, 1, backOut(seg(t.value, 0, 300)));
            op = clamp(seg(t.value, 0, 90), 0, 1);
        } else {
            const drop = seg(t.value, 300, 460);
            x = TX;
            y = lerp(96, TY, eIn(drop));
            sc = 1;
            if (drop > 0.82) { const q = Math.sin(Math.PI * ((drop - 0.82) / 0.18)); sc = 1 + 0.06 * q; }
            if (t.value >= 760) { const sink = seg(t.value, 760, 130); op = 1 - sink; sc = lerp(1, 0.5, sink); y = TY; }
        }
        return { opacity: Math.max(0, op), transform: [{ translateX: x - TX }, { translateY: y - TY }, { scale: sc }] };
    });
    const plusStyle = useAnimatedStyle(() => {
        const fp = seg(t.value, 760, 480);
        const op = clamp(seg(t.value, 760, 100), 0, 1) * (1 - clamp((fp - 0.5) / 0.5, 0, 1));
        return { opacity: Math.max(0, op), transform: [{ translateY: lerp(0, -12, eOut(fp)) }] };
    });

    return (
        <View style={styles.stage} pointerEvents="none">
            <Animated.View style={[styles.ring, ringStyle]} />
            <Animated.View style={[styles.tile, tileStyle, tileBorderStyle]}>
                <View style={styles.wallet}>
                    <View style={styles.walletFlap} />
                    <View style={styles.walletStud} />
                </View>
            </Animated.View>
            <Text style={styles.tileLabel}>{destinationLabel}</Text>
            <Animated.View style={[styles.coin, coinStyle]}>
                <Text style={styles.coinDollar} translate={false}>$</Text>
            </Animated.View>
            <Animated.Text style={[styles.plus, plusStyle]}>+{amountLabel}</Animated.Text>
        </View>
    );
}

const styles = StyleSheet.create({
    stage: { position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 },
    tile: { position: 'absolute', left: TX - 46, top: TY - 46, width: 92, height: 92, borderRadius: 20, backgroundColor: '#16202E', borderWidth: 1.5, borderColor: '#374151', alignItems: 'center', justifyContent: 'center' },
    wallet: { width: 40, height: 30, borderRadius: 7, borderWidth: 2, borderColor: '#9CA3AF' },
    walletFlap: { position: 'absolute', right: -2, top: 7, width: 13, height: 14, borderRadius: 4, backgroundColor: '#9CA3AF' },
    walletStud: { position: 'absolute', right: 2, top: 12, width: 4, height: 4, borderRadius: 2, backgroundColor: '#16202E' },
    tileLabel: { position: 'absolute', left: TX - 50, top: TY + 54, width: 100, textAlign: 'center', color: '#9CA3AF', fontFamily: 'Inter_500Medium', fontWeight: '500', fontSize: 12 },
    ring: { position: 'absolute', left: TX - 30, top: TY - 30, width: 60, height: 60, borderRadius: 30, borderWidth: 2, borderColor: EM_L },
    coin: { position: 'absolute', left: TX - 19, top: TY - 19, width: 38, height: 38, borderRadius: 19, backgroundColor: EM, alignItems: 'center', justifyContent: 'center' },
    coinDollar: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 17, color: 'rgba(6,40,28,0.6)' },
    plus: { position: 'absolute', left: TX - 80, top: TY - 70, width: 160, textAlign: 'center', color: EM, fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 26, letterSpacing: -0.5 },
});

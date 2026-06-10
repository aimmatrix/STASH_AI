// components/animations/PotLockedReveal.tsx
//
// B11 — Pot locked ("the vault clicks shut"). ONE-SHOT (~1.4s): an emerald coin
// arcs into the pot tile and sinks; a padlock fades in over the corner, its
// shackle drops closed and the tile does one tight pulse on the click; a small
// glow + ring confirm. The click is the hero beat. Ported 1:1 from the Claude
// Design export (all-2/Pot Locked.dc.html). Transform + opacity only.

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

const END = 1450;
const PX = 150, PY = 130;
const EM = '#10B981';
const EM_L = '#34D8A4';

function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function seg(t: number, s: number, d: number) { 'worklet'; return clamp((t - s) / d, 0, 1); }
function lerp(a: number, b: number, p: number) { 'worklet'; return a + (b - a) * p; }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }
function eIn(p: number) { 'worklet'; return p * p * p; }
function eInOut(p: number) { 'worklet'; return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }

export function PotLockedReveal({ emoji = '🏖️', onDone }: { emoji?: string; onDone?: () => void }) {
    const t = useSharedValue(0);
    React.useEffect(() => {
        t.value = withTiming(END, { duration: END, easing: Easing.linear }, (finished) => {
            if (finished && onDone) runOnJS(onDone)();
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const potStyle = useAnimatedStyle(() => {
        const click = Math.max(0, 1 - Math.abs(t.value - 970) / 90);
        const sink = 2 * Math.max(0, 1 - Math.abs(t.value - 560) / 70);
        return { transform: [{ translateY: sink }, { scale: 1 + 0.03 * click }] };
    });
    const glowStyle = useAnimatedStyle(() => {
        const g = seg(t.value, 980, 380);
        return { opacity: Math.max(0, Math.sin(Math.PI * g) * 0.5), transform: [{ scale: lerp(0.4, 1, eOut(g)) }] };
    });
    const ringStyle = useAnimatedStyle(() => {
        const r = seg(t.value, 1000, 380);
        return { opacity: clamp(r * 6, 0, 1) * (1 - r) * 0.75, transform: [{ scale: lerp(0.5, 1.5, eOut(r)) }] };
    });
    const coinStyle = useAnimatedStyle(() => {
        const p = seg(t.value, 80, 480), e = eInOut(p);
        const sx = lerp(40, PX, e);
        let y = lerp(20, PY, eIn(p)) - 30 * Math.sin(Math.PI * p);
        let cs = 1, cx = 1, op = clamp(seg(t.value, 80, 100), 0, 1);
        if (p > 0.8 && p < 1) { const q = Math.sin(Math.PI * ((p - 0.8) / 0.2)); cs = 1 - 0.3 * q; cx = 1 + 0.26 * q; }
        if (t.value >= 560) { const sk = seg(t.value, 560, 150); op = 1 - sk; cs = lerp(1, 0.4, sk); cx = cs; y = PY; }
        return { opacity: Math.max(0, op), transform: [{ translateX: sx - PX }, { translateY: y - PY }, { scaleX: cx }, { scaleY: cs }] };
    });
    const lockWrapStyle = useAnimatedStyle(() => {
        const click = Math.max(0, 1 - Math.abs(t.value - 970) / 90);
        const ls = lerp(0.6, 1, eOut(seg(t.value, 640, 220)));
        return { opacity: clamp(seg(t.value, 640, 240), 0, 1), transform: [{ scale: ls * (1 + 0.03 * click) }] };
    });
    const shackleStyle = useAnimatedStyle(() => ({ transform: [{ translateY: lerp(-3, 0, eIn(seg(t.value, 820, 160))) }] }));

    return (
        <View style={styles.stage} pointerEvents="none">
            <Animated.View style={[styles.glow, glowStyle]} />
            <Animated.View style={[styles.ring, ringStyle]} />
            <Animated.View style={[styles.pot, potStyle]}>
                <Text style={styles.potEmoji} translate={false}>{emoji}</Text>
            </Animated.View>
            <Animated.View style={[styles.coin, coinStyle]}>
                <Text style={styles.coinDollar} translate={false}>$</Text>
            </Animated.View>
            <Animated.View style={[styles.lockWrap, lockWrapStyle]}>
                <Animated.View style={[styles.shackle, shackleStyle]} />
                <View style={styles.lockBody} />
                <View style={styles.keyhole} />
            </Animated.View>
        </View>
    );
}

const styles = StyleSheet.create({
    stage: { width: 300, height: 260, alignSelf: 'center' },
    glow: { position: 'absolute', left: PX - 75, top: PY - 75, width: 150, height: 150, borderRadius: 75, backgroundColor: 'rgba(16,185,129,0.16)' },
    ring: { position: 'absolute', left: PX - 32, top: PY - 32, width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: EM_L },
    pot: { position: 'absolute', left: PX - 54, top: PY - 54, width: 108, height: 108, borderRadius: 24, backgroundColor: '#1F2937', borderWidth: 1, borderColor: '#374151', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 13, shadowOffset: { width: 0, height: 10 } },
    potEmoji: { fontSize: 44 },
    coin: { position: 'absolute', left: PX - 15, top: PY - 15, width: 30, height: 30, borderRadius: 15, backgroundColor: EM, alignItems: 'center', justifyContent: 'center' },
    coinDollar: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 14, color: 'rgba(6,40,28,0.6)' },
    lockWrap: { position: 'absolute', left: PX + 30 - 17, top: PY + 30 - 20, width: 34, height: 40 },
    shackle: { position: 'absolute', left: 8, top: 3, width: 18, height: 18, borderTopLeftRadius: 9, borderTopRightRadius: 9, borderWidth: 3, borderBottomWidth: 0, borderColor: EM_L },
    lockBody: { position: 'absolute', left: 3, top: 15, width: 28, height: 22, borderRadius: 6, backgroundColor: EM },
    keyhole: { position: 'absolute', left: 15, top: 23, width: 4, height: 4, borderRadius: 2, backgroundColor: 'rgba(6,40,28,0.55)' },
});

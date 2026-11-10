// components/animations/GoalReachedCelebration.tsx
//
// B6 — "Goal reached!" celebration. Full-screen ONE-SHOT (~2.3s) over the dimmed
// app: the stash cup (two cream chevrons) rises, 5 emerald coins drop in and
// sink, then the signature reward at its richest — glow + DOUBLE ring shockwave
// + a 14-particle emerald/cream fan — while the banner (🎯 + "Goal reached!" +
// a drawn underline) settles. Ported 1:1 from the Claude Design export
// (all-2/Goal Reached.dc.html). Transform + opacity only, one clamped clock.

import React from 'react';
import { isWhiteTheme, keepColors } from '../../lib/theme/applyTheme';
import { StyleSheet, View } from 'react-native';
import { ScreenOverlay } from '../ScreenOverlay';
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

const END = 2300;
const CX = 150;
const RW = 238; // reward centre y (cup mouth), stage-local
const CREAM = '#F5F0E6';
const EM = '#10B981';
const EM_L = '#34D8A4';

function clamp(x: number, a: number, b: number) { 'worklet'; return Math.max(a, Math.min(b, x)); }
function seg(t: number, s: number, d: number) { 'worklet'; return clamp((t - s) / d, 0, 1); }
function lerp(a: number, b: number, p: number) { 'worklet'; return a + (b - a) * p; }
function eOut(p: number) { 'worklet'; return 1 - Math.pow(1 - p, 3); }
function eIn(p: number) { 'worklet'; return p * p * p; }
function backOut(p: number) { 'worklet'; const s = 1.7, q = p - 1; return 1 + (s + 1) * q * q * q + s * q * q; }

const COIN_START = [350, 530, 710, 890, 1070];
const IMPACT_T = COIN_START.map((s) => s + 300);

function cupYAt(t: number) {
    'worklet';
    let recoil = 0;
    for (let i = 0; i < 5; i++) recoil += 2 * Math.max(0, 1 - Math.abs(t - IMPACT_T[i]) / 85);
    return lerp(345, 250, backOut(seg(t, 0, 460))) + recoil;
}

function Coin({ t, i }: { t: SharedValue<number>; i: number }) {
    const style = useAnimatedStyle(() => {
        const dp = seg(t.value, COIN_START[i], 300);
        let y = lerp(96, RW, eIn(clamp(dp / 0.9, 0, 1)));
        let sx = 1, sy = 1;
        let op = clamp(seg(t.value, COIN_START[i], 80), 0, 1);
        if (dp > 0.78 && dp < 1) { const q = Math.sin(Math.PI * ((dp - 0.78) / 0.22)); sy = 1 - 0.32 * q; sx = 1 + 0.28 * q; }
        if (t.value >= IMPACT_T[i]) { const sk = seg(t.value, IMPACT_T[i], 150); op = 1 - sk; sx = sy = lerp(1, 0.45, sk); y = RW; }
        return { opacity: Math.max(0, op), transform: [{ translateY: y - 13 }, { scaleX: sx }, { scaleY: sy }] };
    });
    return (
        <Animated.View style={[styles.coin, style]}>
            <Text style={styles.coinDollar} translate={false}>$</Text>
        </Animated.View>
    );
}

function Particle({ t, i }: { t: SharedValue<number>; i: number }) {
    const style = useAnimatedStyle(() => {
        const rp = seg(t.value, 1360, 660);
        const e = eOut(rp);
        const op = clamp(rp * 5, 0, 1) * (1 - rp);
        const ang = -Math.PI / 2 + (i - 6.5) * 0.20;
        const x = Math.cos(ang) * 96 * e;
        const y = Math.sin(ang) * 96 * e + 120 * rp * rp;
        const s = lerp(7, 3, rp);
        return { opacity: Math.max(0, op), transform: [{ translateX: x }, { translateY: y }, { scale: s / 7 }] };
    });
    return <Animated.View style={[styles.particle, { backgroundColor: i % 2 ? CREAM : EM_L }, style]} />;
}

export function GoalReachedCelebration({
    visible,
    goalName,
    onDone,
}: {
    visible: boolean;
    goalName?: string | null;
    onDone?: () => void;
}) {
    const t = useSharedValue(0);

    React.useEffect(() => {
        if (!visible) return;
        t.value = 0;
        t.value = withTiming(END, { duration: END, easing: Easing.linear }, (finished) => {
            if (finished && onDone) runOnJS(onDone)();
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [visible]);

    // Cup wrapper (chevrons + cup glow) rises + recoils.
    const cupStyle = useAnimatedStyle(() => ({ transform: [{ translateY: cupYAt(t.value) }] }));
    const cupGlowStyle = useAnimatedStyle(() => ({ opacity: clamp(seg(t.value, 1380, 340), 0, 1) * 0.42 }));
    const bloomStyle = useAnimatedStyle(() => {
        const g = seg(t.value, 1350, 620);
        return { opacity: Math.max(0, Math.sin(Math.PI * g) * 0.85), transform: [{ scale: lerp(0.4, 1.7, eOut(g)) }] };
    });
    const ring1Style = useAnimatedStyle(() => {
        const r = seg(t.value, 1380, 600);
        return { opacity: clamp(r * 6, 0, 1) * (1 - r) * 0.85, transform: [{ scale: lerp(0.5, 3.0, eOut(r)) }] };
    });
    const ring2Style = useAnimatedStyle(() => {
        const r = seg(t.value, 1480, 620);
        return { opacity: clamp(r * 6, 0, 1) * (1 - r) * 0.7, transform: [{ scale: lerp(0.5, 2.3, eOut(r)) }] };
    });
    const emojiStyle = useAnimatedStyle(() => ({
        opacity: clamp(seg(t.value, 1430, 160), 0, 1),
        transform: [{ scale: lerp(0.3, 1, backOut(seg(t.value, 1430, 360))) }],
    }));
    const bannerStyle = useAnimatedStyle(() => ({
        opacity: clamp(seg(t.value, 1480, 160), 0, 1),
        transform: [{ scale: lerp(0.4, 1, backOut(seg(t.value, 1480, 360))) }],
    }));
    const ulineStyle = useAnimatedStyle(() => ({
        opacity: clamp(seg(t.value, 1660, 120), 0, 1),
        transform: [{ scaleX: eOut(seg(t.value, 1660, 340)) }],
    }));
    const nameStyle = useAnimatedStyle(() => {
        const c = clamp(seg(t.value, 1820, 320), 0, 1);
        return { opacity: c, transform: [{ translateY: lerp(8, 0, c) }] };
    });

    if (!visible) return null;

    return (
        <ScreenOverlay visible animationType="fade" onRequestClose={() => onDone?.()}>
            <View style={[styles.dim, isWhiteTheme() && DIM_WHITE]} pointerEvents="none">
                <View style={styles.stage}>
                    <Animated.View style={[styles.bloom, bloomStyle]} />

                    {/* Cup (rises + recoils), with its "full of light" glow */}
                    <Animated.View style={[styles.cupWrap, cupStyle]}>
                        <Animated.View style={[styles.cupGlow, cupGlowStyle]} />
                        {/* two cream chevrons = the stash mark */}
                        <View style={[styles.chevBar, { left: 6, top: 14 - 3.5, transformOrigin: '100% 50%', transform: [{ rotate: '32deg' }] }]} />
                        <View style={[styles.chevBar, { left: 36, top: 14 - 3.5, transformOrigin: '0% 50%', transform: [{ rotate: '-32deg' }] }]} />
                        <View style={[styles.chevBar, { left: 6, top: 32 - 3.5, transformOrigin: '100% 50%', transform: [{ rotate: '32deg' }] }]} />
                        <View style={[styles.chevBar, { left: 36, top: 32 - 3.5, transformOrigin: '0% 50%', transform: [{ rotate: '-32deg' }] }]} />
                    </Animated.View>

                    {[0, 1, 2, 3, 4].map((i) => <Coin key={`coin${i}`} t={t} i={i} />)}

                    <Animated.View style={[styles.ring1, ring1Style]} />
                    <Animated.View style={[styles.ring2, ring2Style]} />
                    {Array.from({ length: 14 }, (_, i) => <Particle key={`p${i}`} t={t} i={i} />)}

                    {/* Banner */}
                    <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.emoji, emojiStyle]}>🎯</Animated.Text>
                    <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.banner, bannerStyle]}>Goal reached!</Animated.Text>
                    <Animated.View style={[styles.uline, ulineStyle]} />
                    {goalName ? (
                        <Animated.Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.goalName, nameStyle]} numberOfLines={1}>“{goalName}”</Animated.Text>
                    ) : null}
                </View>
            </View>
        </ScreenOverlay>
    );
}

// The celebration sits on near-white so its grey text stays readable.
const DIM_WHITE = keepColors({ backgroundColor: 'rgba(255,255,254,0.94)' });

const styles = StyleSheet.create({
    dim: { flex: 1, backgroundColor: 'rgba(17,24,39,0.88)', alignItems: 'center', justifyContent: 'center' },
    stage: { width: 300, height: 380 },
    bloom: { position: 'absolute', left: CX - 160, top: RW - 160, width: 320, height: 320, borderRadius: 160, backgroundColor: 'rgba(16,185,129,0.22)' },
    cupWrap: { position: 'absolute', left: CX - 36, top: -26, width: 72, height: 52 },
    cupGlow: { position: 'absolute', left: 36 - 65, top: 26 - 65, width: 130, height: 130, borderRadius: 65, backgroundColor: 'rgba(16,185,129,0.4)' },
    chevBar: { position: 'absolute', width: 30, height: 7, borderRadius: 4, backgroundColor: CREAM },
    coin: {
        position: 'absolute', left: CX - 13, top: 0, width: 26, height: 26, borderRadius: 13,
        backgroundColor: EM, alignItems: 'center', justifyContent: 'center',
        shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 2, shadowOffset: { width: 0, height: -2 },
    },
    coinDollar: { fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 14, color: 'rgba(6,40,28,0.6)' },
    particle: { position: 'absolute', left: CX - 3.5, top: RW - 3.5, width: 7, height: 7, borderRadius: 3.5 },
    ring1: { position: 'absolute', left: CX - 36, top: RW - 36, width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: EM_L },
    ring2: { position: 'absolute', left: CX - 32, top: RW - 32, width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: EM },
    emoji: { position: 'absolute', left: 0, top: 38, width: 300, textAlign: 'center', fontSize: 40 },
    banner: { position: 'absolute', left: 0, top: 90, width: 300, textAlign: 'center', color: '#FFFFFF', fontFamily: 'Inter_700Bold', fontWeight: '700', fontSize: 28, letterSpacing: -0.4 },
    uline: { position: 'absolute', left: CX - 64, top: 132, width: 128, height: 3, borderRadius: 2, backgroundColor: EM, transformOrigin: '0% 50%' },
    goalName: { position: 'absolute', left: 0, top: 148, width: 300, textAlign: 'center', color: '#9CA3AF', fontFamily: 'Inter_500Medium', fontWeight: '500', fontSize: 15 },
});

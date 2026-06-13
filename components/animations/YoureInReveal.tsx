// components/animations/YoureInReveal.tsx
//
// "You're In" — one-shot (~1800ms) full-screen moment after Save Plan in
// onboarding, before the bank-link interstitial. The three plan bars
// compress into an emerald coin that drops, lands with a squash, blooms,
// pops a single cream paper-fragment burst (the only celebration burst in
// the flow), mints an upward tick, and welcomes the user by name. Ported
// 1:1 from the Claude Design export (onboard/Piece3-YoureIn.dc.html).
// Transform + opacity only, one master clock, no loop.
//
// Keyframes (DUR = 1800ms): bars compress 60–360 · coin spawn 240–440 ·
// drop 440–800 (ease-in, −202px→0) · land squash 800–970 · bloom 760–1100 ·
// frag burst 800–1340 · tick mint 940–1200 · text 1120–1420 · hold →1800.
// Layout = design 390×844 coordinates shifted −120px into a centered
// 390×680 frame.

import * as Haptics from 'expo-haptics';
import React from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Animated, {
    Easing,
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { Text } from '../Text';

const DUR = 1800;
const Y_SHIFT = -120; // design 844-frame coords → centered 680 frame

function clamp01(x: number) { 'worklet'; return Math.max(0, Math.min(1, x)); }
function easeInOut(t: number) {
    'worklet';
    const p = clamp01(t);
    return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}
function eOut(t: number) { 'worklet'; const p = clamp01(t); return 1 - Math.pow(1 - p, 3); }
function eIn(t: number) { 'worklet'; const p = clamp01(t); return p * p; }
// Land squash: sy 1→0.80→1.06→1 with sx mirroring, over the 800–970ms window.
function squashX(p: number) {
    'worklet';
    if (p <= 0 || p >= 1) return 1;
    if (p < 0.35) return 1 + 0.16 * (p / 0.35);
    if (p < 0.70) return 1.16 - 0.21 * ((p - 0.35) / 0.35);
    return 0.95 + 0.05 * ((p - 0.70) / 0.30);
}
function squashY(p: number) {
    'worklet';
    if (p <= 0 || p >= 1) return 1;
    if (p < 0.35) return 1 - 0.20 * (p / 0.35);
    if (p < 0.70) return 0.80 + 0.26 * ((p - 0.35) / 0.35);
    return 1.06 - 0.06 * ((p - 0.70) / 0.30);
}

const BARS = [
    { color: '#10B981', ty: -18 },
    { color: '#F59E0B', ty: 0 },
    { color: '#3B82F6', ty: 18 },
];
const FRAGS = [
    { dx: -78, dy: -62, rot: -44, delay: 0, w: 12, color: '#F5F0E6' },
    { dx: 72, dy: -70, rot: 36, delay: 30, w: 10, color: '#F5F0E6' },
    { dx: -50, dy: -98, rot: 60, delay: 60, w: 8, color: '#EDE6D6' },
    { dx: 90, dy: -34, rot: -52, delay: 18, w: 11, color: '#F5F0E6' },
    { dx: 34, dy: -104, rot: 26, delay: 48, w: 8, color: '#EDE6D6' },
    { dx: -96, dy: -22, rot: -28, delay: 72, w: 10, color: '#F5F0E6' },
];

function Bar({ t, index }: { t: SharedValue<number>; index: number }) {
    const b = BARS[index];
    const style = useAnimatedStyle(() => {
        const bp = easeInOut((t.value - 60) / 300);
        const bo = 1 - eIn((t.value - 180) / 220);
        return {
            // emerald lingers a touch longer than the other two
            opacity: Math.max(0, index === 0 ? bo : bo - 0.15),
            transform: [{ translateY: b.ty * (1 - bp) }, { scaleX: Math.max(0.001, 1 - bp) }],
        };
    });
    return <Animated.View style={[styles.bar, { backgroundColor: b.color }, style]} />;
}

function Frag({ t, index }: { t: SharedValue<number>; index: number }) {
    const f = FRAGS[index];
    const style = useAnimatedStyle(() => {
        const start = 800 + f.delay;
        const fp = clamp01((t.value - start) / 520);
        const e = eOut(fp);
        return {
            opacity: t.value <= start ? 0 : Math.max(0, 1 - eIn(fp)),
            transform: [
                { translateX: f.dx * e },
                { translateY: f.dy * e },
                { rotate: `${f.rot * fp}deg` },
                { scale: 1 - 0.45 * fp },
            ],
        };
    });
    return (
        <Animated.View
            style={[styles.frag, { width: f.w, height: f.w, marginLeft: -f.w / 2, marginTop: -f.w / 2, backgroundColor: f.color }, style]}
        />
    );
}

export function YoureInReveal({ name, onDone }: { name?: string; onDone?: () => void }) {
    const t = useSharedValue(0);

    React.useEffect(() => {
        t.value = withTiming(DUR, { duration: DUR, easing: Easing.linear }, (finished) => {
            if (finished && onDone) runOnJS(onDone)();
        });
        // Land thunk in sync with the squash.
        const haptic = setTimeout(() => {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
        }, 800);
        return () => clearTimeout(haptic);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const bloomStyle = useAnimatedStyle(() => {
        let blo = 0.9 * eOut(clamp01((t.value - 760) / 110));
        if (t.value > 900) blo = Math.max(0.25, 0.9 - 0.65 * clamp01((t.value - 900) / 360));
        return { opacity: t.value < 760 ? 0 : blo };
    });

    const coinStyle = useAnimatedStyle(() => {
        const spawn = eOut(clamp01((t.value - 240) / 200));
        const drop = -202 + 202 * eIn(clamp01((t.value - 440) / 360));
        const sqP = clamp01((t.value - 800) / 170);
        return {
            opacity: spawn > 0 ? 1 : 0,
            transform: [
                { translateY: drop },
                { scaleX: Math.max(0.001, spawn * squashX(sqP)) },
                { scaleY: Math.max(0.001, spawn * squashY(sqP)) },
            ],
        };
    });

    const coinGlowStyle = useAnimatedStyle(() => {
        const spawn = eOut(clamp01((t.value - 240) / 200));
        const drop = -202 + 202 * eIn(clamp01((t.value - 440) / 360));
        let go = Math.max(0.35 * spawn, 0.7 * clamp01((t.value - 760) / 120));
        if (t.value > 900) go = 0.7 - 0.4 * clamp01((t.value - 900) / 400);
        return { opacity: Math.max(0, go), transform: [{ translateY: drop }] };
    });

    const tick0 = useAnimatedStyle(() => ({
        transform: [{ rotate: '-42deg' }, { scaleY: Math.max(0.001, eOut(clamp01((t.value - 940) / 200))) }],
    }));
    const tick1 = useAnimatedStyle(() => ({
        transform: [{ rotate: '42deg' }, { scaleY: Math.max(0.001, eOut(clamp01((t.value - 980) / 200))) }],
    }));

    const textStyle = useAnimatedStyle(() => {
        const tp = clamp01((t.value - 1120) / 300);
        return { opacity: tp, transform: [{ translateY: (1 - eOut(tp)) * 12 }] };
    });

    return (
        <Modal visible statusBarTranslucent animationType="fade" onRequestClose={() => onDone?.()}>
            <View style={styles.screen}>
                <View style={styles.frame} pointerEvents="none">
                    {/* full-screen land bloom — static gradient, opacity only */}
                    <Animated.View style={[styles.bloom, bloomStyle]}>
                        <Svg width={380} height={380}>
                            <Defs>
                                <RadialGradient id="yiBloom" cx="50%" cy="50%" r="50%">
                                    <Stop offset="0%" stopColor="#10B981" stopOpacity={0.42} />
                                    <Stop offset="65%" stopColor="#10B981" stopOpacity={0} />
                                </RadialGradient>
                            </Defs>
                            <Circle cx={190} cy={190} r={190} fill="url(#yiBloom)" />
                        </Svg>
                    </Animated.View>

                    {/* compressing plan bars */}
                    {BARS.map((_, i) => <Bar key={i} t={t} index={i} />)}

                    {/* coin glow (follows the drop) */}
                    <Animated.View style={[styles.coinGlow, coinGlowStyle]}>
                        <Svg width={200} height={200}>
                            <Defs>
                                <RadialGradient id="yiCoinGlow" cx="50%" cy="50%" r="50%">
                                    <Stop offset="0%" stopColor="#34D8A4" stopOpacity={0.5} />
                                    <Stop offset="70%" stopColor="#34D8A4" stopOpacity={0} />
                                </RadialGradient>
                            </Defs>
                            <Circle cx={100} cy={100} r={100} fill="url(#yiCoinGlow)" />
                        </Svg>
                    </Animated.View>

                    {/* emerald coin */}
                    <Animated.View style={[styles.coin, coinStyle]}>
                        <Svg width={96} height={96}>
                            <Defs>
                                <RadialGradient id="yiCoin" cx="50%" cy="38%" r="62%">
                                    <Stop offset="0%" stopColor="#34D8A4" stopOpacity={1} />
                                    <Stop offset="55%" stopColor="#10B981" stopOpacity={1} />
                                    <Stop offset="100%" stopColor="#0B8C63" stopOpacity={1} />
                                </RadialGradient>
                            </Defs>
                            <Circle cx={48} cy={48} r={48} fill="url(#yiCoin)" />
                        </Svg>
                    </Animated.View>

                    {/* minted up-tick: two strokes sharing one apex (not a checkmark) */}
                    <Animated.View style={[styles.tick, tick0]} />
                    <Animated.View style={[styles.tick, tick1]} />

                    {/* cream paper fragments — single celebratory burst */}
                    {FRAGS.map((_, i) => <Frag key={i} t={t} index={i} />)}

                    {/* welcome text — static fragments translate, name passes through */}
                    <Animated.View style={[styles.textWrap, textStyle]}>
                        <Text style={styles.title}>
                            {name ? 'Your plan is live,' : 'Your plan is live'}
                            {name ? '\n' : ''}
                            {name ? <Text style={styles.titleName} translate={false}>{name}</Text> : null}
                        </Text>
                        <Text style={styles.subtitle}>Three buckets, one calm overview.</Text>
                    </Animated.View>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: '#111827',
        alignItems: 'center',
        justifyContent: 'center',
    },
    frame: {
        width: 390,
        height: 680,
    },
    bloom: { position: 'absolute', left: 5, top: 202 + Y_SHIFT, width: 380, height: 380 },
    bar: {
        position: 'absolute',
        left: 130,
        top: 184 + Y_SHIFT,
        width: 130,
        height: 12,
        borderRadius: 6,
    },
    coinGlow: { position: 'absolute', left: 95, top: 292 + Y_SHIFT, width: 200, height: 200 },
    coin: {
        position: 'absolute',
        left: 147,
        top: 344 + Y_SHIFT,
        width: 96,
        height: 96,
        transformOrigin: '50% 100%',
    },
    tick: {
        position: 'absolute',
        left: 192,
        top: 382 + Y_SHIFT,
        width: 6,
        height: 26,
        borderRadius: 3,
        backgroundColor: '#06231A',
        transformOrigin: '50% 0%',
        zIndex: 4,
    },
    frag: {
        position: 'absolute',
        left: 195,
        top: 392 + Y_SHIFT,
        borderRadius: 2,
    },
    textWrap: {
        position: 'absolute',
        left: 30,
        right: 30,
        top: 476 + Y_SHIFT,
        alignItems: 'center',
    },
    title: {
        fontSize: 25,
        lineHeight: 31,
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
        color: '#FFFFFF',
        textAlign: 'center',
        letterSpacing: -0.25,
    },
    titleName: {
        color: '#34D8A4',
        fontWeight: '700',
        fontFamily: 'Inter_700Bold',
    },
    subtitle: {
        marginTop: 10,
        fontSize: 14,
        color: '#9CA3AF',
        fontFamily: 'Inter_400Regular',
        textAlign: 'center',
    },
});

// components/animations/ReceiptScanBeam.tsx
//
// Hero "reading your receipt" animation, shown while scan_receipt_items OCR runs
// (replaces the plain spinner on the Scan-a-receipt screen). A stylised paper
// receipt — scribble lines standing in for text — sits under a green ATLAS-vision
// scan beam that sweeps top→bottom; price chips pop in on the right as it passes,
// floating particles drift up, and a "Reading items…" pill pulses below.
//
// Ported from the Claude Design mockup "Scan Receipt.dc.html". Reanimated drives
// everything on the UI thread from one looping master clock (transform + opacity).

import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path, Polygon } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
    Easing,
    interpolate,
    useAnimatedStyle,
    useSharedValue,
    withDelay,
    withRepeat,
    withTiming,
    type SharedValue,
} from 'react-native-reanimated';
import { Text } from '../Text';
import { translateUiString } from '../../lib/i18n/translationStore';

const ACCENT = '#34E29A';
const PAPER = '#F5F2EA';
const INK = '#bdb8aa';
const LOOP = 2800;

const RECEIPT_W = 232;
const BODY_PAD = 18;
const SCRIBBLE_W = RECEIPT_W - BODY_PAD * 2;

// Wavy "scribble" path standing in for a line of receipt text.
function squiggle(width: number, amp = 2.2, seg = 9): string {
    const step = width / seg;
    let d = `M 0 ${amp}`;
    for (let i = 0; i < seg; i++) {
        const cx = step * i + step / 2;
        const ex = step * (i + 1);
        const cy = i % 2 === 0 ? 0 : amp * 2;
        d += ` Q ${cx} ${cy} ${ex} ${amp}`;
    }
    return d;
}

function Scribble({ width, strong }: { width: number; strong?: boolean }) {
    return (
        <Svg width={width} height={6} style={{ marginVertical: 5 }}>
            <Path
                d={squiggle(width)}
                stroke={strong ? '#8a857a' : INK}
                strokeWidth={strong ? 2.4 : 1.8}
                fill="none"
                strokeLinecap="round"
            />
        </Svg>
    );
}

function Particle({ t, left, top, delay, dur }: {
    t: SharedValue<number>; left: number; top: number; delay: number; dur: number;
}) {
    const v = useSharedValue(0);
    React.useEffect(() => {
        v.value = withRepeat(withTiming(1, { duration: dur, easing: Easing.inOut(Easing.ease) }), -1, false);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    const style = useAnimatedStyle(() => {
        const p = (v.value + delay) % 1;
        return {
            opacity: interpolate(p, [0, 0.2, 0.8, 1], [0, 0.7, 0.5, 0]),
            transform: [{ translateY: interpolate(p, [0, 1], [8, -26]) }],
        };
    });
    return <Animated.View style={[styles.particle, { left, top }, style]} />;
}

function PriceChip({ t, top, threshold, label }: {
    t: SharedValue<number>; top: number; threshold: number; label: string;
}) {
    const style = useAnimatedStyle(() => {
        const o = interpolate(t.value, [threshold, threshold + 0.05, 0.9, 0.96], [0, 1, 1, 0], 'clamp');
        const s = interpolate(t.value, [threshold, threshold + 0.06], [0.82, 1], 'clamp');
        return { opacity: o, transform: [{ scale: s }, { translateX: interpolate(o, [0, 1], [8, 0]) }] };
    });
    return (
        <Animated.View style={[styles.chip, { top }, style]}>
            <View style={styles.chipCheck}>
                <Svg width={8} height={8} viewBox="0 0 10 10">
                    <Path d="M1.5 5.2L4 7.5 8.5 2.5" stroke={ACCENT} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </Svg>
            </View>
            <Text style={styles.chipText}>{label}</Text>
        </Animated.View>
    );
}

export function ReceiptScanBeam() {
    const t = useSharedValue(0);
    const dot = useSharedValue(0);
    const intro = useSharedValue(0);
    React.useEffect(() => {
        // Phase 1: the digital receipt materialises (≈1s). Phase 2: the beam scans.
        intro.value = withTiming(1, { duration: 1000, easing: Easing.out(Easing.cubic) });
        t.value = withDelay(1050, withRepeat(withTiming(1, { duration: LOOP, easing: Easing.linear }), -1, false));
        dot.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }), -1, true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const beamStyle = useAnimatedStyle(() => ({
        opacity: interpolate(t.value, [0, 0.05, 0.78, 0.85], [0, 1, 1, 0], 'clamp'),
        transform: [{ translateY: interpolate(t.value, [0, 0.85], [-24, 300], 'clamp') }],
    }));
    const dotStyle = useAnimatedStyle(() => ({ opacity: interpolate(dot.value, [0, 1], [0.35, 1]) }));
    // Receipt "transform into a digital receipt": fade + lift + scale in.
    const receiptStyle = useAnimatedStyle(() => ({
        opacity: intro.value,
        transform: [
            { translateY: interpolate(intro.value, [0, 1], [12, 0]) },
            { scale: interpolate(intro.value, [0, 1], [0.9, 1]) },
            { rotate: '-2.4deg' },
        ],
    }));
    // Green "materialise" band that sweeps down the receipt as it forms.
    const buildStyle = useAnimatedStyle(() => ({
        opacity: interpolate(intro.value, [0, 0.15, 0.85, 1], [0, 0.9, 0.9, 0], 'clamp'),
        transform: [{ translateY: interpolate(intro.value, [0, 1], [-12, 280], 'clamp') }],
    }));

    return (
        <View style={styles.wrap}>
            {/* subtitle */}
            <View style={styles.subtitle}>
                <Animated.View style={[styles.subDot, dotStyle]} />
                <Text style={styles.subText}>{translateUiString('Scanning with ATLAS vision')}</Text>
            </View>

            {/* stage */}
            <View style={styles.stage}>
                <Particle t={t} left={10} top={70} delay={0.1} dur={3400} />
                <Particle t={t} left={208} top={40} delay={0.55} dur={4100} />
                <Particle t={t} left={-4} top={150} delay={0.8} dur={3800} />
                <Particle t={t} left={214} top={120} delay={0.3} dur={4600} />

                {/* receipt paper */}
                <Animated.View style={[styles.receipt, receiptStyle]}>
                    <Svg width={RECEIPT_W} height={10} style={{ marginBottom: -1 }}>
                        <Polygon
                            points={`0,10 0,4 ${RECEIPT_W * 0.07},9 ${RECEIPT_W * 0.14},3 ${RECEIPT_W * 0.21},9 ${RECEIPT_W * 0.28},3 ${RECEIPT_W * 0.35},9 ${RECEIPT_W * 0.42},3 ${RECEIPT_W * 0.5},9 ${RECEIPT_W * 0.57},3 ${RECEIPT_W * 0.64},9 ${RECEIPT_W * 0.71},3 ${RECEIPT_W * 0.78},9 ${RECEIPT_W * 0.85},3 ${RECEIPT_W * 0.92},9 ${RECEIPT_W},4 ${RECEIPT_W},10`}
                            fill={PAPER}
                        />
                    </Svg>
                    <View style={styles.receiptBody}>
                        <View style={{ alignItems: 'center', marginBottom: 4 }}>
                            <Scribble width={SCRIBBLE_W * 0.6} strong />
                            <Scribble width={SCRIBBLE_W * 0.42} />
                        </View>
                        <View style={styles.dashed} />
                        {[0.9, 0.75, 0.88, 0.7].map((w, i) => (
                            <View key={i} style={styles.itemRow}>
                                <Scribble width={SCRIBBLE_W * w * 0.62} />
                                <Scribble width={SCRIBBLE_W * 0.16} />
                            </View>
                        ))}
                        <View style={styles.dashed} />
                        <View style={styles.itemRow}>
                            <Scribble width={SCRIBBLE_W * 0.3} strong />
                            <Scribble width={SCRIBBLE_W * 0.22} strong />
                        </View>
                    </View>
                    <Animated.View style={[styles.buildBand, buildStyle]} pointerEvents="none">
                        <LinearGradient
                            colors={['rgba(52,226,154,0)', 'rgba(52,226,154,0.22)', 'rgba(52,226,154,0)']}
                            style={StyleSheet.absoluteFill}
                        />
                    </Animated.View>
                </Animated.View>

                {/* price chips */}
                <PriceChip t={t} top={92} threshold={0.18} label="£40.00" />
                <PriceChip t={t} top={138} threshold={0.32} label="£6.50" />
                <PriceChip t={t} top={184} threshold={0.46} label="£15.00" />
                <PriceChip t={t} top={230} threshold={0.6} label="£10.00" />

                {/* scan beam */}
                <Animated.View style={[styles.beam, beamStyle]} pointerEvents="none">
                    <LinearGradient
                        colors={['rgba(52,226,154,0)', 'rgba(52,226,154,0.04)', 'rgba(52,226,154,0.18)']}
                        style={StyleSheet.absoluteFill}
                    />
                    <View style={styles.beamCore} />
                </Animated.View>
            </View>

            {/* status pill */}
            <View style={styles.pill}>
                <View style={styles.pillDots}>
                    {[0, 1, 2].map((i) => <PillDot key={i} dot={dot} i={i} />)}
                </View>
                <Text style={styles.pillText}>{translateUiString('Reading items…')}</Text>
            </View>
        </View>
    );
}

function PillDot({ dot, i }: { dot: SharedValue<number>; i: number }) {
    const style = useAnimatedStyle(() => {
        const p = (dot.value + i * 0.18) % 1;
        return { opacity: interpolate(p, [0, 0.5, 1], [0.35, 1, 0.35]) };
    });
    return <Animated.View style={[styles.pillDot, style]} />;
}

const styles = StyleSheet.create({
    wrap: { alignItems: 'center', marginTop: 12 },
    subtitle: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 16 },
    subDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ACCENT },
    subText: { color: '#8B95A5', fontSize: 12.5, fontWeight: '500', letterSpacing: 0.2 },

    stage: { width: 262, height: 320, alignItems: 'center' },
    particle: { position: 'absolute', width: 3, height: 3, borderRadius: 1.5, backgroundColor: ACCENT, shadowColor: ACCENT, shadowOpacity: 0.9, shadowRadius: 4 },

    receipt: {
        marginTop: 8, width: RECEIPT_W,
        shadowColor: '#000', shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 16 },
    },
    buildBand: { position: 'absolute', left: 0, right: 0, top: 0, height: 48 },
    receiptBody: { backgroundColor: PAPER, paddingHorizontal: BODY_PAD, paddingTop: 12, paddingBottom: 18, borderBottomLeftRadius: 4, borderBottomRightRadius: 4 },
    dashed: { borderBottomWidth: 1, borderColor: '#cdc8bb', borderStyle: 'dashed', marginVertical: 9 },
    itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },

    chip: {
        position: 'absolute', right: -8, flexDirection: 'row', alignItems: 'center', gap: 5,
        backgroundColor: '#2FD98F', borderRadius: 999, paddingVertical: 4, paddingLeft: 5, paddingRight: 9,
        shadowColor: ACCENT, shadowOpacity: 0.4, shadowRadius: 8, shadowOffset: { width: 0, height: 4 },
    },
    chipCheck: { width: 15, height: 15, borderRadius: 7.5, backgroundColor: '#0E1421', alignItems: 'center', justifyContent: 'center' },
    chipText: { color: '#06251a', fontSize: 12.5, fontWeight: '700', fontFamily: 'monospace' },

    beam: { position: 'absolute', left: -8, right: -8, top: 8, height: 90 },
    beamCore: {
        position: 'absolute', left: 10, right: 10, bottom: 0, height: 2, borderRadius: 2, backgroundColor: '#7CFFC8',
        shadowColor: ACCENT, shadowOpacity: 0.85, shadowRadius: 10, shadowOffset: { width: 0, height: 0 },
    },

    pill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#161E2B', borderColor: '#26303f', borderWidth: 1, borderRadius: 999, paddingVertical: 9, paddingHorizontal: 16, marginTop: 18 },
    pillDots: { flexDirection: 'row', gap: 3 },
    pillDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: ACCENT },
    pillText: { color: '#C7CFDB', fontSize: 13, fontWeight: '500' },
});
